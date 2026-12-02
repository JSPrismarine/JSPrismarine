import { describe, expect, it } from 'vitest';

import { BundleEdit, bundleItemsOf, toggleSelectedBundleItem } from '../item/bundleContents';
import { Item } from '../item/Item';
import { clickWindow } from './containerClicks';
import HumanInventory from './HumanInventory';
import { inventoryWindow } from './inventoryWindow';

/** The window's first main inventory slot. */
const MAIN = 9;

/** A bundle holding the stacks, the first the newest. */
const bundleOf = (...stacks: Item[]): Item => {
    const contents = BundleEdit.of(new Item({ name: 'minecraft:bundle' }));
    if (contents === undefined) throw new TypeError('a bundle is a bundle');
    for (const stack of [...stacks].reverse()) contents.insert(stack);
    return contents.bundle();
};

const stack = (name: string, count = 1): Item => new Item({ name, count });

/** What a bundle holds, as names and counts. */
const heldIn = (bundle: Item | null) =>
    bundle === null ? null : (bundleItemsOf(bundle) ?? []).map((item) => [item.getName(), item.getAmount()]);

/** The player's inventory window, with a stack on the cursor and in the first main slot. */
const scene = (cursor: Item | null, slot: Item | null) => {
    const inventory = new HumanInventory();
    const window = inventoryWindow(inventory, () => undefined);
    const main = window.slots[MAIN];
    if (main === undefined) throw new TypeError('the window has a main inventory');
    window.write(window.cursor, cursor);
    window.write(main, slot);
    return {
        click: (button: number) => clickWindow(window, { slot: MAIN, button, input: 'pickup' }, false),
        cursor: () => window.read(window.cursor),
        slot: () => window.read(main)
    };
};

describe('a click with a bundle on the cursor', () => {
    it('puts the stack clicked in the bundle with the left button, as far as it fits', () => {
        const { click, cursor, slot } = scene(bundleOf(stack('minecraft:stick', 48)), stack('minecraft:stick', 30));
        const outcome = click(0);
        expect(outcome.sound?.name).toBe('bundle.insert');
        expect(heldIn(cursor())).toEqual([['minecraft:stick', 64]]);
        expect(slot()?.getAmount()).toBe(14);
    });

    it('fails with its own sound on a stack that does not fit, and leaves both alone', () => {
        const { click, cursor, slot } = scene(bundleOf(), stack('minecraft:shulker_box'));
        expect(click(0).sound?.name).toBe('bundle.insert_fail');
        expect(heldIn(cursor())).toEqual([]);
        expect(slot()?.getName()).toBe('minecraft:shulker_box');
    });

    it('takes the newest stack out into an empty slot with the right button', () => {
        const { click, cursor, slot } = scene(bundleOf(stack('minecraft:apple', 2), stack('minecraft:stick', 5)), null);
        expect(click(1).sound?.name).toBe('bundle.remove_one');
        expect([slot()?.getName(), slot()?.getAmount()]).toEqual(['minecraft:apple', 2]);
        expect(heldIn(cursor())).toEqual([['minecraft:stick', 5]]);
    });

    it('takes the picked stack rather than the newest, and clears the pick', () => {
        const bundle = bundleOf(stack('minecraft:apple', 2), stack('minecraft:stick', 5));
        toggleSelectedBundleItem(bundle, 1);
        const { click, cursor, slot } = scene(bundle, null);
        click(1);
        expect(slot()?.getName()).toBe('minecraft:stick');
        expect(cursor()?.selectedBundleItem).toBe(-1);
    });

    it('goes on as usual with the right button on a stack: the two trade places', () => {
        const { click, cursor, slot } = scene(bundleOf(), stack('minecraft:stick', 5));
        expect(click(1).sound).toBeUndefined();
        expect(cursor()?.getName()).toBe('minecraft:stick');
        expect(slot()?.getName()).toBe('minecraft:bundle');
    });
});

describe('a click on a bundle in a slot', () => {
    it('puts the carried stack in the bundle with the left button, and keeps what does not fit', () => {
        const { click, cursor, slot } = scene(
            stack('minecraft:ender_pearl', 16),
            bundleOf(stack('minecraft:stick', 32))
        );
        expect(click(0).sound?.name).toBe('bundle.insert');
        expect(heldIn(slot())).toEqual([
            ['minecraft:ender_pearl', 8],
            ['minecraft:stick', 32]
        ]);
        expect(cursor()?.getAmount()).toBe(8);
    });

    it('takes the newest stack out onto an empty cursor with the right button', () => {
        const { click, cursor, slot } = scene(null, bundleOf(stack('minecraft:apple', 2), stack('minecraft:stick', 5)));
        expect(click(1).sound?.name).toBe('bundle.remove_one');
        expect([cursor()?.getName(), cursor()?.getAmount()]).toEqual(['minecraft:apple', 2]);
        expect(heldIn(slot())).toEqual([['minecraft:stick', 5]]);
    });

    it('is picked up as usual with the left button and an empty cursor, its pick cleared', () => {
        const bundle = bundleOf(stack('minecraft:apple'), stack('minecraft:stick'));
        toggleSelectedBundleItem(bundle, 1);
        const { click, cursor, slot } = scene(null, bundle);
        expect(click(0).sound).toBeUndefined();
        expect(slot()).toBeNull();
        expect(cursor()?.selectedBundleItem).toBe(-1);
        expect(heldIn(cursor())).toHaveLength(2);
    });

    it('takes a carried bundle into a bundle on the cursor before the slot gets a say', () => {
        const { click, cursor, slot } = scene(bundleOf(), bundleOf(stack('minecraft:stick', 32)));
        expect(click(0).sound?.name).toBe('bundle.insert');
        expect(slot()).toBeNull();
        expect(heldIn(cursor())).toEqual([['minecraft:bundle', 1]]);
    });
});
