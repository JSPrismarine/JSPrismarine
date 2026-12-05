/**
 * The windows a player's screen is laid out as, which hold the rules for what each slot takes.
 *
 * A Java click is carried out in one of these windows (`containerClicks`), and its `capacity`
 * says how many of an item a slot takes. A Bedrock stack request names its slots by store
 * instead (`stackRequest`), and {@link slotCapacity} asks the same windows, so both editions read
 * one rule for a slot.
 */
import { WindowTypes } from '@jsprismarine/minecraft';

import type { Item } from '../item/Item';
import type PlayerSession from '../player/PlayerSession';
import type { OpenBlockContainer } from '../player/PlayerSession';
import { isBrewingFuelItem, isBrewingReagent, isBrewingStand, isPotionInput } from '../world/brewing';
import { isCookingStation, stationCooks } from '../world/cooking';
import { beaconWindow } from './beaconWindow';
import { brewingWindow } from './brewingWindow';
import type { ClickWindow } from './containerClicks';
import type { OpenContainerSlots } from './containerStore';
import { windowBlockOf } from './containerViewers';
import { crafterDisabledSlotsAt } from './crafterSlots';
import { crafterWindow } from './crafterWindow';
import { enchantingWindow } from './enchantingWindow';
import { furnaceWindow } from './furnaceWindow';
import { inventoryWindow } from './inventoryWindow';
import { mountSlotTakes, mountWindow } from './mountWindow';
import type { WindowGrid } from './inventoryWindow';
import type { StackSlot } from './stackRequest';
import { isStorageScreen, storageWindow } from './storageWindow';
import type { StorageSlot } from './storageWindow';

/** The input slots an open workstation keeps, as a window reads and writes them. */
export const inputsOf = (open: OpenBlockContainer): WindowGrid => ({
    get: (at) => open.inputs[at] ?? null,
    set: (at, item) => {
        open.inputs[at] = item;
    }
});

/**
 * The window a block's screen is laid out as, for a storage block, a crafter, a cooking station
 * or a brewing stand, or undefined for a screen whose clicks are not applied yet.
 * @param session - The player with the screen open.
 * @param open - The open screen.
 * @param block - The block's slots.
 */
export const blockWindowOf = (
    session: PlayerSession,
    open: OpenBlockContainer,
    block: OpenContainerSlots
): ClickWindow<StorageSlot> | undefined => {
    const inventory = session.getPlayer().getInventory();
    if (open.mount !== undefined) {
        const mount = session.getWorld().dataEntities().runtime.byId(Number(open.mount.entity));
        return mount === undefined ? undefined : mountWindow(block, inventory, mountSlotTakes(mount, open.mount));
    }
    if (isStorageScreen(open.screen)) return storageWindow(open.identifier, block, inventory);
    if (open.screen === WindowTypes.CRAFTER) {
        return crafterWindow(block, inventory, crafterDisabledSlotsAt(session, windowBlockOf(open)));
    }
    const content = session.getServer().getContent();
    if (isBrewingStand(open.identifier)) {
        const stack = (item: Item) => ({ identifier: item.getName(), meta: item.meta });
        return brewingWindow(block, inventory, {
            potionInput: (item) => content !== undefined && isPotionInput(content, stack(item)),
            reagent: (item) => content !== undefined && isBrewingReagent(content, stack(item)),
            fuel: (item) => content !== undefined && isBrewingFuelItem(content, item.getName())
        });
    }
    if (!isCookingStation(open.identifier)) return undefined;
    return furnaceWindow(block, inventory, {
        cooks: (item) =>
            content !== undefined &&
            stationCooks(content, open.identifier, { identifier: item.getName(), meta: item.meta }),
        burns: (item) => item.getBurnTime() > 0
    });
};

/**
 * How many of `item` a slot holds at most, by the rules its window holds a Java click to: 0 for a
 * slot that does not take it. An armor slot takes one of what is worn there, a block's slot what
 * its window takes, such as only fuel in a furnace's fuel slot, and a beacon's payment slot and an
 * enchanting table's two slots what theirs take. A slot no window rule covers takes a full stack.
 * @param session - The player.
 * @param at - The slot, by the store that keeps it.
 * @param item - The stack going in.
 * @param block - The open block's slots, or null for a screen that keeps none.
 */
export const slotCapacity = (
    session: PlayerSession,
    at: Pick<StackSlot, 'store' | 'index'>,
    item: Item,
    block: OpenContainerSlots | null
): number => {
    const inventory = session.getPlayer().getInventory();
    const open = session.getOpenBlockContainer();
    switch (at.store) {
        case 'armor':
            return inventoryWindow(inventory).capacity({ container: 'armor', slot: at.index }, item);
        case 'block': {
            const window = open === undefined || block === null ? undefined : blockWindowOf(session, open, block);
            return window?.capacity({ container: 'block', slot: at.index }, item) ?? item.getMaxAmount();
        }
        case 'station': {
            const slot = { container: 'crafting', slot: at.index } as const;
            if (open?.screen === WindowTypes.BEACON)
                return beaconWindow(inventory, inputsOf(open)).capacity(slot, item);
            if (open?.screen === WindowTypes.ENCHANTMENT) {
                return enchantingWindow(inventory, inputsOf(open)).capacity(slot, item);
            }
            return item.getMaxAmount();
        }
        default:
            return item.getMaxAmount();
    }
};
