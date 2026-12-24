/**
 * The light engine, the tick scheduler and the engine systems, driven from one world tick.
 *
 * All three are published packages with no idea a chunk exists. This is the one place that
 * owns them: it builds the light view out of the world's blocks, dispatches scheduled block
 * ticks through resolved content hooks, hands the chunk sections a random tick may land in to
 * the engine, and keeps all three inside count budgets, so a light flood or a backlog of fluid
 * ticks spreads over the ticks that follow. No budget reads the clock.
 */
import type { BlockPosition, LightFlushResult, LightSectionHint } from '@jsprismarine/lighting';
import { LightEngine } from '@jsprismarine/lighting';
import type { LightSectionChanges } from '@jsprismarine/lighting';
import type { BlockLightProperties, BlockLightView, ChunkLight } from '@jsprismarine/lighting';
import type { Engine, EngineOptions, ScheduledTick, TickKind } from '@jsprismarine/engine-systems';
import type { WorldAccess } from '@jsprismarine/engine-systems';
import {
    DEFAULT_RANDOM_TICK_SPEED,
    RandomTickSections,
    SECTION_SIZE,
    TickScheduler,
    BlockRandomPositions,
    createEngine
} from '@jsprismarine/engine-systems';
import { bedrockBlockPropertiesOf } from '@jsprismarine/mapping';
import { isLiquid } from '@jsprismarine/block-behaviors';
import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';

import Chunk from './chunk/Chunk';
import type { ChunkCoordinate } from './ChunkTickets';
import type { ReadonlyBlockStorage } from './chunk/BlockStorage';
import { maxY, minSubChunk, subChunkCount } from './Dimension';
import type { DimensionType } from './DimensionType';
import { RandomTickChunks } from './RandomTickChunks';
import type { ContentRedstoneUpdateHandlers } from './redstoneUpdates';
import { SectionLightBlocks } from './SectionLightBlocks';

/** A block as the systems read one: the identifier and its Bedrock state values. */
export interface SystemBlock {
    readonly name: string;
    readonly states: Readonly<Record<string, string | number | boolean>>;
    /** The palette id for block changes whose caller already read it from the chunk. */
    readonly runtimeId?: number;
}

/**
 * How many queue nodes one world tick may spend on light.
 *
 * A torch placed in the open queues a few hundred nodes, and a chunk of broken terrain floods a
 * few thousand when it is first lit. A chunk is not simulated until its first light is done
 * ({@link WorldSystems.isLightReady}), so this number is also how soon the world around a player
 * who just joined starts to move: at 16384 the chunks next to the player are ready within a few
 * ticks and a whole light ring of broken terrain within about a hundred. The rest of a flood
 * finishes on the ticks that follow; {@link WorldSystemsReport.light} says when it has.
 */
export const LIGHT_BUDGET_PER_TICK = 16384;

/**
 * How many chunks one world tick takes into the light model.
 *
 * Taking a chunk in reads each of its 256 block columns down to the ground and queues the sources
 * it finds. A player who joins, teleports or changes dimension puts a whole light ring of loaded
 * chunks in front of this at once, and taking them all in was the longest thing a tick did. Eight
 * a tick still queues more light in broken terrain than {@link LIGHT_BUDGET_PER_TICK} floods, so a
 * higher number finishes no chunk sooner there. A read that cannot wait takes in the chunks it
 * needs itself; see {@link WorldSystems.getSkyLight}.
 */
export const LIGHT_CHUNKS_PER_TICK = 8;

/**
 * How many scheduled ticks one world tick may run, per list.
 *
 * Java's limit is 65536 for each of the block and fluid lists. Bedrock's is 100 per chunk,
 * which this server does not implement; the Java number is the one the package defaults to.
 *
 * It is the only bound. A host too slow to run the batch in a tick's period ticks slower, as
 * Java does, and runs the same ticks a fast host runs, so a replay agrees on both.
 */
export const SCHEDULED_TICK_BUDGET_PER_TICK = 65536;

/** What one world tick's systems pass did. */
export interface WorldSystemsReport {
    /** How many scheduled block and fluid ticks ran. */
    readonly scheduled: number;
    /** How many random tick positions landed on a block that takes them. */
    readonly randomTicked: number;
    /** What the light engine got through, and what it still owes. */
    readonly light: LightFlushResult;
}

/** A chunk section's runtime-id palette and the revision that owns it. */
export interface LightSectionPalette {
    readonly revision: number;
    readonly runtimeIds: Iterable<number>;
}

/** How the light ring of {@link WorldSystemsView.takeLightRingChange} changed. */
export interface LightRingChange {
    /**
     * The loaded chunks it came to cover. A chunk it covered before may be among them, and one that
     * loaded inside it need not be: {@link WorldSystems.onChunkLoaded} has reported that.
     */
    readonly entered: Iterable<ChunkCoordinate>;
    /** The loaded chunks it no longer covers. */
    readonly left: Iterable<ChunkCoordinate>;
    /**
     * Puts chunks of the ring in the order they should be lit: {@link LIGHT_CHUNKS_PER_TICK} of
     * them are taken in each tick, from the front.
     */
    inOrder(chunks: readonly ChunkCoordinate[]): readonly ChunkCoordinate[];
}

/** What {@link WorldSystems} reads out of the world it serves. */
export interface WorldSystemsView {
    readonly dimension: DimensionType;
    /** The block at a world position, or undefined when its chunk is not loaded. */
    blockAt(x: number, y: number, z: number): SystemBlock | undefined;
    /**
     * The runtime id at a world position, which names the same block {@link blockAt} answers
     * with and nothing else.
     *
     * The light pass reads two numbers per block and asks tens of millions of times while a
     * world preloads. With this it resolves a block's identifier and state values once per
     * distinct id and reads the rest out of a table; without it, it asks {@link blockAt} and
     * goes through the property table by name and state values for every single read. Left out
     * by every test double, which take the second path.
     */
    blockRuntimeIdAt?(x: number, y: number, z: number): number | undefined;
    /**
     * The block layer storage of the section holding a position: null where the section has no
     * block layer, which reads as air, and undefined where {@link blockRuntimeIdAt} has no block.
     *
     * The light pass reads a block's two numbers out of a table per palette slot with it, which
     * skips the walk from the chunk to the section on every read and the lookup by runtime id.
     * Left out by every test double, which read through {@link blockRuntimeIdAt}.
     */
    blockStorageAt?(x: number, y: number, z: number): ReadonlyBlockStorage | null | undefined;
    /**
     * One past the highest y a column stores a block for, as
     * {@link BlockLightView.topOfColumn} defines it.
     *
     * Left out, a fresh chunk's light scan reads every block from the dimension ceiling down,
     * which in an Overworld is mostly open sky.
     */
    topOfColumn?(x: number, z: number): number;
    /** The chunk coordinates held in memory, used by fallbacks and world-wide reads. */
    loadedChunks(): Iterable<{ readonly x: number; readonly z: number }>;
    /**
     * Whether the fluid ticks of a chunk may run now. One that may not keeps its due ticks queued
     * until it may, as Java's `LevelTicks` does for a chunk that is not ticking, so water at the
     * edge of the loaded area waits for the next chunk rather than stopping for good. A view
     * without it runs every due fluid tick.
     */
    canTickFluids?(chunkX: number, chunkZ: number): boolean;
    /**
     * A number that changes whenever an answer of {@link canTickFluids} may have changed, so the
     * chunks that wait at the edge of the loaded area are not asked about again until then. A view
     * without it is asked every tick about each chunk that has a fluid tick due.
     */
    canTickFluidsRevision?(): number;
    /**
     * What changed in the light ring since the last call, or undefined when no chunk loaded or left
     * and the ring did not move. The ring is every loaded chunk that needs light, and the first
     * call enters all of them. A view without it has each chunk lit as it loads.
     */
    takeLightRingChange?(): LightRingChange | undefined;
    /** Whether the light ring covers a chunk, which a newly loaded one is asked about at once. */
    shouldInitializeLight?(chunkX: number, chunkZ: number): boolean;
    /** The block-layer palette in a section, for revision-keyed light scan hints. */
    lightSectionAt?(chunkX: number, sectionY: number, chunkZ: number): LightSectionPalette | undefined;
    /**
     * Takes the first light a generation worker computed for a loaded chunk, if its blocks have not
     * changed since. A chunk that has it is adopted with `LightEngine.adoptChunk` instead of
     * scanned; asking again answers undefined.
     */
    takeFirstLight?(chunkX: number, chunkZ: number): ChunkLight | undefined;
    /** `random_tick_speed`, which is draws per section rather than a rate. */
    randomTickSpeed?(): number;
    /**
     * Where this tick's random draws land: Java's "a player ticket holds this chunk, and this
     * section of it holds something". Left out, every section of every loaded chunk is drawn
     * for, which is what this did before the world could answer.
     */
    randomTickChunks?(): RandomTickChunks;
    /**
     * One chunk's ice and snow for this tick, which Java runs ahead of the chunk's random block
     * ticks: `speed` rolls, each drawing its column with `nextPosition` from the counter the block
     * ticks draw from next. `freezes` is what {@link RandomTickChunks.freezes} says of the chunk.
     * Left out, nothing freezes or settles.
     */
    tickPrecipitation?(
        chunkX: number,
        chunkZ: number,
        speed: number,
        nextPosition: (originX: number, originY: number, originZ: number) => BlockPosition,
        freezes: boolean
    ): void;
}

/**
 * The world reads and writes the engine systems use.
 *
 * `@jsprismarine/engine-systems` reads and writes through one `WorldAccess`. Tick scheduling
 * belongs to {@link WorldSystems.ticks} and the content adapter.
 */
export type WorldSystemsAccess = WorldAccess;

/** What a world gives {@link WorldSystems} to run on. */
export interface WorldSystemsOptions extends Pick<EngineOptions, 'randomTickHandlers'> {
    /** The reads the light pass and the random tick draw need, which a chunk answers. */
    readonly view: WorldSystemsView;
    /** The world reads and writes the engine systems need. */
    readonly world: WorldSystemsAccess;
    /** Resolved content handlers for scheduled block ticks. */
    readonly blockTickHandlers?: Readonly<Record<string, (at: BlockPosition) => void>>;
    /** Content redstone hooks and their power cache lifecycle. */
    readonly redstoneUpdateHandlers?: ContentRedstoneUpdateHandlers;
    /**
     * The light of a block the vanilla mapping table does not know, such as a behavior pack's
     * stone. Left out, such a block is transparent to light, as air is.
     */
    readonly packBlockLight?: (block: SystemBlock) => BlockLightProperties | undefined;
}

/** The two numbers the light engine reads, for a block this server's mapping table knows. */
const lightPropertiesOf = (block: SystemBlock): BlockLightProperties | undefined => {
    const properties = bedrockBlockPropertiesOf(block.name, block.states);
    if (properties === undefined) return undefined;

    return { lightEmission: properties.lightEmission, lightDampening: properties.lightDampening };
};

/** Air, which is what a block neither the mapping table nor the content knows looks like to light. */
const TRANSPARENT: BlockLightProperties = { lightEmission: 0, lightDampening: 0 };

/**
 * The light engine, the scheduler and the engine systems for one dimension.
 *
 * A world builds one, reports its block changes and chunk loads to it, and calls
 * {@link WorldSystems.tick} once per world tick.
 */
export class WorldSystems {
    /**
     * The two scheduled tick lists.
     *
     * The content adapter's `ticks` group writes into them directly.
     */
    public readonly ticks = new TickScheduler();

    /** The server's own light, which no packet carries; see `@jsprismarine/lighting`. */
    public readonly lighting: LightEngine;

    /** Redstone and the random tick driver. */
    private readonly engine: Engine;

    private readonly view: WorldSystemsView;

    private readonly blockTickHandlers: WorldSystemsOptions['blockTickHandlers'];

    private readonly redstoneUpdateHandlers: WorldSystemsOptions['redstoneUpdateHandlers'];
    private readonly packBlockLight: WorldSystemsOptions['packBlockLight'];

    private readonly randomPositions = new BlockRandomPositions();

    /** True while {@link tick} runs; see {@link isRunning}. */
    private running = false;

    /** The position of the scheduled tick running now; see {@link activeTickPosition}. */
    private activeTick: BlockPosition | undefined;

    /**
     * The chunks a light read took into the model from outside the light ring, whose light goes
     * at the ring's next change unless it covers them by then.
     */
    private lightReadOutsideRing: ChunkCoordinate[] = [];
    /** Chunks taken into the light model with their first light adopted, and with their blocks scanned. */
    private adoptedChunks = 0;
    private scannedChunks = 0;

    /** What each runtime id this world has read does to light - see {@link lightPropertiesAt}. */
    private readonly lightByRuntimeId = new Map<number, BlockLightProperties>();
    private readonly lightOfRuntimeId = (runtimeId: number): BlockLightProperties =>
        this.lightPropertiesOfRuntimeId(runtimeId);
    /** What the blocks of each storage the light pass has read do to light. */
    private readonly lightByStorage = new WeakMap<ReadonlyBlockStorage, SectionLightBlocks>();
    /** The same for every section with no block layer. */
    private readonly airLight = new SectionLightBlocks(null, this.lightOfRuntimeId);
    /** Chunks the light ring requires that are not in the light model yet, in the order to take them in. */
    private readonly unlitChunks = new Map<number, ChunkCoordinate>();
    /** Chunks the light ring requires whose first light has not finished, in the order to finish them. */
    private readonly unreadyChunks = new Map<number, ChunkCoordinate>();
    /** Chunks whose first light has finished; see {@link isLightReady}. */
    private readonly readyChunks = new Set<number>();
    /** See {@link getLightReadyRevision}. */
    private lightReadyRevision = 0;
    /** Per chunk section facts, replaced whenever that section's palette revision changes. */
    private readonly lightHintsByChunk = new Map<number, Map<number, { revision: number; hint: LightSectionHint }>>();

    public constructor(options: WorldSystemsOptions) {
        this.view = options.view;
        this.blockTickHandlers = options.blockTickHandlers;
        this.redstoneUpdateHandlers = options.redstoneUpdateHandlers;
        this.packBlockLight = options.packBlockLight;
        this.lighting = new LightEngine(this.lightView());
        this.engine = createEngine(options.world, {
            randomTickHandlers: options.randomTickHandlers,
            onRedstoneUpdate: options.redstoneUpdateHandlers?.dispatch,
            shouldComputeRedstoneUpdate: options.redstoneUpdateHandlers?.shouldDispatch
        });
    }

    /**
     * Runs the six neighbor updates a block change causes and reports resulting power to
     * data-driven redstone hooks.
     *
     * A world calls it after writing a block, so this path does not write the block again.
     */
    public updateAround(at: BlockPosition, block: Pick<SystemBlock, 'name'>): void {
        this.engine.updateAround(at, block.name);
    }

    /**
     * Runs the neighbor update of one block whose neighbor changed, and reports its resulting power
     * to data-driven redstone hooks.
     *
     * @param fromBlock - The name of the block that changed beside it.
     * @javaSee Level.neighborChanged(Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/Block;Lnet/minecraft/world/level/redstone/Orientation;)V
     */
    public neighborChanged(at: BlockPosition, fromBlock: string): void {
        this.engine.updates.neighborChanged(at, fromBlock);
    }

    /**
     * Takes note of a newly loaded chunk the light ring requires. {@link prepareLighting} computes
     * its light within the tick's budget; a view without a light ring has no such pass, so its
     * chunk is lit here.
     */
    public onChunkLoaded(chunkX: number, chunkZ: number): void {
        if (!(this.view.shouldInitializeLight?.(chunkX, chunkZ) ?? true)) return;

        this.lightReadyRevision++;
        const key = this.lightChunkKey(chunkX, chunkZ);
        const chunk = { x: chunkX, z: chunkZ };
        // A chunk the model already holds was replaced where it stands, and is computed again. One
        // that arrived with its first light is taken in now: adopting it floods only its border,
        // and the blocks the world settles next go through the model as changes.
        const firstLight = this.view.takeFirstLight?.(chunkX, chunkZ);
        const hasRing = this.view.takeLightRingChange !== undefined;
        if (!hasRing || this.lighting.hasChunk(chunkX, chunkZ) || firstLight !== undefined) {
            this.takeInLight(chunkX, chunkZ, firstLight);
            this.readyChunks.delete(key);
            // Its first light runs again, and its neighbors wait for it as they wait for a chunk
            // that has just loaded.
            if (hasRing) this.unreadyChunks.set(key, chunk);
            return;
        }
        this.unlitChunks.set(key, chunk);
        this.unreadyChunks.set(key, chunk);
    }

    /**
     * Takes up to {@link LIGHT_CHUNKS_PER_TICK} of the chunks the light ring requires into the
     * light model, in the order the view puts them in, and drops the light of chunks the ring no
     * longer covers. {@link tick} calls it once a tick, before anything in the tick reads light.
     */
    public prepareLighting(): void {
        const change = this.view.takeLightRingChange?.();
        if (change !== undefined) this.followLightRing(change);

        let budget = LIGHT_CHUNKS_PER_TICK;
        for (const [key, { x, z }] of this.unlitChunks) {
            if (budget === 0) break;

            this.unlitChunks.delete(key);
            // A read may have taken it in ahead of this pass.
            if (this.lighting.hasChunk(x, z)) continue;
            this.initializeLightChunk(x, z);
            budget--;
        }
    }

    /**
     * Follows a change of the light ring: chunks that entered wait for their light, chunks it left
     * behind lose theirs, and those that wait are put back in order.
     *
     * Only the chunks that changed or still wait are visited. A ring is hundreds of chunks, nearly
     * all of them lit, and one of them loads, leaves or moves in most ticks of a walk.
     */
    private followLightRing(change: LightRingChange): void {
        for (const chunk of change.entered) {
            const key = this.lightChunkKey(chunk.x, chunk.z);
            if (this.readyChunks.has(key)) continue;
            this.lightReadyRevision++;
            this.unreadyChunks.set(key, chunk);
        }

        // Chunks left behind as a player moves no longer need resident light; returning chunks
        // are rebuilt and border-seeded when they re-enter the ring.
        for (const { x, z } of change.left) this.dropLight(x, z);
        for (const { x, z } of this.lightReadOutsideRing)
            if (this.view.shouldInitializeLight?.(x, z) === false) this.dropLight(x, z);
        this.lightReadOutsideRing = [];

        // A chunk that is not in the model is not ready either, so the ones to take in are among these.
        const waiting = change.inOrder([...this.unreadyChunks.values()]);
        this.unlitChunks.clear();
        this.unreadyChunks.clear();
        for (const chunk of waiting) {
            const key = this.lightChunkKey(chunk.x, chunk.z);
            if (!this.lighting.hasChunk(chunk.x, chunk.z)) this.unlitChunks.set(key, chunk);
            this.unreadyChunks.set(key, chunk);
        }
    }

    /** Takes a chunk out of the light model, and out of the chunks that wait for their light. */
    private dropLight(chunkX: number, chunkZ: number): void {
        this.lightReadyRevision++;
        this.lighting.onChunkUnloaded(chunkX, chunkZ);
        const key = this.lightChunkKey(chunkX, chunkZ);
        this.unlitChunks.delete(key);
        this.unreadyChunks.delete(key);
        this.readyChunks.delete(key);
    }

    /**
     * Spends the tick's light budget: finishes the first light of the chunks the ring requires, in
     * the order the view puts them in, and floods whatever else is queued with what is left.
     *
     * A chunk is finished by flooding the nine chunks around it, so the chunks nearest a player
     * become ready first while the rest of the ring is still queued. In queue order every chunk of
     * the ring would finish in the same last ticks, because each one's flood waits behind the
     * sources of every chunk taken in after it.
     */
    private advanceLight(): LightFlushResult {
        let left = LIGHT_BUDGET_PER_TICK;
        for (const [key, { x, z }] of this.unreadyChunks) {
            // The next chunk in line waits for the chunks `prepareLighting` still owes it.
            if (!this.lightTakenInAround(x, z)) break;

            left -= this.lighting.settleAround(x, z, left).processed;
            if (this.lighting.isFloodingAround(x, z)) break;
            this.unreadyChunks.delete(key);
            this.readyChunks.add(key);
            if (left === 0) break;
        }

        const rest = this.lighting.flush(left);
        return { ...rest, processed: LIGHT_BUDGET_PER_TICK - left + rest.processed };
    }

    /** Whether a chunk and every neighbor the light ring requires are in the light model. */
    private lightTakenInAround(chunkX: number, chunkZ: number): boolean {
        if (!this.lighting.hasChunk(chunkX, chunkZ)) return false;
        if (this.unlitChunks.size === 0) return true;

        for (let dx = -1; dx <= 1; dx++) {
            for (let dz = -1; dz <= 1; dz++) {
                // A read may have taken a listed chunk in ahead of the pass.
                if (
                    this.unlitChunks.has(this.lightChunkKey(chunkX + dx, chunkZ + dz)) &&
                    !this.lighting.hasChunk(chunkX + dx, chunkZ + dz)
                )
                    return false;
            }
        }
        return true;
    }

    /**
     * How many chunks this world took into its light model by adopting the first light a
     * generation worker computed, and how many by scanning their blocks on this thread.
     */
    public get firstLightCounts(): { readonly adopted: number; readonly scanned: number } {
        return { adopted: this.adoptedChunks, scanned: this.scannedChunks };
    }

    /** Whether all active light propagation has settled enough for simulation reads. */
    public get isLightingSettled(): boolean {
        return this.lighting.pending.queued === 0;
    }

    /** Reads Java's shared random tick position state without drawing another position. */
    public getRandomTickState(): number {
        return this.randomPositions.snapshot();
    }

    /** Restores Java's world-wide random tick draw counter at a replay boundary. */
    public restoreRandomTickState(state: number): void {
        this.randomPositions.restore(state);
    }

    /**
     * Whether a chunk may be simulated: the first light of the chunk and of every neighbor the
     * light ring requires has finished.
     *
     * Java ticks a chunk only once it and its neighbors are loaded and lit. This is the same
     * question asked of a chunk whose light arrives over several ticks, and what its entities, its
     * random ticks and its natural spawns wait for. Each of them reads light in the chunk or one
     * block over its border, and a read of light that is still arriving has to finish it inside
     * the tick.
     *
     * A chunk's first light stays finished. Light a later block change queues floods within the
     * tick's budget and a read near it finishes only that, so a torch or an explosion holds
     * nothing up. A neighbor that has just loaded does, until its own first light is done.
     */
    public isLightReady(chunkX: number, chunkZ: number): boolean {
        if (!this.firstLightDone(chunkX, chunkZ)) return false;
        if (this.unreadyChunks.size === 0) return true;

        for (let dx = -1; dx <= 1; dx++) {
            for (let dz = -1; dz <= 1; dz++) {
                if (
                    this.unreadyChunks.has(this.lightChunkKey(chunkX + dx, chunkZ + dz)) &&
                    !this.firstLightDone(chunkX + dx, chunkZ + dz)
                )
                    return false;
            }
        }
        return true;
    }

    /**
     * Counts the times a chunk {@link isLightReady} said yes to may have come to wait for light
     * again: one loaded or left, or the light ring moved. In a view with a light ring a yes stands
     * while the count does, so a caller that keeps its answers asks again only about the chunks
     * that still wait.
     */
    public getLightReadyRevision(): number {
        return this.lightReadyRevision;
    }

    /**
     * Whether a chunk's first light has finished: it and the neighbors the light ring requires
     * were taken into the light model, and the light they queued has flooded. Remembers the
     * answer once it is yes.
     */
    private firstLightDone(chunkX: number, chunkZ: number): boolean {
        const key = this.lightChunkKey(chunkX, chunkZ);
        if (this.readyChunks.has(key)) return true;
        // A view without a light ring has no pass to take a chunk in. The first read of a chunk
        // nobody announced does, so such a chunk waits for nothing.
        if (!this.lighting.hasChunk(chunkX, chunkZ)) return this.view.takeLightRingChange === undefined;
        if (!this.lightTakenInAround(chunkX, chunkZ) || this.lighting.isFloodingAround(chunkX, chunkZ)) return false;

        this.readyChunks.add(key);
        this.unreadyChunks.delete(key);
        return true;
    }

    /**
     * Reads block light. A chunk whose light is not final yet is finished first, as
     * {@link getSkyLight} describes.
     */
    public getBlockLight(x: number, y: number, z: number): number {
        this.ensureLightForRead(x, y, z);
        return this.lighting.getBlockLight(x, y, z);
    }

    /**
     * Reads sky light, and finishes the light of the chunk first when it is not final yet.
     *
     * Finishing takes the chunk and the neighbors the light ring still owes into the light model
     * and floods the light queued in those nine chunks. Light reaches fifteen blocks, so nothing
     * further away can change the answer, and the rest of the queue is left for the tick's budget.
     * The work a read does therefore depends on the nine chunks around it and not on how many
     * chunks a join, a teleport or a move just queued.
     */
    public getSkyLight(x: number, y: number, z: number): number {
        this.ensureLightForRead(x, y, z);
        return this.lighting.getSkyLight(x, y, z);
    }

    /**
     * Reads one section's light, and finishes the chunk's light first as
     * {@link WorldSystems.getSkyLight} does. The levels are the ones a read of each of its blocks
     * gives, and the chunk is settled once rather than once a block.
     * @param layer - Which layer.
     * @param chunkX - The chunk x.
     * @param sectionY - The section's y, the block y shifted right by 4.
     * @param chunkZ - The chunk z.
     * @returns 4096 levels, y slowest, then z, then x, or undefined when every one is 0.
     */
    public getSectionLight(
        layer: 'sky' | 'block',
        chunkX: number,
        sectionY: number,
        chunkZ: number
    ): Uint8Array | undefined {
        this.ensureLightForRead(chunkX << 4, sectionY << 4, chunkZ << 4);
        return this.lighting.getSectionLight(layer, chunkX, sectionY, chunkZ);
    }

    /**
     * The light sections that changed since the last call, by chunk column, which a client that
     * keeps its own copy of the light is sent again. Taking them clears the record.
     */
    public takeLightChanges(): LightSectionChanges[] {
        return this.lighting.takeChangedSections();
    }

    /** Drops a chunk's light. The neighbors keep what it gave them until something changes. */
    public onChunkUnloaded(chunkX: number, chunkZ: number): void {
        this.dropLight(chunkX, chunkZ);
        // A different chunk at these coordinates may start with the same revision.
        this.lightHintsByChunk.delete(this.lightChunkKey(chunkX, chunkZ));
        this.redstoneUpdateHandlers?.forgetChunk(chunkX, chunkZ);
    }

    /**
     * Reports one block change.
     *
     * @param previous - What stood there, which the decrease wave needs; an unmapped block
     *   reads as air rather than as a wall, so removing one cannot darken a lit room.
     */
    public onBlockChanged(at: BlockPosition, previous: SystemBlock, next: SystemBlock): void {
        if (previous.name !== next.name) this.redstoneUpdateHandlers?.forgetPosition(at);
        this.lighting.onBlockChanged(at, this.lightPropertiesFor(previous), this.lightPropertiesFor(next));
    }

    /** Resolves changed-block light once per runtime id, sharing the light scan's memo. */
    private lightPropertiesFor(block: SystemBlock): BlockLightProperties {
        const runtimeId = block.runtimeId;
        if (runtimeId !== undefined) {
            const known = this.lightByRuntimeId.get(runtimeId);
            if (known !== undefined) return known;
        }

        const properties = this.lightOf(block);
        if (runtimeId !== undefined) this.lightByRuntimeId.set(runtimeId, properties);
        return properties;
    }

    /**
     * Advances one world tick, then spends this tick's light budget.
     *
     * Scheduled and random ticks do not wait for the light flood to settle. It is budgeted over
     * later ticks and can be thousands of ticks long after a join, and Java does not freeze a
     * world's block updates for light either; a reader that needs a settled value goes through
     * {@link WorldSystems.getSkyLight} or {@link WorldSystems.getBlockLight}, which settle the
     * chunk it reads on demand.
     */
    public tick(currentTick: number): WorldSystemsReport {
        const outer = this.running;
        this.running = true;
        try {
            return this.runTick(currentTick);
        } finally {
            this.running = outer;
        }
    }

    /**
     * Whether {@link tick} is running, so the world can tell its own systems' writes from
     * somebody else's.
     */
    public isRunning(): boolean {
        return this.running === true;
    }

    /**
     * Where the scheduled tick that is running now stands, or undefined between ticks. A write
     * made then is that tick's doing, which is how the world follows a settling chunk's water
     * across a chunk border.
     */
    public activeTickPosition(): BlockPosition | undefined {
        return this.activeTick;
    }

    /** Runs one scheduled tick's handler with its position recorded; see {@link activeTickPosition}. */
    private runAt(at: BlockPosition, handler: ((at: BlockPosition) => void) | undefined): void {
        if (handler === undefined) return;
        const outer = this.activeTick;
        this.activeTick = at;
        try {
            handler(at);
        } finally {
            this.activeTick = outer;
        }
    }

    /** The body of {@link tick}. */
    private runTick(currentTick: number): WorldSystemsReport {
        this.prepareLighting();

        const scheduled = this.ticks.tick(
            currentTick,
            (kind: TickKind, tick: ScheduledTick) => {
                const activeBlock = kind === 'fluid' ? this.view.blockAt(tick.at.x, tick.at.y, tick.at.z) : undefined;
                const activeFluidType =
                    activeBlock !== undefined && isLiquid(activeBlock.name) ? activeBlock.name : undefined;
                const contentType = activeFluidType ?? tick.type;
                const contentHandler = this.blockTickHandlers?.[contentType];
                if (kind === 'fluid') {
                    // The block list runs first. If both lists contain a tick for the
                    // same active liquid, that earlier pass already advanced it. Resolve
                    // by the current block because queued ticks can name a previous
                    // source or flowing state.
                    if (this.ticks.list('block').hasScheduledTick(tick.at, contentType)) return;
                    this.runAt(tick.at, contentHandler);
                    return;
                }
                this.runAt(tick.at, contentHandler);
            },
            SCHEDULED_TICK_BUDGET_PER_TICK,
            (kind, chunkX, chunkZ) => kind !== 'fluid' || (this.view.canTickFluids?.(chunkX, chunkZ) ?? true),
            this.view.canTickFluidsRevision?.()
        );

        return {
            scheduled,
            randomTicked: this.runRandomTicks(),
            light: this.advanceLight()
        };
    }

    /** The next random tick position inside a section, which precipitation draws from too. */
    private readonly nextRandomPosition = (x: number, y: number, z: number): BlockPosition =>
        this.randomPositions.next(x, y, z);

    /**
     * Hands the sections a random tick may land in to the engine's driver.
     *
     * Java's `ServerChunkCache.tickChunks` decides the same thing twice over, and both halves
     * matter more than they look. It visits only the chunks a player ticket holds, so an
     * empty server simulates nothing however much of the world is in memory; and inside
     * those it draws only for sections whose palette holds something that takes random ticks,
     * so the hundreds of blocks of air above the ground cost nothing. A world that drew for
     * every section of every loaded chunk spent its whole tick budget on 441 chunks of air
     * with nobody online.
     *
     * The driver still draws before it filters within a section, which is also Java: a
     * section of nothing but stone consumes its draws, so the sequence does not depend on
     * what that section holds. One chunk at a time rather than all of them at once, because
     * the draw state is shared across the world and the order it is stepped in is part of the
     * result.
     *
     * @javaSource ServerChunkCache.tickChunks()V
     */
    private runRandomTicks(): number {
        const speed = this.view.randomTickSpeed?.() ?? DEFAULT_RANDOM_TICK_SPEED;
        if (speed <= 0) return 0;

        const { x, z, freezes, counts, sections } = this.randomTickChunks();
        let ticked = 0;
        for (let chunk = 0, from = 0; chunk < counts.length; chunk++) {
            // Ahead of the chunk's block ticks, because its rolls that come up step the counter
            // the block ticks draw their positions from.
            this.view.tickPrecipitation?.(x[chunk]!, z[chunk]!, speed, this.nextRandomPosition, freezes[chunk]!);
            const count = counts[chunk]!;
            if (count === 0) continue;

            ticked += this.engine.runRandomTicks(this.randomPositions, sections, speed, from, from + count);
            from += count;
        }

        return ticked;
    }

    /**
     * The chunks and sections one tick's random draws visit.
     *
     * The world answers when it can. A view that has not supplied {@link
     * WorldSystemsView.randomTickChunks} - which every test double predates - falls back to
     * every section of every loaded chunk, the behavior this had before, so nothing silently
     * stops ticking.
     */
    private randomTickChunks(): RandomTickChunks {
        const answered = this.view.randomTickChunks?.();
        if (answered !== undefined) return answered;

        const chunks = new RandomTickChunks();
        const floor = minSubChunk(this.view.dimension);
        for (const { x, z } of this.view.loadedChunks()) {
            const sections = new RandomTickSections();
            for (let at = 0; at < subChunkCount(this.view.dimension); at++)
                sections.add(x * SECTION_SIZE, (floor + at) * SECTION_SIZE, z * SECTION_SIZE);
            chunks.add(x, z, sections);
        }
        return chunks;
    }

    private lightView(): BlockLightView {
        const dimension = this.view.dimension;

        return {
            minY: dimension.minY,
            // One past the highest block y, which is how the light engine bounds its columns.
            maxY: maxY(dimension) + 1,
            hasSkyLight: dimension.java.hasSkylight,
            blockAt: (x, y, z) => this.lightPropertiesAt(x, y, z),
            ...(this.view.blockStorageAt === undefined
                ? {}
                : {
                      sectionAt: (chunkX, sectionY, chunkZ) =>
                          this.lightSectionAt(chunkX << 4, sectionY << 4, chunkZ << 4)
                  }),
            sectionHintAt: (chunkX, sectionY, chunkZ) => this.lightSectionHintAt(chunkX, sectionY, chunkZ),
            topOfColumn: (x, z) => this.view.topOfColumn?.(x, z) ?? maxY(dimension) + 1
        };
    }

    private lightSectionHintAt(chunkX: number, sectionY: number, chunkZ: number): LightSectionHint | undefined {
        const palette = this.view.lightSectionAt?.(chunkX, sectionY, chunkZ);
        if (palette === undefined) return undefined;

        const chunkKey = this.lightChunkKey(chunkX, chunkZ);
        let hints = this.lightHintsByChunk.get(chunkKey);
        const previous = hints?.get(sectionY);
        if (previous?.revision === palette.revision) return previous.hint;

        let mayEmit = false;
        let allTransparent = true;
        for (const runtimeId of palette.runtimeIds) {
            const properties = this.lightPropertiesOfRuntimeId(runtimeId);
            if (properties.lightEmission > 0) mayEmit = true;
            if (properties.lightDampening > 0) allTransparent = false;
            if (mayEmit && !allTransparent) break;
        }

        hints ??= new Map();
        hints.set(sectionY, { revision: palette.revision, hint: { mayEmit, allTransparent } });
        this.lightHintsByChunk.set(chunkKey, hints);
        return hints.get(sectionY)!.hint;
    }

    /**
     * A block's light: the mapping table's for a vanilla block, the content's for a pack's, and
     * air's for one neither knows. A pack's opaque blocks read as air would let the sky light
     * through The Sift's caves.
     */
    private lightOf(block: SystemBlock): BlockLightProperties {
        return lightPropertiesOf(block) ?? this.packBlockLight?.(block) ?? TRANSPARENT;
    }

    /**
     * What a block does to light, by runtime id, as this world's light model reads it: the mapping
     * table's for a vanilla block, the content's for a pack's. The world hands it to its generator,
     * which computes a chunk's first light with the same numbers.
     */
    public lightPropertiesOfRuntimeId(runtimeId: number): BlockLightProperties {
        const cached = this.lightByRuntimeId.get(runtimeId);
        if (cached !== undefined) return cached;

        const state = BlockRuntimeIds.getState(runtimeId);
        const properties = state === null ? TRANSPARENT : this.lightOf({ name: state.name, states: state.properties });
        this.lightByRuntimeId.set(runtimeId, properties);
        return properties;
    }

    private ensureLightForRead(x: number, y: number, z: number): void {
        const chunkX = x >> 4;
        const chunkZ = z >> 4;
        // Nearly every read finds the chunk and its neighbors in the model already.
        if (!this.lighting.hasChunksAround(chunkX, chunkZ) && !this.takeInLightForRead(x, y, z)) return;

        // A read of a flood still queued behind the per-tick budget would see too little light:
        // cows refused to spawn for as long as the flood ran. Only the nine chunks that can reach
        // the read are finished. Flushing the whole queue here ran every chunk a join had just
        // queued, over a million nodes, inside the tick of the first mob that checked for daylight.
        if (!this.lighting.isSettledAround(chunkX, chunkZ)) this.lighting.settleAround(chunkX, chunkZ);
    }

    /** Takes a chunk being read and the neighbors the light ring requires into the model. False when it is not loaded. */
    private takeInLightForRead(x: number, y: number, z: number): boolean {
        const chunkX = x >> 4;
        const chunkZ = z >> 4;
        if (!this.lighting.hasChunk(chunkX, chunkZ)) {
            if (this.view.blockAt(x, y, z) === undefined) return false;
            this.initializeLightChunk(chunkX, chunkZ);
            if (this.view.shouldInitializeLight?.(chunkX, chunkZ) === false)
                this.lightReadOutsideRing.push({ x: chunkX, z: chunkZ });
        }

        // A neighbor the ring requires and the tick's budget has not reached holds sources whose
        // light crosses into this chunk, so the read takes it in now. Asked of the view rather
        // than of the pass's own list, which is a tick old when a player has just arrived.
        for (let dx = -1; dx <= 1; dx++) {
            for (let dz = -1; dz <= 1; dz++) {
                const neighborX = chunkX + dx;
                const neighborZ = chunkZ + dz;
                if (this.lighting.hasChunk(neighborX, neighborZ)) continue;
                if (this.view.blockAt(neighborX << 4, y, neighborZ << 4) === undefined) continue;
                if (!(this.view.shouldInitializeLight?.(neighborX, neighborZ) ?? true)) continue;
                this.initializeLightChunk(neighborX, neighborZ);
            }
        }
        return true;
    }

    private initializeLightChunk(chunkX: number, chunkZ: number): void {
        if (this.lighting.hasChunk(chunkX, chunkZ)) return;
        this.takeInLight(chunkX, chunkZ, this.view.takeFirstLight?.(chunkX, chunkZ));
    }

    /**
     * Puts a chunk into the light model: its first light adopted when a generation worker computed
     * it, which floods only what crosses its border, or its blocks scanned when not.
     */
    private takeInLight(chunkX: number, chunkZ: number, firstLight: ChunkLight | undefined): void {
        if (firstLight === undefined) {
            this.lighting.onChunkLoaded(chunkX, chunkZ);
            this.scannedChunks++;
            return;
        }
        this.lighting.adoptChunk(chunkX, chunkZ, firstLight);
        this.adoptedChunks++;
    }

    /** What the blocks of the section holding a position do to light, or undefined when it is not loaded. */
    private lightSectionAt(x: number, y: number, z: number): SectionLightBlocks | undefined {
        const storage = this.view.blockStorageAt?.(x, y, z);
        if (storage === undefined) return undefined;
        if (storage === null) return this.airLight;

        let blocks = this.lightByStorage.get(storage);
        if (blocks === undefined) {
            blocks = new SectionLightBlocks(storage, this.lightOfRuntimeId);
            this.lightByStorage.set(storage, blocks);
        }
        return blocks;
    }

    /**
     * A chunk's key in the light bookkeeping. A number, as the world keys its loaded chunks: the
     * readiness of every simulated chunk and its neighbors is asked each tick, and a string key
     * was built and hashed for every one of those questions.
     */
    private lightChunkKey(chunkX: number, chunkZ: number): number {
        return Chunk.packXZ(chunkX, chunkZ);
    }

    /**
     * The two numbers the light engine reads, memoised per runtime id.
     *
     * A runtime id is a hash of the block's own identifier and state values, so it names one
     * block for the life of the process and what that block does to light cannot change under
     * the memo. Resolving it to a `BlockState` and then through
     * `@jsprismarine/mapping`'s property table - which matches state overrides by splitting
     * their keys and merges the row it finds - costs two allocations and a string walk, and the
     * light pass asks tens of millions of times while a world preloads.
     *
     * A view with {@link WorldSystemsView.blockStorageAt} is read a section at a time, through the
     * same memo kept per palette slot; see {@link SectionLightBlocks}. A view with no
     * {@link WorldSystemsView.blockRuntimeIdAt} resolves every read the long way, which is what
     * this did for all of them.
     */
    private lightPropertiesAt(x: number, y: number, z: number): BlockLightProperties | undefined {
        if (this.view.blockStorageAt !== undefined)
            return this.lightSectionAt(x, y, z)?.at(((x & 15) << 8) | ((z & 15) << 4) | (y & 15));

        const runtimeId = this.view.blockRuntimeIdAt?.(x, y, z);
        if (runtimeId !== undefined) {
            const known = this.lightByRuntimeId.get(runtimeId);
            if (known !== undefined) return known;
        }

        const block = this.view.blockAt(x, y, z);
        if (block === undefined) return undefined;

        const properties = this.lightOf(block);
        if (runtimeId !== undefined) this.lightByRuntimeId.set(runtimeId, properties);

        return properties;
    }
}
