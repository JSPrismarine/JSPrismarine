import { describe, expect, it } from 'vitest';

import { deferOperation } from './deferred.ts';

/** A tick scheduler that runs what it holds only when the test says the tick has come. */
const manualTicks = () => {
    const queued: (() => void)[] = [];
    return {
        schedule: (callback: () => void) => void queued.push(callback),
        tick: () => {
            for (const callback of queued.splice(0)) callback();
        }
    };
};

describe('a level operation a command defers to the tick', () => {
    it('runs on the tick, not in the command', () => {
        const { schedule, tick } = manualTicks();
        const ran: string[] = [];

        deferOperation(
            schedule,
            () => void ran.push('moved'),
            () => {},
            { isValid: true }
        );

        expect(ran).toEqual([]);
        tick();
        expect(ran).toEqual(['moved']);
    });

    it('drops the operation when the player it acts on has left by the tick', () => {
        const { schedule, tick } = manualTicks();
        const player = { isValid: true };
        const ran: string[] = [];
        const failures: string[] = [];

        deferOperation(
            schedule,
            () => void ran.push('moved'),
            (message) => void failures.push(message),
            player
        );
        player.isValid = false;
        tick();

        expect(ran).toEqual([]);
        expect(failures).toEqual([]);
    });

    it('tells whoever ran the command an operation that threw, instead of leaving the throw uncaught', () => {
        const { schedule, tick } = manualTicks();
        const failures: string[] = [];

        deferOperation(
            schedule,
            () => {
                throw new TypeError('The player is not in a level');
            },
            (message) => void failures.push(message)
        );

        expect(tick).not.toThrow();
        expect(failures).toEqual(['The player is not in a level']);
    });
});
