/**
 * A merchant's screen as a window a click is carried out in, numbered as vanilla's merchant menu
 * numbers it: 0 and 1 the payment, 2 the result, 3 to 29 the player's main inventory and 30 to 38
 * its hotbar. The payment slots are the player's own while the screen is open, as
 * `OpenBlockContainer.inputs` keeps them, and closing the screen gives them back. The result is no
 * slot a click moves stacks through: taking it trades, which the caller carries out
 * (`takeMerchantOffer`).
 * @javaSee MerchantMenu.quickMoveStack
 */
import type { Item } from '../item/Item';
import type { ClickWindow, QuickMoveRange } from './containerClicks';
import type HumanInventory from './HumanInventory';
import { ownSwapSlot } from './inventoryWindow';
import type { InventorySlot, WindowGrid } from './inventoryWindow';

/** The window slot of the merchant's result. */
export const MERCHANT_RESULT_SLOT = 2;

/** Where the player's slots start and end, and where its hotbar starts among them. */
const FIRST_OWN = 3;
const FIRST_HOTBAR = FIRST_OWN + 27;
const END = FIRST_HOTBAR + 9;

/** The player's main inventory and hotbar, which a shift-clicked result fills from the hotbar's end. */
export const MERCHANT_OWN_SLOTS_FROM_END: QuickMoveRange = { start: FIRST_OWN, end: END, reverse: true };

/** The player's main inventory and hotbar in order, which a picked offer's payment goes back into. */
export const MERCHANT_OWN_SLOTS: QuickMoveRange = { start: FIRST_OWN, end: END, reverse: false };

/** The slot a window index names: one of the payment slots, or the player's main inventory and hotbar. */
const slotAt = (index: number): InventorySlot => {
    if (index < MERCHANT_RESULT_SLOT) return { container: 'crafting', slot: index };
    if (index === MERCHANT_RESULT_SLOT) return { container: 'cursor', slot: -1 };
    if (index < FIRST_HOTBAR) return { container: 'inventory', slot: 9 + index - FIRST_OWN };
    return { container: 'inventory', slot: index - FIRST_HOTBAR };
};

const SLOTS: readonly InventorySlot[] = Array.from({ length: END }, (_, index) => slotAt(index));

/** A range of window slots a shift-click fills in order. */
const range = (start: number, end: number): QuickMoveRange => ({ start, end, reverse: false });

/**
 * A merchant's screen as a window. Either payment slot takes any stack. A shift-click moves a
 * payment to the player's slots, and a player's stack between the main inventory and the hotbar,
 * never into the payment.
 * @param inventory - The player's inventory.
 * @param payment - The two payment slots, as the open window keeps them.
 */
export const merchantWindow = (
    inventory: Pick<HumanInventory, 'container'>,
    payment: WindowGrid
): ClickWindow<InventorySlot> => ({
    slots: SLOTS,
    cursor: { container: 'cursor', slot: 0 },
    read: (at): Item | null => {
        if (at.container === 'crafting') return payment.get(at.slot);
        return at.slot < 0 ? null : inventory.container(at.container).get(at.slot);
    },
    write: (at, item) => {
        if (at.container === 'crafting') payment.set(at.slot, item);
        else if (at.slot >= 0) inventory.container(at.container).set(at.slot, item);
    },
    clickable: (index) => index !== MERCHANT_RESULT_SLOT,
    capacity: (at, item) => (at.slot < 0 ? 0 : item.getMaxAmount()),
    swapSlot: ownSwapSlot,
    quickMove: (index): readonly QuickMoveRange[] => {
        if (index < MERCHANT_RESULT_SLOT) return [range(FIRST_OWN, END)];
        return [index < FIRST_HOTBAR ? range(FIRST_HOTBAR, END) : range(FIRST_OWN, FIRST_HOTBAR)];
    },
    gathersFrom: (index) => index !== MERCHANT_RESULT_SLOT
});
