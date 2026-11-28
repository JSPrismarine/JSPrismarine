import { describe, expect, it } from 'vitest';

import type { HandlerServices } from '../../player/context/HandlerContext';
import type PlayerSession from '../../player/PlayerSession';
import type { CommandOutcome, SessionPresenter } from '../../player/presenter/SessionPresenter';
import { inputContext } from '../../testing/handlerContext.test.helper';
import { stub } from '../../testing/stub.test.helper';
import type { Intent } from '../Intent';
import RunCommandHandler from './RunCommandHandler';

const REQUEST = { uuid: '00112233-4455-6677-8899-aabbccddeeff', requestId: 'request-7', playerEntityId: 42n };

/**
 * Runs the handler on one intent, with a command manager whose dispatch answers `ran`, on a server
 * whose `xbox-achievements` is `achievements`.
 */
const run = async (intent: Intent<'runCommand'>, ran = true, achievements = false) => {
    const dispatched: string[] = [];
    const senders: unknown[] = [];
    const answered: CommandOutcome[] = [];
    const session = stub<PlayerSession>({
        presenter: stub<SessionPresenter>({ showCommandOutcome: async (outcome) => void answered.push(outcome) })
    });
    const { context, outputs, settled } = inputContext(session, {
        config: { getXboxAchievements: () => achievements },
        services: {
            commands: stub<HandlerServices['commands']>({
                runCommand: (sender, target, input) => {
                    senders.push(sender, target);
                    dispatched.push(input ?? '');
                    return { ran, settled: Promise.resolve() };
                }
            })
        }
    });

    const returned = new RunCommandHandler().handle(intent, context);
    const handed = { returned, outputs: outputs.length, answered: answered.length };
    await settled();
    return { session, dispatched, senders, answered, handed };
};

describe('RunCommandHandler', () => {
    it('dispatches the command line with the player as both sender and target', async () => {
        const { session, dispatched, senders, answered, handed } = await run({
            kind: 'runCommand',
            command: '/gamerule showcoordinates true'
        });

        // The command runs in the handler, which hands the step what it started.
        expect(handed).toEqual({ returned: undefined, outputs: 1, answered: 0 });
        expect(dispatched).toEqual(['/gamerule showcoordinates true']);
        expect(senders).toEqual([session, session]);
        // A line the client did not number waits on no answer.
        expect(answered).toEqual([]);
    });

    it('answers a numbered request once the command ran, handing the step the answer', async () => {
        const { answered, handed } = await run(
            { kind: 'runCommand', command: '/say hi', request: REQUEST },
            true,
            true
        );

        expect(handed).toEqual({ returned: undefined, outputs: 2, answered: 1 });
        expect(answered).toEqual([{ request: REQUEST, line: '/say hi', ran: true, achievements: true }]);
    });

    it('answers a numbered request whose command did not run', async () => {
        const { answered } = await run({ kind: 'runCommand', command: '/nope', request: REQUEST }, false);

        expect(answered).toEqual([{ request: REQUEST, line: '/nope', ran: false, achievements: false }]);
    });
});
