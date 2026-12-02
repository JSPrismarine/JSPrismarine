import { describe, expect, it } from 'vitest';

import { loadRecipes } from '@jsprismarine/recipes';
import type { Recipe } from '@jsprismarine/recipes';

import { Item } from '../item/Item';
import { placeInGrid, placeRecipe } from './placeRecipe';
import type { PlacementInventory, PlacementMenu, PlacementSlot } from './placeRecipe';
import { recipePlacementOf } from './recipePlacement';

const recipes = loadRecipes([
    [
        'minecraft:torch',
        {
            type: 'minecraft:crafting_shaped',
            key: { '#': 'minecraft:stick', X: 'minecraft:coal' },
            pattern: ['X', '#'],
            result: { count: 4, id: 'minecraft:torch' }
        }
    ]
]).book;
const torch: Recipe = recipes.recipes[0]!;

const stack = (name: string, count: number): Item => new Item({ name, count });

/** The player's 36 slots as an array, with what did not fit kept aside. */
const inventoryOf = (...items: Item[]) => {
    const slots: (Item | null)[] = Array.from({ length: 36 }, (_, slot) => items[slot] ?? null);
    const dropped: Item[] = [];
    const inventory: PlacementInventory = {
        size: slots.length,
        get: (slot) => slots[slot] ?? null,
        set: (slot, item) => {
            slots[slot] = item;
        },
        putBack: (item) => {
            const free = slots.indexOf(null);
            if (free === -1) dropped.push(item);
            else slots[free] = item;
        }
    };
    const count = (name: string) =>
        slots.reduce((sum, item) => sum + (item?.getName() === name ? item.getAmount() : 0), 0);
    return { inventory, slots, dropped, count };
};

/** The inventory's 2x2 grid, which matches the torch while it holds coal over a stick. */
const gridOf = () => {
    const cells: (Item | null)[] = [null, null, null, null];
    const inputs: PlacementSlot[] = cells.map((_, slot) => ({
        get: () => cells[slot] ?? null,
        set: (item) => {
            cells[slot] = item;
        }
    }));
    const menu: PlacementMenu = {
        width: 2,
        height: 2,
        inputs,
        cleared: inputs,
        counted: () => cells.flatMap((item) => item ?? []),
        recipeMatches: () => cells[0]?.getName() === 'minecraft:coal' && cells[2]?.getName() === 'minecraft:stick'
    };
    const shown = () => cells.map((item) => (item === null ? null : `${item.getName()} x${item.getAmount()}`));
    return { menu, shown };
};

describe('placing a recipe from the book', () => {
    it('fills one craft, a craft more on each click, and as many as the inventory holds with a shift-click', () => {
        const placement = recipePlacementOf(torch)!;
        const { inventory, count } = inventoryOf(stack('minecraft:coal', 3), stack('minecraft:stick', 5));
        const { menu, shown } = gridOf();

        expect(placeRecipe(menu, inventory, placement, false, false)).toBe('placed');
        expect(shown()).toEqual(['minecraft:coal x1', null, 'minecraft:stick x1', null]);
        expect(placeRecipe(menu, inventory, placement, false, false)).toBe('placed');
        expect(shown()).toEqual(['minecraft:coal x2', null, 'minecraft:stick x2', null]);

        // The coal runs out at three, which a shift-click fills to.
        expect(placeRecipe(menu, inventory, placement, true, false)).toBe('placed');
        expect(shown()).toEqual(['minecraft:coal x3', null, 'minecraft:stick x3', null]);
        expect(count('minecraft:coal')).toBe(0);
        expect(count('minecraft:stick')).toBe(2);
        // A grid that already holds all the inventory makes is left as it is.
        expect(placeRecipe(menu, inventory, placement, false, false)).toBe('unchanged');
    });

    it('empties the grid into the inventory for a ghost when the inventory holds too little', () => {
        const placement = recipePlacementOf(torch)!;
        const { inventory, count } = inventoryOf(stack('minecraft:coal', 1));
        const { menu, shown } = gridOf();
        menu.inputs[1]!.set(stack('minecraft:dirt', 2));

        expect(placeRecipe(menu, inventory, placement, false, false)).toBe('ghost');
        expect(shown()).toEqual([null, null, null, null]);
        expect(count('minecraft:dirt')).toBe(2);
    });

    it('leaves a grid whose stacks would not fit back, unless the player is in creative', () => {
        const placement = recipePlacementOf(torch)!;
        const full = Array.from({ length: 36 }, (_, slot) =>
            slot === 0
                ? stack('minecraft:coal', 1)
                : slot === 1
                  ? stack('minecraft:stick', 1)
                  : stack('minecraft:dirt', 64)
        );
        const { inventory, dropped } = inventoryOf(...full);
        const { menu, shown } = gridOf();
        menu.inputs[1]!.set(stack('minecraft:cobblestone', 1));

        expect(placeRecipe(menu, inventory, placement, false, false)).toBe('unchanged');
        expect(shown()[1]).toBe('minecraft:cobblestone x1');

        // In creative the cobblestone has nowhere to go but the world.
        expect(placeRecipe(menu, inventory, placement, false, true)).toBe('placed');
        expect(shown()).toEqual(['minecraft:coal x1', null, 'minecraft:stick x1', null]);
        expect(dropped.map((item) => item.getName())).toEqual(['minecraft:cobblestone']);
    });

    it('centers a layout less than half the grid, and starts a larger one at the corner', () => {
        const at = (width: number, height: number, cells: number): number[] => {
            const placed: number[] = [];
            placeInGrid(
                3,
                3,
                width,
                height,
                Array.from({ length: cells }, (_, cell) => cell),
                (_, index) => placed.push(index)
            );
            return placed;
        };
        expect(at(1, 1, 1)).toEqual([4]);
        expect(at(2, 2, 4)).toEqual([0, 1, 3, 4]);
        expect(at(1, 2, 2)).toEqual([1, 4]);
        expect(at(3, 3, 9)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    });
});
