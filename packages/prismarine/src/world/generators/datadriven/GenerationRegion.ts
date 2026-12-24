/**
 * The Java-shaped scratch buffer one chunk is generated in.
 *
 * Every stage above the chunk storage speaks Java Edition block states: the terrain sampler,
 * the surface pass, the carvers and the features all name Java identifiers with Java property
 * names. Translating per write would cost a mapping lookup for each of a chunk's roughly 18000
 * placements, so the whole chunk is built here and translated once at the end.
 *
 * The terrain passes write into the region. Structures and features do not: they are placed in a
 * `FeatureView` over finished regions, and what they wrote comes back here as patches.
 */
import type { BlockEntityRequest, BlockOracle, BlockPos, BlockState } from '@jsprismarine/features';
import type { BedrockBlockState } from '@jsprismarine/structures';
import type { ChunkTerrain, SurfaceChunk } from '@jsprismarine/worldgen';
import type { ChunkLight } from '@jsprismarine/lighting';
import { chunkLightBuffers } from '@jsprismarine/lighting/firstLight';

import type { BedrockSection } from './bedrockSections';
import { sectionBuffers } from './bedrockSections';
import { PrismarineGenerationErrors } from '@jsprismarine/errors/prismarine/generation';

const AIR = 'minecraft:air';
const AIR_STATE: BlockState = { name: AIR, properties: {} };

/** How a {@link GenerationRegion} is built. */
export interface GenerationRegionOptions {
    readonly chunkX: number;
    readonly chunkZ: number;
    /** The lowest y the dimension generates. */
    readonly minY: number;
    /** How many y levels the dimension generates. */
    readonly height: number;
    /** The static block facts. */
    readonly blocks: BlockOracle;
}

/**
 * One entry of the region's palette.
 *
 * Almost every block is a Java state, which is what the terrain, surface and feature stages
 * write. A block a structure template placed arrives already translated, because
 * `@jsprismarine/structures` answers in Bedrock states, so it carries both: the Bedrock state
 * the chunk gets, and the Java view the rest of generation reads it back through.
 */
export interface RegionBlock {
    readonly java: BlockState;
    /** Set only for a block a structure template placed. */
    readonly bedrock?: BedrockBlockState;
}

/** A block entity a feature attached to a block it placed, in world coordinates. */
export interface RegionBlockEntity {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** What the feature asked for, still naming Java's block entity type and loot table. */
    readonly request: BlockEntityRequest;
}

/** A block entity a later feature write removed, in world coordinates. */
export interface RegionBlockEntityRemoval {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** An entity a feature asked for, at the entity coordinates it stands on. */
export interface RegionEntitySpawn {
    /** The Java entity type the feature named, for example `minecraft:end_crystal`. */
    readonly type: string;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** Which way it faces, in degrees. */
    readonly yaw: number;
    /** The block an end crystal's beam points at, Java's `crystal_beam_target`. */
    readonly beamTarget?: BlockPos;
    /** Whether an end crystal renders its base plate; absent keeps the client default, true. */
    readonly showBottom?: boolean;
    /** Whether the entity ignores damage, Java's `crystal_invulnerable`. */
    readonly invulnerable?: boolean;
}

/**
 * The center chunk handed over as palette slots rather than as 98304 block states.
 *
 * What the Bedrock chunk is filled from. Translating per block costs one mapping lookup for each
 * of the column's blocks; translating the palette costs one for each of its few hundred entries,
 * and the index buffer is then copied section by section. That is the difference between work
 * proportional to the chunk and work proportional to the materials in it, and it is what makes
 * the handover cheap enough to sit on the main thread behind a worker pool.
 */
export interface CenterBlockSlots {
    /** The palette the slots index into. Slot 0 is air. */
    readonly palette: readonly RegionBlock[];
    /** One slot per block, indexed `(localX * 16 + localZ) * height + (y - minY)`. */
    readonly slots: Uint16Array;
    /** The highest y holding a non-air block per column, indexed `localX * 16 + localZ`. */
    readonly columnTops: Int32Array;
}

/** A chunk's Bedrock biome sections, compacted for a single worker transfer. */
export interface PackedBiomeSections {
    /** One id for a uniform section, or 4096 block ids for a nonuniform section. */
    readonly ids: Uint16Array<ArrayBuffer>;
    /** Start offsets for each section, with one trailing offset. */
    readonly offsets: Uint32Array<ArrayBuffer>;
}

/**
 * A region flattened into something `postMessage` moves rather than copies.
 *
 * What a `terrain` body in a worker hands back. Everything is a number, a plain object or an
 * `ArrayBuffer`: no class instance survives a structured clone, and a per-block object graph
 * costs the main thread 298 microseconds a chunk against 20 for this shape.
 *
 * The region's options do not travel. The block oracle, the biome lookup and the template source
 * are functions, and the thread receiving this has its own.
 */
export interface GenerationRegionPayload {
    readonly chunkX: number;
    readonly chunkZ: number;
    readonly minY: number;
    readonly height: number;
    /** How many chunks the region reaches past its own, which the stored tiles carry too. */
    readonly radius: 0;
    /** The palette the state indices point into. A few hundred entries, not 98304. */
    readonly palette: readonly RegionBlock[];
    /**
     * `Uint16Array` of palette slots, indexed the way the region indexes its own. The thread that
     * built the tile puts them in shared memory, so its pool's other threads read the same bytes.
     */
    readonly states: ArrayBufferLike;
    /** `Int32Array` of the highest non-air y per column. */
    readonly highest: ArrayBuffer;
    /** `Int32Array` of the frozen `WORLD_SURFACE_WG` heights, absent before the fill froze them. */
    readonly frozenSurface?: ArrayBuffer;
    /**
     * Compact per-section Bedrock biome IDs, on a tile blended toward old chunks, whose biomes the
     * source does not answer, and on a whole chunk a worker built. Any other tile has its cells.
     */
    readonly biomeSections?: ArrayBuffer;
    /** `Uint32Array` offsets delimiting each uniform or nonuniform section in `biomeSections`. */
    readonly biomeSectionOffsets?: ArrayBuffer;
    /** The Java biome of each of the chunk's 4 by 4 by 4 cells, as {@link RegionBiomeCells}. */
    readonly biomeCells?: RegionBiomeCells;
    /** The block entities, each with the state index it is attached to. */
    readonly blockEntities: ReadonlyArray<readonly [index: number, entity: RegionBlockEntity]>;
    readonly entitySpawns: readonly RegionEntitySpawn[];
    /** The positions to revisit once the chunk is in a world; see {@link RegionFluidTick}. */
    readonly fluidTicks?: readonly RegionFluidTick[];
    /**
     * Set on a terrain task's result when the worker read the tile from the persistent terrain
     * cache rather than building it, so the thread that asked counts only the tiles really built.
     */
    readonly cached?: true;
    /** First light computed with the chunk in a generation worker. */
    readonly light?: ChunkLight;
    /** Bedrock sections already built by a whole-chunk worker. */
    readonly sections?: readonly BedrockSection[];
}

/**
 * The Java biome of every 4 by 4 by 4 cell of a region's center chunk, sampled once with its
 * terrain so the threads that read the tile later need not sample the biome source again.
 */
export interface RegionBiomeCells {
    /** The distinct biome identifiers, which `indices` point into. */
    readonly palette: readonly string[];
    /**
     * `Uint16Array` of palette slots, one per cell, ordered by y cell from the bottom of the
     * dimension, then x, then z: `(quartY - minQuartY) * 16 + (quartX & 3) * 4 + (quartZ & 3)`.
     */
    readonly indices: ArrayBuffer;
}

/** A payload and the buffers to hand `postMessage` so they move instead of being copied. */
export interface GenerationRegionTransfer {
    readonly payload: GenerationRegionPayload;
    readonly transferList: readonly ArrayBuffer[];
}

/**
 * How far a packed write's y is shifted to make it unsigned. 24 bits of y leave 8 for the column
 * within the chunk, so a write position is one 32-bit word.
 */
const PACKED_Y_BIAS = 1 << 23;

/** One write's position within its chunk as a packed word: y above the bias, then z and x. */
export const packWritePosition = (x: number, y: number, z: number): number =>
    (((y + PACKED_Y_BIAS) << 8) | ((z & 15) << 4) | (x & 15)) >>> 0;

/**
 * A patch's block writes: each write's position within the patch's chunk as one 32-bit word, and
 * its block as a slot in a palette of the distinct blocks, in write order.
 *
 * Six bytes a write, in the form they cross a worker boundary in, so no thread ever spells a patch
 * out as one object per write.
 */
export class PackedBlockWrites {
    /**
     * @param palette - The distinct blocks the writes place.
     * @param chunkX - The chunk every write is in.
     * @param chunkZ - The chunk every write is in.
     * @param positions - Each write's {@link packWritePosition} word.
     * @param slots - Each write's slot in `palette`.
     * @throws TypeError when the arrays disagree on the count or a slot is outside the palette.
     */
    public constructor(
        public readonly palette: readonly RegionBlock[],
        public readonly chunkX: number,
        public readonly chunkZ: number,
        public readonly positions: Uint32Array,
        public readonly slots: Uint16Array
    ) {
        if (positions.length !== slots.length) throw new PrismarineGenerationErrors.PackedWriteCountMismatch();
        const blocks = palette.length;
        for (let index = 0; index < slots.length; index++) {
            if (slots[index]! >= blocks) throw new PrismarineGenerationErrors.PackedWriteOutOfPalette();
        }
    }

    /** How many writes there are. */
    public get length(): number {
        return this.slots.length;
    }

    /** Calls `visit` for each write in order, in world coordinates. */
    public forEach(visit: (x: number, y: number, z: number, block: RegionBlock) => void): void {
        const { palette, positions, slots } = this;
        const baseX = this.chunkX * 16;
        const baseZ = this.chunkZ * 16;
        for (let index = 0; index < slots.length; index++) {
            const word = positions[index]!;
            visit(
                baseX + (word & 15),
                (word >>> 8) - PACKED_Y_BIAS,
                baseZ + ((word >>> 4) & 15),
                palette[slots[index]!]!
            );
        }
    }
}

/** A block position in world coordinates. */
export interface RegionBlockPosition {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/**
 * A position generation asks the world to revisit once the chunk is in it: the fluid standing
 * there is ticked, and a mark for post-processing also has the block settled against its
 * neighbors. See {@link GenerationRegion.markForPostProcessing}.
 */
export interface RegionFluidTick extends RegionBlockPosition {
    /**
     * Whether this is Java's `ChunkAccess.markPosForPostProcessing` rather than a scheduled fluid
     * tick, so `LevelChunk.postProcessGeneration` also runs `Block.updateFromNeighbourShapes` here.
     *
     * @javaSee ChunkAccess.markPosForPostProcessing
     */
    readonly postProcess?: boolean;
}

/**
 * Whether a value that crossed a thread or came off disk is absent or a list of block positions,
 * which is the shape a region's and a patch's fluid ticks travel in.
 */
export const isOptionalFluidTickList = (value: unknown): value is readonly RegionFluidTick[] | undefined =>
    value === undefined ||
    (Array.isArray(value) &&
        value.every(
            (tick: unknown) =>
                typeof tick === 'object' &&
                tick !== null &&
                'x' in tick &&
                Number.isSafeInteger(tick.x) &&
                'y' in tick &&
                Number.isSafeInteger(tick.y) &&
                'z' in tick &&
                Number.isSafeInteger(tick.z) &&
                (!('postProcess' in tick) || tick.postProcess === undefined || typeof tick.postProcess === 'boolean')
        ));

/** Decoration output that belongs to one chunk. */
export interface RegionChunkPatch {
    readonly chunkX: number;
    readonly chunkZ: number;
    readonly blocks: PackedBlockWrites;
    readonly blockEntityRemovals: readonly RegionBlockEntityRemoval[];
    readonly blockEntities: readonly RegionBlockEntity[];
    readonly entitySpawns: readonly RegionEntitySpawn[];
    /** The fluid ticks a feature asked for in this chunk; see {@link RegionFluidTick}. */
    readonly fluidTicks?: readonly RegionFluidTick[];
    /**
     * The positions among {@link RegionChunkPatch.blocks} a structure piece wrote.
     *
     * A structure's blocks win over a feature from another chunk, whichever of the two Java
     * would have run first: decorated earlier, the feature tests against the structure's blocks
     * and leaves them; decorated later, the piece writes over whatever the feature placed. A
     * neighbor's pass here decorates against bare terrain and never sees the pieces, so the
     * merge is where that outcome is kept - an inbound write at one of these positions is
     * dropped.
     */
    readonly structureBlocks: readonly RegionBlockPosition[];
}

/** The ground cover blocks no tag lists: Java 26.3's leaf litter and wildflowers. */
const GROUND_COVER_NAMES: ReadonlySet<string> = new Set([
    'minecraft:leaf_litter',
    'minecraft:wildflowers',
    'minecraft:short_grass',
    'minecraft:tall_grass',
    'minecraft:fern',
    'minecraft:large_fern',
    'minecraft:firefly_bush',
    'minecraft:bush',
    'minecraft:sweet_berry_bush',
    'minecraft:dead_bush',
    'minecraft:nether_sprouts',
    'minecraft:crimson_roots',
    'minecraft:warped_roots'
]);

/** What {@link GenerationRegion.applyPatch} leaves alone. */
export interface ApplyPatchOptions {
    /**
     * Positions the patch may not write. The chunk's own structure blocks, when the patch is a
     * neighbor's; see {@link RegionChunkPatch.structureBlocks}.
     */
    readonly keep?: readonly RegionBlockPosition[];
    /**
     * Whether a write yields to a block an earlier patch placed. Set for a neighbor's patch: it
     * was decorated against this chunk's bare terrain, so where this chunk's own pass, or a
     * neighbor merged before it, already placed a block, the write was decided without seeing it.
     * A structure piece's write never yields.
     * It then lands only over air or a block a tree may grow through, Java's
     * `TreeFeature.validTreePos`. That is the outcome Java reaches when the neighbor decorates
     * second: its leaves fill around this chunk's trunk instead of cutting through it, and its
     * ore or grass leaves this chunk's logs alone.
     *
     * @javaSee TreeFeature.validTreePos
     */
    readonly yieldToEarlierWrites?: boolean;
}

/** The blocks a tree grows through, which an inbound write may replace; see {@link ApplyPatchOptions.yieldToEarlierWrites}. */
const REPLACEABLE_BY_TREES = 'minecraft:replaceable_by_trees';

/**
 * A Java state's place in the palette's key space: the identifier, and its properties sorted.
 *
 * Sorted rather than written in the order they arrived, because the same state reached through
 * two code paths has to land in the same slot.
 */
const javaPaletteKey = (state: BlockState): string => {
    const keys = Object.keys(state.properties).sort();
    if (keys.length === 0) return state.name;

    return `${state.name}[${keys.map((property) => `${property}=${state.properties[property]}`).join(',')}]`;
};

/**
 * A Bedrock state's place in the palette's key space, which is its own.
 *
 * The namespace matters: a Java `minecraft:bone_block[axis=y]` and the Bedrock state a template
 * resolved to the same block are different entries, because only the second reaches the chunk
 * without a mapping lookup.
 */
const bedrockPaletteKey = (state: BedrockBlockState): string => {
    const keys = Object.keys(state.states).sort();
    return `bedrock|${state.name}[${keys.map((name) => `${name}=${state.states[name]}`).join(',')}]`;
};

/** Where one palette entry sits in the key space, whichever edition wrote it. */
export const paletteKeyOf = (block: RegionBlock): string =>
    block.bedrock === undefined ? javaPaletteKey(block.java) : bedrockPaletteKey(block.bedrock);

/**
 * One chunk of Java block states.
 *
 * States are held as indices into a per-region palette, so the buffer is two bytes a block
 * rather than one object reference. {@link surfaceChunk} projects the seam the surface pass
 * writes through.
 */
export class GenerationRegion {
    /** The lowest y the region holds. */
    public readonly minY: number;
    /** The highest y the region holds. */
    public readonly maxY: number;

    private readonly chunkX: number;
    private readonly chunkZ: number;
    private readonly height: number;
    private readonly width = 16;
    private readonly originX: number;
    private readonly originZ: number;
    private readonly states: Uint16Array;
    private palette: RegionBlock[] = [{ java: AIR_STATE }];
    private paletteIndex = new Map<string, number>([[AIR, 0]]);
    private isAirByPaletteSlot: boolean[] = [];
    private biomeSectionIds: Uint16Array<ArrayBuffer> | undefined;
    private biomeSectionOffsets: Uint32Array<ArrayBuffer> | undefined;
    private centerBiomeCells: RegionBiomeCells | undefined;

    /** The highest y holding anything other than air, per region column. */
    private readonly highest: Int32Array<ArrayBuffer>;

    /** The block entities the merged patches brought, keyed by the same index the states use. */
    private blockEntities = new Map<number, RegionBlockEntity>();

    /** The entities features asked for, in the order they asked. */
    private entitySpawns: RegionEntitySpawn[] = [];

    /** The fluid positions to tick once the chunk is in a world, in the order they were asked for. */
    private fluidTicks: RegionFluidTick[] = [];

    /** The `WORLD_SURFACE_WG` heights frozen after the terrain fill, as Java freezes them. */
    private frozenSurface: Int32Array<ArrayBuffer> | null = null;
    /** Whether the fresh-terrain writer may still skip generic per-write bookkeeping. */
    private directTerrainWriting = false;
    /** The positions a patch has written, which a later neighbor's patch yields to; see {@link ApplyPatchOptions.yieldToEarlierWrites}. */
    private readonly patchWritten = new Set<number>();

    /**
     * @param options - The geometry and the readers of the world around it.
     * @param adopted - The buffers of a finished tile to read, in place of an empty region's own.
     */
    public constructor(
        private readonly options: GenerationRegionOptions,
        adopted?: Pick<GenerationRegionPayload, 'states' | 'highest'>
    ) {
        this.chunkX = options.chunkX;
        this.chunkZ = options.chunkZ;
        this.minY = options.minY;
        this.height = options.height;
        this.maxY = options.minY + options.height - 1;

        this.originX = options.chunkX * 16;
        this.originZ = options.chunkZ * 16;
        const blocks = this.width * this.width * options.height;
        this.states = new Uint16Array(adopted?.states ?? new SharedArrayBuffer(blocks * Uint16Array.BYTES_PER_ELEMENT));
        this.highest =
            adopted === undefined
                ? new Int32Array(this.width * this.width).fill(options.minY - 1)
                : new Int32Array(adopted.highest);
        this.isAirByPaletteSlot = [options.blocks.isAir(AIR_STATE)];
    }

    /**
     * Packs the region for `postMessage` and gives its buffers up.
     *
     * The region is spent once this returns, whether or not the caller posts the payload: the
     * buffers are already promised to the other side. The palette and the lists are cloned, the
     * height and biome arrays move, and the block states do neither when they are in shared memory.
     *
     * @param light - First light computed for the chunk, if the worker has a light table.
     * @param sections - Bedrock sections already built by the worker.
     * @returns The payload and the buffers to pass as the transfer list.
     */
    public transfer(light?: ChunkLight, sections?: readonly BedrockSection[]): GenerationRegionTransfer {
        const payload: GenerationRegionPayload = {
            ...this.workerInput(),
            ...(light === undefined ? {} : { light }),
            ...(sections === undefined ? {} : { sections })
        };
        const transferList = [this.highest.buffer];
        if (this.states.buffer instanceof ArrayBuffer) transferList.push(this.states.buffer);
        if (this.frozenSurface !== null) transferList.push(this.frozenSurface.buffer);
        const { biomeSections, biomeSectionOffsets } = payload;
        if (biomeSections !== undefined && biomeSectionOffsets !== undefined) {
            transferList.push(biomeSections, biomeSectionOffsets);
        }
        if (light !== undefined) transferList.push(...chunkLightBuffers(light));
        if (sections !== undefined) transferList.push(...sectionBuffers(sections));

        return { payload, transferList };
    }

    /**
     * Describes this immutable terrain tile for a worker task without spending its buffers.
     *
     * `GenerationPool` structured-clones task input before the worker sees it, so its copies
     * cannot mutate this region. This is for the read-only terrain tiles a feature pass needs;
     * callers that hand a tile away must use {@link GenerationRegion.transfer} instead.
     *
     * @returns A payload view whose buffers remain owned by this region.
     */
    public workerInput(): GenerationRegionPayload {
        this.directTerrainWriting = false;
        const biomeSections = this.biomeSectionIds;
        const biomeSectionOffsets = this.biomeSectionOffsets;
        return {
            chunkX: this.chunkX,
            chunkZ: this.chunkZ,
            minY: this.minY,
            height: this.height,
            radius: 0,
            palette: this.palette,
            states: this.states.buffer,
            highest: this.highest.buffer,
            ...(this.frozenSurface === null ? {} : { frozenSurface: this.frozenSurface.buffer }),
            ...(biomeSections === undefined || biomeSectionOffsets === undefined
                ? {}
                : {
                      biomeSections: biomeSections.buffer,
                      biomeSectionOffsets: biomeSectionOffsets.buffer
                  }),
            ...(this.centerBiomeCells === undefined ? {} : { biomeCells: this.centerBiomeCells }),
            blockEntities: [...this.blockEntities],
            entitySpawns: this.entitySpawns,
            ...(this.fluidTicks.length === 0 ? {} : { fluidTicks: this.fluidTicks })
        };
    }

    /**
     * Rebuilds a region from a payload that arrived on this thread, without copying a buffer.
     *
     * The palette index is rebuilt rather than carried, because it is a `Map` and a `Map` is
     * cheaper to rebuild from a few hundred entries than to clone.
     *
     * @param payload - What {@link GenerationRegion.transfer} produced.
     * @param blocks - The block facts, which cannot travel.
     * @returns A region over the payload's own bytes. Writing to the region writes to them, so a
     * payload that something else reads too, such as one a worker keeps for its next tasks, is read
     * through the region and never written.
     */
    public static adopt(payload: GenerationRegionPayload, blocks: BlockOracle): GenerationRegion {
        const region = new GenerationRegion(
            {
                chunkX: payload.chunkX,
                chunkZ: payload.chunkZ,
                minY: payload.minY,
                height: payload.height,
                blocks
            },
            payload
        );

        region.palette = [...payload.palette];
        region.paletteIndex = new Map(region.palette.map((block, slot) => [paletteKeyOf(block), slot]));
        region.isAirByPaletteSlot = region.palette.map((block) => blocks.isAir(block.java));
        region.frozenSurface = payload.frozenSurface === undefined ? null : new Int32Array(payload.frozenSurface);
        if ((payload.biomeSections === undefined) !== (payload.biomeSectionOffsets === undefined)) {
            throw new PrismarineGenerationErrors.PartialBiomeSections();
        }
        if (payload.biomeSections !== undefined && payload.biomeSectionOffsets !== undefined) {
            region.setBiomeSections({
                ids: new Uint16Array(payload.biomeSections),
                offsets: new Uint32Array(payload.biomeSectionOffsets)
            });
        }
        if (payload.biomeCells !== undefined) region.setBiomeCells(payload.biomeCells);
        region.blockEntities = new Map(payload.blockEntities);
        region.entitySpawns = [...payload.entitySpawns];
        region.fluidTicks = [...(payload.fluidTicks ?? [])];
        return region;
    }

    /** Stores the biome IDs computed for this chunk, ready for promotion or transfer. */
    public setBiomeSections(sections: PackedBiomeSections): void {
        const { ids, offsets } = sections;
        if (offsets.length < 2 || offsets[0] !== 0 || offsets.at(-1) !== ids.length) {
            throw new PrismarineGenerationErrors.BiomeSectionOffsetsMismatch();
        }

        for (let section = 0; section < offsets.length - 1; section++) {
            const length = offsets[section + 1]! - offsets[section]!;
            if (length !== 1 && length !== 4096) {
                throw new PrismarineGenerationErrors.InvalidBiomeSectionSize({ section, length });
            }
        }

        this.biomeSectionIds = ids;
        this.biomeSectionOffsets = offsets;
    }

    /**
     * Stores the Java biome of each of the center chunk's cells.
     *
     * @throws RangeError when there is not one index per cell, or an index is outside the palette.
     */
    public setBiomeCells(cells: RegionBiomeCells): void {
        const indices = new Uint16Array(cells.indices);
        if (indices.length !== (this.height >> 2) * 16) {
            throw new PrismarineGenerationErrors.BiomeCellCountMismatch({
                height: this.height,
                value: (this.height >> 2) * 16,
                indicesCount: indices.length
            });
        }
        const paletteSize = cells.palette.length;
        for (let cell = 0; cell < indices.length; cell++) {
            const index = indices[cell]!;
            if (index >= paletteSize) throw new PrismarineGenerationErrors.BiomeCellOutOfPalette({ index });
        }
        this.centerBiomeCells = cells;
    }

    /** The center chunk's biome cells, or undefined when its terrain did not record them. */
    public biomeCells(): RegionBiomeCells | undefined {
        return this.centerBiomeCells;
    }

    /** One section's biome IDs, either a uniform id or its packed 16³ blocks. */
    public biomeSection(index: number): number | Uint16Array<ArrayBuffer> | undefined {
        const ids = this.biomeSectionIds;
        const offsets = this.biomeSectionOffsets;
        if (ids === undefined || offsets === undefined) return undefined;

        const start = offsets[index];
        const end = offsets[index + 1];
        if (start === undefined || end === undefined) return undefined;
        if (end - start === 1) return ids[start];
        return ids.subarray(start, end);
    }

    /** The state at a block position, air outside the region. */
    public stateAt(x: number, y: number, z: number): BlockState {
        return this.blockAt(x, y, z).java;
    }

    /** The palette entry at a block position, air outside the region. */
    public blockAt(x: number, y: number, z: number): RegionBlock {
        const index = this.indexOf(x, y, z);
        return this.palette[index === -1 ? 0 : this.states[index]!]!;
    }

    /** Writes a name-only state without allocating a `BlockState` for terrain samples. */
    public writeName(x: number, y: number, z: number, name: string): boolean {
        const index = this.indexOf(x, y, z);
        if (index === -1) return false;

        this.writeResolvedSlot(index, x, y, z, this.paletteSlotForName(name));
        return true;
    }

    /**
     * Creates the direct writer for a fresh terrain tile.
     *
     * Terrain writes happen before any block entity. That lets this writer update the palette slot
     * and column ceiling directly; later stages use {@link writeName}, which keeps the full
     * per-write bookkeeping.
     *
     * @internal Used only by the datadriven terrain sampler before the tile is exposed.
     * @returns A terrain writer scoped to this fresh region.
     */
    public createTerrainNameWriter(): (x: number, y: number, z: number, name: string) => boolean {
        this.requireFreshRegion();
        this.directTerrainWriting = true;

        const slots = new Map<string, number>();
        let previousName: string | undefined;
        let previousSlot = 0;

        return (x, y, z, name) => {
            if (!this.directTerrainWriting) return this.writeName(x, y, z, name);
            if (y < this.minY || y > this.maxY) return false;
            const column = this.columnIndex(x, z);
            if (column === -1) return false;
            const index = column * this.height + (y - this.minY);

            let slot: number | undefined;
            if (name === previousName) {
                slot = previousSlot;
            } else {
                slot = slots.get(name);
                if (slot === undefined) {
                    slot = this.paletteSlotForName(name);
                    slots.set(name, slot);
                }
                previousName = name;
                previousSlot = slot;
            }

            // Air writes need the ordinary clearing path; terrain fill skips them, but this
            // keeps the writer correct if a sampler result or caller includes air explicitly.
            if (this.isAirByPaletteSlot[slot]) this.writeResolvedSlot(index, x, y, z, slot);
            else {
                // Fresh terrain has no block entity to take away.
                this.states[index] = slot;
                if (y > this.highest[column]!) this.highest[column] = y;
            }
            return true;
        };
    }

    /**
     * Writes a fresh tile's whole terrain, with the blocks, column ceilings and post-processing
     * marks that {@link createTerrainNameWriter}'s writer and {@link markForPostProcessing} would
     * leave for the same blocks in the same order.
     *
     * @internal Used only by the datadriven terrain pass, before the tile is exposed.
     * @param terrain - The terrain of this tile's chunk, over exactly the tile's heights.
     */
    public writeTerrain(terrain: ChunkTerrain): void {
        this.requireFreshRegion();
        // The names are distinct and none is air, so on a fresh palette each takes the slot that
        // the blocks number it by.
        for (const name of terrain.names) this.paletteSlotForName(name);
        this.states.set(terrain.blocks);
        for (let column = 0; column < this.highest.length; column++) {
            // A fluid can be air of another name, which a column's ceiling does not count.
            const base = column * this.height;
            let row = terrain.tops[column]! - this.minY;
            while (row >= 0 && this.isAirByPaletteSlot[this.states[base + row]!]!) row--;
            this.highest[column] = this.minY + row;
        }
        for (const index of terrain.ticks) {
            const row = index % this.height;
            const column = (index - row) / this.height;
            this.markForPostProcessing(this.originX + (column >> 4), this.minY + row, this.originZ + (column & 15));
        }
    }

    /** Throws once anything has been written to the region or its surface heights are frozen. */
    private requireFreshRegion(): void {
        if (this.blockEntities.size !== 0 || this.frozenSurface !== null || this.palette.length !== 1) {
            throw new PrismarineGenerationErrors.TerrainNamesIntoUsedRegion();
        }
    }

    /** Copies another tile's center terrain and frozen surface heights into this region. */
    public copyCenterFrom(source: GenerationRegion): void {
        this.directTerrainWriting = false;
        if (source.minY !== this.minY || source.maxY !== this.maxY) {
            throw new PrismarineGenerationErrors.RegionHeightMismatch();
        }

        // Move the source palette indices in bulk so this merge does not allocate a RegionBlock
        // and sort state properties for every block.
        const destinationSlots = source.palette.map((block, slot) => {
            if (slot === 0) return 0;
            const destinationSlot = this.paletteSlot(block);
            return block.java.name === AIR ? 0 : destinationSlot;
        });
        for (let localX = 0; localX < 16; localX++) {
            for (let localZ = 0; localZ < 16; localZ++) {
                const x = source.chunkX * 16 + localX;
                const z = source.chunkZ * 16 + localZ;
                const sourceColumn = source.columnIndex(x, z);
                const targetColumn = this.columnIndex(x, z);
                if (sourceColumn === -1 || targetColumn === -1) continue;

                const sourceTop = source.highest[sourceColumn]!;
                for (let y = this.minY; y <= sourceTop; y++) {
                    const sourceIndex = sourceColumn * this.height + (y - this.minY);
                    const sourceSlot = source.states[sourceIndex]!;
                    if (sourceSlot === 0) continue;

                    const targetIndex = targetColumn * this.height + (y - this.minY);
                    const targetSlot = destinationSlots[sourceSlot]!;
                    if (targetSlot === 0) continue;

                    this.states[targetIndex] = targetSlot;
                    this.blockEntities.delete(targetIndex);
                    if (y > this.highest[targetColumn]!) this.highest[targetColumn] = y;
                }
            }
        }
        for (const blockEntity of source.centerBlockEntities()) {
            this.attachBlockEntity(blockEntity);
        }
        this.entitySpawns.push(...source.centerEntitySpawns());
        this.fluidTicks.push(...source.centerFluidTicks());

        if (source.frozenSurface !== null) {
            this.frozenSurface ??= new Int32Array(this.highest.length).fill(this.minY - 1);
            for (let localX = 0; localX < 16; localX++) {
                for (let localZ = 0; localZ < 16; localZ++) {
                    const x = source.chunkX * 16 + localX;
                    const z = source.chunkZ * 16 + localZ;
                    const sourceColumn = source.columnIndex(x, z);
                    const targetColumn = this.columnIndex(x, z);
                    if (sourceColumn !== -1 && targetColumn !== -1) {
                        this.frozenSurface[targetColumn] = source.frozenSurface[sourceColumn]!;
                    }
                }
            }
        }
    }

    /**
     * Applies a feature pass's writes to this region.
     *
     * @param patch - The writes, this chunk's own or a neighbor's.
     * @param options - What to leave alone. A write, a block entity or its removal at a kept
     *   position is dropped; an entity spawn is kept, because it stands in the world rather
     *   than in a block.
     */
    public applyPatch(patch: RegionChunkPatch, options: ApplyPatchOptions = {}): void {
        this.directTerrainWriting = false;
        const kept = new Set<number>();
        for (const position of options.keep ?? []) {
            const index = this.indexOf(position.x, position.y, position.z);
            if (index !== -1) kept.add(index);
        }
        const isKept = (x: number, y: number, z: number): boolean => kept.size > 0 && kept.has(this.indexOf(x, y, z));
        // Positions where an earlier patch's block stood its ground, so this patch's block entity
        // and any removal there go too: they belonged to the block that was not placed.
        const yielded = new Set<number>();
        const softness = new Map<BlockState, boolean>();
        // A structure piece places its blocks whatever stands there, in Java as here.
        const structure = new Set<number>();
        if (options.yieldToEarlierWrites === true) {
            for (const position of patch.structureBlocks)
                structure.add(this.indexOf(position.x, position.y, position.z));
        }
        const yieldsAt = (index: number, x: number, y: number, z: number): boolean => {
            if (options.yieldToEarlierWrites !== true || !this.patchWritten.has(index)) return false;
            if (structure.has(index)) return false;
            const existing = this.stateAt(x, y, z);
            let soft = softness.get(existing);
            if (soft === undefined) {
                soft =
                    this.options.blocks.isAir(existing) || this.options.blocks.hasTag(existing, REPLACEABLE_BY_TREES);
                softness.set(existing, soft);
            }
            return !soft;
        };

        patch.blocks.forEach((x, y, z) => {
            const index = this.indexOf(x, y, z);
            if (index !== -1 && yieldsAt(index, x, y, z)) yielded.add(index);
        });

        for (const removal of patch.blockEntityRemovals) {
            const index = this.indexOf(removal.x, removal.y, removal.z);
            if (index !== -1 && !kept.has(index) && !yielded.has(index)) this.blockEntities.delete(index);
        }
        // A patch writes a few distinct blocks thousands of times, so each is resolved to its
        // palette slot, and checked for ground cover, once per patch rather than once per write.
        const resolved = new Map<RegionBlock, { readonly slot: number; readonly groundCover: boolean }>();
        patch.blocks.forEach((x, y, z, block) => {
            if (isKept(x, y, z)) return;
            const index = this.indexOf(x, y, z);
            if (index === -1 || yielded.has(index)) return;
            let facts = resolved.get(block);
            if (facts === undefined) {
                facts = {
                    slot: this.paletteSlot(block),
                    groundCover: block.bedrock === undefined && this.isGroundCover(block.java)
                };
                resolved.set(block, facts);
            }
            // A patch was drawn against terrain that did not hold the blocks another chunk's
            // trees put here, so its grass and leaf litter believe this spot is air. Java's
            // ground cover only goes where the block is replaceable; it must not erase a trunk.
            if (facts.groundCover && !this.isOpenSpace(this.stateAt(x, y, z))) return;
            this.writeResolvedSlot(index, x, y, z, facts.slot);
            this.patchWritten.add(index);
        });
        for (const blockEntity of patch.blockEntities) {
            if (isKept(blockEntity.x, blockEntity.y, blockEntity.z)) continue;
            if (yielded.has(this.indexOf(blockEntity.x, blockEntity.y, blockEntity.z))) continue;
            this.attachBlockEntity(blockEntity);
        }
        this.entitySpawns.push(...patch.entitySpawns);
        // A tick is kept wherever it lands, as an entity is: it asks the world to look at a
        // position later, and the merge decides what stands there by then.
        this.fluidTicks.push(...(patch.fluidTicks ?? []));
    }

    /** Whether a block is one of the plants a ground cover feature scatters: grass, ferns, flowers and leaf litter. */
    private isGroundCover(state: BlockState): boolean {
        // Not `#replaceable`, which also lists air, water and fire: a write of air is a carve, not a plant.
        return GROUND_COVER_NAMES.has(state.name) || this.options.blocks.hasTag(state, 'minecraft:flowers');
    }

    /** Whether ground cover may go over a block: air, water, or a plant of the same kind. */
    private isOpenSpace(state: BlockState): boolean {
        return (
            state.name === 'minecraft:air' ||
            state.name === 'minecraft:cave_air' ||
            state.name === 'minecraft:water' ||
            this.isGroundCover(state)
        );
    }

    /** The bookkeeping every write does once its state has landed in the buffer. */
    private afterWrite(index: number, x: number, y: number, z: number): void {
        // A block entity belongs to the block it was attached to, so overwriting that block
        // takes it away, as Java's `setBlock` does.
        this.blockEntities.delete(index);

        const column = this.columnIndex(x, z);
        if (!this.isAirByPaletteSlot[this.states[index]!]!) {
            if (y > this.highest[column]!) this.highest[column] = y;
        } else if (y === this.highest[column]) {
            // Removing the topmost block drops the column's ceiling to the next one down.
            let nextY = y - 1;
            let nextIndex = index - 1;
            while (nextY >= this.minY && this.isAirByPaletteSlot[this.states[nextIndex]!]!) {
                nextY--;
                nextIndex--;
            }
            this.highest[column] = nextY;
        }
    }

    /**
     * Freezes the `WORLD_SURFACE_WG` heightmap, which Java does once the terrain fill is done.
     *
     * The surface pass reads it while writing into the same columns, so taking it live would
     * let a column's new grass move the surface the next rule reads.
     */
    public freezeSurfaceHeights(): void {
        this.directTerrainWriting = false;
        this.frozenSurface = Int32Array.from(this.highest);
    }

    /** The seam `@jsprismarine/worldgen`'s surface pass writes through. */
    public surfaceChunk(): SurfaceChunk {
        // The surface pass writes a handful of names thousands of times, so each name's slot and
        // whether its state holds a fluid are worked out once.
        const slots = new Map<string, number>();
        const holdsFluid = new Map<number, boolean>();
        let previousName: string | undefined;
        let previousSlot = 0;
        const slotOf = (name: string): number => {
            if (name === previousName) return previousSlot;
            let slot = slots.get(name);
            if (slot === undefined) {
                slot = this.paletteSlotForName(name);
                slots.set(name, slot);
            }
            previousName = name;
            previousSlot = slot;
            return slot;
        };
        const fluidAt = (slot: number): boolean => {
            let fluid = holdsFluid.get(slot);
            if (fluid === undefined) {
                fluid = this.options.blocks.fluid(this.palette[slot]!.java) !== 'empty';
                holdsFluid.set(slot, fluid);
            }
            return fluid;
        };

        return {
            chunkX: this.chunkX,
            chunkZ: this.chunkZ,
            minY: this.minY,
            maxY: this.maxY,
            getBlock: (x, y, z) => this.stateAt(x, y, z).name,
            readColumn: (localX, localZ, out) => {
                const x = this.chunkX * 16 + localX;
                const z = this.chunkZ * 16 + localZ;
                // The buffer holds a column as consecutive slots, minY first.
                const start = this.columnIndex(x, z) * this.height;
                for (let index = 0; index < this.height; index++) {
                    out[index] = this.palette[this.states[start + index]!]!.java.name;
                }
            },
            setBlock: (x, y, z, state) => {
                const index = this.indexOf(x, y, z);
                if (index === -1) return;
                const slot = slotOf(state);
                if (this.blockEntities.size === 0 && !this.isAirByPaletteSlot[slot]) {
                    // The terrain stage's tile has no block entity for a write to take away, and a
                    // block that is not air can only raise its column's ceiling.
                    this.directTerrainWriting = false;
                    this.states[index] = slot;
                    const column = this.columnIndex(x, z);
                    if (y > this.highest[column]!) this.highest[column] = y;
                } else {
                    this.writeResolvedSlot(index, x, y, z, slot);
                }
                // Java's surface pass marks a block it places that holds fluid for post-processing.
                if (fluidAt(slot)) this.markForPostProcessing(x, y, z);
            },
            blocks: () => {
                // A region with a block entity, or air by another name than slot 0's, has to see each write.
                if (this.blockEntities.size !== 0 || this.isAirByPaletteSlot.includes(true, 1)) return undefined;
                this.directTerrainWriting = false;
                return {
                    slots: this.states,
                    states: () => this.palette.map((block) => block.java.name),
                    slotOf: (state) => this.paletteIndex.get(state),
                    addState: (state) => {
                        slotOf(state);
                    },
                    replacesSolid: (state) => {
                        const block = { name: state, properties: {} };
                        return !this.options.blocks.isAir(block) && this.options.blocks.fluid(block) === 'empty';
                    }
                };
            },
            surfaceHeight: (localX, localZ) => {
                const column = this.columnIndex(this.chunkX * 16 + localX, this.chunkZ * 16 + localZ);
                return (this.frozenSurface ?? this.highest)[column]!;
            }
        };
    }

    /** The block entities the merged patches attached. */
    public centerBlockEntities(): readonly RegionBlockEntity[] {
        return [...this.blockEntities.values()];
    }

    /** The entities the merged patches asked for, in the order the features asked. */
    public centerEntitySpawns(): readonly RegionEntitySpawn[] {
        return this.entitySpawns;
    }

    /** The fluid ticks and post-processing marks of the chunk, in the order they were asked for. */
    public centerFluidTicks(): readonly RegionFluidTick[] {
        return this.fluidTicks;
    }

    /**
     * Marks a position for the work Java's `LevelChunk.postProcessGeneration` does once the chunk
     * is in a world, Java's `ChunkAccess.markPosForPostProcessing`: the fluid standing there is
     * ticked, and a block that is not itself a fluid is settled against its neighbors.
     *
     * The noise fill, the carvers and the surface pass mark the fluids they place.
     *
     * @javaSource LevelChunk.postProcessGeneration
     * @javaSource ChunkAccess.markPosForPostProcessing
     */
    public markForPostProcessing(x: number, y: number, z: number): void {
        if (this.indexOf(x, y, z) !== -1) this.fluidTicks.push({ x, y, z, postProcess: true });
    }

    /**
     * The chunk's blocks as palette slots, for the translation pass.
     *
     * The buffers stay the region's, so a caller reads them and does not keep them.
     */
    public centerBlockSlots(): CenterBlockSlots {
        return { palette: this.palette, slots: this.states, columnTops: this.highest };
    }

    /** Records a block entity a patch brought, dropped outside the region as the block under it is. */
    private attachBlockEntity(blockEntity: RegionBlockEntity): void {
        this.directTerrainWriting = false;
        const index = this.indexOf(blockEntity.x, blockEntity.y, blockEntity.z);
        if (index !== -1) this.blockEntities.set(index, blockEntity);
    }

    private paletteSlotForName(name: string): number {
        const existing = this.paletteIndex.get(name);
        if (existing !== undefined) return existing;

        const slot = this.addPaletteBlock({ java: { name, properties: {} } });
        this.paletteIndex.set(name, slot);
        return slot;
    }

    /** Writes one already resolved slot and keeps every per-write region invariant current. */
    private writeResolvedSlot(index: number, x: number, y: number, z: number, slot: number): void {
        this.directTerrainWriting = false;
        this.states[index] = slot;
        this.afterWrite(index, x, y, z);
    }

    /** The palette slot for a block a tile or a patch brought. */
    private paletteSlot(block: RegionBlock): number {
        const key = paletteKeyOf(block);
        const existing = this.paletteIndex.get(key);
        if (existing !== undefined) return existing;

        const slot = this.addPaletteBlock(block);
        this.paletteIndex.set(key, slot);
        return slot;
    }

    private addPaletteBlock(block: RegionBlock): number {
        const slot = this.palette.push(block) - 1;
        this.isAirByPaletteSlot[slot] = this.options.blocks.isAir(block.java);
        return slot;
    }

    private indexOf(x: number, y: number, z: number): number {
        if (y < this.minY || y > this.maxY) return -1;

        const column = this.columnIndex(x, z);
        return column === -1 ? -1 : column * this.height + (y - this.minY);
    }

    private columnIndex(x: number, z: number): number {
        const localX = x - this.originX;
        const localZ = z - this.originZ;
        if (localX < 0 || localX >= this.width || localZ < 0 || localZ >= this.width) return -1;

        return localX * this.width + localZ;
    }
}
