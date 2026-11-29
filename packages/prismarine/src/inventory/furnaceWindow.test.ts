import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import { clickWindow } from './containerClicks';
import type { ContainerClick } from './containerClicks';
import type { OpenContainerSlots } from './containerStore';
import { furnaceWindow } from './furnaceWindow';
import HumanInventory from './HumanInventory';

/** A furnace's three slots, which keep what is written to them. */
const stationSlots = (): OpenContainerSlots => {
    const held: (Item | null)[] = [null, null, null];
    return {
        size: held.length,
        get: (slot) => held[slot] ?? null,
        set: (slot, item) => {
            held[slot] = item;
        },
        rollBack: () => {},
        commit: () => {}
    };
};

/** A furnace that cooks raw iron and burns coal, over a fresh inventory. */
const scene = () => {
    const inventory = new HumanInventory();
    const block = stationSlots();
    const window = furnaceWindow(block, inventory, {
        cooks: (item) => item.getName() === 'minecraft:raw_iron',
        burns: (item) => item.getName() === 'minecraft:coal'
    });
    const click = (slot: number, button: number, input: ContainerClick['input'] = 'pickup') =>
        clickWindow(window, { slot, button, input }, false);
    const held = (item: Item | null) => (item === null ? null : [item.getName(), item.getAmount()]);
    const own = (slot: number) => inventory.container('inventory').get(slot);
    return { inventory, block, click, held, own };
};

/** The main inventory's first slot in the window: after the input, the fuel and the result. */
const MAIN = 3;

describe('furnaceWindow', () => {
    it('shift-clicks what the station cooks into its input and what burns into its fuel', () => {
        const { inventory, block, click, held, own } = scene();
        inventory.container('inventory').set(9, new Item({ name: 'minecraft:raw_iron', count: 5 }));
        inventory.container('inventory').set(10, new Item({ name: 'minecraft:coal', count: 2 }));
        inventory.container('inventory').set(11, new Item({ name: 'minecraft:stone', count: 1 }));

        click(MAIN, 0, 'quickMove');
        click(MAIN + 1, 0, 'quickMove');
        click(MAIN + 2, 0, 'quickMove');

        expect([held(block.get(0)), held(block.get(1)), held(own(0))]).toEqual([
            ['minecraft:raw_iron', 5],
            ['minecraft:coal', 2],
            ['minecraft:stone', 1]
        ]);
    });

    it('puts nothing in the result, and only fuel or one empty bucket in the fuel slot', () => {
        const { inventory, block, click } = scene();
        inventory.container('inventory').set(9, new Item({ name: 'minecraft:stone', count: 1 }));
        inventory.container('inventory').set(10, new Item({ name: 'minecraft:bucket', count: 3 }));

        click(MAIN, 0);
        expect(click(1, 0).applied).toBe(false);
        expect(click(2, 0).applied).toBe(false);
        click(MAIN, 0);
        click(MAIN + 1, 0);
        expect(click(1, 0).applied).toBe(true);

        expect([block.get(1)?.getName(), block.get(1)?.getAmount()]).toEqual(['minecraft:bucket', 1]);
        expect(inventory.container('cursor').get(0)?.getAmount()).toBe(2);
        expect(block.get(2)).toBeNull();
    });

    it('takes the result onto the cursor, and shift-clicks it into the hotbar from its end', () => {
        const { block, click, held, own, inventory } = scene();
        block.set(2, new Item({ name: 'minecraft:iron_ingot', count: 3 }));

        click(2, 1);
        expect([held(block.get(2)), held(inventory.container('cursor').get(0))]).toEqual([
            ['minecraft:iron_ingot', 1],
            ['minecraft:iron_ingot', 2]
        ]);

        click(2, 0, 'quickMove');
        expect([held(block.get(2)), held(own(8))]).toEqual([null, ['minecraft:iron_ingot', 1]]);
    });
});
