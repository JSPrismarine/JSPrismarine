import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import { clickWindow } from './containerClicks';
import HumanInventory from './HumanInventory';
import { merchantWindow } from './merchantWindow';

/** A trade screen's two payment slots over a fresh inventory. */
const scene = () => {
    const inventory = new HumanInventory();
    const payment: (Item | null)[] = [null, null];
    const window = merchantWindow(inventory, {
        get: (slot) => payment[slot] ?? null,
        set: (slot, item) => {
            payment[slot] = item;
        }
    });
    const shift = (slot: number) => clickWindow(window, { slot, button: 0, input: 'quickMove' }, false);
    const own = (slot: number) => inventory.container('inventory').get(slot)?.getName() ?? null;
    return { inventory, payment, window, shift, own };
};

/** The window slot of the main inventory's first slot. */
const MAIN = 3;

describe('merchantWindow', () => {
    it('shift-clicks a payment back to the player, and a player stack between the main inventory and the hotbar', () => {
        const { inventory, payment, shift, own } = scene();
        payment[0] = new Item({ name: 'minecraft:emerald', count: 5 });
        inventory.container('inventory').set(9, new Item({ name: 'minecraft:book', count: 1 }));

        shift(0);
        shift(MAIN);

        expect([payment[0] ?? null, own(10), own(0)]).toEqual([null, 'minecraft:emerald', 'minecraft:book']);
    });

    it('takes no click on the result', () => {
        const { window } = scene();

        expect(clickWindow(window, { slot: 2, button: 0, input: 'pickup' }, false).applied).toBe(false);
    });
});
