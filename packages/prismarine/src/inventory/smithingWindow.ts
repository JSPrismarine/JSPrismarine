/**
 * A smithing table's screen as a window a click is carried out in, numbered as vanilla's smithing
 * menu numbers it: 0 the template, 1 the base, 2 the addition, 3 the result, 4 to 30 the player's
 * main inventory and 31 to 39 its hotbar (`workstationWindow`).
 * @javaSee SmithingMenu.createInputSlotDefinitions
 * @javaSee ItemCombinerMenu.quickMoveStack
 */
import type { ServerContent } from '../content/ServerContent';
import type { Item } from '../item/Item';
import type { OpenBlockContainer } from '../player/PlayerSession';
import type { ClickWindow } from './containerClicks';
import type HumanInventory from './HumanInventory';
import type { InventorySlot, WindowGrid } from './inventoryWindow';
import { betweenOwnSlots, SMITHING_LAYOUT, slotRange, workstationWindow } from './workstationWindow';
import { smithingResultOf } from './workstationTakes';

/**
 * A smithing table's screen as a window. Each input slot takes what some smithing recipe takes
 * there. A shift-click moves an input to the player's slots, and a player's stack into the first
 * input that takes it while some slot that would take it is empty, or else between the main
 * inventory and the hotbar.
 * @javaSee SmithingMenu.canMoveIntoInputSlots
 * @param inventory - The player's inventory.
 * @param inputs - The three input slots, as the open window keeps them.
 * @param takes - Whether an input slot takes a stack.
 */
export const smithingWindow = (
    inventory: Pick<HumanInventory, 'container'>,
    inputs: WindowGrid,
    takes: (slot: number, item: Item) => boolean
): ClickWindow<InventorySlot> =>
    workstationWindow(SMITHING_LAYOUT, inventory, inputs, {
        capacity: (slot, item) => (takes(slot, item) ? item.getMaxAmount() : 0),
        quickMove: (index, item) => {
            if (index < SMITHING_LAYOUT.result) return [slotRange(SMITHING_LAYOUT.firstOwn, SMITHING_LAYOUT.end)];
            const fits = [0, 1, 2].some((slot) => inputs.get(slot) === null && takes(slot, item));
            if (fits) return [slotRange(0, SMITHING_LAYOUT.result)];
            return betweenOwnSlots(SMITHING_LAYOUT, index);
        }
    });

/**
 * The smithing table's three inputs and its result, by the window slot a client shows each in,
 * for showing them back.
 * @param open - The open smithing table, whose window keeps the inputs.
 * @param content - The server's content, whose recipes make the result.
 */
export const smithingSlotsOf = (open: Pick<OpenBlockContainer, 'inputs'>, content: ServerContent) => [
    ...Array.from({ length: SMITHING_LAYOUT.result }, (_, slot) => ({ slot, item: open.inputs[slot] ?? null })),
    { slot: SMITHING_LAYOUT.result, item: smithingResultOf(open, content)?.stack ?? null }
];
