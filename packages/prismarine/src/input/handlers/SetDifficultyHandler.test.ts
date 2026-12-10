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
import SetDifficultyHandler from './SetDifficultyHandler';

/** A sender with `permissions` beside another player, both recording the difficulty they are shown. */
const setup = (permissions: string[]) => {
    const set: Difficulty[] = [];
    const shown: { player: string; difficulty: Difficulty }[] = [];
    const viewer = (player: string) => ({
        showDifficulty: async (difficulty: Difficulty) => void shown.push({ player, difficulty })
    });
    const session = stub<PlayerSession>({
        identity: STEVE,
        isOp: () => false,
        hasPermission: (node) => permissions.includes(node),
        presenter: stub<PlayerSession['presenter']>(viewer('sender'))
    });
    const other = stub<PlayerSession>({ presenter: stub<PlayerSession['presenter']>(viewer('other')) });
    const logged: string[] = [];
    const { context, outputs, settled } = inputContext(session, {
        log: stub<HandlerLog>({ debug: (...message) => void logged.push(String(message[0] ?? '')) }),
        config: {
            getDifficulty: () => Difficulty.NORMAL,
            setDifficulty: (difficulty) => void set.push(difficulty),
            isDifficultyLocked: () => false
        },
        services: {
            permissions: stub<PermissionManager>({ can: canExecute }),
            sessions: stub<SessionManager>({ getSessions: () => [session, other] })
        }
    });
    return { set, shown, logged, context, outputs, settled };
};

describe('SetDifficultyHandler', () => {
    it('sets the difficulty for a player who may run the difficulty command, and shows it to everyone', async () => {
        const { set, shown, context, outputs, settled } = setup(['minecraft.command.difficulty']);

        new SetDifficultyHandler().handle({ kind: 'setDifficulty', difficulty: Difficulty.HARD }, context);
        // Written in the input's own unit; only the sends are left to wait on.
        expect(set).toEqual([Difficulty.HARD]);
        expect(outputs).toHaveLength(1);
        await settled();

        expect(shown).toEqual([
            { player: 'sender', difficulty: Difficulty.HARD },
            { player: 'other', difficulty: Difficulty.HARD }
        ]);
    });

    it("shows a player who may not the server's own difficulty back", async () => {
        const { set, shown, logged, context, settled } = setup([]);

        new SetDifficultyHandler().handle({ kind: 'setDifficulty', difficulty: Difficulty.HARD }, context);
        await settled();

        expect(set).toEqual([]);
        expect(logged).toEqual(['Steve asked for difficulty 3, which they may not set']);
        expect(shown).toEqual([{ player: 'sender', difficulty: Difficulty.NORMAL }]);
    });

    it('refuses a value that is not a difficulty', async () => {
        const { set, shown, context, settled } = setup(['minecraft.command.difficulty']);

        new SetDifficultyHandler().handle({ kind: 'setDifficulty', difficulty: Difficulty.UNKNOWN }, context);
        await settled();

        expect(set).toEqual([]);
        expect(shown).toEqual([{ player: 'sender', difficulty: Difficulty.NORMAL }]);
    });
});
