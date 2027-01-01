import { constants, createHash, publicEncrypt, randomBytes } from 'node:crypto';

import {
    AcknowledgeFinishConfiguration,
    brandPayload,
    ClientboundKnownPacks,
    ClientboundPluginMessage,
    ConfigurationClientboundKeepAlive,
    ConfigurationClientInformation,
    ConfigurationDisconnect,
    ConfigurationResourcePackPush,
    ConfigurationResourcePackResponse,
    JavaResourcePackAction,
    ConfigurationServerboundKeepAlive,
    FeatureFlags,
    FinishConfiguration,
    JavaChatVisibility,
    JavaMainHand,
    JavaParticleStatus,
    RegistryData,
    ServerboundKnownPacks,
    ServerboundPluginMessage,
    UpdateTags
} from '@jsprismarine/protocol/java/packet/configuration';
import {
    BlockChangedAck,
    ChatMessage,
    ConfirmTeleportation,
    GameEvent,
    MOVE_ON_GROUND,
    MovePlayerPos,
    MovePlayerRot,
    PlayDisconnect,
    PlayerAction,
    PlayerCommand,
    PlayerCommandAction,
    PlayerInput,
    PlayerAbilitiesServerbound,
    JavaAbilityFlag,
    PlayerInputFlag,
    PickItemFromBlock,
    PickItemFromEntity,
    Attack,
    Punch,
    ChangeGameMode,
    ChangeDifficultyServerbound,
    Interact,
    JavaHand,
    UseItem,
    SetStructureBlock,
    JavaStructureUpdateType,
    EditBook,
    SetCommandBlock,
    SetCommandMinecart,
    SignUpdate,
    JavaSignTextSlot,
    JavaCommandBlockMode,
    JavaCommandBlockFlag,
    RecipeBookChangeSettings,
    JavaRecipeBookType,
    PlayerActionStatus,
    PlayerLoaded,
    PlayClientInformation,
    PlayLogin,
    PlayPingRequest,
    PlayPongResponse,
    ServerData,
    SetEntityData,
    START_WAITING_FOR_LEVEL_CHUNKS,
    SynchronizePlayerPosition
} from '@jsprismarine/protocol/java/packet/play';
import { encodeJavaPacket } from '@jsprismarine/protocol/java/packet/JavaPacket';
import { CONFIGURATION, ENTITY_DATA } from '@jsprismarine/protocol/java/versions/newest';
import { ClientIntent, Intention } from '@jsprismarine/protocol/java/packet/handshake';
import {
    EncryptionRequest,
    EncryptionResponse,
    rsaEncryptionResponse,
    LoginAcknowledged,
    LoginDisconnect,
    LoginStart,
    LoginSuccess,
    SetCompression,
    SetupCompression
} from '@jsprismarine/protocol/java/packet/login';
import { javaPacketIdIn } from '@jsprismarine/protocol/java/packet/JavaPacket';
import { PingRequest, PongResponse, StatusRequest, StatusResponse } from '@jsprismarine/protocol/java/packet/status';
import type { JavaProtocol } from '@jsprismarine/protocol/java/versions/javaRelease';
import { JAVA_RELEASES, NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import { afterEach, describe, expect, it } from 'vitest';

import { javaClient } from '../../testing/javaClient.test-utils';
import { Gametype } from '@jsprismarine/minecraft';
import { Vector3 } from '@jsprismarine/math';
import { EYE_HEIGHT } from '../../entity/playerEyes';
import { stub } from '../../testing/stub.test.helper';
import { JavaPresenter, SKIN_PARTS_FIELD } from './JavaPresenter';
import type { JavaSend } from './JavaPresenter';
import type { KeepAliveTimer } from '../../player/KeepAlive';
import type { KeyedPlayer } from '../../keyedPlayer';
import type PlayerSession from '../../player/PlayerSession';
import type { ShownDimension } from '../../player/presenter/SessionPresenter';
import type { SessionPlayer } from '../../player/sessionPlayers';
import { ConnectionIds } from '../../network/transport/ConnectionId';
import { TcpTransport } from '../../network/transport/TcpTransport';
import type { JavaResourcePack } from '../../resourcePacks/JavaResourcePacks';
import { javaResourcePackOffer } from '../../resourcePacks/javaResourcePackOffer';
import type { JavaResourcePackOffer } from './javaResourcePack';
import type { JavaProfile } from './javaAuth';
import { offlineUuid, serverHash } from '@jsprismarine/protocol/java/javaIdentity';
import { JAVA_LOGIN_TIMEOUT_MS, JavaConnections } from './JavaConnections';
import type { JavaStatusSource, LoginTimer } from './JavaConnections';
import { statusJson } from './handler/statusHandlers';
import type { JavaText } from '@jsprismarine/protocol/java/wire/javaTypes';

/**
 * Whether a release logs in with `Setup Compression`, as 26.4 does, where 26.3's `Set Compression`
 * turns compression on at once and an online login encrypts with the server's RSA key.
 */
const setsUpCompression = (release: JavaProtocol): boolean => javaPacketIdIn(release, SetupCompression) !== undefined;

/** The newest release with 26.3's RSA login, which its own tests below log in with, if one is pinned. */
const RSA_RELEASE = JAVA_RELEASES.find((release) => !setsUpCompression(release));

/** The compression packet the newest release's login names its threshold in. */
const COMPRESSION = setsUpCompression(NEWEST_JAVA_RELEASE) ? SetupCompression : SetCompression;

/**
 * Takes an offline login from `Login Start` on through `Login Acknowledged`, as a client of the
 * newest release does: 26.4 acknowledges uncompressed and compresses after, 26.3 compresses from
 * `Set Compression` on.
 * @returns The `Login Success` the server sent.
 */
const finishOfflineLogin = async (java: Awaited<ReturnType<typeof javaClient>>) => {
    const { threshold } = await java.receive(COMPRESSION);
    if (COMPRESSION === SetCompression) java.compress(threshold);
    const success = await java.receive(LoginSuccess);
    java.send(LoginAcknowledged, {});
    java.compress(threshold);
    return success;
};

/** What the test worlds tell a joining client: vanilla's three dimensions and the default rules. */
const JOIN_SETTINGS = {
    hardcore: false,
    dimensions: ['minecraft:overworld', 'minecraft:the_nether', 'minecraft:the_end'],
    reducedDebugInfo: false,
    showDeathScreen: true,
    doLimitedCrafting: false
};
const status = {
    getMotd: () => 'A JSPrismarine server',
    getOnlinePlayerCount: () => 3,
    getMaxPlayerCount: () => 20,
    getIcon: () => undefined
};
const quiet = { debug: () => {}, info: () => {}, warn: () => {} };
/** The settings a client in Swedish sends, with a view distance of 6. */
const SETTINGS = {
    language: 'sv_se',
    viewDistance: 6,
    chatVisibility: JavaChatVisibility.Full,
    chatColors: true,
    modelCustomisation: 0x7f,
    mainHand: JavaMainHand.Right,
    textFilteringEnabled: false,
    allowsListing: true,
    particleStatus: JavaParticleStatus.All
};
const OVERWORLD: ShownDimension = { id: 'minecraft:overworld', seaLevel: 63, bedrockId: 0 };
const NETHER: ShownDimension = { id: 'minecraft:the_nether', seaLevel: 32, bedrockId: 1 };
/** The dimension types the client is configured with, in network id order. */
const DIMENSION_TYPES =
    CONFIGURATION.registries.find(({ registry }) => registry === 'minecraft:dimension_type')?.entries ?? [];

/**
 * A player in the world, whose presenter speaks through the connection as the one `javaPlayers`
 * builds does: the join sends the client its own skin parts through it.
 */
const seated =
    (player: Partial<SessionPlayer>) =>
    (send: JavaSend): PlayerSession =>
        stub<PlayerSession>({
            runtimeId: 7n,
            sendAvailableCommands: async () => {},
            // A book no record loaded, which shows no client anything.
            keyed: () => stub<KeyedPlayer>({ key: 'seated' }),
            presenter: new JavaPresenter(send, 7n),
            getPlayer: () => stub<SessionPlayer>(player)
        });

describe('JavaConnections', () => {
    let transport: TcpTransport | undefined;
    afterEach(() => transport?.close());

    /** Every session server question, and the profile Mojang is said to hold. */
    const asked: { name: string; hash: string }[] = [];
    /** What the server warned of: the failed joins it reported. */
    const warned: string[] = [];
    /** Settles with the first warning. */
    let warning = Promise.withResolvers<string>();
    const listen = async ({
        onlineMode = false,
        mojang,
        keepAliveTimer,
        resourcePacks,
        loginTimer
    }: {
        onlineMode?: boolean;
        mojang?: JavaProfile;
        keepAliveTimer?: KeepAliveTimer;
        resourcePacks?: JavaResourcePackOffer;
        loginTimer?: LoginTimer;
    } = {}) => {
        warned.length = 0;
        warning = Promise.withResolvers<string>();
        asked.length = 0;
        transport = new TcpTransport(new ConnectionIds(), quiet);
        new JavaConnections(transport, {
            status,
            brand: 'JSPrismarine',
            onlineMode: () => onlineMode,
            compressionThreshold: () => 256,
            keepAliveIntervalMs: () => 15_000,
            ...(keepAliveTimer === undefined ? {} : { keepAliveTimer }),
            ...(resourcePacks === undefined ? {} : { resourcePacks }),
            ...(loginTimer === undefined ? {} : { loginTimer }),
            enforcesSecureChat: () => false,
            secureChat: () => false,
            hasJoined: async (name, hash) => {
                asked.push({ name, hash });
                return mojang;
            },
            log: {
                ...quiet,
                warn: (message: string) => {
                    warned.push(message);
                    warning.resolve(message);
                }
            }
        });
        await transport.listen('127.0.0.1', 0);
        return transport.port()!;
    };

    const handshake = (intent: ClientIntent, port: number, protocolVersion = NEWEST_JAVA_RELEASE.protocolVersion) => ({
        protocolVersion,
        serverAddress: 'localhost',
        serverPort: port,
        intent
    });

    it('answers a server list ping with the version, the counts and the MOTD, then the pong, and hangs up', async () => {
        const port = await listen();
        const java = await javaClient(port);

        java.send(Intention, handshake(ClientIntent.Status, port));
        java.send(StatusRequest, {});
        const { json } = await java.receive(StatusResponse);
        java.send(PingRequest, { timestamp: 42n });

        expect(JSON.parse(json)).toEqual({
            version: { name: NEWEST_JAVA_RELEASE.minecraftVersion, protocol: NEWEST_JAVA_RELEASE.protocolVersion },
            players: { max: 20, online: 3 },
            description: { text: 'A JSPrismarine server' },
            enforcesSecureChat: false
        });
        expect(await java.receive(PongResponse)).toEqual({ timestamp: 42n });
        await java.closed;
    });

    it("sends the server's icon in the status, and no favicon without one", () => {
        const status = {
            getMotd: () => 'x',
            getOnlinePlayerCount: () => 0,
            getMaxPlayerCount: () => 1,
            getIcon: () => undefined
        };
        const sent = (source: JavaStatusSource): unknown =>
            JSON.parse(statusJson(source, false, NEWEST_JAVA_RELEASE, '127.0.0.1'));

        expect(sent({ ...status, getIcon: () => 'data:image/png;base64,AA==' })).toHaveProperty(
            'favicon',
            'data:image/png;base64,AA=='
        );
        expect(sent({ ...status, getIcon: () => undefined })).not.toHaveProperty('favicon');
        // Both would pass the length a client reads, so the MOTD stays and the icon goes.
        const long = { ...status, getMotd: () => 'x'.repeat(20_000), getIcon: () => 'y'.repeat(20_000) };
        expect(sent(long)).not.toHaveProperty('favicon');
    });

    it('logs an offline player in under the UUID their name gives', async () => {
        const port = await listen();
        const java = await javaClient(port);

        java.send(Intention, handshake(ClientIntent.Login, port));
        java.send(LoginStart, { name: 'Steve', profileId: offlineUuid('Steve') });
        const success = await finishOfflineLogin(java);

        expect(success).toMatchObject({ uuid: offlineUuid('Steve'), username: 'Steve', properties: [] });
        expect(asked).toEqual([]);
        java.destroy();
    });

    it.runIf(RSA_RELEASE !== undefined)(
        "logs a 26.3 client in offline, compressed from Set Compression on, beside the newest release's",
        async () => {
            // `runIf` skips the test without one; this narrows it for the compiler.
            const release = RSA_RELEASE;
            if (release === undefined) return;
            const port = await listen();
            const java = await javaClient(port, release);

            java.send(Intention, handshake(ClientIntent.Login, port, release.protocolVersion));
            java.send(LoginStart, { name: 'Steve', profileId: offlineUuid('Steve') });
            const { threshold } = await java.receive(SetCompression);
            java.compress(threshold);
            const success = await java.receive(LoginSuccess);
            java.send(LoginAcknowledged, {});

            expect(success).toMatchObject({ uuid: offlineUuid('Steve'), username: 'Steve', properties: [] });
            java.destroy();
        }
    );

    /** A client logged in offline and acknowledged, at the start of its configuration phase. */
    const configuring = async (port: number) => {
        const java = await javaClient(port);
        java.send(Intention, handshake(ClientIntent.Login, port));
        java.send(LoginStart, { name: 'Steve', profileId: offlineUuid('Steve') });
        await finishOfflineLogin(java);
        return java;
    };

    it('configures a client that has the core pack as vanilla does, and ends the join as it reaches play', async () => {
        const port = await listen();
        const java = await configuring(port);

        const brand = await java.receive(ClientboundPluginMessage);
        const { features } = await java.receive(FeatureFlags);
        const { packs } = await java.receive(ClientboundKnownPacks);
        // What a vanilla client sends first.
        java.send(ConfigurationClientInformation, SETTINGS);
        java.send(ServerboundKnownPacks, { packs });
        const registries: string[] = [];
        for (let i = 0; i < CONFIGURATION.registries.length; i++) {
            const { registry, entries } = await java.receive(RegistryData);
            registries.push(registry);
            expect(entries.map((entry) => entry.id)).toEqual(CONFIGURATION.registries[i]?.entries);
        }
        const tags = await java.receive(UpdateTags);
        await java.receive(FinishConfiguration);
        java.send(AcknowledgeFinishConfiguration, {});

        expect(brand).toEqual({ channel: 'minecraft:brand', data: brandPayload('JSPrismarine') });
        expect(features).toEqual(CONFIGURATION.features);
        expect(packs).toEqual(CONFIGURATION.knownPacks);
        expect(registries).toEqual(CONFIGURATION.registries.map((entry) => entry.registry));
        expect(tags.registries).toEqual(CONFIGURATION.tags);
        expect(await java.receive(PlayDisconnect)).toEqual({
            reason: 'This server does not take Java Edition players yet.'
        });
        await java.closed;
    });

    describe('the resource pack exchange', () => {
        const bytes = new TextEncoder().encode('a converted pack');
        const pack: JavaResourcePack = {
            id: '00000000-0000-4000-8000-0000000000aa',
            key: 'k'.repeat(64),
            slot: 'addon:furniture',
            sha1: createHash('sha1').update(bytes).digest('hex'),
            bytes
        };
        const offering = (required: boolean) =>
            javaResourcePackOffer({
                packs: { current: async () => [pack] },
                baseUrl: () => '',
                required: () => required,
                log: quiet
            });

        /** A client configured up to the server's pack, which it is pushed after the tags. */
        const pushed = async (port: number) => {
            const java = await configuring(port);
            await java.receive(ClientboundPluginMessage);
            await java.receive(FeatureFlags);
            const { packs } = await java.receive(ClientboundKnownPacks);
            java.send(ServerboundKnownPacks, { packs });
            for (let i = 0; i < CONFIGURATION.registries.length; i++) await java.receive(RegistryData);
            await java.receive(UpdateTags);
            return { java, push: await java.receive(ConfigurationResourcePackPush) };
        };

        it('pushes the pack at the address the client dialed and finishes once the client loaded it', async () => {
            const port = await listen({ resourcePacks: offering(true) });
            const { java, push } = await pushed(port);

            expect(push).toEqual({
                id: pack.id,
                url: `http://localhost:${port}/resource-packs/${pack.sha1}.zip`,
                hash: pack.sha1,
                required: true,
                prompt: null
            });
            java.send(ConfigurationResourcePackResponse, { id: pack.id, action: JavaResourcePackAction.Accepted });
            java.send(ConfigurationResourcePackResponse, { id: pack.id, action: JavaResourcePackAction.Downloaded });
            java.send(ConfigurationResourcePackResponse, {
                id: pack.id,
                action: JavaResourcePackAction.SuccessfullyLoaded
            });
            await java.receive(FinishConfiguration);
        });

        it('turns away a client that declines a required pack, in vanilla words', async () => {
            const { java } = await pushed(await listen({ resourcePacks: offering(true) }));

            java.send(ConfigurationResourcePackResponse, { id: pack.id, action: JavaResourcePackAction.Declined });

            expect(await java.receive(ConfigurationDisconnect)).toEqual({
                reason: { translate: 'multiplayer.requiredTexturePrompt.disconnect' }
            });
            await java.closed;
        });

        it('lets a client that declines or cannot download an optional pack join without it', async () => {
            const { java } = await pushed(await listen({ resourcePacks: offering(false) }));

            java.send(ConfigurationResourcePackResponse, { id: pack.id, action: JavaResourcePackAction.Declined });

            await java.receive(FinishConfiguration);
        });
    });

    /**
     * A listener whose keep-alive intervals the test runs itself, so how long the host takes
     * between them does not matter, and a client at the start of its configuration.
     */
    const configuringWithIntervals = async () => {
        const intervals: (() => void)[] = [];
        // Stopping takes the interval out, so a stopped keep-alive's interval runs nothing.
        const port = await listen({
            keepAliveTimer: (run) => {
                intervals.push(run);
                return () => intervals.splice(intervals.indexOf(run), 1);
            }
        });
        const java = await configuring(port);
        await java.receive(ClientboundPluginMessage);
        await java.receive(FeatureFlags);
        const { packs } = await java.receive(ClientboundKnownPacks);
        const interval = () => {
            for (const run of [...intervals]) run();
        };
        if (intervals.length === 0) throw new Error('the configuration started no keep-alive');
        return { java, packs, interval };
    };

    it('pings a configuring client, and drops one that leaves a ping unanswered', async () => {
        const { java, interval } = await configuringWithIntervals();

        interval();
        await java.receive(ConfigurationClientboundKeepAlive);
        interval();
        expect(await java.receive(ConfigurationDisconnect)).toEqual({ reason: { translate: 'disconnect.timeout' } });
        await java.closed;
    });

    it('sends no configuration keep-alive once it finished the configuration, which the client would read as play', async () => {
        const { java, packs, interval } = await configuringWithIntervals();

        interval();
        const { id } = await java.receive(ConfigurationClientboundKeepAlive);
        java.send(ConfigurationServerboundKeepAlive, { id });
        java.send(ServerboundKnownPacks, { packs });
        for (const _ of CONFIGURATION.registries) await java.receive(RegistryData);
        await java.receive(UpdateTags);
        await java.receive(FinishConfiguration);
        // A server whose event loop lags runs its timers before it reads the acknowledgement.
        interval();
        interval();
        java.send(AcknowledgeFinishConfiguration, {});

        // The listener shows no world, so the next packet is play's disconnect, not a keep-alive.
        expect(await java.receive(PlayDisconnect)).toEqual({
            reason: 'This server does not take Java Edition players yet.'
        });
        await java.closed;
    });

    it('joins a player who reaches play to the world, shows it in the order vanilla sends it, and reads what the player does', async () => {
        transport = new TcpTransport(new ConnectionIds(), quiet);
        const did: string[] = [];
        let left: () => void = () => {};
        const leaving = new Promise<void>((resolve) => (left = resolve));
        const session = seated({
            yaw: 90,
            pitch: 0,
            // Falling, which the client is told along with where it stands.
            getVelocity: () => ({ x: 0, y: -0.0784, z: 0 }),
            gamemode: Gametype.CREATIVE,
            getPosition: () => new Vector3(8.5, -60 + EYE_HEIGHT, 8.5)
        });
        new JavaConnections(transport, {
            status,
            brand: 'JSPrismarine',
            onlineMode: () => false,
            compressionThreshold: () => 256,
            keepAliveIntervalMs: () => 15_000,
            enforcesSecureChat: () => false,
            secureChat: () => false,
            log: quiet,
            world: {
                players: {
                    refusalOf: async () => undefined,
                    join: async (profile, verified, _id, _address, locale, _skinParts, send) => {
                        did.push(`join ${profile.name} ${verified ? 'java' : 'offline'} ${locale}`);
                        // A player whose record left them in the Nether.
                        return { session: session(send), feet: { x: 8.5, y: -60, z: 8.5 }, dimension: NETHER };
                    },
                    showWorld: async (_session, viewDistance) => void did.push(`show world ${viewDistance}`),
                    announce: async () => void did.push('announce'),
                    intent: async (_session, intent) =>
                        void did.push(
                            intent.kind === 'move'
                                ? `move ${intent.position.x} ${intent.position.y - EYE_HEIGHT} ${intent.onGround} ${intent.handledTeleport}`
                                : // A replacer, since an entity pick names its target as a bigint.
                                  `intent ${JSON.stringify(intent, (_, value) => (typeof value === 'bigint' ? `${value}n` : value))}`
                        ),
                    shareChatSession: () => {},
                    borrowsAt: () => false,
                    leave: async () => {
                        did.push('leave');
                        left();
                    }
                },
                viewDistance: () => 10,
                maxPlayers: () => 20,
                joinSettings: () => JOIN_SETTINGS
            }
        });
        await transport.listen('127.0.0.1', 0);
        const java = await configuring(transport.port()!);
        await java.receive(ClientboundPluginMessage);
        await java.receive(FeatureFlags);
        // The settings and the brand a vanilla client sends as it starts to configure.
        java.send(ConfigurationClientInformation, SETTINGS);
        java.send(ServerboundPluginMessage, { channel: 'minecraft:brand', data: brandPayload('vanilla') });
        java.send(ServerboundKnownPacks, await java.receive(ClientboundKnownPacks));
        for (const _ of CONFIGURATION.registries) await java.receive(RegistryData);
        await java.receive(UpdateTags);
        await java.receive(FinishConfiguration);
        java.send(AcknowledgeFinishConfiguration, {});

        const login = await java.receive(PlayLogin);
        const data = await java.receive(ServerData);
        const position = await java.receive(SynchronizePlayerPosition);
        const event = await java.receive(GameEvent);
        const skinParts = await java.receive(SetEntityData);
        expect(data).toEqual({ motd: 'A JSPrismarine server', icon: null });
        expect(login).toMatchObject({
            entityId: 7,
            dimensionType: DIMENSION_TYPES.indexOf('minecraft:the_nether'),
            dimension: 'minecraft:the_nether',
            gameMode: 1,
            previousGameMode: null,
            seaLevel: 32,
            dimensions: JOIN_SETTINGS.dimensions
        });
        expect(position).toMatchObject({ teleportId: 1, x: 8.5, y: -60, z: 8.5, yaw: 90 });
        expect(position.velocityY).toBeCloseTo(-0.0784);
        expect(event).toEqual({ event: START_WAITING_FOR_LEVEL_CHUNKS, value: 0 });
        // The client's own cape and outer layers, as its settings show them.
        expect(skinParts).toEqual({
            entityId: 7,
            entries: [
                {
                    index: ENTITY_DATA.fieldOf('minecraft:player', SKIN_PARTS_FIELD)?.index,
                    serializer: 0,
                    value: 0x7f
                }
            ]
        });

        // The debug screen's ping, answered with the number it carried.
        java.send(PlayPingRequest, { timestamp: 9n });
        expect(await java.receive(PlayPongResponse)).toEqual({ timestamp: 9n });

        // Loaded, a line of chat, a longer view distance, then a confirmed teleport and a step east
        // into the next chunk.
        java.send(PlayerLoaded, {});
        java.send(ChatMessage, {
            message: 'hello',
            timestamp: 0n,
            salt: 0n,
            signature: null,
            lastSeenOffset: 0,
            acknowledged: Buffer.alloc(3),
            checksum: 0
        });
        // Two changes before the input step: the second, back to the join's radius, is asked for
        // too, or the first would be the one left applied.
        java.send(PlayClientInformation, { ...SETTINGS, viewDistance: 8 });
        java.send(PlayClientInformation, { ...SETTINGS, viewDistance: 6 });
        java.send(ConfirmTeleportation, { teleportId: 1, x: 8.5, y: -60, z: 8.5, yaw: 90, pitch: 0 });
        java.send(MovePlayerPos, { x: 16.5, y: -60, z: 8.5, flags: MOVE_ON_GROUND });
        await expect.poll(() => did.at(-1)).toBe('move 16.5 -60 true true');

        // Moved elsewhere, as a respawn or a teleport moves the player: the client confirms where
        // it now stands, and a turn on the spot moves the player from there.
        java.send(ConfirmTeleportation, { teleportId: 2, x: 40.5, y: 70, z: 8.5, yaw: 0, pitch: 0 });
        java.send(MovePlayerRot, { yaw: 0, pitch: 0, flags: MOVE_ON_GROUND });
        await expect.poll(() => did.at(-1)).toBe('move 40.5 70 true true');

        // Off the ground and up is a jump, which a Java client sends no packet for. The held keys
        // and a sprint arrive in packets of their own.
        java.send(MovePlayerPos, { x: 40.5, y: 70.4, z: 8.5, flags: 0 });
        java.send(PlayerInput, { flags: PlayerInputFlag.Jump | PlayerInputFlag.Shift });
        java.send(PlayerCommand, { entityId: 7, action: PlayerCommandAction.StartSprinting, data: 0 });
        // A double tap of jump in creative, which starts flying.
        java.send(PlayerAbilitiesServerbound, { flags: JavaAbilityFlag.Flying });
        // Middle clicks on a block and on an entity, which name the entity by its runtime id.
        java.send(PickItemFromBlock, { position: { x: 1, y: -60, z: 2 }, includeData: true });
        java.send(PickItemFromEntity, { entityId: 12, includeData: false });
        // A hit and the swing that came with it, and a use on an entity, the off hand's use being
        // the main hand's that did nothing, then a draw at nothing and its release.
        java.send(Attack, { entityId: 12 });
        java.send(Punch, {});
        // The F3+F4 switcher's spectator, Java's 3, which is Bedrock's 6.
        java.send(ChangeGameMode, { mode: 3 });
        // The options screen's difficulty, an id past the four wrapping to easy.
        java.send(ChangeDifficultyServerbound, { difficulty: 5 });
        java.send(Interact, { entityId: 13, hand: JavaHand.Off, location: { x: 0, y: 1, z: 0 }, sneaking: false });
        java.send(Interact, { entityId: 12, hand: JavaHand.Main, location: { x: 0, y: 1, z: 0 }, sneaking: false });
        java.send(UseItem, { hand: JavaHand.Main, sequence: 3, yaw: 0, pitch: 0 });
        java.send(PlayerAction, {
            status: PlayerActionStatus.ReleaseUseItem,
            position: { x: 0, y: 0, z: 0 },
            face: 0,
            sequence: 0
        });
        // A recipe book the player filtered, and a book type past the four, which names none.
        java.send(RecipeBookChangeSettings, { bookType: JavaRecipeBookType.Smoker, isOpen: true, isFiltering: true });
        java.send(RecipeBookChangeSettings, { bookType: 9, isOpen: true, isFiltering: true });
        // A signed book, one in the off hand the server's inventory has no slot for, and the
        // edits of a command block and of a cart.
        java.send(EditBook, { slot: 2, pages: ['hi'], title: 'Diary' });
        java.send(EditBook, { slot: 40, pages: ['hi'], title: null });
        java.send(SetCommandBlock, {
            position: { x: 1, y: 64, z: 2 },
            command: 'say hi',
            mode: JavaCommandBlockMode.Auto,
            flags: JavaCommandBlockFlag.Conditional
        });
        java.send(SetCommandMinecart, { entityId: 9, command: 'say hi', trackOutput: true });
        // A sign's front, its formatting codes stripped.
        java.send(SignUpdate, {
            position: { x: 3, y: 64, z: 3 },
            lines: ['§chi', 'there', '', ''],
            slot: JavaSignTextSlot.Front
        });
        // A structure block saved: its settings, then the save.
        java.send(SetStructureBlock, {
            position: { x: 4, y: 64, z: 4 },
            updateType: JavaStructureUpdateType.SaveArea,
            mode: 0,
            name: 'house',
            offsetX: 0,
            offsetY: 1,
            offsetZ: 0,
            sizeX: 5,
            sizeY: 5,
            sizeZ: 5,
            mirror: 0,
            rotation: 0,
            data: '',
            integrity: 1,
            seed: 0n,
            flags: 0
        });
        await expect
            .poll(() => did.at(-1))
            .toBe(
                'intent {"kind":"useStructureBlock","position":{"x":4,"y":64,"z":4},"structure":"house","operation":"save"}'
            );
        java.destroy();
        await leaving;

        expect(did).toEqual([
            'join Steve offline sv_SE',
            'show world 6',
            'announce',
            'intent {"kind":"playerInitialized"}',
            'intent {"kind":"chat","message":"hello"}',
            'intent {"kind":"setViewDistance","radius":8,"maxRadius":0}',
            'intent {"kind":"setViewDistance","radius":6,"maxRadius":0}',
            'move 16.5 -60 true true',
            'move 40.5 70 true true',
            'move 40.5 70.4 false false',
            'intent {"kind":"jump"}',
            'intent {"kind":"holdButtons","jump":true,"sneak":true}',
            'intent {"kind":"setSneaking","sneaking":true}',
            // The movement keys the same input holds, which steer what the player rides.
            'intent {"kind":"holdMoveKeys","forward":false,"backward":false,"left":false,"right":false}',
            'intent {"kind":"setSprinting","sprinting":true}',
            'intent {"kind":"setFlying","flying":true}',
            'intent {"kind":"pickBlock","position":{"x":1,"y":-60,"z":2},"withData":true}',
            'intent {"kind":"pickEntity","target":"12n","withData":false}',
            'intent {"kind":"attackEntity","target":"12n"}',
            'intent {"kind":"animate","animation":"swing","data":0,"swingSource":null}',
            'intent {"kind":"changeGameMode","gamemode":6}',
            'intent {"kind":"setDifficulty","difficulty":1}',
            'intent {"kind":"interactEntity","target":"12n"}',
            'intent {"kind":"useItem","held":false}',
            'intent {"kind":"releaseItem","action":"release"}',
            'intent {"kind":"setRecipeBook","book":"smoker","open":true,"filtering":true}',
            'intent {"kind":"editBook","slot":2,"edit":{"kind":"setPages","pages":["hi"],"title":"Diary"}}',
            'intent {"kind":"editCommandBlock","position":{"x":1,"y":64,"z":2},"mode":"repeat","conditional":true,"needsRedstone":true,"command":"say hi","trackOutput":false}',
            'intent {"kind":"editCommandMinecart","target":"9n","command":"say hi","trackOutput":true}',
            'intent {"kind":"editSign","position":{"x":3,"y":64,"z":3},"front":"hi\\nthere\\n\\n"}',
            'intent {"kind":"editStructureBlock","position":{"x":4,"y":64,"z":4},"structure":"house"}',
            'intent {"kind":"useStructureBlock","position":{"x":4,"y":64,"z":4},"structure":"house","operation":"save"}',
            'leave'
        ]);
    });

    it('reads the next packet while an input waits for its step, and answers a dig once the dig applied', async () => {
        transport = new TcpTransport(new ConnectionIds(), quiet);
        const queued: string[] = [];
        const apply: (() => void)[] = [];
        const session = seated({
            yaw: 0,
            pitch: 0,
            getVelocity: () => ({ x: 0, y: 0, z: 0 }),
            gamemode: Gametype.CREATIVE,
            getPosition: () => new Vector3(8.5, -60 + EYE_HEIGHT, 8.5)
        });
        // Inputs wait for an input step that only the test runs.
        const held = (what: string) => {
            queued.push(what);
            return new Promise<void>((resolve) => apply.push(resolve));
        };
        new JavaConnections(transport, {
            status,
            brand: 'JSPrismarine',
            onlineMode: () => false,
            compressionThreshold: () => 256,
            keepAliveIntervalMs: () => 15_000,
            enforcesSecureChat: () => false,
            secureChat: () => false,
            log: quiet,
            world: {
                players: {
                    refusalOf: async () => undefined,
                    join: async (_profile, _verified, _id, _address, _locale, _skinParts, send) => ({
                        session: session(send),
                        feet: { x: 8.5, y: -60, z: 8.5 },
                        dimension: OVERWORLD
                    }),
                    showWorld: async () => {},
                    announce: async () => {},
                    intent: async (_session, intent) => held(intent.kind),
                    shareChatSession: () => {},
                    borrowsAt: () => false,
                    leave: async () => {}
                },
                viewDistance: () => 0,
                maxPlayers: () => 20,
                joinSettings: () => JOIN_SETTINGS
            }
        });
        await transport.listen('127.0.0.1', 0);
        const java = await configuring(transport.port()!);
        await java.receive(ClientboundPluginMessage);
        await java.receive(FeatureFlags);
        java.send(ServerboundKnownPacks, await java.receive(ClientboundKnownPacks));
        for (const _ of CONFIGURATION.registries) await java.receive(RegistryData);
        await java.receive(UpdateTags);
        await java.receive(FinishConfiguration);
        java.send(AcknowledgeFinishConfiguration, {});
        for (const opening of [PlayLogin, ServerData, SynchronizePlayerPosition, GameEvent, SetEntityData]) {
            await java.receive(opening);
        }

        java.send(PlayerLoaded, {});
        java.send(PlayerAction, {
            status: PlayerActionStatus.StartDestroyBlock,
            position: { x: 8, y: -61, z: 8 },
            face: 1,
            sequence: 3
        });
        java.send(MovePlayerPos, { x: 8.5, y: -60, z: 9.5, flags: MOVE_ON_GROUND });
        // The ack waits for the dig, but the move behind it was read without waiting for either.
        await expect.poll(() => queued).toEqual(['playerInitialized', 'mineBlock', 'move']);

        for (const step of apply) step();
        expect(await java.receive(BlockChangedAck)).toEqual({ sequence: 3 });
        java.destroy();
    });

    it('shows everyone the skin parts a client changes while its player joins, once it is in the world', async () => {
        transport = new TcpTransport(new ConnectionIds(), quiet);
        const session = seated({
            yaw: 0,
            pitch: 0,
            getVelocity: () => ({ x: 0, y: 0, z: 0 }),
            gamemode: Gametype.CREATIVE,
            getPosition: () => new Vector3(8.5, -60 + EYE_HEIGHT, 8.5)
        });
        const joining: number[] = [];
        const shown: number[] = [];
        let finishJoin: () => void = () => {};
        const joinHeld = new Promise<void>((resolve) => (finishJoin = resolve));
        new JavaConnections(transport, {
            status,
            brand: 'JSPrismarine',
            onlineMode: () => false,
            compressionThreshold: () => 256,
            keepAliveIntervalMs: () => 15_000,
            enforcesSecureChat: () => false,
            secureChat: () => false,
            log: quiet,
            world: {
                players: {
                    refusalOf: async () => undefined,
                    join: async (_profile, _verified, _id, _address, _locale, skinParts, send) => {
                        joining.push(skinParts ?? -1);
                        await joinHeld;
                        return { session: session(send), feet: { x: 8.5, y: -60, z: 8.5 }, dimension: OVERWORLD };
                    },
                    showWorld: async () => {},
                    announce: async () => {},
                    intent: async (_session, intent) => {
                        if (intent.kind === 'setSkinParts' && 'parts' in intent) shown.push(Number(intent.parts));
                    },
                    shareChatSession: () => {},
                    borrowsAt: () => false,
                    leave: async () => {}
                },
                viewDistance: () => 0,
                maxPlayers: () => 20,
                joinSettings: () => JOIN_SETTINGS
            }
        });
        await transport.listen('127.0.0.1', 0);
        const java = await configuring(transport.port()!);
        await java.receive(ClientboundPluginMessage);
        await java.receive(FeatureFlags);
        java.send(ConfigurationClientInformation, SETTINGS);
        java.send(ServerboundKnownPacks, await java.receive(ClientboundKnownPacks));
        for (const _ of CONFIGURATION.registries) await java.receive(RegistryData);
        await java.receive(UpdateTags);
        await java.receive(FinishConfiguration);
        java.send(AcknowledgeFinishConfiguration, {});
        await expect.poll(() => joining).toEqual([0x7f]);

        // Only the cape, set while the player is still being built. The connection reads its
        // frames in order, so the change is read once the join is done, and applies then.
        java.send(PlayClientInformation, { ...SETTINGS, modelCustomisation: 0x01 });
        finishJoin();
        for (const opening of [PlayLogin, ServerData, SynchronizePlayerPosition, GameEvent]) {
            await java.receive(opening);
        }

        expect((await java.receive(SetEntityData)).entries[0]?.value).toBe(0x7f);
        await expect.poll(() => shown).toEqual([0x01]);
        java.destroy();
    });

    it('disconnects a player in play with the reason the world hangs up with, and closes the connection', async () => {
        transport = new TcpTransport(new ConnectionIds(), quiet);
        let hangUp: (reason: JavaText) => Promise<void> = async () => {};
        let left: () => void = () => {};
        const leaving = new Promise<void>((resolve) => (left = resolve));
        const session = seated({
            yaw: 0,
            pitch: 0,
            getVelocity: () => ({ x: 0, y: 0, z: 0 }),
            gamemode: Gametype.CREATIVE,
            getPosition: () => new Vector3(8.5, -60 + EYE_HEIGHT, 8.5)
        });
        new JavaConnections(transport, {
            status,
            brand: 'JSPrismarine',
            onlineMode: () => false,
            compressionThreshold: () => 256,
            keepAliveIntervalMs: () => 15_000,
            enforcesSecureChat: () => false,
            secureChat: () => false,
            log: quiet,
            world: {
                players: {
                    refusalOf: async () => undefined,
                    join: async (_profile, _verified, _id, _address, _locale, _skinParts, send, close) => {
                        hangUp = close;
                        return { session: session(send), feet: { x: 8.5, y: -60, z: 8.5 }, dimension: OVERWORLD };
                    },
                    showWorld: async () => {},
                    announce: async () => {},
                    intent: async () => {},
                    shareChatSession: () => {},
                    borrowsAt: () => false,
                    leave: async () => left()
                },
                viewDistance: () => 0,
                maxPlayers: () => 20,
                joinSettings: () => JOIN_SETTINGS
            }
        });
        await transport.listen('127.0.0.1', 0);
        const java = await configuring(transport.port()!);
        await java.receive(ClientboundPluginMessage);
        await java.receive(FeatureFlags);
        java.send(ServerboundKnownPacks, await java.receive(ClientboundKnownPacks));
        for (const _ of CONFIGURATION.registries) await java.receive(RegistryData);
        await java.receive(UpdateTags);
        await java.receive(FinishConfiguration);
        java.send(AcknowledgeFinishConfiguration, {});
        await java.receive(PlayLogin);

        await hangUp({ translate: 'multiplayer.disconnect.duplicate_login' });

        for (const opening of [ServerData, SynchronizePlayerPosition, GameEvent, SetEntityData]) {
            await java.receive(opening);
        }
        expect(await java.receive(PlayDisconnect)).toEqual({
            reason: { translate: 'multiplayer.disconnect.duplicate_login' }
        });
        await java.closed;
        await leaving;
    });

    it('ends the join of a client without the pack the registries come from', async () => {
        const port = await listen();
        const java = await configuring(port);
        await java.receive(ClientboundPluginMessage);
        await java.receive(FeatureFlags);
        await java.receive(ClientboundKnownPacks);

        java.send(ServerboundKnownPacks, { packs: [] });

        const { reason } = await java.receive(ConfigurationDisconnect);
        expect(reason).toContain('minecraft:core');
        await java.closed;
    });

    it('gives the offline UUID the vanilla server gives the same name', () => {
        // `UUID.nameUUIDFromBytes("OfflinePlayer:Notch")`, as a vanilla offline server derives it.
        expect(offlineUuid('Notch')).toBe('b50ad385-829d-3141-a216-7e7d7539ba7f');
    });

    it.runIf(RSA_RELEASE !== undefined)(
        'logs a 26.3 player in online with the profile Mojang holds, encrypted from the encryption response on',
        async () => {
            // `runIf` skips the test without one; this narrows it for the compiler.
            const release = RSA_RELEASE;
            if (release === undefined) return;
            const mojang: JavaProfile = {
                id: '069a79f4-44e9-4726-a5be-fca90e38aaf5',
                name: 'Notch',
                properties: [{ name: 'textures', value: 'e30=', signature: 'c2ln' }]
            };
            const port = await listen({ onlineMode: true, mojang });
            const java = await javaClient(port, release);

            java.send(Intention, handshake(ClientIntent.Login, port, release.protocolVersion));
            java.send(LoginStart, { name: 'Notch', profileId: mojang.id });
            const request = await java.receive(EncryptionRequest);
            const secret = randomBytes(16);
            const key = {
                key: request.publicKey,
                format: 'der' as const,
                type: 'spki' as const,
                padding: constants.RSA_PKCS1_PADDING
            };
            java.send(
                EncryptionResponse,
                rsaEncryptionResponse(publicEncrypt(key, secret), publicEncrypt(key, request.verifyToken))
            );
            java.encrypt(secret);
            java.compress((await java.receive(SetCompression)).threshold);

            expect(request).toMatchObject({ serverId: '', shouldAuthenticate: true });
            expect(await java.receive(LoginSuccess)).toMatchObject({
                uuid: mojang.id,
                username: 'Notch',
                properties: mojang.properties
            });
            expect(asked).toEqual([{ name: 'Notch', hash: serverHash('', secret, request.publicKey) }]);
            java.destroy();
        }
    );

    it('refuses a login the server turns away in vanilla words, before compression', async () => {
        transport = new TcpTransport(new ConnectionIds(), quiet);
        const joins: string[] = [];
        new JavaConnections(transport, {
            status,
            brand: 'JSPrismarine',
            onlineMode: () => false,
            compressionThreshold: () => 256,
            keepAliveIntervalMs: () => 15_000,
            enforcesSecureChat: () => false,
            secureChat: () => false,
            log: quiet,
            world: {
                players: {
                    refusalOf: async () => ({ kind: 'banned', reason: 'griefing' }),
                    join: async (profile) => {
                        joins.push(profile.name);
                        return undefined;
                    },
                    showWorld: async () => {},
                    announce: async () => {},
                    intent: async () => {},
                    shareChatSession: () => {},
                    borrowsAt: () => false,
                    leave: async () => {}
                },
                viewDistance: () => 0,
                maxPlayers: () => 20,
                joinSettings: () => JOIN_SETTINGS
            }
        });
        await transport.listen('127.0.0.1', 0);
        const port = transport.port()!;
        const java = await javaClient(port);

        java.send(Intention, handshake(ClientIntent.Login, port));
        java.send(LoginStart, { name: 'Steve', profileId: offlineUuid('Steve') });

        expect(JSON.parse((await java.receive(LoginDisconnect)).reason)).toEqual({
            translate: 'multiplayer.disconnect.banned.reason',
            with: ['griefing']
        });
        await java.closed;
        expect(joins).toEqual([]);
    });

    it('reports a login the server fails to handle before it sent the client anything', async () => {
        transport = new TcpTransport(new ConnectionIds(), quiet);
        const warnings: string[] = [];
        new JavaConnections(transport, {
            status,
            brand: 'JSPrismarine',
            onlineMode: () => false,
            compressionThreshold: () => 256,
            keepAliveIntervalMs: () => 15_000,
            enforcesSecureChat: () => false,
            secureChat: () => false,
            log: { ...quiet, warn: (message: string) => void warnings.push(message) },
            world: {
                players: {
                    refusalOf: async () => {
                        throw new TypeError('the ban list could not be read');
                    },
                    join: async () => undefined,
                    showWorld: async () => {},
                    announce: async () => {},
                    intent: async () => {},
                    shareChatSession: () => {},
                    borrowsAt: () => false,
                    leave: async () => {}
                },
                viewDistance: () => 0,
                maxPlayers: () => 20,
                joinSettings: () => JOIN_SETTINGS
            }
        });
        await transport.listen('127.0.0.1', 0);
        const port = transport.port()!;
        const java = await javaClient(port);

        java.send(Intention, handshake(ClientIntent.Login, port));
        java.send(LoginStart, { name: 'Steve', profileId: offlineUuid('Steve') });

        await java.closed;
        expect(warnings).toEqual([
            expect.stringContaining('The server could not handle what the client sent in its login phase.')
        ]);
    });

    it.runIf(RSA_RELEASE !== undefined)('refuses a 26.3 player Mojang has no record of joining', async () => {
        // `runIf` skips the test without one; this narrows it for the compiler.
        const release = RSA_RELEASE;
        if (release === undefined) return;
        const port = await listen({ onlineMode: true });
        const java = await javaClient(port, release);

        java.send(Intention, handshake(ClientIntent.Login, port, release.protocolVersion));
        java.send(LoginStart, { name: 'Notch', profileId: offlineUuid('Notch') });
        const request = await java.receive(EncryptionRequest);
        const secret = randomBytes(16);
        const key = {
            key: request.publicKey,
            format: 'der' as const,
            type: 'spki' as const,
            padding: constants.RSA_PKCS1_PADDING
        };
        java.send(
            EncryptionResponse,
            rsaEncryptionResponse(publicEncrypt(key, secret), publicEncrypt(key, request.verifyToken))
        );
        java.encrypt(secret);

        expect(JSON.parse((await java.receive(LoginDisconnect)).reason)).toEqual({
            translate: 'multiplayer.disconnect.unverified_username'
        });
        await java.closed;
    });

    it('tells a client of another release which release the server speaks', async () => {
        const port = await listen();
        const java = await javaClient(port);

        // Older than every release the server speaks.
        const older = Math.min(...JAVA_RELEASES.map(({ protocolVersion }) => protocolVersion)) - 1;
        java.send(Intention, handshake(ClientIntent.Login, port, older));

        expect(JSON.parse((await java.receive(LoginDisconnect)).reason)).toEqual({
            translate: 'multiplayer.disconnect.outdated_client',
            with: [NEWEST_JAVA_RELEASE.minecraftVersion]
        });
        await java.closed;
    });

    it('hangs up on a client that acknowledges a configuration the server has not finished', async () => {
        const port = await listen();
        const java = await configuring(port);
        await java.receive(ClientboundPluginMessage);
        await java.receive(FeatureFlags);
        await java.receive(ClientboundKnownPacks);

        java.send(AcknowledgeFinishConfiguration, {});

        await java.closed;
        // A vanilla client keeps to the order, so a packet out of it is more likely the server's mistake.
        expect(warned).toEqual([
            expect.stringContaining('The server could not handle what the client sent in its configuration phase.')
        ]);
    });

    /**
     * A login timer the test runs by hand, with each deadline it was asked for, and promises that
     * settle once the first deadline is set and once one is canceled.
     */
    const manualLoginTimer = () => {
        const deadlines: { readonly run: () => void; readonly ms: number }[] = [];
        const started = Promise.withResolvers<void>();
        const canceled = Promise.withResolvers<void>();
        const timer: LoginTimer = (run, ms) => {
            deadlines.push({ run, ms });
            started.resolve();
            return () => canceled.resolve();
        };
        return { deadlines, timer, started: started.promise, canceled: canceled.promise };
    };

    it('tells a client that has not logged in by its deadline it took too long, and hangs up', async () => {
        const { deadlines, timer } = manualLoginTimer();
        const port = await listen({ loginTimer: timer });
        const java = await javaClient(port);
        java.send(Intention, handshake(ClientIntent.Login, port));
        java.send(LoginStart, { name: 'Steve', profileId: offlineUuid('Steve') });
        // Logged in, but never acknowledged.
        const { threshold } = await java.receive(COMPRESSION);
        if (COMPRESSION === SetCompression) java.compress(threshold);
        await java.receive(LoginSuccess);
        expect(deadlines.map(({ ms }) => ms)).toEqual([JAVA_LOGIN_TIMEOUT_MS]);

        deadlines[0]?.run();

        expect(JSON.parse((await java.receive(LoginDisconnect)).reason)).toEqual({
            translate: 'multiplayer.disconnect.slow_login'
        });
        await java.closed;
    });

    it('closes a connection that sends nothing by its login deadline', async () => {
        const { deadlines, timer, started } = manualLoginTimer();
        const port = await listen({ loginTimer: timer });
        const java = await javaClient(port);
        await started;

        deadlines[0]?.run();

        await java.closed;
    });

    it('leaves a client that reached its configuration open when its login deadline runs out', async () => {
        const { deadlines, timer } = manualLoginTimer();
        const port = await listen({ loginTimer: timer });
        const java = await configuring(port);
        await java.receive(ClientboundPluginMessage);
        await java.receive(FeatureFlags);
        const known = await java.receive(ClientboundKnownPacks);

        deadlines[0]?.run();
        java.send(ServerboundKnownPacks, known);

        // Answered after the deadline ran out, so the connection is still open.
        await java.receive(RegistryData);
        java.destroy();
    });

    it('cancels the login deadline of a connection that closes', async () => {
        const { timer, started, canceled } = manualLoginTimer();
        const port = await listen({ loginTimer: timer });
        const java = await javaClient(port);
        await started;

        java.destroy();

        await canceled;
    });

    it('hangs up on a packet its phase has no place for', async () => {
        const port = await listen();
        const java = await javaClient(port);

        java.send(PingRequest, { timestamp: 1n });

        await java.closed;
        expect(warned).toEqual([]);
    });

    it('drops a client whose Login Start does not fit its release without reporting a server error', async () => {
        const port = await listen();
        const java = await javaClient(port);
        java.send(Intention, handshake(ClientIntent.Login, port));

        // 1.19.3 to 1.20.1 put a boolean before the UUID, as server scanners still send it.
        const loginStart = encodeJavaPacket(NEWEST_JAVA_RELEASE, LoginStart, {
            name: 'Steve',
            profileId: offlineUuid('Steve')
        });
        java.sendPacket(Buffer.concat([loginStart, Buffer.of(1)]));

        await java.closed;
        expect(warned).toEqual([]);
    });

    it('ignores the Login Start a client of another release sent before it read its refusal', async () => {
        const port = await listen();
        const disconnected = Promise.withResolvers<void>();
        transport?.onDisconnect(() => disconnected.resolve());
        const java = await javaClient(port);
        const older = Math.min(...JAVA_RELEASES.map(({ protocolVersion }) => protocolVersion)) - 1;
        java.send(Intention, handshake(ClientIntent.Login, port, older));

        // 1.19.3 to 1.20.1 write a lone false after the name when the client gives no UUID.
        const loginStart = encodeJavaPacket(NEWEST_JAVA_RELEASE, LoginStart, {
            name: 'FourteenLetter',
            profileId: offlineUuid('FourteenLetter')
        });
        java.sendPacket(Buffer.concat([loginStart.subarray(0, -16), Buffer.of(0)]));

        expect(JSON.parse((await java.receive(LoginDisconnect)).reason)).toMatchObject({
            translate: 'multiplayer.disconnect.outdated_client'
        });
        await disconnected.promise;
        expect(warned).toEqual([]);
    });

    it('reports a client that hangs up during its configuration as a failed join, with a link to file it', async () => {
        const port = await listen();
        const java = await configuring(port);
        await java.receive(ClientboundPluginMessage);

        java.destroy();

        const line = await warning.promise;
        expect(warned).toHaveLength(1);
        expect(line).toContain('Steve (127.0.0.1:');
        expect(line).toContain('The client closed the connection during the join');
        const url = new URL(line.slice(line.indexOf('https://')));
        expect(url.searchParams.get('title')).toBe(
            `Bug: Java ${NEWEST_JAVA_RELEASE.minecraftVersion} client fails to join: The client closed the connection during the join, as a Java client does when it cannot read a packet`
        );
        expect(url.searchParams.get('body')).toContain('- Join phase: configuration');
        // The packets the server sent before the client hung up.
        expect(url.searchParams.get('body')).toContain(COMPRESSION.name);
        // The issue is public, so it does not name the player.
        expect(url.searchParams.get('body')).not.toContain('Steve');
    });
});

describe('JavaConnections compression', () => {
    it('compresses nothing when the threshold is 0, as for Bedrock', async () => {
        const transport = new TcpTransport(new ConnectionIds(), quiet);
        new JavaConnections(transport, {
            status,
            brand: 'JSPrismarine',
            onlineMode: () => false,
            compressionThreshold: () => 0,
            keepAliveIntervalMs: () => 15_000,
            enforcesSecureChat: () => false,
            secureChat: () => false,
            log: quiet
        });
        await transport.listen('127.0.0.1', 0);
        const port = transport.port()!;
        const java = await javaClient(port);

        java.send(Intention, {
            protocolVersion: NEWEST_JAVA_RELEASE.protocolVersion,
            serverAddress: 'localhost',
            serverPort: port,
            intent: ClientIntent.Login
        });
        java.send(LoginStart, { name: 'Steve', profileId: offlineUuid('Steve') });

        expect((await java.receive(LoginSuccess)).username).toBe('Steve');
        java.destroy();
        transport.close();
    });
});

describe('JavaConnections session id', () => {
    it('gives every login on one server the same session id', async () => {
        const transport = new TcpTransport(new ConnectionIds(), quiet);
        new JavaConnections(transport, {
            status,
            brand: 'JSPrismarine',
            onlineMode: () => false,
            compressionThreshold: () => 256,
            keepAliveIntervalMs: () => 15_000,
            enforcesSecureChat: () => false,
            secureChat: () => false,
            log: quiet
        });
        await transport.listen('127.0.0.1', 0);
        const port = transport.port()!;
        const loginAs = async (name: string) => {
            const java = await javaClient(port);
            java.send(Intention, {
                protocolVersion: NEWEST_JAVA_RELEASE.protocolVersion,
                serverAddress: 'localhost',
                serverPort: port,
                intent: ClientIntent.Login
            });
            java.send(LoginStart, { name, profileId: offlineUuid(name) });
            const { sessionId } = await finishOfflineLogin(java);
            java.destroy();
            return sessionId;
        };

        try {
            expect(await loginAs('Steve')).toBe(await loginAs('Alex'));
        } finally {
            transport.close();
        }
    });
});
