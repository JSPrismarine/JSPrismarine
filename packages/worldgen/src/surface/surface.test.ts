import { beforeAll, describe, expect, it } from 'vitest';

import { reportProgress } from '../../../../.test/reportProgress';
import type biomeVectorsFile from '../../vectors/26.4/biome-points.json';
import { loadVanillaWorldgenData } from '../../vectors/javaWorldgenData';
import type columnVectorsFile from '../../vectors/26.4/surface-columns.json';
import type registryVectorsFile from '../../vectors/26.4/surface-registries.json';
import { readVectors } from '../../vectors/vectors';
import type { BiomeClimate, BiomeClimateLookup } from '../biome/BiomeClimate';
import { parseBiomeClimate } from '../biome/BiomeClimate';
import { BiomeColumns } from '../biome/BiomeColumns';
import { BiomeManager } from '../biome/BiomeManager';
import type { BiomeSource } from '../biome/BiomeSource';
import { MultiNoiseBiomeSource, TheEndBiomeSource } from '../biome/BiomeSource';
import type { ClimateEntry } from '../biome/Climate';
import { ClimateParameterList } from '../biome/Climate';
import { createClimateSampler } from '../biome/ClimateSampler';
import { ChunkSampler } from '../chunk/ChunkSampler';
import { AIR, LAVA, WATER } from '../chunk/FluidPicker';
import { compileOreVeinRule, ORE_VEIN_SEED } from '../chunk/oreVein';
import type { DensitySampler } from '../density/compile';
import { SampleContext } from '../density/SampleContext';
import { nativeWorldgen } from '../noise/nativeNoise';
import type { RandomSource } from '../random/RandomSource';
import { XoroshiroRandomSource } from '../random/XoroshiroRandomSource';
import { RandomState } from '../RandomState';
import { WorldgenData } from '../WorldgenData';
import { MATERIAL_CONDITION_TYPES, MATERIAL_RULE_TYPES, MaterialRuleData } from './MaterialRule';
import type { MaterialConditionNode, MaterialRuleNode } from './MaterialRule';
import { BlockArraySurfaceChunk } from './SurfaceChunk';
import type { SurfaceChunk } from './SurfaceChunk';
import { SurfaceSystem } from './SurfaceSystem';

const biomeVectors = readVectors<typeof biomeVectorsFile>('biome-points.json');
const columnVectors = readVectors<typeof columnVectorsFile>('surface-columns.json');
const registryVectors = readVectors<typeof registryVectorsFile>('surface-registries.json');

const SEED = BigInt(columnVectors.seed);

/** The registry documents the dumper copied out of the jar, each one a compact JSON string. */
const parseDocuments = (source: Record<string, string>): Map<string, unknown> =>
    // Each value is a JSON document the dumper re-serialized onto one line.
    new Map(Object.entries(source).map(([id, document]) => [id, JSON.parse(document) as unknown]));

const worldgenData = new WorldgenData({
    densityFunctions: parseDocuments(registryVectors.densityFunctions),
    noises: parseDocuments(registryVectors.noises),
    noiseSettings: parseDocuments(registryVectors.noiseSettings),
    format: registryVectors.dataPackFormat
});

const materialRuleData = new MaterialRuleData(
    {
        materialRules: parseDocuments(registryVectors.materialRules),
        materialConditions: parseDocuments(registryVectors.materialConditions)
    },
    (reference, path) => {
        if (typeof reference !== 'string') throw new TypeError(`${path}: expected a density function reference`);
        return worldgenData.densityFunction(reference);
    }
);

const biomeClimates = new Map<string, BiomeClimate>(
    Object.entries(registryVectors.biomeClimates).map(([id, document]) => [id, parseBiomeClimate(document, id)])
);
const biomeClimate: BiomeClimateLookup = (biome) => {
    const climate = biomeClimates.get(biome);
    if (!climate) throw new RangeError(`No climate is registered for ${biome}`);
    return climate;
};

/** Reads one packed parameter point out of the biome vector file. */
const unpackPoint = (row: string, biomes: readonly string[]): ClimateEntry<string> => {
    const values = row.split(' ').map(Number);
    const at = (index: number): number => values[index] as number;
    const range = (index: number) => ({ min: at(index), max: at(index + 1) });
    return {
        point: {
            temperature: range(1),
            humidity: range(3),
            continentalness: range(5),
            erosion: range(7),
            depth: range(9),
            weirdness: range(11),
            offset: at(13)
        },
        value: biomes[at(0)] as string
    };
};

/** Rebuilds the biome source the dumper gave each dimension. */
const createBiomeSource = (name: string): BiomeSource => {
    if (name === 'end') return new TheEndBiomeSource();
    const preset = name === 'nether' ? 'minecraft:nether' : 'minecraft:overworld';
    const list = biomeVectors.parameterLists.find((entry) => entry.name === preset);
    if (!list) throw new Error(`the vector file has no ${preset} parameter list`);
    const entries = list.points.map((row) => unpackPoint(row, list.biomes));
    return new MultiNoiseBiomeSource(
        new ClimateParameterList(entries, undefined, { dataVersion: registryVectors.dataVersion })
    );
};

/** Fills one chunk of a dimension from the noise router, which is what the surface pass reads. */
const buildChunk = (settingsId: string, biomeSourceName: string) => {
    const settings = worldgenData.settings(settingsId);
    const randomState = new RandomState(worldgenData, SEED, settings);
    const sampler = new ChunkSampler(randomState, {
        chunkX: columnVectors.chunkX,
        chunkZ: columnVectors.chunkZ
    });
    const grid = sampler.fill();
    return { randomState, settings, grid, biomeSourceName };
};

/** How a run answers and reads, which must not change a block it places. */
interface PassVariant {
    /** Answers the biome conditions of the inner blocks from the biomes of the chunk's own cells. */
    readonly ownCells?: boolean;
    /** Answers biome conditions from a block's eight candidate cells. */
    readonly candidateCells?: boolean;
    /** Hides the chunk's column reads, so the pass reads one block at a time. */
    readonly blockByBlock?: boolean;
    /** Lets the pass run in the native library, which it otherwise lacks the jitter seed for. */
    readonly native?: boolean;
    /** The height the table of biome columns covers, the dimension's by default. */
    readonly tableHeight?: number;
}

const runPass = (
    built: ReturnType<typeof buildChunk>,
    rule: ReturnType<MaterialRuleData['parseRule']>,
    variant: PassVariant = {}
) => {
    const chunk = new BlockArraySurfaceChunk({
        chunkX: columnVectors.chunkX,
        chunkZ: columnVectors.chunkZ,
        minY: built.settings.noiseSettings.minY,
        column: (localX, localZ) => (built.grid[localZ]?.[localX] ?? []).map((block) => block.state)
    });
    const source = createBiomeSource(built.biomeSourceName);
    const resolver = source.resolver(createClimateSampler(built.randomState, new SampleContext()));
    const biomes = new BiomeManager(resolver, BiomeManager.obfuscateSeed(SEED));
    const { minY, height } = built.settings.noiseSettings;
    const biomeColumns = new BiomeColumns({ resolver, minY, height: variant.tableHeight ?? height });
    let lookups = 0;
    let reads = 0;
    // The pass's view of the chunk, which counts single-block reads and offers column reads
    // unless the run asks for the block-by-block fallback.
    const view: SurfaceChunk = {
        chunkX: chunk.chunkX,
        chunkZ: chunk.chunkZ,
        minY: chunk.minY,
        maxY: chunk.maxY,
        getBlock: (x, y, z) => {
            reads++;
            return chunk.getBlock(x, y, z);
        },
        setBlock: (x, y, z, state) => chunk.setBlock(x, y, z, state),
        surfaceHeight: (localX, localZ) => chunk.surfaceHeight(localX, localZ),
        ...(variant.blockByBlock
            ? {}
            : { readColumn: (localX: number, localZ: number, out: string[]) => chunk.readColumn(localX, localZ, out) }),
        ...(variant.native ? { blocks: () => chunk.blocks() } : {})
    };
    const pass = new SurfaceSystem(built.randomState).buildSurface({
        chunk: view,
        rule,
        biomeAt: (x, y, z) => {
            lookups++;
            return biomes.getBiome(x, y, z);
        },
        biomeClimate,
        sampleContext: new SampleContext(),
        ...(variant.ownCells ? { localBiomes: ownCellsBox(built, resolver) } : {}),
        // The candidate-cell runs measure the TypeScript fold, so they keep the pass in TypeScript.
        ...(variant.candidateCells ? { biomeColumns, native: false } : {}),
        ...(variant.native ? { biomeColumns, biomeZoomSeed: biomes.zoomSeed } : {})
    });
    return { chunk, pass, lookups, reads };
};

/**
 * The chunk's own cells and the blocks whose jittered biome lookup reads no other cell: local x
 * and z 2 to 13, and the y whose two candidate cells both lie inside the dimension's cells.
 */
const ownCellsBox = (built: ReturnType<typeof buildChunk>, resolver: (x: number, y: number, z: number) => string) => {
    const { minY, height } = built.settings.noiseSettings;
    const bottomQuart = minY >> 2;
    const topQuart = (minY + height - 1) >> 2;
    const biomes = new Set<string>();
    for (let quartX = columnVectors.chunkX * 4; quartX < columnVectors.chunkX * 4 + 4; quartX++) {
        for (let quartZ = columnVectors.chunkZ * 4; quartZ < columnVectors.chunkZ * 4 + 4; quartZ++) {
            for (let quartY = bottomQuart; quartY <= topQuart; quartY++) biomes.add(resolver(quartX, quartY, quartZ));
        }
    }
    return {
        biomes,
        minX: columnVectors.chunkX * 16 + 2,
        maxX: columnVectors.chunkX * 16 + 13,
        minZ: columnVectors.chunkZ * 16 + 2,
        maxZ: columnVectors.chunkZ * 16 + 13,
        minY: bottomQuart * 4 + 2,
        maxY: topQuart * 4 + 1
    };
};

const runRule = (
    built: ReturnType<typeof buildChunk>,
    rule: ReturnType<MaterialRuleData['parseRule']>,
    native = false
): BlockArraySurfaceChunk => runPass(built, rule, { native }).chunk;

/** Turns a built column into the `"<y> <count> <block>"` runs the vector file holds. */
const runsOf = (chunk: BlockArraySurfaceChunk, blockX: number, blockZ: number): string[] => {
    const runs: string[] = [];
    let runStart = chunk.minY;
    let current = chunk.getBlock(blockX, chunk.minY, blockZ);
    for (let y = chunk.minY + 1; y <= chunk.maxY + 1; y++) {
        const state = y > chunk.maxY ? undefined : chunk.getBlock(blockX, y, blockZ);
        if (state !== current) {
            runs.push(`${runStart} ${y - runStart} ${current}`);
            runStart = y;
            current = state as string;
        }
    }
    return runs;
};

/** Every column of a chunk as runs, which compares two chunks block by block. */
const allRunsOf = (chunk: BlockArraySurfaceChunk): string[][] =>
    Array.from({ length: 16 * 16 }, (_, index) =>
        runsOf(chunk, chunk.chunkX * 16 + (index >> 4), chunk.chunkZ * 16 + (index & 15))
    );

/**
 * These read the pinned Java Edition server jar,
 * which a clean checkout does not have. Everything else in this file reads the
 * committed vectors instead, so the default run stays offline.
 */
describe.skipIf(!loadVanillaWorldgenData())(
    'the committed registry documents against the jar',
    { tags: ['real-data'] },
    () => {
        const vanilla = loadVanillaWorldgenData();
        if (!vanilla) return;

        it('holds the same density functions, noises and noise settings the jar does', () => {
            expect(Object.keys(registryVectors.densityFunctions).sort()).toEqual(
                [...vanilla.data.densityFunctionIds].sort()
            );
            expect(Object.keys(registryVectors.noises).sort()).toEqual([...vanilla.data.noiseIds].sort());
            expect(Object.keys(registryVectors.noiseSettings).sort()).toEqual(
                [...vanilla.data.noiseSettingsIds].sort()
            );
        });
    }
);

describe('the material rule registry', () => {
    it('parses every rule and condition the 26.3 data holds', () => {
        const failures: string[] = [];
        for (const id of materialRuleData.ruleIds) {
            try {
                materialRuleData.rule(id);
            } catch (error) {
                failures.push(`${id}: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        for (const id of materialRuleData.conditionIds) {
            try {
                materialRuleData.condition(id);
            } catch (error) {
                failures.push(`${id}: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        expect(failures).toEqual([]);
        reportProgress(
            `Parsed ${materialRuleData.ruleIds.length} material rules and ${materialRuleData.conditionIds.length} conditions.`
        );
    });

    it('rejects an unknown rule type instead of placing nothing', () => {
        expect(() => materialRuleData.parseRule({ type: 'minecraft:invented' })).toThrow(/unknown material rule type/);
        expect(() => materialRuleData.parseCondition({ type: 'minecraft:invented' })).toThrow(
            /unknown material condition type/
        );
    });

    it('rejects a rule that references itself', () => {
        const looping = new MaterialRuleData(
            {
                materialRules: new Map([
                    ['minecraft:loop', { type: 'minecraft:sequence', sequence: ['minecraft:loop'] }]
                ]),
                materialConditions: new Map()
            },
            () => {
                throw new Error('unused');
            }
        );
        expect(() => looping.rule('minecraft:loop')).toThrow(/references itself/);
    });

    it('covers every type 26.3 registers', () => {
        reportProgress(
            `Material rules expose ${MATERIAL_RULE_TYPES.length} types and material conditions expose ${MATERIAL_CONDITION_TYPES.length} types.`
        );
        const conditionCases = new Set(columnVectors.conditions.map((entry) => entry.name));
        for (const type of MATERIAL_CONDITION_TYPES) {
            expect([...conditionCases].some((name) => name.startsWith(type))).toBe(true);
        }
    });
});

describe('the surface pass over whole columns', () => {
    for (const dimension of columnVectors.dimensions) {
        describe(`${dimension.settings}`, () => {
            let chunk: BlockArraySurfaceChunk;
            let lookups: number;
            let withOwnCells: ReturnType<typeof runPass>;
            let withCandidateCells: ReturnType<typeof runPass>;
            let native: ReturnType<typeof runPass>;
            let shortTable: ReturnType<typeof runPass>;
            let byColumn: ReturnType<typeof runPass>;
            let blockByBlock: ReturnType<typeof runPass>;
            beforeAll(() => {
                const built = buildChunk(dimension.settings, dimension.biomeSource);
                const rule = materialRuleData.rule(dimension.materialRule);
                byColumn = runPass(built, rule);
                ({ chunk, lookups } = byColumn);
                blockByBlock = runPass(built, rule, { blockByBlock: true });
                withOwnCells = runPass(built, rule, { ownCells: true });
                withCandidateCells = runPass(built, rule, { ownCells: true, candidateCells: true });
                native = runPass(built, rule, { native: true });
                shortTable = runPass(built, rule, {
                    native: true,
                    tableHeight: built.settings.noiseSettings.height - 16
                });
            }, 120_000);

            it("places the same blocks when a block's eight candidate cells answer its biome conditions", () => {
                for (const column of dimension.columns.entries) {
                    expect(runsOf(withCandidateCells.chunk, column.x, column.z)).toEqual(column.runs);
                }
                // A block still looks its biome up where its candidate cells disagree, and each
                // column looks up its surface biome once, so the count falls to a quarter or less
                // wherever the rules ask per block.
                const columns = 16 * 16;
                if (withOwnCells.lookups > columns) {
                    expect(withCandidateCells.lookups).toBeLessThan(withOwnCells.lookups / 4);
                } else {
                    expect(withCandidateCells.lookups).toBe(withOwnCells.lookups);
                }
            });

            it("places the same blocks when its own cells answer the inner blocks' biome conditions", () => {
                for (const column of dimension.columns.entries) {
                    expect(runsOf(withOwnCells.chunk, column.x, column.z)).toEqual(column.runs);
                }
                // One lookup a column finds the column's surface biome either way. Where the rules
                // also ask per block, the box answers for 144 of the 256 columns.
                const columns = 16 * 16;
                if (lookups > columns) expect(withOwnCells.lookups).toBeLessThan(lookups / 2);
                else expect(withOwnCells.lookups).toBe(lookups);
            });

            it('places the same blocks reading a chunk without column reads one block at a time', () => {
                for (const column of dimension.columns.entries) {
                    expect(runsOf(blockByBlock.chunk, column.x, column.z)).toEqual(column.runs);
                }
                // Each column's walk reads every block of it at least once; through column reads it
                // reads none, and only the badlands and iceberg extensions still ask per block.
                const blocks = 16 * 16 * (byColumn.chunk.maxY - byColumn.chunk.minY + 1);
                expect(blockByBlock.reads).toBeGreaterThanOrEqual(blocks);
                expect(byColumn.reads).toBeLessThan(blockByBlock.reads / 10);
            });

            it('places the same block as Java in every column through the native pass where the library loads', () => {
                for (const column of dimension.columns.entries) {
                    expect(runsOf(native.chunk, column.x, column.z)).toEqual(column.runs);
                }
                expect(allRunsOf(native.chunk)).toEqual(allRunsOf(chunk));
                // The pass ran in the C wherever the library loads, handing back only the blocks that
                // reach a condition it does not answer.
                expect(native.pass.handedBack !== undefined).toBe(nativeWorldgen() !== undefined);
                expect(native.pass.handedBack ?? 0).toBeLessThan(16 * 16 * 16);
            });

            it('keeps the pass in TypeScript where the biome table ends below the chunk', () => {
                expect(shortTable.pass.handedBack).toBeUndefined();
                for (const column of dimension.columns.entries) {
                    expect(runsOf(shortTable.chunk, column.x, column.z)).toEqual(column.runs);
                }
            });

            it('places the same block as Java in every column, from bedrock to sky', () => {
                for (const column of dimension.columns.entries) {
                    expect({ x: column.x, z: column.z, runs: runsOf(chunk, column.x, column.z) }).toEqual({
                        x: column.x,
                        z: column.z,
                        runs: column.runs
                    });
                }
            });

            it('resolves the same biome as Java at the top of every column', () => {
                const built = buildChunk(dimension.settings, dimension.biomeSource);
                const source = createBiomeSource(dimension.biomeSource);
                const resolver = source.resolver(createClimateSampler(built.randomState, new SampleContext()));
                const biomes = new BiomeManager(resolver, BiomeManager.obfuscateSeed(SEED));
                for (const column of dimension.columns.entries) {
                    const localX = column.x & 15;
                    const localZ = column.z & 15;
                    const height = chunk.surfaceHeight(localX, localZ) + 1;
                    expect(biomes.getBiome(column.x, height, column.z)).toBe(column.biome);
                }
            }, 120_000);
        });
    }
});

describe('one synthetic rule per material condition type', () => {
    let overworld: ReturnType<typeof buildChunk>;
    beforeAll(() => {
        overworld = buildChunk('minecraft:overworld', 'overworld');
    }, 120_000);

    for (const testCase of columnVectors.conditions) {
        const expectJava = (chunk: BlockArraySurfaceChunk): void => {
            const placed = testCase.columns.entries.map((column) => runsOf(chunk, column.x, column.z));
            const java = testCase.columns.entries.map((column) => column.runs);
            expect(placed).toEqual(java);
        };

        it(`places the same blocks as Java for ${testCase.name}`, () => {
            expectJava(runRule(overworld, materialRuleData.parseRule(testCase.rule, testCase.name)));
        }, 120_000);

        it(`places the same blocks as Java for ${testCase.name} through the native pass where the library loads`, () => {
            expectJava(runRule(overworld, materialRuleData.parseRule(testCase.rule, testCase.name), true));
        });
    }
});

describe('a 26.4 material rule that places no block', () => {
    /** The rule from issue #3282: dirt above the preliminary surface, nothing below it. */
    const dirtAboveSurface = {
        type: 'minecraft:condition',
        if_true: { type: 'minecraft:above_preliminary_surface' },
        then_run: { type: 'minecraft:block', result_state: { Name: 'minecraft:dirt' } }
    };
    let built: ReturnType<typeof buildChunk>;
    beforeAll(() => {
        const overworld = buildChunk('minecraft:overworld', 'overworld');
        const settings = { ...overworld.settings, materialRulePlacesSolid: true } as const;
        built = { ...overworld, settings, randomState: new RandomState(worldgenData, SEED, settings) };
    });

    const countBlocks = (chunk: BlockArraySurfaceChunk) => {
        const counts = new Map<string, number>();
        for (let x = 0; x < 16; x++) {
            for (let z = 0; z < 16; z++) {
                const blockX = columnVectors.chunkX * 16 + x;
                const blockZ = columnVectors.chunkZ * 16 + z;
                for (let y = chunk.minY; y <= chunk.maxY; y++) {
                    const state = chunk.getBlock(blockX, y, blockZ);
                    counts.set(state, (counts.get(state) ?? 0) + 1);
                }
            }
        }
        return counts;
    };

    for (const nativePass of [false, true]) {
        it(`leaves air where the rule places nothing${nativePass ? ' through the native pass where the library loads' : ''}`, () => {
            const chunk = runRule(
                built,
                materialRuleData.parseRule(dirtAboveSurface, 'dirt_above_surface'),
                nativePass
            );
            const counts = countBlocks(chunk);
            expect(counts.get('minecraft:stone')).toBeUndefined();
            expect(counts.get('minecraft:dirt')).toBeGreaterThan(0);
            expect(counts.get('minecraft:water')).toBeGreaterThan(0);
        });
    }

    it('keeps the filler block before 26.4, where the settings name it', () => {
        const overworld = buildChunk('minecraft:overworld', 'overworld');
        // The settings of whichever release the vectors come from, as a release before 26.4
        // reads them: stone is their filler and the rule only replaces it.
        const { materialRulePlacesSolid: _placesSolid, ...settings } = overworld.settings;
        const before = { ...overworld, settings, randomState: new RandomState(worldgenData, SEED, settings) };
        const chunk = runRule(before, materialRuleData.parseRule(dirtAboveSurface, 'dirt_above_surface'));
        expect(countBlocks(chunk).get('minecraft:stone')).toBeGreaterThan(0);
    });
});

describe('the material rule at one position, which a carver asks after it opens a cave', () => {
    /**
     * Three outcomes, one per detail of Java's `MaterialSystem.topMaterial`. The outer branch
     * only runs at a floor depth of one, the inner one only above the water line.
     */
    const probe = materialRuleData.parseRule(
        {
            type: 'minecraft:sequence',
            sequence: [
                {
                    type: 'minecraft:condition',
                    if_true: {
                        type: 'minecraft:stone_depth',
                        offset: 0,
                        add_surface_depth: false,
                        secondary_depth_range: 0,
                        surface_type: 'floor'
                    },
                    then_run: {
                        type: 'minecraft:sequence',
                        sequence: [
                            {
                                type: 'minecraft:condition',
                                if_true: {
                                    type: 'minecraft:water',
                                    offset: 0,
                                    surface_depth_multiplier: 0,
                                    add_stone_depth: false
                                },
                                then_run: { type: 'minecraft:block', result_state: 'minecraft:gold_block' }
                            },
                            { type: 'minecraft:block', result_state: 'minecraft:lapis_block' }
                        ]
                    }
                },
                { type: 'minecraft:block', result_state: 'minecraft:diamond_block' }
            ]
        },
        'top material probe'
    );

    /** A column of the vector chunk and a y deep inside its stone, sixty blocks under the floor. */
    const column = columnVectors.dimensions[0]!.columns.entries[0]!;
    const deepY = 0;

    it('pins both stone depth counters to one, whatever the column really looks like', () => {
        const { chunk, pass } = runPass(buildChunk('minecraft:overworld', 'overworld'), probe);

        // The surface pass counts the real depth here and never reaches the outer branch.
        expect(chunk.getBlock(column.x, deepY, column.z)).toBe('minecraft:diamond_block');
        expect(pass.topMaterial(column.x, deepY, column.z, false)).toBe('minecraft:gold_block');
    });

    it('puts the water line one block above the position when the carved block holds fluid', () => {
        const { pass } = runPass(buildChunk('minecraft:overworld', 'overworld'), probe);

        expect(pass.topMaterial(column.x, deepY, column.z, true)).toBe('minecraft:lapis_block');
    });
});

describe('the ore vein rule', () => {
    /** Two chunks of the vector seed that hold an iron vein and a copper vein. */
    const VEIN_CHUNKS = [
        [0, 0],
        [6, 10]
    ] as const;

    it('samples the vein density only in cells that can hold a vein, and places the same blocks', () => {
        const randomState = new RandomState(worldgenData, SEED, worldgenData.settings('minecraft:overworld'));
        const random = randomState.randomFactory(ORE_VEIN_SEED);
        for (const id of ['minecraft:overworld/copper_ore_vein', 'minecraft:overworld/iron_ore_vein']) {
            const node = materialRuleData.rule(id);
            if (node.type !== 'ore_vein') throw new TypeError(`${id} is not an ore_vein rule`);
            const density = node.rule.density;
            const cell = randomState.interpolationCellSizeOf(density);
            if (cell === undefined) throw new TypeError(`${id} has no interpolated density`);

            let densitySamples = 0;
            const compile = (child: typeof density): DensitySampler => {
                const sampler = randomState.sampler(child);
                if (child !== density) return sampler;
                return (context, x, y, z) => {
                    densitySamples++;
                    return sampler(context, x, y, z);
                };
            };
            const everyBlock = compileOreVeinRule(node.rule, compile, random);
            const byCell = compileOreVeinRule(node.rule, compile, random, {
                density: randomState.boundSampler(density),
                cell
            });

            const walk = (place: typeof everyBlock): { placed: string[]; samples: number; blocks: number } => {
                densitySamples = 0;
                const placed: string[] = [];
                let blocks = 0;
                for (const [chunkX, chunkZ] of VEIN_CHUNKS) {
                    const context = new SampleContext();
                    // Columns top down, the order the surface pass asks in.
                    for (let x = chunkX * 16; x < chunkX * 16 + 16; x++) {
                        for (let z = chunkZ * 16; z < chunkZ * 16 + 16; z++) {
                            for (let y = 63; y >= -64; y--) {
                                blocks++;
                                const block = place(context, x, y, z);
                                if (block !== undefined) placed.push(`${x} ${y} ${z} ${block}`);
                            }
                        }
                    }
                }
                return { placed, samples: densitySamples, blocks };
            };

            const expected = walk(everyBlock);
            const actual = walk(byCell);
            expect(expected.placed.length, id).toBeGreaterThan(0);
            expect(actual.placed, id).toEqual(expected.placed);
            expect(expected.samples, id).toBe(expected.blocks);
            expect(actual.samples, id).toBeLessThan(expected.samples / 4);
        }
    });
});

describe('the native pass against the TypeScript one', () => {
    /** A chunk whose iron vein reaches the block right under cells that cannot hold any of it. */
    const CHUNK_X = 0;
    const CHUNK_Z = 1;
    const MIN_Y = -64;
    const HEIGHT = 160;
    /** The biomes of the random chunks. A frozen ocean also grows icebergs after the rules ran. */
    const BIOMES = ['minecraft:plains', 'minecraft:desert', 'minecraft:frozen_ocean', 'minecraft:snowy_slopes'];
    const NOISES = ['minecraft:gravel', 'minecraft:ice', 'minecraft:surface', 'minecraft:surface_swamp'];
    const PLACED = ['minecraft:dirt', 'minecraft:sand', 'minecraft:deepslate', 'minecraft:stone', WATER, AIR];
    const TERRAIN = ['minecraft:stone', 'minecraft:stone', 'minecraft:stone', 'minecraft:granite', AIR, WATER, LAVA];
    const VEINS = ['minecraft:overworld/iron_ore_vein', 'minecraft:overworld/copper_ore_vein'];

    const pick = <T>(random: RandomSource, values: readonly T[]): T => values[random.nextIntBounded(values.length)]!;
    const between = (random: RandomSource, low: number, high: number): number =>
        low + random.nextIntBounded(high - low + 1);

    const randomCondition = (random: RandomSource): MaterialConditionNode => {
        const type = pick(random, MATERIAL_CONDITION_TYPES);
        const surfaceDepthMultiplier = between(random, -2, 2);
        const addStoneDepth = random.nextBoolean();
        const y = between(random, MIN_Y, MIN_Y + HEIGHT);
        switch (type) {
            case 'biome':
                return { type, biomes: BIOMES.filter(() => random.nextBoolean()) };
            case 'noise_threshold': {
                const minThreshold = random.nextDouble() - 0.8;
                const maxThreshold = minThreshold + random.nextDouble();
                return { type, noise: pick(random, NOISES), minThreshold, maxThreshold, is3d: random.nextBoolean() };
            }
            case 'vertical_gradient':
                return {
                    type,
                    randomName: 'minecraft:deepslate',
                    trueAtAndBelow: { type: 'absolute', y },
                    falseAtAndAbove: { type: 'absolute', y: y + between(random, 1, 12) }
                };
            case 'y_above':
                return { type, anchor: { type: 'absolute', y }, surfaceDepthMultiplier, addStoneDepth };
            case 'water':
                return { type, offset: between(random, -8, 2), surfaceDepthMultiplier, addStoneDepth };
            case 'stone_depth':
                return {
                    type,
                    offset: between(random, 0, 6),
                    addSurfaceDepth: random.nextBoolean(),
                    secondaryDepthRange: pick(random, [0, 6, 20]),
                    surfaceType: pick(random, ['floor', 'ceiling'] as const)
                };
            case 'not':
                return { type, invert: randomCondition(random) };
            default:
                return { type };
        }
    };

    const randomRule = (random: RandomSource, depth: number): MaterialRuleNode => {
        const roll = random.nextIntBounded(12);
        if (roll === 0) return { type: 'bandlands' };
        if (roll === 1) return materialRuleData.rule(pick(random, VEINS));
        if (depth === 0 || roll < 4) return { type: 'block', resultState: pick(random, PLACED) };
        if (roll < 9) return randomBranch(random, depth);
        return { type: 'sequence', sequence: [randomBranch(random, depth), randomRule(random, depth - 1)] };
    };

    const randomBranch = (random: RandomSource, depth: number): MaterialRuleNode => ({
        type: 'condition',
        ifTrue: randomCondition(random),
        thenRun: randomRule(random, depth - 1)
    });

    /** Runs of random blocks, whose ends give each column its own depths, ceilings and water. */
    const randomTerrain = (random: RandomSource): string[][] =>
        Array.from({ length: 16 * 16 }, () => {
            const column: string[] = [];
            while (column.length < HEIGHT) {
                const state = pick(random, TERRAIN);
                for (let run = between(random, 1, 24); run > 0 && column.length < HEIGHT; run--) column.push(state);
            }
            return column;
        });

    /** One biome for each block of 2 by 8 by 2 cells, so some lookups have one answer and some a choice. */
    const biomeCell = (x: number, y: number, z: number): string => {
        const hash = Math.imul(x >> 1, 73_856_093) ^ Math.imul(y >> 3, 19_349_663) ^ Math.imul(z >> 1, 83_492_791);
        return BIOMES[(hash >>> 7) % BIOMES.length]!;
    };

    /** The settings before 26.4, whose stone stays where no rule places, or 26.4's, where it turns to air. */
    const randomStateOf = (placesSolid: boolean): RandomState => {
        const { materialRulePlacesSolid: _placesSolid, ...settings } = worldgenData.settings('minecraft:overworld');
        return new RandomState(
            worldgenData,
            SEED,
            placesSolid ? { ...settings, materialRulePlacesSolid: true } : settings
        );
    };

    const chunkOf = (terrain: readonly string[][]): BlockArraySurfaceChunk =>
        new BlockArraySurfaceChunk({
            chunkX: CHUNK_X,
            chunkZ: CHUNK_Z,
            minY: MIN_Y,
            column: (localX, localZ) => terrain[localX * 16 + localZ]!
        });

    const build = (randomState: RandomState, chunk: SurfaceChunk, rule: MaterialRuleNode, native: boolean) => {
        const biomes = new BiomeManager(biomeCell, BiomeManager.obfuscateSeed(SEED));
        return new SurfaceSystem(randomState).buildSurface({
            chunk,
            rule,
            biomeAt: (x, y, z) => biomes.getBiome(x, y, z),
            biomeClimate,
            sampleContext: new SampleContext(),
            biomeColumns: new BiomeColumns({ resolver: biomeCell, minY: MIN_Y, height: HEIGHT }),
            biomeZoomSeed: biomes.zoomSeed,
            native
        });
    };

    /** The blocks a pass replaced, column by column from the bottom up. */
    const replacedIn = (terrain: readonly string[][], chunk: BlockArraySurfaceChunk): [string, string][] => {
        const replaced: [string, string][] = [];
        terrain.forEach((column, index) => {
            for (const [offset, before] of column.entries()) {
                const [x, y, z] = [CHUNK_X * 16 + (index >> 4), MIN_Y + offset, CHUNK_Z * 16 + (index & 15)];
                const state = chunk.getBlock(x, y, z);
                if (state !== before) replaced.push([`${x} ${y} ${z}`, state]);
            }
        });
        return replaced;
    };

    describe.each([
        ['stone the rules replace', false],
        ['a placeholder that turns to air where no rule places', true]
    ] as const)('over %s', (_, placesSolid) => {
        it.each(Array.from({ length: 24 }, (_, seed) => seed))('places the same blocks for random rule %i', (seed) => {
            const random = XoroshiroRandomSource.fromSeed(BigInt(seed));
            const randomState = randomStateOf(placesSolid);
            const terrain = randomTerrain(random);
            const rule: MaterialRuleNode = {
                type: 'sequence',
                sequence: Array.from({ length: 8 }, () => randomBranch(random, 3))
            };
            const inC = chunkOf(terrain);
            const inTypeScript = chunkOf(terrain);
            const pass = build(randomState, inC, rule, true);
            expect(pass.handedBack !== undefined).toBe(nativeWorldgen() !== undefined);
            expect(build(randomState, inTypeScript, rule, false).handedBack).toBeUndefined();
            expect(allRunsOf(inC), JSON.stringify(rule)).toEqual(allRunsOf(inTypeScript));
        });
    });

    it('places the same ore vein blocks down whole columns of stone', () => {
        const terrain = Array.from({ length: 16 * 16 }, () => new Array<string>(HEIGHT).fill('minecraft:stone'));
        const randomState = randomStateOf(false);
        const rule = materialRuleData.rule('minecraft:overworld/iron_ore_vein');
        const inC = chunkOf(terrain);
        const inTypeScript = chunkOf(terrain);
        build(randomState, inC, rule, true);
        build(randomState, inTypeScript, rule, false);
        expect(replacedIn(terrain, inTypeScript).length).toBeGreaterThan(0);
        expect(allRunsOf(inC)).toEqual(allRunsOf(inTypeScript));
    });

    /** Four states by height, over terrain that starts with stone and granite. */
    const layers: MaterialRuleNode = {
        type: 'sequence',
        sequence: [
            [40, 'minecraft:sand'],
            [8, WATER],
            [-20, 'minecraft:dirt']
        ].map(([y, resultState]): MaterialRuleNode => ({
            type: 'condition',
            ifTrue: {
                type: 'y_above',
                anchor: { type: 'absolute', y: Number(y) },
                surfaceDepthMultiplier: 0,
                addStoneDepth: false
            },
            thenRun: { type: 'block', resultState: String(resultState) }
        }))
    };

    it('numbers the states it brings in by where they first stand, column by column from the bottom up', () => {
        const terrain = randomTerrain(XoroshiroRandomSource.fromSeed(1n));
        const chunk = chunkOf(terrain);
        const before = [...chunk.blocks().states()];
        build(randomStateOf(true), chunk, layers, true);
        const placed = replacedIn(terrain, chunk).map(([, state]) => state);
        expect(new Set(placed).size).toBe(4);
        if (nativeWorldgen() === undefined) return;
        expect(chunk.blocks().states()).toEqual([...new Set([...before, ...placed])]);
    });

    it.skipIf(nativeWorldgen() === undefined)(
        'leaves each state the chunk has to see to the chunk, in that order',
        () => {
            const terrain = randomTerrain(XoroshiroRandomSource.fromSeed(2n));
            const chunk = chunkOf(terrain);
            const seen: [string, string][] = [];
            build(
                randomStateOf(true),
                {
                    chunkX: CHUNK_X,
                    chunkZ: CHUNK_Z,
                    minY: chunk.minY,
                    maxY: chunk.maxY,
                    getBlock: (x, y, z) => chunk.getBlock(x, y, z),
                    setBlock: (x, y, z, state) => {
                        seen.push([`${x} ${y} ${z}`, state]);
                        chunk.setBlock(x, y, z, state);
                    },
                    surfaceHeight: (localX, localZ) => chunk.surfaceHeight(localX, localZ),
                    blocks: () => ({ ...chunk.blocks(), replacesSolid: (state) => state !== WATER && state !== AIR })
                },
                layers,
                true
            );
            const replaced = replacedIn(terrain, chunk);
            expect(seen).toEqual(replaced.filter(([, state]) => state === WATER || state === AIR));
            expect(seen.length).toBeGreaterThan(0);
            expect(seen.length).toBeLessThan(replaced.length);
        }
    );
});
