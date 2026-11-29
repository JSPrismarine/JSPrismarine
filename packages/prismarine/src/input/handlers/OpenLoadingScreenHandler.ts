import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The client opened a world change's loading screen. The session lets that change's arrival
 * columns go out, which the step waits for, and the opening is logged at debug.
 */
export default class OpenLoadingScreenHandler implements IntentHandler<'openLoadingScreen'> {
    public static readonly Kind = 'openLoadingScreen';

    /** Releases the arrival columns, marked released before they are sent, and logs the edge. */
    public handle({ id }: Intent<'openLoadingScreen'>, { session, log, step }: InputContext): undefined {
        step.output(
            session
                .releaseArrivalChunks(id)
                .then((released) =>
                    log.debug(
                        `${session.identity.name} opened loading screen ${id}${released ? '; sending its arrival columns' : ''}`
                    )
                )
        );
    }
}
