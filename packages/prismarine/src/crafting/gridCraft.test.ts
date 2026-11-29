import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import { spendGridCraft } from './gridCraft';
import type { GridCraft } from './gridCraft';

/** A 2x2 grid's slots, which keep what is written to them. */
const gridOf = (...held: (Item | null)[]) => ({
    held,
    get: (slot: number) => held[slot] ?? null,
    set: (slot: number, item: Item | null) => {
        held[slot] = item;
    }
});

/** One craft of a recipe that takes one item from each slot it names and leaves `remainder`. */
const craftOf = (consumed: number[], remainder: (Item | null)[] = []): GridCraft => ({
    recipeId: 'minecraft:test',
    output: new Item({ name: 'minecraft:cake', count: 1 }),
    consumed,
    remainder: consumed.map((_, slot) => remainder[slot] ?? null)
});

const shown = (items: readonly (Item | null)[]) =>
    items.map((item) => (item === null ? null : [item.getName(), item.getAmount()]));

describe('spendGridCraft', () => {
    it('takes one craft from each slot the recipe uses, and empties a slot it uses up', () => {
        const grid = gridOf(
            new Item({ name: 'minecraft:oak_planks', count: 3 }),
            new Item({ name: 'minecraft:oak_planks', count: 1 }),
            null,
            new Item({ name: 'minecraft:stick', count: 5 })
        );

        const spent = spendGridCraft(grid, craftOf([1, 1, 0, 0]), () => {});

        expect(shown(grid.held)).toEqual([['minecraft:oak_planks', 2], null, null, ['minecraft:stick', 5]]);
        expect(spent.map((item) => item.getAmount())).toEqual([3, 1]);
    });

    it('leaves a remainder in the slot it came from, or elsewhere when the slot still holds something else', () => {
        const grid = gridOf(
            new Item({ name: 'minecraft:milk_bucket', count: 1 }),
            new Item({ name: 'minecraft:honey_bottle', count: 2 })
        );
        const elsewhere: Item[] = [];

        spendGridCraft(
            grid,
            craftOf(
                [1, 1],
                [
                    new Item({ name: 'minecraft:bucket', count: 1 }),
                    new Item({ name: 'minecraft:glass_bottle', count: 1 })
                ]
            ),
            (left) => void elsewhere.push(left)
        );

        expect(shown(grid.held)).toEqual([
            ['minecraft:bucket', 1],
            ['minecraft:honey_bottle', 1]
        ]);
        expect(shown(elsewhere)).toEqual([['minecraft:glass_bottle', 1]]);
    });
});
