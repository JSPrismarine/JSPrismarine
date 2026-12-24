import NetworkPacket from '../../NetworkPacket';
import { PacketIdentifier } from '../PacketIdentifier';
import { playerAuthInputPacket } from '../wire/definitions/playerAuthInput';
import { layoutAt } from '../../wire/WireLayout';

import type NetworkBinaryStream from '../../NetworkBinaryStream';
import type { PlayerAuthInput } from '../wire/structures/PlayerAuthInput';

/**
 * The client input packet sent for every movement tick.
 *
 * It carries the client's predicted position, movement and interaction flags, plus optional
 * block actions, item use, inventory requests, and vehicle input. The server's handlers
 * interpret the decoded input; this packet class only reads and writes the Protocol data.
 * The wire layout lives in the declarative definition, which this class walks at the protocol
 * version stamped on it.
 * @see https://mojang.github.io/bedrock-protocol-docs/1.26.60/packets/player-auth-input-packet/
 */
export default class PlayerAuthInputPacket extends NetworkPacket<PlayerAuthInput> {
    /** The name this packet's wire id is listed under. */
    public getName(): string {
        return 'PlayerAuthInputPacket';
    }

    public get id(): number {
        return PacketIdentifier.PLAYER_AUTH_INPUT;
    }

    protected serializePayload(stream: NetworkBinaryStream, data: PlayerAuthInput): void {
        layoutAt(playerAuthInputPacket, this.codecProtocol).encode(stream, data);
    }

    protected deserializePayload(stream: NetworkBinaryStream): PlayerAuthInput {
        return layoutAt(playerAuthInputPacket, this.codecProtocol).decode(stream);
    }
}
