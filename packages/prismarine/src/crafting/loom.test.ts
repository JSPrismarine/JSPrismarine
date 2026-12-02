import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import {
    LOOM_BANNER,
    LOOM_DYE,
    LOOM_MAX_LAYERS,
    LOOM_PATTERN,
    loomPatterns,
    loomPreview,
    loomResultNamed,
    pickLoomPattern,
    refreshLoom,
    takeLoomResult
} from './loom';
import { loomContent as content, openLoom as loom } from './loom.test-utils';

/** The layers a banner carries. */
const layersOf = (item: Item | undefined) => item?.getComponents()['minecraft:banner_patterns'];

describe('the loom', () => {
    it('offers the patterns that need no item, or those of the pattern item in its slot', () => {
        const built = content();

        expect(loomPatterns(built, null)).toEqual(['minecraft:stripe_top', 'minecraft:cross']);
        expect(loomPatterns(built, new Item({ name: 'minecraft:flower_banner_pattern', content: built }))).toEqual([
            'minecraft:flower'
        ]);
    });

    it("puts the picked pattern on one banner in the dye's color, spends a banner and a dye, and keeps the pattern item", () => {
        const built = content();
        const open = loom(built, { banners: 3, dyes: 2, flower: true });

        refreshLoom(open, built);
        // A pattern item offers one pattern, which is picked at once.
        expect(open.loomSelection?.selected).toBe(0);

        const made = takeLoomResult(open, built);

        expect(made?.getName()).toBe('minecraft:banner');
        expect(made?.getAmount()).toBe(1);
        expect(layersOf(made)).toEqual([{ pattern: 'minecraft:flower', color: 'red' }]);
        expect(open.inputs.map((item) => item?.getAmount() ?? 0)).toEqual([2, 1, 1]);
        expect(open.loomSelection?.selected).toBe(0);
    });

    it('makes nothing until a pattern is picked from several, and keeps the pick while it is still offered', () => {
        const built = content();
        const open = loom(built, { dyes: 2, banners: 2 });

        refreshLoom(open, built);
        expect(loomPreview(open)).toBeUndefined();

        expect(pickLoomPattern(open, 1)).toBe(true);
        expect(layersOf(loomPreview(open))).toEqual([{ pattern: 'minecraft:cross', color: 'red' }]);
        expect(pickLoomPattern(open, 2)).toBe(false);

        refreshLoom(open, built);
        expect(open.loomSelection?.selected).toBe(1);
    });

    it('clears the pick once the dye runs out', () => {
        const built = content();
        const open = loom(built, { banners: 2 });
        refreshLoom(open, built);
        pickLoomPattern(open, 0);

        expect(takeLoomResult(open, built)).toBeDefined();

        expect(open.inputs[LOOM_DYE]).toBeNull();
        expect(open.loomSelection?.selected).toBe(-1);
        expect(takeLoomResult(open, built)).toBeUndefined();
    });

    it('takes no seventh layer', () => {
        const built = content();
        const open = loom(built);
        const layers = Array.from({ length: LOOM_MAX_LAYERS }, () => ({ pattern: 'minecraft:cross', color: 'blue' }));
        open.inputs[LOOM_BANNER] = open.inputs[LOOM_BANNER]!.withComponents({ 'minecraft:banner_patterns': layers });

        refreshLoom(open, built);
        pickLoomPattern(open, 0);

        expect(loomPreview(open)).toBeUndefined();
        expect(loomResultNamed(open.inputs, built, 'minecraft:stripe_top')).toBeUndefined();
    });

    it('makes a named pattern only while the loom offers it', () => {
        const built = content();
        const open = loom(built);

        expect(layersOf(loomResultNamed(open.inputs, built, 'minecraft:stripe_top'))).toEqual([
            { pattern: 'minecraft:stripe_top', color: 'red' }
        ]);
        expect(loomResultNamed(open.inputs, built, 'minecraft:flower')).toBeUndefined();

        open.inputs[LOOM_PATTERN] = new Item({ name: 'minecraft:flower_banner_pattern', content: built });
        expect(loomResultNamed(open.inputs, built, 'minecraft:flower')).toBeDefined();
    });
});
