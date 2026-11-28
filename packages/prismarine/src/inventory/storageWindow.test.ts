import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import { clickWindow } from './containerClicks';
import type { ContainerClick } from './containerClicks';
import type { OpenContainerSlots } from './containerStore';
import HumanInventory from './HumanInventory';
import { storageWindow } from './storageWindow';

/** A block's 27 slots, which keep what is written to them. */
const blockSlots = (): OpenContainerSlots & { held: (Item | null)[] } => {
    const held: (Item | null)[] = Array.from({ length: 27 }, () => null);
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

/** A chest's window, or a shulker box's, over a fresh inventory. */
const scene = (identifier = 'minecraft:chest') => {
    const inventory = new HumanInventory();
    const block = blockSlots();
    const window = storageWindow(identifier, block, inventory);
    const click = (slot: number, button: number, input: ContainerClick['input'] = 'pickup') =>
        clickWindow(window, { slot, button, input }, false);
    const held = (item: Item | null | undefined) => (item == null ? null : [item.getName(), item.getAmount()]);
    return { inventory, block, click, held };
};

/** The window's own numbers for a chest: its slots 0 to 26, the main inventory from 27, the hotbar from 54. */
const MAIN = 27;
const HOTBAR = 54;

describe('storageWindow', () => {
    it("numbers the block's slots first, then the main inventory and the hotbar", () => {
        const { inventory, block, click, held } = scene();
        block.set(0, new Item({ name: 'minecraft:stick', count: 3 }));

        click(0, 0);
        click(MAIN, 0);
        click(0, 0);
        click(HOTBAR + 1, 0);

        expect([held(inventory.container('inventory').get(9)), held(inventory.container('inventory').get(1))]).toEqual([
            ['minecraft:stick', 3],
            null
        ]);
        expect(held(block.get(0))).toBeNull();
    });

    it("shift-clicks a block's stack into the player's slots from the hotbar's end, and back", () => {
        const { inventory, block, click, held } = scene();
        block.set(4, new Item({ name: 'minecraft:stick', count: 3 }));

        click(4, 0, 'quickMove');
        expect([held(block.get(4)), held(inventory.container('inventory').get(8))]).toEqual([
            null,
            ['minecraft:stick', 3]
        ]);

        click(HOTBAR + 8, 0, 'quickMove');
        expect([held(block.get(0)), held(inventory.container('inventory').get(8))]).toEqual([
            ['minecraft:stick', 3],
            null
        ]);
    });

    it("swaps a block's slot with a hotbar slot by number key", () => {
        const { inventory, block, click, held } = scene();
        block.set(2, new Item({ name: 'minecraft:stick', count: 3 }));

        click(2, 4, 'swap');

        expect([held(block.get(2)), held(inventory.container('inventory').get(4))]).toEqual([
            null,
            ['minecraft:stick', 3]
        ]);
    });

    it('keeps a shulker box out of a shulker box, and lets anything else in', () => {
        const { inventory, block, click, held } = scene('minecraft:red_shulker_box');
        inventory.container('inventory').set(9, new Item({ name: 'minecraft:blue_shulker_box', count: 1 }));
        inventory.container('inventory').set(10, new Item({ name: 'minecraft:stick', count: 2 }));

        click(MAIN, 0);
        expect(click(0, 0).applied).toBe(false);
        click(MAIN, 0);
        click(MAIN + 1, 0, 'quickMove');

        expect([held(block.get(0)), held(inventory.container('inventory').get(9))]).toEqual([
            ['minecraft:stick', 2],
            ['minecraft:blue_shulker_box', 1]
        ]);
    });
});
