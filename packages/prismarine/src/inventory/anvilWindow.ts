/**
 * An anvil's screen as a window a click is carried out in, numbered as vanilla's anvil menu
 * numbers it: 0 the item being worked on, 1 the second item, 2 the result, 3 to 29 the player's
 * main inventory and 30 to 38 its hotbar. The two input slots are the player's own while the
 * screen is open, as `OpenBlockContainer.inputs` keeps them, and closing the screen gives them
 * back. The result is no slot a click moves stacks through: taking it uses the anvil, which the
 * caller carries out (`takeFromAnvilSlots`).
 * @javaSee ItemCombinerMenu.quickMoveStack
 */
import type { Item } from '../item/Item';
import type { ClickWindow, QuickMoveRange } from './containerClicks';
import type HumanInventory from './HumanInventory';
import { ownSwapSlot } from './inventoryWindow';
import type { InventorySlot, WindowGrid } from './inventoryWindow';

/** The window slot of the anvil's result. */
export const ANVIL_RESULT_SLOT = 2;

/** Where the player's slots start and end, and where its hotbar starts among them. */
const FIRST_OWN = 3;
const FIRST_HOTBAR = FIRST_OWN + 27;
const END = FIRST_HOTBAR + 9;

/** The player's main inventory and hotbar, which a shift-clicked result fills from the hotbar's end. */
export const ANVIL_OWN_SLOTS_FROM_END: QuickMoveRange = { start: FIRST_OWN, end: END, reverse: true };

/** The slot a window index names: one of the anvil's inputs, or the player's main inventory and hotbar. */
const slotAt = (index: number): InventorySlot => {
    if (index < ANVIL_RESULT_SLOT) return { container: 'crafting', slot: index };
    if (index === ANVIL_RESULT_SLOT) return { container: 'cursor', slot: -1 };
    if (index < FIRST_HOTBAR) return { container: 'inventory', slot: 9 + index - FIRST_OWN };
    return { container: 'inventory', slot: index - FIRST_HOTBAR };
};

const SLOTS: readonly InventorySlot[] = Array.from({ length: END }, (_, index) => slotAt(index));

/** A range of window slots a shift-click fills in order. */
const range = (start: number, end: number, reverse = false): QuickMoveRange => ({ start, end, reverse });

/**
 * An anvil's screen as a window. Either input slot takes any stack. A shift-click moves an
 * input to the player's slots, and a player's stack into the inputs.
 * @javaSee ItemCombinerMenu.canMoveIntoInputSlots
 * @param inventory - The player's inventory.
 * @param inputs - The anvil's two input slots, as the open window keeps them.
 */
export const anvilWindow = (
    inventory: Pick<HumanInventory, 'container'>,
    inputs: WindowGrid
): ClickWindow<InventorySlot> => ({
    slots: SLOTS,
    cursor: { container: 'cursor', slot: 0 },
    read: (at): Item | null => {
        if (at.container === 'crafting') return inputs.get(at.slot);
        return at.slot < 0 ? null : inventory.container(at.container).get(at.slot);
    },
    write: (at, item) => {
        if (at.container === 'crafting') inputs.set(at.slot, item);
        else if (at.slot >= 0) inventory.container(at.container).set(at.slot, item);
    },
    clickable: (index) => index !== ANVIL_RESULT_SLOT,
    capacity: (at, item) => (at.slot < 0 ? 0 : item.getMaxAmount()),
    swapSlot: ownSwapSlot,
    quickMove: (index): readonly QuickMoveRange[] => {
        if (index < ANVIL_RESULT_SLOT) return [range(FIRST_OWN, END)];
        // Every stack may go into an anvil's inputs, so vanilla never moves one between the
        // main inventory and the hotbar here.
        return [range(0, ANVIL_RESULT_SLOT)];
    },
    gathersFrom: (index) => index !== ANVIL_RESULT_SLOT
});
