import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';
import type ServerboundDataStorePacket from '@jsprismarine/protocol/bedrock/packet/ServerboundDataStorePacket';

import type { Intent } from '../../../input/Intent';
import type { DecodeView } from './DecodeView';
import type { PacketDecoder } from './PacketDecoder';

/** A client's write to a data-driven screen's data store, as `writeScreenData`. */
export default class ServerboundDataStoreDecoder implements PacketDecoder<
    ServerboundDataStorePacket,
    'writeScreenData'
> {
    public static readonly PacketName = 'ServerboundDataStorePacket';
    public readonly phases = ['play'] as const;
    public readonly intents = ['writeScreenData'] as const;

    /** Decodes the write as the client sent it; the handler checks it against the open screens. */
    public decode(packet: ServerboundDataStorePacket, _view: DecodeView): readonly Intent<'writeScreenData'>[] {
        const write = packet.getPacketData();
        if (write === null) throw new PrismarineNetworkErrors.ServerboundDataStoreNotDecoded();
        return [{ kind: 'writeScreenData', write }];
    }
}
