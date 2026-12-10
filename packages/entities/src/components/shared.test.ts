import { describe, expect, it } from 'vitest';

import { normalizedItemIdentifier, parseTimeRange } from './shared';

describe('normalizedItemIdentifier', () => {
    it('adds the default namespace', () => {
        expect(normalizedItemIdentifier('bone')).toBe('minecraft:bone');
        expect(normalizedItemIdentifier('test:thing')).toBe('test:thing');
    });

    it('reads a legacy pack name as the modern item a held stack arrives as', () => {
        // The cat and ocelot tame and trust with `fish`, which a player holds as cod.
        expect(normalizedItemIdentifier('fish')).toBe('minecraft:cod');
        expect(normalizedItemIdentifier('minecraft:appleEnchanted')).toBe('minecraft:enchanted_golden_apple');
        expect(normalizedItemIdentifier('muttonRaw')).toBe('minecraft:mutton');
    });
});

describe('parseTimeRange', () => {
    it('reads a number, a two-number list and the FloatRange object', () => {
        expect(parseTimeRange(15)).toEqual([15, 15]);
        expect(parseTimeRange([2, 5])).toEqual([2, 5]);
        // 1.26.70's vanilla piglin writes its zombification timer this way.
        expect(parseTimeRange({ min: 15, max: 15 })).toEqual([15, 15]);
        expect(parseTimeRange({ min: 1.5, max: 3 })).toEqual([1.5, 3]);
        expect(parseTimeRange({ range_min: 2, range_max: 4 })).toEqual([2, 4]);
    });

    it('reads a side the object leaves out the way one number reads', () => {
        // The llama's ranged attack writes `"attack_range": { "max": 64.0 }`.
        expect(parseTimeRange({ max: 64 })).toEqual([0, 64]);
        expect(parseTimeRange({ min: 3 })).toEqual([3, 3]);
        expect(parseTimeRange({ range_min: 3 })).toEqual([3, 3]);
    });
});
