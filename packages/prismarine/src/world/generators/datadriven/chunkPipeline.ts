/**
 * The worker pipeline for this generator's terrain, feature, and legacy whole-chunk tasks.
 *
 * The module `GenerationPool` imports. It builds one `DataDrivenGenerator` per worker and can
 * answer independent `terrain` and `features` status tasks. The legacy `full` task remains for
 * `ShardedGenerationPool` callers.
 *
 * This exists because of where the time goes. Measured over a contiguous block of overworld
 * chunks, `terrain` is 71 of the 239 milliseconds a chunk costs and the decoration pass is most
 * of the rest. Shared status workers keep neighborhood deduplication in the main scheduler
 * while running both expensive status bodies in parallel.
 *
 * It works because the decoration pass in this server is already pure. Java writes a feature
 * through into its neighbors, which is why Java keeps `features` on one executor; here it runs
 * over a private view and returns patches, so two of them cannot race and a chunk's contents
 * are a function of the seed and the position alone. That is also what lets the pool route by
 * region without the answer depending on which worker a chunk landed on.
 *
 * What stays on the main thread is the Bedrock translation, which reads this server's
 * Java-to-Bedrock tables. It is a palette lookup and a reindex rather than a per-block walk,
 * and keeping it in one place is what keeps one set of tables. A staged chunk's merge and block
 * pass still run here: the main thread translates every block the merge can produce and sends
 * that table with the task.
 *
 * The registries arrive as one `SharedArrayBuffer` of UTF-8 JSON, which gets eight workers to
 * parsed registries in 75 ms against 540 reading the 1514 files each.
 */
import { buildBedrockSections, isBedrockSectionsInput, sectionBuffers } from './bedrockSections';
import { chunkLightBuffers } from '@jsprismarine/lighting/firstLight';
import type { GenerationResult, GenerationTask, WorkerPipeline } from '@jsprismarine/chunkgen';
import type { ReusableInput } from '@jsprismarine/chunkgen/reusableInput';

import type { PipelineKey, TerrainTaskInput } from './DataDrivenGenerator';
import { DataDrivenGenerator, isPersistentTerrainCacheRequest, isPipelineKey } from './DataDrivenGenerator';
import type { StructureStartCandidate, StructureStartPlanEntry } from './javaStructureStarts';
import { findJavaTemplateSource } from './javaStructureTemplates';
import { cacheRoot } from './javaWorldgenSources';
import { readRegistryBundle } from './registryBundle';
import { nativeWorldgen } from '@jsprismarine/worldgen/noise/nativeNoise';
import { isOptionalFluidTickList } from './GenerationRegion';
import type { GenerationRegionPayload } from './GenerationRegion';
import { SharedTerrainTileStore } from './SharedTerrainTileStore';
import type { OldChunkRecord } from './javaBlending';
import { hasValidBlending } from './javaBlending';
import type { PackedRegionChunkPatch } from './featurePatchWire';
import { isPackedPatch, packFeaturePatches } from './featurePatchWire';
import type { PaletteTranslation, WorkerLightTable } from './mergedChunk';
import { isPaletteTranslation, isWorkerLightTable, workerGeneratorLightOf } from './mergedChunk';
import { PrismarineGenerationErrors } from '@jsprismarine/errors/prismarine/generation';

/**
 * What a worker is handed once, to build its generator from.
 *
 * Nothing here names a dimension or its settings. Those travel with every task as a
 * {@link PipelineKey}, which is what lets one pool serve every dimension of a server.
 */
export interface ChunkPipelineSetup {
    /** The registries as bytes, shared rather than copied to each worker. */
    readonly registryBundle: SharedArrayBuffer;
    /** Prebuilt read-only climate trees, keyed by biome-source preset. */
    readonly sharedClimateParameters?: ReadonlyMap<string, SharedArrayBuffer>;
    /** Whether the carvers run, which is part of Java's `terrain` status. */
    readonly carve?: boolean;
    /** Whether the decoration pass includes structure placement. Defaults to true. */
    readonly structures?: boolean;
    /** Whether to load the standard Java jar templates. Defaults to true for whole chunks. */
    readonly javaTemplates?: boolean;
    /** Shared immutable terrain tiles, when the parent opted into the bounded cache. */
    readonly sharedTerrainTileStoreBuffer?: SharedArrayBuffer;
    /** Registry identity computed once by the parent and included in tile keys. */
    readonly sharedTerrainRegistryFingerprint?: string;
    /** Optional counter for measuring actual terrain tile builds across workers. */
    readonly terrainTileBuildStats?: SharedArrayBuffer;
    /** Where the workers count what the persistent terrain cache holds, when the parent has one. */
    readonly terrainCacheHeld?: SharedArrayBuffer;
}

/**
 * What every chunk task carries: the key the worker compiles its pipeline from and the seed, as
 * a string because a bigint does not clone.
 *
 * The key's dimension is the bounds and ids record, not the whole type, so a task clones a
 * few numbers rather than the Java definition behind the dimension.
 */
export interface ChunkTaskInput extends PipelineKey {
    /** The world seed as a decimal string, because a `bigint` does not survive every clone. */
    readonly seed: string;
    /**
     * Block-light properties for the dimension, when the world supplied them.
     *
     * The server wraps the table so a generation host keeps it after the first task. A worker
     * always receives the table itself.
     */
    readonly light?: WorkerLightTable | ReusableInput;
}

/** Candidates a stable owner shard should build before a chunk task begins. */
export interface StructureStartTaskInput extends ChunkTaskInput {
    readonly candidates: readonly StructureStartCandidate[];
}

/** A whole-chunk task may carry cloneable plans made by stable owner shards. */
export interface FullChunkTaskInput extends ChunkTaskInput {
    readonly structureStartPlans?: readonly StructureStartPlanEntry[];
}

/** What a `features` task carries besides its key and seed: the nine immutable terrain tiles it reads. */
export interface FeatureTaskInput extends ChunkTaskInput {
    /** Terrain payloads in the feature view's row-major offset order. */
    readonly terrain: readonly GenerationRegionPayload[];
    /** The old chunks within the blender's reach of the view, when the save holds any. */
    readonly blending?: readonly OldChunkRecord[];
    /**
     * Every structure start candidate whose pieces could reach the chunk, laid out by the thread
     * that owns the starts, so the worker places pieces without assembling the structures again.
     */
    readonly structureStartPlans?: readonly StructureStartPlanEntry[];
}

/**
 * What a merged `full` task carries: the chunk's terrain tile, its own feature writes and the
 * eight inbound patches in merge order, and the Bedrock form of every block among them.
 */
export interface MergedChunkTaskInput extends ChunkTaskInput {
    readonly kind: 'merged-chunk';
    readonly terrain: GenerationRegionPayload;
    /** The chunk's own feature writes, absent when its pass wrote nothing into itself. */
    readonly own?: PackedRegionChunkPatch;
    /** The patches its neighbors' passes wrote into it, in `FEATURE_PATCH_ORDER`. */
    readonly inbound: readonly PackedRegionChunkPatch[];
    /** How many of {@link inbound} go in before {@link own}; see `MergeInputs.inboundBeforeOwn`. */
    readonly inboundBeforeOwn: number;
    readonly translation: PaletteTranslation;
}

/** Raised when the pool hands a worker a task it has no body for. */
export class UnsupportedChunkStatusError extends PrismarineGenerationErrors.UnsupportedChunkStatus {
    public override name = 'UnsupportedChunkStatusError';

    public constructor(status: string) {
        super({ status });
    }
}

/** Whether a value is the setup the pool was built with, checked at the thread boundary. */
const isSharedClimateParameters = (value: unknown): value is ReadonlyMap<string, SharedArrayBuffer> =>
    value instanceof Map &&
    [...value].every(([id, table]) => typeof id === 'string' && table instanceof SharedArrayBuffer);

const isSetup = (value: unknown): value is ChunkPipelineSetup =>
    typeof value === 'object' &&
    value !== null &&
    'registryBundle' in value &&
    value.registryBundle instanceof SharedArrayBuffer &&
    (!('sharedClimateParameters' in value) || isSharedClimateParameters(value.sharedClimateParameters)) &&
    (!('sharedTerrainTileStoreBuffer' in value) || value.sharedTerrainTileStoreBuffer instanceof SharedArrayBuffer) &&
    (!('sharedTerrainRegistryFingerprint' in value) || typeof value.sharedTerrainRegistryFingerprint === 'string') &&
    (!('terrainTileBuildStats' in value) || value.terrainTileBuildStats instanceof SharedArrayBuffer) &&
    (!('terrainCacheHeld' in value) || value.terrainCacheHeld instanceof SharedArrayBuffer) &&
    'sharedTerrainTileStoreBuffer' in value === 'sharedTerrainRegistryFingerprint' in value;

/** Whether a task's input is a chunk task's, checked at the same boundary. */
const isChunkInput = (value: unknown): value is ChunkTaskInput =>
    isPipelineKey(value) &&
    'seed' in value &&
    typeof value.seed === 'string' &&
    (!('light' in value) || isWorkerLightTable(value.light));

const isStructureStartCandidate = (value: unknown): value is StructureStartCandidate =>
    typeof value === 'object' &&
    value !== null &&
    'set' in value &&
    typeof value.set === 'string' &&
    'chunkX' in value &&
    typeof value.chunkX === 'number' &&
    'chunkZ' in value &&
    typeof value.chunkZ === 'number';

const isStructureStartPlanEntry = (value: unknown): value is StructureStartPlanEntry => {
    if (
        typeof value !== 'object' ||
        value === null ||
        !('set' in value) ||
        typeof value.set !== 'string' ||
        !('chunkX' in value) ||
        typeof value.chunkX !== 'number' ||
        !('chunkZ' in value) ||
        typeof value.chunkZ !== 'number' ||
        !('start' in value)
    ) {
        return false;
    }
    if (value.start === null) return true;

    return (
        typeof value.start === 'object' &&
        value.start !== null &&
        'structure' in value.start &&
        typeof value.start.structure === 'string' &&
        'set' in value.start &&
        typeof value.start.set === 'string' &&
        'chunkX' in value.start &&
        typeof value.start.chunkX === 'number' &&
        'chunkZ' in value.start &&
        typeof value.start.chunkZ === 'number' &&
        'pieces' in value.start &&
        Array.isArray(value.start.pieces) &&
        value.start.pieces.every(
            (piece) =>
                typeof piece === 'object' &&
                piece !== null &&
                'type' in piece &&
                typeof piece.type === 'string' &&
                'data' in piece
        )
    );
};

const isStructureStartPlanEntries = (value: unknown): value is readonly StructureStartPlanEntry[] =>
    Array.isArray(value) && value.every(isStructureStartPlanEntry);

const isStructureStartTaskInput = (value: unknown): value is StructureStartTaskInput =>
    isChunkInput(value) &&
    'candidates' in value &&
    Array.isArray(value.candidates) &&
    value.candidates.every(isStructureStartCandidate);

const isFullChunkInput = (value: unknown): value is FullChunkTaskInput =>
    isChunkInput(value) &&
    (!('structureStartPlans' in value) || isStructureStartPlanEntries(value.structureStartPlans));

/** Whether a task carries structure inputs along with its key and seed. */
const isTerrainInput = (value: unknown): value is TerrainTaskInput =>
    isChunkInput(value) &&
    'beard' in value &&
    Array.isArray(value.beard) &&
    'junctions' in value &&
    Array.isArray(value.junctions) &&
    hasValidBlending(value) &&
    (!('persistentCache' in value) || isPersistentTerrainCacheRequest(value.persistentCache));

/** Whether a cloned input has the bytes and collections a region needs to be adopted. */
const isRegionPayload = (value: unknown): value is GenerationRegionPayload =>
    typeof value === 'object' &&
    value !== null &&
    'chunkX' in value &&
    typeof value.chunkX === 'number' &&
    'chunkZ' in value &&
    typeof value.chunkZ === 'number' &&
    'minY' in value &&
    typeof value.minY === 'number' &&
    'height' in value &&
    typeof value.height === 'number' &&
    'radius' in value &&
    typeof value.radius === 'number' &&
    'palette' in value &&
    Array.isArray(value.palette) &&
    'states' in value &&
    (value.states instanceof SharedArrayBuffer || value.states instanceof ArrayBuffer) &&
    'highest' in value &&
    value.highest instanceof ArrayBuffer &&
    (!('frozenSurface' in value) || value.frozenSurface === undefined || value.frozenSurface instanceof ArrayBuffer) &&
    (!('biomeSections' in value) || value.biomeSections === undefined || value.biomeSections instanceof ArrayBuffer) &&
    (!('biomeSectionOffsets' in value) ||
        value.biomeSectionOffsets === undefined ||
        value.biomeSectionOffsets instanceof ArrayBuffer) &&
    ('biomeSections' in value && value.biomeSections !== undefined) ===
        ('biomeSectionOffsets' in value && value.biomeSectionOffsets !== undefined) &&
    'blockEntities' in value &&
    Array.isArray(value.blockEntities) &&
    'entitySpawns' in value &&
    Array.isArray(value.entitySpawns) &&
    isOptionalFluidTickList('fluidTicks' in value ? value.fluidTicks : undefined);

/** Whether a value carries a merge's tile, patches and translation along with its key and seed. */
const isMergedChunkInput = (value: unknown): value is MergedChunkTaskInput =>
    isChunkInput(value) &&
    'kind' in value &&
    value.kind === 'merged-chunk' &&
    'terrain' in value &&
    isRegionPayload(value.terrain) &&
    (!('own' in value) || isPackedPatch(value.own)) &&
    'inbound' in value &&
    Array.isArray(value.inbound) &&
    value.inbound.every(isPackedPatch) &&
    'inboundBeforeOwn' in value &&
    typeof value.inboundBeforeOwn === 'number' &&
    'translation' in value &&
    isPaletteTranslation(value.translation);

/** Whether a value carries nine valid terrain tiles along with its key and seed. */
const isFeatureInput = (value: unknown): value is FeatureTaskInput =>
    isChunkInput(value) &&
    'terrain' in value &&
    Array.isArray(value.terrain) &&
    value.terrain.length === 9 &&
    value.terrain.every(isRegionPayload) &&
    hasValidBlending(value) &&
    (!('structureStartPlans' in value) || isStructureStartPlanEntries(value.structureStartPlans));

/**
 * Builds this worker's generator.
 *
 * Called once per worker. Everything expensive lives here: parsing the shared registries, the
 * density graph and the structure template store. The 7594-entry climate biome source and the
 * noise tables follow with the first task of each key and seed.
 *
 * @param setup - What the pool was built with.
 * @returns The pipeline the pool drives.
 * @throws TypeError when the setup is not a generation pipeline's.
 */
export const createGenerationPipeline = (setup: unknown): WorkerPipeline => {
    if (!isSetup(setup)) throw new PrismarineGenerationErrors.WorkerWithoutRegistryBundle();

    const registries = readRegistryBundle(setup.registryBundle, setup.sharedClimateParameters);
    /** The revision of the light table this worker last installed, by dimension. */
    const installedLight = new Map<string, number>();
    const generator = new DataDrivenGenerator({
        registries,
        ...(setup.sharedClimateParameters === undefined
            ? {}
            : { sharedClimateParameters: setup.sharedClimateParameters }),
        ...(setup.carve === undefined ? {} : { carve: setup.carve }),
        ...(setup.structures === undefined ? {} : { structures: setup.structures }),
        ...(setup.sharedTerrainTileStoreBuffer === undefined
            ? {}
            : {
                  sharedTerrainTileStore: new SharedTerrainTileStore(setup.sharedTerrainTileStoreBuffer),
                  sharedTerrainRegistryFingerprint: setup.sharedTerrainRegistryFingerprint
              }),
        ...(setup.terrainTileBuildStats === undefined ? {} : { terrainTileBuildStats: setup.terrainTileBuildStats }),
        ...(setup.terrainCacheHeld === undefined ? {} : { terrainCacheHeld: setup.terrainCacheHeld }),
        // Read off disk here rather than carried, because the templates are tens of megabytes
        // of structure NBT and a worker reads them once for the life of the process.
        ...(setup.javaTemplates === false
            ? {}
            : { templates: findJavaTemplateSource(cacheRoot(), registries.processorLists, registries.release) })
    });

    return {
        // Read once the generator is built, which is when the worker's noise first asked for the
        // library; the server benchmark fails a run whose generation fell back to TypeScript.
        nativeKernel: nativeWorldgen() !== undefined,
        async run(task: GenerationTask): Promise<GenerationResult> {
            if (isChunkInput(task.input) && isWorkerLightTable(task.input.light)) {
                const dimensionId = task.input.dimension.id;
                // A worker thread receives a clone of the table on every task, so identity cannot
                // say whether the properties changed. The revision can. A table with no revision
                // rebuilds every task, which is what producers did before the field existed.
                const revision = task.input.light.revision;
                if (revision === undefined || installedLight.get(dimensionId) !== revision) {
                    generator.useLightProperties(dimensionId, workerGeneratorLightOf(task.input.light));
                    if (revision === undefined) installedLight.delete(dimensionId);
                    else installedLight.set(dimensionId, revision);
                }
            }

            if (task.status === 'structure_starts') {
                if (!isStructureStartTaskInput(task.input)) {
                    throw new PrismarineGenerationErrors.IncompleteStructureStartTask({
                        chunkX: task.chunkX,
                        chunkZ: task.chunkZ
                    });
                }

                return {
                    payload: generator.structureStartPlansFor(
                        task.input.candidates,
                        BigInt(task.input.seed),
                        task.input
                    ),
                    transferList: []
                };
            }

            if (task.status === 'terrain') {
                if (!isTerrainInput(task.input)) {
                    throw new PrismarineGenerationErrors.IncompleteTerrainTask({
                        chunkX: task.chunkX,
                        chunkZ: task.chunkZ
                    });
                }

                const tile = await generator.buildTerrainTile(
                    task.chunkX,
                    task.chunkZ,
                    BigInt(task.input.seed),
                    task.input.beard,
                    task.input.junctions,
                    task.input,
                    task.input.blending,
                    task.input.persistentCache
                );
                return { payload: tile.payload, transferList: tile.transferList };
            }

            if (task.status === 'features') {
                if (!isFeatureInput(task.input)) {
                    throw new PrismarineGenerationErrors.IncompleteFeatureTask({
                        chunkX: task.chunkX,
                        chunkZ: task.chunkZ
                    });
                }

                return packFeaturePatches(
                    generator.buildFeatureTile(
                        task.chunkX,
                        task.chunkZ,
                        BigInt(task.input.seed),
                        task.input.terrain,
                        task.input,
                        task.input.blending,
                        task.input.structureStartPlans
                    )
                );
            }

            // The merge and the block pass of a staged chunk, which the server thread used to run
            // apart: it merged, then sent the merged slots here for the block pass.
            if (task.status === 'full' && isMergedChunkInput(task.input)) {
                const parts = generator.buildMergedChunk(task.chunkX, task.chunkZ, task.input);
                return {
                    payload: parts,
                    transferList: [
                        ...sectionBuffers(parts.sections),
                        ...(parts.light === undefined ? [] : chunkLightBuffers(parts.light))
                    ]
                };
            }

            // The block pass of a chunk's translation, which reads no generator state at all.
            if (task.status === 'full' && isBedrockSectionsInput(task.input)) {
                const sections = buildBedrockSections(task.input);
                return { payload: sections, transferList: sectionBuffers(sections) };
            }

            if (task.status === 'full') {
                if (!isFullChunkInput(task.input)) {
                    throw new PrismarineGenerationErrors.IncompleteChunkTask({
                        chunkX: task.chunkX,
                        chunkZ: task.chunkZ
                    });
                }

                const tile = await generator.buildFullTile(
                    task.chunkX,
                    task.chunkZ,
                    BigInt(task.input.seed),
                    task.input,
                    task.input.structureStartPlans
                );
                return { payload: tile.payload, transferList: tile.transferList };
            }

            throw new UnsupportedChunkStatusError(task.status);
        }
    };
};
