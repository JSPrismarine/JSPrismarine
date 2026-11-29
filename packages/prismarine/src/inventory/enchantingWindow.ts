/**
 * An enchanting table's screen as a window a click is carried out in, numbered as vanilla's
 * enchantment menu numbers it: 0 the item being enchanted, 1 the lapis, 2 to 28 the player's main
 * inventory and 29 to 37 its hotbar. The table's two slots are the player's own while the screen
 * is open, as `OpenBlockContainer.inputs` keeps them, and closing the screen gives them back.
 * @javaSee EnchantmentMenu.<init>(ILnet/minecraft/world/entity/player/Inventory;Lnet/minecraft/world/inventory/ContainerLevelAccess;)V
 * @javaSee EnchantmentMenu.quickMoveStack
 */
import type { Item } from '../item/Item';
import type { ClickWindow, QuickMoveRange } from './containerClicks';
import type HumanInventory from './HumanInventory';
import { ownSwapSlot } from './inventoryWindow';
import type { InventorySlot, WindowGrid } from './inventoryWindow';

/** The window slot of the item being enchanted. */
export const ENCHANTING_ITEM_SLOT = 0;

/** The window slot of the lapis a row costs. */
export const ENCHANTING_LAPIS_SLOT = 1;

/** The item every row is paid for with. */
export const LAPIS = 'minecraft:lapis_lazuli';

/** Where the player's slots start and end, and where its hotbar starts among them. */
const FIRST_OWN = 2;
const FIRST_HOTBAR = FIRST_OWN + 27;
const END = FIRST_HOTBAR + 9;

/** The slot a window index names: one of the table's, or the player's main inventory and hotbar. */
const slotAt = (index: number): InventorySlot => {
    if (index < FIRST_OWN) return { container: 'crafting', slot: index };
    if (index < FIRST_HOTBAR) return { container: 'inventory', slot: 9 + index - FIRST_OWN };
    return { container: 'inventory', slot: index - FIRST_HOTBAR };
};

const SLOTS: readonly InventorySlot[] = Array.from({ length: END }, (_, index) => slotAt(index));

/** A range of window slots a shift-click fills in order. */
const range = (start: number, end: number, reverse = false): QuickMoveRange => ({ start, end, reverse });

/**
 * An enchanting table's screen as a window. The item slot holds one item of anything, and the
 * lapis slot only lapis. A shift-click moves the table's stacks to the player's slots from the
 * hotbar's end, lapis into the lapis slot, and one item of anything else into an empty item slot.
 * @param inventory - The player's inventory.
 * @param table - The table's two slots, as the open window keeps them.
 */
export const enchantingWindow = (
    inventory: Pick<HumanInventory, 'container'>,
    table: WindowGrid
): ClickWindow<InventorySlot> => ({
    slots: SLOTS,
    cursor: { container: 'cursor', slot: 0 },
    read: (at): Item | null =>
        at.container === 'crafting' ? table.get(at.slot) : inventory.container(at.container).get(at.slot),
    write: (at, item) => {
        if (at.container === 'crafting') table.set(at.slot, item);
        else inventory.container(at.container).set(at.slot, item);
    },
    clickable: () => true,
    capacity: (at, item) => {
        if (at.container !== 'crafting') return item.getMaxAmount();
        if (at.slot === ENCHANTING_ITEM_SLOT) return 1;
        return item.getName() === LAPIS ? item.getMaxAmount() : 0;
    },
    swapSlot: ownSwapSlot,
    quickMove: (index, item): readonly QuickMoveRange[] => {
        if (index < FIRST_OWN) return [range(FIRST_OWN, END, true)];
        if (item.getName() === LAPIS) return [range(ENCHANTING_LAPIS_SLOT, FIRST_OWN)];
        // Only into an empty slot: vanilla moves nothing when the table already holds an item.
        return table.get(ENCHANTING_ITEM_SLOT) === null ? [range(ENCHANTING_ITEM_SLOT, ENCHANTING_LAPIS_SLOT)] : [];
    },
    gathersFrom: () => true
});

/**
 * The table's two slots, by the window slot a client shows each in, for showing them back.
 * @param open - The open table, whose window keeps them.
 * @param open.inputs - The table's slots.
 */
export const tableSlotsOf = (open: { readonly inputs: readonly (Item | null)[] }) =>
    [ENCHANTING_ITEM_SLOT, ENCHANTING_LAPIS_SLOT].map((slot) => ({ slot, item: open.inputs[slot] ?? null }));
