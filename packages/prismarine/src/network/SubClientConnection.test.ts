import type { Logger } from '@jsprismarine/logger';
import { PacketCompressionAlgorithm } from '@jsprismarine/minecraft';
import { BatchCodec, TextPacketType } from '@jsprismarine/protocol';
import { readPacketHeader } from '@jsprismarine/protocol/NetworkPacket';
import TextPacket from '@jsprismarine/protocol/bedrock/packet/TextPacket';
import { describe, expect, it, vi } from 'vitest';

import type PlayerSession from '../player/PlayerSession';
import { manualAddress, plainCapabilities } from '../testing/manualTransport.test.helper';
import { stub } from '../testing/stub.test.helper';
import ClientConnection from './ClientConnection';
import Codec2193 from './codec/Codec2193';
import { encodePacketBatch } from './encodePacketBatch';
import type { SubClientClose } from './SubClientConnection';
import SubClientConnection from './SubClientConnection';
import type { TransportCapabilities, TransportConnection } from './transport/Transport';

const logger = stub<Logger>({
    error: () => {},
    warn: () => {},
    debug: () => {},
    silly: () => {},
    isEnabled: () => false
});

const text = (message: string): TextPacket =>
    new TextPacket({
        type: TextPacketType.Raw,
        needsTranslation: false,
        message,
        xuid: '',
        platformChatId: '',
        filtered: message
    });

/** A primary connection in play, its frames as they reached the transport, and a split screen player on it. */
const sharedConnection = (capabilities: TransportCapabilities = plainCapabilities, { compressed = false } = {}) => {
    const frames: Buffer[] = [];
    const closed: (string | undefined)[] = [];
    const transport: TransportConnection = {
        id: 1,
        address: manualAddress,
        capabilities,
        transport: 'RakNet',
        sendFrame: (frame) => void frames.push(frame),
        close: (reason) => void closed.push(reason)
    };
    const primary = new ClientConnection(transport, logger);
    primary.codec = Codec2193;
    primary.phase = 'play';
    // Negotiated before a split screen player can join, which takes it over from the primary.
    primary.hasCompression = compressed;
    const closes: SubClientClose[] = [];
    const subClient = new SubClientConnection(primary, 1, logger, (_connection, how) => void closes.push(how));
    primary.attachSubClient(subClient);

    /** Each framed packet's header, in the order the packets reached the wire. */
    const headers = () =>
        frames.flatMap((frame) =>
            (compressed
                ? BatchCodec.compressed({ algorithm: PacketCompressionAlgorithm.ZLIB })
                : BatchCodec.uncompressed()
            )
                .decode(frame)
                .map((packet) => readPacketHeader(packet))
        );
    return { primary, subClient, closes, closed, headers };
};

describe('SubClientConnection', () => {
    it("stamps what it sends with its sub-client id and frames it on the primary's transport", async () => {
        const { primary, subClient, headers } = sharedConnection();

        await subClient.sendDataPacket(text('to the split screen player'), false, true);
        await primary.sendDataPacket(text('to the primary'), false, true);

        const id = Codec2193.netIdOf('TextPacket');
        expect(headers()).toEqual([
            { id, senderSubClientId: 1, targetSubClientId: 0 },
            { id, senderSubClientId: 0, targetSubClientId: 0 }
        ]);
    });

    it('batches the packets of a broadcast again, each with its own sub-client id', async () => {
        const { primary, subClient, headers } = sharedConnection();
        const shared = encodePacketBatch([text('everyone')], Codec2193, { compressed: false });

        await subClient.sendSharedBatch(shared.content, shared.packets, true, shared.packetBuffers);
        await primary.sendSharedBatch(shared.content, shared.packets, true, shared.packetBuffers);

        expect(headers().map(({ senderSubClientId }) => senderSubClientId)).toEqual([1, 0]);
    });

    it("sends a chunk batch deflated off the main thread, with the player's sub-client id", async () => {
        const { subClient, headers } = sharedConnection(plainCapabilities, { compressed: true });
        const shared = encodePacketBatch([text('a chunk')], Codec2193, { compressed: false });
        const deflatedHere = vi.spyOn(BatchCodec.prototype, 'encode');
        const deflatedOnPool = vi.spyOn(BatchCodec.prototype, 'encodeAsync');

        try {
            await subClient.sendSharedCompressedBatchAsync(shared.content, shared.packets, true, shared.packetBuffers);

            // A batch below 64 KiB queued on the primary would have deflated on this thread.
            expect(deflatedHere).not.toHaveBeenCalled();
            expect(deflatedOnPool).toHaveBeenCalledOnce();
            expect(headers().map(({ senderSubClientId }) => senderSubClientId)).toEqual([1]);
        } finally {
            deflatedHere.mockRestore();
            deflatedOnPool.mockRestore();
        }
    });

    it("keeps the target id a packet was encoded with, as the pinned servers' AddPlayer carries", async () => {
        const { subClient, headers } = sharedConnection();
        const shown = text('names split screen player 2');
        shown.targetSubClientId = 2;

        await subClient.sendDataPacket(shown, false, true);

        expect(headers()).toEqual([
            { id: Codec2193.netIdOf('TextPacket'), senderSubClientId: 1, targetSubClientId: 2 }
        ]);
    });

    it("takes a login bound to the primary's PlayFab id in place of a proven key", async () => {
        const { primary, subClient } = sharedConnection();
        primary.playFabId = 'primary-playfab';

        expect(
            await subClient.provesIdentityKey('key', { playFabId: 'own', primaryPlayFabId: 'primary-playfab' })
        ).toBe(true);
    });

    it('refuses a login bound to another primary, or to none', async () => {
        const { primary, subClient } = sharedConnection();
        primary.playFabId = 'primary-playfab';

        // A login recorded from somebody's split screen under another primary, and one recorded
        // from somebody's own join, which names no primary.
        expect(await subClient.provesIdentityKey('key', { playFabId: 'own', primaryPlayFabId: 'elsewhere' })).toBe(
            false
        );
        expect(await subClient.provesIdentityKey('key', { playFabId: 'own', primaryPlayFabId: '' })).toBe(false);
        expect(await subClient.provesIdentityKey('key')).toBe(false);
    });

    it('does not take a transport that proves keys for proof of the split screen key', async () => {
        const { subClient } = sharedConnection({ ...plainCapabilities, encrypted: true });

        // The transport proved the primary's key while connecting; a split screen player's is
        // another one, and only its binding speaks for it.
        expect(await subClient.provesIdentityKey('key', { playFabId: 'own', primaryPlayFabId: 'x' })).toBe(false);
    });

    it('leaves the transport open and frees its sub-client id when its player leaves', () => {
        const { primary, subClient, closes, closed } = sharedConnection();

        subClient.forceDisconnect();
        subClient.forceDisconnect();

        expect(closes).toEqual(['left']);
        expect(closed).toEqual([]);
        expect(primary.getSubClient(1)).toBeUndefined();
    });

    it("takes its player out along with the primary's", () => {
        const { primary, subClient, closes } = sharedConnection();
        const left: string[] = [];
        subClient.attachPlayerSession(stub<PlayerSession>({ leave: () => void left.push('Alex') }));

        primary.closePlayerSession();

        expect(left).toEqual(['Alex']);
        expect(closes).toEqual(['withPrimary']);
        expect(primary.getSubClient(1)).toBeUndefined();
    });
});
