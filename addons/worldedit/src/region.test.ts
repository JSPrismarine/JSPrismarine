import { describe, expect, it } from 'vitest';

import {
    blocksIn,
    boxOf,
    clipHeight,
    contains,
    contract,
    grow,
    parseDirections,
    shift,
    sizeOf,
    stepOf,
    times,
    volumeOf
} from './region.ts';

const at = (x: number, y: number, z: number) => ({ x, y, z });
const BOX = boxOf(at(2, 5, -1), at(0, 3, 1));

describe('a box of blocks', () => {
    it('spans two corners whichever way round they are, both included', () => {
        expect(BOX).toEqual({ min: at(0, 3, -1), max: at(2, 5, 1) });
        expect(sizeOf(BOX)).toEqual(at(3, 3, 3));
        expect(volumeOf(BOX)).toBe(27);
    });

    it('grows and shrinks on the side a direction names, never past the other side', () => {
        expect(grow(BOX, 'up', 2)).toEqual({ min: BOX.min, max: at(2, 7, 1) });
        expect(grow(BOX, 'west', 1)).toEqual({ min: at(-1, 3, -1), max: BOX.max });
        expect(grow(BOX, 'down', -2)).toEqual({ min: at(0, 5, -1), max: BOX.max });
        expect(grow(BOX, 'down', -3)).toBeUndefined();
    });

    it('contracts toward a direction, so down takes blocks off the top', () => {
        expect(contract(BOX, 'down', 1)).toEqual({ min: BOX.min, max: at(2, 4, 1) });
        expect(contract(BOX, 'up', 1)).toEqual({ min: at(0, 4, -1), max: BOX.max });
        expect(contract(BOX, 'down', 3)).toBeUndefined();
    });

    it('moves whole, by a step in several directions at once', () => {
        expect(shift(BOX, times(stepOf(['north', 'up']), 4))).toEqual({ min: at(0, 7, -5), max: at(2, 9, -3) });
        expect(contains(BOX, at(2, 5, 1))).toBe(true);
        expect(contains(BOX, at(3, 5, 1))).toBe(false);
    });

    it('lists its blocks from the bottom, and only the sides or faces when asked', () => {
        const solid = [...blocksIn(BOX)];
        expect(solid).toHaveLength(27);
        expect(solid[0]?.y).toBe(3);
        expect(solid.at(-1)?.y).toBe(5);
        expect([...blocksIn(BOX, 'walls')]).toHaveLength(24);
        expect([...blocksIn(BOX, 'faces')]).toHaveLength(26);
    });

    it('refuses blocks too far out to count', () => {
        const far = at(2 ** 60, 0, 0);
        expect(() => blocksIn(boxOf(far, far)).next()).toThrow('outside the world');
    });

    it('is cut to the height of the world', () => {
        expect(clipHeight(BOX, 4, 5)).toEqual({ min: at(0, 4, -1), max: at(2, 4, 1) });
        expect(clipHeight(BOX, 6, 320)).toBeUndefined();
    });
});

describe('parseDirections', () => {
    const north = at(0.1, 0.2, -0.9);

    it('reads names, first letters and lists of them', () => {
        expect(parseDirections('up', north)).toEqual(['up']);
        expect(parseDirections('N,w', north)).toEqual(['north', 'west']);
        expect(parseDirections('sideways', north)).toBeUndefined();
    });

    it('turns from the way the player looks, which is up or down only when steep', () => {
        expect(parseDirections('me', north)).toEqual(['north']);
        expect(parseDirections('right,back,left', north)).toEqual(['east', 'south', 'west']);
        expect(parseDirections('me', at(0, -0.95, -0.3))).toEqual(['down']);
        expect(parseDirections('me', at(0, -0.8, -0.6))).toEqual(['north']);
    });
});
