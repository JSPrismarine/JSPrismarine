/**
 * The player's own inventory as a window a click is carried out in, numbered as vanilla's
 * inventory menu numbers it: 0 the crafting result, 1 to 4 the crafting grid, 5 to 8 the armor
 * from the head down, 9 to 35 the main inventory, 36 to 44 the hotbar and 45 the off hand.
 *
 * The crafting grid and its result take no clicks yet: a click there needs the grid matched
 * against the recipes and the result shown, which Java's crafting does not do yet
 * ([#3769](https://github.com/JSPrismarine/JSPrismarine/issues/3769)).
 * @javaSee InventoryMenu.<init>
 */
import { mobEquipmentSlotOf } from '../entity/equipment';
import type { Item } from '../item/Item';
import type { ClickWindow, QuickMoveRange } from './containerClicks';
import type HumanInventory from './HumanInventory';

/** A slot of the player's own: which of its containers, and the index there. */
export interface OwnSlot {
    readonly container: 'inventory' | 'armor' | 'offhand' | 'cursor';
    readonly slot: number;
}

/** The armor slots from the head down, which window slots 5 to 8 show. */
const ARMOR = ['head', 'chest', 'legs', 'feet'] as const;

/** Where each part of the window starts. */
const FIRST_ARMOR = 5;
const FIRST_MAIN = 9;
const FIRST_HOTBAR = 36;
const OFFHAND_SLOT = 45;
const WINDOW_SLOTS = 46;

/** The number key `swap` button that names the off hand. */
const OFFHAND_BUTTON = 40;

/** How many items an armor slot holds: one, whatever the item stacks to. */
const ARMOR_SLOT_CAPACITY = 1;

/**
 * The slot of the player's own a number key's `swap` trades with: the hotbar slot it names, or the
 * off hand for 40.
 */
export const ownSwapSlot = (button: number): OwnSlot =>
    button === OFFHAND_BUTTON ? { container: 'offhand', slot: 0 } : { container: 'inventory', slot: button };

/** The slot a window index names, or undefined for the crafting grid and its result. */
const ownSlotAt = (index: number): OwnSlot | undefined => {
    if (index >= FIRST_ARMOR && index < FIRST_MAIN) return { container: 'armor', slot: index - FIRST_ARMOR };
    if (index >= FIRST_MAIN && index < FIRST_HOTBAR) return { container: 'inventory', slot: index };
    if (index >= FIRST_HOTBAR && index < OFFHAND_SLOT) return { container: 'inventory', slot: index - FIRST_HOTBAR };
    if (index === OFFHAND_SLOT) return { container: 'offhand', slot: 0 };
    return undefined;
};

/** Every window slot in order; the crafting grid and result are slots nothing reads. */
const SLOTS: readonly OwnSlot[] = Array.from(
    { length: WINDOW_SLOTS },
    (_, index) => ownSlotAt(index) ?? { container: 'cursor', slot: -1 - index }
);
const CURSOR: OwnSlot = { container: 'cursor', slot: 0 };

/** Where an item is worn, as its `minecraft:equippable` names the slot, or undefined for none. */
export type WornIn = (item: Item) => string | undefined;

/** The item's own answer, from its `minecraft:equippable`. */
const equippableSlot: WornIn = (item) => item.getEquipmentSlot();

/** The armor slot an item is worn in, or undefined for one that is not armor. */
const armorSlotOf = (wornIn: WornIn, item: Item): number | undefined => {
    const declared = wornIn(item);
    const worn = declared === undefined ? undefined : mobEquipmentSlotOf(declared);
    const at = ARMOR.findIndex((slot) => slot === worn);
    return at < 0 ? undefined : at;
};

/**
 * Where a shift-click moves a stack, by the part of the window it is in: armor and the off hand
 * to the main inventory and hotbar, a piece of armor to its own slot and a shield to the off hand
 * when either is empty, the main inventory to the hotbar and the hotbar to the main inventory.
 * @javaSource InventoryMenu.quickMoveStack
 */
const quickMoveOf =
    (read: (slot: OwnSlot) => Item | null, wornIn: WornIn) =>
    (index: number, item: Item): readonly QuickMoveRange[] => {
        const range = (start: number, end: number): QuickMoveRange => ({ start, end, reverse: false });
        if (index >= FIRST_ARMOR && index < FIRST_MAIN) return [range(FIRST_MAIN, WINDOW_SLOTS)];
        const armor = armorSlotOf(wornIn, item);
        if (armor !== undefined && read({ container: 'armor', slot: armor }) === null) {
            return [range(FIRST_ARMOR + armor, FIRST_ARMOR + armor + 1)];
        }
        const declared = wornIn(item);
        if (
            declared !== undefined &&
            mobEquipmentSlotOf(declared) === 'offhand' &&
            read({ container: 'offhand', slot: 0 }) === null
        ) {
            return [range(OFFHAND_SLOT, WINDOW_SLOTS)];
        }
        if (index >= FIRST_MAIN && index < FIRST_HOTBAR) return [range(FIRST_HOTBAR, OFFHAND_SLOT)];
        if (index >= FIRST_HOTBAR && index < OFFHAND_SLOT) return [range(FIRST_MAIN, FIRST_HOTBAR)];
        return [range(FIRST_MAIN, WINDOW_SLOTS)];
    };

/**
 * The player's own inventory as a window.
 * @param inventory - The player's inventory.
 * @param wornIn - Where an item is worn, which decides what an armor slot takes.
 */
export const inventoryWindow = (
    inventory: Pick<HumanInventory, 'container'>,
    wornIn: WornIn = equippableSlot
): ClickWindow<OwnSlot> => {
    const read = ({ container, slot }: OwnSlot): Item | null =>
        slot < 0 ? null : inventory.container(container).get(slot);
    return {
        slots: SLOTS,
        cursor: CURSOR,
        read,
        write: ({ container, slot }, item) => {
            if (slot >= 0) inventory.container(container).set(slot, item);
        },
        clickable: (index) => ownSlotAt(index) !== undefined,
        capacity: ({ container, slot }, item) => {
            if (slot < 0) return 0;
            if (container !== 'armor') return item.getMaxAmount();
            return armorSlotOf(wornIn, item) === slot ? ARMOR_SLOT_CAPACITY : 0;
        },
        swapSlot: ownSwapSlot,
        quickMove: quickMoveOf(read, wornIn),
        gathersFrom: (index) => ownSlotAt(index) !== undefined
    };
};
