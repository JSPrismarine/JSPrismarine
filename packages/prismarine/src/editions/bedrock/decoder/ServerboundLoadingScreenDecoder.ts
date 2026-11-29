import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';
import type ServerboundLoadingScreenPacket from '@jsprismarine/protocol/bedrock/packet/ServerboundLoadingScreenPacket';
import { ServerboundLoadingScreenPacketType } from '@jsprismarine/protocol/bedrock/packet/ServerboundLoadingScreenPacket';

import type { Intent } from '../../../input/Intent';
import type { DecodeView } from './DecodeView';
import type { PacketDecoder } from './PacketDecoder';

/**
 * The client reporting a loading screen edge.
 *
 * A world change's screen carries the id the server put in its `ChangeDimensionPacket`, and its
 * opening and closing decode into the intents that release the arrival and finish the change.
 * The join screen carries no id and an unknown edge means nothing, so both are logged at debug
 * and dropped.
 */
export default class ServerboundLoadingScreenDecoder implements PacketDecoder<
    ServerboundLoadingScreenPacket,
    'openLoadingScreen' | 'closeLoadingScreen'
> {
    public static readonly PacketName = 'ServerboundLoadingScreenPacket';
    public readonly phases = ['play'] as const;
    public readonly intents = ['openLoadingScreen', 'closeLoadingScreen'] as const;

    /** Decodes a screen with an id that opened or closed, and drops anything else. */
    public decode(
        packet: ServerboundLoadingScreenPacket,
        view: DecodeView
    ): readonly Intent<'openLoadingScreen' | 'closeLoadingScreen'>[] {
        const data = packet.getPacketData();
        if (data === null) throw new PrismarineNetworkErrors.LoadingScreenNotDecoded();
        const { loadingScreenType: type, loadingScreenId: id } = data;
        const opened = type === ServerboundLoadingScreenPacketType.StartLoadingScreen;
        const closed = type === ServerboundLoadingScreenPacketType.EndLoadingScreen;

        if (id !== null && opened) return [{ kind: 'openLoadingScreen', id }];
        if (id !== null && closed) return [{ kind: 'closeLoadingScreen', id }];

        const edge = opened ? 'opened' : closed ? 'closed' : `sent type ${type} for`;
        const screen = id === null ? 'the join loading screen' : `loading screen ${id}`;
        view.log.debug(`${view.name} ${edge} ${screen}`);
        return [];
    }
}
