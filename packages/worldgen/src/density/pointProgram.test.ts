import { describe, expect, it, vi } from 'vitest';

import type registryVectorsFile from '../../vectors/26.4/surface-registries.json';
import { readVectors } from '../../vectors/vectors';
import { createClimateSampler } from '../biome/ClimateSampler';
import { ChunkSampler } from '../chunk/ChunkSampler';
import { nativeWorldgen, NativeStackNoise } from '../noise/nativeNoise';
import { RandomState } from '../RandomState';
import { WorldgenData } from '../WorldgenData';
import type { DensityFunctionNode } from './DensityFunction';
import { densityInputsOf } from './DensityFunction';
import { parseDensityFunction } from './parse';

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

const floatBits = new Float32Array(1);
const floatWords = new Uint32Array(floatBits.buffer);
/** A float's bits, so +0 and -0 compare as different; every NaN compares the same. */
const bitsOf = (value: number): number => {
    if (Number.isNaN(value)) return -1;
    floatBits[0] = value;
    return floatWords[0] ?? 0;
};

/** The node types the native interpreter has no operation for. */
const TYPESCRIPT_ONLY = new Set(['end_outer_islands', 'pow', 'log']);

/** The two nether noises Java builds through the pre-1.18 octave chain, which have no kernel. */
const LEGACY_NOISES = new Set(['minecraft:nether/temperature', 'minecraft:nether/vegetation']);

/**
 * Whether a tree reaches a node the native interpreter has no operation for, a legacy noise or an
 * `interpolated` node under another.
 */
const reachesTypeScriptOnly = (root: DensityFunctionNode): boolean => {
    const walk = (node: DensityFunctionNode, underInterpolated: boolean): boolean => {
        if (TYPESCRIPT_ONLY.has(node.type)) return true;
        if (node.type === 'noise' && LEGACY_NOISES.has(node.noise)) return true;
        if (node.type === 'interpolated') {
            if (underInterpolated) return true;
            return walk(node.input, true);
        }
        return densityInputsOf(node).some((input) => walk(input, underInterpolated));
    };
    return walk(root, false);
};

/** Every `interpolated` node a tree reaches. */
const interpolatedNodes = (root: DensityFunctionNode): DensityFunctionNode[] => {
    const found = new Set<DensityFunctionNode>();
    const seen = new Set<DensityFunctionNode>();
    const walk = (node: DensityFunctionNode): void => {
        if (seen.has(node)) return;
        seen.add(node);
        if (node.type === 'interpolated') found.add(node);
        for (const input of densityInputsOf(node)) walk(input);
    };
    walk(root);
    return [...found];
};

/** Positions spread over ±3,000 blocks and the world's height, integral as block positions are. */
const positions = (count: number, minY: number, height: number): [number, number, number][] => {
    const out: [number, number, number][] = [];
    let state = 11;
    const next = (): number => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
    for (let index = 0; index < count; index++) {
        out.push([
            Math.floor((next() - 0.5) * 6000),
            minY + Math.floor(next() * height),
            Math.floor((next() - 0.5) * 6000)
        ]);
    }
    return out;
};

/** The positions where the native evaluator and the closure disagree, as text. */
const compare = (state: RandomState, node: DensityFunctionNode, at: readonly [number, number, number][]): string[] => {
    const native = state.nativeSampler(node);
    if (native === undefined) return [`${node.type} has no native program`];
    const closure = state.sampler(node);
    const context = state.createContext();
    const mismatches: string[] = [];
    for (const [x, y, z] of at) {
        const expected = closure(context, x, y, z);
        const actual = native(x, y, z);
        if (bitsOf(actual) !== bitsOf(expected))
            mismatches.push(`${node.type} at ${x},${y},${z}: ${actual} != ${expected}`);
    }
    return mismatches;
};

describe.runIf(available)('density programs in the native library', () => {
    for (const settingsId of vanillaData.noiseSettingsIds) {
        it(`runs every interpolated tree of ${settingsId} with the closures' bits`, () => {
            const settings = vanillaData.settings(settingsId);
            const state = new RandomState(vanillaData, 1234n, settings);
            const at = positions(400, settings.noiseSettings.minY, settings.noiseSettings.height);
            const trees = Object.values(settings.noiseRouter)
                .flatMap(interpolatedNodes)
                .flatMap((node) => (node.type === 'interpolated' ? [node.input] : []));
            const native = trees.filter((tree) => !reachesTypeScriptOnly(tree));

            expect(native.flatMap((tree) => compare(state, tree, at)).slice(0, 5)).toEqual([]);
            // A tree with a TypeScript-only node keeps its closures rather than half a program.
            for (const tree of trees.filter(reachesTypeScriptOnly)) expect(state.nativeSampler(tree)).toBeUndefined();
        });
    }

    for (const settingsId of vanillaData.noiseSettingsIds) {
        it(`runs every router and aquifer tree of ${settingsId} that has no TypeScript-only node with the closures' bits`, () => {
            const settings = vanillaData.settings(settingsId);
            const state = new RandomState(vanillaData, 1234n, settings);
            const at = positions(200, settings.noiseSettings.minY, settings.noiseSettings.height);
            const trees = [...Object.values(settings.noiseRouter), ...Object.values(settings.aquifers ?? {})];

            expect(
                trees
                    .filter((tree) => !reachesTypeScriptOnly(tree))
                    .flatMap((tree) => compare(state, tree, at))
                    .slice(0, 5)
            ).toEqual([]);
            for (const tree of trees.filter(reachesTypeScriptOnly)) expect(state.nativeSampler(tree)).toBeUndefined();
        });
    }

    describe('against the closures, one tree per operation', () => {
        const state = new RandomState(vanillaData, 1234n, vanillaData.settings('minecraft:overworld'));
        const noise = { type: 'minecraft:noise', noise: 'minecraft:ridge', xz_scale: 0.25, y_scale: 0.5 };
        const shifted = {
            type: 'minecraft:noise',
            noise: 'minecraft:jagged',
            xz_scale: 1,
            y_scale: 0,
            shift_x: { type: 'minecraft:shift_a', argument: 'minecraft:offset', noise: 'minecraft:offset' },
            shift_y: { type: 'minecraft:shift', argument: 'minecraft:offset', noise: 'minecraft:offset' },
            shift_z: { type: 'minecraft:shift_b', argument: 'minecraft:offset', noise: 'minecraft:offset' }
        };
        const gradient = (tiling: string, axis: string) => ({
            type: 'minecraft:gradient',
            axis,
            tiling,
            from_coordinate: -64,
            to_coordinate: 320,
            from_value: 1.5,
            to_value: -1.5
        });
        const blended = {
            type: 'minecraft:old_blended_noise',
            xz_scale: 0.25,
            y_scale: 0.125,
            xz_factor: 80,
            y_factor: 160,
            smear_scale_multiplier: 8
        };
        const columnNoise = {
            type: 'minecraft:cache',
            input: { type: 'minecraft:slice', axis: 'y', coordinate: 0, input: noise }
        };
        /** The overworld's sloped_cheese: a slope from column values, roughened by old blended noise. */
        const slope = {
            type: 'minecraft:cache',
            input: {
                type: 'minecraft:add',
                left: {
                    type: 'minecraft:mul',
                    left: {
                        type: 'minecraft:quarter_negative',
                        input: {
                            type: 'minecraft:mul',
                            left: { type: 'minecraft:add', left: gradient('clamp_to_edge', 'y'), right: columnNoise },
                            right: { type: 'minecraft:add', left: columnNoise, right: 5 }
                        }
                    },
                    right: 4
                },
                right: blended
            }
        };
        const trees: Record<string, unknown> = {
            'gradients, each tiling along each axis': {
                type: 'minecraft:add',
                left: { type: 'minecraft:add', left: gradient('clamp_to_edge', 'y'), right: gradient('repeat', 'x') },
                right: gradient('mirrored_repeat', 'z')
            },
            'shifted noise and the three shifts': shifted,
            'unary operators': {
                type: 'minecraft:add',
                left: { type: 'minecraft:sqrt', input: { type: 'minecraft:abs', input: noise } },
                right: {
                    type: 'minecraft:add',
                    left: { type: 'minecraft:reciprocal', input: { type: 'minecraft:add', left: noise, right: 3 } },
                    right: { type: 'minecraft:sign', input: { type: 'minecraft:squeeze', input: noise } }
                }
            },
            'dynamic and constant binary forms': {
                type: 'minecraft:max',
                left: { type: 'minecraft:div', left: noise, right: { type: 'minecraft:add', left: noise, right: 2 } },
                right: {
                    type: 'minecraft:min',
                    left: { type: 'minecraft:sub', left: 0.25, right: noise },
                    right: {
                        type: 'minecraft:sub',
                        left: {
                            type: 'minecraft:div',
                            left: 3,
                            right: { type: 'minecraft:add', left: noise, right: 2 }
                        },
                        right: { type: 'minecraft:div', left: noise, right: 7 }
                    }
                }
            },
            'rounding to an integer and to a multiple': {
                type: 'minecraft:add',
                left: { type: 'minecraft:round', input: { type: 'minecraft:mul', left: noise, right: 9 }, multiple: 1 },
                right: {
                    type: 'minecraft:truncate',
                    input: { type: 'minecraft:mul', left: noise, right: 9 },
                    multiple: 0.5
                }
            },
            'lerp, range choice and interval select': {
                type: 'minecraft:lerp',
                alpha: { type: 'minecraft:clamp', input: noise, min: 0, max: 1 },
                first: {
                    type: 'minecraft:range_choice',
                    input: noise,
                    min_inclusive: -0.1,
                    max_exclusive: 0.2,
                    when_in_range: gradient('clamp_to_edge', 'y'),
                    when_out_of_range: { type: 'minecraft:cube', input: noise }
                },
                second: {
                    type: 'minecraft:interval_select',
                    input: noise,
                    thresholds: [-0.3, 0, 0.3],
                    functions: [-1, gradient('repeat', 'x'), noise, 1]
                }
            },
            'slices and distances': {
                type: 'minecraft:add',
                left: { type: 'minecraft:slice', axis: 'y', coordinate: 7, input: noise },
                right: {
                    type: 'minecraft:add',
                    left: { type: 'minecraft:distance_to_point', point: [10, 64, -20], metric: 'euclidean' },
                    right: { type: 'minecraft:distance_to_point', point: [0, 0, 0], metric: 'chebyshev' }
                }
            },
            'caches by position and by column': {
                type: 'minecraft:add',
                left: { type: 'minecraft:cache', input: noise },
                right: columnNoise
            },
            'a choice and a clamp over a slope, most of them decided by its range': {
                type: 'minecraft:range_choice',
                input: slope,
                min_inclusive: -1_000_000,
                max_exclusive: 1.5625,
                when_in_range: { type: 'minecraft:min', left: slope, right: noise },
                when_out_of_range: {
                    type: 'minecraft:clamp',
                    input: {
                        type: 'minecraft:add',
                        left: { type: 'minecraft:mul', left: slope, right: -0.64 },
                        right: 1.5
                    },
                    min: 0,
                    max: 0.5
                }
            },
            'a choice and a clamp over old blended noise that is not a number': {
                type: 'minecraft:range_choice',
                input: { type: 'minecraft:add', left: { ...blended, xz_factor: 0 }, right: 1000 },
                min_inclusive: 0,
                max_exclusive: 1_000_000,
                when_in_range: 1,
                when_out_of_range: {
                    type: 'minecraft:clamp',
                    input: { type: 'minecraft:add', left: { ...blended, y_factor: 0 }, right: 1000 },
                    min: 0,
                    max: 1
                }
            },
            'the top surface search': {
                type: 'minecraft:find_top_surface',
                density: { type: 'minecraft:add', left: noise, right: gradient('clamp_to_edge', 'y') },
                upper_bound: 200,
                lower_bound: -64,
                cell_height: 8
            },
            'the hooks, neutral where no structure or blending is in play': {
                type: 'minecraft:blend_density',
                input: {
                    type: 'minecraft:add',
                    left: { type: 'minecraft:mul', left: { type: 'minecraft:blend_alpha' }, right: noise },
                    right: {
                        type: 'minecraft:add',
                        left: { type: 'minecraft:blend_offset' },
                        right: { type: 'minecraft:beardifier' }
                    }
                }
            },
            'old blended noise': blended
        };

        for (const [name, json] of Object.entries(trees)) {
            it(name, () => {
                const tree = parseDensityFunction(json, (id) => vanillaData.densityFunction(id));
                expect(compare(state, tree, positions(500, -64, 384)).slice(0, 5)).toEqual([]);
            });
        }

        it('keeps columns that share a cache slot apart, however often it goes back and forth', () => {
            const tree = parseDensityFunction(columnNoise, (id) => vanillaData.densityFunction(id));
            // A slot is picked by x ^ x >> 5 over five bits, and multiples of 33 below 1024 all give 0.
            const columns = [0, 33, 66, 990].flatMap((x) => [0, 33, 990].map((z) => [x, 64, z] as const));
            const at = [...columns, ...columns.toReversed(), ...columns].map(([x, y, z]): [number, number, number] => [
                x,
                y,
                z
            ]);
            expect(compare(state, tree, at)).toEqual([]);
        });
    });

    // The aquifer's trees run natively too, so a setting with an aquifer makes none either.
    for (const settingsId of ['minecraft:overworld', 'minecraft:nether', 'minecraft:caves']) {
        it(`fills a chunk of ${settingsId} without one noise sample from TypeScript`, () => {
            const state = new RandomState(vanillaData, 1234n, vanillaData.settings(settingsId));
            const noise = vi.spyOn(NativeStackNoise.prototype, 'get3');
            const sampler = new ChunkSampler(state, { chunkX: 3, chunkZ: -5 });
            for (let index = 0; index < sampler.cellCount; index++) sampler.forEachCellBlock(index, () => {});
            const counted = noise.mock.calls.length;
            noise.mockRestore();

            expect(counted).toBe(0);
        });
    }

    it('samples the climate without one noise sample from TypeScript', () => {
        const state = new RandomState(vanillaData, 1234n, vanillaData.settings('minecraft:overworld'));
        const noise = vi.spyOn(NativeStackNoise.prototype, 'get3');
        const climate = createClimateSampler(state);
        for (let quartX = 0; quartX < 4; quartX++) {
            for (let quartZ = 0; quartZ < 4; quartZ++) {
                for (let quartY = -16; quartY < 80; quartY++) climate.sample(12 + quartX, quartY, quartZ - 20);
            }
        }
        const counted = noise.mock.calls.length;
        noise.mockRestore();

        expect(counted).toBe(0);
    });

    describe('with a structure or blending hook set', () => {
        const state = new RandomState(vanillaData, 1234n, vanillaData.settings('minecraft:overworld'));
        const beardedContext = () => {
            const context = state.createContext();
            context.beardifier = () => 1;
            return context;
        };

        it("keeps a corner tree that reaches no hook in the native library while a structure's beard is set", () => {
            const trees = interpolatedNodes(state.settings.noiseRouter.finalDensity).flatMap((node) =>
                node.type === 'interpolated' ? [node.input] : []
            );
            const context = beardedContext();
            const noise = vi.spyOn(NativeStackNoise.prototype, 'get3');
            for (const tree of trees) {
                const sample = state.densitySampler(tree);
                for (const [x, y, z] of positions(50, -64, 384)) sample(context, x, y, z);
            }
            const counted = noise.mock.calls.length;
            noise.mockRestore();

            expect(trees.length).toBeGreaterThan(0);
            expect(counted).toBe(0);
        });

        it('runs a tree that reaches the beard on its closure, so the beard counts', () => {
            const tree = parseDensityFunction(
                {
                    type: 'minecraft:add',
                    left: { type: 'minecraft:noise', noise: 'minecraft:ridge', xz_scale: 0.25, y_scale: 0.5 },
                    right: { type: 'minecraft:beardifier' }
                },
                (id) => vanillaData.densityFunction(id)
            );
            const context = beardedContext();
            const closure = state.sampler(tree);
            const sample = state.densitySampler(tree);
            for (const [x, y, z] of positions(50, -64, 384)) {
                expect(sample(context, x, y, z)).toBe(closure(context, x, y, z));
            }
        });
    });
});
