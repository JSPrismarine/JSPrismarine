import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player let go of jump on the mount it steers. A saddled horse plays its jump; the leap is
 * the client's, which moves the mount it steers. A player steering nothing changes nothing.
 */
export default class StartRidingJumpHandler implements IntentHandler<'startRidingJump'> {
    public static readonly Kind = 'startRidingJump';

    /** Starts the mount's jump. */
    public handle({ strength }: Intent<'startRidingJump'>, { session }: InputContext): undefined {
        session.getWorld().dataEntities().runtime.startRidingJump(Number(session.runtimeId), strength);
    }
}
