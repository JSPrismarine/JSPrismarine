/**
 * One arm of the terrain fill benchmark, measured in its own process.
 *
 * `benchmarks/run.mts` bundles this file and spawns it once per arm per round, interleaved, so
 * a load spike lands on both arms rather than on one. Each process reports every timed repetition
 * after the same warmup count; the runner summarizes the pooled samples with a median and range.
 *
 * Arms:
 * - `fill`: the whole fill the generator does, density and aquifer, block by block.
 * - `router`: the same fill after every slot of the noise router has compiled on the state, as
 *   it has in a running server once the surface pass and the biome source have sampled. The
 *   cell count it reports is the one that exposes a sampler sized from the wrong tree.
 * - `density`: the density pass alone, so a change can be charged to one half or the other.
 * - `generated`: the whole fill with the optional JavaScript density compiler enabled.
 */
import type registryVectorsFile from '../vectors/26.4/surface-registries.json';
import { readVectors } from '../vectors/vectors';
import { CHUNK_SIZE, ChunkSampler } from '../src/chunk/ChunkSampler';
import { RandomState } from '../src/RandomState';
import { WorldgenData } from '../src/WorldgenData';
import type { Noise } from '../src/noise/GradientNoise';
import { NoiseStack } from '../src/noise/NoiseStack';

const registryVectors = readVectors<typeof registryVectorsFile>('surface-registries.json');

/** The arms this file knows how to run. */
export type BenchmarkArm = 'density' | 'fill' | 'generated' | 'router' | 'skip';

const ARMS: readonly BenchmarkArm[] = ['fill', 'router', 'density', 'generated', 'skip'];

const CHUNKS = [
    [3, -5],
    [5, -8],
    [7, -11],
    [9, -14]
] as const;

const REPETITIONS = 7;
const WARMUPS = 2;
const SEED = 1234n;

const parseDocuments = (source: Record<string, string>): Map<string, unknown> =>
    new Map(Object.entries(source).map(([id, document]) => [id, JSON.parse(document) as unknown]));

const data = new WorldgenData({
    densityFunctions: parseDocuments(registryVectors.densityFunctions),
    noises: parseDocuments(registryVectors.noises),
    noiseSettings: parseDocuments(registryVectors.noiseSettings),
    format: registryVectors.dataPackFormat
});

const settings = data.settings('minecraft:overworld');
const requested = ARMS.find((arm) => arm === process.argv[2]);
if (!requested) throw new RangeError(`Pass one of ${ARMS.join(', ')}, not ${process.argv[2]}`);
const compilerOptions = requested === 'generated' ? { generatedFunctions: true } : {};
const compileState = new RandomState(data, SEED, settings, compilerOptions);
global.gc?.();
const compileHeapBefore = process.memoryUsage().heapUsed;
const compileStarted = performance.now();
for (const node of Object.values(settings.noiseRouter)) compileState.sampler(node);
const compileMilliseconds = performance.now() - compileStarted;
// Collect temporary compiler objects so this delta approximates retained per-state heap.
global.gc?.();
const compileHeapBytes = process.memoryUsage().heapUsed - compileHeapBefore;
const state = new RandomState(data, SEED, settings, compilerOptions);
const countedState = new RandomState(data, SEED, settings, compilerOptions);
const finalDensity = settings.noiseRouter.finalDensity;
const octaveSamples = { count: 0 };
const instrumentedOctaves = new Set<Noise>();
for (const id of data.noiseIds) {
    const stack = countedState.noise(id);
    if (!(stack instanceof NoiseStack)) continue;
    for (const layer of stack.layers) {
        const octave = layer.noise;
        if (instrumentedOctaves.has(octave)) continue;
        instrumentedOctaves.add(octave);
        const get3 = octave.get3.bind(octave);
        const get2 = octave.get2.bind(octave);
        Object.defineProperty(octave, 'get3', {
            configurable: true,
            value: (x: number, y: number, z: number) => {
                octaveSamples.count++;
                return get3(x, y, z);
            }
        });
        Object.defineProperty(octave, 'get2', {
            configurable: true,
            value: (x: number, z: number) => {
                octaveSamples.count++;
                return get2(x, z);
            }
        });
    }
}
// The density-only arm walks final_density's lattice even though the router arm compiles
// chunk_surface_level, whose 16 by 1 cell size must not change the terrain fill.

/** Walks every block of a chunk the way the generator does, and counts what it placed. */
const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;
const floatBits = new Float32Array(1);
const floatWords = new Uint32Array(floatBits.buffer);

const hashText = (hash: number, text: string): number => {
    let result = hash;
    for (let index = 0; index < text.length; index++) result = Math.imul(result ^ text.charCodeAt(index), FNV_PRIME);
    return Math.imul(result ^ 0xff, FNV_PRIME) >>> 0;
};

const hashWord = (hash: number, word: number): number => Math.imul(hash ^ word, FNV_PRIME) >>> 0;

interface WalkResult {
    readonly count: number;
    readonly digest: number;
}

/** Hashes the block output and counts solids while walking the generated cell buffers. */
const fillChunk = (sampler: ChunkSampler, includeDigest: boolean): WalkResult => {
    let placed = 0;
    let digest = FNV_OFFSET;
    for (let cell = 0; cell < sampler.cellCount; cell++) {
        sampler.forEachCellBlock(cell, (_x, _y, _z, block, scheduleFluidUpdate) => {
            if (includeDigest) digest = hashText(digest, `${block}|${scheduleFluidUpdate ? 1 : 0}`);
            if (block !== 'minecraft:air') placed++;
        });
    }
    return { count: placed, digest };
};

// The interpolation cell the density arm walks, so it crosses a cell boundary as rarely as
// `forEachCellBlock` does. A column walk refetches eight corners every eight blocks and would
// charge the density pass for an order the generator stopped using.
const cell = state.interpolationCellSizeOf(finalDensity) ?? { xz: CHUNK_SIZE, y: settings.noiseSettings.height };

/** Reads the density of every block of a chunk, cell by cell, with no aquifer. */
const fillDensity = (sampler: ChunkSampler, includeDigest: boolean): WalkResult => {
    const { minBlockX, minBlockY, minBlockZ, maxBlockY } = sampler.volume;
    let solid = 0;
    let digest = FNV_OFFSET;
    for (let firstZ = minBlockZ; firstZ < minBlockZ + CHUNK_SIZE; firstZ += cell.xz) {
        for (let firstX = minBlockX; firstX < minBlockX + CHUNK_SIZE; firstX += cell.xz) {
            for (let lastY = maxBlockY; lastY >= minBlockY; lastY -= cell.y) {
                for (let x = firstX; x < firstX + cell.xz; x++) {
                    for (let z = firstZ; z < firstZ + cell.xz; z++) {
                        for (let y = lastY; y > Math.max(minBlockY - 1, lastY - cell.y); y--) {
                            const density = sampler.density(x, y, z);
                            if (includeDigest) {
                                floatBits[0] = density;
                                digest = hashWord(digest, floatWords[0] ?? 0);
                            }
                            if (density > 0) solid++;
                        }
                    }
                }
            }
        }
    }
    return { count: solid, digest };
};

const run = (
    arm: BenchmarkArm
): {
    arm: BenchmarkArm;
    seed: string;
    chunkCoordinates: typeof CHUNKS;
    warmups: number;
    repetitions: number;
    measurementsPerChunk: number[];
    checksum: number;
    digest: string;
    octaveSamplesPerChunk: number;
    cellsPerChunk: number;
    compileMilliseconds: number;
    compileHeapBytes: number;
    generatedFunctionCount: number;
    generatedFunctionBytes: number;
    closureFallbackCount: number;
    skippedCellsPerChunk: number;
    skippedBlocksPerChunk: number;
    densityCallsSkippedPerChunk: number;
    aquiferCallsSkippedPerChunk: number;
} => {
    const walk = arm === 'density' ? fillDensity : fillChunk;
    // Compile every slot in these arms. This matches a running server after the surface pass
    // compiled `chunk_surface_level` and lets the router and skip timings compare directly.
    if (arm === 'router' || arm === 'generated' || arm === 'skip') {
        for (const slot of Object.values(settings.noiseRouter)) state.sampler(slot);
        for (const slot of Object.values(settings.noiseRouter)) countedState.sampler(slot);
    }

    let checksum = 0;
    let digest = FNV_OFFSET;
    let cellsPerChunk = 0;
    let skippedCells = 0;
    let skippedBlocks = 0;
    let densityCallsSkipped = 0;
    let aquiferCallsSkipped = 0;
    const measurementsPerChunk: number[] = [];
    for (let round = 0; round < WARMUPS + REPETITIONS; round++) {
        const started = performance.now();
        for (const [chunkX, chunkZ] of CHUNKS) {
            const sampler = new ChunkSampler(state, { chunkX, chunkZ, skipProvenCells: arm === 'skip' });
            cellsPerChunk = sampler.cellCount;
            const result = walk(sampler, false);
            checksum += result.count;
        }
        const elapsed = (performance.now() - started) / CHUNKS.length;
        if (round >= WARMUPS) measurementsPerChunk.push(elapsed);
    }

    // Keep the digest and octave counter out of the timed passes so instrumentation does not hide
    // the cache's throughput change.
    for (const [chunkX, chunkZ] of CHUNKS) {
        const sampler = new ChunkSampler(countedState, { chunkX, chunkZ, skipProvenCells: arm === 'skip' });
        digest = hashWord(digest, walk(sampler, true).digest);
        const stats = sampler.cellSkipStats;
        skippedCells += stats.cellsSkipped;
        skippedBlocks += stats.blocksSkipped;
        densityCallsSkipped += stats.densityCallsSkipped;
        aquiferCallsSkipped += stats.aquiferCallsSkipped;
    }
    return {
        arm,
        seed: SEED.toString(),
        chunkCoordinates: CHUNKS,
        warmups: WARMUPS,
        repetitions: REPETITIONS,
        measurementsPerChunk,
        checksum,
        digest: digest.toString(16).padStart(8, '0'),
        octaveSamplesPerChunk: octaveSamples.count / CHUNKS.length,
        cellsPerChunk,
        compileMilliseconds,
        compileHeapBytes,
        generatedFunctionCount: compileState.generatedFunctionCount,
        generatedFunctionBytes: compileState.generatedFunctionBytes,
        closureFallbackCount: compileState.closureFallbackCount,
        skippedCellsPerChunk: skippedCells / CHUNKS.length,
        skippedBlocksPerChunk: skippedBlocks / CHUNKS.length,
        densityCallsSkippedPerChunk: densityCallsSkipped / CHUNKS.length,
        aquiferCallsSkippedPerChunk: aquiferCallsSkipped / CHUNKS.length
    };
};

process.stdout.write(`${JSON.stringify(run(requested))}\n`);
