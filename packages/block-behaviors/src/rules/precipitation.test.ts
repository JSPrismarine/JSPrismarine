import { describe, expect, it } from 'vitest';

import { cauldronUnderPrecipitation } from './precipitation';

/** A Bedrock cauldron holding `liquid` to `fill_level`. */
const cauldron = (fill_level: number, cauldron_liquid = 'water') => ({
    identifier: 'minecraft:cauldron',
    states: { fill_level, cauldron_liquid }
});

/** A float draw that answers `value` and counts how often it was drawn. */
const draws = (value: number) => {
    const drawn = { count: 0 };
    const next = (): number => {
        drawn.count++;
        return value;
    };
    return { drawn, next };
};

describe('cauldronUnderPrecipitation', () => {
    it('fills an empty cauldron a level with water in the rain and with powder snow in the snow, on a lucky draw', () => {
        expect(cauldronUnderPrecipitation(cauldron(0), 'rain', () => 0.01)).toEqual({
            fill_level: 2,
            cauldron_liquid: 'water'
        });
        expect(cauldronUnderPrecipitation(cauldron(0), 'snow', () => 0.09)).toEqual({
            fill_level: 2,
            cauldron_liquid: 'powder_snow'
        });
    });

    it('leaves an empty cauldron dry on any other draw, which Java takes at 5 % for rain and 10 % for snow', () => {
        expect(cauldronUnderPrecipitation(cauldron(0), 'rain', () => 0.06)).toBeUndefined();
        expect(cauldronUnderPrecipitation(cauldron(0), 'snow', () => 0.11)).toBeUndefined();
    });

    it("tops up a cauldron of the weather's own until it is full, and draws for one that cannot take more", () => {
        expect(cauldronUnderPrecipitation(cauldron(2), 'rain', () => 0)).toEqual({
            fill_level: 4,
            cauldron_liquid: 'water'
        });
        const full = draws(0);
        expect(cauldronUnderPrecipitation(cauldron(6), 'rain', full.next)).toBeUndefined();
        expect(full.drawn.count).toBe(1);
        expect(cauldronUnderPrecipitation(cauldron(2), 'snow', () => 0)).toBeUndefined();
    });

    it('reads an odd fill level an older world saved as the Java level it is part of, not as empty', () => {
        expect(cauldronUnderPrecipitation(cauldron(3), 'rain', () => 0)).toEqual({
            fill_level: 6,
            cauldron_liquid: 'water'
        });
    });

    it('draws nothing for a lava cauldron or a block that is no cauldron', () => {
        const lava = draws(0);
        expect(cauldronUnderPrecipitation(cauldron(6, 'lava'), 'rain', lava.next)).toBeUndefined();
        expect(
            cauldronUnderPrecipitation({ identifier: 'minecraft:stone', states: {} }, 'rain', lava.next)
        ).toBeUndefined();
        expect(lava.drawn.count).toBe(0);
    });
});
