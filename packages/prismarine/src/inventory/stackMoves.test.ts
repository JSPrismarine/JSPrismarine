import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import { moveStack, sameItem, swapStacks, takeStack } from './stackMoves';
import type { StackSlots } from './stackMoves';

/** Slots by name, with `result` a slot that only gives items out. */
const slotsOf = (held: Record<string, Item | null>): StackSlots<string> & { held: Record<string, Item | null> } => ({
    held,
    read: (slot) => held[slot] ?? null,
    write: (slot, item) => {
        held[slot] = item;
    },
    takesNothing: (slot) => slot === 'result'
});

/** `count` of an item, under stack network id `id`. */
const stack = (name: string, count: number, id = 0): Item => {
    const item = new Item({ name, count });
    item.stackNetworkId = id;
    return item;
};

/** Each slot's item, count and stack network id. */
const shown = (held: Record<string, Item | null>) =>
    Object.fromEntries(
        Object.entries(held).map(([slot, item]) => [
            slot,
            item === null ? null : [item.getName(), item.getAmount(), item.stackNetworkId]
        ])
    );

describe('moveStack', () => {
    it('moves a whole stack with its id, and splits a part off as a new stack', () => {
        const slots = slotsOf({ a: stack('minecraft:stick', 10, 5), b: null, c: null });

        expect(moveStack(slots, 'a', 'b', 4)).toBe(true);
        expect(moveStack(slots, 'a', 'c')).toBe(true);

        expect(shown(slots.held)).toEqual({
            a: null,
            b: ['minecraft:stick', 4, 0],
            c: ['minecraft:stick', 6, 5]
        });
    });

    it('merges onto the same item as far as the stack has room, leaving the rest', () => {
        const slots = slotsOf({ a: stack('minecraft:stick', 10, 5), b: stack('minecraft:stick', 60, 6) });

        expect(moveStack(slots, 'a', 'b')).toBe(true);

        expect(shown(slots.held)).toEqual({ a: ['minecraft:stick', 6, 5], b: ['minecraft:stick', 64, 6] });
    });

    it('trades places with a different item only when the whole stack moves', () => {
        const slots = slotsOf({ a: stack('minecraft:stick', 10, 5), b: stack('minecraft:stone', 1, 6) });

        expect(moveStack(slots, 'a', 'b', 3)).toBe(false);
        expect(moveStack(slots, 'a', 'b')).toBe(true);

        expect(shown(slots.held)).toEqual({ a: ['minecraft:stone', 1, 6], b: ['minecraft:stick', 10, 5] });
    });

    it('puts nothing in a slot that only gives items out, nor moves from an empty one', () => {
        const slots = slotsOf({ a: stack('minecraft:stick', 1), result: null, empty: null });

        expect(moveStack(slots, 'a', 'result')).toBe(false);
        expect(moveStack(slots, 'empty', 'a')).toBe(false);
        expect(moveStack(slots, 'result', 'a')).toBe(false);
    });
});

describe('swapStacks', () => {
    it('trades two stacks whole, each keeping its id, but not with a slot that only gives out', () => {
        const slots = slotsOf({ a: stack('minecraft:stick', 2, 5), b: null, result: stack('minecraft:bread', 1, 7) });

        expect(swapStacks(slots, 'a', 'b')).toBe(true);
        expect(swapStacks(slots, 'b', 'result')).toBe(false);

        expect(shown(slots.held)).toEqual({ a: null, b: ['minecraft:stick', 2, 5], result: ['minecraft:bread', 1, 7] });
    });
});

describe('takeStack', () => {
    it('takes a part as a new stack and leaves the rest its id, and refuses more than the slot holds', () => {
        const slots = slotsOf({ a: stack('minecraft:stick', 5, 5) });

        const taken = takeStack(slots, 'a', 2);
        expect(taken === null ? null : [taken.getAmount(), taken.stackNetworkId]).toEqual([2, 0]);
        expect(takeStack(slots, 'a', 4)).toBeNull();
        expect(takeStack(slots, 'a')?.getAmount()).toBe(3);

        expect(shown(slots.held)).toEqual({ a: null });
    });
});

describe('sameItem', () => {
    it('keeps a named stack apart from a plain one of the same item', () => {
        const plain = new Item({ name: 'minecraft:emerald', count: 1 });
        const named = new Item({ name: 'minecraft:emerald', count: 1, customName: 'Lucky' });

        expect([sameItem(plain, plain.withCount(5)), sameItem(plain, named)]).toEqual([true, false]);
    });
});
