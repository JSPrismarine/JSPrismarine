import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player asked to get out of bed, with the button its sleep screen shows. It gets up the way
 * morning wakes it, its screen staying dark a moment longer, and the count of sleepers is told
 * again.
 * @javaSee ServerGamePacketListenerImpl.handlePlayerCommand
 */
export default class LeaveBedHandler implements IntentHandler<'leaveBed'> {
    public static readonly Kind = 'leaveBed';

    /** Wakes the player in its world, if it lies in a bed. */
    public handle(_intent: Intent<'leaveBed'>, { session }: InputContext): undefined {
        session.getWorld().getSleep().wake(session, false, true);
    }
}
