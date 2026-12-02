/**
 * The layout every workstation menu with a result slot shares: its input slots from 0, the result
 * right after them, then the player's main inventory and its hotbar. The stonecutter, the
 * smithing table and the cartography table are laid out this way. The inputs are the player's own
 * while the screen is open, as `OpenBlockContainer.inputs` keeps them, and closing the screen gives
 * them back. The result is no slot a click moves stacks through: taking it is the workstation's
 * own rule, which the caller carries out (`inventory/workstationTakes.ts`).
 * @javaSee AbstractContainerMenu.addStandardInventorySlots
 */
import { WindowTypes } from '@jsprismarine/minecraft';

import type { Item } from '../item/Item';
import type { ClickWindow, QuickMoveRange } from './containerClicks';
import type HumanInventory from './HumanInventory';
import { ownSwapSlot } from './inventoryWindow';
import type { InventorySlot, WindowGrid } from './inventoryWindow';

/** The player's slots of a workstation window: where they start, where the hotbar starts, and their end. */
export interface WorkstationLayout {
    /** The window slot of the result, which follows the inputs. */
    readonly result: number;
    /** The first of the player's main inventory slots. */
    readonly firstOwn: number;
    /** The first hotbar slot. */
    readonly firstHotbar: number;
    /** One past the last hotbar slot. */
    readonly end: number;
    /** Every player slot, which a shift-clicked result fills from the hotbar's end. */
    readonly ownFromEnd: QuickMoveRange;
}

/**
 * The layout of a workstation window with `inputs` input slots.
 * @param inputs - How many input slots come before the result.
 */
export const workstationLayout = (inputs: number): WorkstationLayout => {
    const firstOwn = inputs + 1;
    const firstHotbar = firstOwn + 27;
    const end = firstHotbar + 9;
    return { result: inputs, firstOwn, firstHotbar, end, ownFromEnd: { start: firstOwn, end, reverse: true } };
};

/** The stonecutter's window: the input before the result. */
export const STONECUTTER_LAYOUT = workstationLayout(1);

/** The smithing table's window: the template, the base and the addition before the result. */
export const SMITHING_LAYOUT = workstationLayout(3);

/** The cartography table's window: the map and the paper, empty map or glass pane before the result. */
export const CARTOGRAPHY_LAYOUT = workstationLayout(2);

/** The layout of each workstation screen laid out this way, by the screen. */
export const WORKSTATION_LAYOUTS: Partial<Record<WindowTypes, WorkstationLayout>> = {
    [WindowTypes.STONECUTTER]: STONECUTTER_LAYOUT,
    [WindowTypes.SMITHING_TABLE]: SMITHING_LAYOUT,
    [WindowTypes.CARTOGRAPHY]: CARTOGRAPHY_LAYOUT
};

/** A range of window slots a shift-click fills in order. */
export const slotRange = (start: number, end: number, reverse = false): QuickMoveRange => ({ start, end, reverse });

/**
 * Where a shift-click moves a stack of the player's own when the workstation takes it nowhere:
 * from the main inventory to the hotbar, and from the hotbar to the main inventory.
 * @param layout - The window's layout.
 * @param index - The window slot clicked, one of the player's.
 */
export const betweenOwnSlots = (layout: WorkstationLayout, index: number): readonly QuickMoveRange[] =>
    index < layout.firstHotbar
        ? [slotRange(layout.firstHotbar, layout.end)]
        : [slotRange(layout.firstOwn, layout.firstHotbar)];

/** The rules a workstation's window adds to the shared layout. */
export interface WorkstationRules {
    /** How many of `item` an input slot holds at most: 0 for a slot that does not take it. */
    capacity(slot: number, item: Item): number;
    /** Where a shift-click moves the stack in an input slot or a player slot. */
    quickMove(index: number, item: Item): readonly QuickMoveRange[];
}

/**
 * A workstation's screen as a window a click is carried out in.
 * @param layout - The window's layout, from {@link workstationLayout}.
 * @param inventory - The player's inventory.
 * @param inputs - The workstation's input slots, as the open window keeps them.
 * @param rules - What each input slot takes and where a shift-click moves a stack.
 */
export const workstationWindow = (
    layout: WorkstationLayout,
    inventory: Pick<HumanInventory, 'container'>,
    inputs: WindowGrid,
    rules: WorkstationRules
): ClickWindow<InventorySlot> => {
    const slotAt = (index: number): InventorySlot => {
        if (index < layout.result) return { container: 'crafting', slot: index };
        if (index === layout.result) return { container: 'cursor', slot: -1 };
        if (index < layout.firstHotbar) return { container: 'inventory', slot: 9 + index - layout.firstOwn };
        return { container: 'inventory', slot: index - layout.firstHotbar };
    };
    return {
        slots: Array.from({ length: layout.end }, (_, index) => slotAt(index)),
        cursor: { container: 'cursor', slot: 0 },
        read: (at): Item | null => {
            if (at.container === 'crafting') return inputs.get(at.slot);
            return at.slot < 0 ? null : inventory.container(at.container).get(at.slot);
        },
        write: (at, item) => {
            if (at.container === 'crafting') inputs.set(at.slot, item);
            else if (at.slot >= 0) inventory.container(at.container).set(at.slot, item);
        },
        clickable: (index) => index !== layout.result,
        capacity: (at, item) => {
            if (at.slot < 0) return 0;
            return at.container === 'crafting' ? rules.capacity(at.slot, item) : item.getMaxAmount();
        },
        swapSlot: ownSwapSlot,
        quickMove: (index, item) => rules.quickMove(index, item),
        gathersFrom: (index) => index !== layout.result
    };
};

/**
 * The open window's input slots as a grid a window reads and writes.
 * @param open - The open workstation.
 * @param open.inputs - Its input slots.
 */
export const inputsGrid = (open: { readonly inputs: (Item | null)[] }): WindowGrid => ({
    get: (slot) => open.inputs[slot] ?? null,
    set: (slot, item) => {
        open.inputs[slot] = item;
    }
});
