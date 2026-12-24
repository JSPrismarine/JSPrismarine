/**
 * Builds the same chunks four ways: on this thread, through the legacy whole-chunk pool, through
 * the shared status pool, and through that pool in a generation host process. Reports whether each
 * worker path matches inline output, entity spawns and fluid ticks included, and that every
 * stage-pool chunk was merged and had its block pass run in a worker.
 *
 * Two dimensions go through each pool at once, the Overworld as the generator's own key and the
 * End through `forStem`, because one pool serves every dimension of a server and a worker that
 * mixed up two keys would show here as an End chunk with Overworld blocks in it.
 *
 * A separate process rather than a test body because of how a worker resolves modules. A
 * worker thread is a second module loader and reads the pipeline off disk through Node's own
 * resolution, so it needs whatever loader the host was started with; vitest's workers are not
 * started with one, and a dev checkout's `@jsprismarine/*` imports have no extensions. Started
 * with `--import tsx`, as `chunkPipeline.test.ts` starts this, the workers inherit it.
 *
 * Prints `ok` and exits 0 when every chunk matched, or the positions that differed and exits 1.
 */
import { HostedGenerationPool } from '@jsprismarine/chunkgen';

import { Dimensions } from '../src/world/DimensionType';
import type { Generator } from '../src/world/Generator';
import type { PipelineKey } from '../src/world/generators/datadriven/DataDrivenGenerator';
import { DataDrivenGenerator, defaultChunkPipeline } from '../src/world/generators/datadriven/DataDrivenGenerator';
import { GenerationRegion } from '../src/world/generators/datadriven/GenerationRegion';
import { StructureStartSource } from '../src/world/generators/datadriven/javaStructureStarts';
import { findJavaTemplateSource } from '../src/world/generators/datadriven/javaStructureTemplates';
import { cacheRoot, findJavaWorldgenSources } from '../src/world/generators/datadriven/javaWorldgenSources';
import { loadJavaWorldgenRegistries } from '../src/world/generators/datadriven/javaWorldgenData';
import type Chunk from '../src/world/chunk/Chunk';

const SEED = 1234n;

/**
 * Chunks from more than one region, so the pool routes them to different workers.
 *
 * Adjacent pairs as well as distant ones: neighbors share the terrain a worker caches, and a
 * fault in that sharing would show as a seam between them rather than in either alone.
 */
const CHUNKS = [
    [0, 0],
    [1, 0],
    [0, 1],
    [9, 9],
    [-5, 3]
] as const;

/** The End's stem, which shares every pool with the Overworld above. */
const END: PipelineKey = {
    noiseSettings: 'minecraft:end',
    biomeSource: { type: 'minecraft:the_end' },
    dimension: Dimensions.TheEnd
};

/** Fewer End chunks than Overworld ones: the point is interleaving, and an End chunk is not cheap either. */
const END_CHUNKS = [
    [0, 0],
    [9, 9]
] as const;

const sources = findJavaWorldgenSources();
if (sources === undefined) {
    process.stderr.write('no Java world generation data\n');
    process.exit(2);
}

/** How many structure starts each generator laid out on this thread, rejected candidates included. */
const startsBuiltHere = new Map<DataDrivenGenerator, number>();

const open = (
    mode: 'inline' | 'chunks' | 'stages' | 'stages-host',
    workers = 3,
    shareClimateTables = true
): DataDrivenGenerator => {
    const registries = loadJavaWorldgenRegistries(sources);

    const generator: DataDrivenGenerator = new DataDrivenGenerator({
        registries,
        templates: findJavaTemplateSource(cacheRoot(), registries.processorLists),
        shareClimateTables,
        onStructureStartBuild: () => startsBuiltHere.set(generator, (startsBuiltHere.get(generator) ?? 0) + 1),
        ...(mode === 'chunks'
            ? {
                  chunks: {
                      pipeline: defaultChunkPipeline(),
                      workers,
                      // Small, so these chunks fall in more than one region and the run covers
                      // a chunk whose neighbors its worker had never seen.
                      regionChunks: 4,
                      onUnavailable: (reason: string) => {
                          process.stderr.write(`the chunk pool refused to start: ${reason}\n`);
                          process.exit(3);
                      }
                  }
              }
            : mode === 'stages' || mode === 'stages-host'
              ? {
                    stages: {
                        pipeline: defaultChunkPipeline(),
                        workers,
                        javaTemplates: true,
                        ...(mode === 'stages-host'
                            ? {
                                  host: 'process' as const,
                                  onHostFallback: (reason: string) => {
                                      process.stderr.write(`the generation host refused to start: ${reason}\n`);
                                      process.exit(3);
                                  }
                              }
                            : {}),
                        onUnavailable: (reason: string) => {
                            process.stderr.write(`the stage pool refused to start: ${reason}\n`);
                            process.exit(3);
                        }
                    }
                }
              : {})
    });
    return generator;
};

/**
 * The blocks, the biomes and the block entities, as the wire carries them, and the entity spawns
 * and fluid ticks the chunk carries into a world.
 */
const built = (chunk: Chunk): string =>
    JSON.stringify({
        wire: chunk.networkSerialize().toString('base64'),
        spawns: chunk.getEntitySpawns(),
        ticks: chunk.getPendingFluidTicks()
    });

/** Merges run on this thread, counted by the one call each merge starts with. */
let mergesHere = 0;
const copyCenterFrom = GenerationRegion.prototype.copyCenterFrom;
GenerationRegion.prototype.copyCenterFrom = function (this: GenerationRegion, source: GenerationRegion): void {
    mergesHere++;
    copyCenterFrom.call(this, source);
};
const mergesBy = new Map<DataDrivenGenerator, number>();

/** Searches on this thread for the structure starts that may reach a chunk. */
let startSearchesHere = 0;
const candidatesForRegion = StructureStartSource.prototype.candidatesForRegion;
StructureStartSource.prototype.candidatesForRegion = function (this: StructureStartSource, ...region) {
    startSearchesHere++;
    return candidatesForRegion.apply(this, region);
};
const startSearchesBy = new Map<DataDrivenGenerator, number>();

const inline = open('inline');
const chunkPool = open('chunks');
const localStagePool = open('stages', 1, false);
const stagePool = open('stages', 3, true);
const hostStagePool = open('stages-host', 3, true);

/** Every chunk of both dimensions, keyed by dimension and position. */
const buildAll = async (generator: DataDrivenGenerator): Promise<Map<string, string>> => {
    const end: Generator = generator.forStem(END);
    const actual = new Map<string, string>();
    await Promise.all([
        ...CHUNKS.map(async ([x, z]) => {
            actual.set(`overworld ${x},${z}`, built(await generator.generateChunk(x, z, SEED)));
        }),
        ...END_CHUNKS.map(async ([x, z]) => {
            actual.set(`end ${x},${z}`, built(await end.generateChunk(x, z, SEED)));
        })
    ]);
    return actual;
};

let chunkDifferences: string[] = [];
let localStageDifferences: string[] = [];
let stageDifferences: string[] = [];
let hostDifferences: string[] = [];
const blockPassProblems: string[] = [];
try {
    const expected = await buildAll(inline);
    mergesBy.set(inline, mergesHere);
    const compare = async (generator: DataDrivenGenerator): Promise<string[]> => {
        const before = mergesHere;
        const searchesBefore = startSearchesHere;
        const actual = await buildAll(generator);
        mergesBy.set(generator, mergesHere - before);
        startSearchesBy.set(generator, startSearchesHere - searchesBefore);
        return [...expected]
            .filter(([position, chunk]) => actual.get(position) !== chunk)
            .map(([position]) => position);
    };

    chunkDifferences = await compare(chunkPool);
    localStageDifferences = await compare(localStagePool);
    stageDifferences = await compare(stagePool);
    hostDifferences = await compare(hostStagePool);

    // Counted, not timed: the host keeps every terrain tile and patch it builds, so no feature or
    // merge task sends one back to it or has it built again.
    const hostPool: unknown = Reflect.get(hostStagePool, 'stagePool');
    if (!(hostPool instanceof HostedGenerationPool)) {
        blockPassProblems.push('the generation host pool is not a hosted pool');
    } else {
        const { values, keys } = hostPool.reusableSentFor('terrain');
        if (values !== 0 || keys !== 0 || hostPool.keptResultsRebuilt !== 0) {
            blockPassProblems.push(
                `the generation host pool sent ${values} tiles, named ${keys} it had been sent and had ` +
                    `${hostPool.keptResultsRebuilt} results built again`
            );
        }
        // A laid-out start goes with the first feature task its pieces reach, and the adjacent
        // chunks here, which its pieces reach too, name it by key.
        const plans = hostPool.reusableSentFor('structureStartPlans');
        if (plans.values === 0 || plans.keys === 0) {
            blockPassProblems.push(
                `the generation host pool sent ${plans.values} structure starts and named ${plans.keys} by key`
            );
        }
    }

    // Counted, not timed: every chunk a stage pool built had its block pass run in a worker, so
    // the server thread walked none of its blocks.
    const chunksPerBuild = CHUNKS.length + END_CHUNKS.length;
    for (const [name, generator] of [
        ['one-worker local-table pool', localStagePool],
        ['three-worker shared-table pool', stagePool],
        ['generation host pool', hostStagePool]
    ] as const) {
        const tasksOf = (status: string) =>
            (generator.generationControl()?.stats().byTask ?? [])
                .filter((entry) => entry.status === status)
                .reduce((total, entry) => total + entry.tasks - entry.failed, 0);
        const blockPasses = tasksOf('full');
        if (blockPasses !== chunksPerBuild) {
            blockPassProblems.push(`${name} ran ${blockPasses} block passes in workers for ${chunksPerBuild} chunks`);
        }
        // And the merge went with it: the server thread merged none of these chunks, where the
        // inline generator merged every one.
        const merges = mergesBy.get(generator) ?? 0;
        if (merges !== 0 || (mergesBy.get(inline) ?? 0) < chunksPerBuild) {
            blockPassProblems.push(
                `${name} merged ${merges} chunks on this thread, inline ${mergesBy.get(inline) ?? 0}`
            );
        }
        // Counted the same way: the workers laid out every structure start, so none stalled
        // the server thread. The inline count shows the chunks reach candidates at all.
        const startsHere = startsBuiltHere.get(generator) ?? 0;
        if (startsHere !== 0 || (startsBuiltHere.get(inline) ?? 0) === 0) {
            blockPassProblems.push(
                `${name} laid out ${startsHere} structure starts on this thread, inline ${startsBuiltHere.get(inline) ?? 0}`
            );
        }
        // A chunk's starts are looked for once, for its terrain, and its feature pass takes them
        // from there.
        const startSearches = startSearchesBy.get(generator) ?? 0;
        if (startSearches !== tasksOf('terrain')) {
            blockPassProblems.push(
                `${name} searched ${startSearches} times for the starts of ${tasksOf('terrain')} terrain tiles`
            );
        }
    }
} finally {
    inline.stopGenerating();
    chunkPool.stopGenerating();
    localStagePool.stopGenerating();
    stagePool.stopGenerating();
    hostStagePool.stopGenerating();
}

if (
    chunkDifferences.length > 0 ||
    localStageDifferences.length > 0 ||
    stageDifferences.length > 0 ||
    hostDifferences.length > 0 ||
    blockPassProblems.length > 0
) {
    if (chunkDifferences.length > 0) process.stderr.write(`whole-chunk pool differs: ${chunkDifferences.join(' ')}\n`);
    if (localStageDifferences.length > 0) {
        process.stderr.write(`one-worker local-table pool differs: ${localStageDifferences.join(' ')}\n`);
    }
    if (stageDifferences.length > 0)
        process.stderr.write(`three-worker shared-table pool differs: ${stageDifferences.join(' ')}\n`);
    if (hostDifferences.length > 0)
        process.stderr.write(`generation host pool differs: ${hostDifferences.join(' ')}\n`);
    for (const problem of blockPassProblems) process.stderr.write(`${problem}\n`);
    process.exit(1);
}

process.stdout.write('ok\n');
process.exit(0);
