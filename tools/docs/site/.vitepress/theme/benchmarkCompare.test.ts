import { describe, expect, it } from 'vitest';

import { compareMedians } from './benchmarkCompare.ts';

describe('compareMedians', () => {
    it('counts medians within 5% as even, and otherwise favors the side the figure prefers', () => {
        expect(compareMedians(100, 104, 'lower').verdict).toBe('same');
        expect(compareMedians(100, 200, 'lower')).toEqual({ ratio: 2, verdict: 'ahead', ours: 100, theirs: 200 });
        expect(compareMedians(100, 200, 'higher').verdict).toBe('behind');
        expect(compareMedians(100, 200, 'neither').verdict).toBeNull();
    });

    it('still judges a zero on either side, with no ratio, and calls two zeros even', () => {
        expect(compareMedians(0, 38, 'lower')).toEqual({ ratio: null, verdict: 'ahead', ours: 0, theirs: 38 });
        expect(compareMedians(31, 0, 'lower')).toMatchObject({ ratio: null, verdict: 'behind' });
        expect(compareMedians(0, 0, 'lower')).toMatchObject({ ratio: null, verdict: 'same' });
    });
});
