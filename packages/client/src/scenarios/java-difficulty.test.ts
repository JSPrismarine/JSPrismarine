// @module-tag integration

/**
 * A Java Edition operator and the difficulty: the options screen changes it and locks it, a
 * locked difficulty refuses the options screen, and `/difficulty` still changes it.
 */
import { ChangeDifficulty, ChangeDifficultyServerbound, LockDifficulty } from '@jsprismarine/protocol/java/packet/play';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

/** Java's ids for easy and hard, which Bedrock's `Difficulty` numbers alike. */
const EASY = 1;
const HARD = 3;

describe('java-difficulty', () => {
    let loopback: LoopbackServer;
    let operator: JavaClient;
    let guest: JavaClient;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-difficulty',
            config: { 'java-enabled': true, 'java-port': 0, difficulty: 'normal' }
        });
        operator = await loopback.joinJava('Operator');
        guest = await loopback.joinJava('Guest');
        expect((await loopback.command('op Operator')).ran).toBe(true);
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    /** Waits for a packet the client is expected to receive, stepping the server meanwhile. */
    const untilReceived = async <T>(waiting: Promise<T>, failure: string): Promise<T> => {
        let received: { readonly value: T } | undefined;
        void waiting.then((value) => {
            received = { value };
        });
        await loopback.untilJava(() => received !== undefined, failure);
        return received!.value;
    };

    it('drops a lock from a player who may not run /difficulty', async () => {
        guest.send(LockDifficulty, { locked: true });
        await loopback.tick(5);

        expect(loopback.server.getConfig().isDifficultyLocked()).toBe(false);
    });

    it("shows every player the difficulty an operator's options screen picks, then its lock", async () => {
        const picked = guest.next(ChangeDifficulty, ({ difficulty }) => difficulty === HARD);
        operator.send(ChangeDifficultyServerbound, { difficulty: HARD });
        expect(await untilReceived(picked, 'the picked difficulty never came')).toEqual({
            difficulty: HARD,
            locked: false
        });

        const locked = guest.next(ChangeDifficulty, ({ locked }) => locked);
        operator.send(LockDifficulty, { locked: true });
        expect(await untilReceived(locked, 'the lock never came')).toEqual({ difficulty: HARD, locked: true });
    });

    it("refuses the options screen once the difficulty is locked, and shows the operator the server's back", async () => {
        const answer = operator.next(ChangeDifficulty);
        operator.send(ChangeDifficultyServerbound, { difficulty: EASY });

        expect(await untilReceived(answer, 'the refusal never came')).toEqual({ difficulty: HARD, locked: true });
        expect(loopback.server.getConfig().getDifficulty()).toBe(HARD);
    });

    it('still changes a locked difficulty through /difficulty', async () => {
        const changed = guest.next(ChangeDifficulty, ({ difficulty }) => difficulty === EASY);
        expect((await loopback.command('difficulty easy', 'java')).ran).toBe(true);

        expect(await untilReceived(changed, 'the commanded difficulty never came')).toEqual({
            difficulty: EASY,
            locked: true
        });
    });
});
