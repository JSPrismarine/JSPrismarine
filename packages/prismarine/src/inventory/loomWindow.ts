/**
 * A loom's screen as a window a click is carried out in, numbered as vanilla's loom menu numbers
 * it: 0 the banner, 1 the dye, 2 the banner pattern item, 3 the result, 4 to 30 the player's main
 * inventory and 31 to 39 its hotbar. The three input slots are the player's own while the screen is
 * open, as `OpenBlockContainer.inputs` keeps them, and closing the screen gives them back. The
 * result is no slot a click moves stacks through: taking it uses the loom, which the caller
 * carries out (`takeLoomResult`).
 * @javaSee LoomMenu.<init>(ILnet/minecraft/world/entity/player/Inventory;Lnet/minecraft/world/inventory/ContainerLevelAccess;)V
 */
import {
    isLoomBanner,
    isLoomPattern,
    LOOM_BANNER,
    LOOM_DYE,
    LOOM_PATTERN,
    loomDyeColorOf,
    loomPreview
} from '../crafting/loom';
import type { LoomWindow } from '../crafting/loom';
import type { Item } from '../item/Item';
import type { ClickWindow, QuickMoveRange } from './containerClicks';
import type HumanInventory from './HumanInventory';
import { ownSwapSlot } from './inventoryWindow';
import type { InventorySlot, WindowGrid } from './inventoryWindow';

/** The window slot of the loom's result. */
export const LOOM_RESULT_SLOT = 3;

/** Where the player's slots start and end, and where its hotbar starts among them. */
const FIRST_OWN = 4;
const FIRST_HOTBAR = FIRST_OWN + 27;
const END = FIRST_HOTBAR + 9;

/** The player's main inventory and hotbar, which a shift-clicked result fills from the hotbar's end. */
export const LOOM_OWN_SLOTS_FROM_END: QuickMoveRange = { start: FIRST_OWN, end: END, reverse: true };

/** The slot a window index names: one of the loom's inputs, or the player's main inventory and hotbar. */
const slotAt = (index: number): InventorySlot => {
    if (index < LOOM_RESULT_SLOT) return { container: 'crafting', slot: index };
    if (index === LOOM_RESULT_SLOT) return { container: 'cursor', slot: -1 };
    if (index < FIRST_HOTBAR) return { container: 'inventory', slot: 9 + index - FIRST_OWN };
    return { container: 'inventory', slot: index - FIRST_HOTBAR };
};

const SLOTS: readonly InventorySlot[] = Array.from({ length: END }, (_, index) => slotAt(index));

/** A range of window slots a shift-click fills in order. */
const range = (start: number, end: number, reverse = false): QuickMoveRange => ({ start, end, reverse });

/** Whether one of the loom's input slots takes a stack. */
const loomSlotTakes = (slot: number, item: Item): boolean => {
    if (slot === LOOM_BANNER) return isLoomBanner(item);
    if (slot === LOOM_DYE) return loomDyeColorOf(item) !== undefined;
    return slot === LOOM_PATTERN && isLoomPattern(item);
};

/**
 * A loom's screen as a window. Each input slot takes only its own kind: a banner, a loom dye, a
 * banner pattern item. A shift-click moves an input to the player's slots, a player's stack into
 * the input slot of its kind, and anything else between the main inventory and the hotbar.
 * @javaSee LoomMenu.quickMoveStack
 * @param inventory - The player's inventory.
 * @param inputs - The loom's three input slots, as the open window keeps them.
 */
export const loomWindow = (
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
    clickable: (index) => index !== LOOM_RESULT_SLOT,
    capacity: (at, item) => {
        if (at.slot < 0) return 0;
        if (at.container === 'crafting') return loomSlotTakes(at.slot, item) ? item.getMaxAmount() : 0;
        return item.getMaxAmount();
    },
    swapSlot: ownSwapSlot,
    quickMove: (index, item): readonly QuickMoveRange[] => {
        if (index < LOOM_RESULT_SLOT) return [range(FIRST_OWN, END)];
        for (const slot of [LOOM_BANNER, LOOM_DYE, LOOM_PATTERN]) {
            if (loomSlotTakes(slot, item)) return [range(slot, slot + 1)];
        }
        return index < FIRST_HOTBAR ? [range(FIRST_HOTBAR, END)] : [range(FIRST_OWN, FIRST_HOTBAR)];
    },
    gathersFrom: (index) => index !== LOOM_RESULT_SLOT
});

/**
 * The loom's three slots and its result, by the window slot a client shows each in, for showing
 * them back.
 * @param open - The open loom, whose window keeps the slots.
 * @param open.inputs - The loom's slots.
 */
export const loomSlotsOf = (open: LoomWindow) => [
    ...[LOOM_BANNER, LOOM_DYE, LOOM_PATTERN].map((slot) => ({ slot, item: open.inputs[slot] ?? null })),
    { slot: LOOM_RESULT_SLOT, item: loomPreview(open) ?? null }
];
