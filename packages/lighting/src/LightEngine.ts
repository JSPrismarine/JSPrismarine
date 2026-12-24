import type { BlockLightProperties, BlockLightView, LightSectionBlocks, LightSectionHint } from './BlockLightView';
import { CHUNK_COLUMN_COUNT, CHUNK_SIZE, chunkOf, columnKeyOf, heightmapIndexOf } from './coordinates';
import { LightColumn, LightSections } from './LightColumn';
import { LightQueue } from './LightQueue';
import type { LightNode, QueuedColumn } from './LightQueue';
import { LightSection, MAX_LIGHT_LEVEL, SECTION_SIZE, SECTION_VOLUME } from './LightSection';
import { LightingErrors } from '@jsprismarine/errors/lighting';

/** A world block position. */
export interface BlockPosition {
    /** World x. */
    readonly x: number;
    /** World y. */
    readonly y: number;
    /** World z. */
    readonly z: number;
}

/** How much light work is outstanding. */
export interface LightQueueDepth {
    /** Nodes waiting in the increase and decrease queues. Zero means the light has settled. */
    readonly queued: number;
    /**
     * Chunk columns that propagation reached and could not enter because they are not loaded. Their
     * light is computed when {@link LightEngine.onChunkLoaded} announces them.
     */
    readonly deferred: number;
}

/** What one {@link LightEngine.flush} call did and what is left. */
export interface LightFlushResult extends LightQueueDepth {
    /** Nodes taken off a queue during the call, never more than the budget. */
    readonly processed: number;
}

/**
 * The light sections of one chunk column whose levels changed since they were last taken, by
 * layer: each a section y, the block y shifted right by 4.
 */
export interface LightSectionChanges {
    readonly chunkX: number;
    readonly chunkZ: number;
    readonly sky: ReadonlySet<number>;
    readonly block: ReadonlySet<number>;
}

/** One section's light, its levels packed two per byte as {@link LightSection.toBytes} writes them. */
export interface SectionLight {
    /** The section y, the block y shifted right by 4. */
    readonly y: number;
    readonly levels: Uint8Array<ArrayBuffer>;
}

/**
 * A chunk column's light, as {@link LightEngine.exportChunk} takes it out of one engine and
 * {@link LightEngine.adoptChunk} puts it into another. Plain data, so it crosses a thread.
 */
export interface ChunkLight {
    /** One past the highest dampening block of each of the 256 block columns, `x * 16 + z`. */
    readonly heightmap: Int32Array<ArrayBuffer>;
    /** The block light sections that hold any light. */
    readonly block: readonly SectionLight[];
    /** The stored sky light sections; sky light at or above the heightmap is 15 and not stored. */
    readonly sky: readonly SectionLight[];
}

/** The block light layer, which floods out of emitting blocks. */
const BLOCK_LAYER = 0;
/** The sky light layer, which floods down from the open sky. */
const SKY_LAYER = 1;

type LightLayer = typeof BLOCK_LAYER | typeof SKY_LAYER;

/**
 * The six neighbor offsets, the four horizontal ones first so a loop can stop after them. They come
 * in opposite pairs, so the direction back is the direction with its lowest bit flipped.
 */
const HORIZONTAL_DIRECTIONS = 4;
const ALL_DIRECTIONS = 6;
const OFFSET_X = Int8Array.of(-1, 1, 0, 0, 0, 0);
const OFFSET_Z = Int8Array.of(0, 0, -1, 1, 0, 0);
const OFFSET_Y = Int8Array.of(0, 0, 0, 0, -1, 1);
/** Whether the engine holds a column and the ones north and south of it. */
const holdsRow = (column: LightColumn | undefined): boolean =>
    column !== undefined && column.beside[2] !== undefined && column.beside[3] !== undefined;
/** A bit for each direction, as {@link LightSection.darkerAround} answers. */
const EVERY_DIRECTION = (1 << ALL_DIRECTIONS) - 1;

/** The place of a world position in its section, as {@link LightSection.getAtIndex} counts it. */
const cellOf = (x: number, y: number, z: number): number => ((x & 15) << 8) | ((z & 15) << 4) | (y & 15);
/** What a step in each direction adds to {@link cellOf} while it stays in the section. */
const CELL_STEP = Int16Array.of(-0x100, 0x100, -0x10, 0x10, -1, 1);
/** The bits of a cell that hold the coordinate each direction moves along. */
const CELL_AXIS = Int16Array.of(0xf00, 0xf00, 0xf0, 0xf0, 0xf, 0xf);
/** What those bits hold on the face each direction leaves the section through. */
const CELL_FACE = Int16Array.of(0, 0xf00, 0, 0xf0, 0, 0xf);

/**
 * The server's internal light model: a block light layer that floods out of emitters and a sky
 * light layer that falls from the open sky, both kept current as blocks change and both advanced in
 * bounded steps so a tick cannot stall.
 *
 * These levels never reach a Bedrock player. The Bedrock protocol has no light packet and neither
 * `LevelChunkPacket` nor `SubChunkPacket` carries light arrays, so the connected client computes
 * and renders light itself from the block palette it already has. A Java Edition client is sent
 * them, in its chunks and again for each section {@link LightEngine.takeChangedSections} names. The server keeps its own copy for
 * the three rules that read it: mob spawning, crop growth, and daylight detectors. Where the two
 * models disagree, the player sees the client's answer and the server acts on this one.
 *
 * Java's directional opacity, which lets a slab, a stair or a piston pass light in some directions
 * and not others, is deliberately not implemented. Bedrock's block data expresses one
 * `minecraft:light_dampening` scalar per state with no direction, the Bedrock client applies that
 * scalar, and a server that modeled Java's per-face rule would compute light the client contradicts
 * for every slab and stair in the world.
 *
 * The engine reads the world through an injected {@link BlockLightView} and holds no reference to
 * chunk, block or world classes. The server has to announce a chunk with
 * {@link LightEngine.onChunkLoaded} before the engine stores light in it.
 */
export class LightEngine {
    private readonly columns = new Map<number, LightColumn>();
    /**
     * The column {@link LightEngine.columnAt} found last. A flood step's six neighbors are almost
     * always in the chunk it is already in, and a column key is too wide to be a small integer,
     * so a lookup by key builds a heap number each time.
     */
    private lastChunkX = Number.NaN;
    private lastChunkZ = Number.NaN;
    private lastColumn: LightColumn | undefined;
    /** Queued nodes of all four queues by chunk column; see {@link LightEngine.isSettledAround}. */
    private readonly queuedByColumn = new Map<number, QueuedColumn>();
    private readonly blockIncreases = new LightQueue(this.queuedByColumn);
    private readonly skyIncreases = new LightQueue(this.queuedByColumn);
    private readonly blockDecreases = new LightQueue(this.queuedByColumn);
    private readonly skyDecreases = new LightQueue(this.queuedByColumn);
    private readonly awaitingChunks = new Set<number>();
    /** The sections whose levels changed since {@link LightEngine.takeChangedSections}, by column. */
    private readonly changed = new Map<
        number,
        { readonly chunkX: number; readonly chunkZ: number; readonly sky: Set<number>; readonly block: Set<number> }
    >();
    /** The section {@link LightEngine.markChanged} recorded last, which it skips recording again. */
    private lastMarkedLayer = -1;
    private lastMarkedSection = 0;
    private lastMarkedX = 0;
    private lastMarkedZ = 0;
    private readonly minY: number;
    private readonly maxY: number;
    private readonly hasSkyLight: boolean;
    /** The y of the dimension's lowest section, and how many sections tall it is. */
    private readonly lowestSection: number;
    private readonly sectionCount: number;
    /** Counts the flushes and chunk scans, for {@link LightEngine.blocksOf} to tell one from the next. */
    private pass = 0;

    public constructor(private readonly view: BlockLightView) {
        this.minY = view.minY;
        this.maxY = view.maxY;
        this.hasSkyLight = view.hasSkyLight;
        this.lowestSection = view.minY >> 4;
        this.sectionCount = ((view.maxY - 1) >> 4) - this.lowestSection + 1;
    }

    /** Whether this engine currently holds lighting for a chunk column. */
    public hasChunk(chunkX: number, chunkZ: number): boolean {
        return this.columns.has(columnKeyOf(chunkX, chunkZ));
    }

    /** Whether this engine currently holds lighting for a chunk column and the eight around it. */
    public hasChunksAround(chunkX: number, chunkZ: number): boolean {
        const column = this.columnAt(chunkX * CHUNK_SIZE, chunkZ * CHUNK_SIZE);
        return holdsRow(column) && holdsRow(column?.beside[0]) && holdsRow(column?.beside[1]);
    }

    /** The work the engine still has to do. {@link LightEngine.flush} returns the same numbers. */
    public get pending(): LightQueueDepth {
        return { queued: this.queuedNodes, deferred: this.awaitingChunks.size };
    }

    /**
     * Whether a lit chunk's light is still moving: it or a neighbor has a node queued. Light
     * reaches at most fifteen blocks, so queued work further away cannot change it.
     *
     * Java only ticks a chunk once its `light` status is done; this is the same question asked
     * of a chunk this engine floods behind a per-tick budget. An unlit chunk is not flooding.
     */
    public isFloodingAround(chunkX: number, chunkZ: number): boolean {
        if (!this.columns.has(columnKeyOf(chunkX, chunkZ)) || this.queuedByColumn.size === 0) return false;
        for (let dx = -1; dx <= 1; dx++) {
            for (let dz = -1; dz <= 1; dz++) {
                if (this.queuedByColumn.has(columnKeyOf(chunkX + dx, chunkZ + dz))) return true;
            }
        }
        return false;
    }

    /**
     * Whether a chunk has been lit and its light is final; see {@link LightEngine.isFloodingAround}.
     */
    public isSettledAround(chunkX: number, chunkZ: number): boolean {
        return this.columns.has(columnKeyOf(chunkX, chunkZ)) && !this.isFloodingAround(chunkX, chunkZ);
    }

    /**
     * The block light at a world position, 0 to 15.
     * @param {number} x - World x.
     * @param {number} y - World y.
     * @param {number} z - World z.
     * @returns {number} The level, or 0 for a position in a column the engine has not been told
     * about. Check that the chunk is loaded before reading a 0 as darkness.
     */
    public getBlockLight(x: number, y: number, z: number): number {
        const column = this.columnAt(x, z);

        return column === undefined ? 0 : this.read(BLOCK_LAYER, column, x, y, z);
    }

    /**
     * The sky light at a world position, 0 to 15, before the time of day and the weather scale it.
     * The daylight cycle multiplies this number; it does not change it.
     * @param {number} x - World x.
     * @param {number} y - World y.
     * @param {number} z - World z.
     * @returns {number} The level, 0 in a dimension with no sky and 0 for a position in a column the
     * engine has not been told about.
     */
    public getSkyLight(x: number, y: number, z: number): number {
        const column = this.columnAt(x, z);

        return column === undefined ? 0 : this.read(SKY_LAYER, column, x, y, z);
    }

    /**
     * One section's light, every level {@link LightEngine.getSkyLight} or
     * {@link LightEngine.getBlockLight} would return for its 4096 blocks, read in one call.
     *
     * A Java Edition chunk carries both layers for every section, and reading them one block at a
     * time cost a column lookup and a call per block, which made sending chunks to a Java player
     * most of what a busy server did.
     * @param {'sky' | 'block'} layer - Which layer.
     * @param {number} chunkX - The chunk x.
     * @param {number} sectionY - The section's y, the block y shifted right by 4.
     * @param {number} chunkZ - The chunk z.
     * @returns {Uint8Array | undefined} 4096 levels, one a byte, y slowest, then z, then x, as
     *   Java orders a section; or undefined when every one is 0, which is also the answer for a
     *   column the engine has not been told about.
     */
    public getSectionLight(
        layer: 'sky' | 'block',
        chunkX: number,
        sectionY: number,
        chunkZ: number
    ): Uint8Array | undefined {
        if (layer === 'sky' && !this.hasSkyLight) return undefined;
        const column = this.columns.get(columnKeyOf(chunkX, chunkZ));
        if (column === undefined) return undefined;
        const section = (layer === 'sky' ? column.sky : column.block).at(sectionY);
        const baseY = sectionY << 4;
        const levels = new Uint8Array(SECTION_VOLUME);
        let lit = false;
        for (let x = 0; x < SECTION_SIZE; x++) {
            for (let z = 0; z < SECTION_SIZE; z++) {
                // Sky light at and above the heightmap is 15 and never stored; see `read`.
                const open = layer === 'sky' ? column.heightmap[heightmapIndexOf(x, z)]! - baseY : SECTION_SIZE;
                const stored = (x << 8) | (z << 4);
                for (let y = 0; y < SECTION_SIZE; y++) {
                    const level = y >= open ? MAX_LIGHT_LEVEL : (section?.getAtIndex(stored | y) ?? 0);
                    if (level === 0) continue;
                    levels[(y << 8) | (z << 4) | x] = level;
                    lit = true;
                }
            }
        }
        return lit ? levels : undefined;
    }

    /**
     * Takes a chunk into the light model and computes its light from scratch: it builds the sky
     * heightmap, makes every emitter in the column a source, and re-seeds across the border of each
     * loaded neighbor so light that stopped at the chunk's edge while it was absent flows in.
     *
     * Calling this for a chunk the engine already holds discards that chunk's stored light and
     * computes it again, which is how a caller forces a full recompute.
     * @param {number} chunkX - The chunk x.
     * @param {number} chunkZ - The chunk z.
     */
    public onChunkLoaded(chunkX: number, chunkZ: number): void {
        this.pass++;
        const column = this.fileColumn(
            chunkX,
            chunkZ,
            new Int32Array(CHUNK_COLUMN_COUNT).fill(this.minY),
            this.noSections(),
            this.noSections()
        );

        const baseX = chunkX * CHUNK_SIZE;
        const baseZ = chunkZ * CHUNK_SIZE;
        // Asked of the view once a section, and null for one it has not been asked about.
        const hints: (LightSectionHint | null | undefined)[] = Array.from({ length: this.sectionCount }, () => null);
        const hintAt = (sectionY: number): LightSectionHint | undefined => {
            const place = sectionY - this.lowestSection;
            let hint = hints[place];
            if (hint === null) {
                hint = this.view.sectionHintAt?.(chunkX, sectionY, chunkZ);
                hints[place] = hint;
            }
            return hint;
        };
        for (let localX = 0; localX < CHUNK_SIZE; localX++) {
            for (let localZ = 0; localZ < CHUNK_SIZE; localZ++) {
                this.scanColumn(column, baseX + localX, baseZ + localZ, hintAt);
            }
        }

        if (this.hasSkyLight) {
            for (let localX = 0; localX < CHUNK_SIZE; localX++) {
                for (let localZ = 0; localZ < CHUNK_SIZE; localZ++) {
                    this.seedSkySources(column, baseX + localX, baseZ + localZ);
                }
            }
        }

        this.seedNeighborBorders(column);
    }

    /**
     * A copy of the light this engine holds for a chunk, or undefined for one it does not hold.
     * Sections that hold no light are left out.
     *
     * For {@link LightEngine.adoptChunk}, export only once the chunk's light has settled: flush
     * until nothing is queued, as {@link firstLightOf} does. A queued node is not exported, and
     * the adopting engine queues only the chunk's border, so light still on its way inside the
     * chunk would never arrive.
     * @param {number} chunkX - The chunk x.
     * @param {number} chunkZ - The chunk z.
     */
    public exportChunk(chunkX: number, chunkZ: number): ChunkLight | undefined {
        const column = this.columns.get(columnKeyOf(chunkX, chunkZ));
        if (column === undefined) return undefined;

        const lightOf = (sections: LightSections): SectionLight[] =>
            sections.lit().map(([y, section]) => ({ y, levels: section.toBytes() }));
        return {
            heightmap: column.heightmap.slice(),
            block: lightOf(column.block),
            sky: lightOf(column.sky)
        };
    }

    /**
     * Takes a chunk into the light model with light computed elsewhere, as a generation worker
     * computes a chunk's first light with {@link firstLightOf}, instead of scanning it as
     * {@link LightEngine.onChunkLoaded} does.
     *
     * That light was computed with no neighbors, so the light that crosses the chunk's border
     * is still to come. Light only ever rises while a chunk floods for the first time, and each
     * cell ends at its brightest path from a source whatever order the floods run in. Re-seeding
     * the border planes therefore finishes the job and gives every cell the level a scan would
     * have: the neighbors' planes into the chunk, as a scan does, and the chunk's own planes out
     * of it, which a scan's own flood would have crossed. Only the border is queued, where a scan
     * queues every source in the chunk.
     *
     * The light must be settled: exported after a flush that left nothing queued, as
     * {@link firstLightOf} exports it. Only the border is queued here, so light still on its way
     * inside the chunk would never arrive. The chunk's blocks must be the ones the light was
     * computed from. A block that changed since goes through {@link LightEngine.onBlockChanged}
     * after this call, as any later change does.
     * @param {number} chunkX - The chunk x.
     * @param {number} chunkZ - The chunk z.
     * @param light - The chunk's light computed alone; its buffers are copied.
     * @throws {RangeError} When the heightmap or a section is not the shape this engine stores.
     */
    public adoptChunk(chunkX: number, chunkZ: number, light: ChunkLight): void {
        if (light.heightmap.length !== CHUNK_COLUMN_COUNT) {
            throw new LightingErrors.InvalidChunkHeightmap({
                length: light.heightmap.length,
                expected: CHUNK_COLUMN_COUNT
            });
        }
        const block = this.noSections();
        for (const { y, levels } of light.block) block.put(y, LightSection.fromBytes(levels));
        const sky = this.noSections();
        for (const { y, levels } of light.sky) sky.put(y, LightSection.fromBytes(levels));
        const column = this.fileColumn(chunkX, chunkZ, light.heightmap.slice(), block, sky);

        // A scan marks every section its flood writes; these were written somewhere else.
        const baseX = chunkX * CHUNK_SIZE;
        const baseZ = chunkZ * CHUNK_SIZE;
        for (const sectionY of block.ys()) this.markChanged(BLOCK_LAYER, baseX, sectionY, baseZ);
        for (const sectionY of sky.ys()) this.markChanged(SKY_LAYER, baseX, sectionY, baseZ);

        this.seedNeighborBorders(column);
        this.seedOwnBorders(column);
    }

    /**
     * Drops a chunk's stored light. Light in the neighbors that came from this chunk is left as it
     * is; it is recomputed when the chunk comes back, because {@link LightEngine.onChunkLoaded}
     * re-seeds across the border.
     * @param {number} chunkX - The chunk x.
     * @param {number} chunkZ - The chunk z.
     */
    public onChunkUnloaded(chunkX: number, chunkZ: number): void {
        const key = columnKeyOf(chunkX, chunkZ);
        const column = this.columns.get(key);
        this.columns.delete(key);
        for (let direction = 0; direction < HORIZONTAL_DIRECTIONS; direction++) {
            const beside = column?.beside[direction];
            if (beside !== undefined) beside.beside[direction ^ 1] = undefined;
        }
        this.changed.delete(key);
        this.lastMarkedLayer = -1;
        this.forgetLastColumn();
    }

    /**
     * The sections whose light changed since the last call, which a client that keeps its own
     * copy of the light, as a Java Edition client does, has to be sent again. A section counts
     * when a stored level in it changed, or when a column's open sky moved through it. Taking
     * them clears the record.
     * @returns {LightSectionChanges[]} One entry for each column with a changed section.
     */
    public takeChangedSections(): LightSectionChanges[] {
        const changes = [...this.changed.values()];
        this.changed.clear();
        this.lastMarkedLayer = -1;
        return changes;
    }

    /** Records that a section's light changed, for {@link LightEngine.takeChangedSections}. */
    private markChanged(layer: LightLayer, x: number, sectionY: number, z: number): void {
        const chunkX = chunkOf(x);
        const chunkZ = chunkOf(z);
        // A flood writes one section many times in a row, and the record already holds it.
        if (
            layer === this.lastMarkedLayer &&
            sectionY === this.lastMarkedSection &&
            chunkX === this.lastMarkedX &&
            chunkZ === this.lastMarkedZ
        )
            return;
        this.lastMarkedLayer = layer;
        this.lastMarkedSection = sectionY;
        this.lastMarkedX = chunkX;
        this.lastMarkedZ = chunkZ;
        const key = columnKeyOf(chunkX, chunkZ);
        let column = this.changed.get(key);
        if (column === undefined) {
            column = { chunkX, chunkZ, sky: new Set(), block: new Set() };
            this.changed.set(key, column);
        }
        (layer === SKY_LAYER ? column.sky : column.block).add(sectionY);
    }

    /** Records the sky sections a column's open sky moved through, between its old and new height. */
    private markSkyMoved(x: number, z: number, from: number, to: number): void {
        const low = Math.min(from, to);
        const high = Math.max(from, to);
        for (let sectionY = low >> 4; sectionY <= (high - 1) >> 4; sectionY++)
            this.markChanged(SKY_LAYER, x, sectionY, z);
    }

    /**
     * Queues the smallest piece of work that makes both layers correct again after one block
     * changed. Nothing is computed here; {@link LightEngine.flush} does the computing.
     *
     * The sky layer is patched rather than rebuilt: the column's heightmap entry moves only when
     * the change was at or above the highest light-blocking block, and the only scan is the walk
     * down the column that finds the next blocker after the top one is broken.
     *
     * A change that alters neither emission nor dampening queues nothing, so a server can call this
     * for every block change without filtering first.
     * @param {BlockPosition} position - Where the block changed.
     * @param {BlockLightProperties} oldState - The light properties of the block that was there.
     * @param {BlockLightProperties} newState - The light properties of the block that is there now.
     */
    public onBlockChanged(
        position: BlockPosition,
        oldState: BlockLightProperties,
        newState: BlockLightProperties
    ): void {
        const { x, y, z } = position;
        if (y < this.minY || y >= this.maxY) return;
        if (oldState.lightEmission === newState.lightEmission && oldState.lightDampening === newState.lightDampening) {
            return;
        }

        const column = this.columnAt(x, z);
        if (column === undefined) return;

        this.changeBlockLight(column, x, y, z, newState);
        if (this.hasSkyLight) this.changeSkyLight(column, x, y, z, oldState, newState);
    }

    /**
     * Advances the light by at most `budget` queue nodes and reports what is left, so a tick can
     * spend a fixed amount of time on light and decide from the result whether to come back.
     *
     * Every decrease node runs before any increase node, which is what makes a removed light source
     * darken its neighborhood before the surviving sources fill it in again. Stopping mid-flush
     * leaves the light part way through that sequence: levels are readable but not yet correct, and
     * they become correct once `queued` reaches 0.
     * @param {number} [budget] - The most nodes to process. Unbounded when omitted.
     * @returns {LightFlushResult} The work done and the work left.
     * @throws {RangeError} When the budget is negative or not a number.
     */
    public flush(budget: number = Number.POSITIVE_INFINITY): LightFlushResult {
        if (Number.isNaN(budget) || budget < 0) {
            throw new LightingErrors.InvalidFlushBudget({ budget });
        }

        this.pass++;
        let processed = 0;
        while (processed < budget) {
            if (this.blockDecreases.size > 0) this.stepDecrease(BLOCK_LAYER);
            else if (this.skyDecreases.size > 0) this.stepDecrease(SKY_LAYER);
            else if (this.blockIncreases.size > 0) this.stepIncrease(BLOCK_LAYER);
            else if (this.skyIncreases.size > 0) this.stepIncrease(SKY_LAYER);
            else break;

            processed++;
        }

        return { processed, queued: this.queuedNodes, deferred: this.awaitingChunks.size };
    }

    /**
     * Finishes the light of one chunk and leaves the rest of the queue alone: runs every node
     * queued in the chunk and its eight neighbors, and every node those queue there. Afterwards
     * {@link LightEngine.isFloodingAround} is false for the chunk and it holds the levels a full
     * {@link LightEngine.flush} gives it, because light reaches at most fifteen blocks and no node
     * further out can change a level in it.
     *
     * The nodes it runs depend on the work queued around the chunk, and not on how much is queued
     * elsewhere. A flood that leaves the nine chunks stays queued for `flush`.
     *
     * A decrease in the nine chunks still runs before an increase there. A decrease queued further
     * out has not run yet, so the light it will take away can still stand in the eight neighbors,
     * never in the chunk itself.
     * @param {number} chunkX - The chunk x.
     * @param {number} chunkZ - The chunk z.
     * @param {number} [budget] - The most nodes to run. Unbounded when omitted. A call that stops
     * at its budget leaves the chunk flooding, and a later call carries on.
     * @returns {LightFlushResult} The nodes it ran and the work left in the whole queue.
     * @throws {RangeError} When the budget is negative or not a number.
     */
    public settleAround(chunkX: number, chunkZ: number, budget: number = Number.POSITIVE_INFINITY): LightFlushResult {
        if (Number.isNaN(budget) || budget < 0) {
            throw new LightingErrors.InvalidSettleBudget({ budget });
        }

        this.pass++;
        let processed = 0;
        if (this.queuedByColumn.size > 0) {
            for (const layer of [BLOCK_LAYER, SKY_LAYER] as const) {
                processed += this.settleQueue(layer, false, chunkX, chunkZ, budget - processed);
                processed += this.settleQueue(layer, true, chunkX, chunkZ, budget - processed);
            }
        }

        return { processed, queued: this.queuedNodes, deferred: this.awaitingChunks.size };
    }

    private get queuedNodes(): number {
        return this.blockDecreases.size + this.skyDecreases.size + this.blockIncreases.size + this.skyIncreases.size;
    }

    /** The queue of the positions whose light has yet to spread, in one layer. */
    private increasesOf(layer: LightLayer): LightQueue {
        return layer === SKY_LAYER ? this.skyIncreases : this.blockIncreases;
    }

    /** The queue of the positions whose light went away, in one layer. */
    private decreasesOf(layer: LightLayer): LightQueue {
        return layer === SKY_LAYER ? this.skyDecreases : this.blockDecreases;
    }

    private columnAt(x: number, z: number): LightColumn | undefined {
        const chunkX = chunkOf(x);
        const chunkZ = chunkOf(z);
        if (chunkX === this.lastChunkX && chunkZ === this.lastChunkZ) return this.lastColumn;

        const column = this.columns.get(columnKeyOf(chunkX, chunkZ));
        this.lastChunkX = chunkX;
        this.lastChunkZ = chunkZ;
        this.lastColumn = column;
        return column;
    }

    private forgetLastColumn(): void {
        this.lastChunkX = Number.NaN;
        this.lastChunkZ = Number.NaN;
        this.lastColumn = undefined;
    }

    /** The light of a layer nothing has lit yet. */
    private noSections(): LightSections {
        return new LightSections(this.lowestSection, this.sectionCount);
    }

    /** Files a chunk's light, in place of any the engine held for it, and joins it to the columns beside it. */
    private fileColumn(
        chunkX: number,
        chunkZ: number,
        heightmap: Int32Array,
        block: LightSections,
        sky: LightSections
    ): LightColumn {
        const key = columnKeyOf(chunkX, chunkZ);
        const column = new LightColumn(chunkX, chunkZ, heightmap, block, sky, this.sectionCount);
        this.awaitingChunks.delete(key);
        this.columns.set(key, column);
        for (let direction = 0; direction < HORIZONTAL_DIRECTIONS; direction++) {
            const beside = this.columns.get(columnKeyOf(chunkX + OFFSET_X[direction]!, chunkZ + OFFSET_Z[direction]!));
            column.beside[direction] = beside;
            if (beside !== undefined) beside.beside[direction ^ 1] = column;
        }
        this.forgetLastColumn();
        return column;
    }

    /** The column holding a position one step from a column's own blocks: the column itself or the one beside it. */
    private columnToward(column: LightColumn, direction: number, x: number, z: number): LightColumn | undefined {
        return chunkOf(x) === column.chunkX && chunkOf(z) === column.chunkZ ? column : column.beside[direction];
    }

    /**
     * One section's blocks, or `undefined` when the view has not loaded the chunk. The view is asked
     * once a section for each flush or scan, during which no block changes.
     */
    private blocksOf(column: LightColumn, sectionY: number): LightSectionBlocks | undefined {
        const { blocks } = column;
        if (column.pass !== this.pass) {
            column.pass = this.pass;
            blocks.fill(undefined);
        }
        const place = sectionY - this.lowestSection;
        let section = blocks[place];
        if (section === undefined) {
            section = this.readSection(column.chunkX, sectionY, column.chunkZ);
            blocks[place] = section;
        }
        return section;
    }

    private readSection(chunkX: number, sectionY: number, chunkZ: number): LightSectionBlocks | undefined {
        const { view } = this;
        if (view.sectionAt !== undefined) return view.sectionAt(chunkX, sectionY, chunkZ);

        const baseX = chunkX * CHUNK_SIZE;
        const baseY = sectionY * SECTION_SIZE;
        const baseZ = chunkZ * CHUNK_SIZE;
        const corner = view.blockAt(baseX, Math.max(baseY, this.minY), baseZ);
        if (corner === undefined) return undefined;
        // The view answers for the whole chunk or for none of it.
        return {
            at: (index) => view.blockAt(baseX + (index >> 8), baseY + (index & 15), baseZ + ((index >> 4) & 15))!
        };
    }

    private heightAt(column: LightColumn, x: number, z: number): number {
        return column.heightmap[heightmapIndexOf(x & 15, z & 15)]!;
    }

    private read(layer: LightLayer, column: LightColumn, x: number, y: number, z: number): number {
        return this.levelAt(layer, column, y, cellOf(x, y, z));
    }

    /**
     * The level at a position of a column.
     * @param cell - The position's {@link cellOf}, whose upper eight bits are the block column's
     *   place in the heightmap.
     */
    private levelAt(layer: LightLayer, column: LightColumn, y: number, cell: number): number {
        if (layer === SKY_LAYER) {
            if (!this.hasSkyLight) return 0;
            if (y >= column.heightmap[cell >> 4]!) return MAX_LIGHT_LEVEL;
        }

        const section = (layer === SKY_LAYER ? column.sky : column.block).at(y >> 4);

        return section === undefined ? 0 : section.getAtIndex(cell);
    }

    private write(layer: LightLayer, column: LightColumn, x: number, y: number, z: number, level: number): void {
        // Sky light at or above the heightmap is a constant 15 that is never stored, so a write
        // there would be either redundant or a bug; drop it either way.
        if (layer === SKY_LAYER && y >= this.heightAt(column, x, z)) return;

        const sections = layer === SKY_LAYER ? column.sky : column.block;
        const sectionY = y >> 4;
        let section = sections.at(sectionY);
        if (section === undefined) {
            if (level === 0) return;
            section = new LightSection();
            sections.put(sectionY, section);
        }

        if (section.getAtIndex(cellOf(x, y, z)) === level) return;
        section.set(x & 15, y & 15, z & 15, level);
        this.markChanged(layer, x, sectionY, z);
    }

    /** The block light a block holds on its own. */
    private sourceLevel(block: BlockLightProperties): number {
        return Math.min(block.lightEmission, MAX_LIGHT_LEVEL);
    }

    /**
     * One downward walk of a block column: records the heightmap entry and seeds every emitter.
     *
     * The walk starts at {@link BlockLightView.topOfColumn} where the view answers it. This is
     * the engine's hottest loop by a wide margin - it is every block of every column of every
     * chunk that loads - and in an Overworld most of what it would otherwise read is the two
     * hundred blocks of open sky above the ground, which neither emit nor dampen and so move
     * neither the heightmap nor a source.
     */
    private scanColumn(
        column: LightColumn,
        x: number,
        z: number,
        hintAt: (sectionY: number) => LightSectionHint | undefined
    ): void {
        let height = this.minY;
        const top = Math.min(this.view.topOfColumn?.(x, z) ?? this.maxY, this.maxY);

        for (let sectionY = (top - 1) >> 4; sectionY >= this.lowestSection; sectionY--) {
            const hint = hintAt(sectionY);
            if (hint?.allTransparent && !hint.mayEmit) continue;
            // Under the height, a section that emits nothing has nothing left to find: most of a
            // column is stone, and this is what keeps a chunk load from reading all of it.
            if (hint?.mayEmit === false && height !== this.minY) continue;

            const blocks = this.blocksOf(column, sectionY);
            if (blocks === undefined) continue;

            const fromY = Math.max(this.minY, sectionY << 4);
            const toY = Math.min(top, (sectionY + 1) << 4);
            for (let y = toY - 1; y >= fromY; y--) {
                const block = blocks.at(cellOf(x, y, z));

                if (!hint?.allTransparent && height === this.minY && block.lightDampening > 0) {
                    height = y + 1;
                    if (hint?.mayEmit === false) break;
                }

                if (hint?.mayEmit !== false && block.lightEmission > 0) {
                    this.write(BLOCK_LAYER, column, x, y, z, this.sourceLevel(block));
                    this.blockIncreases.push(x, y, z);
                }
            }
        }

        column.heightmap[heightmapIndexOf(x & 15, z & 15)] = height;
    }

    /**
     * Queues the sky sources of one block column.
     *
     * Everything at or above the heightmap holds 15, but only two kinds of cell have anywhere to
     * send it: the cell at the heightmap, which lights the column below, and the cells facing a
     * horizontal neighbor whose own heightmap is higher, which light that neighbor sideways. The
     * seed range is therefore the column's own height up to the tallest of its four neighbors, which
     * is the local relief rather than the height of the world.
     */
    private seedSkySources(column: LightColumn, x: number, z: number): void {
        const height = this.heightAt(column, x, z);
        let top = height + 1;
        for (let direction = 0; direction < HORIZONTAL_DIRECTIONS; direction++) {
            const neighborX = x + OFFSET_X[direction]!;
            const neighborZ = z + OFFSET_Z[direction]!;
            const neighbor = this.columnToward(column, direction, neighborX, neighborZ);
            if (neighbor === undefined) continue;

            const neighborHeight = this.heightAt(neighbor, neighborX, neighborZ);
            if (neighborHeight > top) top = neighborHeight;
        }

        for (let y = height; y < top; y++) this.skyIncreases.push(x, y, z);
    }

    /**
     * Re-seeds the four border planes of a chunk that just loaded, from the neighbor's side, so the
     * light already standing next to the chunk flows into it.
     */
    private seedNeighborBorders(column: LightColumn): void {
        const baseX = column.chunkX * CHUNK_SIZE;
        const baseZ = column.chunkZ * CHUNK_SIZE;
        const last = CHUNK_SIZE - 1;
        const [west, east, north, south] = column.beside;

        this.seedBorderPlane(west, baseX - 1, baseX - 1, baseZ, baseZ + last);
        this.seedBorderPlane(east, baseX + CHUNK_SIZE, baseX + CHUNK_SIZE, baseZ, baseZ + last);
        this.seedBorderPlane(north, baseX, baseX + last, baseZ - 1, baseZ - 1);
        this.seedBorderPlane(south, baseX, baseX + last, baseZ + CHUNK_SIZE, baseZ + CHUNK_SIZE);
    }

    /**
     * Re-seeds the four edge planes of a chunk whose light arrived computed alone, from its own
     * side, so its light flows into the neighbors it was computed without, as a scan's flood would
     * have carried it across.
     *
     * Every lit cell of the planes is queued, sky light included, which a neighbor's plane is not:
     * sky light that reached the edge sideways, under an overhang, would otherwise stop there. The
     * sky sources of the edge columns are queued again too: computed alone, they reached only as
     * high as the chunk's own columns, where a neighbor's taller column needs them as high as its own.
     */
    private seedOwnBorders(column: LightColumn): void {
        const baseX = column.chunkX * CHUNK_SIZE;
        const baseZ = column.chunkZ * CHUNK_SIZE;
        const last = CHUNK_SIZE - 1;

        this.seedBorderPlane(column, baseX, baseX, baseZ, baseZ + last, true);
        this.seedBorderPlane(column, baseX + last, baseX + last, baseZ, baseZ + last, true);
        this.seedBorderPlane(column, baseX, baseX + last, baseZ, baseZ, true);
        this.seedBorderPlane(column, baseX, baseX + last, baseZ + last, baseZ + last, true);
    }

    private seedBorderPlane(
        column: LightColumn | undefined,
        fromX: number,
        toX: number,
        fromZ: number,
        toZ: number,
        storedSky = false
    ): void {
        if (column === undefined) return;

        // Keep the former x/z/y enqueue order while avoiding an empty-height scan when no light
        // section exists there. Empty sections are dropped after their last level goes dark.
        const upward = (sections: LightSections) => sections.lit().sort(([a], [b]) => a - b);
        const blockSections = upward(column.block);
        const skySections = storedSky && this.hasSkyLight ? upward(column.sky) : [];

        for (let x = fromX; x <= toX; x++) {
            for (let z = fromZ; z <= toZ; z++) {
                this.seedLitCells(BLOCK_LAYER, blockSections, x, z);
                this.seedLitCells(SKY_LAYER, skySections, x, z);
                if (this.hasSkyLight) this.seedSkySources(column, x, z);
            }
        }
    }

    /** Queues every cell of one block column, in the given light sections, that holds more than 1. */
    private seedLitCells(
        layer: LightLayer,
        sections: readonly (readonly [number, LightSection])[],
        x: number,
        z: number
    ): void {
        const queue = this.increasesOf(layer);
        for (const [sectionY, section] of sections) {
            const fromY = Math.max(this.minY, sectionY << 4);
            const toY = Math.min(this.maxY, (sectionY + 1) << 4);
            for (let y = fromY; y < toY; y++) if (section.getAtIndex(cellOf(x, y, z)) > 1) queue.push(x, y, z);
        }
    }

    private changeBlockLight(
        column: LightColumn,
        x: number,
        y: number,
        z: number,
        newState: BlockLightProperties
    ): void {
        const previous = this.read(BLOCK_LAYER, column, x, y, z);
        const emission = this.sourceLevel(newState);
        this.write(BLOCK_LAYER, column, x, y, z, emission);

        if (previous > emission) this.blockDecreases.push(x, y, z, previous);
        if (emission > 0) this.blockIncreases.push(x, y, z);
        this.pushNeighbors(BLOCK_LAYER, x, y, z);
    }

    private changeSkyLight(
        column: LightColumn,
        x: number,
        y: number,
        z: number,
        oldState: BlockLightProperties,
        newState: BlockLightProperties
    ): void {
        const index = heightmapIndexOf(x & 15, z & 15);
        const oldHeight = column.heightmap[index]!;
        const newHeight = this.heightAfterChange(
            x,
            y,
            z,
            oldHeight,
            oldState.lightDampening > 0,
            newState.lightDampening > 0
        );

        if (newHeight > oldHeight) {
            // The column lost its open sky between the old height and the new blocker. Those cells
            // read 15 a moment ago, so every level they fed has to come down before the sky light
            // that reaches them through the new blocker can fill them in again.
            column.heightmap[index] = newHeight;
            this.markSkyMoved(x, z, oldHeight, newHeight);
            for (let gapY = oldHeight; gapY < newHeight; gapY++) {
                this.write(SKY_LAYER, column, x, gapY, z, 0);
                this.skyDecreases.push(x, gapY, z, MAX_LIGHT_LEVEL);
            }
        } else if (newHeight < oldHeight) {
            column.heightmap[index] = newHeight;
            this.markSkyMoved(x, z, oldHeight, newHeight);
        } else if (y < oldHeight) {
            const previous = this.read(SKY_LAYER, column, x, y, z);
            this.write(SKY_LAYER, column, x, y, z, 0);
            if (previous > 0) this.skyDecreases.push(x, y, z, previous);
        }

        if (newHeight === oldHeight) this.skyIncreases.push(x, y, z);
        else this.seedSkySources(column, x, z);
        this.pushNeighbors(SKY_LAYER, x, y, z);
    }

    /**
     * Where the column's heightmap entry lands after a block changed. The only case that costs a
     * scan is breaking the top blocker, which walks down to the next one.
     */
    private heightAfterChange(
        x: number,
        y: number,
        z: number,
        height: number,
        wasBlocking: boolean,
        isBlocking: boolean
    ): number {
        if (isBlocking) return y >= height ? y + 1 : height;
        if (!wasBlocking || y !== height - 1) return height;

        for (let scan = y - 1; scan >= this.minY; scan--) {
            const block = this.view.blockAt(x, scan, z);
            if (block !== undefined && block.lightDampening > 0) return scan + 1;
        }

        return this.minY;
    }

    private pushNeighbors(layer: LightLayer, x: number, y: number, z: number): void {
        const queue = this.increasesOf(layer);
        for (let direction = 0; direction < ALL_DIRECTIONS; direction++) {
            const neighborY = y + OFFSET_Y[direction]!;
            if (neighborY < this.minY || neighborY >= this.maxY) continue;

            queue.push(x + OFFSET_X[direction]!, neighborY, z + OFFSET_Z[direction]!);
        }
    }

    /**
     * Runs the nodes one queue holds in a chunk and its eight neighbors, and those they queue there.
     * @param raising - Whether to run the layer's increases, or else its decreases.
     * @param budget - The most nodes to run.
     * @returns How many it ran.
     */
    private settleQueue(layer: LightLayer, raising: boolean, chunkX: number, chunkZ: number, budget: number): number {
        const queue = raising ? this.increasesOf(layer) : this.decreasesOf(layer);
        queue.walkWithin(chunkX - 1, chunkX + 1, chunkZ - 1, chunkZ + 1);
        let processed = 0;
        while (processed < budget) {
            const node = queue.nextWithin();
            if (node === undefined) break;

            processed++;
            if (raising) this.increase(layer, node);
            else this.decrease(layer, node);
        }
        return processed;
    }

    private stepIncrease(layer: LightLayer): void {
        const node = this.increasesOf(layer).shift();
        if (node !== undefined) this.increase(layer, node);
    }

    private stepDecrease(layer: LightLayer): void {
        const node = this.decreasesOf(layer).shift();
        if (node !== undefined) this.decrease(layer, node);
    }

    /** Spreads one queued position's level to the neighbors it is brighter than. */
    private increase(layer: LightLayer, node: LightNode): void {
        const { x, y, z } = node;
        const column = this.columnAt(x, z);
        if (column === undefined) return;

        const cell = cellOf(x, y, z);
        const level = this.levelAt(layer, column, y, cell);
        if (level <= 1) return;

        // One look at the section's levels finds the neighbors in it that may gain something.
        const { minY, maxY } = this;
        const blocks = this.blocksOf(column, y >> 4);
        const light = (layer === SKY_LAYER ? column.sky : column.block).at(y >> 4);
        const darker =
            blocks === undefined || light === undefined ? EVERY_DIRECTION : light.darkerAround(cell, level - 1);
        for (let direction = 0; direction < ALL_DIRECTIONS; direction++) {
            if ((darker & (1 << direction)) === 0) continue;

            const neighborY = y + OFFSET_Y[direction]!;
            if (blocks !== undefined && (cell & CELL_AXIS[direction]!) !== CELL_FACE[direction]!) {
                // The step stays in the section, so in a chunk that is loaded.
                if (neighborY < minY || neighborY >= maxY) continue;

                this.raise(layer, column, neighborY, cell + CELL_STEP[direction]!, level);
                continue;
            }

            const neighborX = x + OFFSET_X[direction]!;
            const neighborZ = z + OFFSET_Z[direction]!;
            const neighborColumn = this.crossInto(column, direction, neighborX, neighborY, neighborZ);
            if (neighborColumn === undefined) continue;

            this.raise(layer, neighborColumn, neighborY, cellOf(neighborX, neighborY, neighborZ), level);
        }
    }

    /**
     * Raises a position to what a neighbor gives it and queues it, when that is more than it has.
     * @param cell - The position's {@link cellOf}.
     * @param level - The neighbor's level.
     */
    private raise(layer: LightLayer, column: LightColumn, y: number, cell: number, level: number): void {
        // Every step loses at least one level, so a position as bright as that gains nothing
        // whatever its block does, and the block is the dearer read.
        const known = this.levelAt(layer, column, y, cell);
        if (known >= level - 1) return;

        const target = level - Math.max(1, this.blocksOf(column, y >> 4)!.at(cell).lightDampening);
        if (known >= target) return;

        const x = (column.chunkX << 4) | (cell >> 8);
        const z = (column.chunkZ << 4) | ((cell >> 4) & 15);
        this.write(layer, column, x, y, z, target);
        this.increasesOf(layer).push(x, y, z);
    }

    /** Takes away the light one queued position gave its neighbors, and queues what fills in again. */
    private decrease(layer: LightLayer, node: LightNode): void {
        const { x, y, z, level: removed } = node;
        const column = this.columnAt(x, z);
        for (let direction = 0; direction < ALL_DIRECTIONS; direction++) {
            const neighborX = x + OFFSET_X[direction]!;
            const neighborY = y + OFFSET_Y[direction]!;
            const neighborZ = z + OFFSET_Z[direction]!;
            const neighborColumn = this.crossInto(column, direction, neighborX, neighborY, neighborZ);
            if (neighborColumn === undefined) continue;

            const neighborLevel = this.read(layer, neighborColumn, neighborX, neighborY, neighborZ);
            if (neighborLevel === 0) continue;

            if (neighborLevel >= removed) {
                // The neighbor is at least as bright as what went away, so it is lit by something
                // else and becomes the front of the re-propagation.
                this.increasesOf(layer).push(neighborX, neighborY, neighborZ);
                continue;
            }

            const source =
                layer === SKY_LAYER
                    ? 0
                    : this.sourceLevel(this.blockIn(neighborColumn, neighborX, neighborY, neighborZ));
            this.write(layer, neighborColumn, neighborX, neighborY, neighborZ, source);
            this.decreasesOf(layer).push(neighborX, neighborY, neighborZ, neighborLevel);
            if (source > 0) this.increasesOf(layer).push(neighborX, neighborY, neighborZ);
        }
    }

    /**
     * The column a propagation step may cross into, or `undefined` when it may not: outside the
     * dimension, in a chunk the view has not loaded, or in a column the engine does not hold. The
     * last two cases record the column so the step runs when the chunk arrives, which is what keeps
     * an unloaded neighbor from behaving like a wall: the light next to the border keeps its level
     * instead of being darkened against an imaginary surface.
     *
     * @param from - The column of the position the step leaves, when the engine holds it.
     */
    private crossInto(
        from: LightColumn | undefined,
        direction: number,
        x: number,
        y: number,
        z: number
    ): LightColumn | undefined {
        if (y < this.minY || y >= this.maxY) return undefined;

        const column = from === undefined ? this.columnAt(x, z) : this.columnToward(from, direction, x, z);
        if (column !== undefined && this.blocksOf(column, y >> 4) !== undefined) return column;

        this.awaitingChunks.add(columnKeyOf(chunkOf(x), chunkOf(z)));
        return undefined;
    }

    /** The block at a position {@link LightEngine.crossInto} let a step into. */
    private blockIn(column: LightColumn, x: number, y: number, z: number): BlockLightProperties {
        return this.blocksOf(column, y >> 4)!.at(cellOf(x, y, z));
    }
}
