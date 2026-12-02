import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import { clickWindow } from './containerClicks';
import type { ContainerClick } from './containerClicks';
import type { OpenContainerSlots } from './containerStore';
import { crafterWindow } from './crafterWindow';
import HumanInventory from './HumanInventory';

/** A crafter's nine slots, which keep what is written to them. */
const gridSlots = (): OpenContainerSlots & { held: (Item | null)[] } => {
    const held: (Item | null)[] = Array.from({ length: 9 }, () => null);
    return {
        held,
        size: held.length,
        get: (slot) => held[slot] ?? null,
        set: (slot, item) => {
            held[slot] = item;
        },
        rollBack: () => {},
        commit: () => {}
    };
};

/** A crafter's window with `disabled` turned off, over an inventory whose first hotbar slot holds four planks. */
const scene = (disabled: readonly number[]) => {
    const inventory = new HumanInventory();
    inventory.container('inventory').set(0, new Item({ name: 'minecraft:oak_planks', count: 4 }));
    const grid = gridSlots();
    const window = crafterWindow(grid, inventory, new Set(disabled));
    const click = (slot: number, button: number, input: ContainerClick['input'] = 'pickup') =>
        clickWindow(window, { slot, button, input }, false);
    const count = (item: Item | null | undefined) => item?.getAmount() ?? 0;
    return { inventory, grid, click, count };
};

/** The window's own number for the first hotbar slot: after the grid's 9 and the main inventory's 27. */
const HOTBAR = 36;

describe('crafterWindow', () => {
    it('puts a stack into a slot that is on', () => {
        const { grid, click, count } = scene([]);

        click(HOTBAR, 0);
        click(4, 0);

        expect(count(grid.get(4))).toBe(4);
    });

    it('keeps a stack out of a slot the player turned off', () => {
        const { grid, click, count, inventory } = scene([4]);

        click(HOTBAR, 0);
        click(4, 0);

        expect(grid.get(4)).toBeNull();
        expect(count(inventory.container('cursor').get(0))).toBe(4);
    });

    it('moves a shift-clicked stack past the slots that are off', () => {
        const { grid, click, count } = scene([0, 1]);

        click(HOTBAR, 0, 'quickMove');

        expect([grid.get(0), grid.get(1), count(grid.get(2))]).toEqual([null, null, 4]);
    });
});
