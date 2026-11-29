import { Vector3 } from '@jsprismarine/math';
import { Gametype } from '@jsprismarine/minecraft';

import { HOTBAR_SIZE } from '../../inventory/EntityInventory';
import type HumanInventory from '../../inventory/HumanInventory';
import { stacksWith } from '../../inventory/ItemContainer';
import { pickedItemOf } from '../../item/blockItems';
import type { Item } from '../../item/Item';
import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';
import { MAX_BLOCK_TARGET_DISTANCE } from './BlockTarget';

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
 * @javaSource ServerGamePacketListenerImpl.tryPickItem
 * @javaSee Inventory.pickSlot
 * @javaSee Inventory.addAndPickItem
 */
const pickInto = (inventory: HumanInventory, picked: Item, infinite: boolean): number[] => {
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

/**
 * The player middle-clicked a block to take its item into the hand.
 *
 * The block has to be in reach and in a loaded chunk, and has to have an item: air, fire and
 * fluids have none. The item is the block's pick, which most blocks share their name with.
 * A spectator holds nothing, so its pick does nothing. Known gap: a pick that asks for the
 * block's data does not copy the block entity's data onto the stack yet
 * ([#3969](https://github.com/JSPrismarine/JSPrismarine/issues/3969)).
 * @javaSee ServerGamePacketListenerImpl.handlePickItemFromBlock
 */
export default class PickBlockHandler implements IntentHandler<'pickBlock'> {
    public static readonly Kind = 'pickBlock';

    /** Picks the block's item into the hand, then shows the client the slots and the hand. */
    public handle({ position }: Intent<'pickBlock'>, { session, step, services, log }: InputContext): undefined {
        const player = session.getPlayer();
        if (player.gamemode === Gametype.SPECTATOR) return;

        const distance = session.getViewPosition().distanceTo(new Vector3(position.x, position.y, position.z));
        if (!(distance <= MAX_BLOCK_TARGET_DISTANCE)) {
            log.verbose(`Dropped a block pick from ${session.identity.name}: it is ${distance.toFixed(1)} blocks away`);
            return;
        }
        // Read only from a chunk in memory, so a pick cannot make the server load terrain.
        const block = session.getWorld().loadedBlockAt(position.x, position.y, position.z);
        const picked = block === undefined ? undefined : pickedItemOf(services.content, block);
        if (picked === undefined) return;

        const inventory = player.getInventory();
        const changed = pickInto(inventory, picked, player.gamemode === Gametype.CREATIVE);
        for (const slot of changed) step.output(session.sendOwnSlot('inventory', slot));
        // Vanilla tells the client its hand even when the pick moved nothing.
        step.output(session.presenter.showHeldSlot(inventory.getHandSlot()));
    }
}
