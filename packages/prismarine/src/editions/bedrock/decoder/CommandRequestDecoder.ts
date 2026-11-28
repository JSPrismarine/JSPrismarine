import type { CommandRequestPacket } from '@jsprismarine/protocol';
import CommandOriginType from '@jsprismarine/protocol/bedrock/wire/structures/CommandOriginType';
import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';

import type { Intent } from '../../../input/Intent';
import type { DecodeView } from './DecodeView';
import type { PacketDecoder } from './PacketDecoder';

/**
 * A slash command a client typed.
 *
 * A client's own commands carry the `Player` origin. The other origins name a command block, an
 * automation client or the server itself, and a request claiming one of those is dropped, since
 * the command would otherwise run as the player. The origin's UUID, request id and player id go
 * with the line, so the answer names the request it answers.
 */
export default class CommandRequestDecoder implements PacketDecoder<CommandRequestPacket, 'runCommand'> {
    public static readonly PacketName = 'CommandRequestPacket';
    public readonly phases = ['play'] as const;
    public readonly intents = ['runCommand'] as const;

    /** Decodes the command line and the request it answers to, or drops another origin's. */
    public decode(packet: CommandRequestPacket, view: DecodeView): readonly Intent<'runCommand'>[] {
        const data = packet.getPacketData();
        if (data === null) throw new PrismarineNetworkErrors.CommandRequestNotDecoded();
        const origin = data.commandOriginData;
        if (origin.type !== CommandOriginType.Player) {
            view.log.debug(
                `Dropped a command request from ${view.name} with origin ${CommandOriginType[origin.type] ?? origin.type}; a client may only send the Player origin`
            );
            return [];
        }
        return [
            {
                kind: 'runCommand',
                command: data.commandName,
                request: {
                    uuid: origin.uuid.toString(),
                    requestId: origin.requestId,
                    playerEntityId: origin.uniqueEntityId
                }
            }
        ];
    }
}
