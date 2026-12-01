import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/** The player started or stopped gliding on an elytra. */
export default class SetGlidingHandler implements IntentHandler<'setGliding'> {
    public static readonly Kind = 'setGliding';

    /**
     * Sets the glide through the session, which starts one only where Java's
     * `Player.tryToStartFallFlying` would and sends a client whose start it refused its own state
     * again.
     */
    public handle({ gliding }: Intent<'setGliding'>, { session, step }: InputContext): undefined {
        step.output(session.setGliding(gliding));
    }
}
