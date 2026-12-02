/**
 * A left or right click that a bundle takes over, on the cursor or in the slot clicked: a stack
 * goes into the bundle, or the bundle's picked or newest stack comes out, instead of the stacks
 * being picked up, put down or swapped. `containerClicks` asks here before any other pickup.
 * @javaSee AbstractContainerMenu.tryItemClickBehaviourOverride
 */
import { BundleEdit, canGoInBundle, toggleSelectedBundleItem } from '../item/bundleContents';
import type { Item } from '../item/Item';
import type { ClickOutcome, ClickSound, ClickWindow } from './containerClicks';
import { splitOff } from './stackMoves';

/**
 * A bundle's sounds, which play at 0.8 volume and a pitch from 0.8 to 1.2, but for the one a stack
 * that does not fit makes.
 * @javaSource BundleItem.playInsertSound
 * @javaSource BundleItem.playRemoveOneSound
 * @javaSource BundleItem.playInsertFailSound
 */
const BUNDLE_SOUNDS = {
    insert: { name: 'bundle.insert', volume: 0.8, pitch: { from: 0.8, spread: 0.4 } },
    removeOne: { name: 'bundle.remove_one', volume: 0.8, pitch: { from: 0.8, spread: 0.4 } },
    insertFail: { name: 'bundle.insert_fail', volume: 1, pitch: 1 }
} as const satisfies Record<string, ClickSound>;

/** Whether a click may change what a slot holds: it may put its own stack back, and gives it out. */
const allowsModification = <S>(window: ClickWindow<S>, slot: S, held: Item | null): boolean =>
    window.takesNothing?.(slot) !== true && (held === null || window.capacity(slot, held) > 0);

/** A click that changed a bundle, which writes the bundle back where it came from. */
const bundleClicked = <S>(window: ClickWindow<S>, at: S, contents: BundleEdit, sound?: ClickSound): ClickOutcome => {
    window.write(at, contents.bundle());
    return sound === undefined ? { applied: true, thrown: [] } : { applied: true, thrown: [], sound };
};

/**
 * A left or right click with a bundle on the cursor over a slot: a left click on a stack puts as
 * much of it in the bundle as fits, and a right click on an empty slot takes the bundle's picked
 * or newest stack out into it.
 * @returns What it did, or undefined when the bundle leaves the click to go on as usual.
 * @javaSource BundleItem.overrideStackedOnOther
 * @javaSource BundleContents$Mutable.tryTransfer
 */
export const bundleStackedOnSlot = <S>(window: ClickWindow<S>, slot: S, button: number): ClickOutcome | undefined => {
    const { cursor } = window;
    const carried = window.read(cursor);
    const contents = carried === null ? undefined : BundleEdit.of(carried);
    if (contents === undefined) return undefined;
    const held = window.read(slot);
    if (button === 0 && held !== null) {
        let taken = 0;
        const room = contents.roomFor(held);
        // A slot that refuses its own stack back, such as a result, gives only the whole of it.
        if (canGoInBundle(held) && (allowsModification(window, slot, held) || room >= held.getAmount())) {
            const moving = Math.min(held.getAmount(), room);
            if (moving > 0) {
                taken = contents.insert(held.withCount(moving));
                window.write(slot, held.getAmount() > taken ? held.withCount(held.getAmount() - taken) : null);
            }
        }
        return bundleClicked(window, cursor, contents, taken > 0 ? BUNDLE_SOUNDS.insert : BUNDLE_SOUNDS.insertFail);
    }
    if (button === 1 && held === null) {
        const removed = contents.removeOne();
        if (removed === undefined) return bundleClicked(window, cursor, contents);
        // Into the slot as far as it takes the stack, and what it does not take back into the bundle.
        const placed = Math.min(removed.getAmount(), window.capacity(slot, removed));
        if (placed > 0) window.write(slot, splitOff(removed, placed));
        if (placed < removed.getAmount()) {
            contents.insert(removed.withCount(removed.getAmount() - placed));
            return bundleClicked(window, cursor, contents);
        }
        return bundleClicked(window, cursor, contents, BUNDLE_SOUNDS.removeOne);
    }
    return undefined;
};

/**
 * A left or right click over a bundle in a slot: a left click with a stack puts as much of it in
 * the bundle as fits, and a right click with nothing takes the bundle's picked or newest stack
 * out onto the cursor. Any other click clears the bundle's pick and goes on as usual.
 * @returns What it did, or undefined when the click goes on as usual.
 * @javaSource BundleItem.overrideOtherStackedOnMe
 */
export const stackedOnBundle = <S>(window: ClickWindow<S>, slot: S, button: number): ClickOutcome | undefined => {
    const { cursor } = window;
    const bundle = window.read(slot);
    const contents = bundle === null ? undefined : BundleEdit.of(bundle);
    if (bundle === null || contents === undefined) return undefined;
    const carried = window.read(cursor);
    const allowed = allowsModification(window, slot, bundle);
    if (button === 0 && carried !== null) {
        const taken = allowed ? contents.insert(carried) : 0;
        if (taken > 0)
            window.write(cursor, carried.getAmount() > taken ? carried.withCount(carried.getAmount() - taken) : null);
        return bundleClicked(window, slot, contents, taken > 0 ? BUNDLE_SOUNDS.insert : BUNDLE_SOUNDS.insertFail);
    }
    if (button === 1 && carried === null) {
        const removed = allowed ? contents.removeOne() : undefined;
        if (removed === undefined) return bundleClicked(window, slot, contents);
        window.write(cursor, removed);
        return bundleClicked(window, slot, contents, BUNDLE_SOUNDS.removeOne);
    }
    toggleSelectedBundleItem(bundle, -1);
    return undefined;
};
