import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * A player changing its skin mid-session.
 *
 * The skin is stored on the player and on the player's list entry, so the player list shows it
 * to anyone who joins later, and every other player in play is shown it now through its
 * presenter. A change naming another player's UUID is dropped, since honoring it would let one
 * client redress another.
 */
export default class ChangeSkinHandler implements IntentHandler<'changeSkin'> {
    public static readonly Kind = 'changeSkin';

    /** Stores the new skin on the player and shows it to every other player. */
    public handle(
        { uuid, skin, skinName, previousSkinName }: Intent<'changeSkin'>,
        { session, log, services, step }: InputContext
    ): undefined {
        const { identity } = session;
        if (uuid !== identity.uuid) {
            log.debug(`Dropped skin change from §b${identity.name}§r for another player's UUID ${uuid}`);
            return;
        }

        // The skin other clients are shown, which the store player's actor reads.
        session.getPlayer().skin = skin;

        // The entry the session manager sends to whoever joins later was built at login.
        const playerList = services.sessions.getPlayerList();
        const entry = playerList.get(identity.uuid);
        if (entry !== undefined) playerList.set(identity.uuid, { ...entry, skin });

        // Only clients in play. One still in the resource pack exchange is online already, and a
        // retail client handed a game packet then drops with `InitialConnection-90`; it learns
        // the skin from the player list entry once it gets to play.
        const others = services.sessions
            .getSessions()
            .filter((other) => other.runtimeId !== session.runtimeId && other.getConnection().phase === 'play');
        for (const other of others) step.output(other.presenter.showSkin({ uuid, skin, skinName, previousSkinName }));

        log.debug(`§b${identity.name}§r changed skin to §b${skin.getId()}§r, shown to ${others.length} player(s)`);
    }
}
