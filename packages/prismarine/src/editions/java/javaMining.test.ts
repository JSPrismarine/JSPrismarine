import { Gametype } from '@jsprismarine/minecraft';
import { PlayerActionStatus } from '@jsprismarine/protocol/java/packet/play';
import { describe, expect, it } from 'vitest';

import {
    BORROWED_BLOCK_MINING,
    isBlockStatus,
    javaBreakSpeedOf,
    javaCrackBreakerOf,
    javaDropIntentOf,
    javaMiningIntentOf,
    javaStabIntentOf
} from './javaMining';

const dig = (status: PlayerActionStatus) => ({ status, position: { x: 1, y: -60, z: -2 }, face: 1, sequence: 4 });

describe('javaMiningIntentOf', () => {
    it('decodes a survival dig into server-timed steps that break an instant block on the start', () => {
        expect(javaMiningIntentOf(dig(PlayerActionStatus.StartDestroyBlock), Gametype.SURVIVAL)).toEqual({
            kind: 'mineBlock',
            step: 'start',
            position: { x: 1, y: -60, z: -2 },
            face: 1,
            serverTimed: true,
            breaksIfInstant: true
        });
        expect(javaMiningIntentOf(dig(PlayerActionStatus.AbortDestroyBlock), Gametype.SURVIVAL)?.step).toBe('abort');
        expect(javaMiningIntentOf(dig(PlayerActionStatus.StopDestroyBlock), Gametype.SURVIVAL)?.step).toBe('finish');
    });

    it('leaves the break of a borrowed block state to the server, from the start', () => {
        expect(javaMiningIntentOf(dig(PlayerActionStatus.StartDestroyBlock), Gametype.SURVIVAL, true)).toMatchObject({
            step: 'start',
            serverBreaks: true
        });
        expect(
            javaMiningIntentOf(dig(PlayerActionStatus.AbortDestroyBlock), Gametype.SURVIVAL, true)
        ).not.toHaveProperty('serverBreaks');
    });

    it("takes a creative player's start as the whole break", () => {
        expect(javaMiningIntentOf(dig(PlayerActionStatus.StartDestroyBlock), Gametype.CREATIVE)?.step).toBe('instant');
    });

    it('decodes no mining from a change of face or a hand action, and answers only the block statuses', () => {
        expect(javaMiningIntentOf(dig(PlayerActionStatus.ChangeDestroyDirection), Gametype.SURVIVAL)).toBeUndefined();
        expect(javaMiningIntentOf(dig(PlayerActionStatus.DropItem), Gametype.SURVIVAL)).toBeUndefined();
        expect(isBlockStatus(PlayerActionStatus.ChangeDestroyDirection)).toBe(true);
        expect(isBlockStatus(PlayerActionStatus.DropItem)).toBe(false);
    });

    it('decodes the drop key into a drop of one item, or with Ctrl of the stack', () => {
        expect(javaDropIntentOf(PlayerActionStatus.DropItem)).toEqual({ kind: 'dropHeldItem', all: false });
        expect(javaDropIntentOf(PlayerActionStatus.DropAllItems)).toEqual({ kind: 'dropHeldItem', all: true });
        expect(javaDropIntentOf(PlayerActionStatus.StartDestroyBlock)).toBeUndefined();
    });
});

describe('javaBreakSpeedOf', () => {
    it("takes a player's break speed to nothing while it mines a borrowed state, and back to its base after", () => {
        expect(javaBreakSpeedOf(7, true)).toEqual({
            entityId: 7,
            attributes: [
                {
                    attribute: 'minecraft:block_break_speed',
                    base: 1,
                    modifiers: [{ id: BORROWED_BLOCK_MINING, amount: -1, operation: 'add_multiplied_total' }]
                }
            ]
        });
        expect(javaBreakSpeedOf(7, false).attributes[0]?.modifiers).toEqual([]);
    });
});

describe('javaCrackBreakerOf', () => {
    it('gives every block a negative breaker, which no entity is, the same each time', () => {
        const blocks = [
            [0, 0, 0],
            [1, -60, -2],
            [-30_000_000, 319, 30_000_000]
        ] as const;
        for (const [x, y, z] of blocks) {
            expect(javaCrackBreakerOf(x, y, z)).toBeLessThan(0);
            expect(javaCrackBreakerOf(x, y, z)).toBe(javaCrackBreakerOf(x, y, z));
        }
        expect(javaCrackBreakerOf(1, -60, -2)).not.toBe(javaCrackBreakerOf(1, -60, -3));
    });
});

describe('javaStabIntentOf', () => {
    it('decodes a stab, and no other status', () => {
        expect(javaStabIntentOf(PlayerActionStatus.Stab)).toEqual({ kind: 'stab' });
        expect(javaStabIntentOf(PlayerActionStatus.ReleaseUseItem)).toBeUndefined();
    });
});
