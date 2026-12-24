/**
 * The terrain kernel against the cell walk it stands in for, run without the native library: the
 * density closures, the cell program and the aquifer in TypeScript.
 */
import { describe, expect, it } from 'vitest';

import type registryVectorsFile from '../../vectors/26.4/surface-registries.json';
import { readVectors } from '../../vectors/vectors';
import { DensityVolume } from '../density/DensityVolume';
import { SampleContext } from '../density/SampleContext';
import { nativeWorldgen } from '../noise/nativeNoise';
import { LegacyRandomSource } from '../random/LegacyRandomSource';
import { RandomState } from '../RandomState';
import type { AquiferConfig, NoiseGeneratorSettings } from '../settings/NoiseGeneratorSettings';
import { WorldgenData } from '../WorldgenData';
import { CHUNK_SIZE, ChunkSampler } from './ChunkSampler';
import type { ChunkSamplerOptions } from './ChunkSampler';
import { AIR, createGlobalFluidPicker, LAVA, WATER } from './FluidPicker';
import type { ChunkTerrain } from './TerrainKernel';

const registryVectors = readVectors<typeof registryVectorsFile>('surface-registries.json');

const parseDocuments = (source: Record<string, string>): Map<string, unknown> =>
    new Map(Object.entries(source).map(([id, document]) => [id, JSON.parse(document) as unknown]));

const vanillaData = new WorldgenData({
    densityFunctions: parseDocuments(registryVectors.densityFunctions),
    noises: parseDocuments(registryVectors.noises),
    noiseSettings: parseDocuments(registryVectors.noiseSettings),
    format: registryVectors.dataPackFormat
});

/** Whether the library loads here. `JSP_NATIVE_WORLDGEN_REQUIRE=1` makes a missing build fail. */
const available = process.env.JSP_NATIVE_WORLDGEN_REQUIRE === '1' || nativeWorldgen() !== undefined;

/** One chunk's rows from `minY` up, as {@link ChunkTerrain} lays them out. */
interface Terrain {
    readonly names: readonly string[];
    readonly blocks: Uint16Array;
    readonly tops: Int32Array;
    readonly ticks: ArrayLike<number>;
}

/** What the cell walk leaves in a chunk's rows. */
const walkTerrain = (sampler: ChunkSampler, minY: number, height: number): Terrain => {
    const { minBlockX, minBlockZ } = sampler.volume;
    const names: string[] = [];
    const blocks = new Uint16Array(CHUNK_SIZE * CHUNK_SIZE * height);
    const tops = new Int32Array(CHUNK_SIZE * CHUNK_SIZE).fill(minY - 1);
    const ticks: number[] = [];
    for (let cell = 0; cell < sampler.cellCount; cell++) {
        sampler.forEachCellBlock(cell, (x, y, z, name, scheduleFluidUpdate) => {
            if (y < minY || y >= minY + height || name === AIR) return;
            const column = (x - minBlockX) * CHUNK_SIZE + z - minBlockZ;
            const index = column * height + y - minY;
            if (!names.includes(name)) names.push(name);
            blocks[index] = names.indexOf(name) + 1;
            tops[column] = Math.max(tops[column]!, y);
            if (scheduleFluidUpdate) ticks.push(index);
        });
    }
    return { names, blocks, tops, ticks };
};

/** The first few places where two terrains differ, or none. */
const differences = (actual: Terrain | undefined, expected: Terrain): string[] => {
    if (actual === undefined) return ['the kernel gave no terrain'];
    const found: string[] = [];
    const compare = (what: string, left: ArrayLike<unknown>, right: ArrayLike<unknown>): void => {
        if (left.length !== right.length) found.push(`${left.length} ${what} for ${right.length}`);
        for (let index = 0; index < right.length && found.length < 5; index++) {
            if (left[index] !== right[index]) found.push(`${what} ${index}: ${left[index]} for ${right[index]}`);
        }
    };
    compare('names', actual.names, expected.names);
    compare('blocks', actual.blocks, expected.blocks);
    compare('tops', actual.tops, expected.tops);
    compare('ticks', actual.ticks, expected.ticks);
    return found;
};

/** What the test dimensions differ in, over the defaults of {@link dimensionOf}. */
interface DimensionFields {
    readonly noise?: { readonly min_y: number; readonly height: number };
    readonly default_block?: string;
    readonly default_fluid?: string;
    readonly sea_level?: number;
    /** The overworld's aquifer, already read, so it goes with a density of any format. */
    readonly aquifers?: AquiferConfig;
}

interface Dimension {
    readonly data: WorldgenData;
    readonly settings: NoiseGeneratorSettings;
}

/** A dimension of 64 rows from y -32 whose final density is a tree in the grammar of a data pack format. */
const dimensionOf = (
    format: number,
    final_density: unknown,
    { aquifers, ...fields }: DimensionFields = {}
): Dimension => {
    const router = { temperature: 0, vegetation: 0, continents: 0, erosion: 0, depth: 0, ridges: 0 };
    const document = {
        noise: { min_y: -32, height: 64 },
        default_block: 'minecraft:stone',
        default_fluid: WATER,
        sea_level: -32,
        material_rule: 'test:surface',
        disable_mob_generation: true,
        legacy_random_source: false,
        ...fields,
        noise_router: { ...router, chunk_surface_level: 0, final_density }
    };
    const data = new WorldgenData({
        densityFunctions: new Map(),
        noises: parseDocuments(registryVectors.noises),
        noiseSettings: new Map([['test:dimension', document]]),
        format
    });
    const settings = data.settings('test:dimension');
    return { data, settings: aquifers === undefined ? settings : { ...settings, aquifers } };
};

/** The two forms an interpolated cell is written in, each with its own order of rounding. */
const INTERPOLATIONS = [
    {
        format: 121,
        interpolated: (input: unknown, xz: number, y: number): unknown => ({
            type: 'minecraft:interpolated',
            cell_size_xz: xz,
            cell_size_y: y,
            input
        })
    },
    {
        format: 129,
        interpolated: (input: unknown, xz: number, y: number): unknown => {
            const axis = (size: number) => ({ mode: 'interpolate_linear', cell_size: size });
            return { type: 'minecraft:upscale', input, x: axis(xz), y: axis(y), z: axis(xz) };
        }
    }
];

describe.runIf(available)('the terrain kernel', () => {
    /** A test dimension's chunk (3, -5), with the library or without it. */
    const samplerOf = (
        { data, settings }: Dimension,
        nativeNoise: boolean,
        context = new SampleContext()
    ): ChunkSampler =>
        new ChunkSampler(new RandomState(data, 99n, settings, { nativeNoise }), {
            chunkX: 3,
            chunkZ: -5,
            context
        });

    const overworld = vanillaData.settings('minecraft:overworld');
    const { minY, height } = overworld.noiseSettings;
    const native = new RandomState(vanillaData, 1234n, overworld);
    const typescript = new RandomState(vanillaData, 1234n, overworld, { nativeNoise: false });

    it.each(vanillaData.noiseSettingsIds.filter((id) => id !== 'minecraft:end'))(
        'fills chunks of %s with the blocks, column tops and fluid ticks of the cell walk',
        (settingsId) => {
            const settings = vanillaData.settings(settingsId);
            const { minY, height } = settings.noiseSettings;
            // One state for every chunk, so what it keeps from one is there for the next. The
            // last chunk takes the aquifer's cache slots of the first, 128 blocks away, which
            // comes again after it.
            const native = new RandomState(vanillaData, 1234n, settings);
            const typescript = new RandomState(vanillaData, 1234n, settings, { nativeNoise: false });
            const names = new Set<string>();
            let ticks = 0;
            // Overworld chunks of this seed that hold aquifer water, lava from the cell search and
            // fluid ticks; the other settings with an aquifer share its layout near the origin.
            for (const [chunkX, chunkZ] of [
                [-6, 2],
                [-2, 6],
                [3, 5],
                [4, 3],
                [2, 2],
                [-6, 2]
            ] as const) {
                const terrain = new ChunkSampler(native, { chunkX, chunkZ }).fillTerrain(minY, height);
                const expected = walkTerrain(new ChunkSampler(typescript, { chunkX, chunkZ }), minY, height);
                expect(differences(terrain, expected)).toEqual([]);
                for (const name of expected.names) names.add(name);
                ticks += expected.ticks.length;
            }
            if (settings.aquifers === undefined) return;
            // The chunks hold the cases the aquifer decides between, so the comparison covers them.
            expect([...names]).toEqual(expect.arrayContaining([WATER, LAVA]));
            expect(ticks).toBeGreaterThan(0);
        }
    );

    it('fills in the density of a small part of the cells, and decides the rest from their corners', () => {
        const sampler = new ChunkSampler(native, { chunkX: 3, chunkZ: 5 });
        const terrain = sampler.fillTerrain(minY, height)!;

        expect(terrain.filledCells).toBeGreaterThan(0);
        expect(terrain.filledCells).toBeLessThan(sampler.cellCount / 4);
        // Each cell the corners leave undecided is filled in, and so are some they show to be open.
        const undecided = sampler.cellCount - terrain.solidCells - terrain.openCells;
        expect(undecided).toBeLessThanOrEqual(terrain.filledCells);
        expect(terrain.solidCells).toBeGreaterThan(0);
        expect(terrain.openCells).toBeGreaterThan(sampler.cellCount / 4);
    });

    it.each([
        ['a part of the dimension that cuts cells', minY + 13, 150],
        ['rows below and above it', minY - 20, height + 30],
        ['no row of it', minY + height, 8]
    ])('fills %s', (_rows, from, rows) => {
        const chunk = { chunkX: -6, chunkZ: 2 };
        const terrain = new ChunkSampler(native, chunk).fillTerrain(from, rows);

        expect(differences(terrain, walkTerrain(new ChunkSampler(typescript, chunk), from, rows))).toEqual([]);
    });

    describe('with a beardifier', () => {
        const chunk = { chunkX: 3, chunkZ: -5 };
        /** The chunk's columns between two heights, pushed out on one side and in on the other. */
        const beard = (from: number, rows: number): SampleContext => {
            const volume = new DensityVolume(48, from, -80, CHUNK_SIZE, rows);
            for (let index = 0; index < volume.values.length; index++) {
                const x = Math.floor(index / rows / CHUNK_SIZE);
                volume.values[index] = x < 4 ? 0 : (9.5 - x) / 16;
            }
            const context = new SampleContext();
            context.beardifierVolume = volume;
            context.beardifier = (_context, x, y, z) =>
                y < from || y >= from + rows ? 0 : volume.values[((x - 48) * CHUNK_SIZE + z + 80) * rows + y - from]!;
            return context;
        };

        it.each([
            ['whose rows begin and end inside cells', 43, 41],
            ['from below the dimension to above it', minY - 8, height + 16],
            ['without rows', 0, 0]
        ])('adds a volume %s', (_volume, from, rows) => {
            const context = beard(from, rows);
            const terrain = new ChunkSampler(native, { ...chunk, context }).fillTerrain(minY, height);
            const walked = new ChunkSampler(typescript, { ...chunk, context: beard(from, rows) });

            expect(differences(terrain, walkTerrain(walked, minY, height))).toEqual([]);
        });

        it("does not keep one chunk's volume for the next", () => {
            new ChunkSampler(native, { ...chunk, context: beard(43, 41) }).fillTerrain(minY, height);
            const bare = new ChunkSampler(native, chunk).fillTerrain(minY, height);

            expect(differences(bare, walkTerrain(new ChunkSampler(typescript, chunk), minY, height))).toEqual([]);
        });
    });

    it('leaves to the walk what only TypeScript can sample', () => {
        const fill = (state: RandomState, options: Partial<ChunkSamplerOptions> = {}): ChunkTerrain | undefined =>
            new ChunkSampler(state, { chunkX: 0, chunkZ: 0, ...options }).fillTerrain(0, 16);
        const contextWith = (hooks: Partial<SampleContext>): SampleContext => Object.assign(new SampleContext(), hooks);
        const beardifier = (): number => 0.5;

        expect(fill(native)).toBeDefined();
        // No library, and a density function the library has no form of.
        expect(fill(typescript)).toBeUndefined();
        expect(fill(new RandomState(vanillaData, 1234n, vanillaData.settings('minecraft:end')))).toBeUndefined();
        // A structure's push without a volume, or with another chunk's.
        expect(fill(native, { context: contextWith({ beardifier }) })).toBeUndefined();
        const elsewhere = new DensityVolume(16, 0, 0, CHUNK_SIZE, 8);
        expect(fill(native, { context: contextWith({ beardifier, beardifierVolume: elsewhere }) })).toBeUndefined();
        // An old chunk to blend with.
        expect(fill(native, { context: contextWith({ blendAlpha: () => 0.5 }) })).toBeUndefined();
        expect(fill(native, { context: contextWith({ blendOffset: () => 0.5 }) })).toBeUndefined();
        const blendDensity = (_x: number, _y: number, _z: number, density: number): number => density / 2;
        expect(fill(native, { context: contextWith({ blendDensity }) })).toBeUndefined();
        // A caller that picks its own fluids, or wants every skipped block checked.
        expect(fill(native, { fluidPicker: createGlobalFluidPicker(overworld) })).toBeUndefined();
        expect(fill(native, { verifySkippedCells: true })).toBeUndefined();
    });

    it.each(INTERPOLATIONS)(
        'asks the aquifer for every block of a chunk without ground, in the arithmetic of format $format',
        ({ format, interpolated }) => {
            // Just below the surface everywhere, so a cell is open by its corners and the least
            // pressure between two fluids closes a block. The rows reach the lava under the sea.
            const density = {
                type: 'minecraft:add',
                left: interpolated(-0.02, 4, 8),
                right: { type: 'minecraft:beardifier' }
            };
            const dimension = dimensionOf(format, density, {
                noise: { min_y: -64, height: 192 },
                sea_level: 63,
                aquifers: overworld.aquifers!
            });
            const terrain = samplerOf(dimension, true).fillTerrain(-64, 192)!;
            const expected = walkTerrain(samplerOf(dimension, false), -64, 192);

            expect(differences(terrain, expected)).toEqual([]);
            expect([...expected.names].toSorted()).toEqual([LAVA, 'minecraft:stone', WATER]);
            // Every cell is open, and only those the aquifer has two fluids for are filled in.
            expect(terrain.openCells).toBe(16 * 24);
            expect(terrain.filledCells).toBeGreaterThan(0);
            expect(terrain.filledCells).toBeLessThan(16 * 24);
        }
    );

    it.each(INTERPOLATIONS)(
        'fills a cell whose rounding carries blocks past its corners, in the arithmetic of format $format',
        ({ format, interpolated }) => {
            // A float at 1 has steps of 2^-23. Each cell rises by 19 of them over 32 rows, which
            // 26.3's running sum rounds up to a whole step a row, 12 past the corner above it.
            const step = 2 ** -23;
            const rise = { type: 'minecraft:gradient', axis: 'y', from_coordinate: 0, to_coordinate: 32 };
            const slope = interpolated({ ...rise, from_value: 1, to_value: 1 + 19 * step }, 4, 32);
            const cut = { type: 'minecraft:sub', left: 1 + 20 * step, right: slope };
            const pushed = { type: 'minecraft:add', left: cut, right: { type: 'minecraft:beardifier' } };
            const dimension = dimensionOf(format, pushed);

            const expected = walkTerrain(samplerOf(dimension, false), -32, 64);

            expect(differences(samplerOf(dimension, true).fillTerrain(-32, 64), expected)).toEqual([]);
            // Every corner is solid, and so is every block that keeps between them.
            expect(expected.blocks.includes(0)).toBe(format === 121);
        }
    );

    it.each(INTERPOLATIONS)(
        'leaves open where an infinite clamp makes the density not a number, in the arithmetic of format $format',
        ({ format, interpolated }) => {
            const rise = { type: 'minecraft:gradient', axis: 'y', from_coordinate: -32, to_coordinate: 32 };
            const slope = interpolated({ ...rise, from_value: -4, to_value: 4 }, 4, 8);
            // Past the largest float, so the upper half is infinity times 0.
            const infinite = { type: 'minecraft:clamp', input: slope, min: 1e39, max: 1e39 };
            const choice = { type: 'minecraft:range_choice', input: slope, min_inclusive: 0, max_exclusive: 9 };
            const half = { ...choice, when_in_range: infinite, when_out_of_range: 1 };
            const density = { type: 'minecraft:add', left: 5, right: { type: 'minecraft:mul', left: half, right: 0 } };
            const dimension = dimensionOf(format, density);

            const expected = walkTerrain(samplerOf(dimension, false), -32, 64);

            expect(differences(samplerOf(dimension, true).fillTerrain(-32, 64), expected)).toEqual([]);
            expect([...new Set(expected.tops)]).toEqual([-1]);
        }
    );

    /** Dimensions whose densities, cells, fluids and structures a seeded random picks. */
    describe('over random dimensions', () => {
        const NOISES = ['cave_cheese', 'ridge', 'jagged', 'pillar'];
        const random = new LegacyRandomSource(20_261n);
        const pick = <T>(values: readonly T[]): T => values[random.nextIntBounded(values.length)]!;
        const between = (low: number, high: number): number => low + (high - low) * random.nextDouble();

        /** Operators over `leaf`s, whose ranges the library follows. */
        const tree = (depth: number, leaf: () => unknown): unknown => {
            if (depth === 0) return leaf();
            const input = (): unknown => tree(random.nextIntBounded(depth), leaf);
            const type = pick([
                ...['add', 'sub', 'mul', 'min', 'max', 'abs', 'square', 'cube', 'half_negative'],
                ...['quarter_negative', 'negate', 'squeeze', 'clamp', 'range_choice']
            ]);
            const named = { type: `minecraft:${type}` };
            if (type === 'clamp') return { ...named, input: input(), min: between(-1, 0), max: between(0, 1) };
            if (type === 'range_choice') {
                const min = between(-1, 0.5);
                const choice = { ...named, input: input(), min_inclusive: min, max_exclusive: min + between(0, 1) };
                return { ...choice, when_in_range: input(), when_out_of_range: input() };
            }
            return ['add', 'sub', 'mul', 'min', 'max'].includes(type)
                ? { ...named, left: input(), right: pick([input, () => between(-1, 1)])() }
                : { ...named, input: input() };
        };

        const gradient = (): unknown => {
            const from = random.nextIntBounded(32);
            const to = from + 1 + random.nextIntBounded(32);
            const ends = { from_coordinate: from, to_coordinate: to, from_value: between(-2, 2), to_value: 0 };
            return { type: 'minecraft:gradient', axis: 'y', ...ends };
        };
        /** What one position gives: a noise, a slope, a constant, or a quotient that can be infinite. */
        const positionLeaf = (): unknown => {
            const kind = random.nextIntBounded(12);
            if (kind === 0) return between(-1, 1);
            if (kind === 1) return { type: 'minecraft:div', left: between(-1, 1), right: gradient() };
            if (kind < 5) return gradient();
            const scales = { xz_scale: between(0.1, 8), y_scale: between(0, 8) };
            return { type: 'minecraft:noise', noise: `minecraft:${pick(NOISES)}`, ...scales };
        };

        it.each(INTERPOLATIONS)('fills them as the walk does, in the arithmetic of format $format', (target) => {
            const seen = { filled: 0, solid: 0, open: 0, names: new Set<string>() };
            for (let round = 0; round < 60; round++) {
                const [xz, y] = pick([
                    [4, 8],
                    [4, 4],
                    [8, 4],
                    [2, 16],
                    [16, 8],
                    [4, 32]
                ] as const);
                const cellLeaf = (): unknown =>
                    pick([true, true, true, false])
                        ? target.interpolated(tree(random.nextIntBounded(3), positionLeaf), xz, y)
                        : between(-1, 1);
                const density = tree(4, cellLeaf);
                const fields = {
                    default_block: pick(['minecraft:stone', 'minecraft:stone', WATER, AIR]),
                    default_fluid: pick([WATER, LAVA, AIR, 'minecraft:powder_snow']),
                    sea_level: -32 + random.nextIntBounded(64),
                    ...pick([{}, { aquifers: overworld.aquifers! }])
                };
                const loweredBy = (offset: number): Dimension => {
                    const lowered = { type: 'minecraft:sub', left: density, right: offset };
                    // A leaf that interpolates, whatever the random tree holds, sets the cell's size.
                    const left = { type: 'minecraft:add', left: lowered, right: target.interpolated(0, xz, y) };
                    const pushed = { type: 'minecraft:add', left, right: { type: 'minecraft:beardifier' } };
                    return dimensionOf(target.format, pushed, fields);
                };
                // Lowered so that one of the chunk's blocks sits exactly on the surface, which is open.
                const at = [48 + random.nextIntBounded(16), random.nextIntBounded(32), -80] as const;
                const there = samplerOf(loweredBy(0), false).density(...at);
                const dimension = loweredBy(Number.isFinite(there) ? there : 0);
                const context = new SampleContext();
                if (pick([true, false, false])) {
                    const [from, rows] = [-40 + random.nextIntBounded(60), random.nextIntBounded(40)];
                    const volume = new DensityVolume(48, from, -80, CHUNK_SIZE, rows);
                    volume.values.forEach((_value, index) => (volume.values[index] = between(-0.3, 0.3)));
                    context.beardifierVolume = volume;
                    context.beardifier = (_context, x, blockY, z) =>
                        blockY < from || blockY >= from + rows
                            ? 0
                            : volume.values[((x - 48) * CHUNK_SIZE + z + 80) * rows + blockY - from]!;
                }

                const terrain = samplerOf(dimension, true, context).fillTerrain(-32, 64);
                const expected = walkTerrain(samplerOf(dimension, false, context), -32, 64);
                expect(differences(terrain, expected), `round ${round}: ${JSON.stringify(density)}`).toEqual([]);
                seen.filled += terrain!.filledCells;
                seen.solid += terrain!.solidCells;
                seen.open += terrain!.openCells;
                for (const name of expected.names) seen.names.add(name);
            }
            // The rounds reach every way a cell is decided.
            expect(Math.min(seen.filled, seen.solid, seen.open)).toBeGreaterThan(100);
            expect(seen.names.size).toBe(4);
        });
    });
});
