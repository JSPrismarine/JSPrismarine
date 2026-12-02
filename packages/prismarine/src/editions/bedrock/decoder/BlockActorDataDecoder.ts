import type { NBTTagCompound } from '@jsprismarine/nbt';
import type BlockActorDataPacket from '@jsprismarine/protocol/bedrock/packet/BlockActorDataPacket';

import type { Intent } from '../../../input/Intent';
import type { DecodeView } from './DecodeView';
import type { PacketDecoder } from './PacketDecoder';

/** The block entities a client sends its edits of, a sign's and a hanging sign's. */
const SIGN_IDS: ReadonlySet<string> = new Set(['Sign', 'HangingSign']);

/** The text a client wrote on one face of a sign. */
const faceText = (face: NBTTagCompound | null): string => face?.getString('Text', '') ?? '';

/**
 * A block entity a client changed, which a Bedrock client sends as the whole compound when a
 * player finishes writing a sign.
 *
 * Only the text of both faces is taken from it: the rest of what the compound says, its colors,
 * its glow and its wax, is the server's, as Java's client sends the lines alone. A compound for
 * any other block entity is dropped at verbose level.
 */
export default class BlockActorDataDecoder implements PacketDecoder<BlockActorDataPacket, 'editSign'> {
    public static readonly PacketName = 'BlockActorDataPacket';
    public readonly phases = ['play'] as const;
    public readonly intents = ['editSign'] as const;

    /** Decodes a sign's text into an edit of both faces, or nothing for any other compound. */
    public decode(packet: BlockActorDataPacket, view: DecodeView): readonly Intent<'editSign'>[] {
        const data = packet.getPacketData();
        if (data === null) return [];
        const { blockPosition, actorDataTags } = data;
        const id = actorDataTags.getString('id', '');
        if (!SIGN_IDS.has(id)) {
            view.log.verbose(`Dropped ${id || 'a'} block actor data from ${view.name}: only a sign takes edits`);
            return [];
        }

        return [
            {
                kind: 'editSign',
                position: { x: blockPosition.x, y: blockPosition.y, z: blockPosition.z },
                front: faceText(actorDataTags.getCompound('FrontText', false)),
                back: faceText(actorDataTags.getCompound('BackText', false))
            }
        ];
    }
}
