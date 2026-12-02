/**
 * A grindstone's screen as a window a click is carried out in, numbered as vanilla's grindstone
 * menu numbers it: 0 the item on top, 1 the item below, 2 the result, 3 to 29 the player's main
 * inventory and 30 to 38 its hotbar. The two input slots are the player's own while the screen is
 * open, as `OpenBlockContainer.inputs` keeps them, and closing the screen gives them back. The
 * result is no slot a click moves stacks through: taking it uses the grindstone, which the caller
 * carries out (`takeGrindstoneResult`).
 * @javaSee GrindstoneMenu.<init>(ILnet/minecraft/world/entity/player/Inventory;Lnet/minecraft/world/inventory/ContainerLevelAccess;)V
 */
import { GRINDSTONE_BOTTOM, GRINDSTONE_TOP, grindstoneTakes } from '../enchantment/grindstone';
import type { Item } from '../item/Item';
import type { ClickWindow, QuickMoveRange } from './containerClicks';
import type HumanInventory from './HumanInventory';
import { ownSwapSlot } from './inventoryWindow';
import type { InventorySlot, WindowGrid } from './inventoryWindow';

/** The window slot of the grindstone's result. */
export const GRINDSTONE_RESULT_SLOT = 2;

/** Where the player's slots start and end, and where its hotbar starts among them. */
const FIRST_OWN = 3;
const FIRST_HOTBAR = FIRST_OWN + 27;
const END = FIRST_HOTBAR + 9;

/** The player's main inventory and hotbar, which a shift-clicked result fills from the hotbar's end. */
export const GRINDSTONE_OWN_SLOTS_FROM_END: QuickMoveRange = { start: FIRST_OWN, end: END, reverse: true };

/** The slot a window index names: one of the grindstone's inputs, or the player's main inventory and hotbar. */
const slotAt = (index: number): InventorySlot => {
    if (index < GRINDSTONE_RESULT_SLOT) return { container: 'crafting', slot: index };
    if (index === GRINDSTONE_RESULT_SLOT) return { container: 'cursor', slot: -1 };
    if (index < FIRST_HOTBAR) return { container: 'inventory', slot: 9 + index - FIRST_OWN };
    return { container: 'inventory', slot: index - FIRST_HOTBAR };
};

const SLOTS: readonly InventorySlot[] = Array.from({ length: END }, (_, index) => slotAt(index));

/** A range of window slots a shift-click fills in order. */
const range = (start: number, end: number, reverse = false): QuickMoveRange => ({ start, end, reverse });

/**
 * A grindstone's screen as a window. Either input takes only a stack that wears down or carries an
 * enchantment. A shift-click moves an input to the player's slots; a player's stack goes into the
 * inputs while one of them is empty, and otherwise between the main inventory and the hotbar.
 * @javaSee GrindstoneMenu.quickMoveStack
 * @param inventory - The player's inventory.
 * @param inputs - The grindstone's two input slots, as the open window keeps them.
 */
export const grindstoneWindow = (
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
    clickable: (index) => index !== GRINDSTONE_RESULT_SLOT,
    capacity: (at, item) => {
        if (at.slot < 0) return 0;
        if (at.container === 'crafting') return grindstoneTakes(item) ? item.getMaxAmount() : 0;
        return item.getMaxAmount();
    },
    swapSlot: ownSwapSlot,
    quickMove: (index): readonly QuickMoveRange[] => {
        if (index < GRINDSTONE_RESULT_SLOT) return [range(FIRST_OWN, END)];
        if (inputs.get(GRINDSTONE_TOP) === null || inputs.get(GRINDSTONE_BOTTOM) === null)
            return [range(0, GRINDSTONE_RESULT_SLOT)];
        return index < FIRST_HOTBAR ? [range(FIRST_HOTBAR, END)] : [range(FIRST_OWN, FIRST_HOTBAR)];
    },
    gathersFrom: (index) => index !== GRINDSTONE_RESULT_SLOT
});
