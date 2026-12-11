/**
 * Java Edition players in the world: each is a player session like a Bedrock player's, over a
 * connection that drops the Bedrock packets the session still sends, with a Java presenter for
 * what the contract covers. What a Java client sends reaches the world through the same paths a
 * Bedrock client's does: intents run by the same handlers, in the same input step, and movement
 * as the `move` intent ([ADR 0027](../../../../../docs/adr/0027-player-inputs-are-decoded-into-intents.md)).
 */
import { ConnectionContexts } from '../../player/context/connectionContexts';
import { replaceOtherLogins } from '../../player/replaceOtherLogins';
import {
    createDefaultSkinImage,
    DEFAULT_SKIN_RESOURCE_PATCH,
    SKIN_HEIGHT,
    SKIN_WIDTH
} from '@jsprismarine/auth/DefaultSkin';
import { DisconnectReason } from '@jsprismarine/minecraft';
import type { JavaProtocol } from '@jsprismarine/protocol/java/versions/javaRelease';
import { NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import type { JavaText } from '@jsprismarine/protocol/java/wire/javaTypes';
import type { InetAddress } from '@jsprismarine/raknet';
import Skin from '@jsprismarine/protocol/bedrock/wire/structures/skin/Skin';

import type Server from '../../Server';
import type { TranslationKey } from '../../chat/ConsoleText';
import type { PlayerIdentity } from '../../playerIdentity';
import type { LoginRefusal } from '../../player/playerAdmission';
import { loginRefusalOf } from '../../player/playerAdmission';
import { announceArrival, playerArriving } from '../../player/playerArrival';
import { EYE_HEIGHT } from '../../entity/playerEyes';
import { Dimensions } from '../../world/DimensionType';
import { overworldSpawnOf } from '../bedrock/spawnPosition';
import type { Intent, IntentKind } from '../../input/Intent';
import { intentRunnerOf } from '../../input/intentRunner';
import ClientConnection from '../../network/ClientConnection';
import { latestCodec } from '../../network/codec/CodecRegistry';
import { showScoreboard } from '../../command/host/scoreboard';
import type { InputQueue } from '../../input/InputQueue';
import type PlayerSession from '../../player/PlayerSession';
import type { ShownDimension } from '../../player/presenter/SessionPresenter';
import type { ConnectionId } from '../../network/transport/ConnectionId';
import { TransportNames } from '../../network/transport/Transport';
import type { TransportConnection } from '../../network/transport/Transport';
import type { JavaProfile } from './javaAuth';
import type { EditionTranslation } from './editionTranslation';
import { javaBiomeTranslation, javaBlockTranslation, javaItemTranslation } from './editionTranslation';
import type { JavaTexturesProperty } from './javaSkin';
import { DEFAULT_SKIN_ID, fetchJavaSkin, texturesPropertyOf } from './javaSkin';
import type { JavaSend } from './JavaPresenter';
import { JavaPresenter } from './JavaPresenter';
import type { JavaChat } from './javaSecureChat';
import type { JavaChatSession } from '@jsprismarine/protocol/java/packet/play';
import { JavaChunkTranslator } from './javaChunk';

/**
 * The skin Bedrock clients are shown for a Java player whose own cannot be had: the plain
 * humanoid the auth package generates. An offline-mode player has no signed skin, and the
 * texture server can be down or slow.
 */
export const javaPlayerSkin = (): Skin =>
    Skin.fromJWT({
        SkinId: DEFAULT_SKIN_ID,
        CapeId: '',
        SkinResourcePatch: Buffer.from(DEFAULT_SKIN_RESOURCE_PATCH).toString('base64'),
        PlayFabId: '',
        SkinImageHeight: SKIN_HEIGHT,
        SkinImageWidth: SKIN_WIDTH,
        SkinGeometryData: '',
        SkinAnimationData: '',
        CapeImageHeight: 0,
        CapeImageWidth: 0,
        CapeOnClassicSkin: false,
        SkinData: createDefaultSkinImage().toString('base64'),
        CapeData: '',
        PremiumSkin: false,
        PersonaSkin: false,
        SkinColor: '#0',
        ArmSize: 'wide',
        AnimatedImageData: [],
        PersonaPieces: [],
        PieceTintColors: []
    });

/**
 * A transport connection no Bedrock packet leaves by: the Java client reads Java packets only. Its
 * round trip time is the one the Java keep-alives measure, so a Java player has a ping wherever a
 * Bedrock player's transport gives one.
 */
const javaSide = (
    id: ConnectionId,
    address: InetAddress,
    roundTripTime: () => number | undefined
): TransportConnection => ({
    id,
    address,
    capabilities: { encrypted: false, reliableOrdered: true, maxFrameSize: Number.MAX_SAFE_INTEGER },
    transport: TransportNames.java,
    sendFrame: () => {},
    close: () => {},
    roundTripTime
});

/**
 * What a Java client is told for a disconnect: vanilla's own message for a login of the same
 * account elsewhere, on either edition, and the reason as written for anything else.
 */
export const javaDisconnectReason = (reason: string, code?: DisconnectReason): JavaText =>
    code === DisconnectReason.LOGGED_IN_OTHER_LOCATION
        ? { translate: 'multiplayer.disconnect.duplicate_login' satisfies TranslationKey }
        : reason;

/**
 * A Java player's connection. A disconnect, such as a kick or a login of the same account
 * replacing this one, reaches the Java client through `hangUp`, since the Bedrock goodbye the base
 * class sends goes nowhere.
 */
class JavaClientConnection extends ClientConnection {
    public constructor(
        id: ConnectionId,
        address: InetAddress,
        logger: ConstructorParameters<typeof ClientConnection>[1],
        private readonly hangUp: (reason: JavaText) => Promise<void>,
        roundTripTime: () => number | undefined,
        private readonly javaProtocolVersion: number
    ) {
        super(javaSide(id, address, roundTripTime), logger);
    }

    /** The Java protocol version the client's handshake named, not the Bedrock codec's the world encodes with. */
    public override getProtocolVersion(): number {
        return this.javaProtocolVersion;
    }

    public override async disconnect(
        reason = 'disconnect.disconnected',
        _hideReason = true,
        code?: DisconnectReason
    ): Promise<void> {
        try {
            this.closePlayerSession();
        } finally {
            await this.hangUp(javaDisconnectReason(reason, code));
        }
    }
}

/** Java players in the world, for the connections that log them in. */
export interface JavaPlayers {
    /**
     * Whether a login is let in, as a Bedrock login is: the ban list, the allow list and the
     * player limit.
     * @returns Why it is refused, or undefined when it is let in.
     */
    refusalOf(profile: JavaProfile, verified: boolean): Promise<LoginRefusal | undefined>;
    /**
     * Logs a Java player into the world, as a Bedrock login does: their saved record, or the
     * spawn the world places a new player at. It replaces any other connection, of either
     * edition, playing as the same account, as a Bedrock login does, and posts `playerSpawn`.
     * @param address - Where the client connected from.
     * @param locale - The language the client's settings name, as a Bedrock locale, or undefined
     *   when it sent none, which leaves the default.
     * @param skinParts - The parts of its skin the client's settings show, or undefined when it
     *   sent none, which shows them all.
     * @param hangUp - Tells the client why it is disconnected and closes its connection.
     * @param protocolVersion - The Java protocol version the client speaks.
     * @param roundTripTime - The round trip time the connection's keep-alives measure, in
     *   milliseconds, or undefined before the first answer. Left out, the player has no ping.
     * @param release - The release the client speaks, whose ids it is shown the world in; the
     *   newest when left out.
     * @returns The session, where the player's feet are, and the dimension they are in; undefined
     *   when the join ended before the player was in the world, because a later login of the same
     *   account replaced it or a `playerSpawn` listener cancelled it.
     */
    join(
        profile: JavaProfile,
        verified: boolean,
        connection: ConnectionId,
        address: InetAddress,
        locale: string | undefined,
        skinParts: number | undefined,
        send: JavaSend,
        hangUp: (reason: JavaText) => Promise<void>,
        protocolVersion: number,
        chat?: JavaChat,
        roundTripTime?: () => number | undefined,
        release?: JavaProtocol
    ): Promise<
        | {
              readonly session: PlayerSession;
              readonly feet: { x: number; y: number; z: number };
              readonly dimension: ShownDimension;
          }
        | undefined
    >;
    /**
     * Shows the player the world around it: the session sends the chunks within `viewDistance`
     * nearest first, paced by the server's scheduler, as it does a Bedrock player's, and keeps
     * the view up as the player moves, respawns or changes world.
     */
    showWorld(session: PlayerSession, viewDistance: number): Promise<void>;
    /** Tells everyone the player joined, once its client has the world to show the message in. */
    announce(session: PlayerSession): Promise<void>;
    /** Runs an intent the client's packet decoded into, by its lane. */
    intent<K extends IntentKind>(session: PlayerSession, intent: Intent<K>): Promise<void>;
    /**
     * Shares a Java player's chat session with every Java client that lists the player, so their
     * clients can check the player's signed messages.
     * @param session - The player.
     * @param chat - The chat session its client named.
     */
    shareChatSession(session: PlayerSession, chat: JavaChatSession): void;
    /**
     * Whether the block at a position is a custom block state a Java client is sent as a
     * borrowed state, which the client cannot time a break of.
     */
    borrowsAt(
        session: PlayerSession,
        position: { readonly x: number; readonly y: number; readonly z: number }
    ): boolean;
    /** Takes the player out of the world when the connection ends, saving their record. */
    leave(connection: ConnectionId): Promise<void>;
}

/**
 * The account a Java login proved, before any link is resolved.
 * @param profile - The profile the login names.
 * @param verified - Whether Mojang vouched for it, which makes the player a `java` subject rather than `offline`.
 */
const accountOf = (profile: JavaProfile, verified: boolean): PlayerIdentity => ({
    name: profile.name,
    xuid: '',
    uuid: profile.id,
    subject: verified ? { kind: 'java', uuid: profile.id } : { kind: 'offline', name: profile.name, edition: 'java' }
});

/**
 * Shows a joining Java player the state of the level it is in, as vanilla's join does before the
 * chunks: the world border of its dimension, the difficulty, the world spawn a compass points to, the time, the weather under a sky,
 * the tick rate and the scoreboard's display slots. A Bedrock client learns all but the last from
 * its start game packet.
 * @param server - The server.
 * @param session - The player's session.
 * @returns Once every part was sent.
 */
export const showLevelState = async (server: Server, session: PlayerSession): Promise<void> => {
    const world = session.getWorld();
    const control = server.getTickControl();
    const spawn = await overworldSpawnOf(world);
    await Promise.all([
        session.presenter.showWorldBorder(world.getWorldBorder().shown()),
        session.presenter.showDifficulty(server.getConfig().getDifficulty(), server.getConfig().isDifficultyLocked()),
        session.presenter.showWorldSpawn({
            dimension: { id: Dimensions.Overworld.id, bedrockId: Dimensions.Overworld.bedrockId },
            position: { x: Math.floor(spawn.getX()), y: Math.floor(spawn.getY()), z: Math.floor(spawn.getZ()) },
            yaw: 0
        }),
        session.sendTime(),
        world.getDimension().java.hasSkylight
            ? session.presenter.showWeather(undefined, world.getLevel().getWeather().current())
            : Promise.resolve(),
        session.presenter.showTicking({ rate: control.getTickRate(), frozen: control.isFrozen() }),
        showScoreboard(session, world.getLevel().getScoreboard(), false)
    ]);
};

/**
 * The server's Java players.
 * @param server - The server whose world, sessions and handlers they use.
 * @param inputs - The input queue the Bedrock dispatcher holds inputs in, so both editions' inputs
 *   apply in one order.
 * @param fetchSkin - Reads a Java player's own skin for Bedrock clients; Mojang's texture server
 *   unless a test gives another.
 */
export const javaPlayersOf = (
    server: Server,
    inputs: InputQueue,
    fetchSkin: (textures: JavaTexturesProperty) => Promise<Skin | undefined> = (textures) => fetchJavaSkin(textures)
): JavaPlayers => {
    const report = (error: unknown) => server.getLogger().error(error);
    const runIntent = intentRunnerOf(server, inputs, report);
    // One cache of Java block states, items and chunk columns for every Java session of a release,
    // rather than one each: a release's ids are its own.
    const translations = new Map<
        JavaProtocol,
        {
            readonly blocks: EditionTranslation<number, number>;
            readonly items: EditionTranslation<string, number | undefined>;
            readonly columns: JavaChunkTranslator;
        }
    >();
    const translationsOf = (release: JavaProtocol) => {
        let found = translations.get(release);
        if (found === undefined) {
            const blocks = javaBlockTranslation(
                () => server.getContent(),
                { javaStateOf: (runtimeId) => server.getJavaCustomBlocks().javaStateOf(runtimeId, release.tables) },
                release.tables
            );
            found = {
                blocks,
                items: javaItemTranslation(release.tables),
                columns: new JavaChunkTranslator(blocks, javaBiomeTranslation(release.tables), release)
            };
            translations.set(release, found);
        }
        return found;
    };
    // Each Java player's chat session, by its UUID, which a client listing the player is shown.
    const chatSessions = new Map<string, JavaChatSession>();

    return {
        refusalOf: (profile, verified) =>
            loginRefusalOf(
                ConnectionContexts.of(server).loginServices(inputs),
                accountOf(profile, verified),
                server.getConfig().getMaxPlayers()
            ),

        join: async (
            profile,
            verified,
            id,
            address,
            locale,
            skinParts,
            send,
            hangUp,
            protocolVersion,
            chat,
            roundTripTime,
            release = NEWEST_JAVA_RELEASE
        ) => {
            const { blocks, items, columns } = translationsOf(release);
            // A new login starts without a session until its client names one.
            chatSessions.delete(profile.id);
            const connection = new JavaClientConnection(
                id,
                address,
                server.getLogger(),
                hangUp,
                roundTripTime ?? (() => undefined),
                protocolVersion
            );
            connection.codec = latestCodec;
            connection.phase = 'play';
            const login = ConnectionContexts.of(server).loginServices(inputs);
            // A linked account plays as the account it is linked to: the primary's record, key and name.
            const account = login.links.resolve(accountOf(profile, verified));
            const sessions = server.getSessionManager();
            sessions.add(id, connection);
            let settle!: () => void;
            const joined = new Promise<void>((resolve) => {
                settle = resolve;
            });
            try {
                // Before the record is read, so the replaced session has saved it.
                await replaceOtherLogins(login, connection, account, joined);
                const textures = texturesPropertyOf(profile);
                let presenter!: JavaPresenter;
                // The session the presenter's forms belong to, once `prepare` has made it.
                let own: PlayerSession | undefined;
                const session = await login.players.prepare(connection, account, {
                    // Read before the player is listed, so every client is shown the player's own
                    // skin from the start; a texture the server cannot read in time leaves the
                    // default one.
                    dress: async (player) => {
                        if (locale !== undefined) player.locale = locale;
                        player.javaTextures = textures;
                        player.javaSkinParts = skinParts;
                        player.skin =
                            (textures === undefined ? undefined : await fetchSkin(textures)) ?? javaPlayerSkin();
                    },
                    presenterOf: (player) =>
                        (presenter = new JavaPresenter(
                            send,
                            player.getRuntimeId(),
                            blocks,
                            items,
                            columns,
                            server.getJavaCustomItems(),
                            chat,
                            (uuid) => chatSessions.get(uuid),
                            (key) => server.getJavaResourcePacks().addonTextOf(key),
                            release,
                            {
                                busy: () => own?.getOpenBlockContainer() !== undefined,
                                // Run as the client's own answer is, so it settles in the next input step.
                                answer: (answer) => {
                                    if (own !== undefined)
                                        own.released(runIntent(own, { kind: 'answerForm', ...answer }));
                                }
                            }
                        ))
                });
                if (session === null) return undefined;
                own = session;
                // The client hung up while its player was built, and `leave` found no player to
                // take out: this one is taken out instead of being let into the world.
                if (!sessions.has(id)) {
                    await connection.closePlayerSession();
                    return undefined;
                }
                const arrival = playerArriving({ log: server.getLogger(), events: server.getKernel().events }, session);
                if (!arrival.joins) {
                    await arrival.leaving;
                    return undefined;
                }
                session.released(session.addToPlayerList());
                // The client draws its own player's skin from its own tab list entry.
                presenter.listOwnProfile({
                    uuid: profile.id,
                    name: account.name,
                    ...(textures === undefined ? {} : { textures }),
                    gamemode: session.getPlayer().gamemode
                });
                // The position a player holds is their eyes.
                const eyes = session.getPlayer().getPosition();
                // The world the record put the player in, which is not always the level's Overworld.
                return {
                    session,
                    feet: { x: eyes.getX(), y: eyes.getY() - EYE_HEIGHT, z: eyes.getZ() },
                    dimension: session.shownDimension()
                };
            } catch (error) {
                // `leave` runs only for a connection that got a session, so a failed join lets go
                // of the account here, or a later login would try to replace a closed connection.
                sessions.remove(id);
                throw error;
            } finally {
                settle();
            }
        },

        // As a Bedrock client's `RequestChunkRadius` is, in the input step, after the level's state.
        showWorld: (session, viewDistance) =>
            inputs.hold(session.getConnection(), () => {
                if (!session.hasPlayer()) return;
                session.released(showLevelState(server, session));
                session.released(session.setViewDistance(viewDistance));
            }),

        shareChatSession: (session, chat) => {
            const { uuid } = session.identity;
            chatSessions.set(uuid, chat);
            for (const other of server.getSessionManager().getSessions()) {
                if (other.presenter instanceof JavaPresenter) other.presenter.shareChatSession(uuid, chat);
            }
        },

        announce: (session) =>
            announceArrival({ chat: server.getChatManager(), console: server.getConsoleSender() }, session),

        borrowsAt: (session, { x, y, z }) => {
            const runtimeId = session.getWorld().loadedBlockRuntimeIdAt(x, y, z);
            return runtimeId !== undefined && server.getJavaCustomBlocks().javaStateOf(runtimeId) !== undefined;
        },

        // Held under the connection, as a Bedrock client's inputs are and as a replacing login holds
        // the player's removal, so the removal applies behind every input the client sent first.
        intent: runIntent,

        leave: async (id) => {
            const connection = server.getSessionManager().get(id);
            if (connection === null) return;
            await connection.closePlayerSession();
            server.getSessionManager().remove(id);
        }
    };
};
