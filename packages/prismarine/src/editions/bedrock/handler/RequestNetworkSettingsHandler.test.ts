import type { Logger } from '@jsprismarine/logger';
import {
    CompressionThreshold,
    NetworkSettingsPacket,
    PlayStatus,
    PlayStatusPacket,
    RequestNetworkSettingsPacket
} from '@jsprismarine/protocol';
import { DisconnectReason, PacketCompressionAlgorithm } from '@jsprismarine/minecraft';
import { describe, expect, it, vi } from 'vitest';

import type Server from '../../../Server';
import type { Config } from '../../../config/Config';
import { stub } from '../../../testing/stub.test.helper';
import type ClientConnection from '../../../network/ClientConnection';
import { ConnectionContexts } from '../../../player/context/connectionContexts';
import Codec2193 from '../../../network/codec/Codec2193';
import Codec2225 from '../../../network/codec/Codec2225';
import { advertisedCodec, latestCodec, registeredCodecs } from '../../../network/codec/CodecRegistry';
import { resolveProtocolPolicy } from '../../../network/codec/ProtocolPolicy';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import RequestNetworkSettingsHandler from './RequestNetworkSettingsHandler';

/**
 * A connection that records what was sent and whether it was hung up on.
 *
 * Nothing else is on the double: this is the first packet a client sends, so the handler
 * has no session or player to reach for.
 */
const fakeConnection = () => {
    const sent: Array<{ packet: NetworkPacket; comp: boolean | undefined }> = [];
    /** Packet names and the hang-up, in the order the handler asked for them. */
    const order: string[] = [];
    const disconnect = vi.fn(async () => void order.push('disconnect'));

    return {
        sent,
        order,
        disconnect,
        connection: stub<ClientConnection>({
            hasCompression: false,
            setCompressionSettings: vi.fn(),
            sendDataPacket: async (packet, comp) => {
                sent.push({ packet, comp });
                order.push(packet.getName());
            },
            disconnect
        })
    };
};

const request = (protocolVersion: number): RequestNetworkSettingsPacket =>
    new RequestNetworkSettingsPacket({ protocolVersion });

/** The context the dispatcher hands a handler before the session, over a test's server. */
const contextOf = (server: Server, connection: ClientConnection) => ConnectionContexts.of(server).contextOf(connection);
describe('RequestNetworkSettingsHandler', () => {
    const info = vi.fn();
    // A window as wide as the build, so every release it has is accepted.
    const serverFor = (
        algorithm: PacketCompressionAlgorithm = PacketCompressionAlgorithm.ZLIB,
        threshold = 256,
        policy = resolveProtocolPolicy({ window: registeredCodecs.length, content: 'newest' })
    ) =>
        stub<Server>({
            getLogger: () => stub<Logger>({ info }),
            getProtocolPolicy: () => policy,
            getConfig: () =>
                stub<Config>({
                    getPacketCompressionAlgorithm: () => algorithm,
                    getPacketCompressionThreshold: () => threshold
                })
        });
    const server = serverFor();

    it('answers a matching protocol with the network settings', async () => {
        const { sent, disconnect, connection } = fakeConnection();

        await new RequestNetworkSettingsHandler().handle(
            request(Codec2193.protocolVersion),
            contextOf(server, connection)
        );

        expect(sent).toHaveLength(1);
        expect(sent[0]!.packet).toBeInstanceOf(NetworkSettingsPacket);
        // What every later batch is framed under: Protocol compresses every packet with
        // zlib. Throttling is off.
        expect(sent[0]!.packet.getPacketData()).toMatchObject({
            compressionThreshold: 256,
            compressionAlgorithm: PacketCompressionAlgorithm.ZLIB,
            clientThrottlingEnabled: false,
            clientThrottleThreshold: 0,
            clientThrottleScalar: 0
        });
        // The one packet that goes out before compression is on.
        expect(sent[0]!.comp).toBe(false);
        expect(connection.hasCompression).toBe(true);
        // The negotiation point: the session now speaks the codec the registry resolved.
        expect(connection.codec).toBe(Codec2193);
        expect(disconnect).not.toHaveBeenCalled();
    });

    it('assigns each announced version its own codec', async () => {
        const older = fakeConnection();
        await new RequestNetworkSettingsHandler().handle(
            request(Codec2193.protocolVersion),
            contextOf(server, older.connection)
        );
        expect(older.connection.codec).toBe(Codec2193);

        const newer = fakeConnection();
        await new RequestNetworkSettingsHandler().handle(
            request(Codec2225.protocolVersion),
            contextOf(server, newer.connection)
        );
        expect(newer.connection.codec).toBe(Codec2225);
        expect(newer.disconnect).not.toHaveBeenCalled();
    });

    it.each([
        [PacketCompressionAlgorithm.ZLIB, 256],
        [PacketCompressionAlgorithm.SNAPPY, 256],
        [PacketCompressionAlgorithm.NONE, CompressionThreshold.COMPRESS_NOTHING]
    ] as const)('advertises and stores the selected algorithm %s and threshold %s', async (algorithm, threshold) => {
        const { sent, connection } = fakeConnection();

        await new RequestNetworkSettingsHandler().handle(
            request(Codec2193.protocolVersion),
            contextOf(serverFor(algorithm, threshold), connection)
        );

        expect(sent[0]!.packet.getPacketData()).toMatchObject({
            compressionThreshold: threshold,
            compressionAlgorithm: algorithm
        });
        expect(connection.setCompressionSettings).toHaveBeenCalledWith(algorithm, threshold);
    });

    it('tells an older client that it is out of date', async () => {
        // A bare disconnect here showed "Disconnected from Server" and nothing else (#1586).
        const { sent, order, disconnect, connection } = fakeConnection();

        await new RequestNetworkSettingsHandler().handle(
            request(latestCodec.protocolVersion - 10),
            contextOf(server, connection)
        );

        expect(sent).toHaveLength(1);
        const { packet, comp } = sent[0]!;
        expect(packet).toBeInstanceOf(PlayStatusPacket);
        expect(packet.getPacketData()).toMatchObject({ status: PlayStatus.LoginFailed_ClientOld });
        // Compression was never agreed, so a prefixed batch would be read as garbage.
        expect(comp).toBe(false);
        // The status first, so the client has a screen to put the reason on.
        expect(order).toEqual(['PlayStatusPacket', 'disconnect']);
        expect(disconnect).toHaveBeenCalledWith(
            `Outdated client! Please use ${advertisedCodec.minecraftVersions.at(-1)}`,
            false,
            DisconnectReason.OUTDATED_CLIENT
        );
        expect(connection.hasCompression).toBe(false);
    });

    it('tells a newer client that the server is out of date', async () => {
        const { sent, disconnect, connection } = fakeConnection();

        await new RequestNetworkSettingsHandler().handle(
            request(latestCodec.protocolVersion + 10),
            contextOf(server, connection)
        );

        expect(sent).toHaveLength(1);
        expect(sent[0]!.packet.getPacketData()).toMatchObject({ status: PlayStatus.LoginFailed_ServerOld });
        expect(disconnect).toHaveBeenCalledWith('Outdated server!', false, DisconnectReason.OUTDATED_SERVER);
    });

    it('refuses a release this build speaks when the protocol window leaves it out', async () => {
        // The default window accepts the newest release only, as a Bedrock Dedicated Server does.
        const { sent, disconnect, connection } = fakeConnection();

        await new RequestNetworkSettingsHandler().handle(
            request(Codec2193.protocolVersion),
            contextOf(serverFor(undefined, undefined, resolveProtocolPolicy()), connection)
        );

        expect(sent[0]!.packet.getPacketData()).toMatchObject({ status: PlayStatus.LoginFailed_ClientOld });
        expect(disconnect).toHaveBeenCalledWith(
            `Outdated client! Please use ${advertisedCodec.minecraftVersions.at(-1)}`,
            false,
            DisconnectReason.OUTDATED_CLIENT
        );
        expect(connection.codec).toBeUndefined();
    });

    it('negotiates a preview outside the window', async () => {
        // No preview is pinned, so the build gets one newer than its newest release.
        const preview = { ...latestCodec, protocolVersion: latestCodec.protocolVersion + 1, preview: true };
        const policy = resolveProtocolPolicy(undefined, [preview, ...registeredCodecs]);
        const { connection, disconnect } = fakeConnection();

        await new RequestNetworkSettingsHandler().handle(
            request(preview.protocolVersion),
            contextOf(serverFor(undefined, undefined, policy), connection)
        );

        expect(connection.codec).toBe(preview);
        expect(disconnect).not.toHaveBeenCalled();
    });

    it('logs both protocol numbers when it refuses one', async () => {
        info.mockClear();
        const { connection } = fakeConnection();

        await new RequestNetworkSettingsHandler().handle(request(712), contextOf(server, connection));

        expect(info).toHaveBeenCalledOnce();
        const [message] = info.mock.calls[0]!;
        expect(message).toContain('712');
        expect(message).toContain(String(latestCodec.protocolVersion));
    });
});
