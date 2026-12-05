/**
 * A mount's inventory screen as a window a click is carried out in, numbered as Java's
 * `HorseInventoryMenu` numbers it: the saddle, the armor or carpet, the chest slots, then the
 * player's main inventory and its hotbar.
 * @javaSee HorseInventoryMenu.<init>
 */
import { itemMatchesName } from '@jsprismarine/entities/itemNames';

import type { DataEntity } from '../entity/data/DataEntity';
import { equippableSlotsOf } from '../entity/data/equippable';
import type { Item } from '../item/Item';
import type PlayerSession from '../player/PlayerSession';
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
 * @param write - Writes one changed container slot back, which is the entity runtime's
 *   `writeInventorySlot` so a saddle raises its `on_equip` event.
 */
export const mountContainerSlots = (
    mount: Pick<DataEntity, 'body'>,
    open: OpenMount,
    write: (slot: number, item: Item | null) => void
): OpenContainerSlots => {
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
                if (slot !== undefined && container?.get(slot) !== held[at]) write(slot, held[at] ?? null);
            }
        }
    };
};

/**
 * Whether one of a mount screen's saddle and armor slots takes an item: one its
 * `minecraft:equippable` entry accepts, on a mount that has the slot.
 * @param mount - The mount.
 * @param open - The open screen's slots.
 */
export const mountSlotTakes =
    (mount: Pick<DataEntity, 'instance'>, open: OpenMount) =>
    (screenSlot: number, item: Item): boolean => {
        const slot = open.slots[screenSlot];
        const entry = slot === undefined ? undefined : equippableSlotsOf(mount.instance)[slot];
        return entry?.acceptedItems.some((name) => itemMatchesName(item.getName(), item.meta, name)) === true;
    };

/**
 * A mount's screen as a window. Its chest slots take any stack, as Java's plain chest slots do,
 * and its saddle and armor slots one of what the mount's `minecraft:equippable` accepts there.
 * @param mount - The mount's slots, as {@link mountContainerSlots} reads them.
 * @param inventory - The player's inventory.
 * @param takes - Whether a saddle or armor slot takes an item, as {@link mountSlotTakes} answers.
 * @javaSee HorseInventoryMenu.<init>
 */
export const mountWindow = (
    mount: OpenContainerSlots,
    inventory: Pick<HumanInventory, 'container'>,
    takes: (screenSlot: number, item: Item) => boolean
): ClickWindow<StorageSlot> => {
    const size = mount.size;
    const equipment = [0, 1].filter((slot) => slot < size);
    return {
        slots: blockWindowSlots(size),
        ...blockWindowAccess(mount, inventory),
        clickable: () => true,
        capacity: (at, item) =>
            at.container === 'block' && at.slot < EQUIPMENT_SLOTS
                ? takes(at.slot, item)
                    ? 1
                    : 0
                : item.getMaxAmount(),
        swapSlot: ownSwapSlot,
        /**
         * A mount's stack goes to the player's slots, filled from the hotbar's end. A player's
         * stack goes to the saddle or armor slot that takes it, else to the chest.
         * @javaSee AbstractMountInventoryMenu.quickMoveStack
         */
        quickMove: (index, item): readonly QuickMoveRange[] => {
            if (index < size) return [{ start: size, end: size + OWN_SLOTS, reverse: true }];
            const worn = equipment
                .filter((slot) => takes(slot, item))
                .map((slot) => ({ start: slot, end: slot + 1, reverse: false }));
            return size > EQUIPMENT_SLOTS ? [...worn, { start: EQUIPMENT_SLOTS, end: size, reverse: false }] : worn;
        },
        gathersFrom: (index) => index >= EQUIPMENT_SLOTS
    };
};

/**
 * The open mount screen's own slots and the window they are laid out as, read from the mount the
 * screen is open on, or undefined once that mount is gone. What the window commits goes through
 * the entity runtime's `writeInventorySlot`.
 * @param session - The player with the screen open.
 * @param open - The open screen's slots.
 */
export const openMountWindow = (
    session: PlayerSession,
    open: OpenMount
): { readonly slots: OpenContainerSlots; readonly window: ClickWindow<StorageSlot> } | undefined => {
    const { runtime } = session.getWorld().dataEntities();
    const mount = runtime.byId(Number(open.entity));
    if (mount === undefined) return undefined;
    const slots = mountContainerSlots(mount, open, (slot, item) => runtime.writeInventorySlot(mount, slot, item));
    return { slots, window: mountWindow(slots, session.getPlayer().getInventory(), mountSlotTakes(mount, open)) };
};
