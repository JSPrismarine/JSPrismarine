import { describe, expect, it } from 'vitest';

import { bundleContentsOf, bundleItemToTake, toggleSelectedBundleItem } from './bundleContents';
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
