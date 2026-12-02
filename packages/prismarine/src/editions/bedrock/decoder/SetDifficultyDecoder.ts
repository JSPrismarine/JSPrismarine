import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';
import type SetDifficultyPacket from '@jsprismarine/protocol/bedrock/packet/SetDifficultyPacket';

import type { Intent } from '../../../input/Intent';
import type { DecodeView } from './DecodeView';
import type { PacketDecoder } from './PacketDecoder';

/** The difficulty a client picked in its settings menu, as it came; the handler decides whether it may. */
export default class SetDifficultyDecoder implements PacketDecoder<SetDifficultyPacket, 'setDifficulty'> {
    public static readonly PacketName = 'SetDifficultyPacket';
    public readonly phases = ['play'] as const;
    public readonly intents = ['setDifficulty'] as const;

    /** Decodes the requested difficulty. */
    public decode(packet: SetDifficultyPacket, _view: DecodeView): readonly Intent<'setDifficulty'>[] {
        const data = packet.getPacketData();
        if (data === null) throw new PrismarineNetworkErrors.SetDifficultyNotDecoded();
        return [{ kind: 'setDifficulty', difficulty: data.difficulty }];
    }
}
