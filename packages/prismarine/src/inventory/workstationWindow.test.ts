import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import { clickWindow } from './containerClicks';
import type { ClickWindow, ContainerClick } from './containerClicks';
import HumanInventory from './HumanInventory';
import type { InventorySlot, WindowGrid } from './inventoryWindow';
import { cartographyWindow } from './cartographyWindow';
import { smithingWindow } from './smithingWindow';
import { stonecutterWindow } from './stonecutterWindow';

/** A workstation's inputs over a fresh inventory, in a window `windowOf` lays out. */
const scene = (windowOf: (inventory: HumanInventory, inputs: WindowGrid) => ClickWindow<InventorySlot>) => {
    const inventory = new HumanInventory();
    const inputs: (Item | null)[] = [null, null, null];
    const window = windowOf(inventory, {
        get: (slot) => inputs[slot] ?? null,
        set: (slot, item) => {
            inputs[slot] = item;
        }
    });
    const click = (slot: number, button: number, input: ContainerClick['input'] = 'pickup') =>
        clickWindow(window, { slot, button, input }, false);
    const give = (slot: number, name: string, count: number) =>
        inventory.container('inventory').set(slot, new Item({ name, count }));
    const own = (slot: number) => held(inventory.container('inventory').get(slot));
    return { inventory, inputs, window, click, give, own };
};

const held = (item: Item | null | undefined) => (item == null ? null : [item.getName(), item.getAmount()]);

describe('stonecutterWindow', () => {
    // Window slot 2 is the main inventory's first slot, 29 the hotbar's.
    const cuts = (item: Item) => item.getName() === 'minecraft:stone';

    it('shift-clicks a stack some recipe cuts into the input, and anything else to the hotbar', () => {
        const { inputs, click, give, own } = scene((inventory, grid) => stonecutterWindow(inventory, grid, cuts));
        give(9, 'minecraft:stone', 10);
        give(10, 'minecraft:dirt', 4);

        click(2, 0, 'quickMove');
        click(3, 0, 'quickMove');

        expect(held(inputs[0])).toEqual(['minecraft:stone', 10]);
        expect([own(10), own(0)]).toEqual([null, ['minecraft:dirt', 4]]);
    });

    it('takes no click on the result, and shift-clicks the input back to the main inventory first', () => {
        const { inputs, click, give, own } = scene((inventory, grid) => stonecutterWindow(inventory, grid, cuts));
        give(0, 'minecraft:stone', 3);
        click(29, 0, 'quickMove');

        expect(click(1, 0).applied).toBe(false);
        click(0, 0, 'quickMove');
        expect([inputs[0] ?? null, own(9)]).toEqual([null, ['minecraft:stone', 3]]);
    });
});

describe('smithingWindow', () => {
    const takes = (slot: number, item: Item) =>
        ['minecraft:netherite_upgrade_smithing_template', 'minecraft:diamond_sword', 'minecraft:netherite_ingot'][
            slot
        ] === item.getName();

    it('shift-clicks each stack into the slot that takes it, and nothing into a slot that does not', () => {
        const { inputs, click, give, own } = scene((inventory, grid) => smithingWindow(inventory, grid, takes));
        give(9, 'minecraft:netherite_ingot', 2);
        give(10, 'minecraft:diamond_sword', 1);
        give(11, 'minecraft:netherite_upgrade_smithing_template', 1);
        give(12, 'minecraft:stone', 1);

        // Window slot 4 is the main inventory's first slot.
        for (const slot of [4, 5, 6, 7]) click(slot, 0, 'quickMove');

        expect(inputs.map(held)).toEqual([
            ['minecraft:netherite_upgrade_smithing_template', 1],
            ['minecraft:diamond_sword', 1],
            ['minecraft:netherite_ingot', 2]
        ]);
        expect([own(12), own(0)]).toEqual([null, ['minecraft:stone', 1]]);

        // A left click cannot put stone in the template slot.
        click(31, 0);
        click(0, 0);
        expect(held(inputs[0])).toEqual(['minecraft:netherite_upgrade_smithing_template', 1]);
    });
});

describe('cartographyWindow', () => {
    it('shift-clicks a map into the map slot and paper into the second, and nothing a slot does not take', () => {
        const { inventory, inputs, click, give, own } = scene((inventory, grid) => cartographyWindow(inventory, grid));
        inventory.container('inventory').set(9, new Item({ name: 'minecraft:filled_map', count: 1 }).withMapId(4));
        give(10, 'minecraft:paper', 5);
        give(11, 'minecraft:stone', 1);

        // Window slot 3 is the main inventory's first slot.
        for (const slot of [3, 4, 5]) click(slot, 0, 'quickMove');

        expect([inputs[0]?.getMapId(), held(inputs[1])]).toEqual([4, ['minecraft:paper', 5]]);
        expect([own(11), own(0)]).toEqual([null, ['minecraft:stone', 1]]);
    });
});
