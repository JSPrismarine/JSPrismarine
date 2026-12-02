/**
 * What a bundle holds, read off its stack, and the stack the player picked in it.
 *
 * A bundle keeps its contents in its `minecraft:bundle_contents` component, which the stack's
 * bag holds in Java's JSON form once anything sets it, and which the item type gives as an empty
 * list otherwise. A Java client picks one of the stacks in a bundle's tooltip, and vanilla's next
 * right click on the bundle takes that stack out of it rather than the newest.
 *
 * The server does not put stacks into a bundle or take them out on a click yet, and a Java slot
 * does not carry a bundle's contents
 * ([#3769](https://github.com/JSPrismarine/JSPrismarine/issues/3769)).
 */
import type { Item } from './Item';

/** The component a bundle keeps its contents in. */
const BUNDLE_CONTENTS = 'minecraft:bundle_contents';

/**
 * The stacks a bundle holds, newest first, in Java's JSON form.
 * @param item - The stack.
 * @returns The stacks, or undefined for an item that is no bundle.
 */
export const bundleContentsOf = (item: Item): readonly unknown[] | undefined => {
    const contents = item.rawComponent(BUNDLE_CONTENTS);
    return Array.isArray(contents) ? contents : undefined;
};

/**
 * Picks a stack in a bundle, by its place in the contents, as the player does in the bundle's
 * tooltip. Picking the stack already picked, or a place the contents do not reach, such as -1,
 * clears the pick. An item that is no bundle is left alone.
 *
 * The stack changes in place: see {@link Item.selectedBundleItem}.
 * @param item - The bundle.
 * @param index - The place in the contents.
 * @javaSource BundleItem.toggleSelectedItem
 * @javaSource BundleContents$Mutable.toggleSelectedItem
 */
export const toggleSelectedBundleItem = (item: Item, index: number): void => {
    const contents = bundleContentsOf(item);
    if (contents === undefined) return;
    const outside = index < 0 || index >= contents.length;
    item.selectedBundleItem = item.selectedBundleItem === index || outside ? -1 : index;
};

/**
 * The place in a bundle's contents of the stack a right click takes out: the picked one, or the
 * newest when none is picked or the pick no longer falls inside the contents.
 * @param item - The bundle.
 * @returns The place, or undefined for an empty bundle or an item that is no bundle.
 * @javaSee BundleContents$Mutable.removeOne
 */
export const bundleItemToTake = (item: Item): number | undefined => {
    const contents = bundleContentsOf(item);
    if (contents === undefined || contents.length === 0) return undefined;
    const picked = item.selectedBundleItem;
    return picked >= 0 && picked < contents.length ? picked : 0;
};
