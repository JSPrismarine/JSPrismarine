import type { IntentHandler } from '../IntentHandler';

/** The client finished a tick, which the server times its movement checks by. */
export default class ClientTickEndHandler implements IntentHandler<'clientTickEnd'> {
    public static readonly Kind = 'clientTickEnd';

    /** Accepts the tick end; the movement checks it times are not in place yet. */
    public handle(): undefined {
        return undefined;
    }
}
