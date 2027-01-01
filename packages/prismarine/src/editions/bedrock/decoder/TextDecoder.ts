import {
    MAX_CHAT_MESSAGE_BYTES,
    MAX_CHAT_MESSAGE_LENGTH,
    TextPacketType
} from '@jsprismarine/protocol/bedrock/packet/TextPacket';
import type TextPacket from '@jsprismarine/protocol/bedrock/packet/TextPacket';

import { isAllowedChatCharacter } from '@jsprismarine/text/chatCharacters';
import type { Intent } from '../../../input/Intent';
import type { DecodeView } from './DecodeView';
import type { PacketDecoder } from './PacketDecoder';

/** A client-side formatting code: the section sign and the character it colors. */
const FORMATTING_CODE = /§./gu;

/**
 * What a player typed into chat.
 *
 * A client only ever sends `Chat`; the other eleven types are the server's to send, so a packet
 * carrying one of them is dropped. The author, XUID and platform id the packet names are ignored
 * as well: the relay takes all three from the server's record of the sender. The message is cut
 * to something a chat box could have produced, since the length, the formatting codes and the
 * line breaks all come straight off the wire and none of them is bounded by anything a real
 * client does.
 */
export default class TextDecoder implements PacketDecoder<TextPacket, 'chat'> {
    public static readonly PacketName = 'TextPacket';
    public readonly phases = ['play'] as const;
    public readonly intents = ['chat'] as const;

    /** Decodes a chat line, or nothing for a message with nothing left once it is cleaned. */
    public decode(packet: TextPacket, view: DecodeView): readonly Intent<'chat'>[] {
        const text = packet.getPacketData();

        if (text === null) {
            view.log.verbose(`Dropped an empty text packet from ${view.name}`);
            return [];
        }

        if (text.type !== TextPacketType.Chat) {
            view.log.verbose(
                `Dropped a text of type ${TextPacketType[text.type] ?? text.type} from ${view.name}: a client only sends Chat`
            );
            return [];
        }

        // In-memory packets also pass through this decoder.
        if (text.message.length > MAX_CHAT_MESSAGE_BYTES || Buffer.byteLength(text.message) > MAX_CHAT_MESSAGE_BYTES) {
            return [];
        }

        let cleaned = '';
        for (const character of text.message.replace(FORMATTING_CODE, '')) {
            if (isAllowedChatCharacter(character)) cleaned += character;
        }
        const message = cleaned.trim().slice(0, MAX_CHAT_MESSAGE_LENGTH);
        if (message.length === 0) return [];

        return [{ kind: 'chat', message }];
    }
}
