/**
 * A brewing stand's screen as a window a click is carried out in, numbered as vanilla's brewing
 * stand menu numbers it: 0 to 2 the bottles, 3 the ingredient, 4 the fuel, then the player's main
 * inventory and its hotbar.
 * @javaSee BrewingStandMenu.<init>(ILnet/minecraft/world/entity/player/Inventory;Lnet/minecraft/world/Container;Lnet/minecraft/world/inventory/ContainerData;)V
 * @javaSee BrewingStandMenu.quickMoveStack
 */
import type { Item } from '../item/Item';
import { BREWING_BOTTLE_SLOTS, BREWING_FUEL_SLOT, BREWING_INGREDIENT_SLOT } from '../world/brewing';
import type { ClickWindow, QuickMoveRange } from './containerClicks';
import type { OpenContainerSlots } from './containerStore';
import type HumanInventory from './HumanInventory';
import { ownSwapSlot } from './inventoryWindow';
import { sameItem } from './stackMoves';
import { blockWindowAccess, blockWindowSlots } from './storageWindow';
import type { StorageSlot } from './storageWindow';

/** The stand's five slots. */
const STAND_SLOTS = 5;

/** Where the player's slots start and end, and where its hotbar starts among them. */
const FIRST_OWN = STAND_SLOTS;
const FIRST_HOTBAR = STAND_SLOTS + 27;
const END = STAND_SLOTS + 36;

/** What a brewing window has to know about an item: which of the stand's slots take it. */
export interface BrewingRules {
    /** Whether a bottle slot takes it: a brewing input, such as a potion or a glass bottle. */
    potionInput(item: Item): boolean;
    /** Whether the ingredient slot takes it: the reagent of a brewing recipe. */
    reagent(item: Item): boolean;
    /** Whether the fuel slot takes it: blaze powder, or another item with `minecraft:brewing_fuel`. */
    fuel(item: Item): boolean;
}

/**
 * A brewing stand's screen as a window. Each bottle slot holds one brewing input, the ingredient
 * slot only a reagent and the fuel slot only a brewing fuel.
 * @param block - The stand's five slots.
 * @param inventory - The player's inventory.
 * @param rules - Which items each of the stand's slots take.
 * @javaSee BrewingStandMenu$PotionSlot.mayPlace
 * @javaSee BrewingStandMenu$PotionSlot.getMaxStackSize
 * @javaSee BrewingStandMenu$IngredientsSlot.mayPlace
 * @javaSee BrewingStandMenu$FuelSlot.mayPlaceItem
 */
export const brewingWindow = (
    block: OpenContainerSlots,
    inventory: Pick<HumanInventory, 'container'>,
    rules: BrewingRules
): ClickWindow<StorageSlot> => {
    /** Whether the fuel slot has room for any of an item, which is all a shift-click into it asks. */
    const fuelTakes = (item: Item): boolean => {
        const held = block.get(BREWING_FUEL_SLOT);
        return held === null || (sameItem(held, item) && held.getAmount() < held.getMaxAmount());
    };
    return {
        slots: blockWindowSlots(STAND_SLOTS),
        ...blockWindowAccess(block, inventory),
        clickable: () => true,
        capacity: (at, item) => {
            if (at.container !== 'block') return item.getMaxAmount();
            if (at.slot < BREWING_BOTTLE_SLOTS) return rules.potionInput(item) ? 1 : 0;
            if (at.slot === BREWING_INGREDIENT_SLOT) return rules.reagent(item) ? item.getMaxAmount() : 0;
            return rules.fuel(item) ? item.getMaxAmount() : 0;
        },
        swapSlot: ownSwapSlot,
        /**
         * The stand's stacks go to the player's slots from the hotbar's end. A player's stack goes
         * to the fuel when it burns, and stops there when any of it fits, or else to the ingredient
         * when it brews; then to the bottles when it is a brewing input, and otherwise between the
         * main inventory and the hotbar.
         */
        quickMove: (index, item): readonly QuickMoveRange[] => {
            const range = (start: number, end: number, reverse = false): QuickMoveRange => ({ start, end, reverse });
            if (index < STAND_SLOTS) return [range(FIRST_OWN, END, true)];
            if (rules.fuel(item)) {
                // Vanilla stops once anything went into the fuel slot, and tries the ingredient only
                // when nothing did.
                if (fuelTakes(item)) return [range(BREWING_FUEL_SLOT, BREWING_FUEL_SLOT + 1)];
                return rules.reagent(item) ? [range(BREWING_INGREDIENT_SLOT, BREWING_INGREDIENT_SLOT + 1)] : [];
            }
            if (rules.reagent(item)) return [range(BREWING_INGREDIENT_SLOT, BREWING_INGREDIENT_SLOT + 1)];
            if (rules.potionInput(item)) return [range(0, BREWING_BOTTLE_SLOTS)];
            if (index < FIRST_HOTBAR) return [range(FIRST_HOTBAR, END)];
            return [range(FIRST_OWN, FIRST_HOTBAR)];
        },
        gathersFrom: () => true
    };
};
