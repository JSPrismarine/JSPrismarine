import { Difficulty } from '@jsprismarine/minecraft';
import { describe, expect, it } from 'vitest';

import type { HandlerLog } from '../../player/context/HandlerContext';
import type { PermissionManager } from '../../permission/PermissionManager';
import { canExecute } from '../../permission/PermissionManager';
import type SessionManager from '../../SessionManager';
import type PlayerSession from '../../player/PlayerSession';
import { inputContext } from '../../testing/handlerContext.test.helper';
import { STEVE } from '../../testing/sessionIdentity.test.helper';
import { stub } from '../../testing/stub.test.helper';
import LockDifficultyHandler from './LockDifficultyHandler';
import SetDifficultyHandler from './SetDifficultyHandler';

/** A sender with `permissions` beside another player, over a config that keeps its lock. */
const setup = (permissions: string[]) => {
    let locked = false;
    let difficulty = Difficulty.NORMAL;
    const shown: { player: string; difficulty: Difficulty; locked: boolean }[] = [];
    const viewer = (player: string) => ({
        showDifficulty: async (difficulty: Difficulty, locked: boolean) =>
            void shown.push({ player, difficulty, locked })
    });
    const session = stub<PlayerSession>({
        identity: STEVE,
        isOp: () => false,
        hasPermission: (node) => permissions.includes(node),
        presenter: stub<PlayerSession['presenter']>(viewer('sender'))
    });
    const other = stub<PlayerSession>({ presenter: stub<PlayerSession['presenter']>(viewer('other')) });
    const logged: string[] = [];
    const { context, settled } = inputContext(session, {
        log: stub<HandlerLog>({ debug: (...message) => void logged.push(String(message[0] ?? '')) }),
        config: {
            getDifficulty: () => difficulty,
            setDifficulty: (to) => void (difficulty = to),
            isDifficultyLocked: () => locked,
            setDifficultyLocked: async (to) => void (locked = to)
        },
        services: {
            permissions: stub<PermissionManager>({ can: canExecute }),
            sessions: stub<SessionManager>({ getSessions: () => [session, other] })
        }
    });
    return { isLocked: () => locked, shown, logged, context, settled };
};

describe('LockDifficultyHandler', () => {
    it('locks the difficulty for a player who may run the difficulty command, and shows everyone the lock', async () => {
        const { isLocked, shown, context, settled } = setup(['minecraft.command.difficulty']);

        new LockDifficultyHandler().handle({ kind: 'lockDifficulty', locked: true }, context);
        // Set in the input's own unit; only the write and the sends are left to wait on.
        expect(isLocked()).toBe(true);
        await settled();

        expect(shown).toEqual([
            { player: 'sender', difficulty: Difficulty.NORMAL, locked: true },
            { player: 'other', difficulty: Difficulty.NORMAL, locked: true }
        ]);
    });

    it('drops the request of a player who may not, with no answer', async () => {
        const { isLocked, shown, logged, context, settled } = setup([]);

        new LockDifficultyHandler().handle({ kind: 'lockDifficulty', locked: true }, context);
        await settled();

        expect(isLocked()).toBe(false);
        expect(shown).toEqual([]);
        expect(logged).toEqual(['Steve asked to lock the difficulty, which they may not do']);
    });

    it('keeps a locked difficulty from the options screen', async () => {
        const { shown, context, settled } = setup(['minecraft.command.difficulty']);
        new LockDifficultyHandler().handle({ kind: 'lockDifficulty', locked: true }, context);
        await settled();
        shown.length = 0;

        new SetDifficultyHandler().handle({ kind: 'setDifficulty', difficulty: Difficulty.HARD }, context);
        await settled();

        expect(shown).toEqual([{ player: 'sender', difficulty: Difficulty.NORMAL, locked: true }]);
    });
});
