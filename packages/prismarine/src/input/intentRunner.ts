/**
 * Runs intents for a session, whatever produced them: a Java client's packet, or the server on a
 * player's behalf, such as the break of a block whose time is up.
 * ([ADR 0027](../../../../docs/adr/0027-player-inputs-are-decoded-into-intents.md)).
 */
import type Server from '../Server';
import { HandlerContexts } from '../player/context/handlerContexts';
import type PlayerSession from '../player/PlayerSession';
import type { Intent, IntentKind } from './Intent';
import { laneOfIntents } from './Intent';
import type { InputQueue } from './InputQueue';

/** Runs one intent for a session, settling once it was applied. */
export type IntentRunner = (session: PlayerSession, intent: Intent<IntentKind>) => Promise<void>;

/**
 * The runner of a server's intents. An input-lane intent is held under the session's connection,
 * as the client's own inputs are, so it applies in the next input step behind every input the
 * client sent first; any other runs at once. An intent whose player has left by the time it
 * would apply, such as one held just before its client disconnected, is dropped.
 * @param server - The server, whose intent handlers run.
 * @param inputs - The input queue the session's inputs are held in.
 * @param report - Where a failed output goes.
 */
export const intentRunnerOf = (server: Server, inputs: InputQueue, report: (error: unknown) => void): IntentRunner => {
    const contexts = HandlerContexts.of(server);
    // Read when an intent arrives, as the dispatcher reads its handlers, not when the runner is made.
    const intents = () => server.getPacketHandlerRegistry().getIntentHandlers();
    return (session, intent) => {
        if (laneOfIntents([intent.kind]) === 'input') {
            return inputs.hold(session.getConnection(), () => {
                // The leave is not held behind the inputs, so it can come between the hold and the step.
                if (!session.hasPlayer()) return;
                void contexts.runInput(
                    {
                        lane: 'input',
                        phases: ['play'],
                        handle: (value: typeof intent, context) => {
                            const result = intents().handle(value, context);
                            if (result instanceof Promise) context.step.output(result);
                        }
                    },
                    intent,
                    session,
                    report
                );
            });
        }
        return contexts.run(
            {
                lane: 'read',
                phases: ['play'],
                handle: async (value: typeof intent, context) => void (await intents().handle(value, context))
            },
            intent,
            session
        );
    };
};
