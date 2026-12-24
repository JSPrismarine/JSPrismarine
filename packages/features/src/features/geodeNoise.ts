import type { Noise } from '@jsprismarine/worldgen';
import { LegacyRandomSource, NormalNoise } from '@jsprismarine/worldgen';
import { nativeWorldgen, NativeStackNoise, withNativeStack } from '@jsprismarine/worldgen/noise/nativeNoise';

// `NormalNoise.createParity(-4, 1.0)`: one octave at frequency 2^-4 under the pre-1.18
// normalization, which `@jsprismarine/worldgen` spells as `normalize: 'legacy'`.
const GEODE_NOISE = new NormalNoise({
    baseOctave: -4,
    octaveCount: 1,
    baseAmplitude: 1,
    normalize: 'legacy',
    amplitudeModifiers: [1]
});

/** The noise of the world the last geode was placed in. Its seed is all that decides it. */
let latest: { readonly seed: bigint; readonly noise: Noise } | undefined;

/** The noise that wrinkles every geode of a world, which only the world's seed decides. */
export const geodeNoise = (seed: bigint): Noise => {
    if (latest?.seed !== seed) {
        const noise = GEODE_NOISE.create(new LegacyRandomSource(seed));
        const library = nativeWorldgen();
        latest = { seed, noise: library === undefined ? noise : withNativeStack(library, noise) };
    }
    return latest.noise;
};

/** Samples a noise at the blocks of a row along x, in one native call where the library is loaded. */
export class NoiseRow {
    /** The noise at each block of the row {@link sample} was last asked for. */
    public readonly values: Float64Array;
    private readonly positions: Float64Array;

    public constructor(
        private readonly noise: Noise,
        length: number
    ) {
        this.values = new Float64Array(length);
        this.positions = new Float64Array(noise instanceof NativeStackNoise ? length * 3 : 0);
    }

    /** Fills {@link values} for the row that starts at a block. */
    public sample(x: number, y: number, z: number): void {
        const { noise, values, positions } = this;
        if (!(noise instanceof NativeStackNoise)) {
            for (let at = 0; at < values.length; at++) values[at] = noise.get3(x + at, y, z);
            return;
        }
        for (let at = 0; at < values.length; at++) {
            positions[at * 3] = x + at;
            positions[at * 3 + 1] = y;
            positions[at * 3 + 2] = z;
        }
        noise.native.fill(positions, values);
    }
}
