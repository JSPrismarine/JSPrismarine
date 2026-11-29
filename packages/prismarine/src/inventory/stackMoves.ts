/**
 * Moving stacks between slots, as either edition's client asks for it.
 *
 * A Bedrock client names each move of an `ItemStackRequest`: take so many from this slot and put
 * them in that one, swap two slots, drop or destroy what one holds. A Java client names a slot
 * and a button in `Click Container`, and the server works out the moves the click makes. Both
 * come to the same few moves over the same slots, which this module makes: how many move, when
 * two stacks merge, when they trade places instead, and which stack keeps its network id.
 *
 * The slots are the caller's. Each edition names them its own way, so a move is generic over the
 * slot type and reads and writes through {@link StackSlots}.
 */
import type { Item } from '../item/Item';
import { stacksWith } from './ItemContainer';

/** The slots a move reads and writes, named however the caller names them. */
export interface StackSlots<S> {
    /** What the slot holds, or null for an empty one. */
    read(slot: S): Item | null;
    /** Puts a stack in the slot, or empties it with null. */
    write(slot: S, item: Item | null): void;
    /** Whether the slot only gives items out, as a furnace's result does. Undefined for none such. */
    takesNothing?(slot: S): boolean;
}

/**
 * Two stacks that can be one: the same item in the same variant, with the same name, enchantments
 * and other components, and the same map for a filled map, as Java's `isSameItemSameComponents`
 * asks before a click merges two stacks. A named stack takes in no plain one.
 * @javaSee ItemStack.isSameItemSameComponents
 */
export const sameItem = (a: Item, b: Item): boolean =>
    a.getBlockRuntimeId() === b.getBlockRuntimeId() && a.getMapId() === b.getMapId() && stacksWith(a, b);

/**
 * `count` of a stack as a new stack: the same item, enchantments, name and durability.
 *
 * Without the stack network id, which stays with what is left: an unpinned Bedrock Dedicated Server
 * gives the part a new one, and so does the answer that first names it here.
 */
export const splitOff = (item: Item, count: number): Item => {
    const part = item.withCount(count);
    part.stackNetworkId = 0;
    return part;
};

/**
 * Moves `count` of the stack in one slot to another, or all of it when `count` is left out.
 *
 * Onto an empty slot the whole stack keeps its id wherever it goes, and a part is a new stack
 * while what is left behind keeps the old id. Onto the same item it merges as far as the stack
 * has room. Onto a different item the two trade places, and only when the whole stack moves.
 * @param slots - The slots.
 * @param from - The slot the stack leaves.
 * @param to - The slot it goes to.
 * @param count - How many move.
 * @returns Whether anything moved.
 */
export const moveStack = <S>(slots: StackSlots<S>, from: S, to: S, count?: number): boolean => {
    // A furnace's output holds what the smelt produced, so vanilla refuses anything dropped onto
    // it. Taking from it is the ordinary way to empty a furnace and stays allowed.
    if (slots.takesNothing?.(to) === true) return false;

    const moving = slots.read(from);
    if (!moving) return false;

    // How many, not "all of them". Every move took the whole stack and emptied the source, so
    // dragging with the right button - which is one item per slot, and how a crafting grid gets
    // filled - put the entire stack in the first slot it touched and left nothing for the rest
    // of the drag.
    const amount = Math.min(Math.max(1, count ?? moving.getAmount()), moving.getAmount());
    const left = moving.getAmount() - amount;
    const held = slots.read(to);

    if (held && !sameItem(held, moving)) {
        // Two different things: they trade places, and only when the whole stack goes. Each
        // moves whole, so each keeps its id.
        if (amount !== moving.getAmount()) return false;

        slots.write(to, moving);
        slots.write(from, held);
        return true;
    }

    if (held) {
        const moved = Math.min(held.getMaxAmount() - held.getAmount(), amount);
        if (moved <= 0) return false;

        // Copies at the new sizes rather than counts changed in place, because the same object
        // may be held elsewhere. `withCount` keeps the rest of the stack: rebuilt from its name, a
        // moved stack lost its enchantments, durability, name and content. It keeps the id too,
        // so the stack merged onto keeps its own and what is left of the source keeps the source's.
        slots.write(to, held.withCount(held.getAmount() + moved));
        const remaining = moving.getAmount() - moved;
        slots.write(from, remaining > 0 ? moving.withCount(remaining) : null);
        return true;
    }

    slots.write(to, amount === moving.getAmount() ? moving : splitOff(moving, amount));
    slots.write(from, left > 0 ? moving.withCount(left) : null);
    return true;
};

/**
 * Trades the stacks in two slots, each whole, so each keeps its id. Refused when either slot only
 * gives items out, since the swap would put a stack in it.
 * @param slots - The slots.
 * @param first - One slot.
 * @param second - The other.
 * @returns Whether the two traded places.
 */
export const swapStacks = <S>(slots: StackSlots<S>, first: S, second: S): boolean => {
    if (slots.takesNothing?.(first) === true || slots.takesNothing?.(second) === true) return false;
    const held = slots.read(first);
    slots.write(first, slots.read(second));
    slots.write(second, held);
    return true;
};

/**
 * Takes `count` off the stack in a slot, or all of it when `count` is left out, as a drop or a
 * destroy does. What stays behind keeps its id, and the part taken is a new stack.
 * @param slots - The slots.
 * @param from - The slot.
 * @param count - How many.
 * @returns The part taken, or null when the slot holds fewer than `count`.
 */
export const takeStack = <S>(slots: StackSlots<S>, from: S, count?: number): Item | null => {
    const held = slots.read(from);
    if (!held) return null;
    const amount = count ?? held.getAmount();
    if (amount > held.getAmount()) return null;
    const left = held.getAmount() - amount;
    slots.write(from, left > 0 ? held.withCount(left) : null);
    return splitOff(held, amount);
};
