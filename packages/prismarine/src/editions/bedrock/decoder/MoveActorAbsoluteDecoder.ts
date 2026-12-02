import type MoveActorAbsolutePacket from '@jsprismarine/protocol/bedrock/packet/MoveActorAbsolutePacket';

import type { Intent } from '../../../input/Intent';
import type { DecodeView } from './DecodeView';
import type { PacketDecoder } from './PacketDecoder';

/**
 * Where a client moved an actor it moves itself, which is the vehicle its player steers: a boat,
 * a horse or a saddled pig steered with its stick. The actor has to be one the client has been
 * shown; whether its player steers it is the world's to say, so the intent handler checks that.
 */
export default class MoveActorAbsoluteDecoder implements PacketDecoder<MoveActorAbsolutePacket, 'moveVehicle'> {
    public static readonly PacketName = 'MoveActorAbsolutePacket';
    public readonly phases = ['play'] as const;
    public readonly intents = ['moveVehicle'] as const;

    /** Decodes one vehicle move. */
    public decode(packet: MoveActorAbsolutePacket, view: DecodeView): readonly Intent<'moveVehicle'>[] {
        if (packet.runtimeEntityId === view.runtimeId || !view.tracks(packet.runtimeEntityId)) {
            view.log.debug(
                `Dropped a move of actor ${packet.runtimeEntityId} from ${view.name}: not one it has been shown`
            );
            return [];
        }
        const { position } = packet;
        return [
            {
                kind: 'moveVehicle',
                position: { x: position.getX(), y: position.getY(), z: position.getZ() },
                yaw: packet.yaw,
                pitch: packet.pitch,
                onGround: (packet.flags & ON_GROUND) !== 0
            }
        ];
    }
}

/** The flag bit of a move that ends on the ground. */
const ON_GROUND = 0x01;
