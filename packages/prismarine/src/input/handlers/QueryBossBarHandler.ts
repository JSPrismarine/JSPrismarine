import { BossBar } from '../../player/BossBar';
import type { SessionContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player asked about a boss bar it has on screen.
 *
 * The answer replays the named bar for the asking player, and a query about a bar the player is
 * not subscribed to goes unanswered.
 */
export default class QueryBossBarHandler implements IntentHandler<'queryBossBar'> {
    public static readonly Kind = 'queryBossBar';

    /** Replays the queried bar to the asking player. */
    public async handle({ bar }: Intent<'queryBossBar'>, { session }: SessionContext): Promise<void> {
        await BossBar.answerQuery(session, bar);
    }
}
