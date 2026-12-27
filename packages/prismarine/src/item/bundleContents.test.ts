import { describe, expect, it } from 'vitest';

import {
    BundleEdit,
    bundleContentsOf,
    bundleItemToTake,
    bundleItemsOf,
    templateOf,
    toggleSelectedBundleItem
} from './bundleContents';
import { Item } from './Item';

const DIAMOND = { id: 'minecraft:diamond', count: 3 };
const STICK = { id: 'minecraft:stick', count: 10 };
const APPLE = { id: 'minecraft:apple', count: 1 };

/** A bundle holding three stacks, newest first. */
const filledBundle = (): Item =>
    new Item({ name: 'minecraft:bundle' }).withComponents({ 'minecraft:bundle_contents': [DIAMOND, STICK, APPLE] });

describe('a bundle', () => {
    it('reads its contents off its stack, and an empty list off its type', () => {
        expect(bundleContentsOf(filledBundle())).toEqual([DIAMOND, STICK, APPLE]);
        expect(bundleContentsOf(new Item({ name: 'minecraft:bundle' }))).toEqual([]);
        expect(bundleContentsOf(new Item({ name: 'minecraft:stick' }))).toBeUndefined();
    });

    it('gives out the newest stack until the player picks another', () => {
        const bundle = filledBundle();
        expect(bundleItemToTake(bundle)).toBe(0);

        toggleSelectedBundleItem(bundle, 2);
        expect(bundle.selectedBundleItem).toBe(2);
        expect(bundleItemToTake(bundle)).toBe(2);
    });

    it('clears the pick for -1, for a place the contents do not reach and for the same place again', () => {
        const bundle = filledBundle();
        for (const index of [-1, 3]) {
            toggleSelectedBundleItem(bundle, 1);
            toggleSelectedBundleItem(bundle, index);
            expect(bundle.selectedBundleItem, `index ${index}`).toBe(-1);
        }

        toggleSelectedBundleItem(bundle, 1);
        toggleSelectedBundleItem(bundle, 1);
        expect(bundle.selectedBundleItem).toBe(-1);
        expect(bundleItemToTake(bundle)).toBe(0);
    });

    it('keeps the pick through a copy, and drops it with new contents', () => {
        const bundle = filledBundle();
        toggleSelectedBundleItem(bundle, 1);

        expect(bundle.withCount(1).selectedBundleItem).toBe(1);
        expect(bundle.withComponents({ 'minecraft:bundle_contents': [STICK] }).selectedBundleItem).toBe(-1);
    });

    it('gives out nothing when empty, and leaves an item that is no bundle alone', () => {
        expect(bundleItemToTake(new Item({ name: 'minecraft:bundle' }))).toBeUndefined();

        const stick = new Item({ name: 'minecraft:stick' });
        toggleSelectedBundleItem(stick, 0);
        expect(stick.selectedBundleItem).toBe(-1);
        expect(bundleItemToTake(stick)).toBeUndefined();
    });
});

const stack = (name: string, count = 1): Item => new Item({ name, count });

/** Starts an edit of a bundle, which the tests know is one. */
const edit = (bundle: Item = new Item({ name: 'minecraft:bundle' })): BundleEdit => {
    const started = BundleEdit.of(bundle);
    if (started === undefined) throw new TypeError(`${bundle.getName()} is no bundle`);
    return started;
};

describe("a bundle's room", () => {
    it('holds 64 of what stacks to 64, 16 of what stacks to 16 and one of what does not stack', () => {
        for (const [name, fits] of [
            ['minecraft:stick', 64],
            ['minecraft:ender_pearl', 16],
            ['minecraft:diamond_sword', 1]
        ] as const) {
            const contents = edit();
            expect(contents.insert(stack(name, 99)), name).toBe(fits);
            expect(contents.insert(stack(name)), name).toBe(0);
        }
    });

    it('fills by weight across items: half a bundle of sticks leaves room for 8 ender pearls', () => {
        const contents = edit();
        expect(contents.insert(stack('minecraft:stick', 32))).toBe(32);
        expect(contents.roomFor(stack('minecraft:ender_pearl'))).toBe(8);
    });

    it('counts a bundle inside at what it holds and a sixteenth more', () => {
        const inner = edit();
        inner.insert(stack('minecraft:stick', 32));
        const outer = edit();
        expect(outer.insert(inner.bundle())).toBe(1);
        // 1 - (1/2 + 1/16) leaves 7/16, which is 28 sticks.
        expect(outer.roomFor(stack('minecraft:stick'))).toBe(28);
    });

    it('refuses a shulker box', () => {
        expect(edit().insert(stack('minecraft:shulker_box'))).toBe(0);
        expect(edit().insert(stack('minecraft:red_shulker_box'))).toBe(0);
    });

    it('merges a stack onto the same item it holds, which becomes the newest', () => {
        const contents = edit();
        contents.insert(stack('minecraft:stick', 4));
        contents.insert(stack('minecraft:apple', 2));
        contents.insert(stack('minecraft:stick', 3));
        expect(contents.contents().map((item) => [item.getName(), item.getAmount()])).toEqual([
            ['minecraft:stick', 7],
            ['minecraft:apple', 2]
        ]);
    });

    it('keeps two of an item that does not stack apart', () => {
        const contents = edit();
        contents.insert(stack('minecraft:bundle'));
        contents.insert(stack('minecraft:bundle'));
        expect(contents.contents()).toHaveLength(2);
    });
});

describe('taking out of a bundle', () => {
    it('takes the newest, then the pick, and clears the pick', () => {
        const contents = edit(filledBundle());
        expect(contents.removeOne()?.getName()).toBe('minecraft:diamond');

        const bundle = filledBundle();
        toggleSelectedBundleItem(bundle, 2);
        const picked = edit(bundle);
        expect(picked.removeOne()?.getName()).toBe('minecraft:apple');
        expect(picked.bundle().selectedBundleItem).toBe(-1);
        expect(bundleContentsOf(picked.bundle())).toEqual([DIAMOND, STICK]);
    });

    it('gives back the room it took', () => {
        const contents = edit();
        contents.insert(stack('minecraft:stick', 64));
        contents.removeOne();
        expect(contents.roomFor(stack('minecraft:stick'))).toBe(64);
        expect(contents.removeOne()).toBeUndefined();
    });

    it('empties one item from the newest stack each tick', () => {
        const contents = edit(filledBundle());
        // Three diamonds: take one count leaves two diamonds as the newest stack.
        const taken = contents.takeOne();
        expect(taken?.getName()).toBe('minecraft:diamond');
        expect(taken?.getAmount()).toBe(1);
        const [remaining] = bundleItemsOf(contents.bundle()) ?? [];
        expect(remaining?.getName()).toBe('minecraft:diamond');
        expect(remaining?.getAmount()).toBe(2);
    });

    it('takes the last count of a stack and removes the stack', () => {
        const contents = edit();
        contents.insert(stack('minecraft:stick', 1));
        expect(contents.takeOne()?.getName()).toBe('minecraft:stick');
        expect(contents.contents()).toEqual([]);
    });

    it('gives out nothing when empty', () => {
        expect(edit().takeOne()).toBeUndefined();
    });
});

describe("a bundle's templates", () => {
    it("keeps a stack's name, enchantments and spent durability", () => {
        const sword = stack('minecraft:diamond_sword')
            .withDisplay('Edge')
            .withEnchantments({ 'minecraft:sharpness': 3 })
            .withDurability(100);
        const contents = edit();
        contents.insert(sword);
        const [back] = bundleItemsOf(contents.bundle()) ?? [];
        expect(back?.getCustomName()).toBe('Edge');
        expect(back?.getEnchantmentLevel('minecraft:sharpness')).toBe(3);
        expect(back?.getDurability()).toBe(100);
        expect(templateOf(stack('minecraft:stick', 5))).toEqual({ id: 'minecraft:stick', count: 5 });
    });
});
