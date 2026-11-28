import { describe, expect, it } from 'vitest';

import { javaPackMergesOf, mergeIndexOf } from './javaPackMerges';

describe('javaPackMergesOf', () => {
    it('reads each merge, and leaves out an entry that names no pattern', () => {
        expect(
            javaPackMergesOf([
                { addons: ['furniture-*', 7, ''], name: 'Furniture', description: 'Chairs', icon: 'icons/f.png' },
                { addons: [] },
                { name: 'No addons' },
                'not a merge',
                { addons: ['lamps'], name: 3 }
            ])
        ).toEqual([
            { addons: ['furniture-*'], name: 'Furniture', description: 'Chairs', icon: 'icons/f.png' },
            { addons: ['lamps'] }
        ]);
        expect(javaPackMergesOf('furniture-*')).toEqual([]);
    });
});

describe('mergeIndexOf', () => {
    const merges = javaPackMergesOf([{ addons: ['furniture-*'] }, { addons: ['furniture-lamps', 'decor/**'] }]);

    it('gives an addon the first merge whose patterns match its key', () => {
        expect(mergeIndexOf(merges, 'furniture-chairs')).toBe(0);
        expect(mergeIndexOf(merges, 'furniture-lamps')).toBe(0);
        expect(mergeIndexOf(merges, 'decor/vases/blue')).toBe(1);
        expect(mergeIndexOf(merges, 'lamps')).toBeUndefined();
    });
});
