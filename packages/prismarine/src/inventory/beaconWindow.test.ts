import { describe, expect, it } from 'vitest';

import { beaconContent } from '../testing/beaconContent.test-utils';
import { Item } from '../item/Item';
import { beaconSlotsOf, beaconWindow } from './beaconWindow';
import { clickWindow } from './containerClicks';
import type { ContainerClick } from './containerClicks';
import HumanInventory from './HumanInventory';

const content = beaconContent();

/** A beacon's payment slot over a fresh inventory. */
const scene = () => {
    const inventory = new HumanInventory();
    const inputs: (Item | null)[] = [null];
    const window = beaconWindow(inventory, {
        get: (slot) => inputs[slot] ?? null,
        set: (slot, item) => {
            inputs[slot] = item;
        }
    });
    const click = (slot: number, button: number, input: ContainerClick['input'] = 'pickup') =>
        clickWindow(window, { slot, button, input }, false);
    const held = (item: Item | null) => (item === null ? null : [item.getName(), item.getAmount()]);
    const own = (slot: number) => inventory.container('inventory').get(slot);
    const give = (slot: number, name: string, count: number) =>
        inventory.container('inventory').set(slot, new Item({ name, count, content }));
    return { inputs, click, held, own, give };
};

/** The window slots of the payment, the main inventory's first slot and the hotbar's first. */
const PAYMENT = 0;
const MAIN = 1;
const HOTBAR = 28;

describe('beaconWindow', () => {
    it('puts one payment item into the payment slot and keeps the rest on the cursor', () => {
        const { inputs, click, held, give } = scene();
        give(9, 'minecraft:iron_ingot', 5);

        click(MAIN, 0);
        click(PAYMENT, 0);

        expect(held(inputs[0] ?? null)).toEqual(['minecraft:iron_ingot', 1]);
    });

    it('puts nothing that does not pay into the payment slot', () => {
        const { inputs, click, give } = scene();
        give(9, 'minecraft:stone', 1);

        click(MAIN, 0);
        click(PAYMENT, 0);

        expect(inputs[0]).toBeNull();
    });

    it('shift-clicks a single payment item into an empty payment slot, and a stack of them to the hotbar', () => {
        const { inputs, click, held, own, give } = scene();
        give(9, 'minecraft:emerald', 1);
        give(10, 'minecraft:diamond', 3);

        click(MAIN, 0, 'quickMove');
        click(MAIN + 1, 0, 'quickMove');

        expect(held(inputs[0] ?? null)).toEqual(['minecraft:emerald', 1]);
        expect(held(own(0))).toEqual(['minecraft:diamond', 3]);
    });

    it('shift-clicks the payment back to the player from the end of the hotbar', () => {
        const { inputs, click, held, own, give } = scene();
        give(0, 'minecraft:gold_ingot', 1);
        click(HOTBAR, 0, 'quickMove');

        click(PAYMENT, 0, 'quickMove');

        expect(inputs[0]).toBeNull();
        expect(held(own(8))).toEqual(['minecraft:gold_ingot', 1]);
        expect(beaconSlotsOf({ inputs })).toEqual([{ slot: 0, item: null }]);
    });
});
