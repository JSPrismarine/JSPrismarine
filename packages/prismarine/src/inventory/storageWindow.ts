/**
 * A storage block's screen as a window a click is carried out in, numbered as vanilla's chest,
 * hopper, dispenser and shulker box menus number it: the block's slots first, then the player's
 * main inventory and then its hotbar.
 * @javaSee ChestMenu.<init>(Lnet/minecraft/world/inventory/MenuType;ILnet/minecraft/world/entity/player/Inventory;Lnet/minecraft/world/Container;I)V
 */
import { WindowTypes } from '@jsprismarine/minecraft';

import type { Item } from '../item/Item';
import type { ClickWindow, QuickMoveRange } from './containerClicks';
import type { OpenContainerSlots } from './containerStore';
import type HumanInventory from './HumanInventory';
import { ownSwapSlot } from './inventoryWindow';
import type { OwnSlot } from './inventoryWindow';

/** The screens whose window is the block's slots above the player's own inventory. */
const STORAGE_SCREENS: ReadonlySet<WindowTypes> = new Set([
    WindowTypes.CONTAINER,
    WindowTypes.HOPPER,
    WindowTypes.DISPENSER,
    WindowTypes.DROPPER
]);

/** Whether a screen is a storage block's, which {@link storageWindow} lays out. */
export const isStorageScreen = (screen: WindowTypes): boolean => STORAGE_SCREENS.has(screen);

/** A slot of a storage window: one of the block's, or one of the player's own. */
export type StorageSlot = OwnSlot | { readonly container: 'block'; readonly slot: number };

/** How many of the player's own slots follow the block's: the main inventory's 27, then the hotbar's 9. */
const OWN_SLOTS = 36;

/** Where the main inventory starts in the player's own container, after the hotbar. */
const FIRST_MAIN = 9;
const HOTBAR = 9;

/**
 * Whether an item may go inside a container item: everything but a shulker box, which a shulker
 * box's slots refuse.
 * @javaSee ShulkerBoxSlot.mayPlace
 */
const fitsInsideContainerItems = (item: Item): boolean => !item.getName().endsWith('shulker_box');

/**
 * A storage block's screen as a window.
 * @param identifier - The block the screen is open on.
 * @param block - The block's slots.
 * @param inventory - The player's inventory.
 */
export const storageWindow = (
    identifier: string,
    block: OpenContainerSlots,
    inventory: Pick<HumanInventory, 'container'>
): ClickWindow<StorageSlot> => {
    const size = block.size;
    const own = (index: number): OwnSlot =>
        index < size + OWN_SLOTS - HOTBAR
            ? { container: 'inventory', slot: FIRST_MAIN + index - size }
            : { container: 'inventory', slot: index - size - (OWN_SLOTS - HOTBAR) };
    const slots: readonly StorageSlot[] = Array.from({ length: size + OWN_SLOTS }, (_, index) =>
        index < size ? { container: 'block', slot: index } : own(index)
    );
    const shulker = identifier.endsWith('shulker_box');
    return {
        slots,
        cursor: { container: 'cursor', slot: 0 },
        read: (at) => (at.container === 'block' ? block.get(at.slot) : inventory.container(at.container).get(at.slot)),
        write: (at, item) => {
            if (at.container === 'block') block.set(at.slot, item);
            else inventory.container(at.container).set(at.slot, item);
        },
        clickable: () => true,
        capacity: (at, item) =>
            at.container === 'block' && shulker && !fitsInsideContainerItems(item) ? 0 : item.getMaxAmount(),
        swapSlot: ownSwapSlot,
        /**
         * A block's slot goes to the player's, filled from the hotbar's end, and a player's slot
         * to the block's.
         * @javaSource ChestMenu.quickMoveStack
         */
        quickMove: (index): readonly QuickMoveRange[] =>
            index < size
                ? [{ start: size, end: size + OWN_SLOTS, reverse: true }]
                : [{ start: 0, end: size, reverse: false }],
        gathersFrom: () => true
    };
};
