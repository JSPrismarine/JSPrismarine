import { upgradeSeedTo128bit, Xoroshiro128PlusPlus } from '@jsprismarine/worldgen';
import { describe, expect, it } from 'vitest';

import { randomBetweenInclusive, randomWeighted, WorldgenRandom } from './WorldgenRandom';

describe('WorldgenRandom', () => {
    // The values Java produces live in `vectors.test.ts`. These cover the properties the
    // decoration pass relies on, which a matching value alone would not show.
    it('leaves the world seed untouched at the origin chunk', () => {
        // `chunkX * xScale + chunkZ * zScale ^ seed` is just the seed when both are zero.
        expect(new WorldgenRandom().setDecorationSeed(1234n, 0, 0)).toBe(1234n);
    });

    it('gives a different population seed to each chunk', () => {
        const seeds = new Set<bigint>();
        for (let chunkX = 0; chunkX < 4; chunkX++) {
            for (let chunkZ = 0; chunkZ < 4; chunkZ++) {
                seeds.add(new WorldgenRandom().setDecorationSeed(99n, chunkX * 16, chunkZ * 16));
            }
        }
        expect(seeds.size).toBe(16);
    });

    it('derives the same population seed for the same chunk and world seed', () => {
        const first = new WorldgenRandom().setDecorationSeed(-512n, 48, -80);
        const second = new WorldgenRandom().setDecorationSeed(-512n, 48, -80);
        expect(second).toBe(first);
    });

    it('separates feature streams by index and by step', () => {
        const populationSeed = new WorldgenRandom().setDecorationSeed(7n, 16, 32);
        const draw = (index: number, step: number) => {
            const random = new WorldgenRandom();
            random.setFeatureSeed(populationSeed, index, step);
            return random.nextInt();
        };

        expect(draw(0, 0)).not.toBe(draw(1, 0));
        expect(draw(0, 0)).not.toBe(draw(0, 1));
        expect(draw(0, 0)).toBe(draw(0, 0));
        // Step 1 index 0 and step 0 index 10000 collide by construction, as they do in Java.
        expect(draw(0, 1)).toBe(draw(10000, 0));
    });

    it('runs java.util.Random formulas over the Xoroshiro bit stream', () => {
        // A plain Xoroshiro source would answer differently from the first float onward, which is
        // the mistake this class exists to prevent.
        const worldgen = new WorldgenRandom(42n);
        const legacy = new WorldgenRandom(42n, 'legacy');
        expect(worldgen.nextFloat()).not.toBe(legacy.nextFloat());
    });

    it('draws what java.util.Random derives from the high bits of each output', () => {
        // Java's formulas over the BigInt generator, one output a `next(bits)`.
        const seed = -8_123_456_789_012_345n;
        const { seedLo, seedHi } = upgradeSeedTo128bit(seed);
        const generator = new Xoroshiro128PlusPlus(seedLo, seedHi);
        const next = (bits: number): number =>
            Number(BigInt.asIntN(32, BigInt.asUintN(64, generator.nextLong()) >> BigInt(64 - bits)));
        const bounded = (bound: number): number => {
            if ((bound & (bound - 1)) === 0) return Number((BigInt(bound) * BigInt(next(31))) >> 31n);
            for (;;) {
                const sample = next(31);
                const value = sample % bound;
                if (((sample - value + (bound - 1)) | 0) >= 0) return value;
            }
        };

        const random = new WorldgenRandom(seed);
        const bounds = [1, 2, 3, 7, 16, 100, 1 << 20, 1 << 30, 0x40000001, 0x7fffffff];
        for (let draw = 0; draw < 5000; draw++) {
            const bound = bounds[draw % bounds.length] ?? 1;
            expect(random.nextIntBounded(bound)).toBe(bounded(bound));
            expect(random.nextInt()).toBe(next(32));
            expect(random.nextFloat()).toBe(Math.fround(next(24) * Math.fround(5.9604645e-8)));
            expect(random.nextDouble()).toBe((next(26) * 2 ** 27 + next(27)) * 1.110223e-16);
            expect(random.nextBoolean()).toBe(next(1) !== 0);
        }
    });

    it('reseeds rather than continuing the stream', () => {
        const random = new WorldgenRandom(5n);
        const first = random.nextInt();
        random.nextInt();
        random.setSeed(5n);
        expect(random.nextInt()).toBe(first);
    });

    it.each(['legacy', 'xoroshiro'] as const)('restores %s state including the Gaussian cache', (algorithm) => {
        const first = new WorldgenRandom(1234n, algorithm);
        first.nextGaussian();
        const state = JSON.parse(JSON.stringify(first.saveState()));
        const expected = [first.nextGaussian(), first.nextLong().toString()];

        const restored = new WorldgenRandom(0n, algorithm);
        restored.restoreState(state);

        expect([restored.nextGaussian(), restored.nextLong().toString()]).toEqual(expected);
    });

    it('keeps the cached Gaussian across a reseed, as Java does', () => {
        const random = new WorldgenRandom(77n);
        const reference = new WorldgenRandom(77n);
        reference.nextGaussian();
        const cached = reference.nextGaussian();

        random.nextGaussian();
        random.setSeed(5n);

        expect(random.nextGaussian()).toBe(cached);
        expect(random.nextInt()).toBe(new WorldgenRandom(5n).nextInt());
    });

    it('leaves the stream as it was when a state is refused', () => {
        const random = new WorldgenRandom(1234n);
        const state = random.saveState();

        expect(() => random.restoreState({ ...state, gaussian: { version: 2 } })).toThrow(TypeError);
        expect(random.saveState()).toEqual(state);
    });

    it('does not restore a state from another backing algorithm', () => {
        const random = new WorldgenRandom(1234n, 'legacy');

        expect(() => random.restoreState(new WorldgenRandom(1234n).saveState())).toThrow(TypeError);
    });

    it('draws every integer of an inclusive range and nothing outside it', () => {
        const random = new WorldgenRandom(1n);
        const seen = new Set<number>();
        for (let draw = 0; draw < 2000; draw++) seen.add(randomBetweenInclusive(random, -3, 3));
        expect([...seen].sort((a, b) => a - b)).toEqual([-3, -2, -1, 0, 1, 2, 3]);
    });

    it('selects weighted entries in proportion to their weights', () => {
        const random = new WorldgenRandom(3n);
        const entries = [
            { value: 'common', weight: 9 },
            { value: 'rare', weight: 1 }
        ];
        let rare = 0;
        for (let draw = 0; draw < 10000; draw++) if (randomWeighted(entries, random) === 'rare') rare++;
        expect(rare).toBeGreaterThan(800);
        expect(rare).toBeLessThan(1200);
    });

    it('rejects an empty weighted list rather than returning nothing', () => {
        expect(() => randomWeighted([], new WorldgenRandom())).toThrow(RangeError);
    });
});
