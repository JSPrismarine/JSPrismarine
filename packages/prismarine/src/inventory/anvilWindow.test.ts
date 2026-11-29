import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import { anvilWindow } from './anvilWindow';
import { clickWindow } from './containerClicks';
import type { ContainerClick } from './containerClicks';
import HumanInventory from './HumanInventory';

/** An anvil's two inputs over a fresh inventory. */
const scene = () => {
    const inventory = new HumanInventory();
    const inputs: (Item | null)[] = [null, null];
    const window = anvilWindow(inventory, {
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
        inventory.container('inventory').set(slot, new Item({ name, count }));
    return { inputs, click, held, own, give };
};

/** The window slots of the main inventory's first slot and the hotbar's first. */
const MAIN = 3;
const HOTBAR = 30;

describe('anvilWindow', () => {
    it('shift-clicks stacks into the two inputs in order, and none further once both are full', () => {
        const { inputs, click, held, own, give } = scene();
        give(9, 'minecraft:iron_sword', 1);
        give(10, 'minecraft:iron_ingot', 5);
        give(11, 'minecraft:stone', 3);

        click(MAIN, 0, 'quickMove');
        click(MAIN + 1, 0, 'quickMove');
        click(MAIN + 2, 0, 'quickMove');

        expect(inputs.map(held)).toEqual([
            ['minecraft:iron_sword', 1],
            ['minecraft:iron_ingot', 5]
        ]);
        expect(held(own(11))).toEqual(['minecraft:stone', 3]);
    });

    it('puts an input back in the player slots, and takes no click on the result', () => {
        const { inputs, click, held, own, give } = scene();
        give(0, 'minecraft:iron_sword', 1);
        click(HOTBAR, 0);
        click(0, 0);

        expect(click(2, 0).applied).toBe(false);
        click(0, 0, 'quickMove');
        expect([inputs[0] ?? null, held(own(9))]).toEqual([null, ['minecraft:iron_sword', 1]]);
    });
});
