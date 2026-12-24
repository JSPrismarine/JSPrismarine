import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { NativeLibraryError } from '@jsprismarine/errors/native-library';
import { NativeWorldgenErrors } from '@jsprismarine/errors/native-worldgen';

import { NativeFluid, NativeSurfaceLayout, NativeWorldgen } from './NativeWorldgen';
import type { NativeNoiseLayer, NativeNoiseStack, NativeTerrainSource } from './NativeWorldgen';
import { nativeWorldgenAvailable } from './testing/library.test-utils';

/** A layer with a shuffled permutation table, the same one for a given seed. */
const layer = (seed: number, frequency: number, amplitude: number): NativeNoiseLayer => {
    const permutation = Array.from({ length: 256 }, (_, index) => index);
    let state = seed;
    for (let index = 255; index > 0; index--) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        const other = state % (index + 1);
        [permutation[index], permutation[other]] = [permutation[other] ?? 0, permutation[index] ?? 0];
    }
    return { permutation, offsetX: seed * 0.37, offsetY: seed * 0.11, offsetZ: seed * 0.73, frequency, amplitude };
};

const positions = (count: number): Float64Array => {
    const xyz = new Float64Array(count * 3);
    let state = 7;
    for (let index = 0; index < xyz.length; index++) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        xyz[index] = (state / 4294967296 - 0.5) * 60_000;
    }
    return xyz;
};

/** Whether this runtime has an FFI, without which loading fails before it opens any file. */
const ffiAvailable = process.versions.bun !== undefined || process.getBuiltinModule('node:ffi') !== undefined;

describe.runIf(ffiAvailable)('loading the library', () => {
    it('reports a file the operating system cannot load as a NativeLibraryError', () => {
        const path = join(mkdtempSync(join(tmpdir(), 'jsp-native-worldgen-')), 'not-a-library.so');
        writeFileSync(path, 'not a shared library');
        expect(() => NativeWorldgen.load(path)).toThrow(NativeLibraryError);
        expect(() => NativeWorldgen.load(path)).toThrow(NativeWorldgenErrors.LibraryDoesNotLoad);
        rmSync(join(path, '..'), { recursive: true, force: true });
    });
});

describe.runIf(nativeWorldgenAvailable())('the native noise stack', () => {
    let library: NativeWorldgen;
    beforeAll(() => {
        library = NativeWorldgen.load();
    });
    afterAll(() => library.close());

    it('gives one call per buffer the same bits as one call per position', () => {
        const stack = library.createStack([layer(1, 1 / 64, 1), layer(2, 1 / 32, 0.5), layer(3, 1 / 16, 0.25)]);
        const xyz = positions(1000);
        const out = new Float64Array(1000);
        stack.fill(xyz, out);
        const mismatches = Array.from(out).filter(
            (value, index) =>
                !Object.is(value, stack.get3(xyz[index * 3] ?? 0, xyz[index * 3 + 1] ?? 0, xyz[index * 3 + 2] ?? 0))
        );
        stack.destroy();

        expect(mismatches).toEqual([]);
    });

    it('sums its octaves in single precision, in order', () => {
        const first = library.createStack([layer(4, 1 / 8, 0.75)]);
        const second = library.createStack([layer(5, 1 / 4, 0.3)]);
        const both = library.createStack([layer(4, 1 / 8, 0.75), layer(5, 1 / 4, 0.3)]);
        const xyz = positions(200);
        for (let index = 0; index < 200; index++) {
            const [x, y, z] = [xyz[index * 3] ?? 0, xyz[index * 3 + 1] ?? 0, xyz[index * 3 + 2] ?? 0];
            expect(both.get3(x, y, z)).toBe(Math.fround(first.get3(x, y, z) + second.get3(x, y, z)));
        }
        for (const stack of [first, second, both]) stack.destroy();
    });

    it('answers zero on the integer lattice of a layer with no offset', () => {
        const stack = library.createStack([{ ...layer(6, 1, 1), offsetX: 0, offsetY: 0, offsetZ: 0 }]);
        expect([stack.get3(0, 0, 0), stack.get3(5, -3, 12), stack.get3(-100, 64, 7)]).toEqual([0, 0, 0]);
        stack.destroy();
    });

    it('reads every position before writing over it when the output shares its memory', () => {
        const stack = library.createStack([layer(9, 1, 1)]);
        const xyz = positions(4);
        const separate = new Float64Array(4);
        stack.fill(xyz, separate);
        // The output starts on the second position, so a write would land on unread coordinates.
        const shared = xyz.slice();
        stack.fill(shared, shared.subarray(3, 7));

        expect(Array.from(shared.subarray(3, 7))).toEqual(Array.from(separate));
        stack.destroy();
    });

    it('samples NaN and infinite coordinates without crossing undefined behavior', () => {
        const stack = library.createStack([layer(10, 1, 1)]);
        const odd = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 3e12, -3e12];
        const xyz = Float64Array.from(odd.flatMap((value) => [value, 0.5, value]));
        const out = new Float64Array(odd.length);
        stack.fill(xyz, out);

        expect(Array.from(out)).toEqual(odd.map((value) => stack.get3(value, 0.5, value)));
        stack.destroy();
    });

    describe('where an octave comes closest to its bound', () => {
        /** The gradients Perlin noise picks from, by a permutation value's low four bits. */
        const gradients = [
            [1, 1, 0],
            [-1, 1, 0],
            [1, -1, 0],
            [-1, -1, 0],
            [1, 0, 1],
            [-1, 0, 1],
            [1, 0, -1],
            [-1, 0, -1],
            [0, 1, 1],
            [0, -1, 1],
            [0, 1, -1],
            [0, -1, -1]
        ] as const;

        /**
         * A layer whose table gives each corner of the lattice cell at the origin the gradient that
         * points furthest along `sign` at an offset of `x`, `y` and `z` into the cell.
         */
        const extreme = (sign: number, x: number, y: number, z: number, smearY: number): NativeNoiseLayer => {
            const permutation = Array.from({ length: 256 }, () => 0);
            // Table values that lead every corner to an entry of its own: x picks 10 or 20, then y, then z.
            Object.assign(permutation, { 0: 10, 1: 20, 10: 30, 11: 40, 20: 50, 21: 60 });
            for (const cornerX of [0, 1]) {
                for (const cornerY of [0, 1]) {
                    for (const cornerZ of [0, 1]) {
                        const dots = gradients.map(
                            ([gx, gy, gz]) => sign * (gx * (x - cornerX) + gy * (y - cornerY) + gz * (z - cornerZ))
                        );
                        const entry = 30 + cornerX * 20 + cornerY * 10 + cornerZ;
                        permutation[entry] = dots.indexOf(Math.max(...dots));
                    }
                }
            }
            return { permutation, offsetX: 0, offsetY: 0, offsetZ: 0, frequency: 1, amplitude: 1, smearY };
        };

        /** `clamp(old_blended_noise + offset, min, max)`, whose blend takes both sides from one stack. */
        const clampedNoise = (
            stack: NativeNoiseStack,
            even: NativeNoiseStack,
            offset: number,
            min: number,
            max: number
        ) =>
            library.createProgram({
                nodes: Int32Array.of(11, 1, 5, 6, 0, 0, 9, 2, 4, 0, 0, 0, 6, 0, 0, 1, 0, 0),
                constants: Float64Array.of(1, 1, 1, 1, Math.fround(offset), min, max),
                links: new Int32Array(),
                stacks: [stack, even],
                cacheSlots: 0
            });

        for (const [name, sign, reach, y, smearY, x] of [
            ['a plain octave', 1, 1.036, 0.645, 0, 0.48],
            ['a plain octave below zero', -1, 1.036, 0.645, 0, 0.48],
            ['a smeared octave', 1, 1.53, 0.999, 0.999, 0.35],
            ['a smeared octave below zero', -1, 1.53, 0.999, 0.999, 0.35]
        ] as const) {
            it(`clamps the true value of ${name}`, () => {
                // Smearing snaps the y the corners see down to 0, and leaves the weights the true one.
                const stack = library.createStack([extreme(sign, x, smearY === 0 ? y : 0, 0.5, smearY)]);
                const even = library.createStack([]);
                const value = stack.get3(x, y, 0.5);
                // A limit the value only just passes: a bound under the value would answer the limit.
                const limit = Math.fround(sign * (reach - 1));
                const program = clampedNoise(stack, even, -sign, sign > 0 ? limit : -10, sign > 0 ? 10 : limit);

                expect(sign * value).toBeGreaterThan(reach);
                expect(program.eval(x, y, 0.5)).toBe(Math.fround(value - sign));
                program.destroy();
                for (const each of [stack, even]) each.destroy();
            });
        }
    });

    it('refuses a permutation table of the wrong size and a destroyed stack', () => {
        expect(() => library.createStack([{ ...layer(7, 1, 1), permutation: [1, 2, 3] }])).toThrow(
            NativeWorldgenErrors.InvalidPermutationTable
        );
        const stack = library.createStack([layer(8, 1, 1)]);
        stack.destroy();
        stack.destroy();
        expect(() => stack.get3(0.5, 0.5, 0.5)).toThrow(NativeWorldgenErrors.StackDestroyed);
    });
});

describe.runIf(nativeWorldgenAvailable())('a native terrain', () => {
    let library: NativeWorldgen;
    beforeAll(() => {
        library = NativeWorldgen.load();
    });
    const made: { destroy(): void }[] = [];
    /** Keeps what a test makes, which has to go before the library does. */
    const keep = <T extends { destroy(): void }>(native: T): T => {
        made.push(native);
        return native;
    };
    afterAll(() => {
        for (const native of made) native.destroy();
        library.close();
    });

    /** A sea of 10 rows in a dimension of 16, whose density is one value at every corner of its 4 by 8 cells. */
    const sourceOf = (density: number, xz = 4): NativeTerrainSource => ({
        cells: keep(
            library.createCellProgram({
                // `interpolated`, the kind 3 of cellProgram.ts, of the first input.
                nodes: Int32Array.of(3, 0, 0, 0, 0, 0),
                constants: Float64Array.of(0),
                cellCount: 1,
                xz,
                y: 8
            })
        ),
        inputs: [
            keep(
                library.createProgram({
                    // A constant, the kind 0 of pointProgram.ts.
                    nodes: Int32Array.of(0, 0, 0, 0, 0, 0),
                    constants: Float64Array.of(density),
                    links: Int32Array.of(0),
                    stacks: [],
                    cacheSlots: 0
                })
            )
        ],
        aquifer: undefined,
        minY: 0,
        height: 16,
        seaLevel: 10,
        defaultFluid: NativeFluid.water,
        defaultBlock: NativeFluid.none
    });

    it('fills the sea where the density is not above 0, and the default block where it is', () => {
        const sea = keep(library.createTerrain(sourceOf(-1))).fill(-16, 32, 0, 16, undefined);
        expect(sea.codes).toEqual([NativeFluid.water]);
        expect([...sea.blocks.subarray(0, 16)]).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0]);
        expect(sea.tops.every((top) => top === 9)).toBe(true);
        expect(sea.ticks).toHaveLength(0);
        expect([sea.filledCells, sea.solidCells, sea.openCells]).toEqual([0, 0, 32]);

        const ground = keep(library.createTerrain(sourceOf(0.25))).fill(-16, 32, 4, 20, undefined);
        expect(ground.codes).toEqual([NativeFluid.none]);
        // The dimension ends 12 rows above the first asked for.
        expect(ground.blocks.every((block, index) => block === (index % 20 < 12 ? 1 : 0))).toBe(true);
        expect(ground.tops.every((top) => top === 15)).toBe(true);
        expect([ground.filledCells, ground.solidCells, ground.openCells]).toEqual([0, 32, 0]);
    });

    it('refuses programs that do not make a terrain', () => {
        const source = sourceOf(1);
        const aquifer = { programs: source.inputs, seedLanes: [1, 2, 3, 4] } as const;
        const refused = [
            { ...source, inputs: [] },
            { ...source, aquifer },
            { ...source, height: 12 },
            { ...source, minY: -4 },
            { ...source, defaultFluid: NativeFluid.none },
            { ...source, defaultBlock: 5 },
            sourceOf(1, 5)
        ];
        for (const terrain of refused) {
            expect(() => library.createTerrain(terrain)).toThrow(NativeWorldgenErrors.TerrainNotCreated);
        }
        source.inputs[0]!.destroy();
        expect(() => library.createTerrain(source)).toThrow(NativeWorldgenErrors.TerrainNotCreated);
    });

    it('refuses a beard with fewer values than its rows need, and a destroyed terrain', () => {
        const terrain = keep(library.createTerrain(sourceOf(1)));
        const beard = (rows: number, values: number) => ({ values: new Float32Array(values), minY: 0, sizeY: rows });

        expect(() => terrain.fill(0, 0, 0, 16, beard(2, 511))).toThrow(NativeWorldgenErrors.BeardTooSmall);
        expect(() => terrain.fill(0, 0, 0, 16, beard(2, 512))).not.toThrow();
        terrain.destroy();
        terrain.destroy();
        expect(() => terrain.fill(0, 0, 0, 16, undefined)).toThrow(NativeWorldgenErrors.StackDestroyed);
    });
});

describe.runIf(nativeWorldgenAvailable())('an array shorter than the C reads or writes', () => {
    let library: NativeWorldgen;
    beforeAll(() => {
        library = NativeWorldgen.load();
    });
    afterAll(() => library.close());

    it('is refused as the sine table of a tunnel', () => {
        const start = {
            seed: 5n,
            x: 0,
            y: 40,
            z: 0,
            horizontalRadiusMultiplier: 1,
            verticalRadiusMultiplier: 1,
            thickness: 0.5,
            horizontalRotation: 1,
            verticalRotation: 0.25,
            distance: 100,
            yScale: 1
        };
        expect(library.walkTunnel(start, new Float32Array(65_536), true)).toHaveLength(1);
        expect(() => library.walkTunnel(start, new Float32Array(65_535), true)).toThrow(
            NativeWorldgenErrors.BufferTooSmall
        );
    });

    it('is refused as the blocks of a chunk, before anything past its end is written', () => {
        const height = 16;
        // One op, OP_BLOCK in the C, which puts state 0 in place of every solid block.
        const surface = library.createSurface({
            ops: Int32Array.of(2, 0, 0),
            conditions: new Float64Array(0),
            biomeSets: new Uint32Array(0),
            biomeWords: 0,
            veins: new Float64Array(0),
            programs: [],
            stateCount: 1,
            zoomSeed: [0, 0]
        });
        const frame = new Int32Array(NativeSurfaceLayout.frameFields);
        frame[3] = height;
        // Slot 1 holds stone, and the state that replaces it gets the next slot, 2.
        frame[18] = 2;
        frame[19] = height - 1;
        const columns = new Float64Array(256 * NativeSurfaceLayout.columnFields);
        for (let column = 0; column < 256; column++) columns[column * NativeSurfaceLayout.columnFields] = height - 1;
        const memory = new Uint16Array(256 * height + 1).fill(1);
        const run = (length: number): number =>
            surface.chunk(
                frame,
                columns,
                memory.subarray(0, length),
                Uint8Array.of(0, 2),
                Int32Array.of(-1, 1),
                new Int32Array(0),
                new Uint8Array(0),
                new Int32Array(height * NativeSurfaceLayout.spanFields),
                new Int32Array(256 * height * NativeSurfaceLayout.handedFields)
            );

        expect(() => run(256 * height - 1)).toThrow(NativeWorldgenErrors.BufferTooSmall);
        expect(memory.every((slot) => slot === 1)).toBe(true);
        expect(run(256 * height)).toBe(0);
        expect(memory.lastIndexOf(2)).toBe(256 * height - 1);
        surface.destroy();
    });
});
