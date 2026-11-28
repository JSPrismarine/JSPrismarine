import type { SessionContext } from '../../player/context/HandlerContext';
import { shownStatistics } from '../../player/statistics';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player opened its statistics screen, which waits for the statistics to show.
 *
 * Vanilla sends only the statistics that changed since it last sent them; this sends every
 * total, which the screen shows the same way.
 * @javaSee ServerStatsCounter.sendStats
 */
export default class RequestStatisticsHandler implements IntentHandler<'requestStatistics'> {
    public static readonly Kind = 'requestStatistics';

    /** Shows the asking player its statistics. */
    public async handle(_intent: Intent<'requestStatistics'>, { session }: SessionContext): Promise<void> {
        await session.presenter.showStatistics(shownStatistics(session.keyed()));
    }
}
