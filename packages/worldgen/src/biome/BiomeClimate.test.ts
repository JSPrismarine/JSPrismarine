import { describe, expect, it } from 'vitest';

import { LegacyRandomSource } from '../random/LegacyRandomSource';
import type { BiomeClimate, TemperatureModifier } from './BiomeClimate';
import { canBeColdEnoughToSnow, coldEnoughToSnow, parseBiomeClimate } from './BiomeClimate';

const climate = (temperature: number, modifier: TemperatureModifier = 'none'): BiomeClimate =>
    parseBiomeClimate({ temperature, temperature_modifier: modifier });

describe('canBeColdEnoughToSnow', () => {
    it('is true for every biome that is cold enough somewhere', () => {
        const random = new LegacyRandomSource(5n);
        // Around the warmest biome that still snows under the Overworld's ceiling, which is where a
        // bound that leaves out some of the noise would be wrong.
        let warmest = 0;
        for (let sample = 0; sample < 40000; sample++) {
            const temperature = 0.42 + (sample % 100) / 1000;
            const x = random.nextIntBounded(200000) - 100000;
            const z = random.nextIntBounded(200000) - 100000;
            if (!coldEnoughToSnow(climate(temperature), x, 319, z, 63)) continue;

            warmest = Math.max(warmest, temperature);
            expect(canBeColdEnoughToSnow(climate(temperature), 320, 63)).toBe(true);
        }

        // The noise lifts the top block at least 4 blocks at some of these positions.
        expect(warmest).toBeGreaterThan(0.15 + ((319 + 4 - 80) * 0.05) / 40);
    });

    it('is false for the biomes that are never cold, by the height of the dimension', () => {
        const river = climate(0.5);
        expect(canBeColdEnoughToSnow(river, 320, 63)).toBe(false);
        expect(canBeColdEnoughToSnow(river, 1024, 63)).toBe(true);
        expect(coldEnoughToSnow(river, 0, 1023, 0, 63)).toBe(true);
    });

    it('goes by the temperature alone where no block is high enough to be colder', () => {
        for (const temperature of [-0.7, 0, 0.1499, 0.15, 0.2, 2]) {
            expect(canBeColdEnoughToSnow(climate(temperature), 32, 63)).toBe(
                coldEnoughToSnow(climate(temperature), 8, 31, 8, 63)
            );
        }
    });

    it('is true for a biome with the frozen modifier, which is colder in places than its temperature', () => {
        expect(canBeColdEnoughToSnow(climate(0.8, 'frozen'), 32, 63)).toBe(true);
    });
});
