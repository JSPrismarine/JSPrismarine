import { afterEach, describe, expect, it } from 'vitest';

import { deriveJavaSessionKeys, javaSessionKeyPair, offlineUuid } from '@jsprismarine/protocol/java/javaIdentity';
import {
    ClientboundKnownPacks,
    ClientboundPluginMessage,
    FeatureFlags
} from '@jsprismarine/protocol/java/packet/configuration';
import { ClientIntent, Intention } from '@jsprismarine/protocol/java/packet/handshake';
import {
    ApplyOptions,
    EncryptionResponse,
    JavaConnectionOption,
    keyEncryptionResponse,
    LoginAcknowledged,
    LoginDisconnect,
    LoginKey,
    LoginStart,
    LoginSuccess,
    OptionsApplied,
    SetupCompression
} from '@jsprismarine/protocol/java/packet/login';
import { javaPacketIdIn } from '@jsprismarine/protocol/java/packet/JavaPacket';
import { StatusRequest, StatusResponse } from '@jsprismarine/protocol/java/packet/status';
import {
    JAVA_PREVIEW_RELEASE,
    JAVA_RELEASES,
    NEWEST_JAVA_RELEASE
} from '@jsprismarine/protocol/java/versions/javaReleases';

import { ConnectionIds } from '../../network/transport/ConnectionId';
import { TcpTransport } from '../../network/transport/TcpTransport';
import { javaClient } from '../../testing/javaClient.test-utils';
import type { JavaProfile } from './javaAuth';
import { JavaConnections } from './JavaConnections';
import { javaServedReleases } from './javaServedReleases';

const quiet = { debug: () => {}, info: () => {}, warn: () => {} };
const status = {
    getMotd: () => 'A preview server',
    getOnlinePlayerCount: () => 0,
    getMaxPlayerCount: () => 20,
    getIcon: () => undefined
};
const NOTCH: JavaProfile = {
    id: '069a79f4-44e9-4726-a5be-fca90e38aaf5',
    name: 'Notch',
    properties: [{ name: 'textures', value: 'e30=', signature: 'c2ln' }]
};

describe('the releases a server speaks', () => {
    it('are the releases, unless the content runs the preview', () => {
        expect(javaServedReleases(undefined)).toContain(NEWEST_JAVA_RELEASE);
        expect(javaServedReleases(NEWEST_JAVA_RELEASE.minecraftVersion)).toContain(NEWEST_JAVA_RELEASE);
        if (JAVA_PREVIEW_RELEASE !== undefined && JAVA_PREVIEW_RELEASE !== NEWEST_JAVA_RELEASE) {
            expect(javaServedReleases(JAVA_PREVIEW_RELEASE.minecraftVersion)).toEqual([JAVA_PREVIEW_RELEASE]);
        }
    });
});

/**
 * The release a server speaking only one is run as below: the preview when one is pinned, and the
 * newest release otherwise, so the newest login is covered whether or not a preview is pinned.
 */
const ALONE = JAVA_PREVIEW_RELEASE ?? NEWEST_JAVA_RELEASE;

/** A release a server speaking {@link ALONE} alone turns away, when another is pinned. */
const OTHER = JAVA_RELEASES.find((release) => release !== ALONE);

describe.skipIf(javaPacketIdIn(ALONE, SetupCompression) === undefined)(
    "a server speaking one release, with 26.4's X25519 login",
    () => {
        const release = ALONE;
        let transport: TcpTransport | undefined;
        afterEach(() => transport?.close());

        /** Every session server question. */
        const asked: { name: string; hash: string }[] = [];
        const listen = async (onlineMode = false) => {
            asked.length = 0;
            transport = new TcpTransport(new ConnectionIds(), quiet);
            new JavaConnections(transport, {
                status,
                brand: 'JSPrismarine',
                onlineMode: () => onlineMode,
                compressionThreshold: () => 256,
                keepAliveIntervalMs: () => 15_000,
                enforcesSecureChat: () => false,
                secureChat: () => false,
                releases: () => [release],
                hasJoined: async (name, hash) => {
                    asked.push({ name, hash });
                    return NOTCH;
                },
                log: quiet
            });
            await transport.listen('127.0.0.1', 0);
            return transport.port()!;
        };
        const handshake = (intent: ClientIntent, port: number, protocolVersion: number) => ({
            protocolVersion,
            serverAddress: 'localhost',
            serverPort: port,
            intent
        });

        it('advertises the release, and tells a client of an older one it is outdated', async () => {
            const port = await listen();
            const pinger = await javaClient(port, release);
            pinger.send(Intention, handshake(ClientIntent.Status, port, release.protocolVersion));
            pinger.send(StatusRequest, {});
            expect(JSON.parse((await pinger.receive(StatusResponse)).json).version).toEqual({
                name: release.minecraftVersion,
                protocol: release.protocolVersion
            });
            pinger.destroy();

            if (OTHER === undefined) return;
            const older = await javaClient(port, OTHER);
            older.send(Intention, handshake(ClientIntent.Login, port, OTHER.protocolVersion));
            expect(JSON.parse((await older.receive(LoginDisconnect)).reason)).toEqual({
                translate: 'multiplayer.disconnect.outdated_client',
                with: [release.minecraftVersion]
            });
            await older.closed;
        });

        it('logs an offline player in, compressing once the client acknowledged, and configures it as its release', async () => {
            const port = await listen();
            const java = await javaClient(port, release);

            java.send(Intention, handshake(ClientIntent.Login, port, release.protocolVersion));
            java.send(LoginStart, { name: 'Steve', profileId: offlineUuid('Steve') });
            const { threshold } = await java.receive(SetupCompression);
            const success = await java.receive(LoginSuccess);
            // Sent before compression starts, as a 26.4 client sends it.
            java.send(LoginAcknowledged, {});
            java.compress(threshold);

            expect(success).toMatchObject({ username: 'Steve', options: JavaConnectionOption.Compression });
            await java.receive(ClientboundPluginMessage);
            await java.receive(FeatureFlags);
            expect((await java.receive(ClientboundKnownPacks)).packs).toEqual(release.tables.CONFIGURATION.knownPacks);
            java.destroy();
        });

        it('logs an online player in with X25519 keys, encrypted from Options Applied on', async () => {
            const port = await listen(true);
            const java = await javaClient(port, release);

            java.send(Intention, handshake(ClientIntent.Login, port, release.protocolVersion));
            java.send(LoginStart, { name: 'Notch', profileId: NOTCH.id });
            const request = await java.receive(LoginKey);
            const own = javaSessionKeyPair();
            const keys = deriveJavaSessionKeys(
                { protocolVersion: release.protocolVersion, salt: request.salt, authenticationRequested: true },
                { name: request.serverId, publicKey: request.publicKey },
                { name: 'Notch', publicKey: own.publicKey },
                own.privateKey
            );
            java.send(EncryptionResponse, keyEncryptionResponse(own.publicKey, keys.integrityDigest));
            expect(await java.receive(ApplyOptions)).toEqual({ options: JavaConnectionOption.Encryption });
            java.send(OptionsApplied, {});
            java.encryptWith({
                outKey: keys.clientToServer,
                outIv: keys.clientToServerIv,
                inKey: keys.serverToClient,
                inIv: keys.serverToClientIv
            });
            await java.receive(SetupCompression);

            expect(await java.receive(LoginSuccess)).toMatchObject({ uuid: NOTCH.id, username: 'Notch' });
            expect(asked).toEqual([{ name: 'Notch', hash: keys.authenticationDigest }]);
            java.destroy();
        });

        it('drops a client whose key does not prove the keys the server derived', async () => {
            const port = await listen(true);
            const java = await javaClient(port, release);

            java.send(Intention, handshake(ClientIntent.Login, port, release.protocolVersion));
            java.send(LoginStart, { name: 'Notch', profileId: NOTCH.id });
            await java.receive(LoginKey);
            java.send(EncryptionResponse, keyEncryptionResponse(javaSessionKeyPair().publicKey, Buffer.alloc(32, 7)));

            await java.closed;
            expect(asked).toEqual([]);
        });
    }
);
