import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * A player changing which parts of its skin show: its cape, jacket, sleeves, trouser legs and
 * hat. The parts are kept on the player and shown to every client that tracks it, its own
 * included, whose own model wears them.
 */
export default class SetSkinPartsHandler implements IntentHandler<'setSkinParts'> {
    public static readonly Kind = 'setSkinParts';

    /** Stores the parts and shows them to the players tracking the player. */
    public handle({ parts }: Intent<'setSkinParts'>, { session }: InputContext): undefined {
        if (!session.hasPlayer()) return;
        session.getPlayer().javaSkinParts = parts;
        const { runtimeId } = session;
        for (const viewer of session.getWorld().getViewers()) {
            if (viewer.tracks(runtimeId)) session.released(viewer.presenter.showSkinParts(runtimeId, parts));
        }
    }
}
