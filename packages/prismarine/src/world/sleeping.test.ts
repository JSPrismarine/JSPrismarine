import { describe, expect, it } from 'vitest';

import {
    canSleepThroughNights,
    enoughDeepSleeping,
    enoughSleeping,
    morningAfter,
    notSafeBoxOf,
    reachesBedBlock,
    sleepCountChanged,
    sleepCountOf,
    sleepersNeeded
} from './sleeping';

const awake = { spectator: false, sleeping: false, sleptLongEnough: false };
const dozing = { spectator: false, sleeping: true, sleptLongEnough: false };
const deep = { spectator: false, sleeping: true, sleptLongEnough: true };
const watching = { spectator: true, sleeping: false, sleptLongEnough: false };

describe('sleepersNeeded', () => {
    it('asks for the rule share of the players there, rounded up, and at least one', () => {
        expect(sleepersNeeded(100, 4)).toBe(4);
        expect(sleepersNeeded(50, 3)).toBe(2);
        expect(sleepersNeeded(0, 5)).toBe(1);
        expect(sleepersNeeded(100, 0)).toBe(1);
    });
});

describe('the count', () => {
    it('leaves spectators out of the players there', () => {
        expect(sleepCountOf([awake, dozing, watching])).toEqual({ active: 2, sleeping: 1 });
    });

    it('is enough once the share sleeps, and skips the night once that share has slept long enough', () => {
        const players = [dozing, deep, awake, awake];
        const count = sleepCountOf(players);

        expect(enoughSleeping(count, 50)).toBe(true);
        expect(enoughDeepSleeping(count, players, 50)).toBe(false);
        expect(enoughDeepSleeping(count, [deep, deep, awake, awake], 50)).toBe(true);
        expect(enoughSleeping(count, 100)).toBe(false);
    });

    it('is told when it moves while somebody sleeps, and not while nobody does', () => {
        expect(sleepCountChanged({ active: 1, sleeping: 0 }, { active: 1, sleeping: 1 })).toBe(true);
        expect(sleepCountChanged({ active: 1, sleeping: 1 }, { active: 1, sleeping: 0 })).toBe(true);
        expect(sleepCountChanged({ active: 1, sleeping: 0 }, { active: 2, sleeping: 0 })).toBe(false);
        expect(sleepCountChanged({ active: 2, sleeping: 1 }, { active: 2, sleeping: 1 })).toBe(false);
    });

    it('cannot pass the night with a share past 100', () => {
        expect(canSleepThroughNights(100)).toBe(true);
        expect(canSleepThroughNights(101)).toBe(false);
    });
});

describe('morningAfter', () => {
    it("moves the clock on to the start of the next day, the day timeline's wake_up_from_sleep", () => {
        expect(morningAfter(18_000)).toBe(24_000);
        expect(morningAfter(24_000 * 3 + 13_000)).toBe(24_000 * 4);
        expect(morningAfter(24_000)).toBe(48_000);
    });
});

describe('the bed', () => {
    it('is in reach within 3 blocks of its bottom center across and 2 up or down', () => {
        const bed = { x: 10, y: 64, z: -5 };
        expect(reachesBedBlock({ x: 13.5, y: 66, z: -1.5 }, bed)).toBe(true);
        expect(reachesBedBlock({ x: 13.6, y: 64, z: -4.5 }, bed)).toBe(false);
        expect(reachesBedBlock({ x: 10.5, y: 66.1, z: -4.5 }, bed)).toBe(false);
    });

    it('is kept from by a monster within 8 across and 5 up and down of its bottom center', () => {
        expect(notSafeBoxOf({ x: 0, y: 64, z: 0 })).toEqual({
            min: { x: -7.5, y: 59, z: -7.5 },
            max: { x: 8.5, y: 69, z: 8.5 }
        });
    });
});
