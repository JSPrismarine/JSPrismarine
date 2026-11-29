/**
 * A crafting table's screen as a window a click is carried out in, numbered as vanilla's crafting
 * menu numbers it: 0 the result, 1 to 9 the 3x3 grid, 10 to 36 the player's main inventory and 37
 * to 45 its hotbar. The grid is the player's own crafting input, and the result is no slot a click
 * moves stacks through: taking it crafts, which the caller carries out (`gridCraft`).
 * @javaSee CraftingMenu.quickMoveStack
 */
import type { Item } from '../item/Item';
import type { ClickWindow, QuickMoveRange } from './containerClicks';
import type HumanInventory from './HumanInventory';
import { ownSwapSlot } from './inventoryWindow';
import type { InventorySlot, WindowGrid } from './inventoryWindow';

/** The window slot of the crafting result. */
export const WORKBENCH_RESULT_SLOT = 0;

/** Where each part of the window starts, and where it ends. */
const FIRST_GRID = 1;

/** How many slots the 3x3 grid has, which follow the result. */
export const WORKBENCH_GRID_SLOTS = 9;
const FIRST_MAIN = FIRST_GRID + WORKBENCH_GRID_SLOTS;
const FIRST_HOTBAR = FIRST_MAIN + 27;
const END = FIRST_HOTBAR + 9;

/** The player's main inventory and hotbar in the window, which a shift-clicked result fills from the hotbar's end. */
export const WORKBENCH_OWN_SLOTS_FROM_END: QuickMoveRange = { start: FIRST_MAIN, end: END, reverse: true };

/** The slot a window index names: the grid's, or the player's main inventory and hotbar. */
const slotAt = (index: number): InventorySlot => {
    if (index >= FIRST_GRID && index < FIRST_MAIN) return { container: 'crafting', slot: index - FIRST_GRID };
    if (index >= FIRST_MAIN && index < FIRST_HOTBAR) return { container: 'inventory', slot: 9 + index - FIRST_MAIN };
    if (index >= FIRST_HOTBAR && index < END) return { container: 'inventory', slot: index - FIRST_HOTBAR };
    // The result, which nothing reads or writes.
    return { container: 'cursor', slot: -1 };
};

const SLOTS: readonly InventorySlot[] = Array.from({ length: END }, (_, index) => slotAt(index));

/**
 * A crafting table's screen as a window.
 * @param inventory - The player's inventory.
 * @param grid - The player's crafting grid, all nine of its slots.
 */
export const workbenchWindow = (
    inventory: Pick<HumanInventory, 'container'>,
    grid: WindowGrid
): ClickWindow<InventorySlot> => ({
    slots: SLOTS,
    cursor: { container: 'cursor', slot: 0 },
    read: (at): Item | null => {
        if (at.container === 'crafting') return grid.get(at.slot);
        return at.slot < 0 ? null : inventory.container(at.container).get(at.slot);
    },
    write: (at, item) => {
        if (at.container === 'crafting') grid.set(at.slot, item);
        else if (at.slot >= 0) inventory.container(at.container).set(at.slot, item);
    },
    clickable: (index) => index !== WORKBENCH_RESULT_SLOT,
    capacity: (at, item) => (at.slot < 0 ? 0 : item.getMaxAmount()),
    swapSlot: ownSwapSlot,
    /**
     * The grid's stacks go to the player's slots; a player's stack goes into the grid, and only when
     * none of it fits there, between the main inventory and the hotbar.
     */
    quickMove: (index): readonly QuickMoveRange[] => {
        const range = (start: number, end: number): QuickMoveRange => ({ start, end, reverse: false });
        if (index >= FIRST_GRID && index < FIRST_MAIN) return [range(FIRST_MAIN, END)];
        return [
            range(FIRST_GRID, FIRST_MAIN),
            index < FIRST_HOTBAR ? range(FIRST_HOTBAR, END) : range(FIRST_MAIN, FIRST_HOTBAR)
        ];
    },
    // Not out of the grid, as vanilla's crafting menu gathers nothing from it.
    gathersFrom: (index) => index >= FIRST_MAIN
});
