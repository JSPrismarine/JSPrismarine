/**
 * The Java-shaped scratch buffer one chunk is generated in.
 *
 * Every stage above the chunk storage speaks Java Edition block states: the terrain sampler,
 * the surface pass, the carvers and the features all name Java identifiers with Java property
 * names. Translating per write would cost a mapping lookup for each of a chunk's roughly 18000
 * placements, so the whole chunk is built here and translated once at the end.
 *
 * The region can hold one chunk of terrain or a three by three feature view. The latter mirrors
 * Java's `WorldGenRegion`: features read neighboring terrain, and writes beyond the center are
 * returned as chunk patches for those chunks.
 */
import type {
    BlockEntityRequest,
    BlockOracle,
    BlockPos,
    BlockState,
    EntitySpawnOptions,
    FeatureWorld,
    HeightmapType,
    TemplateRequest
} from '@jsprismarine/features';
import { bedrockBlockStateToJava, javaBlockStateToBedrock } from '@jsprismarine/mapping';
import type { ChunkLight } from '@jsprismarine/lighting';
import { chunkLightBuffers } from '@jsprismarine/lighting/firstLight';
import type { BedrockBlockState } from '@jsprismarine/structures';
import type { CellFluids, SurfaceChunk } from '@jsprismarine/worldgen';

import type { BedrockSection } from './bedrockSections';
import { sectionBuffers } from './bedrockSections';
import type { TemplateSource, TemplateTarget } from './javaTemplatePlacement';
import { placeJavaTemplate } from './javaTemplatePlacement';
import { PrismarineGenerationErrors } from '@jsprismarine/errors/prismarine/generation';

/** The radius of Java's feature view around its generating chunk. */
const FEATURE_RADIUS = 1;

/** Keeps feature-view writes sparse while terrain blocks remain in their immutable source tiles. */
const READ_THROUGH_TERRAIN = Symbol('GenerationRegion read-through terrain');

const AIR = 'minecraft:air';
const AIR_STATE: BlockState = { name: AIR, properties: {} };
/** {@link GenerationRegion.writeTerrainCell}'s mark for a code it skips, and one not yet resolved. */
const AIR_SLOT = -1;
const UNRESOLVED_SLOT = -2;

/**
 * The blocks Java 26.3 gives a post-process position, and how far above the block it is.
 *
 * Read from `Blocks`: the two small mushrooms register `postProcessSelf` and soul sand and the
 * magma block register `postProcessAbove`, which is where a bubble column starts. Every other
 * block returns null, so `WorldGenRegion.setBlock` marks nothing for it.
 */
const JAVA_POST_PROCESS_OFFSETS: ReadonlyMap<string, number> = new Map([
    ['minecraft:brown_mushroom', 0],
    ['minecraft:red_mushroom', 0],
    ['minecraft:soul_sand', 1],
    ['minecraft:magma_block', 1]
]);

/**
 * The same offsets by either spelling: a feature or a structure piece writes the Java name, and a
 * template writes the Bedrock one the mapping gives it, `minecraft:magma` for the magma block.
 */
const POST_PROCESS_OFFSETS: ReadonlyMap<string, number> = (() => {
    const offsets = new Map(JAVA_POST_PROCESS_OFFSETS);
    for (const [java, offset] of JAVA_POST_PROCESS_OFFSETS) {
        const mapped = javaBlockStateToBedrock(java);
        if (mapped.kind === 'mapped') offsets.set(mapped.bedrock.name, offset);
    }
    return offsets;
})();

/** How a {@link GenerationRegion} is built. */
export interface GenerationRegionOptions {
    readonly chunkX: number;
    readonly chunkZ: number;
    /** The lowest y the dimension generates. */
    readonly minY: number;
    /** How many y levels the dimension generates. */
    readonly height: number;
    /** Chunk radius held in memory; zero is used for cached terrain tiles. Defaults to one. */
    readonly radius?: number;
    readonly seaLevel: number;
    readonly seed: bigint;
    /** The static block facts, which the features package reads through the world. */
    readonly blocks: BlockOracle;
    /** The biome at a block position, as the surface pass and the features both read it. */
    readonly biomeAt: (x: number, y: number, z: number) => string;
    /**
     * Java's `Biome.getTemperature(pos) < 0.15`, which is what `freeze_top_layer` acts on.
     *
     * @javaSource Biome.getTemperature
     */
    readonly isColdEnoughToSnow?: (x: number, y: number, z: number) => boolean;
    /**
     * Where the structure templates come from. Absent on a server that carries none, which
     * makes `template` and `fossil` report that they placed nothing.
     */
    readonly templates?: TemplateSource;
    [READ_THROUGH_TERRAIN]?: true;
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
    readonly radius: number;
    /** The palette the state indices point into. A few hundred entries, not 98304. */
    readonly palette: readonly RegionBlock[];
    /** `Uint16Array` of palette slots, indexed the way the region indexes its own. */
    readonly states: ArrayBuffer;
    /** `Int32Array` of the highest non-air y per column. */
    readonly highest: ArrayBuffer;
    /** `Int32Array` of the frozen `WORLD_SURFACE_WG` heights, absent before the fill froze them. */
    readonly frozenSurface?: ArrayBuffer;
    /** Compact per-section Bedrock biome IDs, transferred separately from the terrain tile. */
    readonly biomeSections?: ArrayBuffer;
    /** `Uint32Array` offsets delimiting each uniform or nonuniform section in `biomeSections`. */
    readonly biomeSectionOffsets?: ArrayBuffer;
    /** The Java biome of each of the chunk's 4 by 4 by 4 cells, as {@link RegionBiomeCells}. */
    readonly biomeCells?: RegionBiomeCells;
    /** The block entities, each with the state index it is attached to. */
    readonly blockEntities: ReadonlyArray<readonly [index: number, entity: RegionBlockEntity]>;
    readonly entitySpawns: readonly RegionEntitySpawn[];
    /** The fluid positions to tick once the chunk is in a world; see {@link GenerationRegion.scheduleFluidTick}. */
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
 * The fields {@link GenerationRegion.transfer} carries that {@link GenerationRegion.workerInput}
 * leaves out, so a transferred payload without them is the tile as a task input.
 */
export const TRANSFER_ONLY_FIELDS = [
    'biomeSections',
    'biomeSectionOffsets',
    'cached'
] as const satisfies readonly (keyof GenerationRegionPayload)[];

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

/** A block state written during decoration, in world coordinates. */
export interface RegionBlockWrite {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly block: RegionBlock;
}

/**
 * How far a packed write's y is shifted to make it unsigned. 24 bits of y leave 8 for the column
 * within the chunk, so a write position is one 32-bit word.
 */
const PACKED_Y_BIAS = 1 << 23;

/** Whether a packed write list can hold a write at height `y`. */
export const isPackableY = (y: number): boolean => Number.isInteger(y) && y >= -PACKED_Y_BIAS && y < PACKED_Y_BIAS;

/**
 * One write's position within its chunk as a packed word: y above the bias, then z and x.
 * The caller checks y with {@link isPackableY}.
 */
export const packWritePosition = (x: number, y: number, z: number): number =>
    (((y + PACKED_Y_BIAS) << 8) | ((z & 15) << 4) | (x & 15)) >>> 0;

/**
 * A patch's block writes as they cross a worker boundary: each write's position within the
 * patch's chunk as one 32-bit word, and its block as a slot in a palette of the distinct blocks,
 * in write order.
 *
 * A write as world x, y and z and a 32-bit slot took 16 bytes; this takes 6, or 8 for a palette
 * past 65,536 blocks. Applied as they are, so a patch that arrived from a worker is never spelled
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
        public readonly slots: Uint16Array | Uint32Array
    ) {
        if (positions.length !== slots.length) throw new PrismarineGenerationErrors.PackedWriteCountMismatch();
        for (const slot of slots) {
            if (slot >= palette.length) throw new PrismarineGenerationErrors.PackedWriteOutOfPalette();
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

/** A patch's block writes, one record each or packed as a worker sends them. */
export type RegionBlockWrites = readonly RegionBlockWrite[] | PackedBlockWrites;

/** Calls `visit` for each of a patch's block writes in order, in either form. */
export const forEachBlockWrite = (
    writes: RegionBlockWrites,
    visit: (x: number, y: number, z: number, block: RegionBlock) => void
): void => {
    if (writes instanceof PackedBlockWrites) writes.forEach(visit);
    else for (const write of writes) visit(write.x, write.y, write.z, write.block);
};

/** The blocks a patch's writes place: a packed list's palette, or each record's block once. */
export const paletteOfWrites = (writes: RegionBlockWrites): readonly RegionBlock[] =>
    writes instanceof PackedBlockWrites ? writes.palette : [...new Set(writes.map((write) => write.block))];

/** A block position in world coordinates. */
export interface RegionBlockPosition {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/**
 * A position generation asks the world to revisit once the chunk is in it: the fluid standing
 * there is ticked, and a mark for post-processing also has the block settled against its
 * neighbors. See {@link GenerationRegion.scheduleFluidTick} and
 * {@link GenerationRegion.markForPostProcessing}.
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
    readonly blocks: RegionBlockWrites;
    readonly blockEntityRemovals: readonly RegionBlockEntityRemoval[];
    readonly blockEntities: readonly RegionBlockEntity[];
    readonly entitySpawns: readonly RegionEntitySpawn[];
    /** The fluid ticks a feature asked for in this chunk; see {@link GenerationRegion.scheduleFluidTick}. */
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

interface MutableRegionPatch {
    readonly chunkX: number;
    readonly chunkZ: number;
    readonly blocks: RegionBlockWrite[];
    readonly blockEntityRemovals: RegionBlockEntityRemoval[];
    readonly blockEntities: RegionBlockEntity[];
    readonly entitySpawns: RegionEntitySpawn[];
    readonly fluidTicks: RegionFluidTick[];
    readonly structureBlocks: RegionBlockPosition[];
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
 * A rectangular chunk window of Java block states.
 *
 * States are held as indices into a per-region palette, so the buffer is two bytes a block
 * rather than one object reference. {@link surfaceChunk} and {@link featureWorld} project the
 * two seams the generation stages read it through; the two interfaces spell `getBlock`
 * differently, so neither is implemented on the class itself.
 */
export class GenerationRegion {
    /** The lowest y the region holds. */
    public readonly minY: number;
    /** The highest y the region holds. */
    public readonly maxY: number;

    private readonly chunkX: number;
    private readonly chunkZ: number;
    private readonly height: number;
    private readonly radius: number;
    private readonly width: number;
    private readonly originX: number;
    private readonly originZ: number;
    private states: Uint16Array<ArrayBuffer>;
    /** {@link writeTerrainCell}'s palette slot per block code. */
    private terrainCellSlots: Int32Array | undefined;
    private terrainSources: readonly (GenerationRegion | undefined)[] | undefined;
    /**
     * A feature view's own writes, one array per terrain tile in `terrainSources` order, made on
     * the tile's first write. Each holds a palette slot plus one per block of the tile, in the
     * tile's own index order, and 0 where this view has written nothing.
     *
     * A view reads every block of a feature pass, a hundred thousand reads or more, and most of
     * them miss its writes. A map keyed by block index answered each miss with a hash lookup; an
     * array answers it with one load.
     */
    private readonly viewWrites: (Uint16Array | undefined)[] | undefined;
    private palette: RegionBlock[] = [{ java: AIR_STATE }];
    private paletteIndex = new Map<string, number>([[AIR, 0]]);
    private isAirByPaletteSlot: boolean[] = [];
    private biomeSectionIds: Uint16Array<ArrayBuffer> | undefined;
    private biomeSectionOffsets: Uint32Array<ArrayBuffer> | undefined;
    private centerBiomeCells: RegionBiomeCells | undefined;

    /** Lazily computed heightmaps, one entry per heightmap and region column. */
    private readonly heightmapCaches = new Map<HeightmapType, Int32Array<ArrayBuffer>>();
    /** A feature view's worldgen heightmaps, read from its terrain tiles and never invalidated. */
    private readonly terrainHeightmapCaches = new Map<HeightmapType, Int32Array<ArrayBuffer>>();
    /** Predicates are shared across lookups so a height query does not allocate a closure. */
    private readonly heightmapPredicates = new Map<HeightmapType, (state: BlockState) => boolean>();

    /** The highest y holding anything other than air, per region column. */
    private highest: Int32Array<ArrayBuffer>;

    /** The block entities features attached, keyed by the same index the states use. */
    private blockEntities = new Map<number, RegionBlockEntity>();

    /** The entities features asked for, in the order they asked. */
    private entitySpawns: RegionEntitySpawn[] = [];

    /** The fluid positions to tick once the chunk is in a world, in the order they were asked for. */
    private fluidTicks: RegionFluidTick[] = [];

    private trackingWrites = false;
    /** Whether the writes arriving now come from a structure piece; see {@link GenerationRegion.withStructureWrites}. */
    private placingStructure = false;
    private readonly trackedWrites = new Map<number, RegionBlockWrite>();
    private readonly trackedStructureWrites = new Map<number, RegionBlockPosition>();
    private readonly trackedBlockEntityRemovals = new Map<number, RegionBlockEntityRemoval>();
    private readonly trackedBlockEntities = new Map<number, RegionBlockEntity>();
    private readonly trackedEntitySpawns: RegionEntitySpawn[] = [];
    private readonly trackedFluidTicks: RegionFluidTick[] = [];

    /** The `WORLD_SURFACE_WG` heights frozen after the terrain fill, as Java freezes them. */
    private frozenSurface: Int32Array<ArrayBuffer> | null = null;
    /** Whether the fresh-terrain writer may still skip generic per-write bookkeeping. */
    private directTerrainWriting = false;
    /** The positions a patch has written, which a later neighbor's patch yields to; see {@link ApplyPatchOptions.yieldToEarlierWrites}. */
    private readonly patchWritten = new Set<number>();

    public constructor(private readonly options: GenerationRegionOptions) {
        this.chunkX = options.chunkX;
        this.chunkZ = options.chunkZ;
        this.minY = options.minY;
        this.height = options.height;
        this.radius = options.radius ?? FEATURE_RADIUS;
        this.width = (this.radius * 2 + 1) * 16;
        this.maxY = options.minY + options.height - 1;

        this.originX = (options.chunkX - this.radius) * 16;
        this.originZ = (options.chunkZ - this.radius) * 16;
        this.states = new Uint16Array(options[READ_THROUGH_TERRAIN] ? 0 : this.width * this.width * options.height);
        this.terrainSources = undefined;
        this.viewWrites = options[READ_THROUGH_TERRAIN] ? new Array<Uint16Array | undefined>(9) : undefined;
        this.highest = new Int32Array(this.width * this.width).fill(options.minY - 1);
        this.isAirByPaletteSlot = [options.blocks.isAir(AIR_STATE)];
    }

    /**
     * Builds a feature view over nine immutable terrain tiles, with only its writes stored locally.
     *
     * @internal The terrain tiles are read-only for the life of this view; writes and patches
     *   belong to this feature pass alone.
     * @param options - Feature-view geometry and world readers.
     * @param tiles - The nine completed radius-zero terrain tiles around the center chunk.
     * @returns An isolated feature view that does not copy the tiles' block-state arrays.
     */
    public static featureView(options: GenerationRegionOptions, tiles: readonly GenerationRegion[]): GenerationRegion {
        if (tiles.length !== 9) throw new PrismarineGenerationErrors.FeatureViewTileCountMismatch();

        const sources: (GenerationRegion | undefined)[] = new Array(9);
        for (const tile of tiles) {
            if (tile.radius !== 0 || tile.minY !== options.minY || tile.maxY !== options.minY + options.height - 1) {
                throw new PrismarineGenerationErrors.InvalidFeatureTile();
            }

            const relativeX = tile.chunkX - options.chunkX;
            const relativeZ = tile.chunkZ - options.chunkZ;
            if (Math.abs(relativeX) > FEATURE_RADIUS || Math.abs(relativeZ) > FEATURE_RADIUS) {
                throw new PrismarineGenerationErrors.FeatureTileOutOfWindow();
            }
            const index = (relativeX + FEATURE_RADIUS) * 3 + relativeZ + FEATURE_RADIUS;
            if (sources[index] !== undefined) throw new PrismarineGenerationErrors.DuplicateFeatureTiles();
            sources[index] = tile;
        }

        if (sources.some((tile) => tile === undefined)) {
            throw new PrismarineGenerationErrors.MissingFeatureTile();
        }

        const view = new GenerationRegion({ ...options, radius: FEATURE_RADIUS, [READ_THROUGH_TERRAIN]: true });
        view.terrainSources = sources;

        for (const tile of tiles) {
            for (let localX = 0; localX < 16; localX++) {
                for (let localZ = 0; localZ < 16; localZ++) {
                    const x = tile.chunkX * 16 + localX;
                    const z = tile.chunkZ * 16 + localZ;
                    const sourceColumn = tile.columnIndex(x, z);
                    const targetColumn = view.columnIndex(x, z);
                    if (sourceColumn === -1 || targetColumn === -1) continue;

                    view.highest[targetColumn] = tile.highest[sourceColumn]!;
                    if (tile.frozenSurface !== null) {
                        view.frozenSurface ??= new Int32Array(view.highest.length).fill(options.minY - 1);
                        view.frozenSurface[targetColumn] = tile.frozenSurface[sourceColumn]!;
                    }
                }
            }

            for (const blockEntity of tile.centerBlockEntities()) {
                view.attachBlockEntity({ x: blockEntity.x, y: blockEntity.y, z: blockEntity.z }, blockEntity.request);
            }
            view.entitySpawns.push(...tile.centerEntitySpawns());
        }

        return view;
    }

    /**
     * Packs the region for `postMessage` and gives its buffers up.
     *
     * The region is spent once this returns, whether or not the caller posts the payload: the
     * buffers are already promised to the other side. What travels is the palette and three flat
     * arrays, which is 18 microseconds for a column against 76 structured-cloned.
     *
     * @param light - First light computed for the chunk, if the worker has a light table.
     * @param sections - Bedrock sections already built by the worker.
     * @returns The payload and the buffers to pass as the transfer list.
     */
    public transfer(light?: ChunkLight, sections?: readonly BedrockSection[]): GenerationRegionTransfer {
        this.directTerrainWriting = false;
        const biomeSections = this.biomeSectionIds;
        const biomeSectionOffsets = this.biomeSectionOffsets;
        const payload: GenerationRegionPayload = {
            chunkX: this.chunkX,
            chunkZ: this.chunkZ,
            minY: this.minY,
            height: this.height,
            radius: this.radius,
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
            ...(this.fluidTicks.length === 0 ? {} : { fluidTicks: this.fluidTicks }),
            ...(light === undefined ? {} : { light }),
            ...(sections === undefined ? {} : { sections })
        };

        const transferList = [this.states.buffer, this.highest.buffer];
        if (this.frozenSurface !== null) transferList.push(this.frozenSurface.buffer);
        if (biomeSections !== undefined && biomeSectionOffsets !== undefined) {
            transferList.push(biomeSections.buffer, biomeSectionOffsets.buffer);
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
        return {
            chunkX: this.chunkX,
            chunkZ: this.chunkZ,
            minY: this.minY,
            height: this.height,
            radius: this.radius,
            palette: this.palette,
            states: this.states.buffer,
            highest: this.highest.buffer,
            ...(this.frozenSurface === null ? {} : { frozenSurface: this.frozenSurface.buffer }),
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
     * @param options - The things that cannot travel: the block oracle, the biome lookup, the
     * sea level, the seed and the template source. The geometry comes from the payload.
     * @returns A region owning the payload's bytes. The payload is spent.
     */
    public static adopt(
        payload: GenerationRegionPayload,
        options: Omit<GenerationRegionOptions, 'chunkX' | 'chunkZ' | 'minY' | 'height' | 'radius'>
    ): GenerationRegion {
        const region = new GenerationRegion({
            ...options,
            chunkX: payload.chunkX,
            chunkZ: payload.chunkZ,
            minY: payload.minY,
            height: payload.height,
            radius: payload.radius
        });

        region.palette = [...payload.palette];
        region.paletteIndex = new Map(region.palette.map((block, slot) => [paletteKeyOf(block), slot]));
        region.isAirByPaletteSlot = region.palette.map((block) => options.blocks.isAir(block.java));
        region.states = new Uint16Array(payload.states);
        region.highest = new Int32Array(payload.highest);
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
        for (const index of indices) {
            if (index >= cells.palette.length) throw new PrismarineGenerationErrors.BiomeCellOutOfPalette({ index });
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
        if (index === -1) return this.palette[0]!;

        const sources = this.terrainSources;
        if (sources !== undefined) {
            // `indexOf` has placed the position inside the 3 by 3 view, so it is in one tile.
            const localX = x - this.originX;
            const localZ = z - this.originZ;
            const tile = (localX >> 4) * 3 + (localZ >> 4);
            const inner = ((localX & 15) * 16 + (localZ & 15)) * this.height + (y - this.minY);
            const written = this.viewWrites?.[tile]?.[inner] ?? 0;
            if (written !== 0) return this.palette[written - 1]!;

            // The tiles are radius-zero terrain regions that nothing writes into any more, so
            // their own slots are the answer; `featureView` checked each one.
            const source = sources[tile];
            const block = source === undefined ? undefined : source.palette[source.states[inner]!];
            return block === undefined || block.java.name === AIR ? this.palette[0]! : block;
        }

        return this.palette[this.states[index]!]!;
    }

    /** Writes a state, ignoring a position outside the region. Returns whether it landed. */
    public write(x: number, y: number, z: number, state: BlockState): boolean {
        const index = this.indexOf(x, y, z);
        if (index === -1) return false;

        this.writeResolvedSlot(index, x, y, z, this.paletteSlot(state));
        return true;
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
     * Terrain writes happen before heightmap reads, block entities, or write tracking. That lets
     * this writer update the palette slot and column ceiling directly; later stages use
     * {@link writeName}, which keeps the full per-write bookkeeping.
     *
     * @internal Used only by the datadriven terrain sampler before the tile is exposed.
     * @returns A terrain writer scoped to this fresh region.
     */
    public createTerrainNameWriter(): (x: number, y: number, z: number, name: string) => boolean {
        if (
            this.viewWrites !== undefined ||
            this.trackingWrites ||
            this.blockEntities.size !== 0 ||
            this.heightmapCaches.size !== 0 ||
            this.frozenSurface !== null ||
            this.palette.length !== 1
        ) {
            throw new PrismarineGenerationErrors.TerrainNamesIntoUsedRegion();
        }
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
                // Fresh terrain has no heightmap cache, block entities, or tracking to invalidate.
                this.states[index] = slot;
                if (y > this.highest[column]!) this.highest[column] = y;
            }
            return true;
        };
    }

    /**
     * Writes one terrain cell the native aquifer decided, within `floor` to `ceiling`: each block
     * but `minecraft:air`, as {@link createTerrainNameWriter}'s writer would, and a fluid tick
     * wherever a written block asks for one.
     *
     * A cell's blocks are a handful of names, so each is resolved to its palette slot once, and
     * while the tile is still fresh the slots go straight into the buffer; after that each block
     * takes {@link writeName}'s bookkeeping.
     *
     * @internal Used only by the datadriven terrain pass, after {@link createTerrainNameWriter}.
     */
    public writeTerrainCell(cell: CellFluids, floor: number, ceiling: number): void {
        const names = cell.blockNames;
        const slots = (this.terrainCellSlots ??= new Int32Array(names.length));
        // Resolved on first use, so new names join the palette in the order the blocks are written,
        // as they do through the name writer.
        slots.fill(UNRESOLVED_SLOT);
        const codes = cell.codes;
        const scheduleBit = cell.scheduleBit;
        const lowY = Math.max(cell.firstY, floor, this.minY);
        const highY = Math.min(cell.lastY, ceiling, this.maxY);
        for (let x = cell.firstX; x <= cell.lastX; x++) {
            for (let z = cell.firstZ; z <= cell.lastZ; z++) {
                const column = this.columnIndex(x, z);
                if (column === -1) continue;
                const base = (x - cell.firstX) * cell.strideX + (z - cell.firstZ) * cell.strideZ - cell.firstY;
                for (let y = highY; y >= lowY; y--) {
                    const code = codes[base + y]!;
                    const blockCode = code & ~scheduleBit;
                    let slot = slots[blockCode]!;
                    if (slot === UNRESOLVED_SLOT) {
                        const name = names[blockCode]!;
                        slot = name === AIR ? AIR_SLOT : this.paletteSlotForName(name);
                        slots[blockCode] = slot;
                    }
                    if (slot === AIR_SLOT) continue;
                    // The same test the name writer makes: air of another name, or a tile no longer
                    // fresh, takes the full bookkeeping.
                    if (!this.directTerrainWriting || this.isAirByPaletteSlot[slot]) {
                        this.writeName(x, y, z, names[blockCode]!);
                    } else {
                        this.states[column * this.height + (y - this.minY)] = slot;
                        if (y > this.highest[column]!) this.highest[column] = y;
                    }
                    // Java's `doFill` marks the fluid the aquifer asked to update for post-processing.
                    if ((code & scheduleBit) !== 0) this.markForPostProcessing(x, y, z);
                }
            }
        }
    }

    /**
     * Writes a block a structure template resolved, which is already a Bedrock state.
     *
     * The Java view the region keeps beside it is the Bedrock identifier with no properties.
     * That only decides what a later feature reads back at the position, and the two editions
     * agree on the identifier for every block a vanilla template places; the chunk gets the
     * exact Bedrock state.
     */
    public writeBedrock(x: number, y: number, z: number, state: BedrockBlockState): boolean {
        const index = this.indexOf(x, y, z);
        if (index === -1) return false;

        this.writeResolvedSlot(index, x, y, z, this.bedrockSlot(state));
        return true;
    }

    /** Starts collecting decoration writes so neighboring chunks can receive their share. */
    public beginWriteTracking(): void {
        this.directTerrainWriting = false;
        this.trackingWrites = true;
        this.trackedWrites.clear();
        this.trackedStructureWrites.clear();
        this.trackedBlockEntityRemovals.clear();
        this.trackedBlockEntities.clear();
        this.trackedEntitySpawns.length = 0;
        this.trackedFluidTicks.length = 0;
    }

    /**
     * Runs a structure piece's placement, marking what it writes as the structure's.
     *
     * The marks ride along in the patches as {@link RegionChunkPatch.structureBlocks}. A later
     * write at the same position by a feature of this pass takes the mark away again, because
     * that feature saw the structure's block and Java would have let it through too.
     */
    public withStructureWrites<T>(place: () => T): T {
        const wasPlacing = this.placingStructure;
        this.placingStructure = true;
        try {
            return place();
        } finally {
            this.placingStructure = wasPlacing;
        }
    }

    /** Returns the writes grouped by destination chunk, then stops tracking. */
    public takeTrackedPatches(): readonly RegionChunkPatch[] {
        this.trackingWrites = false;
        const patches = new Map<string, MutableRegionPatch>();
        const patchFor = (chunkX: number, chunkZ: number): MutableRegionPatch => {
            const key = `${chunkX},${chunkZ}`;
            let patch = patches.get(key);
            if (patch === undefined) {
                patch = {
                    chunkX,
                    chunkZ,
                    blocks: [],
                    blockEntityRemovals: [],
                    blockEntities: [],
                    entitySpawns: [],
                    fluidTicks: [],
                    structureBlocks: []
                };
                patches.set(key, patch);
            }
            return patch;
        };

        for (const write of this.trackedWrites.values()) {
            patchFor(Math.floor(write.x / 16), Math.floor(write.z / 16)).blocks.push(write);
        }
        for (const position of this.trackedStructureWrites.values()) {
            patchFor(Math.floor(position.x / 16), Math.floor(position.z / 16)).structureBlocks.push(position);
        }
        for (const removal of this.trackedBlockEntityRemovals.values()) {
            patchFor(Math.floor(removal.x / 16), Math.floor(removal.z / 16)).blockEntityRemovals.push(removal);
        }
        for (const blockEntity of this.trackedBlockEntities.values()) {
            patchFor(Math.floor(blockEntity.x / 16), Math.floor(blockEntity.z / 16)).blockEntities.push(blockEntity);
        }
        for (const spawn of this.trackedEntitySpawns) {
            patchFor(Math.floor(spawn.x / 16), Math.floor(spawn.z / 16)).entitySpawns.push(spawn);
        }
        for (const tick of this.trackedFluidTicks) {
            patchFor(Math.floor(tick.x / 16), Math.floor(tick.z / 16)).fluidTicks.push(tick);
        }

        this.trackedWrites.clear();
        this.trackedStructureWrites.clear();
        this.trackedBlockEntityRemovals.clear();
        this.trackedBlockEntities.clear();
        this.trackedEntitySpawns.length = 0;
        this.trackedFluidTicks.length = 0;
        return [...patches.values()];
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
            const destinationSlot =
                block.bedrock === undefined ? this.paletteSlot(block.java) : this.bedrockSlot(block.bedrock);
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
                let copiedState = false;
                for (let y = this.minY; y <= sourceTop; y++) {
                    const sourceIndex = sourceColumn * this.height + (y - this.minY);
                    const sourceSlot = source.states[sourceIndex]!;
                    if (sourceSlot === 0) continue;

                    const targetIndex = targetColumn * this.height + (y - this.minY);
                    const targetSlot = destinationSlots[sourceSlot]!;
                    if (targetSlot === 0) continue;
                    const block = this.palette[targetSlot]!;

                    this.states[targetIndex] = targetSlot;
                    copiedState = true;
                    this.blockEntities.delete(targetIndex);
                    if (this.trackingWrites) {
                        this.trackedBlockEntities.delete(targetIndex);
                        this.trackedWrites.set(targetIndex, { x, y, z, block });
                    }
                    if (y > this.highest[targetColumn]!) this.highest[targetColumn] = y;
                }
                if (copiedState) this.invalidateHeightmapCache(targetColumn);
            }
        }
        for (const blockEntity of source.centerBlockEntities()) {
            this.attachBlockEntity({ x: blockEntity.x, y: blockEntity.y, z: blockEntity.z }, blockEntity.request);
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

        forEachBlockWrite(patch.blocks, (x, y, z) => {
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
        forEachBlockWrite(patch.blocks, (x, y, z, block) => {
            if (isKept(x, y, z)) return;
            const index = this.indexOf(x, y, z);
            if (index === -1 || yielded.has(index)) return;
            let facts = resolved.get(block);
            if (facts === undefined) {
                facts =
                    block.bedrock === undefined
                        ? { slot: this.paletteSlot(block.java), groundCover: this.isGroundCover(block.java) }
                        : { slot: this.bedrockSlot(block.bedrock), groundCover: false };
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
            this.attachBlockEntity({ x: blockEntity.x, y: blockEntity.y, z: blockEntity.z }, blockEntity.request);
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
        const removedBlockEntity = this.blockEntities.get(index);
        if (removedBlockEntity !== undefined) {
            if (this.trackingWrites) this.trackedBlockEntityRemovals.set(index, { x, y, z });
            this.blockEntities.delete(index);
        }
        if (this.trackingWrites) this.trackedBlockEntities.delete(index);

        const column = this.columnIndex(x, z);
        this.invalidateHeightmapCache(column);
        const isAir =
            this.viewWrites === undefined
                ? this.isAirByPaletteSlot[this.states[index]!]!
                : this.options.blocks.isAir(this.blockAt(x, y, z).java);
        if (!isAir) {
            if (y > this.highest[column]!) this.highest[column] = y;
        } else if (y === this.highest[column]) {
            // Removing the topmost block drops the column's ceiling to the next one down.
            let nextY = y - 1;
            if (this.viewWrites === undefined) {
                let nextIndex = index - 1;
                while (nextY >= this.minY && this.isAirByPaletteSlot[this.states[nextIndex]!]!) {
                    nextY--;
                    nextIndex--;
                }
            } else {
                while (nextY >= this.minY && this.options.blocks.isAir(this.blockAt(x, nextY, z).java)) nextY--;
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
                if (this.terrainSources === undefined && this.viewWrites === undefined) {
                    // A region's own buffer holds a column as consecutive slots, minY first.
                    const start = this.columnIndex(x, z) * this.height;
                    for (let index = 0; index < this.height; index++) {
                        out[index] = this.palette[this.states[start + index]!]!.java.name;
                    }
                    return;
                }
                for (let y = this.minY; y <= this.maxY; y++) out[y - this.minY] = this.stateAt(x, y, z).name;
            },
            setBlock: (x, y, z, state) => {
                const index = this.indexOf(x, y, z);
                if (index === -1) return;
                const slot = slotOf(state);
                if (
                    this.viewWrites === undefined &&
                    !this.trackingWrites &&
                    this.blockEntities.size === 0 &&
                    !this.isAirByPaletteSlot[slot]
                ) {
                    // The terrain stage's tile has no overlay, tracking or block entity for a write
                    // to update, and a block that is not air can only raise its column's ceiling.
                    this.directTerrainWriting = false;
                    this.states[index] = slot;
                    const column = this.columnIndex(x, z);
                    this.invalidateHeightmapCache(column);
                    if (y > this.highest[column]!) this.highest[column] = y;
                } else {
                    this.writeResolvedSlot(index, x, y, z, slot);
                }
                // Java's surface pass marks a block it places that holds fluid for post-processing.
                if (fluidAt(slot)) this.markForPostProcessing(x, y, z);
            },
            surfaceHeight: (localX, localZ) => {
                const column = this.columnIndex(this.chunkX * 16 + localX, this.chunkZ * 16 + localZ);
                return (this.frozenSurface ?? this.highest)[column]!;
            }
        };
    }

    /** The seam `@jsprismarine/features` decorates through. */
    public featureWorld(): FeatureWorld {
        return {
            minY: this.minY,
            height: this.height,
            seaLevel: this.options.seaLevel,
            seed: this.options.seed,
            blocks: this.options.blocks,
            getBlock: (position) => this.stateAt(position.x, position.y, position.z),
            setBlock: (position, state, options) => {
                if (!this.write(position.x, position.y, position.z, state)) return false;
                if (options?.postProcess !== false)
                    this.markPostProcessOf(position.x, position.y, position.z, state.name);
                return true;
            },
            getHeight: (heightmap, x, z) => this.heightAt(heightmap, x, z),
            getBiome: (position) => this.options.biomeAt(position.x, position.y, position.z),
            setBlockEntity: (position, data) => this.attachBlockEntity(position, data),
            spawnEntity: (type, position, options) => this.recordEntity(type, position, options),
            scheduleFluidTick: (position) => this.scheduleFluidTick(position.x, position.y, position.z),
            markForPostProcessing: (position) => this.markForPostProcessing(position.x, position.y, position.z),
            placeTemplate: (request) => this.stampTemplate(request),
            ...(this.options.isColdEnoughToSnow
                ? {
                      isColdEnoughToSnow: (position: { x: number; y: number; z: number }) =>
                          this.options.isColdEnoughToSnow!(position.x, position.y, position.z)
                  }
                : {})
        };
    }

    /** The block entities attached inside the center chunk, which is the chunk that is kept. */
    public centerBlockEntities(): readonly RegionBlockEntity[] {
        return [...this.blockEntities.values()].filter((entry) => this.isInCenterChunk(entry.x, entry.z));
    }

    /** The entities asked for inside the center chunk, in the order the features asked. */
    public centerEntitySpawns(): readonly RegionEntitySpawn[] {
        return this.entitySpawns.filter((spawn) => this.isInCenterChunk(Math.floor(spawn.x), Math.floor(spawn.z)));
    }

    /** The fluid ticks asked for inside the center chunk, in the order they were asked for. */
    public centerFluidTicks(): readonly RegionFluidTick[] {
        return this.fluidTicks.filter((tick) => this.isInCenterChunk(tick.x, tick.z));
    }

    /**
     * Asks for the fluid at a position to be ticked once the chunk is in a world, a feature's or a
     * structure piece's `WorldGenLevel.scheduleTick`. The world ticks it only if fluid still
     * stands there.
     */
    public scheduleFluidTick(x: number, y: number, z: number): void {
        this.recordFluidTick(x, y, z, false);
    }

    /**
     * Marks a position for the work Java's `LevelChunk.postProcessGeneration` does once the chunk
     * is in a world, Java's `ChunkAccess.markPosForPostProcessing`: the fluid standing there is
     * ticked, and a block that is not itself a fluid is settled against its neighbors.
     *
     * The noise fill, the carvers and the surface pass mark the fluids they place, a multiface
     * growth marks each face it places, and a structure piece marks its fences, torches, ladders
     * and bars.
     *
     * @javaSource LevelChunk.postProcessGeneration
     * @javaSource ChunkAccess.markPosForPostProcessing
     */
    public markForPostProcessing(x: number, y: number, z: number): void {
        this.recordFluidTick(x, y, z, true);
    }

    /**
     * Marks the position a block just written asks post-processing for, Java's
     * `WorldGenRegion.setBlock` calling `BlockState.getPostProcessPos`: a mushroom marks itself,
     * and soul sand and magma mark the block above, where a bubble column would rise.
     *
     * @param name - The block's name, in Java or Bedrock spelling.
     */
    public markPostProcessOf(x: number, y: number, z: number, name: string): void {
        const offset = POST_PROCESS_OFFSETS.get(name);
        if (offset !== undefined) this.markForPostProcessing(x, y + offset, z);
    }

    private recordFluidTick(x: number, y: number, z: number, postProcess: boolean): void {
        if (this.indexOf(x, y, z) === -1) return;

        const tick: RegionFluidTick = postProcess ? { x, y, z, postProcess } : { x, y, z };
        this.fluidTicks.push(tick);
        if (this.trackingWrites) this.trackedFluidTicks.push(tick);
    }

    /**
     * The center chunk's blocks as palette slots, for the translation pass.
     *
     * A radius-0 region is already exactly the center chunk in exactly this layout, so it hands
     * its own buffers over rather than copying them. They stay the region's, so a caller reads
     * them and does not keep them.
     */
    public centerBlockSlots(): CenterBlockSlots {
        if (this.radius === 0) return { palette: this.palette, slots: this.states, columnTops: this.highest };

        const slots = new Uint16Array(256 * this.height);
        const columnTops = new Int32Array(256).fill(this.minY - 1);
        for (let localX = 0; localX < 16; localX++) {
            for (let localZ = 0; localZ < 16; localZ++) {
                const source = this.columnIndex(this.chunkX * 16 + localX, this.chunkZ * 16 + localZ);
                if (source === -1) continue;

                const target = localX * 16 + localZ;
                columnTops[target] = this.highest[source]!;
                slots.set(this.states.subarray(source * this.height, (source + 1) * this.height), target * this.height);
            }
        }

        return { palette: this.palette, slots, columnTops };
    }

    /** Every non-air block the center chunk holds, for the translation pass. */
    public forEachCenterBlock(visit: (localX: number, y: number, localZ: number, block: RegionBlock) => void): void {
        for (let localX = 0; localX < 16; localX++) {
            for (let localZ = 0; localZ < 16; localZ++) {
                const x = this.chunkX * 16 + localX;
                const z = this.chunkZ * 16 + localZ;
                const top = this.highest[this.columnIndex(x, z)]!;
                for (let y = this.minY; y <= top; y++) {
                    const index = this.indexOf(x, y, z);
                    const slot = this.states[index]!;
                    if (!this.isAirByPaletteSlot[slot]!) visit(localX, y, localZ, this.palette[slot]!);
                }
            }
        }
    }

    /**
     * Stamps a structure template, which `template` and `fossil` delegate to.
     *
     * @returns Whether any block landed, or false on a server that carries no templates, which
     *   is the same answer the feature gets for a placement the world refused.
     */
    private stampTemplate(request: TemplateRequest): boolean {
        const source = this.options.templates;
        if (source === undefined) return false;

        const target: TemplateTarget = {
            blockAt: (x, y, z) => this.stateAt(x, y, z),
            heightAt: (heightmap, x, z) => this.heightAt(heightmap, x, z),
            hasTag: (identifier, tag) => this.options.blocks.hasTag({ name: identifier, properties: {} }, tag),
            write: (x, y, z, state) => {
                if (!this.writeBedrock(x, y, z, state)) return false;
                this.markPostProcessOf(x, y, z, state.name);
                return true;
            },
            setBlockEntity: (x, y, z, entity) => this.attachBlockEntity({ x, y, z }, entity)
        };

        return placeJavaTemplate(request, source, target, this.options.seed);
    }

    /**
     * Records a block entity against the block a feature just wrote.
     *
     * A position outside the region is dropped, the same way the block write that preceded it
     * was dropped, so the two never disagree about whether the block is there.
     */
    private attachBlockEntity(position: BlockPos, request: BlockEntityRequest): void {
        this.directTerrainWriting = false;
        const index = this.indexOf(position.x, position.y, position.z);
        if (index === -1) return;

        const blockEntity = { x: position.x, y: position.y, z: position.z, request };
        this.blockEntities.set(index, blockEntity);
        if (this.trackingWrites) {
            this.trackedBlockEntityRemovals.delete(index);
            this.trackedBlockEntities.set(index, blockEntity);
        }
    }

    /**
     * Records an entity a feature built its blocks around.
     *
     * The feature names a block position, and an entity stands in the middle of its block, which
     * is where Java's `end_spike` puts the crystal it summons.
     */
    private recordEntity(type: string, position: BlockPos, options: EntitySpawnOptions | undefined): void {
        this.spawnEntityAt(type, position.x + 0.5, position.y, position.z + 0.5, options?.yaw ?? 0, options);
    }

    /**
     * Records an entity at the position it stands on, which a structure template saves whole.
     *
     * A template's entities sit between blocks: a cushion is saved at y 0.9375 and a villager
     * in the middle of its block, so the coordinates are taken as given rather than snapped to
     * the block the entity happens to be over.
     *
     * @param options - What the spawn carries beyond its yaw: an end crystal's beam target, its
     * base plate flag and its invulnerability.
     */
    public spawnEntityAt(
        type: string,
        x: number,
        y: number,
        z: number,
        yaw: number,
        options?: Omit<EntitySpawnOptions, 'yaw'>
    ): void {
        if (this.indexOf(Math.floor(x), Math.floor(y), Math.floor(z)) === -1) return;

        const spawn: RegionEntitySpawn = {
            type,
            x,
            y,
            z,
            yaw,
            ...(options?.beamTarget === undefined ? {} : { beamTarget: options.beamTarget }),
            ...(options?.showBottom === undefined ? {} : { showBottom: options.showBottom }),
            ...(options?.invulnerable === undefined ? {} : { invulnerable: options.invulnerable })
        };
        this.entitySpawns.push(spawn);
        if (this.trackingWrites) this.trackedEntitySpawns.push(spawn);
    }

    /** Whether a block column belongs to the chunk being generated rather than to a neighbor. */
    private isInCenterChunk(x: number, z: number): boolean {
        return x >> 4 === this.chunkX && z >> 4 === this.chunkZ;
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
        this.writeSlot(index, x, y, z, slot);
        this.afterWrite(index, x, y, z);
        this.trackWrite(index, x, y, z);
    }

    private trackWrite(index: number, x: number, y: number, z: number): void {
        if (!this.trackingWrites) return;

        this.trackedWrites.set(index, { x, y, z, block: this.blockAt(x, y, z) });
        if (this.placingStructure) this.trackedStructureWrites.set(index, { x, y, z });
        else this.trackedStructureWrites.delete(index);
    }

    /** Writes a palette slot into this region or, for a feature view, into its write overlay. */
    private writeSlot(index: number, x: number, y: number, z: number, slot: number): void {
        this.directTerrainWriting = false;
        const overlays = this.viewWrites;
        if (overlays === undefined) {
            this.states[index] = slot;
            return;
        }
        // The overlay stores the slot plus one, so a 16-bit slot needs room for it.
        if (slot >= 0xffff) throw new PrismarineGenerationErrors.RegionPaletteFull();
        const localX = x - this.originX;
        const localZ = z - this.originZ;
        const tile = (localX >> 4) * 3 + (localZ >> 4);
        const overlay = (overlays[tile] ??= new Uint16Array(16 * 16 * this.height));
        overlay[((localX & 15) * 16 + (localZ & 15)) * this.height + (y - this.minY)] = slot + 1;
    }

    private heightAt(heightmap: HeightmapType, x: number, z: number): number {
        const column = this.columnIndex(x, z);
        if (column === -1) return this.minY;

        // Java's `terrain` status keeps the final heightmaps, so once a chunk's terrain is done
        // nothing updates its two worldgen ones again: a structure's street drops onto the
        // carved terrain, not onto the floor of the well another piece just placed beside it,
        // and a feature that asks for `OCEAN_FLOOR_WG` sees the sea floor under a shipwreck.
        // The terrain tiles under a feature view are exactly that terrain.
        const sources = this.terrainSources;
        if (sources !== undefined && (heightmap === 'WORLD_SURFACE_WG' || heightmap === 'OCEAN_FLOOR_WG')) {
            return this.terrainHeightAt(sources, heightmap, column, x, z);
        }

        let cache = this.heightmapCaches.get(heightmap);
        if (cache === undefined) {
            this.directTerrainWriting = false;
            // A valid heightmap answer is at least minY, so minY - 1 marks an uncached column.
            cache = new Int32Array(this.highest.length).fill(this.minY - 1);
            this.heightmapCaches.set(heightmap, cache);
        }
        const cachedHeight = cache[column]!;
        if (cachedHeight !== this.minY - 1) return cachedHeight;

        const matches = this.heightmapPredicate(heightmap);
        for (let y = this.highest[column]!; y >= this.minY; y--) {
            if (matches(this.stateAt(x, y, z))) {
                cache[column] = y + 1;
                return y + 1;
            }
        }

        cache[column] = this.minY;
        return this.minY;
    }

    /** A worldgen heightmap of the terrain tiles under a feature view, which decoration never moves. */
    private terrainHeightAt(
        sources: readonly (GenerationRegion | undefined)[],
        heightmap: 'WORLD_SURFACE_WG' | 'OCEAN_FLOOR_WG',
        column: number,
        x: number,
        z: number
    ): number {
        let cache = this.terrainHeightmapCaches.get(heightmap);
        if (cache === undefined) {
            // A valid heightmap answer is at least minY, so minY - 1 marks an uncached column.
            cache = new Int32Array(this.highest.length).fill(this.minY - 1);
            this.terrainHeightmapCaches.set(heightmap, cache);
        }
        const cachedHeight = cache[column]!;
        if (cachedHeight !== this.minY - 1) return cachedHeight;

        const localX = x - this.originX;
        const localZ = z - this.originZ;
        const tile = sources[(localX >> 4) * 3 + (localZ >> 4)];
        const matches = this.heightmapPredicate(heightmap);
        let height = this.minY;
        if (tile !== undefined) {
            const tileColumn = tile.columnIndex(x, z);
            for (let y = tile.highest[tileColumn]!; y >= this.minY; y--) {
                const block = tile.palette[tile.states[tileColumn * this.height + (y - this.minY)]!];
                if (block !== undefined && matches(block.java)) {
                    height = y + 1;
                    break;
                }
            }
        }
        cache[column] = height;
        return height;
    }

    /** Invalidates heightmap answers after a block changes in one column. */
    private invalidateHeightmapCache(column: number): void {
        for (const cache of this.heightmapCaches.values()) cache[column] = this.minY - 1;
    }

    private paletteSlot(state: BlockState): number {
        const key = javaPaletteKey(state);

        const existing = this.paletteIndex.get(key);
        if (existing !== undefined) return existing;

        const slot = this.addPaletteBlock({ java: state });
        this.paletteIndex.set(key, slot);
        return slot;
    }

    /**
     * The palette slot for a Bedrock state, in its own key space.
     *
     * The namespace matters: a Java `minecraft:bone_block[axis=y]` and the Bedrock state a
     * template resolved to the same block are different entries, because only the second one
     * reaches the chunk without a mapping lookup.
     */
    private bedrockSlot(state: BedrockBlockState): number {
        const key = bedrockPaletteKey(state);

        const existing = this.paletteIndex.get(key);
        if (existing !== undefined) return existing;

        // Everything that reads the region back speaks Java: a later structure piece's rule
        // tests the block it lands on, a feature its ground. A template's block therefore carries
        // the Java state it stands for, and only a Bedrock-only block keeps its own name.
        const java = bedrockBlockStateToJava(state.name, state.states);
        const slot = this.addPaletteBlock({
            java:
                java.kind === 'mapped'
                    ? { name: java.java.name, properties: { ...java.java.properties } }
                    : { name: state.name, properties: {} },
            bedrock: state
        });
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

    /** Whether the region holds a column's terrain: the center chunk's, or a feature view's nine. */
    public holdsColumn(x: number, z: number): boolean {
        return this.columnIndex(x, z) !== -1;
    }

    private columnIndex(x: number, z: number): number {
        const localX = x - this.originX;
        const localZ = z - this.originZ;
        if (localX < 0 || localX >= this.width || localZ < 0 || localZ >= this.width) return -1;

        return localX * this.width + localZ;
    }

    private heightmapPredicate(heightmap: HeightmapType): (state: BlockState) => boolean {
        const cached = this.heightmapPredicates.get(heightmap);
        if (cached !== undefined) return cached;

        const blocks = this.options.blocks;
        let matches: (state: BlockState) => boolean;
        switch (heightmap) {
            case 'WORLD_SURFACE':
            case 'WORLD_SURFACE_WG':
                matches = (state) => !blocks.isAir(state);
                break;
            case 'OCEAN_FLOOR':
            case 'OCEAN_FLOOR_WG':
                matches = (state) => blocks.isSolid(state);
                break;
            case 'MOTION_BLOCKING':
                matches = (state) => blocks.isSolid(state) || blocks.fluid(state) !== 'empty';
                break;
            case 'MOTION_BLOCKING_NO_LEAVES':
                matches = (state) =>
                    (blocks.isSolid(state) || blocks.fluid(state) !== 'empty') &&
                    !blocks.hasTag(state, 'minecraft:leaves');
                break;
        }
        this.heightmapPredicates.set(heightmap, matches);
        return matches;
    }
}
