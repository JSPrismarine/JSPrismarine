/**
 * A cartography table's screen as a window a click is carried out in, numbered as vanilla's
 * cartography table menu numbers it: 0 the map, 1 the paper, empty map or glass pane, 2 the
 * result, 3 to 29 the player's main inventory and 30 to 38 its hotbar (`workstationWindow`).
 * @javaSee CartographyTableMenu.<init>(ILnet/minecraft/world/entity/player/Inventory;Lnet/minecraft/world/inventory/ContainerLevelAccess;)V
 * @javaSee CartographyTableMenu.quickMoveStack
 */
import type { OpenBlockContainer } from '../player/PlayerSession';
import type { ClickWindow } from './containerClicks';
import type HumanInventory from './HumanInventory';
import type { InventorySlot, WindowGrid } from './inventoryWindow';
import { betweenOwnSlots, CARTOGRAPHY_LAYOUT, slotRange, workstationWindow } from './workstationWindow';
import type { CartographyLevel } from './workstationTakes';
import { CARTOGRAPHY_ADDITION, CARTOGRAPHY_MAP, cartographyResultOf, cartographySlotTakes } from './workstationTakes';

/**
 * A cartography table's screen as a window. The map slot takes a map, the second slot paper, an
 * empty map or a glass pane. A shift-click moves an input to the player's slots, a map into the
 * map slot and paper, an empty map or a glass pane into the second slot, and anything else
 * between the main inventory and the hotbar.
 * @param inventory - The player's inventory.
 * @param inputs - The two input slots, as the open window keeps them.
 */
export const cartographyWindow = (
    inventory: Pick<HumanInventory, 'container'>,
    inputs: WindowGrid
): ClickWindow<InventorySlot> =>
    workstationWindow(CARTOGRAPHY_LAYOUT, inventory, inputs, {
        capacity: (slot, item) => (cartographySlotTakes(slot, item) ? item.getMaxAmount() : 0),
        quickMove: (index, item) => {
            if (index < CARTOGRAPHY_LAYOUT.result)
                return [slotRange(CARTOGRAPHY_LAYOUT.firstOwn, CARTOGRAPHY_LAYOUT.end)];
            if (cartographySlotTakes(CARTOGRAPHY_MAP, item)) return [slotRange(CARTOGRAPHY_MAP, CARTOGRAPHY_ADDITION)];
            if (cartographySlotTakes(CARTOGRAPHY_ADDITION, item))
                return [slotRange(CARTOGRAPHY_ADDITION, CARTOGRAPHY_LAYOUT.result)];
            return betweenOwnSlots(CARTOGRAPHY_LAYOUT, index);
        }
    });

/**
 * The cartography table's two inputs and its result, by the window slot a client shows each in,
 * for showing them back.
 * @param open - The open cartography table, whose window keeps the inputs.
 * @param level - The level the map is saved in.
 */
export const cartographySlotsOf = (open: Pick<OpenBlockContainer, 'inputs'>, level: CartographyLevel) => [
    { slot: CARTOGRAPHY_MAP, item: open.inputs[CARTOGRAPHY_MAP] ?? null },
    { slot: CARTOGRAPHY_ADDITION, item: open.inputs[CARTOGRAPHY_ADDITION] ?? null },
    { slot: CARTOGRAPHY_LAYOUT.result, item: cartographyResultOf(open, level) ?? null }
];
