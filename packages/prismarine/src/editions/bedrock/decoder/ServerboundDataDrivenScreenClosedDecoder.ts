import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';
import type ServerboundDataDrivenScreenClosedPacket from '@jsprismarine/protocol/bedrock/packet/ServerboundDataDrivenScreenClosedPacket';

import type { Intent } from '../../../input/Intent';
import type { DecodeView } from './DecodeView';
import type { PacketDecoder } from './PacketDecoder';

/** A client's report that a data-driven screen closed, as `closeScreen`. */
export default class ServerboundDataDrivenScreenClosedDecoder implements PacketDecoder<
    ServerboundDataDrivenScreenClosedPacket,
    'closeScreen'
> {
    public static readonly PacketName = 'ServerboundDataDrivenScreenClosedPacket';
    public readonly phases = ['play'] as const;
    public readonly intents = ['closeScreen'] as const;

    /** Decodes the screen and the reason it closed. */
    public decode(
        packet: ServerboundDataDrivenScreenClosedPacket,
        _view: DecodeView
    ): readonly Intent<'closeScreen'>[] {
        const data = packet.getPacketData();
        if (data === null) throw new PrismarineNetworkErrors.ServerboundDataDrivenScreenClosedNotDecoded();
        return [{ kind: 'closeScreen', formId: data.formId, reason: data.closeReason }];
    }
}
