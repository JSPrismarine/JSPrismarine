import { LegacyRandomSource, NormalNoise } from '@jsprismarine/worldgen';
import type { Noise } from '@jsprismarine/worldgen';
import { nativeWorldgen, NativeStackNoise } from '@jsprismarine/worldgen/noise/nativeNoise';
import { describe, expect, it } from 'vitest';

import { geodeNoise, NoiseRow } from './geodeNoise';

/** Java's `NormalNoise.createParity(-4, 1.0)` in TypeScript, which a geode's noise mirrors. */
const plainNoise = (seed: bigint): Noise =>
    new NormalNoise({
        baseOctave: -4,
        octaveCount: 1,
        baseAmplitude: 1,
        normalize: 'legacy',
        amplitudeModifiers: [1]
    }).create(new LegacyRandomSource(seed));

const CORNERS = [
    [0, 0, 0],
    [-517, -58, 1203],
    [29_999_950, 30, -29_999_990]
] as const;

/** The rows two noises give from the same corners, one row up and one row on from each. */
const rowsOf = (noise: Noise, length: number): number[][] => {
    const row = new NoiseRow(noise, length);
    return CORNERS.flatMap(([x, y, z]) =>
        [0, 1, 2, 3].map((side) => {
            row.sample(x, y + (side & 1), z + (side >> 1));
            return [...row.values];
        })
    );
};

describe('the noise of a geode', () => {
    it('runs in the native library where there is one', () => {
        expect(geodeNoise(5n) instanceof NativeStackNoise).toBe(nativeWorldgen() !== undefined);
    });

    it('gives a row the same bits in the library, in TypeScript and block by block', () => {
        const plain = plainNoise(5n);
        const blockByBlock = CORNERS.flatMap(([x, y, z]) =>
            [0, 1, 2, 3].map((side) =>
                Array.from({ length: 33 }, (_, at) => plain.get3(x + at, y + (side & 1), z + (side >> 1)))
            )
        );
        expect(rowsOf(geodeNoise(5n), 33)).toEqual(blockByBlock);
        expect(rowsOf(plain, 33)).toEqual(blockByBlock);
    });

    it('is made once for a world, and again when another world asks', () => {
        const first = geodeNoise(1n);
        expect(geodeNoise(1n)).toBe(first);
        expect(rowsOf(geodeNoise(2n), 4)).toEqual(rowsOf(plainNoise(2n), 4));
        expect(rowsOf(geodeNoise(1n), 4)).toEqual(rowsOf(plainNoise(1n), 4));
    });
});
