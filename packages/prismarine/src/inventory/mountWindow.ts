/**
 * A mount's inventory screen as a window a click is carried out in, numbered as Java's
 * `HorseInventoryMenu` numbers it: the saddle, the armor or carpet, the chest slots, then the
 * player's main inventory and its hotbar.
 * @javaSee HorseInventoryMenu.<init>
 */
import type { DataEntity } from '../entity/data/DataEntity';
import type { Item } from '../item/Item';
import type { OpenMount } from '../player/PlayerSession';
import type { ClickWindow, QuickMoveRange } from './containerClicks';
import type { OpenContainerSlots } from './containerStore';
import type HumanInventory from './HumanInventory';
import { ownSwapSlot } from './inventoryWindow';
import type { StorageSlot } from './storageWindow';
import { blockWindowAccess, blockWindowSlots } from './storageWindow';

/** The screen's slots before its chest: the saddle's and the armor's. */
const EQUIPMENT_SLOTS = 2;

/** How many of the player's own slots follow the mount's: the main inventory's 27, then the hotbar's 9. */
const OWN_SLOTS = 36;

/** The mount's container its screen shows, which every mount keeps as `inventory`. */
const containerOf = (mount: Pick<DataEntity, 'body'>) => mount.body.inventory.containerNamed('inventory');

/**
 * What each of a mount screen's own slots holds, in the screen's order.
 * @param mount - The mount.
 * @param slots - Its container slot behind each screen slot, as {@link OpenMount.slots} lists them.
 */
export const mountSlotItemsOf = (
    mount: Pick<DataEntity, 'body'>,
    slots: readonly (number | undefined)[]
): (Item | null)[] => {
    const container = containerOf(mount);
    return slots.map((slot) => (slot === undefined ? null : (container?.get(slot) ?? null)));
};

/**
 * A mount screen's own slots, read from the mount and written back to it only on `commit`, so a
 * click the window refuses changes nothing.
 * @param mount - The mount.
 * @param open - The open screen's slots.
 */
export const mountContainerSlots = (mount: Pick<DataEntity, 'body'>, open: OpenMount): OpenContainerSlots => {
    const container = containerOf(mount);
    const read = (): (Item | null)[] => mountSlotItemsOf(mount, open.slots);
    let held = read();
    return {
        size: open.slots.length,
        get: (slot) => held[slot] ?? null,
        set: (slot, item) => {
            if (slot >= 0 && slot < held.length) held[slot] = item;
        },
        rollBack: () => {
            held = read();
        },
        commit: () => {
            for (const [at, slot] of open.slots.entries()) {
                if (slot !== undefined && container?.get(slot) !== held[at]) container?.set(slot, held[at] ?? null);
            }
        }
    };
};

/**
 * A mount's screen as a window. Its chest slots take any stack, as Java's plain chest slots do.
 * Its saddle and armor slots are shown but refuse clicks: a saddle or armor goes on by using it on
 * the mount, which runs the events the mount's `minecraft:equippable` names.
 * @param mount - The mount's slots, as {@link mountContainerSlots} reads them.
 * @param inventory - The player's inventory.
 */
export const mountWindow = (
    mount: OpenContainerSlots,
    inventory: Pick<HumanInventory, 'container'>
): ClickWindow<StorageSlot> => {
    const size = mount.size;
    return {
        slots: blockWindowSlots(size),
        ...blockWindowAccess(mount, inventory),
        clickable: (index) => index >= EQUIPMENT_SLOTS,
        capacity: (at, item) => (at.container === 'block' && at.slot < EQUIPMENT_SLOTS ? 0 : item.getMaxAmount()),
        swapSlot: ownSwapSlot,
        /**
         * A chest slot's stack goes to the player's slots, filled from the hotbar's end, and a
         * player's stack to the chest.
         * @javaSee AbstractMountInventoryMenu.quickMoveStack
         */
        quickMove: (index): readonly QuickMoveRange[] =>
            index < size
                ? [{ start: size, end: size + OWN_SLOTS, reverse: true }]
                : size > EQUIPMENT_SLOTS
                  ? [{ start: EQUIPMENT_SLOTS, end: size, reverse: false }]
                  : [],
        gathersFrom: (index) => index >= EQUIPMENT_SLOTS
    };
};
