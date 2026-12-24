import { createHash } from 'node:crypto';

import { ChunkSampler, RandomState, WorldgenData } from '@jsprismarine/worldgen';
import type { ChunkTerrain, RandomStateOptions } from '@jsprismarine/worldgen';
import { expect, it } from 'vitest';

import { checkAllowList } from './allowlist.ts';
import { FAMILIES } from './families.ts';
import type { JavaColumnRun, JavaDensityVolumeChunk } from './goldens.ts';
import { loadJavaColumns, loadJavaDensityVolumes, loadJavaWorldgenRegistries } from './goldens.ts';
import { PARITY_JAVA_RELEASE } from './javaRelease.ts';
import { describeFamily } from './measure.ts';
import { reportParityProgress } from './progress.ts';
import { REFERENCES } from './references.ts';
import type { ParityTrackerRecord } from './trackerCases.ts';
import { reportParityCases } from './trackerCases.ts';

/**
 * Phase 4's terrain half, as far as the repository's reference data reaches.
 *
 * The exit criterion names a reference region. No capture job generates one yet, so the
 * reference here is the set of whole overworld columns the worldgen oracle dumped out of Java
 * 26.3 at seed 1234, aquifers applied. Each column gives three rows the criterion names: the block at
 * every height, the heightmap value, and the set of block types the column holds, which is its
 * terrain class.
 *
 * Gap ids: `blocks:<x>,<z>` where any height disagrees, `heightmap:<x>,<z>` where the highest
 * non-air block sits elsewhere, and `terrain-class:<x>,<z>` where the column holds a different
 * set of block types.
 */

/** The highest y holding anything but air, or the column floor when the column is empty. */
const heightmapOf = (blocks: readonly string[], minY: number): number => {
    for (let index = blocks.length - 1; index >= 0; index--) {
        if (blocks[index] !== 'minecraft:air') return minY + index;
    }
    return minY;
};

/** Expands the dumped runs back into one block identifier per height. */
const expand = (runs: readonly JavaColumnRun[]): string[] =>
    runs.flatMap((run) => Array.from({ length: run.count }, () => run.block));

/** One column of a chunk the native library filled, from the bottom up. */
const filledColumn = ({ blocks, names }: ChunkTerrain, localX: number, localZ: number, height: number): string[] => {
    const start = (localX * 16 + localZ) * height;
    return Array.from(blocks.subarray(start, start + height), (block) => names[block - 1] ?? 'minecraft:air');
};

/**
 * The Java worldgen registries the oracle copied out of the jar, parsed, with `extra` density
 * functions beside the vanilla ones.
 */
const vanillaWorldgenData = (extra: ReadonlyMap<string, unknown> = new Map()): WorldgenData => {
    const registries = loadJavaWorldgenRegistries();
    const parse = (documents: Record<string, string>): Map<string, unknown> =>
        // The oracle writes each registry document as one line of JSON.
        new Map(Object.entries(documents).map(([id, document]) => [id, JSON.parse(document) as unknown]));
    return new WorldgenData({
        densityFunctions: new Map([...parse(registries.densityFunctions), ...extra]),
        noises: parse(registries.noises),
        noiseSettings: parse(registries.noiseSettings),
        format: registries.dataPackFormat
    });
};

interface TerrainParityCase {
    readonly id: string;
    readonly title: string;
    readonly context: string;
    readonly gaps: string[];
    readonly details: string[];
}

const compareTerrain = (
    options: RandomStateOptions
): {
    gaps: string[];
    columns: number;
    heights: number;
    detail: string[];
    cases: TerrainParityCase[];
} => {
    const vectors = loadJavaColumns();
    const data = vanillaWorldgenData();
    const settings = data.settings(vectors.settings);
    const state = new RandomState(data, BigInt(vectors.seed), settings, options);
    const sampler = new ChunkSampler(state, { chunkX: vectors.chunkX, chunkZ: vectors.chunkZ });
    // The server fills whole chunks this way wherever the library loads, and walks their cells elsewhere.
    const terrain = sampler.fillTerrain(vectors.minY, vectors.height);

    const gaps: string[] = [];
    const detail: string[] = [];
    const cases: TerrainParityCase[] = [];
    let heights = 0;

    for (const column of vectors.columns) {
        const expected = expand(column.runs);
        const found = sampler.column(column.x, column.z).map((entry) => entry.state);
        heights += expected.length;
        const at = `${column.x},${column.z}`;
        const caseGaps: string[] = [];
        const caseDetails: string[] = [];

        if (found.join('\u0000') !== expected.join('\u0000')) {
            const gap = `blocks:${at}`;
            gaps.push(gap);
            caseGaps.push(gap);
            const first = found.findIndex((block, index) => block !== expected[index]);
            const mismatch = `column ${at} first differs at y ${vectors.minY + first}: server ${found[first]}, Java ${expected[first]}`;
            detail.push(mismatch);
            caseDetails.push(mismatch);
        }

        const filled = terrain && filledColumn(terrain, column.x & 15, column.z & 15, vectors.height);
        if (filled !== undefined && filled.join('\u0000') !== expected.join('\u0000')) {
            const gap = `blocks:${at}`;
            gaps.push(gap);
            caseGaps.push(gap);
            const first = filled.findIndex((block, index) => block !== expected[index]);
            const mismatch = `column ${at} of the chunk fill first differs at y ${vectors.minY + first}: server ${filled[first]}, Java ${expected[first]}`;
            detail.push(mismatch);
            caseDetails.push(mismatch);
        }

        const foundHeight = heightmapOf(found, vectors.minY);
        const expectedHeight = heightmapOf(expected, vectors.minY);
        if (foundHeight !== expectedHeight) {
            const gap = `heightmap:${at}`;
            gaps.push(gap);
            caseGaps.push(gap);
            const mismatch = `column ${at} heightmap: server ${foundHeight}, Java ${expectedHeight}`;
            detail.push(mismatch);
            caseDetails.push(mismatch);
        }

        const foundClasses = [...new Set(found)].sort().join(' ');
        const expectedClasses = [...new Set(expected)].sort().join(' ');
        if (foundClasses !== expectedClasses) {
            const gap = `terrain-class:${at}`;
            gaps.push(gap);
            caseGaps.push(gap);
            const mismatch = `column ${at} terrain class: server [${foundClasses}], Java [${expectedClasses}]`;
            detail.push(mismatch);
            caseDetails.push(mismatch);
        }

        cases.push({
            id: at,
            title: `column ${at}`,
            context: `Java terrain blocks · ${expectedClasses}`,
            gaps: caseGaps,
            details: caseDetails
        });
    }

    return { gaps, columns: vectors.columns.length, heights, detail, cases };
};

/** Floats in one 16-block section of a chunk. */
const SECTION_FLOATS = 16 * 16 * 16;

/**
 * Samples `final_density` at every block of one chunk, one block at a time, columns top down, into
 * the layout the oracle hashes: y, then z, then x. This is the path a caller outside the terrain
 * fill takes, and Java's `sampleValue`.
 */
const sampleChunkDensity = (
    data: WorldgenData,
    seed: bigint,
    chunk: JavaDensityVolumeChunk,
    options: RandomStateOptions
): Float32Array => {
    const state = new RandomState(data, seed, data.settings(chunk.settings), options);
    const sample = state.sampler(state.settings.noiseRouter.finalDensity);
    const context = state.createContext();
    const values = new Float32Array(16 * chunk.height * 16);
    for (let z = 0; z < 16; z++) {
        for (let x = 0; x < 16; x++) {
            for (let y = chunk.height - 1; y >= 0; y--) {
                values[(y * 16 + z) * 16 + x] = sample(
                    context,
                    chunk.chunkX * 16 + x,
                    chunk.minY + y,
                    chunk.chunkZ * 16 + z
                );
            }
        }
    }
    return values;
};

/**
 * Samples `final_density` over one chunk the way the terrain fill does: cell by cell, with the
 * interpolation buffers on, so each `interpolated` node fills whole cells. This is the path Java's
 * `doFill` takes through `sampleVolume`.
 */
const fillChunkDensity = (
    data: WorldgenData,
    seed: bigint,
    chunk: JavaDensityVolumeChunk,
    options: RandomStateOptions
): Float32Array => {
    const state = new RandomState(data, seed, data.settings(chunk.settings), options);
    const node = state.settings.noiseRouter.finalDensity;
    const sample = state.sampler(node);
    const cell = state.interpolationCellSizeOf(node) ?? { xz: 1, y: 1 };
    const context = state.createContext();
    context.interpolationBuffersEnabled = true;
    const values = new Float32Array(16 * chunk.height * 16);
    for (let cellZ = 0; cellZ < 16; cellZ += cell.xz) {
        for (let cellX = 0; cellX < 16; cellX += cell.xz) {
            for (let cellY = chunk.height - cell.y; cellY >= 0; cellY -= cell.y) {
                for (let z = cellZ; z < cellZ + cell.xz; z++) {
                    for (let x = cellX; x < cellX + cell.xz; x++) {
                        for (let y = cellY + cell.y - 1; y >= cellY; y--) {
                            values[(y * 16 + z) * 16 + x] = sample(
                                context,
                                chunk.chunkX * 16 + x,
                                chunk.minY + y,
                                chunk.chunkZ * 16 + z
                            );
                        }
                    }
                }
            }
        }
    }
    return values;
};

/** SHA-256 of each section's float bits, little-endian, as the oracle writes them. */
const sectionHashes = (values: Float32Array): string[] => {
    const bytes = new Uint8Array(values.buffer, values.byteOffset, values.byteLength);
    const hashes: string[] = [];
    for (let start = 0; start < values.length; start += SECTION_FLOATS) {
        hashes.push(
            createHash('sha256')
                .update(bytes.subarray(start * 4, (start + SECTION_FLOATS) * 4))
                .digest('hex')
        );
    }
    return hashes;
};

/** The sections where two lists of section hashes disagree. */
const differingSections = (actual: readonly string[], expected: readonly string[]): number[] =>
    actual.flatMap((hash, index) => (hash === expected[index] ? [] : [index]));

/**
 * `final_density` over whole chunks against both of Java's density paths.
 *
 * Gap id `density-volume:<settings>:<x>,<z>` where any section differs from `sampleVolume`, the path
 * `doFill` builds terrain from. A section that differs from `sampleValue`, Java's per-block path,
 * is a regression of what the generator already matches, reported separately.
 */
const compareDensityVolumes = (
    options: RandomStateOptions
): {
    gaps: string[];
    chunks: number;
    sections: number;
    valueRegressions: string[];
    cases: (TerrainParityCase & { sections: number })[];
} => {
    const vectors = loadJavaDensityVolumes();
    const data = vanillaWorldgenData();
    const seed = BigInt(vectors.seed);
    const gaps: string[] = [];
    const valueRegressions: string[] = [];
    const cases: (TerrainParityCase & { sections: number })[] = [];
    let sections = 0;

    for (const chunk of vectors.chunks) {
        const at = `${chunk.settings}:${chunk.chunkX},${chunk.chunkZ}`;
        const perBlock = sectionHashes(sampleChunkDensity(data, seed, chunk, options));
        const filled = sectionHashes(fillChunkDensity(data, seed, chunk, options));
        sections += filled.length;
        const caseGaps: string[] = [];
        const caseDetails: string[] = [];

        const fromValue = differingSections(perBlock, chunk.sampleValue);
        if (fromValue.length > 0) {
            valueRegressions.push(`${at} differs from sampleValue in sections ${fromValue.join(', ')}`);
        }

        const fromVolume = differingSections(filled, chunk.sampleVolume);
        if (fromVolume.length > 0) {
            const gap = `density-volume:${at}`;
            gaps.push(gap);
            caseGaps.push(gap);
            caseDetails.push(
                `sections ${fromVolume.join(', ')} of ${filled.length} differ from sampleVolume in the last bits`
            );
        }

        cases.push({
            id: `density-volume:${at}`,
            title: `final_density over chunk ${chunk.chunkX}, ${chunk.chunkZ} (${chunk.settings})`,
            context: "Java's sampleVolume bits, per 16-block section",
            gaps: caseGaps,
            details: caseDetails,
            sections: filled.length
        });
    }

    return { gaps, chunks: vectors.chunks.length, sections, valueRegressions, cases };
};

/** The release whose code gave {@link DENSITY_SAMPLING_CASES} their expected hashes. */
const DENSITY_SAMPLING_RELEASE = '26.4';

/** The seed and the lowest corner of the 16-block cube the expected hashes were sampled at. */
const DENSITY_SAMPLING_SEED = 1234n;
const DENSITY_SAMPLING_ORIGIN = [48, 32, -80] as const;

/**
 * Data pack density functions over the vanilla `sloped_cheese`, in the `upscale` and
 * `domain_warp` shapes 26.4 added, which the server samples one block at a time, with the fill's
 * own arithmetic during a chunk fill.
 *
 * The hashes come from 26.4's own code at seed 1234 over `minecraft:overworld`: each case was
 * decoded with `DensityFunctions.DIRECT_CODEC` through the vanilla registries, compiled with
 * `RandomState.getSampler`, and read over the cube once through `sampleValue` and once through
 * `sampleVolume`, which runs `PolymorphicUpscaler.doUpscale`. Each hash is FNV-1a over the float
 * bits, x outermost, then z, then y, four bytes low first.
 */
const DENSITY_SAMPLING_CASES: readonly {
    readonly name: string;
    readonly json: unknown;
    readonly value: string;
    readonly volume: string;
}[] = [
    {
        name: 'upscale-linear-y',
        json: {
            type: 'minecraft:upscale',
            input: 'minecraft:overworld/sloped_cheese',
            x: { cell_size: 4, mode: 'interpolate_cubic' },
            y: { cell_size: 8, mode: 'interpolate_linear' },
            z: { cell_size: 4, mode: 'interpolate_cubic' }
        },
        value: '0xac865f2a',
        volume: '0xa3ae976c'
    },
    {
        name: 'upscale-linear-z-over-nearest-y',
        json: {
            type: 'minecraft:upscale',
            input: 'minecraft:overworld/sloped_cheese',
            x: { cell_size: 4, mode: 'interpolate_cubic' },
            y: { cell_size: 4, mode: 'nearest_neighbor' },
            z: { cell_size: 4, mode: 'interpolate_linear' }
        },
        value: '0x1d71c745',
        volume: '0x57e8557d'
    },
    {
        name: 'upscale-weighted-every-axis',
        json: {
            type: 'minecraft:upscale',
            input: 'minecraft:overworld/sloped_cheese',
            x: { cell_size: 3, mode: 'b_spline_cubic' },
            y: { cell_size: 5, mode: 'interpolate_cosine' },
            z: { cell_size: 2, mode: 'nearest_neighbor' }
        },
        value: '0x5fdc0311',
        volume: '0x5fdc0311'
    },
    {
        name: 'upscale-nested',
        json: {
            type: 'minecraft:upscale',
            input: {
                type: 'minecraft:upscale',
                input: 'minecraft:overworld/sloped_cheese',
                x: { cell_size: 3, mode: 'interpolate_linear' },
                y: { cell_size: 5, mode: 'interpolate_linear' },
                z: { cell_size: 3, mode: 'interpolate_linear' }
            },
            x: { cell_size: 2, mode: 'interpolate_cubic' },
            y: { cell_size: 4, mode: 'interpolate_linear' },
            z: { cell_size: 2, mode: 'interpolate_cubic' }
        },
        value: '0xb6951eb9',
        volume: '0xefe9cda4'
    },
    {
        name: 'domain-warp',
        json: {
            type: 'minecraft:domain_warp',
            input: 'minecraft:overworld/sloped_cheese',
            offset_x: { type: 'minecraft:mul', left: 'minecraft:overworld/continents', right: 24 },
            offset_y: 3.5,
            offset_z: { type: 'minecraft:mul', left: 'minecraft:overworld/erosion', right: -24 }
        },
        value: '0xe596a5de',
        volume: '0xe596a5de'
    }
];

/** FNV-1a over the float bits of `sample` across the 16-block cube, in the order the hashes use. */
const cubeHash = (sample: (x: number, y: number, z: number) => number): string => {
    const [originX, originY, originZ] = DENSITY_SAMPLING_ORIGIN;
    const value = new Float32Array(1);
    const bits = new Uint32Array(value.buffer);
    let hash = 0x811c9dc5;
    for (let x = 0; x < 16; x++) {
        for (let z = 0; z < 16; z++) {
            for (let y = 0; y < 16; y++) {
                value[0] = sample(originX + x, originY + y, originZ + z);
                const word = bits[0] ?? 0;
                for (let k = 0; k < 4; k++) hash = Math.imul(hash ^ ((word >>> (8 * k)) & 0xff), 0x01000193);
            }
        }
    }
    return `0x${(hash >>> 0).toString(16).padStart(8, '0')}`;
};

/**
 * Each {@link DENSITY_SAMPLING_CASES} entry against Java's two paths: one block at a time, and
 * with the interpolation buffers on, as the terrain fill samples.
 */
const compareDensitySampling = (options: RandomStateOptions): TerrainParityCase[] => {
    const data = vanillaWorldgenData(
        new Map(DENSITY_SAMPLING_CASES.map(({ name, json }) => [`parity:sampling/${name}`, json]))
    );
    const state = new RandomState(data, DENSITY_SAMPLING_SEED, data.settings('minecraft:overworld'), options);
    return DENSITY_SAMPLING_CASES.map(({ name, value, volume }) => {
        const sample = state.sampler(data.densityFunction(`parity:sampling/${name}`));
        const perBlock = state.createContext();
        const filling = state.createContext();
        filling.interpolationBuffersEnabled = true;
        const foundValue = cubeHash((x, y, z) => sample(perBlock, x, y, z));
        const foundVolume = cubeHash((x, y, z) => sample(filling, x, y, z));
        const details = [
            ...(foundValue === value ? [] : [`sampleValue hash ${foundValue}, Java ${value}`]),
            ...(foundVolume === volume ? [] : [`sampleVolume hash ${foundVolume}, Java ${volume}`])
        ];
        return {
            id: `density-sampling:${name}`,
            title: `${name} over sloped_cheese`,
            context: "Java 26.4's sampleValue and sampleVolume bits over a 16-block cube",
            gaps: details.length === 0 ? [] : [`density-sampling:${name}`],
            details
        };
    });
};

describeFamily(
    FAMILIES.worldgenTerrain,
    [REFERENCES.worldgenRegistries, REFERENCES.worldgenColumns, REFERENCES.worldgenDensityVolumes],
    () => {
        // Noise runs in @jsprismarine/native-worldgen wherever its library loads, and in TypeScript
        // otherwise. The TypeScript run holds the fallback to Java too, so both paths stay exact.
        const closure = compareTerrain({ generatedFunctions: false });
        const generated = compareTerrain({ generatedFunctions: true });
        const typescriptNoise = compareTerrain({ generatedFunctions: false, nativeNoise: false });
        const density = compareDensityVolumes({});
        const typescriptDensity = compareDensityVolumes({ nativeNoise: false });
        const densityGaps = [...new Set([...density.gaps, ...typescriptDensity.gaps])];
        const closureVerdict = checkAllowList(FAMILIES.worldgenTerrain, [...closure.gaps, ...densityGaps]);
        const generatedVerdict = checkAllowList(FAMILIES.worldgenTerrain, [...generated.gaps, ...densityGaps]);
        const typescriptVerdict = checkAllowList(FAMILIES.worldgenTerrain, [...typescriptNoise.gaps, ...densityGaps]);
        const unexpected = new Set([
            ...closureVerdict.unexpected,
            ...generatedVerdict.unexpected,
            ...typescriptVerdict.unexpected
        ]);
        const generatedCases = new Map(generated.cases.map((entry) => [entry.id, entry]));
        const typescriptCases = new Map(typescriptNoise.cases.map((entry) => [entry.id, entry]));
        const typescriptDensityGaps = new Map(typescriptDensity.cases.map((entry) => [entry.id, entry.gaps]));

        reportParityCases(
            FAMILIES.worldgenTerrain,
            import.meta.filename,
            closure.cases
                .map(({ id, title, context, gaps: caseGaps, details }): ParityTrackerRecord => {
                    const generatedCase = generatedCases.get(id);
                    const typescriptCase = typescriptCases.get(id);
                    if (!generatedCase || !typescriptCase)
                        throw new Error(`A parity path omitted terrain column ${id}`);
                    const allGaps = [...new Set([...caseGaps, ...generatedCase.gaps, ...typescriptCase.gaps])];
                    const allDetails = [...new Set([...details, ...generatedCase.details, ...typescriptCase.details])];
                    const disagrees = [generatedCase, typescriptCase].some(
                        (other) =>
                            caseGaps.join('\0') !== other.gaps.join('\0') ||
                            details.join('\0') !== other.details.join('\0')
                    );
                    return {
                        id,
                        title,
                        context,
                        status: disagrees || allGaps.some((gap) => unexpected.has(gap)) ? 'failed' : 'passed',
                        ...(allDetails.length === 0 ? {} : { details: allDetails.join('; ') })
                    };
                })
                .concat(
                    density.cases.map(({ id, title, context, gaps: caseGaps, details }): ParityTrackerRecord => {
                        const typescriptGaps = typescriptDensityGaps.get(id) ?? [];
                        const allGaps = [...new Set([...caseGaps, ...typescriptGaps])];
                        return {
                            id,
                            title,
                            context,
                            status:
                                allGaps.some((gap) => unexpected.has(gap)) ||
                                caseGaps.join('\0') !== typescriptGaps.join('\0')
                                    ? 'failed'
                                    : allGaps.length > 0
                                      ? 'deferred'
                                      : 'passed',
                            ...(details.length === 0 ? {} : { details: details.join('; ') })
                        };
                    })
                )
        );

        it('generates the blocks, heightmap and terrain class Java generates with both density evaluators', () => {
            expect(closureVerdict.unexpected, closure.detail.join('\n')).toEqual([]);
            expect(generatedVerdict.unexpected, generated.detail.join('\n')).toEqual([]);
            expect(generated.gaps).toEqual(closure.gaps);
        });

        it('generates the same terrain with noise in the native library and in TypeScript', () => {
            expect(typescriptVerdict.unexpected, typescriptNoise.detail.join('\n')).toEqual([]);
            expect(typescriptNoise.gaps).toEqual(closure.gaps);
            expect(typescriptDensity.gaps).toEqual(density.gaps);
            expect(typescriptDensity.valueRegressions).toEqual([]);
        });

        it("keeps final_density on Java's per-block path in every section of every captured chunk", () => {
            expect(density.valueRegressions).toEqual([]);
            expect(density.chunks).toBeGreaterThan(0);
            expect(density.sections).toBe(
                loadJavaDensityVolumes().chunks.reduce((total, chunk) => total + chunk.height / 16, 0)
            );
        });

        // The expected hashes are 26.4's, the first release whose format reads these types.
        const sampling =
            PARITY_JAVA_RELEASE === DENSITY_SAMPLING_RELEASE
                ? [compareDensitySampling({}), compareDensitySampling({ nativeNoise: false })]
                : [];
        reportParityCases(
            FAMILIES.worldgenTerrain,
            import.meta.filename,
            (sampling[0] ?? []).map(({ id, title, context, details }, index): ParityTrackerRecord => {
                const allDetails = [...new Set([...details, ...(sampling[1]?.[index]?.details ?? [])])];
                return {
                    id,
                    title,
                    context,
                    status: allDetails.length === 0 ? 'passed' : 'failed',
                    ...(allDetails.length === 0 ? {} : { details: allDetails.join('; ') })
                };
            })
        );

        it.runIf(PARITY_JAVA_RELEASE === DENSITY_SAMPLING_RELEASE)(
            "samples 26.4's upscale and domain_warp shapes as Java does, per block and on the chunk fill",
            () => {
                for (const run of sampling) {
                    expect(run.flatMap((entry) => entry.details)).toEqual([]);
                    expect(run).toHaveLength(DENSITY_SAMPLING_CASES.length);
                }
            }
        );

        it('carries no stale allow-list entry', () => {
            expect(closureVerdict.stale).toEqual([]);
            expect(generatedVerdict.stale).toEqual([]);
            expect(typescriptVerdict.stale).toEqual([]);
        });

        it('covers each whole reference column, floor to sky', () => {
            reportParityProgress(FAMILIES.worldgenTerrain, {
                javaColumns: closure.columns,
                blockPositions: closure.heights
            });
            expect(closure.columns).toBeGreaterThan(0);
            expect(closure.heights).toBe(closure.columns * loadJavaColumns().height);
            expect(generated.columns).toBe(closure.columns);
            expect(generated.heights).toBe(closure.heights);
        });
    }
);
