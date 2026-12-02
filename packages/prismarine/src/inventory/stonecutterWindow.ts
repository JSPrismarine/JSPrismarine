/**
 * A stonecutter's screen as a window a click is carried out in, numbered as vanilla's stonecutter
 * menu numbers it: 0 the input, 1 the result, 2 to 28 the player's main inventory and 29 to 37 its
 * hotbar (`workstationWindow`).
 * @javaSee StonecutterMenu.<init>(ILnet/minecraft/world/entity/player/Inventory;Lnet/minecraft/world/inventory/ContainerLevelAccess;)V
 * @javaSee StonecutterMenu.quickMoveStack
 */
import type { ServerContent } from '../content/ServerContent';
import type { Item } from '../item/Item';
import type { OpenBlockContainer } from '../player/PlayerSession';
import type { ClickWindow } from './containerClicks';
import type HumanInventory from './HumanInventory';
import type { InventorySlot, WindowGrid } from './inventoryWindow';
import { betweenOwnSlots, STONECUTTER_LAYOUT, slotRange, workstationWindow } from './workstationWindow';
import { STONECUTTER_INPUT, stonecutterResultOf } from './workstationTakes';

/**
 * A stonecutter's screen as a window. The input takes any stack. A shift-click moves the input to
 * the player's slots, a stack some recipe cuts into the input and nowhere else, and any other stack
 * between the main inventory and the hotbar.
 * @param inventory - The player's inventory.
 * @param inputs - The input slot, as the open window keeps it.
 * @param cuts - Whether some stonecutter recipe takes a stack.
 */
export const stonecutterWindow = (
    inventory: Pick<HumanInventory, 'container'>,
    inputs: WindowGrid,
    cuts: (item: Item) => boolean
): ClickWindow<InventorySlot> =>
    workstationWindow(STONECUTTER_LAYOUT, inventory, inputs, {
        capacity: (_, item) => item.getMaxAmount(),
        quickMove: (index, item) => {
            if (index < STONECUTTER_LAYOUT.result)
                return [slotRange(STONECUTTER_LAYOUT.firstOwn, STONECUTTER_LAYOUT.end)];
            if (cuts(item)) return [slotRange(0, STONECUTTER_LAYOUT.result)];
            return betweenOwnSlots(STONECUTTER_LAYOUT, index);
        }
    });

/**
 * The stonecutter's input and result, by the window slot a client shows each in, for showing them
 * back.
 * @param open - The open stonecutter, whose window keeps the input and the pick.
 * @param content - The server's content, whose recipes make the result.
 */
export const stonecutterSlotsOf = (
    open: Pick<OpenBlockContainer, 'inputs' | 'pickedRecipe'>,
    content: ServerContent
) => [
    { slot: STONECUTTER_INPUT, item: open.inputs[STONECUTTER_INPUT] ?? null },
    { slot: STONECUTTER_LAYOUT.result, item: stonecutterResultOf(open, content) ?? null }
];
