import { WorldgenErrors } from '@jsprismarine/errors/worldgen';
import { describe, expect, it } from 'vitest';

import type { Noise } from '../noise/GradientNoise';
import { LegacyRandomSource } from '../random/LegacyRandomSource';
import { DensityFunctionCompiler } from './compile';
import { parseDensityFunction, SINCE_DOMAIN_WARP_DENSITY_FUNCTION, SINCE_UPSCALE_DENSITY_FUNCTION } from './parse';
import { SampleContext } from './SampleContext';

const noReferences = (id: string): never => {
    throw new TypeError(`no reference expected, got ${id}`);
};

/** The format before the change: 26.3's. */
const BEFORE = SINCE_UPSCALE_DENSITY_FUNCTION - 7;

const interpolated = { type: 'minecraft:interpolated', cell_size_xz: 4, cell_size_y: 8, input: 1 };
const upscale = (mode = 'interpolate_linear', xz: [number, number] = [4, 4]) => ({
    type: 'minecraft:upscale',
    input: 1,
    x: { cell_size: xz[0], mode },
    y: { cell_size: 8, mode },
    z: { cell_size: xz[1], mode }
});
const expected = { type: 'interpolated', input: { type: 'constant', value: 1 }, cellSizeXz: 4, cellSizeY: 8 };

const parse26_4 = (json: unknown) => parseDensityFunction(json, noReferences, 'f', SINCE_UPSCALE_DENSITY_FUNCTION);

describe('the upscale gate', () => {
    it('reads interpolated before the change and refuses upscale', () => {
        expect(parseDensityFunction(interpolated, noReferences, 'f', BEFORE)).toEqual(expected);
        expect(parseDensityFunction(interpolated, noReferences, 'f')).toEqual(expected);
        expect(() => parseDensityFunction(upscale(), noReferences, 'f', BEFORE)).toThrow(
            WorldgenErrors.UnknownDensityFunctionType
        );
    });

    it('reads upscale from the change on and refuses interpolated', () => {
        expect(parse26_4(upscale())).toEqual({ ...expected, upscale: true });
        expect(() => parse26_4(interpolated)).toThrow(WorldgenErrors.UnknownDensityFunctionType);
    });

    it('keeps every other mode and cell shape as an upscale node', () => {
        expect(parse26_4(upscale('interpolate_cubic'))).toMatchObject({
            type: 'upscale',
            x: { mode: 'interpolate_cubic', cellSize: 4 },
            y: { mode: 'interpolate_cubic', cellSize: 8 }
        });
        expect(parse26_4(upscale('interpolate_linear', [4, 2]))).toMatchObject({
            type: 'upscale',
            x: { cellSize: 4 },
            z: { cellSize: 2 }
        });
    });

    it('refuses a mode Java does not name', () => {
        expect(() => parse26_4(upscale('interpolate_quintic'))).toThrow(WorldgenErrors.ExpectedOne);
    });

    it('refuses a cell size outside 1 to 64, as Java does', () => {
        for (const size of [0, -4, 65]) {
            expect(() => parse26_4(upscale('interpolate_linear', [size, size]))).toThrow(
                WorldgenErrors.UpscaleCellSizeOutOfRange
            );
        }
        expect(parse26_4(upscale('interpolate_cosine', [64, 1]))).toMatchObject({ type: 'upscale' });
    });
});

const DISTANCE = { type: 'minecraft:distance_to_point', point: [3, -5, 7], metric: 'euclidean' };

/** The positions the Java harness sampled, in its order. */
const POSITIONS: readonly (readonly [number, number, number])[] = [
    [0, 0, 0],
    [1, 2, 3],
    [5, -3, -7],
    [-13, 17, 9],
    [4, 8, 4],
    [-1, -1, -1],
    [30, -61, 123],
    [2, 4, 1],
    [-6, 11, -3]
];

const float = new Float32Array(1);
const floatBits = new Uint32Array(float.buffer);
const hexBits = (value: number): string => {
    float[0] = value;
    return `0x${(floatBits[0] ?? 0).toString(16).padStart(8, '0')}`;
};

/** A noise that counts its calls, so a test can count input samples. */
const countingNoise = (): { noise: Noise; calls: () => number } => {
    let calls = 0;
    return {
        noise: {
            get3: (x, y, z) => {
                calls++;
                return x + y * 2 + z * 3;
            },
            get2: (x, z) => {
                calls++;
                return x + z * 3;
            }
        },
        calls: () => calls
    };
};

const compile26_4 = (json: unknown, noise: Noise = countingNoise().noise) => {
    const node = parseDensityFunction(json, noReferences, 'f', SINCE_DOMAIN_WARP_DENSITY_FUNCTION);
    const compiler = new DensityFunctionCompiler({
        noise: () => noise,
        random: () => new LegacyRandomSource(1234n),
        endIslandRandom: () => new LegacyRandomSource(1234n)
    });
    const sampler = compiler.compile(node);
    const context = new SampleContext();
    return (x: number, y: number, z: number): number => sampler(context, x, y, z);
};

const sampleBits = (json: unknown): string[] => {
    const sample = compile26_4(json);
    return POSITIONS.map(([x, y, z]) => hexBits(sample(x, y, z)));
};

const upscaleOf = (x: [number, string], y: [number, string], z: [number, string]): Record<string, unknown> => ({
    type: 'minecraft:upscale',
    input: DISTANCE,
    x: { cell_size: x[0], mode: x[1] },
    y: { cell_size: y[0], mode: y[1] },
    z: { cell_size: z[0], mode: z[1] }
});

/**
 * FNV-1a over the float bits of every block of the 16-block cube from -8 on each axis, x
 * outermost, then z, then y, each value's four bytes low first.
 */
const volumeHash = (sample: (x: number, y: number, z: number) => number): string => {
    let hash = 0x811c9dc5;
    for (let x = -8; x < 8; x++) {
        for (let z = -8; z < 8; z++) {
            for (let y = -8; y < 8; y++) {
                float[0] = sample(x, y, z);
                const bits = floatBits[0] ?? 0;
                for (let k = 0; k < 4; k++) hash = Math.imul(hash ^ ((bits >>> (8 * k)) & 0xff), 0x01000193);
            }
        }
    }
    return `0x${(hash >>> 0).toString(16).padStart(8, '0')}`;
};

/** Samples `json` as the chunk sampler's terrain fill does, with interpolation buffers on. */
const compileFill26_4 = (json: unknown) => {
    const sampler = new DensityFunctionCompiler({
        noise: () => countingNoise().noise,
        random: () => new LegacyRandomSource(1234n),
        endIslandRandom: () => new LegacyRandomSource(1234n)
    }).compile(parseDensityFunction(json, noReferences, 'f', SINCE_DOMAIN_WARP_DENSITY_FUNCTION));
    const context = new SampleContext();
    context.interpolationBuffersEnabled = true;
    return (x: number, y: number, z: number): number => sampler(context, x, y, z);
};

/*
 * The expected hashes come from 26.4's own code: each case's compiled sampler filled a
 * `DensityVolume(16, 16, 16, -8, -8, -8)` through `sampleVolume`, which runs
 * `PolymorphicUpscaler.doUpscale`. `differ` counts the blocks where that fill and `sampleValue`
 * part, so a case with none checks only that the fill path keeps the per-block arithmetic.
 */
describe('the upscale chunk fill against Java 26.4', () => {
    it.each([
        {
            name: 'a linear y over uneven x and z cells',
            json: upscaleOf([4, 'interpolate_linear'], [8, 'interpolate_linear'], [2, 'interpolate_linear']),
            hash: '0xd6de7241',
            differ: true
        },
        {
            name: 'a linear y under cubic x and z',
            json: upscaleOf([4, 'interpolate_cubic'], [8, 'interpolate_linear'], [4, 'interpolate_cubic']),
            hash: '0x8c5c016c',
            differ: true
        },
        {
            name: 'a linear z over a nearest y',
            json: upscaleOf([4, 'interpolate_cubic'], [8, 'nearest_neighbor'], [4, 'interpolate_linear']),
            hash: '0x57f63b35',
            differ: true
        },
        {
            name: 'a linear z over a nearest y with cells that are not powers of two',
            json: upscaleOf([4, 'interpolate_cubic'], [3, 'nearest_neighbor'], [5, 'interpolate_linear']),
            hash: '0x60dd8675',
            differ: true
        },
        {
            name: 'linear cells that are not powers of two',
            json: upscaleOf([3, 'interpolate_linear'], [5, 'interpolate_linear'], [6, 'interpolate_linear']),
            hash: '0xb6deaade',
            differ: true
        },
        {
            name: 'a cosine y, which the fill weighs as the per-block value does',
            json: upscaleOf([4, 'nearest_neighbor'], [8, 'interpolate_cosine'], [4, 'b_spline_cubic']),
            hash: '0xb239f1c5',
            differ: false
        },
        {
            name: 'b_spline_cubic on every axis',
            json: upscaleOf([3, 'b_spline_cubic'], [5, 'b_spline_cubic'], [2, 'b_spline_cubic']),
            hash: '0x1fa89e32',
            differ: false
        }
    ])('fills $name as Java does', ({ json, hash, differ }) => {
        const fill = compileFill26_4(json);
        expect(volumeHash(fill)).toBe(hash);
        expect(volumeHash(compile26_4(json)) !== hash).toBe(differ);
    });

    it('reads a nested upscale through its fill, as sampleValue reads its input as a volume', () => {
        const nested = upscaleOf([2, 'interpolate_cubic'], [4, 'interpolate_linear'], [2, 'interpolate_cubic']);
        nested['input'] = upscaleOf([3, 'interpolate_linear'], [5, 'interpolate_linear'], [3, 'interpolate_linear']);
        expect(sampleBits(nested)).toEqual(
            '0x4111c456 0x410911eb 0x416848af 0x41daeb0e 0x4158ad94 0x41207eec 0x43039f9e 0x4130f210 0x41a84e93'.split(
                ' '
            )
        );
        expect(volumeHash(compileFill26_4(nested))).toBe('0x3d0f19e2');
    });
});

/*
 * The expected bits come from running 26.4-rc-1's own code: each case's JSON was decoded with
 * `DensityFunctions.DIRECT_CODEC`, compiled with `compileSampler`, and sampled through the
 * compiled sampler's `sampleValue` with `SamplerContext.EMPTY_UNCACHED` at each of `POSITIONS`.
 */
describe('upscale sampling against Java 26.4', () => {
    it.each([
        {
            name: 'nearest_neighbor with uneven cells',
            json: upscaleOf([4, 'nearest_neighbor'], [8, 'nearest_neighbor'], [2, 'nearest_neighbor']),
            bits: '0x4111c456 0x40f5cbf2 0x4175467e 0x41e2b2b3 0x415610bf 0x413ca321 0x4303a5b3 0x4111c456 0x41a22f61'
        },
        {
            name: 'interpolate_linear with uneven x and z cells',
            json: upscaleOf([4, 'interpolate_linear'], [8, 'interpolate_linear'], [2, 'interpolate_linear']),
            bits: '0x4111c456 0x410b3728 0x416e5ae4 0x41daefe5 0x415610bf 0x412475de 0x4303abf1 0x41355749 0x41a9207c'
        },
        {
            name: 'interpolate_cosine',
            json: upscaleOf([4, 'interpolate_cosine'], [4, 'interpolate_cosine'], [4, 'interpolate_cosine']),
            bits: '0x4111c456 0x4108045b 0x416b8c72 0x41d5f34c 0x415610bf 0x411af575 0x4303d25a 0x41357e76 0x41ac75e8'
        },
        {
            name: 'interpolate_cubic across x and z over a linear y',
            json: upscaleOf([4, 'interpolate_cubic'], [8, 'interpolate_linear'], [4, 'interpolate_cubic']),
            bits: '0x4111c456 0x41078894 0x416cc018 0x41da80c8 0x415610bf 0x4121f2b5 0x4303a802 0x41322384 0x41a8619a'
        },
        {
            name: 'b_spline_cubic with cells that are not powers of two',
            json: upscaleOf([3, 'b_spline_cubic'], [5, 'b_spline_cubic'], [2, 'b_spline_cubic']),
            bits: '0x4119c141 0x410b6d3e 0x416aab39 0x41db2033 0x4158fdb9 0x4124bfba 0x4303a5b1 0x4132cfc1 0x41a8932a'
        },
        {
            name: 'a different mode on each axis',
            json: upscaleOf([4, 'nearest_neighbor'], [8, 'interpolate_cosine'], [4, 'b_spline_cubic']),
            bits: '0x4113dd3c 0x41052d51 0x416bfc44 0x41e5ca44 0x41590b66 0x413d896a 0x43037cfb 0x413a8000 0x41ad879b'
        },
        {
            name: 'a linear z over a nearest y',
            json: upscaleOf([4, 'interpolate_cubic'], [8, 'nearest_neighbor'], [4, 'interpolate_linear']),
            bits: '0x4111c456 0x40dbbf48 0x416770f1 0x41d43e34 0x415610bf 0x41175fd8 0x4304ea8e 0x41000a13 0x41962648'
        },
        {
            name: 'the smallest and largest cells',
            json: upscaleOf([1, 'interpolate_cubic'], [1, 'b_spline_cubic'], [64, 'interpolate_cosine']),
            bits: '0x4111f8c8 0x4125d492 0x4116d0a5 0x41ee331e 0x4173887a 0x4110d655 0x43074362 0x4137a9dc 0x419f85b5'
        }
    ])('samples $name as Java does', ({ json, bits }) => {
        expect(sampleBits(json)).toEqual(bits.split(' '));
    });

    it('computes each input sample once for the blocks that share it', () => {
        const { noise, calls } = countingNoise();
        const sample = compile26_4(
            {
                type: 'minecraft:upscale',
                input: { type: 'minecraft:noise', noise: 'minecraft:test', xz_scale: 1, y_scale: 1 },
                x: { cell_size: 4, mode: 'interpolate_cubic' },
                y: { cell_size: 4, mode: 'b_spline_cubic' },
                z: { cell_size: 4, mode: 'interpolate_cubic' }
            },
            noise
        );
        for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) for (let z = 0; z < 8; z++) sample(x, y, z);
        // A cubic mode reads one sample below a block's cell and two above, so blocks 0 to 7 read
        // lattice points -1 to 3 along each axis: five per axis.
        expect(calls()).toBe(5 * 5 * 5);
    });
});

/** The vanilla `upscale` shape over {@link DISTANCE}: linear, 4 by 8 by 4 cells. */
const VANILLA_UPSCALE = upscaleOf([4, 'interpolate_linear'], [8, 'interpolate_linear'], [4, 'interpolate_linear']);

/** The same cells as 26.3's `interpolated`. */
const VANILLA_INTERPOLATED = { type: 'minecraft:interpolated', cell_size_xz: 4, cell_size_y: 8, input: DISTANCE };

/** Every block of the two cells either side of the origin on each axis. */
const CELL_BLOCKS: readonly (readonly [number, number, number])[] = Array.from({ length: 8 * 16 * 8 }, (_, index) => [
    (index >> 7) - 4,
    ((index >> 3) & 15) - 8,
    (index & 7) - 4
]);

const compileAt = (json: unknown, format: number) => {
    const sampler = new DensityFunctionCompiler({
        noise: () => countingNoise().noise,
        random: () => new LegacyRandomSource(1234n),
        endIslandRandom: () => new LegacyRandomSource(1234n)
    }).compile(parseDensityFunction(json, noReferences, 'f', format));
    const context = new SampleContext();
    return (x: number, y: number, z: number): number => sampler(context, x, y, z);
};

// #4247: 26.4 weighs the vanilla `upscale`'s samples as `(1 - a) * s0 + a * s1`, where 26.3's
// `interpolated` lerped them. The parser keeps both on the same cells.
describe("the vanilla upscale's arithmetic", () => {
    it('samples (1, 2, 3) as 26.4-rc-1 does, and as 26.3 did before it', () => {
        expect(hexBits(compileAt(VANILLA_UPSCALE, SINCE_UPSCALE_DENSITY_FUNCTION)(1, 2, 3))).toBe('0x410c5ea6');
        expect(hexBits(compileAt(VANILLA_INTERPOLATED, BEFORE)(1, 2, 3))).toBe('0x410c5ea5');
    });

    it('parts from 26.3 at some blocks of a cell and agrees at the rest', () => {
        const before = compileAt(VANILLA_INTERPOLATED, BEFORE);
        const after = compileAt(VANILLA_UPSCALE, SINCE_UPSCALE_DENSITY_FUNCTION);
        const parted = CELL_BLOCKS.filter(([x, y, z]) => hexBits(before(x, y, z)) !== hexBits(after(x, y, z)));
        expect(parted.length).toBeGreaterThan(0);
        expect(parted.length).toBeLessThan(CELL_BLOCKS.length);
        // Lattice points read the input itself under both.
        expect(parted.some(([x, y, z]) => x % 4 === 0 && y % 8 === 0 && z % 4 === 0)).toBe(false);
    });
});

describe('domain_warp', () => {
    const warp = (fields: Record<string, unknown>) => ({ type: 'minecraft:domain_warp', input: DISTANCE, ...fields });

    it('is read from 26.4 on only', () => {
        expect(() => parseDensityFunction(warp({ offset_x: 1 }), noReferences, 'f', BEFORE)).toThrow(
            WorldgenErrors.UnknownDensityFunctionType
        );
        expect(parse26_4(warp({ offset_x: 1 }))).toMatchObject({
            type: 'domain_warp',
            offsetX: { type: 'constant', value: 1 },
            offsetY: { type: 'constant', value: 0 },
            offsetZ: { type: 'constant', value: 0 }
        });
    });

    it('refuses three zero offsets, as Java does, but not a negative zero', () => {
        expect(() => parse26_4(warp({}))).toThrow(WorldgenErrors.DomainWarpWithoutOffset);
        expect(() => parse26_4(warp({ offset_x: 0, offset_z: 0 }))).toThrow(WorldgenErrors.DomainWarpWithoutOffset);
        expect(parse26_4(warp({ offset_x: -0 }))).toMatchObject({ type: 'domain_warp' });
    });

    // Expected bits from 26.4-rc-1, sampled as the upscale cases above are.
    it.each([
        {
            name: 'offsets from density functions',
            json: warp({
                offset_x: {
                    type: 'minecraft:mul',
                    left: 0.37,
                    right: { type: 'minecraft:distance_to_point', point: [1, 2, 3], metric: 'manhattan' }
                },
                offset_y: 2.9,
                offset_z: {
                    type: 'minecraft:mul',
                    left: -0.61,
                    right: { type: 'minecraft:distance_to_point', point: [-4, 0, 2], metric: 'chebyshev' }
                }
            }),
            bits: '0x413720dd 0x413936a1 0x41ab351d 0x41cce665 0x41883c2f 0x412dcdf3 0x42fb5108 0x41636719 0x41c0d4df'
        },
        {
            name: 'constant offsets, truncated toward zero',
            json: warp({ offset_x: 1.5, offset_y: -2.5, offset_z: 7.9 }),
            bits: '0x4066c15a 0x40bd5087 0x40f3b46a 0x41d490b6 0x413dfd4e 0x406f7751 0x430ad775 0x40e24630 0x418335b3'
        },
        {
            name: 'an input that ignores y',
            json: {
                type: 'minecraft:domain_warp',
                input: {
                    type: 'minecraft:add',
                    left: {
                        type: 'minecraft:gradient',
                        axis: 'x',
                        from_coordinate: -10,
                        to_coordinate: 10,
                        from_value: -1,
                        to_value: 1
                    },
                    right: {
                        type: 'minecraft:gradient',
                        axis: 'z',
                        from_coordinate: -20,
                        to_coordinate: 20,
                        from_value: 3,
                        to_value: -3
                    }
                },
                offset_x: {
                    type: 'minecraft:mul',
                    left: 0.37,
                    right: { type: 'minecraft:distance_to_point', point: [1, 2, 3], metric: 'manhattan' }
                },
                offset_y: 100,
                offset_z: -2.5
            },
            bits: '0x3f000000 0xbd4ccce0 0x40166666 0xbf933334 0x3eccccc8 0x3f266664 0xc0000000 0x3ee66664 0x3f733334'
        }
    ])('samples $name as Java does', ({ json, bits }) => {
        expect(sampleBits(json)).toEqual(bits.split(' '));
    });

    it('never samples offset_y for an input that ignores y', () => {
        const { noise, calls } = countingNoise();
        const sample = compile26_4(
            {
                type: 'minecraft:domain_warp',
                input: {
                    type: 'minecraft:gradient',
                    axis: 'x',
                    from_coordinate: 0,
                    to_coordinate: 8,
                    from_value: 0,
                    to_value: 1
                },
                offset_x: 2,
                offset_y: { type: 'minecraft:noise', noise: 'minecraft:test', xz_scale: 1, y_scale: 1 }
            },
            noise
        );
        expect(sample(1, 5, 0)).toBe(Math.fround(3 / 8));
        expect(calls()).toBe(0);
    });
});
