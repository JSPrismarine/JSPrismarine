/**
 * A beacon's screen as a window a click is carried out in, numbered as vanilla's beacon menu
 * numbers it: 0 the payment, 1 to 27 the player's main inventory and 28 to 36 its hotbar. The
 * payment slot is the player's own while the screen is open, as `OpenBlockContainer.inputs`
 * keeps it, and closing the screen gives it back.
 * @javaSee BeaconMenu.<init>(ILnet/minecraft/world/Container;Lnet/minecraft/world/inventory/ContainerData;Lnet/minecraft/world/inventory/ContainerLevelAccess;)V
 * @javaSee BeaconMenu.quickMoveStack
 */
import type { Item } from '../item/Item';
import { BEACON_PAYMENT_ITEMS } from '../world/beacon';
import type { ClickWindow, QuickMoveRange } from './containerClicks';
import type HumanInventory from './HumanInventory';
import { ownSwapSlot } from './inventoryWindow';
import type { InventorySlot, WindowGrid } from './inventoryWindow';

/** The window slot of the payment, which is also its place in the open window's inputs. */
export const BEACON_PAYMENT_SLOT = 0;

/** Where the player's slots start and end, and where its hotbar starts among them. */
const FIRST_OWN = 1;
const FIRST_HOTBAR = FIRST_OWN + 27;
const END = FIRST_HOTBAR + 9;

/** The slot a window index names: the payment, or the player's main inventory and hotbar. */
const slotAt = (index: number): InventorySlot => {
    if (index < FIRST_OWN) return { container: 'crafting', slot: index };
    if (index < FIRST_HOTBAR) return { container: 'inventory', slot: 9 + index - FIRST_OWN };
    return { container: 'inventory', slot: index - FIRST_HOTBAR };
};

const SLOTS: readonly InventorySlot[] = Array.from({ length: END }, (_, index) => slotAt(index));

/** A range of window slots a shift-click fills in order. */
const range = (start: number, end: number, reverse = false): QuickMoveRange => ({ start, end, reverse });

/** Whether a stack pays for a beacon's effects. */
const pays = (item: Item): boolean => item.hasJavaTag(BEACON_PAYMENT_ITEMS);

/**
 * A beacon's screen as a window. The payment slot holds one payment item. A shift-click moves the
 * payment to the player's slots from the hotbar's end, a single payment item into an empty payment
 * slot, and anything else between the main inventory and the hotbar.
 * @javaSee BeaconMenu$PaymentSlot.mayPlace
 * @javaSee BeaconMenu$PaymentSlot.getMaxStackSize
 * @param inventory - The player's inventory.
 * @param payment - The payment slot, as the open window keeps it.
 */
export const beaconWindow = (
    inventory: Pick<HumanInventory, 'container'>,
    payment: WindowGrid
): ClickWindow<InventorySlot> => ({
    slots: SLOTS,
    cursor: { container: 'cursor', slot: 0 },
    read: (at): Item | null =>
        at.container === 'crafting' ? payment.get(at.slot) : inventory.container(at.container).get(at.slot),
    write: (at, item) => {
        if (at.container === 'crafting') payment.set(at.slot, item);
        else inventory.container(at.container).set(at.slot, item);
    },
    clickable: () => true,
    capacity: (at, item) => {
        if (at.container !== 'crafting') return item.getMaxAmount();
        return pays(item) ? 1 : 0;
    },
    swapSlot: ownSwapSlot,
    quickMove: (index, item): readonly QuickMoveRange[] => {
        if (index < FIRST_OWN) return [range(FIRST_OWN, END, true)];
        if (payment.get(BEACON_PAYMENT_SLOT) === null && pays(item) && item.getAmount() === 1)
            return [range(BEACON_PAYMENT_SLOT, FIRST_OWN)];
        if (index < FIRST_HOTBAR) return [range(FIRST_HOTBAR, END)];
        return [range(FIRST_OWN, FIRST_HOTBAR)];
    },
    gathersFrom: () => true
});

/**
 * The beacon's payment slot, by the window slot a client shows it in, for showing it back.
 * @param open - The open beacon, whose window keeps it.
 * @param open.inputs - The window's slots.
 */
export const beaconSlotsOf = (open: { readonly inputs: readonly (Item | null)[] }) => [
    { slot: BEACON_PAYMENT_SLOT, item: open.inputs[BEACON_PAYMENT_SLOT] ?? null }
];
