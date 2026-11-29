/**
 * A cooking station's screen as a window a click is carried out in, numbered as vanilla's furnace
 * menu numbers it: 0 the input, 1 the fuel, 2 the result, then the player's main inventory and
 * its hotbar.
 * @javaSee AbstractFurnaceMenu.quickMoveStack
 */
import type { Item } from '../item/Item';
import { FURNACE_RESULT_SLOT } from '../world/cooking';
import type { ClickWindow, QuickMoveRange } from './containerClicks';
import type { OpenContainerSlots } from './containerStore';
import type HumanInventory from './HumanInventory';
import { ownSwapSlot } from './inventoryWindow';
import { blockWindowAccess, blockWindowSlots } from './storageWindow';
import type { StorageSlot } from './storageWindow';

/** The station's slots. */
const INPUT = 0;
const FUEL = 1;
const STATION_SLOTS = 3;

/** Where the player's slots start and end, and where its hotbar starts among them. */
const FIRST_OWN = STATION_SLOTS;
const FIRST_HOTBAR = STATION_SLOTS + 27;
const END = STATION_SLOTS + 36;

/** What a furnace window has to know about an item: whether the station cooks it, and whether it burns. */
export interface FurnaceRules {
    cooks(item: Item): boolean;
    burns(item: Item): boolean;
}

/** An empty bucket, which a lava bucket leaves in the fuel slot and which the slot takes back. */
const BUCKET = 'minecraft:bucket';

/**
 * A cooking station's screen as a window. The result slot takes nothing put into it, and the fuel
 * slot takes only fuel and an empty bucket.
 * @param block - The station's three slots.
 * @param inventory - The player's inventory.
 * @param rules - Which items the station cooks and which burn.
 * @javaSee FurnaceFuelSlot.mayPlace
 * @javaSee FurnaceFuelSlot.getMaxStackSize
 */
export const furnaceWindow = (
    block: OpenContainerSlots,
    inventory: Pick<HumanInventory, 'container'>,
    rules: FurnaceRules
): ClickWindow<StorageSlot> => ({
    slots: blockWindowSlots(STATION_SLOTS),
    ...blockWindowAccess(block, inventory),
    clickable: () => true,
    capacity: (at, item) => {
        if (at.container !== 'block') return item.getMaxAmount();
        if (at.slot === FURNACE_RESULT_SLOT) return 0;
        if (at.slot !== FUEL) return item.getMaxAmount();
        // One empty bucket, which the slot holds for the lava bucket it emptied, and no more.
        if (item.getName() === BUCKET) return 1;
        return rules.burns(item) ? item.getMaxAmount() : 0;
    },
    swapSlot: ownSwapSlot,
    /**
     * The result goes to the player's slots from the hotbar's end, and the input and fuel to
     * them; a player's stack goes to the input when the station cooks it, to the fuel when it
     * burns, and otherwise between the main inventory and the hotbar.
     */
    quickMove: (index, item): readonly QuickMoveRange[] => {
        const range = (start: number, end: number, reverse = false): QuickMoveRange => ({ start, end, reverse });
        if (index === FURNACE_RESULT_SLOT) return [range(FIRST_OWN, END, true)];
        if (index === INPUT || index === FUEL) return [range(FIRST_OWN, END)];
        if (rules.cooks(item)) return [range(INPUT, INPUT + 1)];
        if (rules.burns(item)) return [range(FUEL, FUEL + 1)];
        if (index < FIRST_HOTBAR) return [range(FIRST_HOTBAR, END)];
        return [range(FIRST_OWN, FIRST_HOTBAR)];
    },
    gathersFrom: () => true
});
