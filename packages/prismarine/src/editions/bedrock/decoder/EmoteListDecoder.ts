import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';
import type EmoteListPacket from '@jsprismarine/protocol/bedrock/packet/EmoteListPacket';

import type { Intent } from '../../../input/Intent';
import type { DecodeView } from './DecodeView';
import type { PacketDecoder } from './PacketDecoder';

/**
 * The most emote pieces a list may name. Bedrock Dedicated Server drops a longer list whole,
 * counting repeated ids, and tells nobody of the ids in it.
 * @bdsSee emote-lists
 */
export const MAX_EQUIPPED_EMOTES = 6;

/**
 * A client's list of equipped emotes, which it sends after it spawns and again when the player
 * changes them.
 *
 * A client only equips emotes for itself, so a list naming another runtime id is dropped, and
 * so is one longer than {@link MAX_EQUIPPED_EMOTES}, as Bedrock Dedicated Server drops both.
 * @bdsSee emote-lists
 */
export default class EmoteListDecoder implements PacketDecoder<EmoteListPacket, 'equipEmotes'> {
    public static readonly PacketName = 'EmoteListPacket';
    public readonly phases = ['play'] as const;
    public readonly intents = ['equipEmotes'] as const;

    /** Decodes the emotes the sender equipped, by each piece's uuid, in the client's order. */
    public decode(packet: EmoteListPacket, view: DecodeView): readonly Intent<'equipEmotes'>[] {
        const data = packet.getPacketData();
        if (data === null) throw new PrismarineNetworkErrors.EmoteListNotDecoded();

        if (data.runtimeId !== view.runtimeId) {
            view.log.debug(`${view.name} sent an EmoteList for runtime id ${data.runtimeId}, dropped`);
            return [];
        }

        if (data.emoteIds.length > MAX_EQUIPPED_EMOTES) {
            view.log.debug(`${view.name} sent an EmoteList of ${data.emoteIds.length} emotes, dropped`);
            return [];
        }

        return [{ kind: 'equipEmotes', emotes: data.emoteIds.map((id) => id.toString()) }];
    }
}
