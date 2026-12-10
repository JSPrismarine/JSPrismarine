import CraftingInput from '../crafting/CraftingInput';
import type { Item } from '../item/Item';
import type HumanInventory from './HumanInventory';

/** The player whose crafting grid and loose stacks go back into the inventory. */
export interface ReturningPlayer {
    getInventory(): Pick<HumanInventory, 'container'>;
    getCraftingInput(): CraftingInput;
}

/** What {@link returnToInventory} could not put back, and where it put the rest. */
export interface ReturnedStacks {
    /** The stacks the inventory had no room for, which the caller drops at the player's feet. */
    readonly overflow: Item[];
    /** The main inventory slots that now hold a different stack, which the client is shown. */
    readonly putBack: number[];
}

/**
 * Puts `loose` and whatever is in the crafting grid back into the player's main inventory, and
 * empties the grid. `loose` is what the caller already took out of a slot the player loses, such
 * as the cursor or the inputs of a window that closed.
 *
 * Vanilla does this when a screen closes and when a player leaves: a stack in the grid, on the
 * cursor or in a workstation's slots is saved nowhere, so it either goes back or is lost.
 *
 * @param player - The player, whose grid this empties and whose inventory takes the stacks.
 * @param loose - Stacks already taken out of their slots.
 * @returns The overflow to drop, and the inventory slots that changed.
 */
export const returnToInventory = (player: ReturningPlayer, loose: readonly Item[]): ReturnedStacks => {
    const craftingInput = player.getCraftingInput();
    const inventory = player.getInventory().container('inventory');
    const before = [...inventory.items()];
    const overflow: Item[] = [];

    const giveBack = (item: Item): void => {
        const left = inventory.add(item);
        // A copy of the stack, so what falls keeps its enchantments, name and durability.
        if (left > 0) overflow.push(item.withCount(left));
    };

    for (const item of loose) giveBack(item);
    for (let slot = 0; slot < CraftingInput.SLOTS; slot++) {
        const item = craftingInput.get(slot);
        if (!item) continue;
        giveBack(item);
        craftingInput.set(slot, null);
    }

    // Each slot a stack went back into holds a new stack.
    const putBack = inventory.items().flatMap((item, slot) => (item === before[slot] ? [] : [slot]));
    return { overflow, putBack };
};
