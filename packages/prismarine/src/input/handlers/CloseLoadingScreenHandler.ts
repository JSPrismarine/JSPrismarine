import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The client closed a world change's loading screen. The id is checked off against the
 * session's open screens, and the id of a pending `PlayerSession.changeWorld` finishes that
 * change. A screen the session never opened, or one that is not the pending change's, is logged
 * as such at debug and otherwise ignored.
 */
export default class CloseLoadingScreenHandler implements IntentHandler<'closeLoadingScreen'> {
    public static readonly Kind = 'closeLoadingScreen';

    /**
     * Closes the screen and finishes the pending change when it is its. The change ends in this
     * input's unit: the arrival's sends are queued, then the advancement hook runs, and a held
     * change is filed as a message for the next input step rather than started here.
     */
    public handle({ id }: Intent<'closeLoadingScreen'>, { session, log }: InputContext): undefined {
        const pending = session.pendingDimensionChange();
        const known = !session.endLoadingScreen(id)
            ? ', which this session never opened'
            : pending !== undefined && pending.loadingScreenId !== id
              ? `, not screen ${pending.loadingScreenId} of the pending dimension change`
              : '';
        log.debug(`${session.identity.name} closed loading screen ${id}${known}`);
        session.completeDimensionChange(id);
    }
}
