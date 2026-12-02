/**
 * A crafter's screen as a window a click is carried out in, numbered as vanilla's crafter menu
 * numbers it: the nine grid slots, then the player's main inventory and its hotbar. A slot the
 * player turned off takes nothing.
 * @javaSee CrafterMenu.addSlots
 */
import type { ClickWindow, QuickMoveRange } from './containerClicks';
import type { OpenContainerSlots } from './containerStore';
import { CRAFTER_SLOTS } from './crafterSlots';
import type HumanInventory from './HumanInventory';
import { ownSwapSlot } from './inventoryWindow';
import { blockWindowAccess, blockWindowSlots } from './storageWindow';
import type { StorageSlot } from './storageWindow';

/** How many of the player's own slots follow the grid. */
const OWN_SLOTS = 36;

/**
 * A crafter's screen as a window.
 * @param block - The crafter's nine slots.
 * @param inventory - The player's inventory.
 * @param disabled - The slots the player turned off.
 * @javaSee CrafterSlot.mayPlace
 */
export const crafterWindow = (
    block: OpenContainerSlots,
    inventory: Pick<HumanInventory, 'container'>,
    disabled: ReadonlySet<number>
): ClickWindow<StorageSlot> => ({
    slots: blockWindowSlots(CRAFTER_SLOTS),
    ...blockWindowAccess(block, inventory),
    clickable: () => true,
    capacity: (at, item) => (at.container === 'block' && disabled.has(at.slot) ? 0 : item.getMaxAmount()),
    swapSlot: ownSwapSlot,
    /**
     * A grid slot goes to the player's, filled from the hotbar's end, and a player's slot to the
     * grid.
     * @javaSource CrafterMenu.quickMoveStack
     */
    quickMove: (index): readonly QuickMoveRange[] =>
        index < CRAFTER_SLOTS
            ? [{ start: CRAFTER_SLOTS, end: CRAFTER_SLOTS + OWN_SLOTS, reverse: true }]
            : [{ start: 0, end: CRAFTER_SLOTS, reverse: false }],
    gathersFrom: () => true
});
