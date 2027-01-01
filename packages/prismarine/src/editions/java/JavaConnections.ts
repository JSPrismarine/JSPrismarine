/**
 * Each Java Edition connection from its handshake to the play phase
 * ([ADR 0026](../../../../../docs/adr/0026-java-is-a-second-protocol-family-over-one-world.md)):
 * a server list ping, or a login that verifies the player with Mojang when `online-mode` is on,
 * turns on encryption and compression, configures the client and joins the player to the world.
 *
 * Each frame goes to the handler of the packet its id names in the connection's phase and release,
 * as a Bedrock packet goes to the handler registered under its name; the handlers live under
 * `handler/`.
 */
import { generateKeyPairSync, randomUUID } from 'node:crypto';

import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';
import type { Logger } from '@jsprismarine/logger';
import { decodeJavaPacket, readJavaPacketId } from '@jsprismarine/protocol/java/packet/JavaPacket';
import { decompressFrame } from '@jsprismarine/protocol/java/wire/compression';
import type { JavaProtocol } from '@jsprismarine/protocol/java/versions/javaRelease';

import { errorMessage } from '../../utils/errorMessage';
import type { KeepAliveTimer } from '../../player/KeepAlive';
import type PlayerSession from '../../player/PlayerSession';
import type { ConnectionId } from '../../network/transport/ConnectionId';
import type { TcpTransportConnection } from '../../network/transport/TcpTransport';
import type { Transport } from '../../network/transport/Transport';
import type { JavaCustomItems } from './JavaCustomItems';
import type { EditionTranslation } from './editionTranslation';
import { javaItemTranslation } from './editionTranslation';
import { CONFIGURATION_HANDLERS } from './handler/configurationHandlers';
import type { JavaServices } from './handler/JavaPacketHandler';
import { JavaPacketHandlers } from './handler/JavaPacketHandler';
import { LOGIN_HANDLERS, refuseLogin } from './handler/loginHandlers';
import { PLAY_HANDLERS } from './handler/playHandlers';
import { STATUS_HANDLERS } from './handler/statusHandlers';
import type { JavaResourcePackOffer } from './javaResourcePack';
import { RESOURCE_PACK_HANDLERS, updateResourcePack } from './javaResourcePack';
import { hasJoined } from './javaAuth';
import { JavaConnection, translated } from './JavaConnection';
import type { JavaPlayers } from './javaPlayers';

/** What a server list ping shows, read when the ping arrives: the RakNet pong's server name. */
export interface JavaStatusSource {
    /**
     * @param client - The IP address of the client that asked for the server list entry, which counts
     *   as its refresh. Left out for a player who joins, which is no refresh.
     */
    getMotd(client?: string): string;
    /** Players of both editions. */
    getOnlinePlayerCount(): number;
    getMaxPlayerCount(): number;
    /** The icon as a PNG data URL, or undefined for none. */
    getIcon(): string | undefined;
}

/** What the login reads of the server. */
export interface JavaLoginOptions {
    readonly status: JavaStatusSource;
    /** The server's name, which the client's debug screen shows as the brand. */
    readonly brand: string;
    /** Whether a player must prove to Mojang's session server that they own their name. */
    onlineMode(): boolean;
    /**
     * The smallest packet a connection compresses once its login ends, in bytes, which
     * `packet-compression-threshold` sets for both editions; 0 compresses nothing.
     */
    compressionThreshold(): number;
    /** The time between the pings that check a client is still there, in milliseconds; 0 for none. */
    keepAliveIntervalMs(): number;
    /**
     * How long a ping may go unanswered before the client is disconnected, in milliseconds; one
     * interval when left out or 0.
     */
    keepAliveTimeoutMs?(): number;
    /** Runs the keep-alives' pings; the real clock unless a test gives its own. */
    readonly keepAliveTimer?: KeepAliveTimer;
    /**
     * Runs `run` once after `ms` milliseconds and returns what cancels it, for the time a client has
     * to log in; the real clock unless a test gives its own.
     */
    readonly loginTimer?: LoginTimer;
    /**
     * Whether chat must be signed, which a client is told before it joins: a client without a
     * profile key cannot chat, and one that requires secure chat sees the server provides it.
     */
    enforcesSecureChat(): boolean;
    /** Whether a Java player's signed chat reaches other Java players signed. */
    secureChat(): boolean;
    /** Asks the session server; {@link hasJoined} against Mojang unless a test gives another. */
    readonly hasJoined?: typeof hasJoined;
    /**
     * The releases a client may join with, newest first, which a server list ping advertises the
     * first of; `JAVA_RELEASES` when absent. `javaServedReleases` gives a server's.
     */
    releases?(): readonly JavaProtocol[];
    readonly log: Pick<Logger, 'debug' | 'info' | 'warn'>;
    /** The world a player who reaches play is shown; without one, the join ends there. */
    readonly world?: JavaWorldHost;
    /** The converted resource pack a client is pushed as it configures; none when absent. */
    readonly resourcePacks?: JavaResourcePackOffer;
    /** The custom items, which a creative client's stacks name by their models; none when absent. */
    readonly customItems?: Pick<JavaCustomItems, 'identifierOf' | 'stackOf'>;
}

/** What `Login (play)` tells a client of the level its player joins. */
export interface JavaJoinSettings {
    readonly hardcore: boolean;
    /** Every dimension the level has, custom ones included, by the id a Java client names it by. */
    readonly dimensions: readonly string[];
    /** The `reducedDebugInfo` game rule. */
    readonly reducedDebugInfo: boolean;
    /** Whether the client shows a death screen, which the `doImmediateRespawn` game rule turns off. */
    readonly showDeathScreen: boolean;
    /** The `doLimitedCrafting` game rule. */
    readonly doLimitedCrafting: boolean;
}

/** The world a Java player in play joins. */
export interface JavaWorldHost {
    /** The world's Java players, which a player who reaches play joins. */
    readonly players: JavaPlayers;
    /** How many chunks out from the player the client is sent. */
    viewDistance(): number;
    /** What `Login (play)` tells the client of the world the session's player joins. */
    joinSettings(session: PlayerSession): JavaJoinSettings;
    maxPlayers(): number;
}

/** Every handler of what a Java client sends, which the parity suite reads for what a Java client can do. */
export const JAVA_HANDLERS = new JavaPacketHandlers([
    ...STATUS_HANDLERS,
    ...LOGIN_HANDLERS,
    ...CONFIGURATION_HANDLERS,
    ...RESOURCE_PACK_HANDLERS,
    ...PLAY_HANDLERS
]);

/**
 * The phases in which a packet the phase has, but no handler reads, is read past: the client's
 * tick end, a pack status and the like. In the others such a packet, a cookie the server
 * never asked for, has no place.
 */
const READ_PAST: ReadonlySet<JavaConnection['phase']> = new Set(['configuration', 'play']);

/** The phases a client that hangs up in is still joining, unless it loaded the world. */
const JOINING: ReadonlySet<JavaConnection['phase']> = new Set(['configuration', 'play']);

/** Runs `run` once after `ms` milliseconds, and returns what cancels it. */
export type LoginTimer = (run: () => void, ms: number) => () => void;

const realLoginTimer: LoginTimer = (run, ms) => {
    const timer = setTimeout(run, ms);
    // A login's deadline alone never holds the process open.
    timer.unref();
    return () => clearTimeout(timer);
};

/**
 * How long a client has from connecting to reach its configuration, in milliseconds: vanilla's
 * 600 ticks. A connection that idles in its handshake, status or login phase holds a socket and
 * its partial frame until then, and no longer.
 * @javaSee ServerLoginPacketListenerImpl.MAX_TICKS_BEFORE_LOGIN
 */
export const JAVA_LOGIN_TIMEOUT_MS = 30_000;

/** The phases a connection must leave before {@link JAVA_LOGIN_TIMEOUT_MS} runs out. */
const BEFORE_CONFIGURATION: ReadonlySet<JavaConnection['phase']> = new Set(['handshake', 'status', 'login']);

/** Drives each Java Edition connection from its handshake to the play phase. */
export class JavaConnections {
    private readonly connections = new Map<ConnectionId, JavaConnection>();
    /** What cancels each connection's login deadline, until it closes. */
    private readonly loginDeadlines = new Map<ConnectionId, () => void>();
    private readonly services: JavaServices;

    /**
     * Subscribes to the transport's connections and makes the RSA key the logins encrypt with.
     * @param transport - The Java Edition transport.
     * @param options - The status, the online mode and the log.
     */
    public constructor(
        transport: Transport<TcpTransportConnection>,
        private readonly options: JavaLoginOptions
    ) {
        // 1024 bits, as the vanilla server and every client expect.
        const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 1024 });
        const items = new Map<JavaProtocol, EditionTranslation<string, number | undefined>>();
        this.services = {
            options,
            key: { publicDer: publicKey.export({ type: 'spki', format: 'der' }), privateKey },
            askSessionServer: options.hasJoined ?? hasJoined,
            sessionId: randomUUID(),
            itemsOf: (release) => {
                let translation = items.get(release);
                if (translation === undefined) items.set(release, (translation = javaItemTranslation(release.tables)));
                return translation;
            }
        };
        const loginTimer = options.loginTimer ?? realLoginTimer;
        transport.onConnect((transportConnection) => {
            const connection = new JavaConnection(transportConnection, options.log);
            this.connections.set(transportConnection.id, connection);
            this.loginDeadlines.set(
                transportConnection.id,
                loginTimer(() => void this.loginTimedOut(connection), JAVA_LOGIN_TIMEOUT_MS)
            );
        });
        transport.onDisconnect(async (id) => {
            this.loginDeadlines.get(id)?.();
            this.loginDeadlines.delete(id);
            const connection = this.connections.get(id);
            if (connection !== undefined) connection.closed = true;
            // A Java client that cannot read a packet shows a protocol error and hangs up without
            // a word, so a client that hangs up between its login and the world loading most
            // often met something the server sent that it could not take.
            if (connection !== undefined && !connection.hungUp && JOINING.has(connection.phase)) {
                connection.reportJoinFailure(
                    'The client closed the connection during the join, as a Java client does when it cannot read a packet.'
                );
            }
            connection?.keepAlive?.stop();
            this.connections.delete(id);
            // Whether or not the join got as far as a session: one that ended early, replaced by a
            // later login or cancelled by a listener, still holds its place among the sessions.
            if (connection?.phase === 'play') await this.options.world?.players.leave(id);
        });
        transport.onFrame((frame, id) => this.receive(frame, id));
    }

    /**
     * Brings every client in play up to the server's current resource pack, after the installed
     * packs changed: Java applies a new pack while the player plays, which Bedrock cannot.
     */
    public async updateResourcePacks(): Promise<void> {
        const offer = this.options.resourcePacks;
        if (offer === undefined) return;
        for (const connection of this.connections.values()) {
            if (connection.phase === 'play' && !connection.closed) await updateResourcePack(connection, offer);
        }
    }

    /**
     * Closes a connection that is still short of its configuration when its login deadline runs
     * out. One in its login phase is told why, as vanilla tells it.
     * @javaSee ServerLoginPacketListenerImpl.tick()V
     */
    private async loginTimedOut(connection: JavaConnection): Promise<void> {
        this.loginDeadlines.delete(connection.transport.id);
        if (connection.closed || !BEFORE_CONFIGURATION.has(connection.phase)) return;
        this.options.log.debug(
            `Java connection ${connection.transport.id} did not log in within ${JAVA_LOGIN_TIMEOUT_MS} ms; closing it`
        );
        if (connection.phase === 'login') {
            await refuseLogin(connection, translated('multiplayer.disconnect.slow_login'));
            return;
        }
        await connection.close();
    }

    private async receive(frame: Buffer, id: ConnectionId): Promise<void> {
        const connection = this.connections.get(id);
        // A client writes its `Login Start` right behind its handshake, so one refused for its
        // release has already sent it, in a layout the server may not know.
        if (connection === undefined || connection.hungUp) return;
        /** Whether the packet was read, so a failure is the handler's rather than the client's bytes. */
        let read = false;
        try {
            const packet =
                connection.compression === undefined ? frame : decompressFrame(frame, connection.compression);
            const { id: packetId, body } = readJavaPacketId(packet);
            const found = JAVA_HANDLERS.lookup(connection.protocol, connection.phase, packetId);
            if (found.kind === 'handled') {
                const payload = decodeJavaPacket(connection.protocol, found.handler.packet, body);
                read = true;
                return await found.handler.handle(payload, { connection, services: this.services });
            }
            if (found.kind === 'unread' && READ_PAST.has(connection.phase)) return;
            throw new PrismarineNetworkErrors.UnexpectedJavaPacket({ packetId, phase: connection.phase });
        } catch (error) {
            this.options.log.debug(
                `Java connection ${id} sent what its ${connection.phase} phase cannot read: ${errorMessage(error)}`
            );
            // Nothing the server sent can have led to a packet it cannot read that came before the
            // server sent anything, such as a `Login Start` in another release's layout from a
            // server scanner, so that is not the server's fault. Vanilla drops such a client the
            // same way. A handler that fails is still reported, whenever it fails.
            if (read || connection.joinDiagnostics.sent.list().length > 0)
                connection.reportJoinFailure(
                    `The server could not handle what the client sent in its ${connection.phase} phase.`,
                    error
                );
            await connection.close();
        }
    }
}
