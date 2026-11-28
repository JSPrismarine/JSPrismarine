import { selectAdvancementsTab } from '../../advancement/shown';
import type { SessionContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player's advancements screen opened a tab.
 *
 * The server keeps the tab, a root that has a display or none, and tells the client when that
 * changed it, as vanilla does.
 * @javaSee ServerGamePacketListenerImpl.handleSeenAdvancements
 */
export default class SelectAdvancementsTabHandler implements IntentHandler<'selectAdvancementsTab'> {
    public static readonly Kind = 'selectAdvancementsTab';

    /** Keeps the tab, and shows it when it changed. */
    public async handle({ tab }: Intent<'selectAdvancementsTab'>, { session }: SessionContext): Promise<void> {
        const selected = selectAdvancementsTab(session.keyed(), tab);
        if (selected !== undefined) await session.presenter.showAdvancementsTab(selected.tab);
    }
}
