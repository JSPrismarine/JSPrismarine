import type { NBTTagCompound } from '@jsprismarine/nbt';
import type BlockActorDataPacket from '@jsprismarine/protocol/bedrock/packet/BlockActorDataPacket';
import type { InputContext } from '../../../player/context/HandlerContext';
import type { InputLaneHandler } from '../../../player/context/SessionHandler';

/** The block entities a client sends its edits of, a sign's and a hanging sign's. */
const SIGN_IDS: ReadonlySet<string> = new Set(['Sign', 'HangingSign']);

/** The text a client wrote on one face of a sign. */
const faceText = (face: NBTTagCompound | null): string => face?.getString('Text', '') ?? '';

/**
 * A block entity a client changed, which a Bedrock client sends as the whole compound when a
 * player finishes writing a sign.
 *
 * Only the text of a sign is taken from it: the rest of what the compound says, its colors, its
 * glow and its wax, is the server's, as Java's client sends the lines alone. A compound for any
 * other block entity is dropped at verbose level.
 */
export default class BlockActorDataHandler implements InputLaneHandler<BlockActorDataPacket> {
    public static PacketName = 'BlockActorDataPacket';
    public readonly phases = ['play'] as const;
    // Writes the sign's record, which other players and the save read.
    public readonly lane = 'input';

    /** Hands a sign's text on as an edit, or drops a compound that is not a sign's. */
    public handle(packet: BlockActorDataPacket, context: InputContext): undefined {
        const { session, log, services } = context;
        const data = packet.getPacketData();
        if (data === null) return;
        const { blockPosition, actorDataTags } = data;
        const id = actorDataTags.getString('id', '');
        if (!SIGN_IDS.has(id)) {
            log.verbose(`Dropped ${id || 'a'} block actor data from ${session.identity.name}: only a sign takes edits`);
            return;
        }

        services.intents.handle(
            {
                kind: 'editSign',
                position: { x: blockPosition.x, y: blockPosition.y, z: blockPosition.z },
                front: faceText(actorDataTags.getCompound('FrontText', false)),
                back: faceText(actorDataTags.getCompound('BackText', false))
            },
            context
        );
    }
}
