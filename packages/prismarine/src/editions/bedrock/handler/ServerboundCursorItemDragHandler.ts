import type ServerboundCursorItemDragPacket from '@jsprismarine/protocol/bedrock/packet/ServerboundCursorItemDragPacket';
import type { SessionContext } from '../../../player/context/HandlerContext';
import type { ConnectionLaneHandler } from '../../../player/context/SessionHandler';

/**
 * The start or end of a cursor split-drag across inventory slots.
 *
 * The packet only marks the drag's ends: the item moves themselves arrive as item stack requests,
 * so the server has no state to change and logs the marker at debug level.
 *
 * It is a handler rather than a decoder ([ADR 0027](../../../../../../docs/adr/0027-player-inputs-are-decoded-into-intents.md))
 * because it means no intent: a decoder must declare one, and the drag's game effect is already
 * the `moveStacks` intent the stack requests decode into.
 */
export default class ServerboundCursorItemDragHandler implements ConnectionLaneHandler<ServerboundCursorItemDragPacket> {
    public static PacketName = 'ServerboundCursorItemDragPacket';
    public readonly phases = ['play'] as const;
    public readonly lane = 'connection';

    /** Logs which end of the drag the client reports. */
    public handle(packet: ServerboundCursorItemDragPacket, { session, log }: SessionContext): void {
        log.debug(`${session.identity.name} reports cursor drag state ${packet.state}`);
    }
}
