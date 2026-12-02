import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/** The player rows its boat. A player steering no boat changes nothing. */
export default class PaddleBoatHandler implements IntentHandler<'paddleBoat'> {
    public static readonly Kind = 'paddleBoat';

    /** Sets the paddles of the boat the player steers. */
    public handle({ left, right }: Intent<'paddleBoat'>, { session }: InputContext): undefined {
        session.getWorld().dataEntities().runtime.paddle(Number(session.runtimeId), left, right);
    }
}
