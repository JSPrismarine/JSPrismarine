import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player asked to get off what it rides. The vehicle lets it off where it sets riders down;
 * a player riding nothing changes nothing.
 */
export default class StopRidingHandler implements IntentHandler<'stopRiding'> {
    public static readonly Kind = 'stopRiding';

    /** Takes the player off its vehicle. */
    public handle(_intent: Intent<'stopRiding'>, { session }: InputContext): undefined {
        session.getWorld().dataEntities().runtime.leaveVehicle(Number(session.runtimeId));
    }
}
