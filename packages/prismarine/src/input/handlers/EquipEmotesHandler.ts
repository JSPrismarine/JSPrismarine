import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player equipped emotes.
 *
 * Other clients need an emote piece's uuid to download it before they can draw a player playing
 * it, and Bedrock Dedicated Server tells them of each piece once for the whole server. So the
 * server records the list and tells every other player, wherever they are, of only the pieces no
 * player equipped before. A list that names none sends nothing, and a player who comes into view
 * or joins later is not told of the pieces already announced. The sender is never told of its
 * own list.
 * @bdsSee emote-lists
 */
export default class EquipEmotesHandler implements IntentHandler<'equipEmotes'> {
    public static readonly Kind = 'equipEmotes';

    /** Records the emotes and shows every other player the ones the server had not announced. */
    public handle({ emotes }: Intent<'equipEmotes'>, { session, log, services, step }: InputContext): undefined {
        const announced = services.sessions.announceEmotes(emotes);
        log.debug(`${session.identity.name} equipped ${emotes.length} emotes, ${announced.length} new`);
        if (announced.length === 0) return;

        for (const other of services.sessions.getSessions()) {
            if (other === session) continue;
            step.output(other.presenter.showEquippedEmotes(session.runtimeId, announced));
        }
    }
}
