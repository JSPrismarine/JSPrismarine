import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import { clickWindow, newDragState, OUTSIDE_WINDOW } from './containerClicks';
import type { ContainerClick } from './containerClicks';
import HumanInventory from './HumanInventory';
import { inventoryWindow } from './inventoryWindow';

/** Where the test's armor is worn, as `minecraft:equippable` would say. */
const WORN: Readonly<Record<string, string>> = {
    'minecraft:iron_helmet': 'head',
    'minecraft:iron_boots': 'feet',
    'minecraft:shield': 'offhand'
};

/** An inventory and its window, with the window's slots as the click numbers them. */
const scene = () => {
    const inventory = new HumanInventory();
    const window = inventoryWindow(inventory, (item) => WORN[item.getName()]);
    const at = (index: number) => {
        const slot = window.slots[index];
        return slot === undefined ? null : window.read(slot);
    };
    const put = (index: number, name: string, count = 1) => {
        const slot = window.slots[index];
        if (slot !== undefined) window.write(slot, new Item({ name, count }));
    };
    // One drag for the window, as the server keeps it between a drag's clicks.
    const drag = newDragState();
    const click = (slot: number, button: number, input: ContainerClick['input'] = 'pickup', creative = false) =>
        clickWindow(window, { slot, button, input }, creative, drag);
    /** A drag's clicks: its start, each slot it passes and its end, of a type (0 left, 1 right, 2 middle). */
    const dragOver = (type: number, slots: readonly number[], creative = false) => {
        click(OUTSIDE_WINDOW, type << 2, 'quickCraft', creative);
        for (const slot of slots) click(slot, (type << 2) | 1, 'quickCraft', creative);
        return click(OUTSIDE_WINDOW, (type << 2) | 2, 'quickCraft', creative);
    };
    const cursor = () => inventory.container('cursor').get(0);
    const held = (item: Item | null) => (item === null ? null : [item.getName(), item.getAmount()]);
    return { inventory, at, put, click, dragOver, cursor, held };
};

/** The window's own numbers: 5 the helmet, 8 the boots, 9 the first main slot, 36 the hotbar's first, 45 the off hand. */
const HEAD = 5;
const FEET = 8;
const MAIN = 9;
const HOTBAR = 36;
const OFFHAND = 45;

describe('clickWindow in the player inventory', () => {
    it('picks a whole stack up with the left button and half of one with the right', () => {
        const { put, click, cursor, at, held } = scene();
        put(MAIN, 'minecraft:stick', 9);

        expect(click(MAIN, 1).applied).toBe(true);
        expect([held(cursor()), held(at(MAIN))]).toEqual([
            ['minecraft:stick', 5],
            ['minecraft:stick', 4]
        ]);

        // The left button puts the carried half back onto the same item.
        expect(click(MAIN, 0).applied).toBe(true);
        expect([held(cursor()), held(at(MAIN))]).toEqual([null, ['minecraft:stick', 9]]);
    });

    it('puts a stack down whole, or one item at a time, and trades it for a different one', () => {
        const { put, click, cursor, at, held } = scene();
        put(MAIN, 'minecraft:stick', 3);
        click(MAIN, 0);

        click(MAIN + 1, 1);
        click(MAIN + 2, 0);
        expect([held(at(MAIN + 1)), held(at(MAIN + 2)), held(cursor())]).toEqual([
            ['minecraft:stick', 1],
            ['minecraft:stick', 2],
            null
        ]);

        put(MAIN + 3, 'minecraft:stone', 5);
        click(MAIN + 2, 0);
        click(MAIN + 3, 0);
        expect([held(at(MAIN + 3)), held(cursor())]).toEqual([
            ['minecraft:stick', 2],
            ['minecraft:stone', 5]
        ]);
    });

    it('throws what the cursor carries out of the window, all of it or one', () => {
        const { put, click, cursor, held } = scene();
        put(MAIN, 'minecraft:stick', 4);
        click(MAIN, 0);

        const one = click(OUTSIDE_WINDOW, 1);
        const rest = click(OUTSIDE_WINDOW, 0);

        expect([one.thrown, rest.thrown].map((thrown) => thrown.map((item) => item.getAmount()))).toEqual([[1], [3]]);
        expect(held(cursor())).toBeNull();
    });

    it('wears only a piece made for an armor slot, one at a time', () => {
        const { put, click, cursor, at, held } = scene();
        put(MAIN, 'minecraft:iron_helmet');
        click(MAIN, 0);

        expect(click(FEET, 0).applied).toBe(false);
        expect(click(HEAD, 0).applied).toBe(true);
        expect([held(at(HEAD)), held(cursor())]).toEqual([['minecraft:iron_helmet', 1], null]);
    });

    it('moves a stack between the main inventory and the hotbar, and armor onto its slot, with a shift-click', () => {
        const { put, click, at, held } = scene();
        put(HOTBAR + 2, 'minecraft:stick', 10);
        put(MAIN, 'minecraft:stick', 60);
        put(MAIN + 1, 'minecraft:iron_boots');

        // Onto the short stack first, then into the first empty hotbar slot with the rest.
        click(MAIN, 0, 'quickMove');
        click(MAIN + 1, 0, 'quickMove');

        expect([held(at(HOTBAR)), held(at(HOTBAR + 2)), held(at(MAIN)), held(at(FEET))]).toEqual([
            ['minecraft:stick', 6],
            ['minecraft:stick', 64],
            null,
            ['minecraft:iron_boots', 1]
        ]);
    });

    it('swaps a slot with a hotbar slot or the off hand by number key, and throws from a slot with Q', () => {
        const { put, click, at, held } = scene();
        put(MAIN, 'minecraft:stick', 5);
        put(OFFHAND, 'minecraft:shield');

        click(MAIN, 3, 'swap');
        click(HOTBAR + 3, 40, 'swap');

        expect([held(at(MAIN)), held(at(OFFHAND)), held(at(HOTBAR + 3))]).toEqual([
            null,
            ['minecraft:stick', 5],
            ['minecraft:shield', 1]
        ]);
        expect(click(OFFHAND, 0, 'throw').thrown.map((item) => item.getAmount())).toEqual([1]);
        expect(held(at(OFFHAND))).toEqual(['minecraft:stick', 4]);
    });

    it('gathers every stack of the carried item onto the cursor with a double-click, short ones first', () => {
        const { put, click, cursor, at, held } = scene();
        put(MAIN, 'minecraft:stick', 2);
        put(MAIN + 1, 'minecraft:stick', 64);
        put(HOTBAR, 'minecraft:stick', 30);
        click(MAIN, 0);

        click(MAIN, 0, 'pickupAll');

        expect([held(cursor()), held(at(HOTBAR)), held(at(MAIN + 1))]).toEqual([
            ['minecraft:stick', 64],
            null,
            ['minecraft:stick', 32]
        ]);
    });

    it('copies a full stack with a middle click only for a player with infinite materials', () => {
        const { put, click, cursor, held } = scene();
        put(MAIN, 'minecraft:stick', 1);

        expect(click(MAIN, 2, 'clone').applied).toBe(false);
        expect(click(MAIN, 2, 'clone', true).applied).toBe(true);
        expect(held(cursor())).toEqual(['minecraft:stick', 64]);
    });

    it('moves stacks into a crafting grid it is given, shift-clicks them back out, and takes no click on its result', () => {
        const inventory = new HumanInventory();
        const held: (Item | null)[] = [null, null, null, null];
        const window = inventoryWindow(inventory, undefined, {
            get: (slot) => held[slot] ?? null,
            set: (slot, item) => {
                held[slot] = item;
            }
        });
        inventory.container('inventory').set(9, new Item({ name: 'minecraft:oak_planks', count: 4 }));
        const click = (slot: number, button: number, input: ContainerClick['input'] = 'pickup') =>
            clickWindow(window, { slot, button, input }, false);

        click(9, 0);
        click(1, 1);
        click(4, 1);
        click(9, 0);
        expect(held.map((item) => item?.getAmount() ?? 0)).toEqual([1, 0, 0, 1]);

        click(4, 0, 'quickMove');
        expect([held[3], inventory.container('inventory').get(9)?.getAmount()]).toEqual([null, 3]);
        expect(click(0, 0).applied).toBe(false);
    });

    it('applies no click on the crafting grid or its result when the window has no grid', () => {
        const { put, click } = scene();
        put(MAIN, 'minecraft:stick', 1);

        expect(click(0, 0).applied).toBe(false);
        expect(click(2, 0).applied).toBe(false);
    });

    it('spreads the carried stack evenly over the slots a left-button drag passes, keeping the rest', () => {
        const { put, click, dragOver, cursor, at, held } = scene();
        put(MAIN, 'minecraft:stick', 10);
        put(MAIN + 2, 'minecraft:stick', 1);
        click(MAIN, 0);

        expect(dragOver(0, [MAIN + 1, MAIN + 2, MAIN + 3]).applied).toBe(true);

        expect([held(at(MAIN + 1)), held(at(MAIN + 2)), held(at(MAIN + 3)), held(cursor())]).toEqual([
            ['minecraft:stick', 3],
            ['minecraft:stick', 4],
            ['minecraft:stick', 3],
            ['minecraft:stick', 1]
        ]);
    });

    it('puts one item in each slot a right-button drag passes, and passes no more slots than it carries items', () => {
        const { put, click, dragOver, cursor, at, held } = scene();
        put(MAIN, 'minecraft:stick', 2);
        click(MAIN, 0);

        dragOver(1, [MAIN + 1, MAIN + 2, MAIN + 3]);

        expect([held(at(MAIN + 1)), held(at(MAIN + 2)), held(at(MAIN + 3)), held(cursor())]).toEqual([
            ['minecraft:stick', 1],
            ['minecraft:stick', 1],
            null,
            null
        ]);
    });

    it('takes a drag over one slot as a click on it, and a middle-button drag only from a player with infinite materials', () => {
        const { put, click, dragOver, cursor, at, held } = scene();
        put(MAIN, 'minecraft:stick', 5);
        click(MAIN, 0);

        dragOver(0, [MAIN + 1]);
        expect([held(at(MAIN + 1)), held(cursor())]).toEqual([['minecraft:stick', 5], null]);

        click(MAIN + 1, 0);
        expect(dragOver(2, [MAIN + 2, MAIN + 3]).applied).toBe(false);
        expect(dragOver(2, [MAIN + 2, MAIN + 3], true).applied).toBe(true);
        // Each slot is filled to a full stack, and what they took is counted off the cursor's five,
        // which leaves it empty, as vanilla's count below zero does.
        expect([held(at(MAIN + 2)), held(at(MAIN + 3)), held(cursor())]).toEqual([
            ['minecraft:stick', 64],
            ['minecraft:stick', 64],
            null
        ]);
    });

    it('ends a drag when another click comes between its clicks, which then does nothing else', () => {
        const { put, click, cursor, at, held } = scene();
        put(MAIN, 'minecraft:stick', 4);
        click(MAIN, 0);

        click(OUTSIDE_WINDOW, 0, 'quickCraft');
        click(MAIN + 1, 1, 'quickCraft');
        expect(click(MAIN + 2, 0).applied).toBe(false);
        expect(click(OUTSIDE_WINDOW, 2, 'quickCraft').applied).toBe(false);

        expect([held(at(MAIN + 1)), held(at(MAIN + 2)), held(cursor())]).toEqual([null, null, ['minecraft:stick', 4]]);
    });
});
