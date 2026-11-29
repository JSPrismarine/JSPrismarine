import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import { clickWindow } from './containerClicks';
import type { ContainerClick } from './containerClicks';
import { enchantingWindow } from './enchantingWindow';
import HumanInventory from './HumanInventory';

/** A table's two slots over a fresh inventory. */
const scene = () => {
    const inventory = new HumanInventory();
    const table: (Item | null)[] = [null, null];
    const window = enchantingWindow(inventory, {
        get: (slot) => table[slot] ?? null,
        set: (slot, item) => {
            table[slot] = item;
        }
    });
    const click = (slot: number, button: number, input: ContainerClick['input'] = 'pickup') =>
        clickWindow(window, { slot, button, input }, false);
    const held = (item: Item | null) => (item === null ? null : [item.getName(), item.getAmount()]);
    const own = (slot: number) => inventory.container('inventory').get(slot);
    const give = (slot: number, name: string, count: number) =>
        inventory.container('inventory').set(slot, new Item({ name, count }));
    return { table, click, held, own, give };
};

/** The window slots of the main inventory's first slot and the hotbar's first. */
const MAIN = 2;
const HOTBAR = 29;

describe('enchantingWindow', () => {
    it('shift-clicks lapis into its slot and one item into the empty item slot', () => {
        const { table, click, held, own, give } = scene();
        give(9, 'minecraft:lapis_lazuli', 20);
        give(10, 'minecraft:book', 5);

        click(MAIN, 0, 'quickMove');
        click(MAIN + 1, 0, 'quickMove');

        expect(table.map(held)).toEqual([
            ['minecraft:book', 1],
            ['minecraft:lapis_lazuli', 20]
        ]);
        expect(held(own(10))).toEqual(['minecraft:book', 4]);
    });

    it('moves nothing into an item slot that already holds one', () => {
        const { table, click, held, own, give } = scene();
        give(9, 'minecraft:book', 2);
        click(MAIN, 0, 'quickMove');

        click(MAIN, 0, 'quickMove');

        expect([held(table[0] ?? null), held(own(9))]).toEqual([
            ['minecraft:book', 1],
            ['minecraft:book', 1]
        ]);
    });

    it('takes only lapis in the lapis slot, and puts the table back from the hotbar end', () => {
        const { table, click, held, own, give } = scene();
        give(0, 'minecraft:stone', 3);
        click(HOTBAR, 0);

        expect(click(1, 0).applied).toBe(false);
        click(0, 1);
        expect(held(table[0] ?? null)).toEqual(['minecraft:stone', 1]);

        click(0, 0, 'quickMove');
        expect([table[0] ?? null, held(own(8))]).toEqual([null, ['minecraft:stone', 1]]);
    });
});
