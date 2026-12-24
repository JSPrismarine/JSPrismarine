/**
 * The generator that runs Java Edition's published world generation data.
 *
 * It composes five packages, in Java's own order: `@jsprismarine/worldgen` for the density
 * functions, the aquifers, the biome source, the carvers and the surface rules, then
 * `@jsprismarine/features` for the decoration pass. Everything those produce is a Java block
 * state, so the whole chunk is built in a {@link GenerationRegion} and translated to Bedrock
 * runtime ids once, at the end.
 *
 * The registries come from the loaded pack stack and the data generator reports; see
 * [`javaWorldgenData.ts`](javaWorldgenData.ts). A server with neither cannot run this
 * generator, and says so rather than producing a world that is quietly not Java's.
 */
import type { CarvingFilter } from '@jsprismarine/worldgen/blending/Blender';
import type { StoredChunkReader } from '../../providers/Provider';
import type { OldChunkRecord } from './javaBlending';
import { BLENDING_RECORD_RADIUS, OldChunks, blendedBiomeCells, blenderFor } from './javaBlending';
import { performance } from 'node:perf_hooks';
import { setImmediate as yieldEventLoop } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { threadId } from 'node:worker_threads';

import type { GenerationPriority, GenerationTask, GenerationTransport, StepRegion } from '@jsprismarine/chunkgen';
import type { ReusableInput } from '@jsprismarine/chunkgen/reusableInput';
import { reusableInput } from '@jsprismarine/chunkgen/reusableInput';
import {
    ChunkHolderMap,
    FEATURE_PATCH_ORDER,
    GENERATION_PRIORITIES,
    GenerationPool,
    GenerationScheduler,
    generationPyramidFor,
    InboundFeaturePatches,
    createGenerationTransport,
    mergeGenerationStats,
    ShardedGenerationPool
} from '@jsprismarine/chunkgen';
import type { BlockOracle, BlockPos, FeatureWorld, PlacedFeature } from '@jsprismarine/features';
import type { ChunkLight } from '@jsprismarine/lighting';
import {
    DECORATION_STEPS,
    FeatureLoader,
    WorldgenRandom,
    placeFeature,
    sortFeaturesPerStep
} from '@jsprismarine/features';
import { javaEntityTypeToBedrock } from '@jsprismarine/mapping';
import { boxesOverlap } from '@jsprismarine/structures';
import type { BoundingBox } from '@jsprismarine/structures';
import type {
    BiomeClimate,
    BiomeResolver,
    BiomeSource,
    BiomeSourceDefinition,
    CarverConfig,
    CellFluids,
    CarverPlanStarts,
    DensityFunctionNode,
    LocalBiomes,
    MaterialRuleNode,
    NoiseGeneratorSettings,
    SurfacePass
} from '@jsprismarine/worldgen';
import {
    BiomeManager,
    CarvingMask,
    ChunkSampler,
    MaterialRuleData,
    RandomState,
    SurfaceSystem,
    WorldgenData,
    carveChunk,
    carversFromNoiseBiome,
    coldEnoughToSnow,
    createCarverStarts,
    createClimateSampler,
    findNoiseSpawnPosition,
    parseBiomeClimate,
    parseBiomeSource,
    parseCarver
} from '@jsprismarine/worldgen';
import { createBiomeCellMemo } from '@jsprismarine/worldgen/biome/BiomeSource';
import type { BiomeCellMemo } from '@jsprismarine/worldgen/biome/BiomeSource';

import { UNKNOWN_RUNTIME_ID } from '@jsprismarine/protocol';
import { BlockRuntimeIds } from '../../../block/state/BlockRuntimeIds';
import { BlockStateSchemas } from '../../../block/state/BlockStateSchema';
import BlockStorage from '../../chunk/BlockStorage';
import { packBiomePalette } from '../../chunk/biomePalette';
import Chunk from '../../chunk/Chunk';
import { ChunkBiomes } from '../../chunk/ChunkBiomes';
import SubChunk from '../../chunk/SubChunk';
import { Dimensions } from '../../DimensionType';
import { minSubChunk, subChunkCount } from '../../Dimension';
import type { DimensionType } from '../../DimensionType';
import type { WorldConfig } from '../../World';
import { GenerationStopped } from '../../Generator';
import type {
    BiomeSearchRequest,
    BiomeSearchResult,
    ChunkRequestOptions,
    GenerationControl,
    Generator,
    GeneratorLight,
    LocateTagRegistry,
    StructureSearchRequest,
    StructureSearchResult,
    SurfaceProbe,
    SpawnChunkResult
} from '../../Generator';
import { findClosestBiome } from './biomeSearch';
import { GenerationChunk } from './GenerationChunk';
import type { MergeInputs } from './GenerationChunk';
import { GenerationQueue } from './GenerationQueue';
import { urgencyAround } from './urgencyAround';
import type { BedrockSection, BedrockSectionsInput } from './bedrockSections';
import { buildBedrockSections, isBedrockSections } from './bedrockSections';
import { lightSections } from './sectionsLight';
import { carveColumn } from './carveColumn';
import { GenerationRegion, paletteOfWrites } from './GenerationRegion';
import { packFeaturePatches, unpackFeaturePatches } from './featurePatchWire';
import type {
    GenerationRegionOptions,
    GenerationRegionPayload,
    GenerationRegionTransfer,
    PackedBiomeSections,
    RegionBiomeCells,
    RegionBlock,
    RegionBlockEntity,
    RegionChunkPatch,
    RegionEntitySpawn,
    RegionFluidTick
} from './GenerationRegion';
import type { KeptStageResult, KeptTileAnswer } from './keptStages';
import { isKeptPatchAnswers, KEPT_PATCH_ANSWER, KEPT_TILE_ANSWER } from './keptStages';
import type { MergedChunkParts } from './mergedChunk';
import {
    isMergedChunkParts,
    mergeFeatureWrites,
    translatePalette,
    translateSlots,
    workerLightTableOf
} from './mergedChunk';
import type { WorkerLightTable } from './mergedChunk';
import { createJavaBlockOracle } from './javaBlockOracle';
import { createBlockEntity, createEntitySpawn } from './javaGeneratedContent';
import type { BeardJunction, BeardPiece } from './javaStructureBeard';
import { BEARD_RADIUS, createBeardifier } from './javaStructureBeard';
import { createNoiseStructureLevel } from './javaStructureLevel';
import { SampleContextPool } from './SampleContextPool';
import { asStructureRandom } from './javaStructureRandom';
import { settleShapes } from './javaShapeUpdates';
import { chunkWriteBox, createRegionStructureWriter } from './javaStructureRegion';
import { createTagExpander } from './javaStructurePlacement';
import type { PlacedFeatureReference } from '@jsprismarine/structures/jigsaw';
import type {
    StructureBuilder,
    StructureStart,
    StructureStartCandidate,
    StructureStartPlan,
    StructureStartPlanEntry
} from './javaStructureStarts';
import { StructureStartSource } from './javaStructureStarts';
import { StructureStartPlanBroker, structureStartKeyOf, structureStartOwnerOf } from './javaStructurePlanBroker';
import { createStructureTemplateStore } from './javaStructureTemplatePiece';
import { STRUCTURE_BUILDERS } from './javaStructureTypes';
import type { TemplateSource } from './javaTemplatePlacement';
import type { JavaRegistry, JavaWorldgenRegistries } from './javaWorldgenData';
import { fingerprintWorldgenInput, TerrainProtoCache, terrainProtoCacheKey } from './TerrainProtoCache';
import type { TerrainProtoCacheOptions } from './TerrainProtoCache';
import type { SharedTerrainTileStore } from './SharedTerrainTileStore';
import { shareRegistryBundle } from './registryBundle';
import { shareClimateTables } from './sharedClimateTables';
import type { ChunkPipelineSetup, ChunkTaskInput, FeatureTaskInput, MergedChunkTaskInput } from './chunkPipeline';
import type { TerrainPipelineSetup } from './terrainPipeline';
import { bedrockBiomeIdOf, JavaStateTranslator } from './javaTranslation';
import type { ChunkCompletionScheduler } from '../../ChunkCompletionQueue';
import { isPosition } from '../../../utils/isPosition';
import { isRecord } from '../../../utils/isRecord';
import { PrismarineGenerationErrors } from '@jsprismarine/errors/prismarine/generation';

/** Re-runs each proven skip through scalar density and aquifer sampling when debugging. */
const VERIFY_SKIPPED_WORLDGEN_CELLS = process.env['JSP_VERIFY_WORLDGEN_CELL_SKIPS'] === '1';

/** How a {@link DataDrivenGenerator} is built. */
export interface DataDrivenGeneratorOptions {
    /** The Java registries, already read off disk. */
    readonly registries: JavaWorldgenRegistries;
    /**
     * Builds shared immutable climate search tables when a worker pool starts. Defaults to true.
     * Set false to compare the worker-local table path or to force local parsing.
     */
    readonly shareClimateTables?: boolean;
    /** Shared climate tables supplied by a parent worker pipeline. */
    readonly sharedClimateParameters?: ReadonlyMap<string, SharedArrayBuffer>;
    /**
     * The dimension the instance's own `Generator` methods fill. Defaults to the Overworld.
     *
     * With {@link DataDrivenGeneratorOptions.noiseSettings} and
     * {@link DataDrivenGeneratorOptions.biomeSource} this is the default {@link PipelineKey};
     * {@link DataDrivenGenerator.forStem} serves any other.
     */
    readonly dimension?: DimensionType;
    /** The `worldgen/noise_settings` identifier of the default key. Defaults to `minecraft:overworld`. */
    readonly noiseSettings?: string;
    /**
     * The biome layout of the default key, as the `biome_source` of a level stem describes it.
     *
     * A definition rather than a built `BiomeSource`, because the worker threads build their
     * own generator and an object with closures cannot cross a thread. A `multi_noise` preset
     * resolves through the `reports/biome_parameters` registry. Defaults to the
     * `minecraft:overworld` preset.
     */
    readonly biomeSource?: BiomeSourceDefinition;
    /** Whether to run the decoration pass. On by default; a terrain test turns it off. */
    readonly decorate?: boolean;
    /** Whether to run the carvers. On by default. */
    readonly carve?: boolean;
    /**
     * Whether to place structures. On by default, and only meaningful when the decoration pass
     * runs, because Java places a structure's pieces inside the decoration step the structure
     * names.
     */
    readonly structures?: boolean;
    /** Overrides the builder for a `worldgen/structure` type, which a test uses to isolate one. */
    readonly structureBuilders?: ReadonlyMap<string, StructureBuilder>;
    /** Observes each worker-local structure-start cache miss for generation profiling. */
    readonly onStructureStartBuild?: (set: string, chunkX: number, chunkZ: number, elapsedMs: number) => void;
    /** Observes each terrain tile build for cross-shard duplication measurements. */
    readonly onTerrainTileBuild?: (dimension: string, seed: bigint, chunkX: number, chunkZ: number) => void;
    /**
     * How many chunk holders a pipeline retains at first, and the most it grows to; see
     * {@link RETAINED_HOLDERS} and {@link MAX_RETAINED_HOLDERS}, the defaults. A test sets small
     * values to make views evict one another, and equal ones to keep the limit fixed.
     */
    readonly retainedHolders?: { readonly initial: number; readonly max: number };
    /**
     * Where the structure templates `template` and `fossil` stamp come from.
     *
     * Absent by default: the templates are `.nbt` inside Mojang's server jar rather than in the
     * datapack the rest of the registries are read from, so a caller that wants them says so.
     */
    readonly templates?: TemplateSource;
    /**
     * Persist immutable `terrain` status tiles across restarts and holder eviction.
     *
     * This cache is off by default. Its directory should be dedicated to terrain records, and
     * `maxBytes` sets the record budget. Custom template sources must provide a stable
     * `worldgenFingerprint`; custom structure builders and worker pipelines cannot use this cache.
     */
    readonly persistentProtoCache?: TerrainProtoCacheOptions;
    /** Opt-in bounded process-local storage for terrain tiles shared by worker threads. */
    readonly sharedTerrainTileStore?: SharedTerrainTileStore;
    /** @internal Registry fingerprint shared by the parent with its whole-chunk workers. */
    readonly sharedTerrainRegistryFingerprint?: string;
    /** @internal Optional counter for measuring terrain tile builds across workers. */
    readonly terrainTileBuildStats?: SharedArrayBuffer;
    /**
     * How many chunks of one world are built at once.
     *
     * Defaults to `DEFAULT_CONCURRENCY`. A shutdown refuses everything past this depth
     * straight away, so a caller that wants a shutdown to drop a particular request has to keep
     * the depth below the number of requests it makes.
     */
    readonly concurrency?: number;
    /**
     * Where to run the `terrain` bodies, and how many at a time.
     *
     * Absent by default, which runs them on this thread. A pool is worth about 4.7 times one
     * thread at five or six workers on an Apple M1 Pro, and less past that, because six of its
     * eight cores are performance cores and a worker is a whole V8 isolate.
     *
     * Only `terrain` goes to a worker. It writes radius 0, its own chunk and nothing else, so
     * two of them can never touch the same block. Use {@link DataDrivenGeneratorOptions.stages}
     * to move `features` as well.
     */
    readonly terrain?: TerrainPoolOptions;
    /**
     * Where pure `terrain` and `features` status bodies run, sharing one holder map on this
     * thread. The pool keeps each tile and patch they leave, and later tasks name what they read.
     *
     * Use this when requests overlap: unlike {@link DataDrivenGeneratorOptions.chunks}, this
     * keeps shared neighborhood work in one scheduler instead of rebuilding it in worker-local
     * schedulers. It takes precedence over {@link DataDrivenGeneratorOptions.chunks} and
     * {@link DataDrivenGeneratorOptions.terrain} when more than one pool option is supplied.
     */
    readonly stages?: StagePoolOptions;
    /**
     * Where to run whole chunks, and how many at a time.
     *
     * Absent by default, which builds them on this thread. This is the pool that pays: a
     * `terrain` pool leaves the decoration pass and the structure layout here, which is 168 of
     * the 239 milliseconds a chunk costs, so no worker count takes it past 1.33 times. A pool
     * of whole chunks makes all but the Bedrock translation parallel.
     *
     * Pool options are alternatives, not layers. {@link DataDrivenGeneratorOptions.stages}
     * takes precedence when supplied; otherwise this option takes precedence over
     * {@link DataDrivenGeneratorOptions.terrain}, because a worker running the whole ladder runs
     * its own `terrain` inside it.
     */
    readonly chunks?: ChunkPoolOptions;
    /** Defers chunk translation when a tick can budget the non-gameplay completion work. */
    readonly completionQueue?: ChunkCompletionScheduler;
}

/** Where a generator runs whole chunks. */
export interface ChunkPoolOptions {
    /**
     * The module a worker imports to get its generator, which {@link defaultChunkPipeline}
     * answers for this package's own.
     */
    readonly pipeline: string;
    /** How many workers. */
    readonly workers: number;
    /** The worker entry, which defaults to `@jsprismarine/chunkgen`'s own. */
    readonly worker?: string;
    /**
     * How wide one worker's region is, in chunks.
     *
     * Left to `@jsprismarine/chunkgen`'s default unless a caller has measured something else.
     * See {@link ShardedGenerationPool}: this is the trade between building a neighborhood
     * twice and leaving a worker idle.
     */
    readonly regionChunks?: number;
    /** How far behind a region's owner falls before its work is given away. */
    readonly stealAfter?: number;
    /** Optional benchmark buffer with one heap-used byte count per worker after its last task. */
    readonly workerHeapStats?: SharedArrayBuffer;
    /** First-task wall, thread CPU, and heap measurements for each worker. */
    readonly workerStartupStats?: SharedArrayBuffer;
    /** Optional directory where each worker writes one `.heapsnapshot` after its first task. */
    readonly workerHeapSnapshotDirectory?: string;
    /** Told once, with the reason, when the chunks end up on this thread after all. */
    readonly onUnavailable?: (reason: string) => void;
}

/** Where the shared generation scheduler runs independent status bodies. */
export interface StagePoolOptions {
    /** The worker module, which {@link defaultChunkPipeline} answers for this package. */
    readonly pipeline: string;
    /** How many workers may run terrain and feature bodies concurrently. */
    readonly workers: number;
    /** The worker entry, which defaults to `@jsprismarine/chunkgen`'s own. */
    readonly worker?: string;
    /**
     * The standard Java jar templates, when the main generator uses that same source.
     *
     * Arbitrary {@link TemplateSource} callbacks cannot cross the worker boundary. Leave this
     * unset for a custom source; terrain still runs in workers, while feature placement stays
     * here.
     */
    readonly javaTemplates?: boolean;
    /** Optional benchmark buffer with one heap-used byte count per worker after its last task. */
    readonly workerHeapStats?: SharedArrayBuffer;
    /** First-task wall, thread CPU, and heap measurements for each worker. */
    readonly workerStartupStats?: SharedArrayBuffer;
    /** Optional directory where each generation worker writes a heap snapshot after its first task. */
    readonly workerHeapSnapshotDirectory?: string;
    /**
     * Where the stage workers run. `process` starts a generation host process and falls back to
     * threads in this process when it cannot; absent or `in-process` keeps threads here. The
     * benchmark buffers above are shared memory and do not reach a host process.
     */
    readonly host?: 'process' | 'in-process';
    /** Told when a requested host process could not be used and stages run in threads here. */
    readonly onHostFallback?: (reason: string) => void;
    /** Told once when the worker module cannot be loaded and stages fall back to this thread. */
    readonly onUnavailable?: (reason: string) => void;
}

/** Where a generator runs its `terrain` bodies. */
export interface TerrainPoolOptions {
    /**
     * The module a worker imports to get its terrain pipeline, which
     * {@link defaultTerrainPipeline} answers for this package's own.
     *
     * A path rather than a resolved module, because the worker imports it itself.
     */
    readonly pipeline: string;
    /** How many workers. Five or six on this machine; more is worse. */
    readonly workers: number;
    /** The worker entry, which defaults to `@jsprismarine/chunkgen`'s own. */
    readonly worker?: string;
    /** Optional benchmark buffer with one heap-used byte count per worker after its last task. */
    readonly workerHeapStats?: SharedArrayBuffer;
    /** First-task wall, thread CPU, and heap measurements for each worker. */
    readonly workerStartupStats?: SharedArrayBuffer;
    /** Optional directory where each terrain worker writes a heap snapshot after its first task. */
    readonly workerHeapSnapshotDirectory?: string;
    /**
     * Told once, with the reason, when the `terrain` bodies end up on this thread after all.
     *
     * A generator that cannot run workers still generates. Whoever asked for a pool is the only
     * one who can say so where a person will read it, so the reason comes back out here rather
     * than being swallowed or thrown.
     */
    readonly onUnavailable?: (reason: string) => void;
}

/**
 * This package's own terrain pipeline module, beside this file or in a packaged executable.
 *
 * `.ts` in a dev checkout, `.js` in a built package, or a SEA asset specifier in the packaged
 * executable. A worker inherits `process.execArgv`, so a host started with `--import tsx` hands
 * its workers the same loader, and the single executable loads its bundled asset from `node:sea`.
 *
 * @returns The module path or embedded SEA asset specifier.
 */
export const defaultTerrainPipeline = (): string => {
    if (typeof JSP_SEA_TERRAIN_PIPELINE !== 'undefined') return `sea-asset:${JSP_SEA_TERRAIN_PIPELINE}`;
    if (typeof JSP_EMBEDDED_TERRAIN_PIPELINE !== 'undefined') return JSP_EMBEDDED_TERRAIN_PIPELINE;
    const beside = import.meta.url.endsWith('.ts') ? './terrainPipeline.ts' : './terrainPipeline.js';
    return fileURLToPath(new URL(beside, import.meta.url));
};

/**
 * Where a compiled Bun executable embedded the pipeline modules, defined at build time by
 * `.github/scripts/build-aot.mjs`, which passes them as extra compile entrypoints. Undefined
 * everywhere else.
 */
declare const JSP_EMBEDDED_CHUNK_PIPELINE: string | undefined;
declare const JSP_EMBEDDED_TERRAIN_PIPELINE: string | undefined;
/** SEA asset names are defined by `scripts/package-sea.mts`. */
declare const JSP_SEA_CHUNK_PIPELINE: string | undefined;
declare const JSP_SEA_TERRAIN_PIPELINE: string | undefined;

/**
 * This package's shared-status and legacy whole-chunk pipeline module, beside this file or in a packaged executable.
 *
 * Resolved the same way, and for the same reasons, as {@link defaultTerrainPipeline}.
 *
 * @returns The module path or embedded SEA asset specifier.
 */
export const defaultChunkPipeline = (): string => {
    if (typeof JSP_SEA_CHUNK_PIPELINE !== 'undefined') return `sea-asset:${JSP_SEA_CHUNK_PIPELINE}`;
    if (typeof JSP_EMBEDDED_CHUNK_PIPELINE !== 'undefined') return JSP_EMBEDDED_CHUNK_PIPELINE;
    const beside = import.meta.url.endsWith('.ts') ? './chunkPipeline.ts' : './chunkPipeline.js';
    return fileURLToPath(new URL(beside, import.meta.url));
};

/** What a `terrain` task carries besides its position, its seed and its pipeline key. */
export interface TerrainTaskInput extends ChunkTaskInput {
    /** The structure pieces that push this chunk's terrain around, laid out on the main thread. */
    readonly beard: readonly BeardPiece[];
    /** The junction points that contribute after the pieces, in Java's order. */
    readonly junctions: readonly BeardJunction[];
    /**
     * The old chunks within the blender's reach, when the save holds any; see
     * {@link OldChunks.recordsAround}. Absent for the common case of none.
     */
    readonly blending?: readonly OldChunkRecord[];
    /** Where the worker reads this tile's persistent cache record from and writes it to. */
    readonly persistentCache?: PersistentTerrainCacheRequest;
}

/**
 * A terrain tile's record in the persistent terrain cache, for the worker that builds the tile to
 * read and write itself.
 *
 * The main thread used to read every cached tile off disk, check and decode it, and then encode it
 * again for the generation host that runs the feature passes, and to encode and write every tile a
 * worker built. A server whose players explored spent a fifth of its main thread moving tiles
 * between the disk and the host. The worker that builds a tile now reads the record first and
 * writes it after, and the host keeps the tile for the feature passes either way.
 */
export interface PersistentTerrainCacheRequest {
    readonly directory: string;
    readonly maxBytes: number;
    /** The record's key, from {@link terrainProtoCacheKey}. */
    readonly key: string;
}

/** Whether a task's persistent cache request is one, checked at the thread boundary. */
export const isPersistentTerrainCacheRequest = (value: unknown): value is PersistentTerrainCacheRequest =>
    typeof value === 'object' &&
    value !== null &&
    'directory' in value &&
    typeof value.directory === 'string' &&
    'maxBytes' in value &&
    typeof value.maxBytes === 'number' &&
    'key' in value &&
    typeof value.key === 'string';

/**
 * Writes between directory scans for a worker's view of the persistent cache. Every worker counts
 * only its own writes between scans, so this bounds how far eight of them can run past the budget
 * together, to about 32 records each, and the scans run on the workers.
 */
const WORKER_CACHE_WRITES_PER_SCAN = 32;

/**
 * The dimension as a chunk task carries it: the bounds every chunk takes and the two ids the
 * pool and the cache key read.
 *
 * A {@link DimensionType} also holds its Java definition, attributes map included, and a task
 * is structured-cloned into a worker per chunk, so the key carries this record instead.
 * {@link pipelineDimensionOf} makes one from a type.
 */
export interface PipelineDimension {
    /** The Java `dimension_type` id, which keys the compiled pipeline. */
    readonly id: string;
    /** The Bedrock dimension id, which the pool shards tasks by. */
    readonly bedrockId: number;
    /** The lowest block y. */
    readonly minY: number;
    /** How many blocks tall the dimension is. */
    readonly height: number;
}

/** The record a task carries for a dimension type. */
export const pipelineDimensionOf = (dimension: DimensionType): PipelineDimension => ({
    id: dimension.id,
    bedrockId: dimension.bedrockId,
    minY: dimension.minY,
    height: dimension.height
});

/**
 * What picks one compiled pipeline out of a generator shared between dimensions: the settings a
 * level stem names and the dimension it fills. The seed is the other half of the cache key and
 * travels separately, because one key serves every world on the server that uses that stem.
 *
 * Plain data, because every task carries its key across the worker boundary and the worker
 * compiles the pipeline from it. One generator and one worker pool therefore serve the
 * Overworld, the Nether and the End instead of three of each.
 */
export interface PipelineKey {
    /** The `worldgen/noise_settings` identifier. */
    readonly noiseSettings: string;
    /**
     * The document {@link PipelineKey.noiseSettings} stands for when the stem carried its
     * settings inline instead of naming a registered id.
     *
     * Part of the key because the workers' registries are bundled when the pool opens, which
     * may be before a lazily loaded dimension is built; the first task that names an inline id
     * registers it where it runs.
     */
    readonly inlineNoiseSettings?: Readonly<Record<string, unknown>>;
    /** The biome layout, as the stem's `biome_source` describes it. */
    readonly biomeSource: BiomeSourceDefinition;
    /** The dimension whose bounds every chunk of this key takes. */
    readonly dimension: PipelineDimension;
}

/**
 * What {@link DataDrivenGenerator.forStem} takes: a {@link PipelineKey} whose dimension is the
 * whole type. The generator slims it for the tasks it sends and keeps the type for the chunks it
 * hands back, which carry it as `Chunk.getDimension()`.
 */
export interface StemKey extends Omit<PipelineKey, 'dimension'> {
    /** The dimension the stem fills. */
    readonly dimension: DimensionType;
}

/** The task-borne key of a stem key. */
/**
 * Whether the neighbor at a chunk offset decorates before the chunk in the merge's one order: a
 * row north of it, or west of it on its row. {@link FEATURE_PATCH_ORDER} lists the eight in
 * that order, so the chunk's own writes fall between `(-1, 0)` and `(1, 0)`.
 */
const decoratesBefore = (dx: number, dz: number): boolean => dz < 0 || (dz === 0 && dx < 0);

const pipelineKeyOf = (stem: StemKey): PipelineKey => ({
    noiseSettings: stem.noiseSettings,
    ...(stem.inlineNoiseSettings === undefined ? {} : { inlineNoiseSettings: stem.inlineNoiseSettings }),
    biomeSource: stem.biomeSource,
    dimension: pipelineDimensionOf(stem.dimension)
});

/** Projects worker task input back to the fields that identify a compiled worldgen pipeline. */
const pipelineIdentityOf = (key: PipelineKey): PipelineKey => ({
    noiseSettings: key.noiseSettings,
    ...(key.inlineNoiseSettings === undefined ? {} : { inlineNoiseSettings: key.inlineNoiseSettings }),
    biomeSource: key.biomeSource,
    dimension: key.dimension
});

/** Whether a value cloned across the worker boundary has every field of a {@link PipelineKey}. */
export const isPipelineKey = (value: unknown): value is PipelineKey =>
    typeof value === 'object' &&
    value !== null &&
    'noiseSettings' in value &&
    typeof value.noiseSettings === 'string' &&
    'biomeSource' in value &&
    typeof value.biomeSource === 'object' &&
    value.biomeSource !== null &&
    'type' in value.biomeSource &&
    typeof value.biomeSource.type === 'string' &&
    'dimension' in value &&
    typeof value.dimension === 'object' &&
    value.dimension !== null &&
    'id' in value.dimension &&
    typeof value.dimension.id === 'string' &&
    'bedrockId' in value.dimension &&
    typeof value.dimension.bedrockId === 'number' &&
    'minY' in value.dimension &&
    typeof value.dimension.minY === 'number' &&
    'height' in value.dimension &&
    typeof value.dimension.height === 'number';

/** The `worldgen/noise_settings` id of the default key, which is the Overworld's. */
const DEFAULT_NOISE_SETTINGS = 'minecraft:overworld';

/**
 * The string a pipeline is cached under: the key's three parts and the seed.
 *
 * The dimension enters by id, because a type's bounds follow from its id and the Java
 * definition it carries is not something to stringify per chunk.
 */
const pipelineCacheKey = (key: PipelineKey, seed: bigint): string =>
    `${key.dimension.id}\n${key.noiseSettings}\n${JSON.stringify(key.biomeSource)}\n${seed}`;

/** The string a parsed biome source is cached under; the parse costs up to 345 ms for the Overworld's. */
const biomeSourceCacheKey = (key: PipelineKey): string => `${key.dimension.id}\n${JSON.stringify(key.biomeSource)}`;

/** What the generator built for one key and seed, which every chunk of that world shares. */
interface SeededPipeline {
    /** The settings and dimension this pipeline was compiled for. */
    readonly key: PipelineKey;
    /** The dimension of {@link SeededPipeline.key}, whose bounds every chunk takes. */
    readonly dimension: PipelineDimension;
    /** The biome layout of {@link SeededPipeline.key}, parsed once per key. */
    readonly biomeSource: BiomeSource;
    readonly randomState: RandomState;
    readonly settings: NoiseGeneratorSettings;
    readonly surface: SurfaceSystem;
    readonly materialRule: MaterialRuleNode;
    readonly biomes: BiomeManager;
    /** The per-cell biome lookup every stage shares, so a cell is resolved once per world. */
    readonly biomeCells: BiomeResolver;
    /** The memory behind {@link biomeCells}, which an adopted tile's sampled cells are written into. */
    readonly biomeCellMemo: BiomeCellMemo;
    readonly possibleBiomes: ReadonlySet<string>;
    /** Every placed feature the dimension can run, indexed by decoration step then by index. */
    readonly featuresByStep: readonly StepFeatures[];
    /**
     * Any placed feature by identifier, including one no biome lists, which is what a jigsaw
     * feature element names. Undefined for an identifier this server cannot build.
     */
    readonly placedFeature: (reference: PlacedFeatureReference) => PlacedFeature | undefined;
    /** What each biome contributes to a chunk it touches. */
    readonly biomeDecoration: ReadonlyMap<string, BiomeDecoration>;
    /** The structure starts this world has, or undefined when structures are turned off. */
    readonly structures?: StructureStartSource;
    /** Coalesces structure plan requests across simultaneous chunk jobs for this seed and key. */
    readonly structurePlanBroker: StructureStartPlanBroker;
    /** The bare terrain the structures were laid out against. */
    readonly level: ReturnType<typeof createNoiseStructureLevel>;
    readonly carversOf: (biome: string) => readonly CarverConfig[];
    /** Which carvers start in each source chunk, which every chunk within eight sweeps again. */
    readonly carverStarts: CarverPlanStarts;
    readonly climateOf: (biome: string) => BiomeClimate;
    readonly oracle: BlockOracle;
    readonly translator: JavaStateTranslator;
    /** Where every chunk of this world sits on the ladder, and how long each one is kept. */
    readonly holders: ChunkHolderMap<GenerationChunk>;
    /** The layer loop that drives a chunk and its neighborhood up the ladder. */
    readonly scheduler: GenerationScheduler<GenerationChunk>;
    /**
     * The holders this generator keeps a reference on past the run that built them, oldest first.
     *
     * A run releases its whole neighborhood when it finishes, so without this every chunk would
     * rebuild the twenty-five terrain tiles a `full` target drives. The value is the position,
     * because releasing needs it and the key is a string.
     */
    readonly retained: Map<string, readonly [number, number]>;
    /**
     * How many holders {@link retained} may hold, from {@link RETAINED_HOLDERS} up to
     * {@link MAX_RETAINED_HOLDERS}, and the holders it let go most recently. Growing only when an
     * evicted holder is asked for again sizes it to the frontiers the players' views actually
     * keep open, so one player pays for one view and three players apart pay for three.
     */
    readonly retention: HolderRetention;
    /**
     * The chunks this pipeline has finished, oldest first, so a retained holder can be let go once
     * every chunk that could read it is among them. Bounded: forgetting one only keeps a holder
     * until {@link RETAINED_HOLDERS} evicts it.
     */
    readonly finished: Map<string, true>;
    /** Each chunk's biome palette, which its eight neighbors read while they decorate. */
    readonly chunkBiomes: Map<string, ReadonlySet<string>>;
    /**
     * The chunks waiting for their completion, by position, until each is recorded. Per
     * pipeline, because the same position under another seed or settings is another chunk.
     */
    readonly completions: Map<string, Promise<Chunk>>;
    /** How many chunks of this world are built at once, and what a shutdown refuses. */
    readonly queue: GenerationQueue;
}

/**
 * One decoration step's features, in the order that seeds them.
 *
 * This is Java's `FeatureSorter$StepFeatureData`: one list per step covering every biome of the
 * dimension, so a feature keeps its index wherever it is placed.
 */
interface StepFeatures {
    /** The placed feature identifier at each index. */
    readonly references: readonly string[];
    /** The feature at each index, absent when this server cannot build it. */
    readonly features: readonly (PlacedFeature | undefined)[];
}

type StructureSpawnBox = 'full' | 'piece';

interface StructureSpawnOverride {
    readonly structure: string;
    readonly boundingBox: StructureSpawnBox;
}

/** Every Java entity type listed by a biome's natural spawn table. */
const naturalSpawnTypesOf = (biomes: JavaWorldgenRegistries['biomes']): ReadonlySet<string> => {
    const types = new Set<string>();

    for (const document of biomes.values()) {
        if (!isRecord(document) || !isRecord(document.attributes)) continue;
        const spawns = document.attributes['minecraft:gameplay/natural_mob_spawns'];
        if (!isRecord(spawns) || !isRecord(spawns.argument) || !isRecord(spawns.argument.spawns_by_category)) continue;

        for (const entries of Object.values(spawns.argument.spawns_by_category)) {
            if (!Array.isArray(entries)) continue;
            for (const entry of entries) if (isRecord(entry) && typeof entry.type === 'string') types.add(entry.type);
        }
    }

    return types;
};

/** Indexes Java structure-only overrides by the entity identifier the live spawner uses. */
const structureSpawnOverridesOf = (
    structures: JavaWorldgenRegistries['structures'],
    naturalSpawnTypes: ReadonlySet<string>
) => {
    const byEntity = new Map<string, StructureSpawnOverride[]>();

    for (const [structure, value] of structures) {
        if (!isRecord(value) || !isRecord(value.spawn_overrides)) continue;

        for (const override of Object.values(value.spawn_overrides)) {
            if (!isRecord(override)) continue;
            const boundingBox = override.bounding_box;
            if (boundingBox !== 'full' && boundingBox !== 'piece') continue;
            if (!Array.isArray(override.spawns)) continue;

            for (const spawn of override.spawns) {
                if (!isRecord(spawn) || typeof spawn.type !== 'string') continue;
                // A type that appears in any Java biome table also spawns outside structures;
                // its override replaces the biome list only while the candidate is inside.
                if (naturalSpawnTypes.has(spawn.type)) continue;
                const mapping = javaEntityTypeToBedrock(spawn.type);
                const identifier =
                    mapping.kind === 'mapped' || mapping.kind === 'passthrough'
                        ? mapping.bedrock
                        : mapping.kind === 'loss'
                          ? mapping.loss.bedrockFallback
                          : undefined;
                if (identifier === undefined) continue;

                const overrides = byEntity.get(identifier) ?? [];
                overrides.push({ structure, boundingBox });
                byEntity.set(identifier, overrides);
            }
        }
    }

    return byEntity;
};

const boxContains = (box: BoundingBox, at: { readonly x: number; readonly y: number; readonly z: number }): boolean => {
    const x = Math.floor(at.x);
    const y = Math.floor(at.y);
    const z = Math.floor(at.z);
    return x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY && z >= box.minZ && z <= box.maxZ;
};

/** What one biome contributes to the decoration of a chunk it reaches. */
interface BiomeDecoration {
    /**
     * Every placed feature the biome lists, across all of its steps.
     *
     * Java's `minecraft:biome` placement modifier asks exactly this question of the biome at
     * the candidate position, which is what keeps a snowy tree off a plains hill and a plains
     * tree off an ice spike.
     */
    readonly lists: ReadonlySet<string>;
    /** The indices into {@link StepFeatures} the biome contributes, per decoration step. */
    readonly indicesByStep: readonly (readonly number[])[];
}

/** How many entries each small per-chunk cache keeps, such as a chunk's biome palette. */
const GENERATION_CACHE_SIZE = 128;

/**
 * How many chunk holders the generator keeps alive past the run that built them.
 *
 * A player's view is requested nearest first, which visits each ring's four sides in turn, so
 * the holders a later chunk reads are spread around the whole frontier rather than beside the
 * last request. At view distance 10, 317 chunks generated inline at seed 1234 ran 4654 terrain
 * fills and 1964 feature passes with 128 holders, and 501 and 405 with 512: every tile once.
 * 1024 ran the same 501 and 405. The 512 cost about 110 MiB more heap, which is one terrain tile
 * a holder once {@link GenerationChunk.recordChunk} lets the merge inputs go.
 */
const RETAINED_HOLDERS = 512;

/**
 * The most holders a pipeline grows its retention to.
 *
 * Each player whose view is generating keeps a frontier of holders open, and a frontier at view
 * distance 10 alone fills {@link RETAINED_HOLDERS}. Three players in separate areas, the server
 * benchmark's terrain scenario, asked for about a quarter of their terrain tiles again with 512,
 * because each view's frontier evicted the others'. Four times as many covers several views at the
 * default view distance; at about 230 KiB a holder, the ceiling is about 460 MiB more than one
 * view costs, which only a server whose players keep that many frontiers open reaches.
 */
const MAX_RETAINED_HOLDERS = 4 * RETAINED_HOLDERS;

/** How many holders a pipeline retains, and which it let go recently; see {@link SeededPipeline.retention}. */
interface HolderRetention {
    limit: number;
    /** The most {@link limit} grows to. */
    readonly max: number;
    /** The holders evicted most recently, oldest first, at most {@link limit} of them. */
    readonly evicted: Map<string, true>;
}

/** How far from a chunk a requested chunk can be and still read that chunk's terrain tile. */
const TERRAIN_READ_RADIUS = 2;

/** How far from a chunk a requested chunk can be and still read that chunk's feature pass. */
const FEATURE_READ_RADIUS = 1;

/** How many blocks one sub chunk holds. */
const BLOCKS_PER_SUBCHUNK = 4096;

/** How many 4 by 4 by 4 biome cells one sub chunk holds. */
const BIOME_CELLS_PER_SUBCHUNK = 64;

/**
 * How many chunks of one world the generator builds at once by default.
 *
 * One, because building several at once on one thread is measurably worse. A 49 chunk fill at
 * seed 1234, three repetitions with the two depths interleaved so a load spike hits both, best
 * of three: 36.8 s at depth one against 40.3 s at depth six, and depth one won every one of the
 * three pairings by 9 to 14%. Six half-built chunks hold six feature views and interleave at
 * every terrain yield, and they share no work that holder retention was not sharing already.
 *
 * It is a depth rather than the promise tail it replaces because a pool of workers has to be
 * held at its worker count to keep every worker busy. The number to raise is this one.
 */
const DEFAULT_CONCURRENCY = 1;

/**
 * How far around a requested chunk the generator keeps holders, in chunks.
 *
 * Two, because that is the radius a `full` target drives `terrain` over. Keeping the terrain layer
 * is what makes a walk across a region pay for one noise fill per chunk instead of twenty-five.
 */
const RETENTION_RADIUS = 2;

/**
 * How many finished chunks a pipeline remembers for {@link DataDrivenGenerator.releaseSettled}.
 * Four times the most holders a pipeline retains, which covers the finished interior of any view
 * the holders can hold. A key apiece, so the bound costs little.
 */
const FINISHED_CHUNKS = 4 * MAX_RETAINED_HOLDERS;

/**
 * The nine chunks a feature view reads through, in the order they are supplied to it.
 *
 * The order decides nothing, because the nine write disjoint columns of the view. It is written
 * down so a reader does not have to work that out. Terrain reads come from the immutable tiles;
 * only writes from the current decoration pass are stored in the view.
 */
const FEATURE_VIEW_TILES = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dz) => [dx, dz] as const));

/** How long the terrain fill may hold the event loop before handing it back, in milliseconds. */
const TERRAIN_YIELD_BUDGET_MS = 4;

/** The biome layout a generator is given none of: the Overworld climate preset. */
const DEFAULT_BIOME_SOURCE: BiomeSourceDefinition = { type: 'minecraft:multi_noise', preset: 'minecraft:overworld' };

/** The source a generator with no templates uses, which places the structures that need none. */
const EMPTY_TEMPLATES: TemplateSource = {
    worldgenFingerprint: () => 'empty-template-source-v1',
    template: () => undefined,
    processorList: () => undefined
};

const identifiersOf = (value: unknown): readonly string[] => {
    if (typeof value === 'string') return [value];
    return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
};

const isBoundingBox = (value: unknown): value is BoundingBox =>
    isRecord(value) &&
    typeof value.minX === 'number' &&
    typeof value.minY === 'number' &&
    typeof value.minZ === 'number' &&
    typeof value.maxX === 'number' &&
    typeof value.maxY === 'number' &&
    typeof value.maxZ === 'number';

const isStructureStartPlan = (value: unknown): value is StructureStartPlan =>
    isRecord(value) &&
    typeof value.structure === 'string' &&
    typeof value.set === 'string' &&
    typeof value.chunkX === 'number' &&
    typeof value.chunkZ === 'number' &&
    typeof value.step === 'string' &&
    typeof value.terrainAdaptation === 'string' &&
    isBoundingBox(value.boundingBox) &&
    Array.isArray(value.pieces) &&
    value.pieces.every((piece) => isRecord(piece) && typeof piece.type === 'string' && 'data' in piece) &&
    isPosition(value.origin) &&
    isPosition(value.locatePosition);

const isStructureStartPlanEntry = (value: unknown): value is StructureStartPlanEntry =>
    isRecord(value) &&
    typeof value.set === 'string' &&
    typeof value.chunkX === 'number' &&
    typeof value.chunkZ === 'number' &&
    'start' in value &&
    (value.start === null || isStructureStartPlan(value.start));

/** Narrows a planner-worker response at the structured-clone boundary. */
const structureStartPlansFromWorker = (value: unknown): readonly StructureStartPlanEntry[] => {
    if (!Array.isArray(value) || !value.every(isStructureStartPlanEntry)) {
        throw new PrismarineGenerationErrors.InvalidStructureStartList();
    }

    // The guards above verify the plan envelope. Piece data stays opaque to this boundary and is
    // validated by its registered codec when the receiving worker reconstructs each piece.
    return value as StructureStartPlanEntry[];
};

/**
 * The chunk generator that reads Java's data.
 *
 * One instance covers one server. Its own `Generator` methods fill the dimension the options
 * name, and {@link DataDrivenGenerator.forStem} returns a `Generator` for any other stem that
 * shares this instance's registries, caches and worker pool. Everything that depends on a
 * {@link PipelineKey} and a seed is compiled once per pair and kept, plus recent terrain tiles
 * shared by neighboring feature regions.
 */
export class DataDrivenGenerator implements Generator {
    /** The key the instance's own `Generator` methods generate under. */
    private readonly defaultKey: PipelineKey;
    /**
     * The dimension types behind the keys this thread built views for, by Java id. A chunk is
     * handed back with the type its stem was built with, so a key that arrived in a worker task
     * has no entry and a worker never builds a `Chunk`.
     */
    private readonly chunkDimensions = new Map<string, DimensionType>();
    private readonly worldgen: WorldgenData;
    /** Preset tables built once before worker setup and shared with each worker. */
    private sharedClimateParameters: ReadonlyMap<string, SharedArrayBuffer> | undefined;
    private readonly materialRules: MaterialRuleData;
    private readonly structureSpawnOverrides: ReadonlyMap<string, readonly StructureSpawnOverride[]>;

    /** The tag registries a `/locate` name may draw on, each expanded on first use and kept. */
    private readonly tagExpanders: Readonly<
        Record<
            LocateTagRegistry,
            { readonly tags: JavaRegistry; readonly expand: (spec: unknown) => ReadonlySet<string> }
        >
    >;
    /** Compiled pipelines by {@link pipelineCacheKey}. */
    private readonly pipelines = new Map<string, SeededPipeline>();
    /**
     * Each pipeline's digest of everything but the chunk position, for each kind of tile key.
     *
     * Every chunk's key repeats the whole noise settings document, which is megabytes in
     * canonical form; hashing it once per pipeline leaves a few dozen bytes per chunk.
     *
     * A `Map` rather than a `WeakMap`: {@link pipelines} keeps every pipeline for the generator's
     * life anyway, and Bun's AOT compiler treats an object handed to a `WeakMap` as one outside
     * code can change, which left every read of a pipeline's fields a lookup by name.
     */
    private readonly pipelineKeyStems = new Map<SeededPipeline, { persistent?: string; shared?: string }>();
    /** Parsed biome sources by {@link biomeSourceCacheKey}, shared by every seed of one key. */
    private readonly biomeSources = new Map<string, BiomeSource>();
    /** Optional disk storage for immutable terrain-status proto tiles. */
    private readonly terrainProtoCache: TerrainProtoCache | undefined;
    /** Effective registries and templates bound into terrain-cache keys. */
    private readonly terrainProtoCacheFingerprints:
        { readonly registries: string; readonly templates: string } | undefined;
    /** Registry identity bound into shared terrain tile keys. */
    private readonly terrainRegistryFingerprint: string | undefined;
    /** Template identity bound into shared terrain tile keys. */
    private readonly terrainTemplateFingerprint: string | undefined;
    /** Optional cross-worker count of actual terrain tile builds. */
    private readonly terrainTileBuildStats: Int32Array | undefined;
    /** Optional shared terrain tiles; absent unless a caller opts in. */
    private readonly sharedTerrainTileStore: SharedTerrainTileStore | undefined;
    /** Reuses a bounded number of chunk-local caches in this worker's serialized terrain tasks. */
    private readonly sampleContexts = new SampleContextPool();
    /**
     * What blocks do to light in each dimension a world told this generator about, by dimension
     * id. A chunk of a dimension with an entry arrives with its first light computed in the
     * worker that built it.
     */
    private readonly light = new Map<string, GeneratorLight>();
    /** Worker-cloned block-light tables, rebuilt when a dimension supplies new properties. */
    private readonly workerLightTables = new Map<string, WorkerLightTable>();
    /** Which build of each dimension's worker light table is current. */
    private readonly workerLightRevisions = new Map<string, number>();
    /** The block-catalog revision each cached worker light table was built from. */
    private readonly workerLightCatalogRevisions = new Map<string, number>();

    /** The save's stored chunks per dimension, as the provider last handed them over. */
    private readonly storedChunks = new Map<string, StoredChunkReader>();
    /**
     * The old chunks each pipeline has asked about, rebuilt when the provider's reader changes. A
     * `Map` for the reason {@link pipelineKeyStems} gives.
     */
    private readonly oldChunksByPipeline = new Map<SeededPipeline, { stored: StoredChunkReader; old: OldChunks }>();
    /**
     * The `worldgen/noise_settings` documents, the registries' plus any inline document a key
     * brought along. The map {@link DataDrivenGenerator.worldgen} reads, so an entry added here
     * is one it can parse.
     */
    private readonly noiseSettingsDocuments: Map<string, unknown>;

    /** Whether {@link DataDrivenGenerator.stopGenerating} has been called. */
    private stopped = false;

    /**
     * Where the `terrain` bodies run, or undefined when they run on this thread.
     *
     * Built in the constructor and kept for the life of the generator, because a worker's value
     * is the pipeline it has already compiled for one seed. Cleared, once, if the first task
     * shows that the workers cannot import the pipeline after all.
     */
    private pool: GenerationPool | undefined;

    /** Workers for independent statuses, all fed by this generator's shared holder map. */
    private stagePool: GenerationTransport | undefined;
    /** A worker's view of each persistent cache directory a task named; see {@link buildTerrainTile}. */
    private readonly workerTerrainCaches = new Map<string, TerrainProtoCache>();
    /** Numbers the results the stage pool is asked to keep, so no two share a key. */
    private nextKeptResult = 0;
    /** Each laid-out start's key as a reusable feature input; see {@link reusablePlan}. */
    private readonly planKeys = new WeakMap<StructureStartPlanEntry, string>();
    private nextPlanKey = 0;
    /** The candidate starts each structure-start task lays out, by its input, so a later request can promote it. */
    private readonly structureStartTaskKeys = new WeakMap<object, ReadonlySet<string>>();

    /**
     * The workers that build whole chunks, or undefined when they are built on this thread.
     *
     * Mutually exclusive with {@link DataDrivenGenerator.pool}: see
     * {@link DataDrivenGeneratorOptions.chunks}.
     */
    private chunkPool: ShardedGenerationPool | undefined;

    /** Whether a chunk worker has ever answered, which tells a startup failure from a bug. */
    private chunkPoolAnswered = false;

    /** Whether any stage worker has answered, which separates startup failure from task failure. */
    private stagePoolAnswered = false;

    /**
     * The band each chunk somebody asked for is waiting in, while it is being built.
     *
     * Only the chunks a caller named, not the neighbors built to satisfy them: see
     * {@link DataDrivenGenerator.urgencyOf}. Keyed by dimension and position, because two
     * dimensions sharing this generator both have a chunk (0, 0). Entries live for one request.
     */
    private readonly urgencies = new Map<string, GenerationPriority>();

    /** Whether a worker has ever answered, which is what tells a startup failure from a bug. */
    private poolAnswered = false;

    public constructor(private readonly options: DataDrivenGeneratorOptions) {
        const registries = options.registries;
        this.sharedTerrainTileStore = options.sharedTerrainTileStore;
        if (options.sharedTerrainRegistryFingerprint !== undefined && this.sharedTerrainTileStore === undefined) {
            throw new PrismarineGenerationErrors.FingerprintWithoutSharedCache();
        }
        this.terrainRegistryFingerprint =
            options.sharedTerrainRegistryFingerprint ??
            (options.persistentProtoCache !== undefined || this.sharedTerrainTileStore !== undefined
                ? fingerprintWorldgenInput(registries)
                : undefined);
        const templateFingerprint =
            options.persistentProtoCache === undefined && this.sharedTerrainTileStore === undefined
                ? undefined
                : (options.templates ?? EMPTY_TEMPLATES).worldgenFingerprint?.();
        this.terrainTemplateFingerprint = templateFingerprint;
        if (
            options.terrainTileBuildStats !== undefined &&
            options.terrainTileBuildStats.byteLength < Int32Array.BYTES_PER_ELEMENT
        ) {
            throw new PrismarineGenerationErrors.InvalidTerrainStatsBuffer();
        }
        this.terrainTileBuildStats =
            options.terrainTileBuildStats === undefined
                ? undefined
                : new Int32Array(options.terrainTileBuildStats, 0, 1);
        if (options.persistentProtoCache !== undefined) {
            if (options.structureBuilders !== undefined) {
                throw new PrismarineGenerationErrors.DiskCacheWithCustomStructures();
            }
            if (
                (options.terrain !== undefined &&
                    (options.terrain.pipeline !== defaultTerrainPipeline() || options.terrain.worker !== undefined)) ||
                (options.stages !== undefined &&
                    (options.stages.pipeline !== defaultChunkPipeline() || options.stages.worker !== undefined)) ||
                (options.chunks !== undefined &&
                    (options.chunks.pipeline !== defaultChunkPipeline() || options.chunks.worker !== undefined))
            ) {
                throw new PrismarineGenerationErrors.DiskCacheWithCustomPipeline();
            }

            if (templateFingerprint === undefined) {
                throw new PrismarineGenerationErrors.DiskCacheNeedsTemplateFingerprint();
            }

            const registryFingerprint = this.terrainRegistryFingerprint;
            if (registryFingerprint === undefined)
                throw new PrismarineGenerationErrors.DiskCacheWithoutRegistryFingerprint();

            this.terrainProtoCache = new TerrainProtoCache(options.persistentProtoCache);
            this.terrainProtoCacheFingerprints = {
                registries: registryFingerprint,
                templates: templateFingerprint
            };
        }
        if (this.sharedTerrainTileStore !== undefined) {
            const isSharedTerrainWorker = options.sharedTerrainRegistryFingerprint !== undefined;
            if (options.structureBuilders !== undefined) {
                throw new PrismarineGenerationErrors.SharedCacheWithCustomStructures();
            }
            if (templateFingerprint === undefined) {
                throw new PrismarineGenerationErrors.SharedCacheNeedsTemplateFingerprint();
            }
            // The worker attaches to the parent's store but does not create a nested chunk pool.
            if (!isSharedTerrainWorker) {
                const chunks = options.chunks;
                if (chunks === undefined || options.stages !== undefined) {
                    throw new PrismarineGenerationErrors.SharedCacheWithoutWholeChunkPool();
                }
                if (chunks.pipeline !== defaultChunkPipeline() || chunks.worker !== undefined) {
                    throw new PrismarineGenerationErrors.SharedCacheWithCustomPipeline();
                }
            }
        }
        this.sharedClimateParameters =
            options.sharedClimateParameters?.size === 0 ? undefined : options.sharedClimateParameters;
        this.structureSpawnOverrides = structureSpawnOverridesOf(
            registries.structures,
            naturalSpawnTypesOf(registries.biomes)
        );
        const defaultDimension = options.dimension ?? Dimensions.Overworld;
        this.chunkDimensions.set(defaultDimension.id, defaultDimension);
        this.tagExpanders = {
            'worldgen/structure': {
                tags: registries.structureTags,
                expand: createTagExpander(registries.structureTags)
            },
            'worldgen/biome': { tags: registries.biomeTags, expand: createTagExpander(registries.biomeTags) }
        };
        this.defaultKey = {
            noiseSettings: options.noiseSettings ?? DEFAULT_NOISE_SETTINGS,
            biomeSource: options.biomeSource ?? DEFAULT_BIOME_SOURCE,
            dimension: pipelineDimensionOf(defaultDimension)
        };
        this.noiseSettingsDocuments = new Map(registries.noiseSettings);
        this.worldgen = new WorldgenData({
            densityFunctions: registries.densityFunctions,
            noises: registries.noises,
            noiseSettings: this.noiseSettingsDocuments,
            format: registries.format
        });
        this.materialRules = new MaterialRuleData(
            { materialRules: registries.materialRules, materialConditions: registries.materialConditions },
            (reference, path) => {
                if (typeof reference !== 'string') {
                    throw new PrismarineGenerationErrors.OreVeinDensityReference({ path });
                }

                return this.worldgen.densityFunction(reference);
            }
        );

        this.stagePool = this.openStagePool(registries);
        this.chunkPool = this.stagePool === undefined ? this.openChunkPool(registries) : undefined;
        // Only when the whole ladder is not already pooled: a worker that builds a chunk runs
        // its own `terrain` inside it, and a second pool underneath would be workers asking
        // workers. Shared status workers replace the terrain-only pool rather than nesting it.
        this.pool =
            this.chunkPool === undefined && this.stagePool === undefined ? this.openPool(registries) : undefined;
    }

    /**
     * Starts the shared status pool, or reports why its workers cannot run.
     *
     * Unlike a whole-chunk pool, every task still uses this generator's holder map. That is what
     * lets overlapping requests share terrain and feature work while independent status bodies
     * run on separate threads.
     */
    private openStagePool(registries: JavaWorldgenRegistries): GenerationTransport | undefined {
        const stages = this.options.stages;
        if (stages === undefined) return undefined;

        const where = {
            pipeline: stages.pipeline,
            workers: stages.workers,
            ...(stages.workerHeapStats === undefined ? {} : { workerHeapStats: stages.workerHeapStats }),
            ...(stages.workerStartupStats === undefined ? {} : { workerStartupStats: stages.workerStartupStats }),
            ...(stages.workerHeapSnapshotDirectory === undefined
                ? {}
                : { workerHeapSnapshotDirectory: stages.workerHeapSnapshotDirectory }),
            ...(stages.worker === undefined ? {} : { worker: stages.worker })
        };
        const reason = GenerationPool.unavailable(where);
        if (reason !== undefined) {
            stages.onUnavailable?.(reason);
            return undefined;
        }

        const sharedClimateParameters = this.prepareSharedClimateParameters(registries);
        const setup = {
            registryBundle: shareRegistryBundle(registries),
            ...(sharedClimateParameters === undefined ? {} : { sharedClimateParameters }),
            carve: this.options.carve !== false,
            structures: this.options.structures !== false,
            javaTemplates: stages.javaTemplates === true
        } satisfies ChunkPipelineSetup;
        if (stages.host !== 'process') return new GenerationPool({ ...where, setup });

        // Shared memory does not reach another process, so the benchmark buffers stay behind.
        const {
            workerHeapStats: _heap,
            workerStartupStats: _startup,
            workerHeapSnapshotDirectory: _dir,
            ...hosted
        } = where;
        return createGenerationTransport({
            ...hosted,
            setup,
            host: 'process',
            ...(stages.onHostFallback === undefined ? {} : { onFallback: stages.onHostFallback })
        }).transport;
    }

    /**
     * Starts the whole-chunk pool, or reports why there is not going to be one.
     *
     * Sharded rather than first-come: a chunk reads the 5 by 5 of terrain around it, so a
     * worker that is handed scattered positions builds each neighborhood from nothing and the
     * pool is slower than one thread. See {@link ShardedGenerationPool}.
     */
    private openChunkPool(registries: JavaWorldgenRegistries): ShardedGenerationPool | undefined {
        const chunks = this.options.chunks;
        if (chunks === undefined) return undefined;
        const sharedTileSetup = (() => {
            const store = this.sharedTerrainTileStore;
            if (store === undefined) return {};
            const registryFingerprint = this.terrainRegistryFingerprint;
            if (registryFingerprint === undefined)
                throw new PrismarineGenerationErrors.SharedCacheWithoutRegistryFingerprint();
            return {
                sharedTerrainTileStoreBuffer: store.buffer,
                sharedTerrainRegistryFingerprint: registryFingerprint
            };
        })();

        const where = {
            pipeline: chunks.pipeline,
            workers: chunks.workers,
            ...(chunks.worker === undefined ? {} : { worker: chunks.worker }),
            ...(chunks.regionChunks === undefined ? {} : { regionChunks: chunks.regionChunks }),
            ...(chunks.stealAfter === undefined ? {} : { stealAfter: chunks.stealAfter }),
            ...(chunks.workerHeapStats === undefined ? {} : { workerHeapStats: chunks.workerHeapStats }),
            ...(chunks.workerStartupStats === undefined ? {} : { workerStartupStats: chunks.workerStartupStats }),
            ...(chunks.workerHeapSnapshotDirectory === undefined
                ? {}
                : { workerHeapSnapshotDirectory: chunks.workerHeapSnapshotDirectory }),
            ...(this.sharedTerrainTileStore === undefined
                ? {}
                : { onWorkerExit: (owner: number) => this.sharedTerrainTileStore?.recoverOwner(owner) })
        };
        const reason = ShardedGenerationPool.unavailable(where);
        if (reason !== undefined) {
            chunks.onUnavailable?.(reason);
            return undefined;
        }

        const sharedClimateParameters = this.prepareSharedClimateParameters(registries);
        return new ShardedGenerationPool({
            ...where,
            setup: {
                registryBundle: shareRegistryBundle(registries),
                ...(sharedClimateParameters === undefined ? {} : { sharedClimateParameters }),
                carve: this.options.carve !== false,
                structures: this.options.structures !== false,
                ...sharedTileSetup,
                ...(this.options.terrainTileBuildStats === undefined
                    ? {}
                    : { terrainTileBuildStats: this.options.terrainTileBuildStats })
            } satisfies ChunkPipelineSetup
        });
    }

    /**
     * Starts the terrain pool, or reports why there is not going to be one.
     *
     * Asked before anything is built, because the expensive part of a pool is the registry
     * bundle it copies into shared memory and there is no point paying for it in a process that
     * cannot run a worker at all.
     */
    private openPool(registries: JavaWorldgenRegistries): GenerationPool | undefined {
        const terrain = this.options.terrain;
        if (terrain === undefined) return undefined;

        const where = {
            pipeline: terrain.pipeline,
            workers: terrain.workers,
            ...(terrain.workerHeapStats === undefined ? {} : { workerHeapStats: terrain.workerHeapStats }),
            ...(terrain.workerStartupStats === undefined ? {} : { workerStartupStats: terrain.workerStartupStats }),
            ...(terrain.workerHeapSnapshotDirectory === undefined
                ? {}
                : { workerHeapSnapshotDirectory: terrain.workerHeapSnapshotDirectory }),
            ...(terrain.worker === undefined ? {} : { worker: terrain.worker })
        };
        const reason = GenerationPool.unavailable(where);
        if (reason !== undefined) {
            terrain.onUnavailable?.(reason);
            return undefined;
        }

        const sharedClimateParameters = this.prepareSharedClimateParameters(registries);
        return new GenerationPool({
            ...where,
            setup: {
                registryBundle: shareRegistryBundle(registries),
                ...(sharedClimateParameters === undefined ? {} : { sharedClimateParameters }),
                carve: this.options.carve !== false
            } satisfies TerrainPipelineSetup
        });
    }

    /**
     * One whole chunk, built in the worker that owns its region.
     *
     * The worker climbs the ladder and hands back the merged region; the translation to
     * Bedrock happens here, because the mapping tables live on this thread.
     *
     * @returns The chunk, or undefined when there is no chunk pool and the caller should build
     * it on this thread.
     */
    private async pooledChunk(cx: number, cz: number, pipeline: SeededPipeline): Promise<Chunk | undefined> {
        const pool = this.chunkPool;
        if (pool === undefined) return undefined;
        // A whole-chunk worker has no view of the save, so a chunk whose neighborhood reaches an
        // old chunk takes the staged path, whose terrain tasks carry the old chunks' records.
        if (this.oldChunksOf(pipeline)?.anyWithin(cx, cz, TERRAIN_READ_RADIUS + BLENDING_RECORD_RADIUS) === true) {
            return undefined;
        }
        // Refused before it is asked for, the way `GenerationQueue` refuses the inline path:
        // the pooled path does not go through that queue, because its depth is what holds a
        // pool at one worker.
        if (this.stopped) throw new GenerationStopped(cx, cz);

        let result;
        try {
            const priority = this.urgencyOf(pipeline, cx, cz);
            const structures = pipeline.structures;
            const structureStartPlans =
                structures === undefined || pool.workers === 1
                    ? []
                    : await pipeline.structurePlanBroker.plansFor(
                          structures.candidatesForRegion(cx - 2, cz - 2, cx + 2, cz + 2),
                          (candidate) => structureStartOwnerOf(candidate, pool.workers),
                          async (owner, candidates) => {
                              const planned = await pool.runOnShard(
                                  owner,
                                  {
                                      status: 'structure_starts',
                                      chunkX: cx,
                                      chunkZ: cz,
                                      dimension: pipeline.dimension.bedrockId,
                                      input: { ...this.taskInput(pipeline), candidates }
                                  },
                                  priority
                              );
                              return structureStartPlansFromWorker(planned.payload);
                          }
                      );

            result = await pool.run(
                {
                    status: 'full',
                    chunkX: cx,
                    chunkZ: cz,
                    dimension: pipeline.dimension.bedrockId,
                    input: { ...this.taskInput(pipeline), structureStartPlans }
                },
                priority
            );
            this.chunkPoolAnswered = true;
        } catch (error) {
            // A shutdown terminates the workers mid-chunk, so every outstanding task rejects
            // with the worker's error rather than with a refusal. The caller asked a generator
            // that is stopping, and that is what it should be told.
            if (this.stopped) throw new GenerationStopped(cx, cz);
            if (!this.abandonChunkPool(error)) throw error;

            return undefined;
        }

        // The worker's own payload, arriving across a thread boundary the compiler cannot
        // follow. Adoption and Bedrock translation both stay behind the same bounded completion
        // seam, so a burst of results does not turn into a burst of main-thread work.
        const measure = this.options.completionQueue?.measure?.bind(this.options.completionQueue);
        return this.deferChunkCompletion(cx, cz, pipeline, () => {
            const payload = result.payload as GenerationRegionPayload;
            if (payload.sections !== undefined && !isBedrockSections(payload.sections)) {
                throw new PrismarineGenerationErrors.InvalidBlockPassResult({ cx, cz });
            }
            // The two children break `worker-result` down; they are inside it, not beside it.
            const region =
                measure === undefined
                    ? this.adoptRegion(payload, pipeline)
                    : measure('worker-result/adopt', () => this.adoptRegion(payload, pipeline));
            const translate = (): Chunk =>
                this.toChunk(
                    cx,
                    cz,
                    this.partsOf(
                        region,
                        this.biomesOf(cx, cz, region, pipeline),
                        pipeline,
                        payload.sections,
                        payload.light
                    ),
                    pipeline
                );
            return measure === undefined ? translate() : measure('worker-result/translate', translate);
        });
    }

    /**
     * Gives up on the chunk pool when its first task fails, so a world is slow rather than
     * unplayable.
     *
     * The same rule {@link DataDrivenGenerator.abandonPool} applies to the terrain pool: a pool
     * that has never answered cannot run its pipeline, and one that has answered and then threw
     * has a chunk-shaped problem that hiding behind the inline path would only bury.
     */
    private abandonChunkPool(error: unknown): boolean {
        if (this.stopped || this.chunkPoolAnswered) return false;

        const pool = this.chunkPool;
        this.chunkPool = undefined;
        if (pool !== undefined) {
            void pool.destroy();
            this.options.chunks?.onUnavailable?.(
                `a chunk worker could not run: ${error instanceof Error ? error.message : String(error)}`
            );
        }

        return true;
    }

    /**
     * Gives up on the pool when its first task fails, so a chunk is slow rather than missing.
     *
     * A worker imports the pipeline on its first task, and whether that import resolves depends
     * on the loader the host was started with, which nothing can check ahead of time. The rule
     * is therefore about which task failed rather than about what the error says: a pool that
     * has never answered cannot run the pipeline, and a pool that has answered and then threw
     * hit a bug in a status body, which belongs to the caller.
     *
     * @param error - What the task rejected with.
     * @returns Whether to build this chunk on this thread instead.
     */
    private abandonPool(error: unknown): boolean {
        // A shutdown terminates the workers mid-chunk, so every outstanding task rejects. That
        // is a refusal and generating the chunk here instead is exactly what it refused.
        if (this.stopped || this.poolAnswered) return false;

        const pool = this.pool;
        this.pool = undefined;
        if (pool !== undefined) {
            void pool.destroy();
            this.options.terrain?.onUnavailable?.(
                `a terrain worker could not run: ${error instanceof Error ? error.message : String(error)}`
            );
        }

        return true;
    }

    /** Gives up on a stage pool whose first task could not start, then lets inline work continue. */
    private abandonStagePool(error: unknown): boolean {
        if (this.stopped || this.stagePoolAnswered) return false;

        const pool = this.stagePool;
        this.stagePool = undefined;
        if (pool !== undefined) {
            void pool.destroy();
            this.options.stages?.onUnavailable?.(
                `a generation worker could not run: ${error instanceof Error ? error.message : String(error)}`
            );
        }

        return true;
    }

    /**
     * This implementation returns its retained mutable chunk. Repeated requests for the same
     * seed and position share one object until the generation holder is evicted.
     */
    public async generateChunk(
        cx: number,
        cz: number,
        seed = 0n,
        _config?: WorldConfig,
        options?: ChunkRequestOptions
    ): Promise<Chunk> {
        return this.generateUnder(this.defaultKey, cx, cz, seed, options);
    }

    /** @inheritDoc */
    public useStoredChunks(stored: StoredChunkReader): void {
        this.storedChunks.set(this.defaultKey.dimension.id, stored);
    }

    /** @inheritDoc */
    public useLightProperties(dimensionId: string, light: GeneratorLight): void {
        this.light.set(dimensionId, light);
        this.workerLightTables.delete(dimensionId);
        this.workerLightCatalogRevisions.delete(dimensionId);
        this.workerLightRevisions.set(dimensionId, (this.workerLightRevisions.get(dimensionId) ?? 0) + 1);
    }

    /**
     * The old chunks of a pipeline's dimension, or undefined when no provider has said what the
     * save holds, which is every generator outside a running world.
     */
    private oldChunksOf(pipeline: SeededPipeline): OldChunks | undefined {
        const stored = this.storedChunks.get(pipeline.dimension.id);
        if (stored === undefined) return undefined;
        const known = this.oldChunksByPipeline.get(pipeline);
        if (known !== undefined && known.stored === stored) return known.old;

        const old = new OldChunks(stored, pipeline.oracle, pipeline.biomeCells);
        this.oldChunksByPipeline.set(pipeline, { stored, old });
        return old;
    }

    /**
     * A `Generator` for one stem over this instance's registries, caches and worker pool.
     *
     * This is how three dimensions share one pool of workers: each gets a view that tags its
     * tasks with its key, and the pipelines the key compiles are kept here, one per seed. The
     * view's `stopGenerating` stops this whole generator, because a shutdown is the only caller
     * and it is stopping the server's one pool.
     *
     * @throws When the key's biome source cannot be built, which is the moment a misconfigured
     *   stem should fail rather than at its first chunk. The noise settings id is checked when
     *   the first pipeline compiles; a factory that wants it checked earlier looks it up first.
     */
    public forStem(stem: StemKey): Generator {
        this.chunkDimensions.set(stem.dimension.id, stem.dimension);
        const key = pipelineKeyOf(stem);
        this.biomeSourceFor(key);
        const settingsOf = () => this.settingsFor(key);

        return {
            // Read when asked rather than here: parsing the settings resolves every density
            // function they reach, and a stem built eagerly may never be entered.
            get seaLevel() {
                return settingsOf().seaLevel;
            },
            generateChunk: (cx, cz, seed = 0n, _config, options) => this.generateUnder(key, cx, cz, seed, options),
            useStoredChunks: (stored) => this.storedChunks.set(key.dimension.id, stored),
            useLightProperties: (dimensionId, light) => this.useLightProperties(dimensionId, light),
            raiseUrgency: (cx, cz, urgency) => this.raiseUrgencyUnder(key, cx, cz, urgency),
            surfaceAt: (x, z, seed = 0n) => this.surfaceUnder(key, x, z, seed),
            spawnChunk: (seed = 0n) => this.spawnChunkUnder(key, seed),
            locate: (request) => this.locateUnder(key, request),
            locateBiome: (request) => this.locateBiomeUnder(key, request),
            membersOfTag: (registry, tag) => this.membersOfTag(registry, tag),
            locatableNames: (kind) => this.locatableNames(kind),
            structureSpawnOverrideAt: (identifier, at, seed = 0n) =>
                this.structureSpawnOverrideUnder(key, identifier, at, seed),
            structureStartsContaining: (at, seed = 0n) => this.structureStartsContainingUnder(key, at, seed),
            biomeAt: (x, y, z, seed = 0n) => this.biomeAtUnder(key, x, y, z, seed),
            stopGenerating: () => this.stopGenerating(),
            generationControl: () => this.generationControl()
        };
    }

    /** {@link DataDrivenGenerator.generateChunk} for one key. */
    private async generateUnder(
        key: PipelineKey,
        cx: number,
        cz: number,
        seed: bigint,
        options: ChunkRequestOptions | undefined
    ): Promise<Chunk> {
        const pipeline = this.pipelineFor(key, seed);
        const urgencyKey = this.urgencyKey(pipeline, cx, cz);
        this.urgencies.set(urgencyKey, options?.urgency ?? 'immediate');
        try {
            return await this.buildChunk(cx, cz, pipeline);
        } finally {
            this.urgencies.delete(urgencyKey);
        }
    }

    /** What every task of a pipeline carries: its seed and the key the worker compiles from. */
    private taskInput(pipeline: SeededPipeline): ChunkTaskInput {
        const light = this.light.get(pipeline.dimension.id);
        let workerLight: WorkerLightTable | undefined;
        if (light !== undefined) {
            const catalogRevision = BlockStateSchemas.getRevision();
            workerLight = this.workerLightTables.get(pipeline.dimension.id);
            if (
                workerLight === undefined ||
                this.workerLightCatalogRevisions.get(pipeline.dimension.id) !== catalogRevision
            ) {
                // A catalog reload changes which runtime ids the table names. Raise the table
                // revision so a worker that already installed the old table rebuilds its lookup.
                if (workerLight !== undefined) {
                    this.workerLightRevisions.set(
                        pipeline.dimension.id,
                        (this.workerLightRevisions.get(pipeline.dimension.id) ?? 0) + 1
                    );
                }
                workerLight = workerLightTableOf(light, this.workerLightRevisions.get(pipeline.dimension.id) ?? 1);
                this.workerLightTables.set(pipeline.dimension.id, workerLight);
                this.workerLightCatalogRevisions.set(pipeline.dimension.id, catalogRevision);
            }
        }
        return {
            ...pipeline.key,
            seed: pipeline.randomState.seed.toString(),
            ...(workerLight === undefined
                ? {}
                : {
                      // One table per dimension, catalog revision and light-model revision. The
                      // host keeps it; later tasks name the key. A new light model or a catalog
                      // reload raises the table revision, so a worker rebuilds its lookup.
                      light: reusableInput(
                          `light:${pipeline.dimension.id}:${BlockStateSchemas.getRevision()}:${workerLight.revision}`,
                          workerLight
                      )
                  })
        };
    }

    /** The body of {@link DataDrivenGenerator.generateChunk}, once its urgency is recorded. */
    private async buildChunk(cx: number, cz: number, pipeline: SeededPipeline): Promise<Chunk> {
        const pooled = await this.pooledChunk(cx, cz, pipeline);
        if (pooled !== undefined) return pooled;

        // The admission slot covers the generation work and nothing after it. The completion
        // waits for this thread's slice, which runs one or two chunks a tick, and a slot held
        // through that wait held the workers idle: with three slots, a walk at view distance 10
        // kept one to three tasks in flight while 259 chunks waited.
        const { chunk } = await pipeline.queue.run(
            cx,
            cz,
            async (): Promise<{ readonly chunk: Chunk | Promise<Chunk> }> => {
                this.retain(pipeline, cx, cz);

                // Decoration is the only thing that makes a chunk need its neighborhood. With it off
                // the ladder stops at `terrain`, which is one noise fill rather than the twenty-five
                // a `full` target drives, and there is no Bedrock chunk yet to hand back.
                const target = this.options.decorate === false ? 'terrain' : 'full';
                const staged = await pipeline.scheduler.generate(cx, cz, target);
                const promoted = staged.bedrockChunk;
                if (promoted !== undefined) return { chunk: promoted };
                // A request that arrives while the chunk waits for its slice shares that completion
                // rather than translating the chunk a second time.
                const completionKey = this.chunkKey(cx, cz);
                const completing = pipeline.completions.get(completionKey);
                if (completing !== undefined) return { chunk: completing };

                // `full` leaves the merge inputs, which a worker merges and translates in one
                // task; only the wrapping waits for this thread's completion slice.
                const merged = await this.mergeInWorker(staged, pipeline);
                let completion: Promise<Chunk>;
                if (merged === undefined) {
                    // Without a worker the merge runs here. `terrain` leaves only its own tile,
                    // which is what a generator with decoration off stops at.
                    const { terrain, mergeInputs } = staged;
                    const region =
                        mergeInputs === undefined ? terrain : this.mergeFull(cx, cz, terrain, mergeInputs, pipeline);
                    const sections = await this.sectionsInWorker(cx, cz, region, pipeline);
                    completion = this.deferChunkCompletion(cx, cz, pipeline, () => {
                        const resolvedSections = sections ?? buildBedrockSections(this.sectionsInput(region, pipeline));
                        const light =
                            this.light.get(pipeline.dimension.id) === undefined
                                ? undefined
                                : this.firstLightOf(cx, cz, region, resolvedSections, pipeline);
                        // From the tile: a merge copies only its blocks.
                        const biomes = this.biomesOf(cx, cz, terrain, pipeline);
                        return this.toChunk(
                            cx,
                            cz,
                            this.partsOf(region, biomes, pipeline, resolvedSections, light),
                            pipeline
                        );
                    });
                } else {
                    completion = this.deferChunkCompletion(cx, cz, pipeline, () =>
                        this.toChunk(cx, cz, merged, pipeline)
                    );
                }
                const recorded = completion
                    .then((built) => {
                        staged.recordChunk(built);
                        this.releaseSettled(pipeline, cx, cz);
                        return built;
                    })
                    .finally(() => pipeline.completions.delete(completionKey));
                pipeline.completions.set(completionKey, recorded);
                // Wrapped, so the slot is released now rather than when the completion settles.
                return { chunk: recorded };
            },
            this.urgencyOf(pipeline, cx, cz)
        );
        return chunk;
    }

    /** Runs a finished chunk's main-thread promotion on the tick queue while it remains background work. */
    private deferChunkCompletion<T>(cx: number, cz: number, pipeline: SeededPipeline, complete: () => T): Promise<T> {
        const completionQueue = this.options.completionQueue;
        const priority = this.urgencyOf(pipeline, cx, cz);

        // A player waiting on this chunk keeps the existing completion path; bounded work is
        // for background promotion, where delaying the chunk cannot hold gameplay updates.
        if (completionQueue === undefined) return Promise.resolve(complete());
        if (priority === 'immediate') {
            // Not queued, but still accounted for under the same label as the deferred path.
            return Promise.resolve(
                completionQueue.measure === undefined ? complete() : completionQueue.measure('worker-result', complete)
            );
        }

        const key = this.urgencyKey(pipeline, cx, cz);
        return completionQueue.defer(complete, { priority, label: 'worker-result', key });
    }

    /**
     * One finished chunk's merged region, packed for the thread that asked for it.
     *
     * What a worker runs when the whole ladder is pooled. It climbs to `full` exactly as the
     * main thread would, merges, and stops one step short of the Bedrock translation, which
     * stays on the thread that holds the mapping tables.
     *
     * The merged region is built for this request and nothing here keeps it, so its buffers
     * move. The holder keeps its terrain tile and its patches, which is what a second request
     * for the same position merges again.
     *
     * @param cx - Chunk x.
     * @param cz - Chunk z.
     * @param seed - The world seed, which with the key pins the pipeline.
     * @param key - The stem's settings and dimension. Defaults to the instance's own.
     * @param structureStartPlans - Layout data already built by their stable owner shards.
     * @returns The merged region and the buffers it gives up.
     * @throws When the ladder reached `full` without leaving its merge inputs, which would mean a
     * status body stopped recording them.
     */
    public async buildFullTile(
        cx: number,
        cz: number,
        seed: bigint,
        key: PipelineKey = this.defaultKey,
        structureStartPlans: readonly StructureStartPlanEntry[] = []
    ): Promise<GenerationRegionTransfer> {
        const pipeline = this.pipelineFor(key, seed);
        pipeline.structures?.installPlans(structureStartPlans);
        this.retain(pipeline, cx, cz);

        const staged = await pipeline.scheduler.generate(cx, cz, 'full');
        const region = this.mergedHere(cx, cz, staged, pipeline);

        region.setBiomeSections(this.packBiomeSections(cx, cz, pipeline));
        if (this.light.get(pipeline.dimension.id) === undefined) return region.transfer();

        const sections = buildBedrockSections(this.sectionsInput(region, pipeline));
        const light = this.firstLightOf(cx, cz, region, sections, pipeline);
        return region.transfer(light, sections);
    }

    /**
     * Runs one `features` status body over the nine terrain tiles it reads.
     *
     * This is the worker half of the shared-status pool. The main scheduler owns the holder map
     * and names the immutable tiles to read; this method owns the feature view and returns the
     * writes grouped by destination chunk.
     *
     * @param cx - Center chunk x.
     * @param cz - Center chunk z.
     * @param seed - The world seed.
     * @param terrain - The nine tiles in `FEATURE_VIEW_TILES` order.
     * @param key - The stem's settings and dimension. Defaults to the instance's own.
     * @param blending - The old chunks within the blender's reach of the view, when there are any.
     * @param structureStartPlans - The starts that may reach the chunk, laid out by the thread
     * that owns them, so this worker does not assemble them again.
     * @returns The center chunk's own feature writes and its eight outbound patches.
     * @throws RangeError when the task does not carry the complete 3 by 3 terrain view.
     */
    public buildFeatureTile(
        cx: number,
        cz: number,
        seed: bigint,
        terrain: readonly GenerationRegionPayload[],
        key: PipelineKey = this.defaultKey,
        blending?: readonly OldChunkRecord[],
        structureStartPlans: readonly StructureStartPlanEntry[] = []
    ): readonly RegionChunkPatch[] {
        if (terrain.length !== FEATURE_VIEW_TILES.length) {
            throw new PrismarineGenerationErrors.FeatureTaskTileCountMismatch({
                tileCount: FEATURE_VIEW_TILES.length
            });
        }

        const pipeline = this.pipelineFor(key, seed);
        pipeline.structures?.installPlans(structureStartPlans);
        const tiles = terrain.map((payload) => this.adoptRegion(payload, pipeline));
        return this.featurePatchesFor(cx, cz, tiles, pipeline, blending);
    }

    /**
     * One chunk's terrain tile, packed for the thread that asked for it.
     *
     * What a worker runs. It is the same `buildTerrain` the main thread runs, called the same
     * way, which is the point: two implementations of the noise fill would be two worlds, and
     * nothing short of a digest comparison would say which.
     *
     * The structure pieces come in rather than being looked up, because laying structures out
     * belongs to whichever thread owns the starts and is far too expensive to repeat per worker.
     *
     * @param cx - Chunk x.
     * @param cz - Chunk z.
     * @param seed - The world seed, which with the key pins the pipeline.
     * @param beard - The structure pieces that push this chunk's terrain around.
     * @param junctions - The jigsaw junctions to add after all piece contributions.
     * @param key - The stem's settings and dimension. Defaults to the instance's own.
     * @param blending - The old chunks within the blender's reach, when there are any.
     * @param persistent - The tile's persistent cache record, which this reads before it builds
     * and writes after; see {@link PersistentTerrainCacheRequest}.
     * @returns The tile and the buffers to transfer, with `cached` set on a tile read from the
     * persistent cache. The tile is spent: its bytes belong to the receiving thread.
     */
    public async buildTerrainTile(
        cx: number,
        cz: number,
        seed: bigint,
        beard: readonly BeardPiece[],
        junctions: readonly BeardJunction[] = [],
        key: PipelineKey = this.defaultKey,
        blending?: readonly OldChunkRecord[],
        persistent?: PersistentTerrainCacheRequest
    ): Promise<GenerationRegionTransfer> {
        const pipeline = this.pipelineFor(key, seed);
        const cache = persistent === undefined ? undefined : this.workerTerrainCacheFor(persistent);
        if (cache !== undefined && persistent !== undefined) {
            const payload = await cache.read(persistent.key, {
                chunkX: cx,
                chunkZ: cz,
                minY: pipeline.dimension.minY,
                height: pipeline.dimension.height
            });
            let cached: GenerationRegion | undefined;
            if (payload !== undefined) {
                try {
                    cached = this.adoptRegion(payload, pipeline);
                } catch {
                    await cache.invalidate(persistent.key);
                }
            }
            if (cached !== undefined) {
                this.withBiomesForTransfer(cached, cx, cz, pipeline);
                const transfer = cached.transfer();
                return { ...transfer, payload: { ...transfer.payload, cached: true } };
            }
        }

        // The thread that asked counts the build, from the `cached` this leaves unset.
        const region = await this.buildTerrain(cx, cz, pipeline, beard, junctions, blending);
        this.withBiomesForTransfer(region, cx, cz, pipeline);
        // Written before the transfer below hands the buffers away, and waited for: a pool worker
        // blocks its thread between tasks, so a write left running would not finish until the next
        // task arrived, or at all if the worker is stopped first, and would leave its temporary
        // file behind.
        if (cache !== undefined && persistent !== undefined) await cache.write(persistent.key, region.workerInput());
        return region.transfer();
    }

    /**
     * Gives a tile its biomes before it leaves the thread that built or read it. A blended tile
     * already holds its blended biomes, which the sampled cells would contradict. Any other tile
     * carries its cells, so the threads that read it next start with its biomes.
     */
    private withBiomesForTransfer(region: GenerationRegion, cx: number, cz: number, pipeline: SeededPipeline): void {
        if (region.biomeSection(0) !== undefined) return;
        if (region.biomeCells() === undefined) region.setBiomeCells(this.sampleBiomeCells(cx, cz, pipeline));
    }

    /** This thread's view of a persistent cache directory a task named, made on first use. */
    private workerTerrainCacheFor(request: PersistentTerrainCacheRequest): TerrainProtoCache {
        let cache = this.workerTerrainCaches.get(request.directory);
        if (cache === undefined) {
            cache = new TerrainProtoCache({
                directory: request.directory,
                maxBytes: request.maxBytes,
                writesPerScan: WORKER_CACHE_WRITES_PER_SCAN
            });
            this.workerTerrainCaches.set(request.directory, cache);
        }
        return cache;
    }

    /** @inheritDoc */
    public stopGenerating(): void {
        // Once. Every stem view forwards here, so a shutdown reaches this several times.
        if (this.stopped) return;
        this.stopped = true;
        for (const pipeline of this.pipelines.values()) pipeline.queue.stop();

        // Worker threads do not receive signals, so terminating them is the only way to stop a
        // worker that is halfway through a chunk. 2 to 24 ms, measured.
        void this.pool?.destroy();
        void this.stagePool?.destroy();
        void this.chunkPool?.destroy();
    }

    /**
     * Every Java state the translator could not place, for a caller that wants to report them.
     *
     * @param key - The stem's settings and dimension. Defaults to the instance's own.
     */
    public unmappedStates(seed: bigint, key: PipelineKey = this.defaultKey): readonly string[] {
        return this.pipelineFor(key, seed).translator.unmappedStates();
    }

    /**
     * The structure starts that reach into a chunk, without generating it.
     *
     * A start is laid out against the bare noise terrain and touches no chunk, so this is the
     * cheap way to ask where a structure is: a comparison against Java's `/locate` needs the
     * generation point and the box, and neither needs a block placed.
     *
     * @param key - The stem's settings and dimension. Defaults to the instance's own.
     */
    public structureStartsAt(
        chunkX: number,
        chunkZ: number,
        seed = 0n,
        key: PipelineKey = this.defaultKey
    ): readonly StructureStart[] {
        return this.pipelineFor(key, seed).structures?.startsFor(chunkX, chunkZ) ?? [];
    }

    /**
     * Candidate starts in the reference window of a rectangular chunk region, without building them.
     * @param minChunkX - The region's minimum chunk x.
     * @param minChunkZ - The region's minimum chunk z.
     * @param maxChunkX - The region's maximum chunk x.
     * @param maxChunkZ - The region's maximum chunk z.
     * @param seed - The world seed.
     * @param key - The dimension and settings. Defaults to the instance's own.
     * @returns Candidate starts whose layout may be referenced by a chunk in the region.
     */
    public structureStartCandidatesForRegion(
        minChunkX: number,
        minChunkZ: number,
        maxChunkX: number,
        maxChunkZ: number,
        seed = 0n,
        key: PipelineKey = this.defaultKey
    ): readonly StructureStartCandidate[] {
        return (
            this.pipelineFor(key, seed).structures?.candidatesForRegion(minChunkX, minChunkZ, maxChunkX, maxChunkZ) ??
            []
        );
    }

    /**
     * Builds structure starts on this worker and returns their cloneable layout plans.
     * @param candidates - The starts this worker owns.
     * @param seed - The world seed.
     * @param key - The dimension and settings. Defaults to the instance's own.
     * @returns Each accepted layout, or a null result when Java rejects the candidate.
     */
    public structureStartPlansFor(
        candidates: readonly StructureStartCandidate[],
        seed: bigint,
        key: PipelineKey = this.defaultKey
    ): readonly StructureStartPlanEntry[] {
        const structures = this.pipelineFor(key, seed).structures;
        if (structures === undefined) {
            return candidates.map((candidate) => ({ ...candidate, start: null }));
        }
        return structures.plansForCandidates(candidates);
    }

    /**
     * Installs coordinator-produced plans before a worker starts generating a chunk.
     * @param entries - The starts and rejected candidates returned by owner workers.
     * @param seed - The world seed.
     * @param key - The dimension and settings. Defaults to the instance's own.
     */
    public installStructureStartPlans(
        entries: readonly StructureStartPlanEntry[],
        seed: bigint,
        key: PipelineKey = this.defaultKey
    ): void {
        this.pipelineFor(key, seed).structures?.installPlans(entries);
    }

    /** @inheritDoc */
    public structureSpawnOverrideAt(
        identifier: string,
        at: { readonly x: number; readonly y: number; readonly z: number },
        seed = 0n
    ): boolean | undefined {
        return this.structureSpawnOverrideUnder(this.defaultKey, identifier, at, seed);
    }

    /** {@link DataDrivenGenerator.structureSpawnOverrideAt} for one key. */
    private structureSpawnOverrideUnder(
        key: PipelineKey,
        identifier: string,
        at: { readonly x: number; readonly y: number; readonly z: number },
        seed: bigint
    ): boolean | undefined {
        const overrides = this.structureSpawnOverrides.get(identifier);
        if (overrides === undefined) return undefined;

        const starts = this.structureStartsAt(Math.floor(at.x / 16), Math.floor(at.z / 16), seed, key);
        return starts.some((start) =>
            overrides.some(
                (override) =>
                    override.structure === start.structure &&
                    (override.boundingBox === 'full'
                        ? boxContains(start.boundingBox, at)
                        : start.pieces.some((piece) => boxContains(piece.boundingBox, at)))
            )
        );
    }

    /** @inheritDoc */
    public structureStartsContaining(
        at: { readonly x: number; readonly y: number; readonly z: number },
        seed = 0n
    ): readonly { readonly structure: string; readonly chunkX: number; readonly chunkZ: number }[] {
        return this.structureStartsContainingUnder(this.defaultKey, at, seed);
    }

    /** {@link DataDrivenGenerator.structureStartsContaining} for one key. */
    private structureStartsContainingUnder(
        key: PipelineKey,
        at: { readonly x: number; readonly y: number; readonly z: number },
        seed: bigint
    ): readonly { readonly structure: string; readonly chunkX: number; readonly chunkZ: number }[] {
        return this.structureStartsAt(Math.floor(at.x / 16), Math.floor(at.z / 16), seed, key)
            .filter((start) => start.pieces.some((piece) => boxContains(piece.boundingBox, at)))
            .map(({ structure, chunkX, chunkZ }) => ({ structure, chunkX, chunkZ }));
    }

    /** @inheritDoc */
    public biomeAt(x: number, y: number, z: number, seed = 0n): string | undefined {
        return this.biomeAtUnder(this.defaultKey, x, y, z, seed);
    }

    /** {@link DataDrivenGenerator.biomeAt} for one key. */
    private biomeAtUnder(key: PipelineKey, x: number, y: number, z: number, seed: bigint): string | undefined {
        return this.pipelineFor(key, seed).biomes.getBiome(x, y, z);
    }

    /**
     * The structure types this server has no builder for, which therefore generate nothing.
     *
     * @param key - The stem's settings and dimension. Defaults to the instance's own.
     */
    public unbuiltStructureTypes(seed = 0n, key: PipelineKey = this.defaultKey): ReadonlySet<string> {
        return this.pipelineFor(key, seed).structures?.unbuiltTypes() ?? new Set();
    }

    /** @inheritDoc */
    public locate(request: StructureSearchRequest): StructureSearchResult | undefined {
        return this.locateUnder(this.defaultKey, request);
    }

    /** {@link DataDrivenGenerator.locate} for one key. */
    private locateUnder(key: PipelineKey, request: StructureSearchRequest): StructureSearchResult | undefined {
        const starts = this.pipelineFor(key, request.seed ?? 0n).structures;
        if (starts === undefined) return undefined;

        const found = starts.locate({
            originChunkX: request.x >> 4,
            originChunkZ: request.z >> 4,
            origin: { x: request.x, y: request.y ?? 0, z: request.z },
            radius: Math.max(0, Math.trunc(request.radius)),
            wanted: request.wanted,
            ...(request.skip === undefined ? {} : { skip: request.skip })
        });
        if (found === undefined) return undefined;

        return {
            structure: found.structure,
            ...found.locatePosition,
            origin: found.origin,
            startChunk: { x: found.chunkX, z: found.chunkZ }
        };
    }

    /** @inheritDoc */
    public locateBiome(request: BiomeSearchRequest): BiomeSearchResult | undefined {
        return this.locateBiomeUnder(this.defaultKey, request);
    }

    /** {@link DataDrivenGenerator.locateBiome} for one key. */
    private locateBiomeUnder(key: PipelineKey, request: BiomeSearchRequest): BiomeSearchResult | undefined {
        const pipeline = this.pipelineFor(key, request.seed ?? 0n);

        return findClosestBiome({
            origin: { x: Math.trunc(request.x), y: Math.trunc(request.y), z: Math.trunc(request.z) },
            radius: Math.max(0, request.radius),
            horizontalStep: Math.max(1, Math.trunc(request.horizontalStep)),
            verticalStep: Math.max(1, Math.trunc(request.verticalStep)),
            minY: pipeline.dimension.minY,
            height: pipeline.dimension.height,
            possibleBiomes: pipeline.possibleBiomes,
            wanted: request.wanted,
            // The memoized cell resolver, which is Java's `createCachingResolver`: the noise
            // biome before the manager jitters it, and a cell already resolved for a chunk is
            // answered from the cache.
            noiseBiome: pipeline.biomeCells
        });
    }

    /** @inheritDoc */
    public membersOfTag(registry: LocateTagRegistry, tag: string): ReadonlySet<string> | undefined {
        const expander = this.tagExpanders[registry];
        return expander.tags.has(tag) ? expander.expand(`#${tag}`) : undefined;
    }

    /** @inheritDoc */
    public locatableNames(kind: 'structure' | 'biome'): readonly string[] {
        const registries = this.options.registries;
        const [ids, tags] =
            kind === 'structure'
                ? [registries.structures, registries.structureTags]
                : [registries.biomes, registries.biomeTags];

        return [...ids.keys(), ...[...tags.keys()].map((tag) => `#${tag}`)];
    }

    /** @inheritDoc */
    public surfaceAt(x: number, z: number, seed = 0n): SurfaceProbe {
        return this.surfaceUnder(this.defaultKey, x, z, seed);
    }

    /** @inheritDoc */
    public spawnChunk(seed = 0n): SpawnChunkResult {
        return this.spawnChunkUnder(this.defaultKey, seed);
    }

    /** {@link DataDrivenGenerator.spawnChunk} for one key. */
    private spawnChunkUnder(key: PipelineKey, seed: bigint): SpawnChunkResult {
        const pipeline = this.pipelineFor(key, seed);
        const targets = pipeline.settings.spawnTargets;
        if (targets.length === 0) return { chunkX: 0, chunkZ: 0, candidates: 0 };

        const context = pipeline.randomState.createContext();
        const samplers = new Map<DensityFunctionNode, ReturnType<RandomState['sampler']>>();
        const position = findNoiseSpawnPosition(targets, (node, x, y, z) => {
            let sampler = samplers.get(node);
            if (sampler === undefined) {
                sampler = pipeline.randomState.sampler(node);
                samplers.set(node, sampler);
            }
            return sampler(context, x, y, z);
        });

        // Java turns the selected block position into its containing chunk before resolving player placement.
        return {
            chunkX: Math.floor(position.x / 16),
            chunkZ: Math.floor(position.z / 16),
            candidates: position.candidates
        };
    }

    /** {@link DataDrivenGenerator.surfaceAt} for one key. */
    private surfaceUnder(key: PipelineKey, x: number, z: number, seed: bigint): SurfaceProbe {
        const level = this.pipelineFor(key, seed).level;

        // `baseHeight` answers the level above the topmost match, the way Java's does, so the
        // block itself is one below. `MOTION_BLOCKING` stops at solid or fluid, which is the
        // ocean surface over water and the ground over land - exactly the distinction a spawn
        // search is making.
        const y = level.baseHeight(x, z, 'MOTION_BLOCKING') - 1;
        if (y < level.minY) return undefined;

        return { y, name: level.baseBlock(x, y, z).name };
    }

    /**
     * A scratch region, either one chunk wide or the three by three a feature pass writes into.
     *
     * @param radius - 0 for a terrain tile and for the region a chunk is promoted out of, 1 for
     * the feature view, which is Java's `WorldGenRegion` extent.
     */
    private createRegion(cx: number, cz: number, radius: number, pipeline: SeededPipeline): GenerationRegion {
        return new GenerationRegion(this.regionOptions(cx, cz, radius, pipeline));
    }

    /** Builds the world readers and geometry shared by ordinary and read-through regions. */
    private regionOptions(cx: number, cz: number, radius: number, pipeline: SeededPipeline): GenerationRegionOptions {
        return {
            chunkX: cx,
            chunkZ: cz,
            minY: pipeline.dimension.minY,
            height: pipeline.dimension.height,
            radius,
            seaLevel: pipeline.settings.seaLevel,
            seed: pipeline.randomState.seed,
            blocks: pipeline.oracle,
            biomeAt: (x, y, z) => pipeline.biomes.getBiome(x, y, z),
            ...(this.options.templates === undefined ? {} : { templates: this.options.templates })
        };
    }

    /**
     * Rebuilds a transferred region with the world-specific readers this thread owns.
     *
     * The biome cells the tile's terrain sampled go into this thread's biome memory, so the
     * feature pass, the biome palette and the Bedrock biome sections read them rather than
     * running the climate search again for cells another thread already resolved.
     */
    private adoptRegion(payload: GenerationRegionPayload, pipeline: SeededPipeline): GenerationRegion {
        const region = GenerationRegion.adopt(payload, {
            seaLevel: pipeline.settings.seaLevel,
            seed: pipeline.randomState.seed,
            blocks: pipeline.oracle,
            biomeAt: (x, y, z) => pipeline.biomes.getBiome(x, y, z),
            ...(this.options.templates === undefined ? {} : { templates: this.options.templates })
        });
        const cells = region.biomeCells();
        if (cells !== undefined) this.rememberBiomeCells(payload.chunkX, payload.chunkZ, cells, pipeline);
        return region;
    }

    /** Samples the Java biome of each of a chunk's cells, in {@link RegionBiomeCells} order. */
    private sampleBiomeCells(cx: number, cz: number, pipeline: SeededPipeline): RegionBiomeCells {
        const minQuartY = pipeline.dimension.minY >> 2;
        const quartHeight = pipeline.dimension.height >> 2;
        const indices = new Uint16Array(quartHeight * 16);
        const palette: string[] = [];
        const slots = new Map<string, number>();
        for (let cellY = 0; cellY < quartHeight; cellY++) {
            for (let cellX = 0; cellX < 4; cellX++) {
                for (let cellZ = 0; cellZ < 4; cellZ++) {
                    const biome = pipeline.biomeCells(cx * 4 + cellX, minQuartY + cellY, cz * 4 + cellZ);
                    let slot = slots.get(biome);
                    if (slot === undefined) {
                        slot = palette.length;
                        palette.push(biome);
                        slots.set(biome, slot);
                    }
                    indices[cellY * 16 + cellX * 4 + cellZ] = slot;
                }
            }
        }
        return { palette, indices: indices.buffer };
    }

    /**
     * The blocks of a chunk whose biome lookups read only the chunk's own cells.
     *
     * Java's `BiomeManager.getBiome` shifts a block by two, takes the cell it lands in and the
     * next one along each axis, and picks one of those eight after a seeded jitter. A block reads
     * only its own chunk's cells when both cells along x and z are inside the chunk, which is
     * local x and z 2 to 13, and both along y are inside the dimension's cells.
     *
     * @javaSource BiomeManager.getBiome
     */
    private ownCellsReach(cx: number, cz: number, pipeline: SeededPipeline, cells: RegionBiomeCells): LocalBiomes {
        const bottomQuart = pipeline.dimension.minY >> 2;
        const topQuart = (pipeline.dimension.minY + pipeline.dimension.height - 1) >> 2;
        return {
            biomes: new Set(cells.palette),
            minX: cx * 16 + 2,
            maxX: cx * 16 + 13,
            minZ: cz * 16 + 2,
            maxZ: cz * 16 + 13,
            minY: bottomQuart * 4 + 2,
            maxY: topQuart * 4 + 1
        };
    }

    /** Writes a tile's sampled biome cells into the pipeline's biome memory. */
    private rememberBiomeCells(cx: number, cz: number, cells: RegionBiomeCells, pipeline: SeededPipeline): void {
        const minQuartY = pipeline.dimension.minY >> 2;
        const indices = new Uint16Array(cells.indices);
        for (let cell = 0; cell < indices.length; cell++) {
            const biome = cells.palette[indices[cell]!];
            // `setBiomeCells` checked every index against the palette when the region adopted them.
            if (biome === undefined) continue;
            pipeline.biomeCellMemo.remember(
                cx * 4 + ((cell >> 2) & 3),
                minQuartY + (cell >> 4),
                cz * 4 + (cell & 3),
                biome
            );
        }
    }

    /**
     * Answers a chunk's own cells from the cells its tile carries. Only cells of that chunk may be
     * asked for; the index is the one {@link RegionBiomeCells} documents.
     */
    private cellResolver(cells: RegionBiomeCells, pipeline: SeededPipeline): BiomeResolver {
        const minQuartY = pipeline.dimension.minY >> 2;
        const indices = new Uint16Array(cells.indices);
        return (quartX, quartY, quartZ) => {
            const biome = cells.palette[indices[(quartY - minQuartY) * 16 + (quartX & 3) * 4 + (quartZ & 3)] ?? -1];
            if (biome === undefined) {
                throw new PrismarineGenerationErrors.MissingCellBiome({ quartX, quartY, quartZ });
            }
            return biome;
        };
    }

    /**
     * The `terrain` body: the noise fill, the surface materials and the carvers for one chunk.
     *
     * The tile it leaves behind is never written into again. Up to nine feature passes read it,
     * and the chunk's own promotion copies it, so anything that wrote into it afterwards would
     * make its contents depend on what else the generator had been asked for.
     */
    private async runTerrain(region: StepRegion<GenerationChunk>, pipeline: SeededPipeline): Promise<GenerationChunk> {
        const chunk = region.center;
        // A tile blended toward old chunks depends on the save, which no cache key names, so it is
        // built every time and kept out of both caches.
        const blended =
            this.oldChunksOf(pipeline)?.anyWithin(chunk.chunkX, chunk.chunkZ, BLENDING_RECORD_RADIUS) === true;
        const cache = blended ? undefined : this.terrainProtoCache;
        const key = cache === undefined ? undefined : this.terrainCacheKey(chunk.chunkX, chunk.chunkZ, pipeline);
        const cacheOptions = this.options.persistentProtoCache;
        // With a stage pool, the worker that builds the tile reads and writes its record, so the
        // tile's bytes never pass through this thread on their way to the disk or to the host. A
        // terrain-only pool keeps the record here: this thread lays the structure starts out
        // before it sends a terrain task, which a hit read here skips and a hit on the worker
        // would not, while a stage pool's workers lay them out themselves.
        const persistent =
            key !== undefined && cacheOptions !== undefined && this.stagePool !== undefined
                ? { directory: cacheOptions.directory, maxBytes: cacheOptions.maxBytes, key }
                : undefined;
        const keeper = this.keepingPool();
        if (keeper !== undefined && (await this.keepTerrain(chunk, pipeline, keeper, persistent))) return chunk;

        let persisted = false;
        let tile: GenerationRegion | undefined;

        if (cache !== undefined && key !== undefined && persistent === undefined) {
            const payload = await cache.read(key, {
                chunkX: chunk.chunkX,
                chunkZ: chunk.chunkZ,
                minY: pipeline.dimension.minY,
                height: pipeline.dimension.height
            });
            if (payload !== undefined) {
                try {
                    tile = this.adoptRegion(payload, pipeline);
                } catch {
                    await cache.invalidate(key);
                }
            }
        }

        if (tile === undefined) {
            const build = async (): Promise<GenerationRegion> => {
                const built = await this.terrainTileFor(chunk.chunkX, chunk.chunkZ, pipeline, persistent);
                persisted = built.persisted;
                if (!built.cached) this.recordTerrainTileBuild(chunk.chunkX, chunk.chunkZ, pipeline);
                const generated = built.tile;
                // A stored tile is read back by another thread or a later run, which then starts
                // with its biomes. A worker's tile already carries them.
                if (
                    (cache !== undefined || this.sharedTerrainTileStore !== undefined) &&
                    generated.biomeCells() === undefined &&
                    // A blended tile holds blended biomes the sampled cells would contradict.
                    generated.biomeSection(0) === undefined
                ) {
                    generated.setBiomeCells(this.sampleBiomeCells(chunk.chunkX, chunk.chunkZ, pipeline));
                }
                return generated;
            };
            const sharedStore = blended ? undefined : this.sharedTerrainTileStore;
            if (sharedStore === undefined) {
                tile = await build();
            } else {
                const sharedKey = this.sharedTerrainTileCacheKey(chunk.chunkX, chunk.chunkZ, pipeline);
                const payload = await sharedStore.getOrCreate(sharedKey, threadId, async () =>
                    (await build()).workerInput()
                );
                try {
                    tile = this.adoptRegion(payload, pipeline);
                } catch {
                    sharedStore.invalidate(sharedKey);
                    tile = await build();
                }
            }
            if (cache !== undefined && key !== undefined && !persisted) await cache.write(key, tile.workerInput());
        }

        // Terrain is immutable across neighboring feature passes; derived patches remain local.
        chunk.recordTerrain(tile);
        return chunk;
    }

    /** Counts one actual terrain fill for benchmarks and optional workload observers. */
    private recordTerrainTileBuild(cx: number, cz: number, pipeline: SeededPipeline): void {
        this.options.onTerrainTileBuild?.(pipeline.dimension.id, pipeline.randomState.seed, cx, cz);
        if (this.terrainTileBuildStats !== undefined) Atomics.add(this.terrainTileBuildStats, 0, 1);
    }

    /** The pipeline's memoized key stems, created on first use. */
    private keyStemsOf(pipeline: SeededPipeline): { persistent?: string; shared?: string } {
        let stems = this.pipelineKeyStems.get(pipeline);
        if (stems === undefined) {
            stems = {};
            this.pipelineKeyStems.set(pipeline, stems);
        }
        return stems;
    }

    /** The persistent terrain cache's key for one chunk: its pipeline's stem digest and the position. */
    private terrainCacheKey(cx: number, cz: number, pipeline: SeededPipeline): string {
        const stems = this.keyStemsOf(pipeline);
        stems.persistent ??= this.persistentKeyStem(pipeline);
        return terrainProtoCacheKey({ stem: stems.persistent, chunk: { x: cx, z: cz } });
    }

    /** Everything a persistent tile's identity holds except its position. */
    private persistentKeyStem(pipeline: SeededPipeline): string {
        const fingerprints = this.terrainProtoCacheFingerprints;
        if (fingerprints === undefined) throw new PrismarineGenerationErrors.TerrainCacheWithoutFingerprints();

        return fingerprintWorldgenInput({
            seed: pipeline.randomState.seed.toString(),
            dimension: pipeline.dimension,
            pipeline: pipeline.key,
            settings: pipeline.settings,
            effectiveDataPackRegistryFingerprint: fingerprints.registries,
            templateFingerprint: fingerprints.templates,
            carve: this.options.carve !== false,
            structures: this.options.structures !== false,
            codeVersion: this.options.persistentProtoCache?.codeVersion ?? null
        });
    }

    /** Complete identity for a process-local tile, including the data that can change its fill. */
    private sharedTerrainTileCacheKey(cx: number, cz: number, pipeline: SeededPipeline): string {
        const stems = this.keyStemsOf(pipeline);
        stems.shared ??= this.sharedKeyStem(pipeline);
        return terrainProtoCacheKey({ stem: stems.shared, chunk: { x: cx, z: cz } });
    }

    /** Everything a process-local tile's identity holds except its position. */
    private sharedKeyStem(pipeline: SeededPipeline): string {
        const registryFingerprint = this.terrainRegistryFingerprint;
        if (registryFingerprint === undefined)
            throw new PrismarineGenerationErrors.SharedCacheWithoutRegistryFingerprint();
        const templateFingerprint = this.terrainTemplateFingerprint;
        if (templateFingerprint === undefined)
            throw new PrismarineGenerationErrors.SharedCacheWithoutTemplateFingerprint();

        return fingerprintWorldgenInput({
            generator: 'java-data-driven',
            seed: pipeline.randomState.seed.toString(),
            dimension: pipeline.dimension,
            pipeline: pipeline.key,
            settings: pipeline.settings,
            effectiveDataPackRegistryFingerprint: registryFingerprint,
            effectiveStructureTemplateFingerprint: templateFingerprint,
            carve: this.options.carve !== false,
            structures: this.options.structures !== false
        });
    }

    /**
     * The task that builds one chunk's terrain tile.
     *
     * The structure pieces that push the terrain around travel with it as beard pieces. With a
     * stage pool, the workers lay the starts out through {@link installWorkerStructurePlans} and
     * this thread only reads the installed plans, so a jigsaw start that takes a second to assemble
     * no longer stalls the server tick.
     */
    private async terrainTaskFor(
        cx: number,
        cz: number,
        pipeline: SeededPipeline,
        persistent?: PersistentTerrainCacheRequest
    ): Promise<GenerationTask & { readonly input: TerrainTaskInput }> {
        if (this.stagePool !== undefined) {
            const urgency = this.dependentUrgency(pipeline, cx, cz, TERRAIN_READ_RADIUS);
            try {
                await this.installWorkerStructurePlans(cx, cz, pipeline, this.stagePool, urgency);
            } catch (error) {
                // A pool that cannot answer leaves the starts to this thread, as before it existed.
                if (!this.abandonStagePool(error)) throw error;
            }
        }

        const beard = this.beardInputs(cx, cz, pipeline);
        const blending = this.oldChunksOf(pipeline)?.recordsAround(cx, cz);
        return {
            status: 'terrain',
            chunkX: cx,
            chunkZ: cz,
            dimension: pipeline.dimension.bedrockId,
            input: {
                ...this.taskInput(pipeline),
                beard: beard.pieces,
                junctions: beard.junctions,
                ...(blending === undefined ? {} : { blending }),
                ...(persistent === undefined ? {} : { persistentCache: persistent })
            }
        };
    }

    /** One chunk's terrain tile, built here or in a worker, for the statuses that run on this thread. */
    private async terrainTileFor(
        cx: number,
        cz: number,
        pipeline: SeededPipeline,
        persistent?: PersistentTerrainCacheRequest
    ): Promise<{ readonly tile: GenerationRegion; readonly cached: boolean; readonly persisted: boolean }> {
        const task = await this.terrainTaskFor(cx, cz, pipeline, persistent);
        // Built here after all: the record is read here first, since the worker that would have
        // read it never ran, and a tile built here is written by the caller.
        const buildHere = async () => {
            const cache = this.terrainProtoCache;
            if (persistent !== undefined && cache !== undefined) {
                const payload = await cache.read(persistent.key, {
                    chunkX: cx,
                    chunkZ: cz,
                    minY: pipeline.dimension.minY,
                    height: pipeline.dimension.height
                });
                if (payload !== undefined) {
                    try {
                        return { tile: this.adoptRegion(payload, pipeline), cached: true, persisted: true };
                    } catch {
                        await cache.invalidate(persistent.key);
                    }
                }
            }
            const { beard, junctions, blending } = task.input;
            const tile = await this.buildTerrain(cx, cz, pipeline, beard, junctions, blending);
            return { tile, cached: false, persisted: false };
        };
        const stagePool = this.stagePool;
        const pool = stagePool ?? this.pool;
        if (pool === undefined) return buildHere();

        let result;
        try {
            // Asked for its urgency again: the request may have been promoted while the plans were
            // laid out.
            result = await pool.run(task, this.dependentUrgency(pipeline, cx, cz, TERRAIN_READ_RADIUS));
            if (stagePool === undefined) this.poolAnswered = true;
            else this.stagePoolAnswered = true;
        } catch (error) {
            const canFallback = stagePool === undefined ? this.abandonPool(error) : this.abandonStagePool(error);
            if (!canFallback) throw error;

            return buildHere();
        }

        // The worker's own payload, arriving across a thread boundary the compiler cannot
        // follow. Nothing but a package worker pipeline puts anything on the other end.
        const payload = result.payload as GenerationRegionPayload;
        const tile = this.adoptRegion(payload, pipeline);
        return { tile, cached: payload.cached === true, persisted: persistent !== undefined };
    }

    /**
     * The stage pool when its workers run every status of a chunk, which then keeps the tiles and
     * the patches they read. Undefined when a status runs on this thread and needs them here.
     *
     * A pool is only given up on before its first answer, so a chunk whose tile it kept never needs
     * the tile here after all.
     */
    private keepingPool(): GenerationTransport | undefined {
        return this.options.decorate !== false && this.stageWorkersBuildStructures() ? this.stagePool : undefined;
    }

    /** A task whose result the stage pool keeps, and that result as later tasks name it. */
    private keeping(task: GenerationTask, answer: readonly string[]) {
        const key = `${task.status}:${this.nextKeptResult++}`;
        return { key, task: { ...task, keepResult: { key, answer } }, forgotten: false } satisfies KeptStageResult;
    }

    /**
     * Has the stage pool build a chunk's terrain tile and keep it.
     *
     * @returns Whether it did. A pool that turns out unable to run leaves the tile to this thread.
     */
    private async keepTerrain(
        chunk: GenerationChunk,
        pipeline: SeededPipeline,
        pool: GenerationTransport,
        persistent: PersistentTerrainCacheRequest | undefined
    ): Promise<boolean> {
        const { chunkX, chunkZ } = chunk;
        const kept = this.keeping(await this.terrainTaskFor(chunkX, chunkZ, pipeline, persistent), KEPT_TILE_ANSWER);
        let result;
        try {
            // Asked for its urgency here: the request may have been promoted while the plans were
            // laid out.
            result = await pool.run(kept.task, this.dependentUrgency(pipeline, chunkX, chunkZ, TERRAIN_READ_RADIUS));
        } catch (error) {
            if (!this.abandonStagePool(error)) throw error;
            return false;
        }
        // Another task may have shown meanwhile that the pool cannot run, and taken it away.
        if (this.stagePool !== pool) return false;
        this.stagePoolAnswered = true;

        // Across the same boundary as a whole tile; see `terrainTileFor`.
        const { palette, cached } = result.payload as KeptTileAnswer;
        if (cached !== true) this.recordTerrainTileBuild(chunkX, chunkZ, pipeline);
        chunk.recordKeptTerrain(kept, palette);
        return true;
    }

    /**
     * The `features` body: Java's decoration pass over a three by three view of finished terrain.
     *
     * Nothing is written through. The view collects every write the pass made and splits it by the
     * chunk it landed in, so the eight neighbors receive a patch rather than a mutation and two
     * feature passes that overlap cannot race. The view itself is dropped here: what survives is
     * this chunk's own writes and the eight patches, which is a few kilobytes against the 1.7 MiB
     * the view holds.
     */
    private async runFeatures(region: StepRegion<GenerationChunk>, pipeline: SeededPipeline): Promise<GenerationChunk> {
        const chunk = region.center;
        const blending = this.oldChunksOf(pipeline)?.recordsAround(
            chunk.chunkX,
            chunk.chunkZ,
            BLENDING_RECORD_RADIUS + FEATURE_READ_RADIUS
        );
        const keeper = this.keepingPool();
        if (keeper !== undefined) {
            await this.keepFeatures(region, pipeline, keeper, blending);
            return chunk;
        }

        const tiles = FEATURE_VIEW_TILES.map(([dx, dz]) => region.neighbor(dx, dz, 'terrain').terrain);
        const patches = this.featurePatchesFor(chunk.chunkX, chunk.chunkZ, tiles, pipeline, blending);
        chunk.recordFeatures(new Map(patches.map((patch) => [this.chunkKey(patch.chunkX, patch.chunkZ), patch])));
        return chunk;
    }

    /** Has the stage pool decorate a chunk over the nine tiles it keeps, and keep the patches. */
    private async keepFeatures(
        region: StepRegion<GenerationChunk>,
        pipeline: SeededPipeline,
        pool: GenerationTransport,
        blending: readonly OldChunkRecord[] | undefined
    ): Promise<void> {
        const { chunkX, chunkZ } = region.center;
        const terrain = FEATURE_VIEW_TILES.map(([dx, dz]) => region.neighbor(dx, dz, 'terrain').keptTerrain.part);
        // A worker that assembled these starts again would repeat the most expensive part of a
        // start, so the task carries the plans the broker already holds.
        const structureStartPlans = await this.installWorkerStructurePlans(
            chunkX,
            chunkZ,
            pipeline,
            pool,
            this.dependentUrgency(pipeline, chunkX, chunkZ, FEATURE_READ_RADIUS)
        );
        // Each laid-out start goes to the generation host once; the chunks its pieces reach name it
        // by key.
        const input: Omit<FeatureTaskInput, 'terrain' | 'structureStartPlans'> & {
            readonly structureStartPlans?: readonly (StructureStartPlanEntry | ReusableInput)[];
        } = {
            ...this.taskInput(pipeline),
            ...(blending === undefined ? {} : { blending }),
            ...(structureStartPlans === undefined
                ? {}
                : { structureStartPlans: structureStartPlans.map((plan) => this.reusablePlan(plan)) })
        };
        const kept = this.keeping(
            {
                status: 'features',
                chunkX,
                chunkZ,
                dimension: pipeline.dimension.bedrockId,
                input,
                keptInput: { terrain }
            },
            KEPT_PATCH_ANSWER
        );
        // Asked for its urgency again: the request may have been promoted while the plans were laid
        // out.
        const { payload } = await pool.run(
            kept.task,
            this.dependentUrgency(pipeline, chunkX, chunkZ, FEATURE_READ_RADIUS)
        );
        if (!isKeptPatchAnswers(payload)) throw new PrismarineGenerationErrors.InvalidFeaturePatchList();
        region.center.recordKeptFeatures(kept, payload);
    }

    /**
     * A laid-out start as a feature task carries it: by key when it has pieces, since every chunk
     * its pieces reach carries it again, and as it is when it has none, which is smaller than the
     * slot that would name it.
     *
     * The key belongs to the plan object, which the broker freezes and hands out again until it
     * trims its cache, so a key never names two plans. A plan laid out again after a trim gets a
     * new key and is sent once more.
     */
    private reusablePlan(plan: StructureStartPlanEntry): StructureStartPlanEntry | ReusableInput {
        if (plan.start === null) return plan;
        let key = this.planKeys.get(plan);
        if (key === undefined) {
            key = `plan:${this.nextPlanKey++}`;
            this.planKeys.set(plan, key);
        }
        return reusableInput(key, plan);
    }

    /**
     * Whether a stage worker builds the same structure starts this thread would.
     *
     * A test's builder override and a custom template source are callbacks, which cannot cross
     * the worker boundary.
     */
    private stageWorkersBuildStructures(): boolean {
        return (
            this.options.structureBuilders === undefined &&
            (this.options.templates === undefined || this.options.stages?.javaTemplates === true)
        );
    }

    /**
     * Has the stage workers lay out the starts that may reach a chunk, and installs their plans here.
     *
     * Laying out a jigsaw start is the most expensive single piece of generation: a large village
     * or an ancient city takes over a second. The broker gives each candidate to one worker once
     * and keeps the plan, so a start is still built once however many chunks it reaches, and
     * `StructureStartSource.startsFor` finds it installed instead of building it here.
     *
     * @param pool - The stage pool the layouts run on.
     * @param urgency - The band of the task that needs the starts.
     * @returns The plans, or undefined when this thread has to build the starts itself.
     * @throws Whatever the pool rejected with, for the caller's fallback.
     */
    private async installWorkerStructurePlans(
        cx: number,
        cz: number,
        pipeline: SeededPipeline,
        pool: GenerationTransport,
        urgency: GenerationPriority
    ): Promise<readonly StructureStartPlanEntry[] | undefined> {
        const structures = pipeline.structures;
        if (structures === undefined || !this.stageWorkersBuildStructures()) return undefined;

        const wanted = structures.candidatesForRegion(cx, cz, cx, cz);
        // Another chunk may already be laying out one of these starts in a lower band, and the
        // broker hands this request that same pending plan, so the task moves up to this band.
        if (urgency !== 'idle') {
            const keys = new Set(wanted.map(structureStartKeyOf));
            pool.promote((task) => {
                if (task.status !== 'structure_starts' || typeof task.input !== 'object' || task.input === null)
                    return false;
                const laidOut = this.structureStartTaskKeys.get(task.input);
                return laidOut !== undefined && [...laidOut].some((key) => keys.has(key));
            }, urgency);
        }

        const plans = await pipeline.structurePlanBroker.plansFor(
            wanted,
            // Owners only batch the misses here: any stage worker can build any start.
            (candidate) => structureStartOwnerOf(candidate, pool.workers),
            async (_owner, candidates) => {
                const input = { ...this.taskInput(pipeline), candidates };
                this.structureStartTaskKeys.set(input, new Set(candidates.map(structureStartKeyOf)));
                const planned = await pool.run(
                    {
                        status: 'structure_starts',
                        chunkX: cx,
                        chunkZ: cz,
                        dimension: pipeline.dimension.bedrockId,
                        input
                    },
                    urgency
                );
                // Only an answer from a worker shows the pool works; an empty candidate list asks none.
                this.stagePoolAnswered = true;
                return structureStartPlansFromWorker(planned.payload);
            }
        );
        structures.installPlans(plans);
        return plans;
    }

    /** Builds a patch-producing feature view from the nine finished terrain tiles. */
    private featurePatchesFor(
        cx: number,
        cz: number,
        tiles: readonly GenerationRegion[],
        pipeline: SeededPipeline,
        blending?: readonly OldChunkRecord[]
    ): readonly RegionChunkPatch[] {
        // Java's feature pass reads biomes from the chunks' palettes, which near an old chunk are
        // the blended ones the terrain pass stored.
        const biomeCells = blendedBiomeCells(blending, pipeline.biomeCells);
        const options = this.regionOptions(cx, cz, 1, pipeline);
        const biomes =
            biomeCells === pipeline.biomeCells ? undefined : new BiomeManager(biomeCells, pipeline.biomes.zoomSeed);
        const view = GenerationRegion.featureView(
            biomes === undefined ? options : { ...options, biomeAt: (x, y, z) => biomes.getBiome(x, y, z) },
            tiles
        );

        if (biomes === undefined) this.rememberChunkBiomes(cx, cz, tiles, pipeline);

        view.beginWriteTracking();
        this.decorate(cx, cz, view, pipeline, biomeCells);
        return view.takeTrackedPatches();
    }

    /**
     * The `full` body: gathers this chunk's own feature writes and the eight inbound patches in
     * {@link FEATURE_PATCH_ORDER}, for {@link mergeFull} to lay over the terrain.
     *
     * The order is positional and nothing else, which is what makes the border a function of the
     * seed and the position. Java merges nothing because it wrote through, so where two features
     * from different chunks land on the same block Java's answer depends on which chunk reached
     * `features` first. ADR 0002 takes that deviation on purpose; this loop is where it is paid
     * for, and reading its eight neighbors is why the `full` step declares `features` at radius 1.
     */
    private runFull(region: StepRegion<GenerationChunk>): GenerationChunk {
        const chunk = region.center;
        const { chunkX, chunkZ } = chunk;
        if (this.keepingPool() === undefined) {
            chunk.recordMergeInputs(this.gatherWrites(region, (from) => from.featureWritesInto(chunkX, chunkZ)));
        } else {
            chunk.recordKeptMergeInputs(this.gatherWrites(region, (from) => from.keptWritesInto(chunkX, chunkZ)));
        }
        return chunk;
    }

    /**
     * What a chunk's own feature pass and its eight neighbors' wrote into it, in merge order.
     *
     * The merge waits for whoever finishes the chunk: a generation worker that holds the terrain
     * tile merges and translates in one task.
     */
    private gatherWrites<Patch>(
        region: StepRegion<GenerationChunk>,
        writesOf: (from: GenerationChunk) => Patch | undefined
    ): MergeInputs<Patch> {
        const inbound = new InboundFeaturePatches<Patch>();
        for (const [dx, dz] of FEATURE_PATCH_ORDER) {
            const patch = writesOf(region.neighbor(dx, dz, 'features'));
            if (patch !== undefined) inbound.receive(dx, dz, patch);
        }

        let inboundBeforeOwn = 0;
        for (const [dx, dz] of FEATURE_PATCH_ORDER) {
            if (decoratesBefore(dx, dz) && inbound.has(dx, dz)) inboundBeforeOwn++;
        }
        return { own: writesOf(region.center), inbound: [...inbound.inMergeOrder()], inboundBeforeOwn };
    }

    /**
     * Lays a chunk's own feature writes and its inbound patches over a copy of its terrain tile,
     * in the order {@link mergeFeatureWrites} gives them.
     *
     * The same body wherever it runs, a generation worker or the thread that asked, so a chunk's
     * blocks do not depend on which one merged it.
     */
    private mergeFull(
        cx: number,
        cz: number,
        terrain: GenerationRegion,
        inputs: MergeInputs,
        pipeline: SeededPipeline
    ): GenerationRegion {
        const final = this.createRegion(cx, cz, 0, pipeline);
        final.copyCenterFrom(terrain);
        mergeFeatureWrites(final, inputs);
        return final;
    }

    /**
     * The merged region of a chunk that reached `full`, merged on this thread.
     * @throws When the ladder reached `full` without gathering merge inputs, which would mean a
     * status body stopped recording them.
     */
    private mergedHere(cx: number, cz: number, staged: GenerationChunk, pipeline: SeededPipeline): GenerationRegion {
        const inputs = staged.mergeInputs;
        if (inputs === undefined) {
            throw new PrismarineGenerationErrors.MissingMergeInputs({ cx, cz });
        }
        return this.mergeFull(cx, cz, staged.terrain, inputs, pipeline);
    }

    /**
     * Keeps the holders around a requested chunk alive past the run that built them.
     *
     * A run releases its whole neighborhood when it finishes, which is what makes the reference
     * count correct and would also make every chunk rebuild its twenty-five terrain tiles. The
     * oldest holders go when the count passes the pipeline's retention limit, which starts at
     * {@link RETAINED_HOLDERS} and grows by one each time a holder it evicted is asked for again,
     * up to {@link MAX_RETAINED_HOLDERS}. Dropping one costs a rebuild and nothing else, because every status is a pure function of the seed and the
     * position now; the LRU this replaces dropped cross-chunk writes instead.
     */
    private retain(pipeline: SeededPipeline, cx: number, cz: number): void {
        for (let dz = -RETENTION_RADIUS; dz <= RETENTION_RADIUS; dz++) {
            for (let dx = -RETENTION_RADIUS; dx <= RETENTION_RADIUS; dx++) {
                const position = [cx + dx, cz + dz] as const;
                const key = this.chunkKey(position[0], position[1]);
                if (pipeline.retained.delete(key)) {
                    pipeline.retained.set(key, position);
                    continue;
                }

                const retention = pipeline.retention;
                // Asked for again after the limit evicted it: the limit was one holder short of
                // what the views being generated keep open, and this holder's statuses run again.
                if (retention.evicted.delete(key) && retention.limit < retention.max) retention.limit++;
                pipeline.holders.acquire(position[0], position[1]);
                pipeline.retained.set(key, position);
            }
        }

        const retention = pipeline.retention;
        while (pipeline.retained.size > retention.limit) {
            const oldest = pipeline.retained.entries().next().value;
            if (oldest === undefined) return;

            pipeline.retained.delete(oldest[0]);
            pipeline.holders.release(oldest[1][0], oldest[1][1]);
            retention.evicted.set(oldest[0], true);
            if (retention.evicted.size > retention.limit) {
                const forgotten = retention.evicted.keys().next().value;
                if (forgotten !== undefined) retention.evicted.delete(forgotten);
            }
        }
    }

    /**
     * Records a finished chunk and lets go of the holders around it that nothing can read any more.
     *
     * A holder's terrain tile is read by the chunks within {@link RETENTION_RADIUS} of it and its
     * feature pass by the chunks within one, so once every chunk within the radius has finished,
     * the holder only waits for the LRU to evict it. A view requested nearest first finishes its
     * interior long before its frontier, and the interior held most of the retained tiles. A
     * chunk asked for again after its holder went is generated afresh, which every status allows
     * because each is a pure function of the seed and the position.
     */
    private releaseSettled(pipeline: SeededPipeline, cx: number, cz: number): void {
        const finished = pipeline.finished;
        const key = this.chunkKey(cx, cz);
        finished.delete(key);
        finished.set(key, true);
        while (finished.size > FINISHED_CHUNKS) {
            const oldest = finished.keys().next().value;
            if (oldest === undefined) break;
            finished.delete(oldest);
        }

        for (let dx = -RETENTION_RADIUS; dx <= RETENTION_RADIUS; dx++) {
            for (let dz = -RETENTION_RADIUS; dz <= RETENTION_RADIUS; dz++) {
                const holderX = cx + dx;
                const holderZ = cz + dz;
                const holderKey = this.chunkKey(holderX, holderZ);
                if (!pipeline.retained.has(holderKey) || !this.readersFinished(pipeline, holderX, holderZ)) continue;
                pipeline.retained.delete(holderKey);
                pipeline.holders.release(holderX, holderZ);
            }
        }
    }

    /** Whether every chunk that could read a holder's terrain or feature pass has finished. */
    private readersFinished(pipeline: SeededPipeline, holderX: number, holderZ: number): boolean {
        for (let dx = -RETENTION_RADIUS; dx <= RETENTION_RADIUS; dx++) {
            for (let dz = -RETENTION_RADIUS; dz <= RETENTION_RADIUS; dz++) {
                if (!pipeline.finished.has(this.chunkKey(holderX + dx, holderZ + dz))) return false;
            }
        }
        return true;
    }

    /**
     * The noise fill, the surface materials and the carvers for one chunk.
     *
     * @param beard - The structure pieces that push this chunk's terrain around, laid out by
     * whichever thread owns the structure starts.
     * @param junctions - Their Java junction contributions, in the order structure pieces expose them.
     */
    private async buildTerrain(
        cx: number,
        cz: number,
        pipeline: SeededPipeline,
        beard: readonly BeardPiece[],
        junctions: readonly BeardJunction[] = [],
        blending?: readonly OldChunkRecord[]
    ): Promise<GenerationRegion> {
        const region = this.createRegion(cx, cz, 0, pipeline);
        const context = this.sampleContexts.acquire();
        try {
            const sampler = new ChunkSampler(pipeline.randomState, {
                chunkX: cx,
                chunkZ: cz,
                context,
                verifySkippedCells: VERIFY_SKIPPED_WORLDGEN_CELLS
            });
            return await this.buildTerrainWithSampler(cx, cz, pipeline, beard, junctions, region, sampler, blending);
        } finally {
            this.sampleContexts.release(context);
        }
    }

    /** Runs all terrain consumers before returning the sampler's context to its worker-local pool. */
    private async buildTerrainWithSampler(
        cx: number,
        cz: number,
        pipeline: SeededPipeline,
        beard: readonly BeardPiece[],
        junctions: readonly BeardJunction[],
        region: GenerationRegion,
        sampler: ChunkSampler,
        blending: readonly OldChunkRecord[] | undefined
    ): Promise<GenerationRegion> {
        const blender = blenderFor(cx, cz, blending);
        // Java reads the structure starts before it samples the terrain, so a village flattens
        // the hillside it is about to stand on. The starts are laid out against the bare noise,
        // which has no beard of its own, so there is no circle here.
        const beardifier = createBeardifier(beard, junctions);
        sampler.context.beardifier = beardifier?.sampler;
        sampler.context.beardifierReaches = beardifier?.reaches;
        // Near an old chunk, Java's `NoiseChunk` gets the blender's alpha, offset and density.
        blender.install(sampler.context);
        // And the chunk's biomes come from `Blender.getBiomeResolver`, which the surface pass
        // then reads through the chunk's own palette.
        const blendedCells = blendedBiomeCells(blending, pipeline.biomeCells);
        const biomes =
            blendedCells === pipeline.biomeCells
                ? pipeline.biomes
                : new BiomeManager(blendedCells, pipeline.biomes.zoomSeed);
        if (blendedCells !== pipeline.biomeCells) {
            region.setBiomeSections(this.packBiomeSections(cx, cz, pipeline, blendedCells));
        }
        const writeTerrainName = region.createTerrainNameWriter();
        const floor = Math.max(pipeline.dimension.minY, pipeline.settings.noiseSettings.minY);
        const ceiling = Math.min(
            pipeline.dimension.minY + pipeline.dimension.height - 1,
            pipeline.settings.noiseSettings.minY + pipeline.settings.noiseSettings.height - 1
        );

        let lastYield = performance.now();
        // Cell by cell rather than column by column. A column walk leaves an interpolation
        // cell after eight blocks and makes the density stack refetch its eight corners, which
        // a chunk paid 57177 times where the lattice holds 768 cells. The blocks and their
        // fluid update flags are the same either way; only the order they are asked in moves.
        const visitBlock = (x: number, y: number, z: number, state: string, scheduleFluidUpdate: boolean): void => {
            if (y < floor || y > ceiling || state === 'minecraft:air') return;
            writeTerrainName(x, y, z, state);
            // Java's `doFill` marks the fluid the aquifer asked to update for post-processing,
            // which ticks it once the chunk is in a world. The flag is only ever set on fluid.
            if (scheduleFluidUpdate) region.markForPostProcessing(x, y, z);
        };
        // A cell the native aquifer decided arrives whole, and the region writes it in one loop.
        const visitCell = (blocks: CellFluids): void => region.writeTerrainCell(blocks, floor, ceiling);
        for (let cell = 0; cell < sampler.cellCount; cell++) {
            sampler.forEachCellBlock(cell, visitBlock, visitCell);

            // A yield is a trip around the event loop, which on a loaded host costs more than
            // the work it interrupts: a fixed yield every four columns spent most of a preload
            // waiting to be scheduled again. The budget bounds how long the loop is held
            // whatever the host's speed, which is the property the yield is here for.
            if (performance.now() - lastYield >= TERRAIN_YIELD_BUDGET_MS) {
                await yieldEventLoop();
                lastYield = performance.now();
            }
        }

        region.freezeSurfaceHeights();
        // The tile carries its cells anyway, and sampled first they also answer the surface pass's
        // biome conditions for the blocks that read no cell outside them.
        let localBiomes: LocalBiomes | undefined;
        if (blendedCells === pipeline.biomeCells) {
            const cells = region.biomeCells() ?? this.sampleBiomeCells(cx, cz, pipeline);
            region.setBiomeCells(cells);
            localBiomes = this.ownCellsReach(cx, cz, pipeline, cells);
        }
        const surface = pipeline.surface.buildSurface({
            chunk: region.surfaceChunk(),
            rule: pipeline.materialRule,
            biomeAt: (x, y, z) => biomes.getBiome(x, y, z),
            biomeCellAt: (quartX, quartY, quartZ) => biomes.cellBiome(quartX, quartY, quartZ),
            biomeZoomSeed: biomes.zoomSeed,
            biomeClimate: pipeline.climateOf,
            sampleContext: sampler.context,
            possibleBiomes: pipeline.possibleBiomes,
            ...(localBiomes === undefined ? {} : { localBiomes })
        });

        // Java's `terrain` status runs the fill, the surface materials and the carvers in that
        // order, so a cave mouth cuts through finished grass rather than being paved over by it.
        if (this.options.carve !== false) this.carve(cx, cz, region, pipeline, sampler, surface, blender.carvingFilter);

        return region;
    }

    /**
     * The structure pieces and jigsaw junctions close enough to affect a chunk's terrain.
     *
     * Java skips starts whose structure asks for no adaptation. A piece or junction more than
     * twelve blocks from the chunk contributes nothing at any position in it.
     */
    private beardInputs(
        cx: number,
        cz: number,
        pipeline: SeededPipeline
    ): { readonly pieces: BeardPiece[]; readonly junctions: BeardJunction[] } {
        const structures = pipeline.structures;
        if (structures === undefined) return { pieces: [], junctions: [] };

        const minX = cx * 16 - BEARD_RADIUS;
        const maxX = cx * 16 + 15 + BEARD_RADIUS;
        const minZ = cz * 16 - BEARD_RADIUS;
        const maxZ = cz * 16 + 15 + BEARD_RADIUS;

        const nearby: BeardPiece[] = [];
        const nearbyJunctions: BeardJunction[] = [];
        for (const start of structures.startsFor(cx, cz)) {
            if (start.terrainAdaptation === 'none') continue;

            for (const piece of start.pieces) {
                const box = piece.boundingBox;
                if (box.minX > maxX || box.maxX < minX || box.minZ > maxZ || box.maxZ < minZ) continue;

                for (const junction of piece.junctions ?? []) {
                    if (
                        junction.sourceX > minX &&
                        junction.sourceX < maxX &&
                        junction.sourceZ > minZ &&
                        junction.sourceZ < maxZ
                    ) {
                        nearbyJunctions.push(junction);
                    }
                }

                if (piece.ignoresTerrainAdaptation === true) continue;

                nearby.push({
                    box,
                    groundLevelDelta: piece.groundLevelDelta ?? 0,
                    adaptation: start.terrainAdaptation
                });
            }
        }

        return { pieces: nearby, junctions: nearbyJunctions };
    }

    /**
     * Runs the cave and canyon carvers and opens what they marked.
     *
     * The carvers only mark a mask, as Java 26.3's do; {@link carveColumn} opens each marked
     * column the way `NoiseBasedChunkGenerator.applyCarvingMask` does.
     */
    private carve(
        cx: number,
        cz: number,
        region: GenerationRegion,
        pipeline: SeededPipeline,
        sampler: ChunkSampler,
        surface: SurfacePass,
        filter: CarvingFilter | undefined
    ): void {
        const mask = CarvingMask.forChunk(pipeline.surface.generationContext);

        carveChunk({
            seed: pipeline.randomState.seed,
            chunkX: cx,
            chunkZ: cz,
            carversAt: carversFromNoiseBiome(pipeline.biomeCells, pipeline.carversOf),
            context: pipeline.surface.generationContext,
            output: mask,
            starts: pipeline.carverStarts
        });

        const column = {
            region,
            aquifer: sampler.aquifer,
            oracle: pipeline.oracle,
            surface,
            ...(filter === undefined ? {} : { filter })
        };
        mask.visit((localX, localZ, bottomY, topY) =>
            carveColumn(column, cx * 16 + localX, cz * 16 + localZ, bottomY, topY)
        );
    }

    private chunkKey(chunkX: number, chunkZ: number): string {
        return `${chunkX},${chunkZ}`;
    }

    /**
     * Which band a chunk's terrain task waits in.
     *
     * A chunk somebody asked for carries the band they asked with. A chunk being built only
     * because a neighbor needs it is `soon`: it is wanted, and it should not be ahead of a
     * chunk a player is waiting on.
     */
    private urgencyOf(pipeline: SeededPipeline, chunkX: number, chunkZ: number): GenerationPriority {
        return this.urgencies.get(this.urgencyKey(pipeline, chunkX, chunkZ)) ?? 'soon';
    }

    /**
     * Which band a status task waits in: the most urgent band among the requested chunks that read
     * its output. See {@link urgencyAround}.
     */
    private dependentUrgency(
        pipeline: SeededPipeline,
        chunkX: number,
        chunkZ: number,
        radius: number
    ): GenerationPriority {
        return urgencyAround(this.urgencies, (x, z) => this.urgencyKey(pipeline, x, z), chunkX, chunkZ, radius);
    }

    /** Where a chunk's band is kept: by the dimension's Bedrock id and the position. */
    private urgencyKey(pipeline: { readonly dimension: PipelineDimension }, chunkX: number, chunkZ: number): string {
        return `${pipeline.dimension.bedrockId}:${chunkX},${chunkZ}`;
    }

    /** @inheritDoc */
    public generationControl(): GenerationControl | undefined {
        const pools = [this.pool, this.stagePool, this.chunkPool].filter((pool) => pool !== undefined);
        if (pools.length === 0) return undefined;

        return {
            setBackgroundLimit: (limit) => {
                for (const pool of pools) if ('setBackgroundLimit' in pool) pool.setBackgroundLimit(limit);
            },
            cancelQueued: (matching) =>
                pools.reduce((total, pool) => total + pool.cancel((task) => !(matching?.(task) ?? true)), 0),
            outstanding: () => pools.reduce((total, pool) => total + pool.inFlight + pool.queued, 0),
            stats: () => mergeGenerationStats(pools.map((pool) => pool.statsSnapshot())),
            resetStats: () => pools.forEach((pool) => pool.resetStats())
        };
    }

    /** @inheritDoc */
    public raiseUrgency(cx: number, cz: number, urgency: GenerationPriority): void {
        this.raiseUrgencyUnder(this.defaultKey, cx, cz, urgency);
    }

    /** {@link DataDrivenGenerator.raiseUrgency} for one key. */
    private raiseUrgencyUnder(key: PipelineKey, cx: number, cz: number, urgency: GenerationPriority): void {
        const urgencyKey = this.urgencyKey(key, cx, cz);
        const current = this.urgencies.get(urgencyKey);
        if (current !== undefined && GENERATION_PRIORITIES.indexOf(current) <= GENERATION_PRIORITIES.indexOf(urgency)) {
            return;
        }

        this.urgencies.set(urgencyKey, urgency);
        // The dimension too: the pool is shared, and chunk (0, 0) of the Nether is not this one.
        const here = (task: { chunkX: number; chunkZ: number; dimension: number }): boolean =>
            task.chunkX === cx && task.chunkZ === cz && task.dimension === key.dimension.bedrockId;
        this.pool?.promote(here, urgency);
        this.stagePool?.promote(here, urgency);
        this.chunkPool?.promote(here, urgency);
        // A request still waiting for admission to the generator moves up as well.
        for (const pipeline of this.pipelines.values()) {
            if (pipeline.dimension.bedrockId === key.dimension.bedrockId) pipeline.queue.promote(cx, cz, urgency);
        }
        this.options.completionQueue?.promote(urgencyKey, urgency);
    }

    private trimCache<T>(cache: Map<string, T>): void {
        while (cache.size > GENERATION_CACHE_SIZE) {
            const oldest = cache.keys().next().value;
            if (oldest === undefined) return;
            cache.delete(oldest);
        }
    }

    /**
     * Runs Java's `applyBiomeDecoration`: for each of the eleven steps, the structures of that
     * step and then its features.
     *
     * Both are seeded from an index that restarts at zero inside every step, so a structure and
     * a feature of the same step can share a seed. That is what Java does, and the two counters
     * are independent: turning structures off does not move a feature.
     *
     * A step's features are the union of what the biomes of the surrounding 3 by 3 chunks list,
     * run once each in index order. The surrounding chunks are included so a tree rooted in a
     * neighbor can still grow across the border, and `minecraft:biome` is what then keeps each
     * feature on the biome that asked for it.
     */
    private decorate(
        cx: number,
        cz: number,
        region: GenerationRegion,
        pipeline: SeededPipeline,
        biomeCells: BiomeResolver = pipeline.biomeCells
    ): void {
        const random = new WorldgenRandom();
        const origin = { x: cx * 16, y: pipeline.dimension.minY, z: cz * 16 };
        const populationSeed = random.setDecorationSeed(pipeline.randomState.seed, origin.x, origin.z);
        const world = region.featureWorld();
        const palette = this.biomePaletteAround(cx, cz, pipeline, biomeCells);
        const starts = pipeline.structures?.startsFor(cx, cz) ?? [];
        const clip = chunkWriteBox(
            cx,
            cz,
            pipeline.dimension.minY,
            pipeline.dimension.minY + pipeline.dimension.height - 1
        );
        // A jigsaw feature element runs its feature from the structure's random, which is the
        // stream the structure's pieces are placed from, and with no biome to check it against.
        const shapeChecks: Array<readonly [number, number, number]> = [];
        const writer =
            starts.length === 0
                ? undefined
                : createRegionStructureWriter(region, pipeline.level, clip, {
                      seed: pipeline.randomState.seed,
                      shapeChecks,
                      // Java's `WorldGenRegion` seeds its own random at the chunk's corner.
                      regionRandom: asStructureRandom(
                          pipeline.randomState.randomFactory('minecraft:worldgen_region_random').at(cx * 16, 0, cz * 16)
                      ),
                      placeFeature: (feature, x, y, z) => {
                          const placed = pipeline.placedFeature(feature);
                          return placed !== undefined && placeFeature(placed, { world }, random, { x, y, z });
                      }
                  });
        // A loop rather than `forEach`: scriptc 0.4.10 aborts its analysis on this callback over the
        // `as const` step list ("a narrowed value does not have the type its narrowing proved").
        for (const [stepIndex, step] of DECORATION_STEPS.entries()) {
            if (writer !== undefined && pipeline.structures !== undefined) {
                pipeline.structures.structuresInStep(step).forEach((structure, index) => {
                    const placing = starts.filter((start) => start.structure === structure);
                    if (placing.length === 0) return;

                    random.setFeatureSeed(populationSeed, index, stepIndex);
                    const pieceRandom = asStructureRandom(random);
                    // Marked as the structure's, so a neighbor's feature that reaches in here
                    // does not overwrite them at the merge; see `RegionChunkPatch.structureBlocks`.
                    region.withStructureWrites(() => {
                        for (const start of placing) {
                            // Java skips a piece whose box misses the chunk, which is what keeps
                            // a mineshaft's 170 pieces from each running in all thirty chunks it
                            // covers. The skipped piece draws nothing, so the stream moves with it.
                            for (const piece of start.pieces) {
                                if (!boxesOverlap(piece.boundingBox, clip)) continue;
                                piece.place(writer, pieceRandom);
                                // What Java's post-processing does with the fences and bars a
                                // piece built in code marked, once the piece stands whole.
                                settleShapes(writer, shapeChecks.splice(0));
                            }
                        }
                    });
                });
            }

            const stepFeatures = pipeline.featuresByStep[stepIndex];
            if (stepFeatures === undefined) continue;

            const candidates = new Set<number>();
            for (const biome of palette) {
                for (const index of pipeline.biomeDecoration.get(biome)?.indicesByStep[stepIndex] ?? []) {
                    candidates.add(index);
                }
            }

            for (const index of [...candidates].sort((left, right) => left - right)) {
                const feature = stepFeatures.features[index];
                const reference = stepFeatures.references[index];
                if (feature === undefined || reference === undefined) continue;

                random.setFeatureSeed(populationSeed, index, stepIndex);
                placeFeature(
                    feature,
                    { world, featureBelongsToBiome: this.biomeCheck(pipeline, world, reference) },
                    random,
                    origin
                );
            }
        }
    }

    /**
     * Java's `BiomeFilter`: whether the biome at a position lists the feature being placed.
     *
     * The chain decides which position is tested, and it is rarely the chunk origin. In
     * `trees_plains` the check is last, after the heightmap and the survival test, so it asks
     * about the block the tree would stand on.
     */
    private biomeCheck(
        pipeline: SeededPipeline,
        world: FeatureWorld,
        reference: string
    ): (position: BlockPos) => boolean {
        return (position) => pipeline.biomeDecoration.get(world.getBiome(position))?.lists.has(reference) ?? false;
    }

    /**
     * The biomes of the nine chunks a decoration pass may write into.
     *
     * Java collects these from the biome palettes of the 3 by 3 chunks around the one being
     * decorated, which it can do because all nine have finished their `biomes` status. Reading
     * the biome source per cell gives the same answer, because the palette is what that source
     * filled.
     */
    private biomePaletteAround(
        cx: number,
        cz: number,
        pipeline: SeededPipeline,
        biomeCells: BiomeResolver = pipeline.biomeCells
    ): ReadonlySet<string> {
        const palette = new Set<string>();
        for (let dx = -1; dx <= 1; dx++) {
            for (let dz = -1; dz <= 1; dz++) {
                for (const biome of this.chunkBiomes(cx + dx, cz + dz, pipeline, biomeCells)) palette.add(biome);
            }
        }
        return palette;
    }

    /**
     * Keeps each tile's biome palette from the cells it carries, which are every cell of its chunk
     * sampled from the same source {@link chunkBiomes} reads.
     *
     * Read one cell at a time instead, the nine chunks cost a decoration pass 13824 memo lookups,
     * and the cells the direct-mapped memo had lost to collisions over a thousand climate searches.
     */
    private rememberChunkBiomes(
        cx: number,
        cz: number,
        tiles: readonly GenerationRegion[],
        pipeline: SeededPipeline
    ): void {
        // The tiles come in `FEATURE_VIEW_TILES` order around the chunk being decorated.
        for (const [index, [dx, dz]] of FEATURE_VIEW_TILES.entries()) {
            const cells = tiles[index]?.biomeCells();
            const key = this.chunkKey(cx + dx, cz + dz);
            if (cells === undefined || pipeline.chunkBiomes.has(key)) continue;
            pipeline.chunkBiomes.set(key, new Set(cells.palette));
        }
        this.trimCache(pipeline.chunkBiomes);
    }

    /**
     * One chunk's biome palette, kept because each chunk's is read by nine decoration passes. A
     * blended palette depends on the save, so it is not kept.
     */
    private chunkBiomes(
        cx: number,
        cz: number,
        pipeline: SeededPipeline,
        biomeCells: BiomeResolver = pipeline.biomeCells
    ): ReadonlySet<string> {
        const blended = biomeCells !== pipeline.biomeCells;
        const key = this.chunkKey(cx, cz);
        const cached = blended ? undefined : pipeline.chunkBiomes.get(key);
        if (cached !== undefined) {
            pipeline.chunkBiomes.delete(key);
            pipeline.chunkBiomes.set(key, cached);
            return cached;
        }

        const biomes = new Set<string>();
        const bottom = pipeline.dimension.minY >> 2;
        const top = (pipeline.dimension.minY + pipeline.dimension.height - 1) >> 2;
        for (let quartX = cx * 4; quartX < cx * 4 + 4; quartX++) {
            for (let quartZ = cz * 4; quartZ < cz * 4 + 4; quartZ++) {
                for (let quartY = bottom; quartY <= top; quartY++) {
                    biomes.add(biomeCells(quartX, quartY, quartZ));
                }
            }
        }

        if (blended) return biomes;
        pipeline.chunkBiomes.set(key, biomes);
        this.trimCache(pipeline.chunkBiomes);
        return biomes;
    }

    /**
     * Builds the Bedrock chunk from its translated parts, and records the biomes.
     *
     * The sections arrive already translated, by the palette rather than block by block: a region
     * holds its blocks as indices into a palette of a few hundred materials, and a sub chunk holds
     * its own the same way, so the translation is one mapping lookup per material and a reindexing
     * of the buffer. What is left here is wrapping the sections and filing what features attached.
     */
    private toChunk(cx: number, cz: number, parts: MergedChunkParts, pipeline: SeededPipeline): Chunk {
        const chunk = new Chunk(cx, cz, this.buildSubChunks(parts.sections), this.chunkDimensionOf(pipeline));
        // The constructor is a load rather than a write, so nothing has told the chunk it is
        // unsaved. A generated chunk is exactly the thing that has never been written to disk.
        chunk.markChanged();
        if (parts.light !== undefined) chunk.setFirstLight(parts.light);

        this.recordBlockEntities(parts.blockEntities, chunk, pipeline);
        this.recordEntitySpawns(parts.entitySpawns, chunk);
        this.recordFluidTicks(parts.fluidTicks, chunk);
        this.recordBiomes(parts.biomes, chunk);
        return chunk;
    }

    /**
     * A region's center chunk as the parts {@link toChunk} builds from, translated on this thread
     * unless a worker already ran the block pass.
     */
    private partsOf(
        region: GenerationRegion,
        biomes: MergedChunkParts['biomes'],
        pipeline: SeededPipeline,
        sections: readonly BedrockSection[] = buildBedrockSections(this.sectionsInput(region, pipeline)),
        light?: ChunkLight
    ): MergedChunkParts {
        return {
            sections,
            biomes,
            blockEntities: region.centerBlockEntities(),
            entitySpawns: region.centerEntitySpawns(),
            fluidTicks: region.centerFluidTicks(),
            ...(light === undefined ? {} : { light })
        };
    }

    /** Computes a chunk's first light from the Bedrock sections it just finished. */
    private firstLightOf(
        cx: number,
        cz: number,
        region: GenerationRegion,
        sections: readonly BedrockSection[],
        pipeline: SeededPipeline
    ): ChunkLight | undefined {
        const { palette } = region.centerBlockSlots();
        const air = BlockRuntimeIds.getByName('minecraft:air');
        const translation = translatePalette(
            palette,
            (block) => this.bedrockOf(block, pipeline, air),
            air,
            this.light.get(pipeline.dimension.id)
        );
        return lightSections(cx, cz, sections, translation, pipeline.dimension);
    }

    /**
     * The sections as Bedrock sub chunks, one per 16 block slab that holds anything.
     *
     * A slab whose palette never grows past air is left out, the same way a per-block fill never
     * created a sub chunk nothing was written into. An unmapped Java state becomes air for the
     * same reason: the per-block fill skipped the write, and skipping a write leaves air.
     */
    private buildSubChunks(sections: readonly BedrockSection[]): Map<number, SubChunk> {
        const air = BlockRuntimeIds.getByName('minecraft:air');
        const water = BlockRuntimeIds.getByName('minecraft:water');

        const subChunks = new Map<number, SubChunk>();
        for (const { section, blocks, palette, water: waterBlocks } of sections) {
            // Packed where the section was built, so nothing here walks its blocks.
            const storages = new Map([[0, BlockStorage.fromPacked(blocks, Array.from(palette))]]);
            if (waterBlocks !== undefined) storages.set(1, BlockStorage.fromPacked(waterBlocks, [air, water]));
            subChunks.set(section, new SubChunk(storages));
        }

        return subChunks;
    }

    /**
     * One palette entry's Bedrock form: its runtime id, and whether it is waterlogged.
     *
     * A template block arrives as a Bedrock state already, so it skips the mapping. An unmapped
     * Java state becomes air, the same way the per-block fill skipped the write and left air.
     */
    private bedrockOf(
        block: RegionBlock,
        pipeline: SeededPipeline,
        air: number
    ): { readonly runtimeId: number; readonly water: boolean } {
        const runtimeId =
            block.bedrock === undefined
                ? pipeline.translator.runtimeIdOf(block.java.name, block.java.properties)
                : pipeline.translator.bedrockRuntimeIdOf(block.bedrock.name, block.bedrock.states);
        return {
            runtimeId: runtimeId === UNKNOWN_RUNTIME_ID ? air : runtimeId,
            // Bedrock keeps water from waterlogged Java states in storage layer 1.
            water: block.java.name !== 'minecraft:water' && pipeline.oracle.fluid(block.java) === 'water'
        };
    }

    /**
     * What the block pass reads: the center chunk's palette slots, and each slot's runtime id.
     *
     * The translation of a slot is a table lookup on this thread, a few dozen per chunk.
     *
     * @param copy - Whether the slots must be this call's own, because they are about to be moved
     * to a worker and the region may still be using them.
     */
    private sectionsInput(region: GenerationRegion, pipeline: SeededPipeline, copy = false): BedrockSectionsInput {
        const { palette, slots, columnTops } = region.centerBlockSlots();
        const air = BlockRuntimeIds.getByName('minecraft:air');
        const runtimeIds = new Int32Array(palette.length);
        const waterSlots = new Uint8Array(palette.length);
        for (let slot = 0; slot < palette.length; slot++) {
            const { runtimeId, water } = this.bedrockOf(palette[slot]!, pipeline, air);
            runtimeIds[slot] = runtimeId;
            waterSlots[slot] = water ? 1 : 0;
        }

        return {
            kind: 'bedrock-sections',
            slots: copy ? slots.slice() : slots,
            columnTops: copy ? columnTops.slice() : columnTops,
            runtimeIds,
            waterSlots,
            air,
            minY: pipeline.dimension.minY,
            height: pipeline.dimension.height
        };
    }

    /**
     * Runs the block pass of a chunk's translation in a generation worker.
     *
     * The pass walks every block of every section, which is the largest piece of a completed
     * chunk's server-thread work. The worker gets the slots and their runtime ids and hands back
     * finished sections, so this thread only wraps them.
     *
     * @returns The sections, or undefined when there is no pool to ask, and the caller builds them
     * here with the same function.
     */
    private async sectionsInWorker(
        cx: number,
        cz: number,
        region: GenerationRegion,
        pipeline: SeededPipeline
    ): Promise<readonly BedrockSection[] | undefined> {
        const pool = this.stagePool;
        if (pool === undefined) return undefined;

        const input = this.sectionsInput(region, pipeline, true);
        let result;
        try {
            result = await pool.run(
                { status: 'full', chunkX: cx, chunkZ: cz, dimension: pipeline.dimension.bedrockId, input },
                this.urgencyOf(pipeline, cx, cz)
            );
        } catch (error: unknown) {
            if (this.stopped) throw new GenerationStopped(cx, cz);
            // A pool that cannot do the block pass is not a reason to lose the chunk.
            if (this.abandonStagePool(error)) return undefined;
            throw error;
        }

        if (!isBedrockSections(result.payload)) {
            throw new PrismarineGenerationErrors.InvalidBlockPassResult({ cx, cz });
        }
        return result.payload;
    }

    /**
     * Merges a chunk and runs its block pass in a generation worker, in one task.
     *
     * Merged here, a chunk cost this thread a copy of its terrain tile and a walk of every patch,
     * and the merged slots, about 196 KB, then went to a worker for the block pass anyway.
     *
     * @returns The chunk's parts, or undefined when there is no pool to ask or nothing to merge and
     * the caller finishes the chunk here with the same body.
     */
    private async mergeInWorker(
        staged: GenerationChunk,
        pipeline: SeededPipeline
    ): Promise<MergedChunkParts | undefined> {
        const pool = this.stagePool;
        const merge = pool === undefined ? undefined : this.mergeTaskOf(staged, pipeline);
        if (pool === undefined || merge === undefined) return undefined;

        const { chunkX, chunkZ } = staged;
        let result;
        try {
            result = await pool.run(
                { status: 'full', chunkX, chunkZ, dimension: pipeline.dimension.bedrockId, ...merge },
                this.urgencyOf(pipeline, chunkX, chunkZ)
            );
        } catch (error: unknown) {
            if (this.stopped) throw new GenerationStopped(chunkX, chunkZ);
            // A pool that cannot merge is not a reason to lose the chunk.
            if (this.abandonStagePool(error)) return undefined;
            throw error;
        }

        if (!isMergedChunkParts(result.payload)) {
            throw new PrismarineGenerationErrors.InvalidMergeResult({ cx: chunkX, cz: chunkZ });
        }
        return result.payload;
    }

    /**
     * What a merge task carries: the chunk's tile and patches, by name when the pool keeps them,
     * and the translation of every block among them.
     *
     * @returns Undefined when `full` gathered nothing, as with decoration off.
     */
    private mergeTaskOf(
        staged: GenerationChunk,
        pipeline: SeededPipeline
    ): Pick<GenerationTask, 'input' | 'keptInput'> | undefined {
        const inputOf = (palettes: readonly (readonly RegionBlock[])[], inboundBeforeOwn: number) => {
            const air = BlockRuntimeIds.getByName('minecraft:air');
            return {
                ...this.taskInput(pipeline),
                kind: 'merged-chunk',
                inboundBeforeOwn,
                translation: translatePalette(
                    palettes.flat(),
                    (block) => this.bedrockOf(block, pipeline, air),
                    air,
                    this.light.get(pipeline.dimension.id)
                )
            } satisfies Omit<MergedChunkTaskInput, 'terrain' | 'own' | 'inbound'>;
        };

        const kept = staged.keptMergeInputs;
        if (kept !== undefined) {
            const { own, inbound, inboundBeforeOwn } = kept;
            const tile = staged.keptTerrain;
            const stages = own === undefined ? [tile, ...inbound] : [tile, own, ...inbound];
            return {
                input: inputOf(
                    stages.map(({ palette }) => palette),
                    inboundBeforeOwn
                ),
                keptInput: {
                    terrain: tile.part,
                    ...(own === undefined ? {} : { own: own.part }),
                    inbound: inbound.map(({ part }) => part)
                }
            };
        }

        const inputs = staged.mergeInputs;
        if (inputs === undefined) return undefined;
        const { own, inbound, inboundBeforeOwn } = inputs;
        const terrain = staged.terrain.workerInput();
        const patches = own === undefined ? inbound : [own, ...inbound];
        return {
            input: {
                ...inputOf(
                    [terrain.palette, ...patches.map((patch) => paletteOfWrites(patch.blocks))],
                    inboundBeforeOwn
                ),
                terrain,
                ...(own === undefined ? {} : { own: packFeaturePatches([own]).payload[0]! }),
                inbound: packFeaturePatches(inbound).payload
            } satisfies MergedChunkTaskInput
        };
    }

    /**
     * The worker half of `mergeInWorker`: the same merge, then the block pass, with the
     * translation the server thread sent standing in for its mapping tables.
     *
     * @param cx - Chunk x.
     * @param cz - Chunk z.
     * @param input - The tile, the patches in merge order, and the translation of their blocks.
     * @returns The sections and what the merge attached to the chunk.
     * @throws RangeError when the merge produced a block the translation does not hold.
     */
    public buildMergedChunk(cx: number, cz: number, input: MergedChunkTaskInput): MergedChunkParts {
        const pipeline = this.pipelineFor(input, BigInt(input.seed));
        const terrain = this.adoptRegion(input.terrain, pipeline);
        const [own] = input.own === undefined ? [] : unpackFeaturePatches([input.own]);
        const final = this.mergeFull(
            cx,
            cz,
            terrain,
            { own, inbound: unpackFeaturePatches(input.inbound), inboundBeforeOwn: input.inboundBeforeOwn },
            pipeline
        );

        const { palette, slots, columnTops } = final.centerBlockSlots();
        const { runtimeIds, waterSlots } = translateSlots(palette, input.translation);
        const sections = buildBedrockSections({
            kind: 'bedrock-sections',
            slots,
            columnTops,
            runtimeIds,
            waterSlots,
            air: input.translation.air,
            minY: pipeline.dimension.minY,
            height: pipeline.dimension.height
        });
        const parts = this.partsOf(final, this.biomesOf(cx, cz, terrain, pipeline), pipeline, sections);
        // The chunk's first light, from the blocks just built, so the server thread adopts it
        // rather than scanning the chunk (#4127).
        const light = lightSections(cx, cz, sections, input.translation, pipeline.dimension);
        return light === undefined ? parts : { ...parts, light };
    }

    /**
     * Files the block entities the decoration pass attached.
     *
     * A chest without this is a chest with nothing in it and a spawner without it is an inert
     * block, so a type the rewrite has no Bedrock name for is skipped rather than guessed at.
     */
    private recordBlockEntities(placed: readonly RegionBlockEntity[], chunk: Chunk, pipeline: SeededPipeline): void {
        for (const entry of placed) {
            const blockEntity = createBlockEntity(entry, pipeline.randomState.seed);
            if (blockEntity !== undefined) chunk.setBlockEntity(blockEntity);
        }
    }

    /**
     * Records the entities a feature built its blocks around.
     *
     * The generator has no world to add an entity to, so the chunk carries the request and the
     * world acts on it the first time the chunk is loaded.
     */
    private recordEntitySpawns(requests: readonly RegionEntitySpawn[], chunk: Chunk): void {
        const spawns = chunk.getEntitySpawns();
        for (const requested of requests) {
            const spawn = createEntitySpawn(requested);
            if (spawn !== undefined) spawns.push(spawn);
        }
    }

    /**
     * Hands the chunk the fluid ticks and shape updates generation asked for, once each.
     *
     * Java ticks a post-processing mark when the chunk becomes full and a feature's tick on the
     * world's next tick, so both fire as soon as the chunk is in a world; a mark also asks for
     * the block to be settled against its neighbors. The fill, a carver and a neighbor's patch can
     * mark one position more than once; the world would drop the repeats, and dropping them here
     * keeps the lists the chunk carries short.
     */
    private recordFluidTicks(requested: readonly RegionFluidTick[], chunk: Chunk): void {
        const ticks = chunk.getPendingFluidTicks();
        const shapes = chunk.getPendingShapeUpdates();
        const ticked = new Set<string>();
        const shaped = new Set<string>();
        for (const { x, y, z, postProcess } of requested) {
            const key = `${x},${y},${z}`;
            if (!ticked.has(key)) {
                ticked.add(key);
                ticks.push({ x, y, z, delay: 0 });
            }
            if (postProcess === true && !shaped.has(key)) {
                shaped.add(key);
                shapes.push({ x, y, z });
            }
        }
    }

    /** Samples and packs the Bedrock IDs for one chunk's biome sections. */
    private packBiomeSections(
        cx: number,
        cz: number,
        pipeline: SeededPipeline,
        biomeCells: BiomeResolver = pipeline.biomeCells
    ): PackedBiomeSections {
        const sections = subChunkCount(pipeline.dimension);
        const sampled = new Uint16Array(sections * BIOME_CELLS_PER_SUBCHUNK);
        const uniform = new Uint8Array(sections);
        const offsets = new Uint32Array(sections + 1);
        let packedLength = 0;

        for (let section = 0; section < sections; section++) {
            const sectionMinY = pipeline.dimension.minY + section * 16;
            const sectionStart = section * BIOME_CELLS_PER_SUBCHUNK;
            let first: number | undefined;
            let isUniform = true;

            for (let cellX = 0; cellX < 4; cellX++) {
                for (let cellZ = 0; cellZ < 4; cellZ++) {
                    for (let cellY = 0; cellY < 4; cellY++) {
                        const id = bedrockBiomeIdOf(
                            biomeCells(
                                (cx * 16 + cellX * 4) >> 2,
                                (sectionMinY + cellY * 4) >> 2,
                                (cz * 16 + cellZ * 4) >> 2
                            )
                        );
                        const cell = sectionStart + (cellX * 4 + cellZ) * 4 + cellY;
                        sampled[cell] = id;
                        if (first === undefined) first = id;
                        else if (id !== first) isUniform = false;
                    }
                }
            }

            offsets[section] = packedLength;
            uniform[section] = isUniform ? 1 : 0;
            packedLength += isUniform ? 1 : BLOCKS_PER_SUBCHUNK;
        }
        offsets[sections] = packedLength;

        const ids = new Uint16Array(packedLength);
        for (let section = 0; section < sections; section++) {
            const start = offsets[section]!;
            const cellStart = section * BIOME_CELLS_PER_SUBCHUNK;
            if (uniform[section] === 1) {
                ids[start] = sampled[cellStart]!;
                continue;
            }

            for (let localX = 0; localX < 16; localX++) {
                for (let localZ = 0; localZ < 16; localZ++) {
                    const cell = cellStart + ((localX >> 2) * 4 + (localZ >> 2)) * 4;
                    const target = start + (localX << 8) + (localZ << 4);
                    for (let localY = 0; localY < 16; localY++) {
                        ids[target + localY] = sampled[cell + (localY >> 2)]!;
                    }
                }
            }
        }

        return { ids, offsets };
    }

    /** Returns one compact section from the worker-transfer layout. */
    private biomeSectionOf(
        sections: PackedBiomeSections,
        index: number
    ): number | Uint16Array<ArrayBuffer> | undefined {
        const start = sections.offsets[index];
        const end = sections.offsets[index + 1];
        if (start === undefined || end === undefined) return undefined;
        if (end - start === 1) return sections.ids[start];
        if (end - start === BLOCKS_PER_SUBCHUNK) return sections.ids.subarray(start, end);
        return undefined;
    }

    /**
     * A chunk's biomes, bottom section first, from its terrain tile.
     *
     * The source answers per 4 by 4 by 4 cell, which is how Java stores biomes; Bedrock stores
     * one per block, so each cell fills its 64 blocks. That is the same expansion Geyser does
     * when it translates a Java chunk.
     *
     * A blended tile and a chunk a worker built whole hold their sections. Any other tile carries
     * the cells its terrain pass sampled, and packing reads those: going back to the biome source
     * would search the climate tree again for every cell the memo has evicted since.
     */
    private biomesOf(
        cx: number,
        cz: number,
        tile: GenerationRegion,
        pipeline: SeededPipeline
    ): MergedChunkParts['biomes'] {
        const cells = tile.biomeCells();
        const packed =
            tile.biomeSection(0) !== undefined
                ? undefined
                : this.packBiomeSections(
                      cx,
                      cz,
                      pipeline,
                      cells === undefined ? pipeline.biomeCells : this.cellResolver(cells, pipeline)
                  );

        return Array.from({ length: subChunkCount(pipeline.dimension) }, (_, section) => {
            const ids = packed === undefined ? tile.biomeSection(section) : this.biomeSectionOf(packed, section);
            if (ids === undefined) {
                throw new PrismarineGenerationErrors.MissingSectionBiomes({ cx, cz, section });
            }
            return typeof ids === 'number' ? ids : packBiomePalette(ids);
        });
    }

    /** Files the chunk's biome column. */
    private recordBiomes(sections: MergedChunkParts['biomes'], chunk: Chunk): void {
        // Built apart and handed over, since a chunk hands out its own column read-only.
        const biomes = new ChunkBiomes(chunk.getDimension());
        const floor = minSubChunk(chunk.getDimension());
        for (const [section, ids] of sections.entries()) biomes.setSection(floor + section, ids);
        chunk.setBiomes(biomes);
    }

    /**
     * The type a chunk of the pipeline's dimension is built with.
     *
     * @throws {Error} When no view for the dimension was built on this thread, which is a bug
     *   in this class: a worker hands back a region, never a chunk.
     */
    private chunkDimensionOf(pipeline: SeededPipeline): DimensionType {
        const dimension = this.chunkDimensions.get(pipeline.dimension.id);
        if (dimension === undefined) {
            throw new PrismarineGenerationErrors.DimensionNotLoadedOnThread({ id: pipeline.dimension.id });
        }
        return dimension;
    }

    /** The compiled pipeline for one key and seed, built on first use and kept. */
    private pipelineFor(key: PipelineKey, seed: bigint): SeededPipeline {
        // Whole-chunk task inputs extend PipelineKey with candidates and owner-built structure plans.
        // Keep that request data out of the cached pipeline and its shared-terrain fingerprint.
        const identity = pipelineIdentityOf(key);
        const cacheKey = pipelineCacheKey(identity, seed);
        const cached = this.pipelines.get(cacheKey);
        if (cached) return cached;

        const built = this.buildPipeline(identity, seed);
        this.pipelines.set(cacheKey, built);
        return built;
    }

    /**
     * The parsed biome source for one key, built on first use and kept.
     *
     * @throws When the definition names a `multi_noise` preset the reports do not list, or a
     *   biome source type this server does not build.
     */
    private biomeSourceFor(key: PipelineKey): BiomeSource {
        const cacheKey = biomeSourceCacheKey(key);
        const cached = this.biomeSources.get(cacheKey);
        if (cached) return cached;

        const parsed = parseBiomeSource(
            key.biomeSource,
            this.options.registries.biomeParameters,
            `${key.dimension.id}.biome_source`,
            this.sharedClimateParameters,
            this.options.registries.dataVersion
        );
        this.biomeSources.set(cacheKey, parsed);
        return parsed;
    }

    /** Builds the shared preset set once, after confirming a worker pool can start. */
    private prepareSharedClimateParameters(
        registries: JavaWorldgenRegistries
    ): ReadonlyMap<string, SharedArrayBuffer> | undefined {
        if (this.sharedClimateParameters !== undefined || this.options.shareClimateTables === false) {
            return this.sharedClimateParameters;
        }

        this.sharedClimateParameters = shareClimateTables(registries.biomeParameters);
        return this.sharedClimateParameters;
    }

    /**
     * The parsed noise settings a key names.
     *
     * An inline document arrives with the key, because a worker's registries were bundled when
     * the pool opened and the stem that carries it may have been built since.
     */
    private settingsFor(key: PipelineKey): NoiseGeneratorSettings {
        if (key.inlineNoiseSettings !== undefined && !this.noiseSettingsDocuments.has(key.noiseSettings)) {
            this.noiseSettingsDocuments.set(key.noiseSettings, key.inlineNoiseSettings);
        }
        return this.worldgen.settings(key.noiseSettings);
    }

    private buildPipeline(key: PipelineKey, seed: bigint): SeededPipeline {
        const registries = this.options.registries;
        const dimension = key.dimension;
        const settings = this.settingsFor(key);
        const randomState = new RandomState(this.worldgen, seed, settings);
        const surface = new SurfaceSystem(randomState);
        const climateOf = this.climateLookup();

        const biomeSource = this.biomeSourceFor(key);
        const possibleBiomes = new Set(biomeSource.possibleBiomes());
        const biomeCellMemo = createBiomeCellMemo(biomeSource.resolver(createClimateSampler(randomState)));
        const resolver = biomeCellMemo.resolve;
        const biomes = new BiomeManager(resolver, BiomeManager.obfuscateSeed(seed));
        const carversOf = this.carverLookup();
        const oracle = createJavaBlockOracle(registries.blockTags);
        const level = createNoiseStructureLevel({
            randomState,
            settings,
            minY: dimension.minY,
            height: dimension.height,
            noiseBiome: resolver,
            isSolid: (state) => oracle.isSolid(state),
            isFluid: (state) => oracle.fluid(state) !== 'empty',
            coldEnoughToSnow: (x, y, z) =>
                coldEnoughToSnow(climateOf(resolver(x >> 2, y >> 2, z >> 2)), x, y, z, settings.seaLevel)
        });

        // Skipped outright when nothing will decorate. Building it loads every placed feature
        // the dimension can run, which a terrain worker would pay for and never read.
        const decoration =
            this.options.decorate === false
                ? {
                      featuresByStep: [],
                      biomeDecoration: new Map<string, BiomeDecoration>(),
                      placedFeature: () => undefined
                  }
                : this.buildDecorationPlan(biomeSource);
        const forget = (keys: readonly string[]): void => this.stagePool?.forget(keys);
        const holders = new ChunkHolderMap(
            (chunkX, chunkZ) => new GenerationChunk(chunkX, chunkZ, forget),
            (chunk) => chunk.drop()
        );
        const pipeline: SeededPipeline = {
            key,
            dimension,
            biomeSource,
            randomState,
            settings,
            surface,
            materialRule: this.materialRules.rule(settings.materialRule),
            biomes,
            biomeCells: resolver,
            biomeCellMemo,
            possibleBiomes,
            featuresByStep: decoration.featuresByStep,
            biomeDecoration: decoration.biomeDecoration,
            placedFeature: decoration.placedFeature,
            level,
            ...(this.options.structures === false
                ? {}
                : {
                      structures: new StructureStartSource({
                          seed,
                          registries,
                          level,
                          templates: createStructureTemplateStore(this.options.templates ?? EMPTY_TEMPLATES),
                          isPossibleBiome: (biome) => possibleBiomes.has(biome),
                          builders: this.options.structureBuilders ?? STRUCTURE_BUILDERS,
                          ...(this.options.onStructureStartBuild === undefined
                              ? {}
                              : { onBuildStart: this.options.onStructureStartBuild })
                      })
                  }),
            structurePlanBroker: new StructureStartPlanBroker(),
            carversOf,
            carverStarts: createCarverStarts(seed, carversFromNoiseBiome(resolver, carversOf)),
            climateOf,
            oracle,
            translator: new JavaStateTranslator(),
            holders,
            // The three bodies close over `pipeline`, which is assigned before any of them can
            // run: nothing climbs a rung until `generateChunk` asks the scheduler to.
            scheduler: new GenerationScheduler<GenerationChunk>({
                holders,
                pyramid: generationPyramidFor(this.options.registries.dataVersion),
                tasks: {
                    terrain: (region) => this.runTerrain(region, pipeline),
                    features: (region) => this.runFeatures(region, pipeline),
                    full: (region) => this.runFull(region)
                }
            }),
            retained: new Map(),
            retention: {
                limit: this.options.retainedHolders?.initial ?? RETAINED_HOLDERS,
                max: this.options.retainedHolders?.max ?? MAX_RETAINED_HOLDERS,
                evicted: new Map()
            },
            finished: new Map(),
            chunkBiomes: new Map(),
            completions: new Map(),
            queue: new GenerationQueue(
                this.options.concurrency ??
                    (this.stagePool === undefined ? undefined : this.options.stages?.workers) ??
                    this.pool?.options.workers ??
                    DEFAULT_CONCURRENCY
            )
        };

        // A world asked for after the shutdown began is refused at once rather than generating
        // the first chunk of a dimension nobody will see saved.
        if (this.stopped) pipeline.queue.stop();
        return pipeline;
    }

    /** Reads a biome's `temperature` and `temperature_modifier`, memoized per biome. */
    private climateLookup(): (biome: string) => BiomeClimate {
        const cache = new Map<string, BiomeClimate>();
        const fallback: BiomeClimate = { baseTemperature: 0.5, temperatureModifier: 'none' };

        return (biome) => {
            const cached = cache.get(biome);
            if (cached) return cached;

            const document = this.options.registries.biomes.get(biome);
            const climate = document === undefined ? fallback : parseBiomeClimate(document, biome);
            cache.set(biome, climate);
            return climate;
        };
    }

    /** Reads a biome's `carvers` list, memoized per biome. */
    private carverLookup(): (biome: string) => readonly CarverConfig[] {
        const cache = new Map<string, readonly CarverConfig[]>();

        return (biome) => {
            const cached = cache.get(biome);
            if (cached) return cached;

            const document = this.options.registries.biomes.get(biome);
            const references =
                typeof document === 'object' && document !== null
                    ? identifiersOf((document as { carvers?: unknown }).carvers)
                    : [];

            const configs = references.flatMap((reference) => {
                const raw = this.options.registries.carvers.get(reference);
                return raw === undefined ? [] : [parseCarver(raw, reference, this.options.registries.dataVersion)];
            });

            cache.set(biome, configs);
            return configs;
        };
    }

    /** The placed feature identifiers one biome lists, as eleven lists in Java's step order. */
    private biomeFeatureReferences(biome: string): readonly (readonly string[])[] {
        const document = this.options.registries.biomes.get(biome);
        const steps =
            typeof document === 'object' && document !== null
                ? (document as { features?: unknown }).features
                : undefined;

        return Array.isArray(steps) ? steps.map((entries) => identifiersOf(entries)) : [];
    }

    /**
     * The dimension's feature order and each biome's place in it.
     *
     * Java builds this once per chunk generator and reuses it for every chunk, because a
     * feature's index has to be the same wherever it is placed: the index is half of the
     * feature's seed. {@link sortFeaturesPerStep} is what merges the biomes' disagreeing orders
     * into the one list per step the index counts along.
     */
    private buildDecorationPlan(biomeSource: BiomeSource): {
        readonly featuresByStep: readonly StepFeatures[];
        readonly biomeDecoration: ReadonlyMap<string, BiomeDecoration>;
        readonly placedFeature: (reference: PlacedFeatureReference) => PlacedFeature | undefined;
    } {
        const registries = this.options.registries;
        const loader = new FeatureLoader(
            {
                feature: (id) => registries.features.get(id),
                placedFeature: (id) => registries.placedFeatures.get(id),
                blockStateProvider: (id) => registries.blockStateProviders.get(id)
            },
            registries.dataVersion === undefined ? {} : { dataVersion: registries.dataVersion }
        );

        const byBiome = new Map<string, readonly (readonly string[])[]>();
        for (const biome of biomeSource.possibleBiomes()) {
            byBiome.set(biome, this.biomeFeatureReferences(biome));
        }

        const featuresByStep = sortFeaturesPerStep(byBiome.values()).map((references) => ({
            references,
            features: references.map((reference) => {
                try {
                    return loader.placedFeatureById(reference);
                } catch {
                    // A placed feature this server cannot build keeps its slot rather than
                    // failing the world, because every later feature is seeded by its index.
                    return undefined;
                }
            })
        }));

        const indexOfStep = featuresByStep.map(({ references }) => new Map(references.map((name, at) => [name, at])));

        const biomeDecoration = new Map<string, BiomeDecoration>();
        for (const [biome, steps] of byBiome) {
            const lists = new Set<string>();
            const indicesByStep = featuresByStep.map((_entry, step) => {
                const indices: number[] = [];
                for (const reference of steps[step] ?? []) {
                    lists.add(reference);
                    const index = indexOfStep[step]?.get(reference);
                    if (index !== undefined) indices.push(index);
                }
                return indices;
            });

            biomeDecoration.set(biome, { lists, indicesByStep });
        }

        /** Reads a placed feature; one this server cannot build places nothing, as in a biome's list. */
        const load = (reference: PlacedFeatureReference): PlacedFeature | undefined => {
            try {
                return loader.placedFeature(reference, 'template_pool feature');
            } catch {
                return undefined;
            }
        };
        const loaded = new Map<string, PlacedFeature | undefined>();
        const inline = new WeakMap<object, PlacedFeature | undefined>();
        /** A placed feature named by identifier, or written inline in a template pool. */
        const placedFeature = (reference: PlacedFeatureReference): PlacedFeature | undefined => {
            if (typeof reference === 'string') {
                if (!loaded.has(reference)) loaded.set(reference, load(reference));
                return loaded.get(reference);
            }
            if (!inline.has(reference)) inline.set(reference, load(reference));
            return inline.get(reference);
        };

        return { featuresByStep, biomeDecoration, placedFeature };
    }
}
