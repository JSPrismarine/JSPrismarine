import type { IntentHandler } from '../IntentHandler';

/**
 * The player's mount landed from its leap. Java's horses and camels do nothing about it, and
 * neither does the server.
 * @javaSee AbstractHorse.handleStopJump
 */
export default class StopRidingJumpHandler implements IntentHandler<'stopRidingJump'> {
    public static readonly Kind = 'stopRidingJump';

    /** Changes nothing. */
    public handle(): undefined {}
}
