/**
 * What a middle click does to the inventory: it puts a picked stack, a block's item or an entity's
 * spawn egg, in the hand. The block and the entity pick share it, as Java's handlers share
 * `tryPickItem`.
 */
import type { Item } from '../item/Item';
import { HOTBAR_SIZE } from './EntityInventory';
import type HumanInventory from './HumanInventory';
import { stacksWith } from './ItemContainer';

/** The slots of the main inventory a pick searches, the hotbar's first: Java's `items`. */
const MAIN_SLOTS = 36;

/**
 * The hotbar slot a picked stack goes to: from the hand on, the first empty slot, then the first
 * that holds nothing enchanted, and the hand's own slot when every one does.
 * @javaSource Inventory.getSuitableHotbarSlot
 */
const suitableHotbarSlot = (inventory: HumanInventory): number => {
    const hand = inventory.getHandSlot();
    const slots = inventory.container('inventory');
    const order = Array.from({ length: HOTBAR_SIZE }, (_, step) => (hand + step) % HOTBAR_SIZE);
    return (
        order.find((slot) => slots.get(slot) === null) ??
        order.find((slot) => (slots.get(slot)?.getEnchantments().size ?? 0) === 0) ??
        hand
    );
};

/**
 * Puts a picked stack in the hand, and returns the slots that changed.
 *
 * The same stack already in the hotbar is only selected. One elsewhere in the inventory trades
 * places with the stack in a suitable hotbar slot. A player with infinite materials who has no
 * such stack is given it in that hotbar slot, and what was there moves to the first empty slot,
 * or is lost when there is none, as vanilla's is.
 * @param inventory - The picking player's inventory.
 * @param picked - The stack the pick asks for.
 * @param infinite - Whether the player has infinite materials, which only creative does.
 * @returns The inventory slots whose stacks changed, which the client is shown.
 * @javaSource ServerGamePacketListenerImpl.tryPickItem
 * @javaSee Inventory.pickSlot
 * @javaSee Inventory.addAndPickItem
 */
export const pickInto = (inventory: HumanInventory, picked: Item, infinite: boolean): number[] => {
    const slots = inventory.container('inventory');
    const all = Array.from({ length: Math.min(MAIN_SLOTS, slots.size) }, (_, slot) => slot);
    const found = all.find((slot) => {
        const held = slots.get(slot);
        return held !== null && stacksWith(held, picked);
    });
    if (found !== undefined && inventory.isHandSlot(found)) {
        inventory.setHandSlot(found);
        return [];
    }
    if (found === undefined && !infinite) return [];

    const target = suitableHotbarSlot(inventory);
    inventory.setHandSlot(target);
    const displaced = slots.get(target);
    if (found !== undefined) {
        slots.set(target, slots.get(found));
        slots.set(found, displaced);
        return [target, found];
    }
    const free = displaced === null ? undefined : all.find((slot) => slots.get(slot) === null);
    if (free !== undefined) slots.set(free, displaced);
    slots.set(target, picked);
    return free === undefined ? [target] : [target, free];
};
