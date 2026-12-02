import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import { clickWindow } from './containerClicks';
import type { ContainerClick } from './containerClicks';
import { grindstoneWindow } from './grindstoneWindow';
import HumanInventory from './HumanInventory';

/** A grindstone's two inputs over a fresh inventory. */
const scene = () => {
    const inventory = new HumanInventory();
    const inputs: (Item | null)[] = [null, null];
    const window = grindstoneWindow(inventory, {
        get: (slot) => inputs[slot] ?? null,
        set: (slot, item) => {
            inputs[slot] = item;
        }
    });
    const click = (slot: number, input: ContainerClick['input'] = 'quickMove') =>
        clickWindow(window, { slot, button: 0, input }, false);
    const held = (item: Item | null | undefined) => (item == null ? null : item.getName());
    const own = (slot: number) => inventory.container('inventory').get(slot);
    const give = (slot: number, name: string) => inventory.container('inventory').set(slot, new Item({ name }));
    return { inputs, click, held, own, give };
};

/** The window slots of the main inventory's first slot and the hotbar's first. */
const MAIN = 3;
const HOTBAR = 30;

describe('grindstoneWindow', () => {
    it('shift-clicks a tool into the inputs, and leaves out a stack that neither wears nor is enchanted', () => {
        const { inputs, click, held, own, give } = scene();
        give(9, 'minecraft:iron_sword');
        give(10, 'minecraft:stone');

        click(MAIN);
        click(MAIN + 1);

        expect(inputs.map(held)).toEqual(['minecraft:iron_sword', null]);
        expect(held(own(10))).toBe('minecraft:stone');
    });

    it('moves nothing the grindstone refuses while an input is empty, as Java tries only the inputs then', () => {
        // Java's `quickMoveStack` sends a player's stack to slots 0 and 1 while either is empty
        // and has no other place to try, so stone stays where it is.
        const { click, held, own, give } = scene();
        give(9, 'minecraft:stone');

        click(MAIN);

        expect(held(own(9))).toBe('minecraft:stone');
        expect(held(own(0))).toBeNull();
    });

    it('moves a stack between the main inventory and the hotbar once both inputs are full', () => {
        const { inputs, click, held, own, give } = scene();
        give(9, 'minecraft:iron_sword');
        give(10, 'minecraft:iron_pickaxe');
        give(11, 'minecraft:iron_axe');

        click(MAIN);
        click(MAIN + 1);
        click(MAIN + 2);

        expect(inputs.map(held)).toEqual(['minecraft:iron_sword', 'minecraft:iron_pickaxe']);
        expect(held(own(0))).toBe('minecraft:iron_axe');
    });

    it('takes no click on the result, and puts an input back in the player slots', () => {
        const { inputs, click, held, own, give } = scene();
        give(0, 'minecraft:iron_sword');
        click(HOTBAR);

        expect(click(2, 'pickup').applied).toBe(false);
        click(0);
        expect([inputs[0] ?? null, held(own(9))]).toEqual([null, 'minecraft:iron_sword']);
    });
});
