import { describe, expect, it } from 'vitest';

import { accountItem, biggestCraftableStack, pickIngredients } from './stackedContents';
import type { IngredientTest, StackedItems } from './stackedContents';

const contentsOf = (counts: Record<string, number>): StackedItems<string> => {
    const contents: StackedItems<string> = new Map();
    for (const [item, count] of Object.entries(counts)) accountItem(contents, item, count);
    return contents;
};

const accepting =
    (...items: string[]): IngredientTest<string> =>
    (item) =>
        items.includes(item);

const planks = accepting('oak_planks', 'spruce_planks');

describe('stacked contents', () => {
    it('draws every craft of an ingredient from one item type', () => {
        const mixed = contentsOf({ oak_planks: 3, spruce_planks: 3 });
        expect(biggestCraftableStack(mixed, [planks, planks]).crafts).toBe(3);
        expect(pickIngredients(mixed, [planks, planks], 4)).toBeUndefined();

        // Five of one kind give two cells two crafts each, not two and a half.
        expect(biggestCraftableStack(contentsOf({ oak_planks: 5 }), [planks, planks]).crafts).toBe(2);
        expect(biggestCraftableStack(contentsOf({ oak_planks: 6 }), [planks, planks])).toEqual({
            crafts: 3,
            picked: ['oak_planks', 'oak_planks']
        });
    });

    it('moves a broad ingredient off the only item a narrow one takes', () => {
        const contents = contentsOf({ coal: 1, charcoal: 1 });
        const broad = accepting('coal', 'charcoal');
        const narrow = accepting('coal');

        expect(pickIngredients(contents, [broad, narrow], 1)).toEqual(['charcoal', 'coal']);
        // The counts are put back after each attempt.
        expect(contents).toEqual(contentsOf({ coal: 1, charcoal: 1 }));
    });

    it('crafts nothing when an ingredient has no item, and anything with no ingredients', () => {
        expect(biggestCraftableStack(contentsOf({ stick: 4 }), [accepting('coal')]).crafts).toBe(0);
        expect(pickIngredients(contentsOf({}), [], 1)).toEqual([]);
    });
});
