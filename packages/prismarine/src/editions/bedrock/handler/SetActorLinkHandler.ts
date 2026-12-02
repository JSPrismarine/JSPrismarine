import type SetActorLinkPacket from '@jsprismarine/protocol/bedrock/packet/SetActorLinkPacket';
import type { SessionContext } from '../../../player/context/HandlerContext';
import type { ConnectionLaneHandler } from '../../../player/context/SessionHandler';

/**
 * A riding link a client reports when its player mounts or dismounts something.
 *
 * The link must have the sender at one end: this server numbers an entity once, so the unique
 * ids in the link are runtime ids, and one of them has to be the player's own. A link between
 * two other actors is dropped. An accepted link is recorded at debug level and dropped as well:
 * the server decides who rides what, from a click on the vehicle and the `stopRiding` intent, and
 * sends every client the links that follow.
 */
export default class SetActorLinkHandler implements ConnectionLaneHandler<SetActorLinkPacket> {
    public static PacketName = 'SetActorLinkPacket';
    public readonly phases = ['play'] as const;
    public readonly lane = 'connection';

    /** Logs the two actors and the link type when the sender is one of them. */
    public handle(packet: SetActorLinkPacket, { session, log }: SessionContext): void {
        const { targetA, targetB, type } = packet.link;
        const self = session.runtimeId;

        if (targetA !== self && targetB !== self) {
            log.verbose(
                `Dropped actor link type ${type} from ${session.identity.name}: it joins ${targetA} and ${targetB}, neither of them the sender`
            );
            return;
        }

        log.debug(
            `${session.identity.name} reported actor link type ${type} between ${targetA} and ${targetB}, which the server decides`
        );
    }
}
