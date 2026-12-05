import { describe, expect, it } from 'vitest';

import { worldSeedOf } from '../utils/Seed';
import { scriptRandomSeed } from './scriptRandomSeed';

/** A source that counts its draws and gives each a value of its own. */
const counting = () => {
    let draws = 0;
    return { random: () => (++draws % 16) / 16, draws: () => draws };
};

describe('scriptRandomSeed', () => {
    it('draws a new seed from the server source at each load when unset', () => {
        const source = counting();
        const seed = scriptRandomSeed(undefined, 5n, source.random);
        const first = seed();
        const second = seed();
        expect(second).not.toBe(first);
        // Two 32-bit halves per seed.
        expect(source.draws()).toBe(4);
    });

    it("gives the level's own seed for world, and draws nothing", () => {
        const source = counting();
        const seed = scriptRandomSeed('world', 5n, source.random);
        expect([seed(), seed()]).toEqual([5n, 5n]);
        expect(source.draws()).toBe(0);
    });

    it('gives a fixed seed read as a world seed is, the same at every load', () => {
        const source = counting();
        for (const setting of [42, '42', '8475011743740320021', 'glacier']) {
            const seed = scriptRandomSeed(setting, 5n, source.random);
            expect([seed(), seed()]).toEqual([worldSeedOf(setting), worldSeedOf(setting)]);
        }
        expect(source.draws()).toBe(0);
    });
});
