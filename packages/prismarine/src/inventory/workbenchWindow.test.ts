import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import { clickWindow } from './containerClicks';
import type { ContainerClick } from './containerClicks';
import HumanInventory from './HumanInventory';
import { workbenchWindow } from './workbenchWindow';

/** A crafting table's window over a fresh inventory and an empty 3x3 grid. */
const scene = () => {
    const inventory = new HumanInventory();
    const grid: (Item | null)[] = Array.from({ length: 9 }, () => null);
    const window = workbenchWindow(inventory, {
        get: (slot) => grid[slot] ?? null,
        set: (slot, item) => {
            grid[slot] = item;
        }
    });
    const click = (slot: number, button: number, input: ContainerClick['input'] = 'pickup') =>
        clickWindow(window, { slot, button, input }, false);
    return { inventory, grid, click };
};

/** The window's own numbers: the grid from 1, the main inventory from 10, the hotbar from 37. */
const GRID = 1;
const MAIN = 10;
const HOTBAR = 37;

describe('workbenchWindow', () => {
    it('shift-clicks a stack of the inventory into the grid first', () => {
        const { inventory, grid, click } = scene();
        inventory.container('inventory').set(9, new Item({ name: 'minecraft:oak_planks', count: 8 }));

        click(MAIN, 0, 'quickMove');

        expect([grid[0]?.getAmount(), inventory.container('inventory').get(9)]).toEqual([8, null]);
    });

    it('moves a stack between the main inventory and the hotbar only when none of it fits the grid', () => {
        const { inventory, grid, click } = scene();
        for (let slot = 0; slot < 9; slot++) grid[slot] = new Item({ name: 'minecraft:stone', count: 64 });
        inventory.container('inventory').set(0, new Item({ name: 'minecraft:stick', count: 3 }));

        click(HOTBAR, 0, 'quickMove');

        expect([inventory.container('inventory').get(0), inventory.container('inventory').get(9)?.getAmount()]).toEqual(
            [null, 3]
        );
    });

    it('tops up the grid first, then shift-clicks again and puts the rest in the hotbar, as vanilla repeats it', () => {
        const { inventory, grid, click } = scene();
        grid[0] = new Item({ name: 'minecraft:oak_planks', count: 63 });
        for (let slot = 1; slot < 9; slot++) grid[slot] = new Item({ name: 'minecraft:stone', count: 64 });
        inventory.container('inventory').set(9, new Item({ name: 'minecraft:oak_planks', count: 8 }));

        click(MAIN, 0, 'quickMove');

        // The first pass tops the grid's stack up and stops there, since the grid took some; the
        // second finds the grid full and falls back to the hotbar.
        expect([
            grid[0]?.getAmount(),
            inventory.container('inventory').get(9),
            inventory.container('inventory').get(0)?.getAmount()
        ]).toEqual([64, null, 7]);
    });

    it("moves the grid's stacks into the inventory, and takes no click on the result", () => {
        const { inventory, grid, click } = scene();
        grid[4] = new Item({ name: 'minecraft:stick', count: 2 });

        click(GRID + 4, 0, 'quickMove');

        expect([grid[4], inventory.container('inventory').get(9)?.getAmount()]).toEqual([null, 2]);
        expect(click(0, 0).applied).toBe(false);
    });
});
