/**
 * A click on a window's slot, as vanilla's container menu carries it out.
 *
 * A Java client names a slot, a button and how the click moves stacks, and the server works out
 * the moves: a left click picks up or puts down a whole stack, a right click half of one or a
 * single item, a shift-click moves a stack to the other part of the window, a number key swaps
 * with a hotbar slot, Q throws, and a double-click gathers every matching stack onto the cursor.
 * Each comes down to the moves of `stackMoves`, over a window the caller lays out.
 *
 * A drag across slots (`quickCraft`) takes a click to start, one per slot it passes and one to
 * end, which the caller keeps between clicks as a {@link DragState}. A click on a slot the window
 * does not apply clicks to changes nothing, and the caller shows the window back as it stands.
 * @javaSee AbstractContainerMenu.doClick
 */
import type { Item } from '../item/Item';
import { bundleStackedOnSlot, stackedOnBundle } from './bundleClicks';
import { moveStack, sameItem, splitOff, swapStacks, takeStack } from './stackMoves';
import type { StackSlots } from './stackMoves';

/** How a click moves stacks, as Java's `ContainerInput` names it. */
export type ContainerClickInput = 'pickup' | 'quickMove' | 'swap' | 'clone' | 'throw' | 'quickCraft' | 'pickupAll';

/** A click: the window slot, or {@link OUTSIDE_WINDOW}, the button and how it moves stacks. */
export interface ContainerClick {
    readonly slot: number;
    readonly button: number;
    readonly input: ContainerClickInput;
}

/** The slot a click outside the window names, which throws what the cursor carries. */
export const OUTSIDE_WINDOW = -999;

/** The number key `swap` button that names the off hand rather than a hotbar slot. */
const OFFHAND_BUTTON = 40;

/** How many hotbar slots a number key names, 0 to 8. */
const HOTBAR_BUTTONS = 9;

/** A range of window slots a shift-click moves a stack into, end exclusive, filled from the end with `reverse`. */
export interface QuickMoveRange {
    readonly start: number;
    readonly end: number;
    readonly reverse: boolean;
}

/** A window a click is carried out in: its slots in the order a click numbers them, and its rules. */
export interface ClickWindow<S> extends StackSlots<S> {
    /** Every slot, by the index a click names it with. */
    readonly slots: readonly S[];
    /** The cursor, which a click picks a stack up onto. */
    readonly cursor: S;
    /** Whether the window applies a click on this slot. */
    clickable(index: number): boolean;
    /** How many of `item` the slot holds at most: 0 for a slot that does not take it. */
    capacity(slot: S, item: Item): number;
    /** The slot a number key's `swap` trades with: a hotbar slot, or the off hand for 40. */
    swapSlot(button: number): S | undefined;
    /**
     * Where a shift-click moves the stack in a slot: ranges in the order vanilla tries them, each
     * tried only when every one before it took nothing.
     */
    quickMove(index: number, item: Item): readonly QuickMoveRange[];
    /** Whether a double-click gathers from the slot. */
    gathersFrom(index: number): boolean;
}

/** A sound a click makes, such as a bundle's as a stack goes in, by the name a resource pack gives it. */
export interface ClickSound {
    readonly name: string;
    readonly volume: number;
    /** The pitch, or a range a random pitch is picked from. */
    readonly pitch: number | { readonly from: number; readonly spread: number };
}

/**
 * What a click did: whether the window applied it, what it threw out of the window, and the sound
 * it made, if any.
 */
export interface ClickOutcome {
    readonly applied: boolean;
    readonly thrown: readonly Item[];
    readonly sound?: ClickSound;
}

const NOT_APPLIED: ClickOutcome = { applied: false, thrown: [] };

/** How a drag spreads the carried stack: evenly with the left button, one each with the right, a full stack each with the middle. */
type DragType = 0 | 1 | 2;

/** A drag across a window's slots in progress, which lasts from its starting click to its last. */
export interface DragState {
    /** 0 between drags, 1 while one passes over slots. */
    status: 0 | 1;
    type: DragType;
    /** The window slots the drag passed, in the order it passed them. */
    readonly slots: Set<number>;
}

/** A window's state between drags. */
export const newDragState = (): DragState => ({ status: 0, type: 0, slots: new Set() });

/**
 * Ends a drag under way, as any click but a drag's own does in vanilla.
 * @returns Whether a drag was under way, in which case the click that ended it does nothing else.
 */
export const endDrag = (drag: DragState): boolean => {
    const underWay = drag.status !== 0;
    drag.status = 0;
    drag.slots.clear();
    return underWay;
};

const resetDrag = (drag: DragState): ClickOutcome => {
    endDrag(drag);
    return NOT_APPLIED;
};

/** How many items a drag puts in each slot it passed, on top of what the slot holds. */
const dragShare = (type: DragType, slots: number, carried: Item): number =>
    type === 0 ? Math.floor(carried.getAmount() / slots) : type === 1 ? 1 : carried.getMaxAmount();

/** Whether a drag may put the carried stack in a slot: empty, or holding the same item with room. */
const takesDrag = <S>(window: ClickWindow<S>, slot: S, carried: Item): boolean => {
    const held = window.read(slot);
    if (window.capacity(slot, carried) === 0) return false;
    return held === null || (sameItem(held, carried) && held.getAmount() <= held.getMaxAmount());
};

/**
 * One click of a drag: its start names how the stack spreads, each slot it passes is added while the
 * carried stack has an item for it, and its end spreads the stack over them. A drag over one slot is
 * a click on it; a middle-button drag is only for a player with infinite materials.
 * @javaSee AbstractContainerMenu.getQuickCraftPlaceCount
 */
const dragClick = <S>(
    window: ClickWindow<S>,
    { slot: index, button }: ContainerClick,
    creative: boolean,
    drag: DragState
): ClickOutcome => {
    const stage = button & 3;
    const previous = drag.status;
    // A stage out of order ends the drag: only another slot, or the end, follows a start.
    if ((previous !== 1 || stage !== 2) && previous !== stage) return resetDrag(drag);
    const carried = window.read(window.cursor);
    if (carried === null) return resetDrag(drag);
    if (stage === 0) {
        const type = (button >> 2) & 3;
        if (!(type === 0 || type === 1 || (type === 2 && creative))) return resetDrag(drag);
        drag.status = 1;
        drag.type = type;
        drag.slots.clear();
        return NOT_APPLIED;
    }
    if (stage === 1) {
        const slot = window.slots[index];
        if (
            slot !== undefined &&
            window.clickable(index) &&
            takesDrag(window, slot, carried) &&
            (drag.type === 2 || carried.getAmount() > drag.slots.size)
        ) {
            drag.slots.add(index);
        }
        return NOT_APPLIED;
    }
    const passed = [...drag.slots];
    const type = drag.type;
    resetDrag(drag);
    if (passed.length === 0) return NOT_APPLIED;
    if (passed.length === 1) {
        const [only] = passed;
        return type === 2 ? NOT_APPLIED : pickup(window, { slot: only!, button: type, input: 'pickup' });
    }
    let left = carried.getAmount();
    const share = dragShare(type, passed.length, carried);
    for (const at of passed) {
        const slot = window.slots[at];
        if (slot === undefined || !takesDrag(window, slot, carried)) continue;
        if (type !== 2 && carried.getAmount() < passed.length) continue;
        const held = window.read(slot)?.getAmount() ?? 0;
        const placed = Math.min(share + held, carried.getMaxAmount(), window.capacity(slot, carried));
        left -= placed - held;
        window.write(slot, splitOff(carried, placed));
    }
    window.write(window.cursor, left > 0 ? carried.withCount(left) : null);
    return { applied: true, thrown: [] };
};

/** How many of `item` fit on top of what the slot holds, by its capacity. */
const roomFor = <S>(window: ClickWindow<S>, slot: S, item: Item): number =>
    Math.max(0, window.capacity(slot, item) - (window.read(slot)?.getAmount() ?? 0));

/**
 * Moves the stack in a slot into a range of the window: first onto the stacks of the same item
 * there, then whatever is left into the first empty slot that takes it.
 * @javaSource AbstractContainerMenu.moveItemStackTo
 */
const moveIntoRange = <S>(window: ClickWindow<S>, from: S, { start, end, reverse }: QuickMoveRange): void => {
    const order = Array.from({ length: Math.max(0, end - start) }, (_, step) =>
        reverse ? end - 1 - step : start + step
    );
    const targets = order
        .map((index) => window.slots[index])
        .filter((slot): slot is S => slot !== undefined && slot !== from);
    for (const pass of ['merge', 'empty'] as const) {
        for (const to of targets) {
            const moving = window.read(from);
            if (moving === null) return;
            const held = window.read(to);
            if (pass === 'merge' ? held === null || !sameItem(held, moving) : held !== null) continue;
            const room = roomFor(window, to, moving);
            if (room <= 0) continue;
            moveStack(window, from, to, Math.min(room, moving.getAmount()));
            // One empty slot takes what it can, as vanilla fills only the first it finds.
            if (pass === 'empty') return;
        }
    }
};

/** The window slots of a range, in the order a shift-click fills them. */
const rangeSlots = <S>(window: ClickWindow<S>, { start, end, reverse }: QuickMoveRange): S[] =>
    Array.from(
        { length: Math.max(0, end - start) },
        (_, step) => window.slots[reverse ? end - 1 - step : start + step]
    ).filter((slot): slot is S => slot !== undefined);

/**
 * How many of `item` a range of the window has room for: on top of its stacks of the same item,
 * and in its empty slots that take it.
 */
export const roomInRange = <S>(window: ClickWindow<S>, item: Item, range: QuickMoveRange): number =>
    rangeSlots(window, range).reduce((room, slot) => {
        const held = window.read(slot);
        if (held !== null && !sameItem(held, item)) return room;
        return room + roomFor(window, slot, item);
    }, 0);

/**
 * Puts a stack into a range of the window as a shift-click does: onto its stacks of the same
 * item first, then into its empty slots.
 * @returns How many of the stack found no room.
 */
export const placeInRange = <S>(window: ClickWindow<S>, item: Item, range: QuickMoveRange): number => {
    let left = item.getAmount();
    for (const pass of ['merge', 'empty'] as const) {
        for (const slot of rangeSlots(window, range)) {
            if (left <= 0) return 0;
            const held = window.read(slot);
            if (pass === 'merge' ? held === null || !sameItem(held, item) : held !== null) continue;
            const moved = Math.min(roomFor(window, slot, item), left);
            if (moved <= 0) continue;
            window.write(slot, held === null ? splitOff(item, moved) : held.withCount(held.getAmount() + moved));
            left -= moved;
        }
    }
    return left;
};

/** A left or right click on a slot, or outside the window. */
const pickup = <S>(window: ClickWindow<S>, { slot: index, button }: ContainerClick): ClickOutcome => {
    const { cursor } = window;
    const carried = window.read(cursor);
    const whole = button === 0;
    if (index === OUTSIDE_WINDOW) {
        if (carried === null) return NOT_APPLIED;
        const thrown = takeStack(window, cursor, whole ? undefined : 1);
        return { applied: true, thrown: thrown === null ? [] : [thrown] };
    }
    const slot = window.slots[index];
    if (slot === undefined) return NOT_APPLIED;
    // A bundle on the cursor or in the slot takes the click first.
    const bundled = bundleStackedOnSlot(window, slot, button) ?? stackedOnBundle(window, slot, button);
    if (bundled !== undefined) return bundled;
    const held = window.read(slot);

    if (held === null) {
        // Down onto an empty slot: the whole stack, or one item.
        if (carried === null) return NOT_APPLIED;
        const room = roomFor(window, slot, carried);
        if (room <= 0) return NOT_APPLIED;
        moveStack(window, cursor, slot, Math.min(room, whole ? carried.getAmount() : 1));
        return { applied: true, thrown: [] };
    }
    if (carried === null) {
        // Up off a slot: the whole stack, or the larger half of it.
        moveStack(window, slot, cursor, whole ? held.getAmount() : Math.ceil(held.getAmount() / 2));
        return { applied: true, thrown: [] };
    }
    if (sameItem(held, carried)) {
        const room = roomFor(window, slot, carried);
        if (room > 0) {
            moveStack(window, cursor, slot, Math.min(room, whole ? carried.getAmount() : 1));
        } else if (window.capacity(slot, carried) === 0) {
            // A slot that takes nothing, such as a result, gives onto the stack being carried.
            moveStack(window, slot, cursor);
        }
        return { applied: true, thrown: [] };
    }
    // Two different stacks trade places, when the slot takes the carried one whole.
    if (window.capacity(slot, carried) < carried.getAmount()) return NOT_APPLIED;
    return { applied: swapStacks(window, slot, cursor), thrown: [] };
};

/** A number key over a slot: its stack trades places with a hotbar slot's, or the off hand's. */
const swap = <S>(window: ClickWindow<S>, slot: S, button: number): ClickOutcome => {
    if (!((button >= 0 && button < HOTBAR_BUTTONS) || button === OFFHAND_BUTTON)) return NOT_APPLIED;
    const other = window.swapSlot(button);
    if (other === undefined || other === slot) return NOT_APPLIED;
    const held = window.read(slot);
    const incoming = window.read(other);
    if (incoming !== null && window.capacity(slot, incoming) < incoming.getAmount()) return NOT_APPLIED;
    if (held !== null && window.capacity(other, held) < held.getAmount()) return NOT_APPLIED;
    return { applied: swapStacks(window, slot, other), thrown: [] };
};

/** A double-click: every stack of the carried item comes onto the cursor, the short ones first. */
const gather = <S>(window: ClickWindow<S>, index: number, button: number): ClickOutcome => {
    const { cursor } = window;
    const carried = window.read(cursor);
    const slot = window.slots[index];
    if (carried === null || slot === undefined || window.read(slot) !== null) return NOT_APPLIED;
    const order = window.slots.map((_, at) => (button === 0 ? at : window.slots.length - 1 - at));
    for (const pass of ['short', 'full'] as const) {
        for (const at of order) {
            const now = window.read(cursor);
            if (now === null || now.getAmount() >= now.getMaxAmount()) return { applied: true, thrown: [] };
            const from = window.slots[at];
            const held = from === undefined ? null : window.read(from);
            if (from === undefined || held === null || !window.gathersFrom(at) || !sameItem(held, now)) continue;
            // A full stack waits for the second pass, so the short ones are gathered first.
            if (pass === 'short' && held.getAmount() === held.getMaxAmount()) continue;
            moveStack(window, from, cursor, Math.min(held.getAmount(), now.getMaxAmount() - now.getAmount()));
        }
    }
    return { applied: true, thrown: [] };
};

/**
 * Carries out a click in a window.
 * @param window - The window.
 * @param click - The click.
 * @param creative - Whether the player has infinite materials, which a middle click copies with.
 * @param drag - The window's drag under way, kept by the caller between clicks.
 * @returns What it did. A click the window does not apply changes nothing.
 */
export const clickWindow = <S>(
    window: ClickWindow<S>,
    click: ContainerClick,
    creative: boolean,
    drag: DragState = newDragState()
): ClickOutcome => {
    const { slot: index, button, input } = click;
    if (input === 'quickCraft') return dragClick(window, click, creative, drag);
    // Any other click while a drag is under way only ends the drag.
    if (endDrag(drag)) return NOT_APPLIED;
    if (input === 'pickup' && (button === 0 || button === 1)) {
        if (index !== OUTSIDE_WINDOW && !window.clickable(index)) return NOT_APPLIED;
        return pickup(window, click);
    }
    const slot = window.slots[index];
    if (slot === undefined || !window.clickable(index)) return NOT_APPLIED;
    switch (input) {
        case 'quickMove': {
            const held = window.read(slot);
            if (held === null) return NOT_APPLIED;
            // Vanilla shift-clicks again while the last one moved something and the slot still
            // holds the same item: a slot that takes one item at a time, such as a brewing
            // stand's bottle, is filled one pass each. Within a pass each range is tried only
            // when the ones before it took nothing, as vanilla's menus fall back to the next
            // range only when a move into the first fails outright.
            for (let left = window.read(slot); left !== null;) {
                const before = left.getAmount();
                for (const range of window.quickMove(index, left)) {
                    moveIntoRange(window, slot, range);
                    if (window.read(slot)?.getAmount() !== before) break;
                }
                const after = window.read(slot);
                if (after === null || !sameItem(after, left) || after.getAmount() >= before) break;
                left = after;
            }
            return { applied: true, thrown: [] };
        }
        case 'swap':
            return swap(window, slot, button);
        case 'throw': {
            // Q throws one item, and Ctrl+Q the whole stack, when nothing is being carried.
            if (window.read(window.cursor) !== null || window.read(slot) === null) return NOT_APPLIED;
            const thrown = takeStack(window, slot, button === 0 ? 1 : undefined);
            return { applied: true, thrown: thrown === null ? [] : [thrown] };
        }
        case 'clone': {
            // A middle click copies a full stack onto an empty cursor, for a player with infinite materials.
            const held = window.read(slot);
            if (!creative || held === null || window.read(window.cursor) !== null) return NOT_APPLIED;
            window.write(window.cursor, splitOff(held, held.getMaxAmount()));
            return { applied: true, thrown: [] };
        }
        case 'pickupAll':
            return gather(window, index, button);
        default:
            return NOT_APPLIED;
    }
};
