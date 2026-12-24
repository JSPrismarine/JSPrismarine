import { serialize, deserialize } from 'node:v8';

import { describe, expect, it } from 'vitest';

import {
    countHeld,
    decodeReusable,
    encodeReusable,
    REUSABLE_CAPACITY,
    ReusableCache,
    ReusableMissError,
    reusableInput,
    unwrapReusable,
    workerReusableCapacity
} from './reusableInput';
import type { EncodedReusable } from './reusableInput';

/** Encodes an input, carries it across the channel, and returns what the host would decode. */
const encodeForHost = (input: unknown, held: ReusableCache<true>): EncodedReusable => {
    const encoded = encodeReusable(input, held);
    if (encoded === undefined) throw new Error('the input has no markers');
    // The same structured clone the host channel applies.
    return deserialize(serialize(encoded)) as EncodedReusable;
};

const decode = (encoded: EncodedReusable, kept: ReusableCache<unknown>) =>
    decodeReusable(encoded.input, encoded.slots, kept);

const tile = (n: number) => ({ chunkX: n, states: new Uint16Array(64).fill(n).buffer });

describe('reusable task inputs', () => {
    it('sends a value once, then only its key, and the host puts the value back', () => {
        const held = new ReusableCache<true>(8);
        const kept = new ReusableCache<unknown>(8);
        const first = { seed: '1', terrain: [reusableInput('a', tile(1)), reusableInput('b', tile(2))] };
        const second = { seed: '1', terrain: [reusableInput('b', tile(2)), reusableInput('c', tile(3))] };

        const sentFirst = encodeForHost(first, held);
        const sentSecond = encodeForHost(second, held);

        // The second task carries one value; the tile it shares with the first goes as its key.
        expect(serialize(sentSecond).byteLength).toBeLessThan(serialize(sentFirst).byteLength);
        expect(decode(sentFirst, kept)).toEqual({ seed: '1', terrain: [tile(1), tile(2)] });
        expect(decode(sentSecond, kept)).toEqual({ seed: '1', terrain: [tile(2), tile(3)] });
    });

    it('keeps the record and the host in step as both forget the least recently used', () => {
        const held = new ReusableCache<true>(2);
        const kept = new ReusableCache<unknown>(2);
        for (const keys of [['a', 'b'], ['a'], ['c'], ['b'], ['a', 'c']]) {
            const input = { terrain: keys.map((key) => reusableInput(key, { key })) };
            expect(decode(encodeForHost(input, held), kept)).toEqual({ terrain: keys.map((key) => ({ key })) });
        }
    });

    it('puts markers back for a host that hands the values on, by the same keys', () => {
        const held = new ReusableCache<true>(8);
        const kept = new ReusableCache<unknown>(8);
        const input = { seed: '1', plan: reusableInput('p', { pieces: 3 }), terrain: [reusableInput('a', tile(1))] };

        for (let sent = 0; sent < 2; sent++) {
            const { input: stripped, slots } = encodeForHost(input, held);
            expect(decodeReusable(stripped, slots, kept, reusableInput)).toEqual(input);
        }
    });

    it('counts the parts a receiver holds, without making them look used', () => {
        const held = new ReusableCache<true>(2);
        held.put('a', true);
        held.put('b', true);
        const input = { plan: reusableInput('a', 1), terrain: [reusableInput('b', 2), reusableInput('c', 3)] };

        expect(countHeld(input, held)).toBe(2);
        expect(countHeld({ plan: 'a', terrain: ['b'] }, held)).toBe(0);
        expect(countHeld('a', held)).toBe(0);
        // Still the first to go.
        held.put('c', true);
        expect(held.has('a')).toBe(false);
        expect(held.has('b')).toBe(true);
    });

    it("splits what the host keeps between its workers, down to what one task's parts need", () => {
        for (let workers = 1; workers <= 12; workers++) {
            expect(workerReusableCapacity(workers) * workers).toBeLessThanOrEqual(REUSABLE_CAPACITY);
        }
        // Nine tiles and as many structure starts as a feature task has been seen to carry.
        expect(workerReusableCapacity(64)).toBeGreaterThanOrEqual(9 + 16);
    });

    it('refuses a reference to a value the host does not hold', () => {
        const held = new ReusableCache<true>(8);
        encodeReusable({ terrain: [reusableInput('a', tile(1))] }, held);
        const again = encodeForHost({ terrain: [reusableInput('a', tile(1))] }, held);

        // A host that never saw the first task, as a replacement host has not.
        expect(() => decode(again, new ReusableCache(8))).toThrow(ReusableMissError);
    });

    it('holds a key kept with an undefined value', () => {
        const held = new ReusableCache<true>(8);
        const sent = encodeForHost({ parts: [reusableInput('x', undefined), reusableInput('x', undefined)] }, held);

        expect(decode(sent, new ReusableCache(8))).toEqual({ parts: [undefined, undefined] });
    });

    it('leaves ordinary fields alone, even beside markers and shaped like a marker', () => {
        const held = new ReusableCache<true>(8);
        const ordinary = { put: { __reusablePut: 'x', value: 9 }, ref: { __reusableRef: 'nothing' } };
        const sent = encodeForHost(
            { ...ordinary, tile: reusableInput('tile', 5), list: [1, reusableInput('t', 2)] },
            held
        );

        expect(decode(sent, new ReusableCache(8))).toEqual({ ...ordinary, tile: 5, list: [1, 2] });
    });

    it('unwraps markers for a runner that keeps nothing, and leaves an input without them as it is', () => {
        const plain = { seed: '1', terrain: [tile(1)] };

        expect(unwrapReusable({ seed: '1', terrain: [reusableInput('a', tile(1))] })).toEqual(plain);
        expect(unwrapReusable(plain)).toBe(plain);
        expect(encodeReusable(plain, new ReusableCache(8))).toBeUndefined();
    });
});
