import type PlayerSession from '../player/PlayerSession';
import type SubClientConnection from './SubClientConnection';

import type { Logger } from '@jsprismarine/logger';
import type { InetAddress, RakNetSession } from '@jsprismarine/raknet';
import { BuildPlatform, DisconnectReason } from '@jsprismarine/minecraft';
import assert from 'assert';
import MinecraftSession from './MinecraftSession';
import { DisconnectPacket } from '@jsprismarine/protocol';
import type { PacketLogFilter } from './PacketLogFilter';
import type { SessionPhase } from './SessionPhase';
import { RakNetTransportConnection } from './transport/RakNetTransport';
import type { ConnectionId } from './transport/ConnectionId';
import type { TransportConnection, TransportName } from './transport/Transport';
import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';
import NetworkStackLatencyPacket from '@jsprismarine/protocol/bedrock/packet/NetworkStackLatencyPacket';
import { englishOf } from '../chat/ConsoleText';
import { KeepAlive } from '../player/KeepAlive';
import { ConnectionActivity, warnConnectionLoss } from './ConnectionLoss';

/**
 * Handles the connection before the player creation itself, very helpful as
 * it helps to not waste resources in case the client trying to connect is simply
 * outdated or sends invalid data during the login handshake.
 */
export default class ClientConnection extends MinecraftSession {
    private playerSession: PlayerSession | null = null;
    public hasCompression = false;

    /** The split screen players sharing this connection, by sub-client id. */
    private readonly subClients = new Map<number, SubClientConnection>();

    /**
     * Where this connection stands in the join exchange. Advanced by the handler that
     * completes each step; the dispatcher drops a packet whose handler does not accept
     * the current phase.
     */
    public phase: SessionPhase = 'handshake';

    /**
     * What remains of the login once the client has answered the encryption handshake.
     * Set by `LoginHandler` when it sends `ServerToClientHandshake`, and run once by
     * `ClientToServerHandshakeHandler`.
     */
    public resumeLogin: (() => Promise<void>) | null = null;

    /**
     * The PlayFab id this connection's login named in its signed client data, empty until a login
     * names one. A split screen player's login must name it as its primary to join in online mode.
     */
    public playFabId = '';

    /** Whether this connection logged in as a Bedrock Editor session. */
    public editorMode = false;

    /** The pings that check the client is still there, once its player is in play. */
    private keepAlive: KeepAlive | undefined;

    /** When the client last sent anything, and who ended the connection, to explain a lost one. */
    private readonly activity = new ConnectionActivity();

    public constructor(
        private readonly transportConnection: TransportConnection,
        logger: Logger,
        logFilter?: PacketLogFilter,
        getCompressionLevel?: () => number,
        getCompressionThreshold?: () => number
    ) {
        super(
            transportConnection,
            logger,
            logFilter,
            undefined,
            undefined,
            undefined,
            getCompressionLevel,
            getCompressionThreshold
        );
    }

    /**
     * @internal
     *
     * Takes ownership of the session built for this connection's player.
     *
     * The session belongs to the connection, which is what the packet dispatcher looks it up
     * on - see `Server`, which routes to `getPlayerSession() ?? this`. It used to be built by
     * the player and merely adopted here, which is what made the player and the session
     * import each other at runtime.
     *
     * @param session - the session built for this connection by `createConnectedPlayer`
     */
    public attachPlayerSession(session: PlayerSession): void {
        assert(this.playerSession === null, 'Player session was already created');

        this.playerSession = session;
    }

    /**
     * Tears the player and its session down together, exactly once.
     *
     * The single teardown entry point: a kick, a transport disconnect and a failed join all
     * arrive here, and whichever gets here first does the work. The session is detached
     * before anything is awaited so that a second caller finds nothing to do. The session's
     * {@link PlayerSession.leave} takes the player down and then itself, even if the player's
     * part fails.
     */
    public closePlayerSession(): void {
        this.keepAlive?.stop();
        // The split screen players go with the player whose connection they share.
        for (const subClient of [...this.subClients.values()]) subClient.closeWithPrimary();
        const session = this.playerSession;
        if (session === null) return;

        this.playerSession = null;
        session.leave();
    }

    /**
     * Starts the pings that check the client is still there, as a Java connection's do, and
     * disconnects a client that leaves one unanswered for the timeout. A Bedrock client answers
     * `NetworkStackLatency` with the flag cleared, and its answer does not always carry the time
     * the ping did, so any answer counts.
     * @param intervalMs - The time between pings; 0 sends none.
     * @param timeoutMs - How long a ping may go unanswered; one interval when 0.
     */
    public startKeepAlive(intervalMs: number, timeoutMs = 0): void {
        this.keepAlive ??= new KeepAlive({
            intervalMs,
            timeoutMs,
            ping: (id) => {
                const ping = new NetworkStackLatencyPacket();
                ping.creationTime = id;
                ping.isFromServer = true;
                // A connection that cannot send has closed, which stops the pings anyway.
                void this.sendDataPacket(ping).catch(() => {});
            },
            timedOut: () => {
                this.activity.keepAliveTimedOut();
                void this.disconnect(englishOf('disconnect.timeout'), false, DisconnectReason.TIMEOUT);
            }
        });
        this.keepAlive.start();
    }

    /** Notes a frame from the client, which the transport has just delivered. */
    public heard(): void {
        this.activity.heard();
    }

    /** Notes that the client said goodbye with a `DisconnectPacket`, so its close is one it meant. */
    public clientLeft(): void {
        this.activity.endedBy('client');
    }

    /**
     * Logs why the client's player lost its connection, when neither side said goodbye and the
     * client's traffic explains it. A client that went quiet, or dropped the connection soon after
     * coming back from being quiet, is warned about; a connection the server ended while the client
     * was still using it is reported with a link to file it.
     * @param log - Where it is logged.
     * @param reason - The reason the transport gave for the close.
     * @returns Whether it was logged.
     */
    public reportConnectionLoss(log: Pick<Logger, 'warn'>, reason: string): boolean {
        const session = this.playerSession;
        if (session === null || !this.hasSpawned()) return false;
        const loss = this.activity.lossOf(reason);
        if (loss === undefined) return false;
        const platform = this.platform();
        warnConnectionLoss(
            log,
            {
                who: `${session.identity.name} (${this.getAddress().toToken()})`,
                minecraftVersions: this.codec.minecraftVersions,
                protocolVersion: this.codec.protocolVersion,
                ...(platform === undefined ? {} : { platform }),
                transport: this.getTransport()
            },
            loss,
            reason
        );
        return true;
    }

    /** The device the client runs on, as its login named it, or undefined before the login. */
    private platform(): string | undefined {
        const os = this.playerSession?.getPlayer().device?.os;
        return os === undefined ? undefined : BuildPlatform[os];
    }

    /** Takes the client's answer to a keep-alive ping. */
    public keepAliveAnswered(): void {
        this.keepAlive?.answered();
    }

    /**
     * The one way out: tells the client why, releases the player, and hangs up on the transport.
     *
     * Awaitable because the caller may be about to close the socket. `Server.shutdown` kicks
     * everyone immediately before `RakNetListener.kill`, and a goodbye that has not been
     * framed yet when the socket goes is a goodbye nobody receives.
     * @param reason - shown to the client unless `hideReason`.
     * @param hideReason - send the disconnect screen with no message on it.
     * @param code - the `DisconnectReason` the client maps to its disconnect screen's error
     * code. Every server-initiated disconnect used to leave it at `UNKNOWN`.
     */
    public async disconnect(
        reason = 'disconnect.disconnected',
        hideReason = true,
        code: DisconnectReason = DisconnectReason.DISCONNECTED
    ): Promise<void> {
        this.activity.endedBy('server');
        const packet = new DisconnectPacket({
            reason: code,
            messages: { skipMessage: hideReason, message: reason, filteredMessage: '' }
        });

        // The goodbye is queued first and the player taken off after it, and the caller waits
        // for the packet: framing can be queued behind a chunk batch still compressing, so
        // hanging up has to wait for the packet rather than race it - a session RakNet has
        // already dropped never frames anything, and the player would be kicked with no reason
        // shown. RakNet holds the session open until the client acknowledges this, so a lost
        // datagram costs a retransmission rather than the reason. NetherNet waits for the
        // acknowledgement before it hangs up, and `finally` waits for that. Before the network
        // settings exchange nothing is compressed, and a deflated goodbye would be read as
        // garbage by a client that has not agreed to compression yet.
        const goodbye = this.sendDataPacket(packet, this.hasCompression, true).finally(() => this.forceDisconnect());
        try {
            this.closePlayerSession();
        } finally {
            await goodbye;
        }
    }

    /**
     * Whether the client's player is in its world. A player is only added to a world once the
     * client reports itself initialized, so a connection whose player is not in one is still
     * joining, or gave up between login and spawn.
     */
    public hasSpawned(): boolean {
        const session = this.playerSession;
        return session !== null && session.getWorld().viewerOf(session.runtimeId) === session;
    }

    /**
     * Logs a join that failed through the server's fault, with a link to report it, once per
     * connection. A connection whose player spawned has joined, and reports nothing.
     * @param log - Where it is logged.
     * @param cause - What went wrong, as one sentence.
     * @param error - The error the server threw, when it threw one.
     * @returns Whether it was logged.
     */
    public reportJoinFailure(log: Pick<Logger, 'warn'>, cause: string, error?: unknown): boolean {
        if (this.hasSpawned()) return false;
        const session = this.playerSession;
        const platform = this.platform();
        const address = this.getAddress().toToken();
        return this.joinDiagnostics.report(log, session === null ? address : `${session.identity.name} (${address})`, {
            edition: 'Bedrock',
            minecraftVersions: this.codec.minecraftVersions,
            protocolVersion: this.codec.protocolVersion,
            ...(platform === undefined ? {} : { platform }),
            phase: this.phase,
            cause,
            ...(error === undefined ? {} : { error })
        });
    }

    public getPlayerSession(): PlayerSession | null {
        return this.playerSession;
    }

    /**
     * The connection that owns the transport: this one, or for a split screen player the one
     * whose player added it.
     */
    public getPrimary(): ClientConnection {
        return this;
    }

    /**
     * @internal
     *
     * Adds a split screen player sharing this connection, which packets stamped with its
     * sub-client id are routed to.
     * @param subClient - Its connection.
     */
    public attachSubClient(subClient: SubClientConnection): void {
        assert(!this.subClients.has(subClient.subClientId), 'Sub client id is already in use');
        this.subClients.set(subClient.subClientId, subClient);
    }

    /**
     * @internal
     *
     * Forgets a split screen player that left, freeing its sub-client id.
     * @param subClient - Its connection.
     */
    public detachSubClient(subClient: SubClientConnection): void {
        if (this.subClients.get(subClient.subClientId) === subClient) this.subClients.delete(subClient.subClientId);
    }

    /** The split screen player with this sub-client id, or undefined when there is none. */
    public getSubClient(subClientId: number): SubClientConnection | undefined {
        return this.subClients.get(subClientId);
    }

    /** The split screen players sharing this connection. */
    public getSubClients(): Iterable<SubClientConnection> {
        return this.subClients.values();
    }

    /** Whether every packet sent so far has been framed, its split screen players' included. */
    public override isOutboundSettled(): boolean {
        for (const subClient of this.subClients.values()) if (subClient.hasWaitingBatches()) return false;
        return super.isOutboundSettled();
    }

    /** Resolves once every packet sent so far has been framed, its split screen players' included. */
    public override async settleOutbound(): Promise<void> {
        do {
            await Promise.all([...this.subClients.values()].map((subClient) => subClient.settleBatches()));
            await super.settleOutbound();
        } while (!this.isOutboundSettled());
    }

    /** @internal The transport under this connection, which its split screen players share. */
    public getTransportConnection(): TransportConnection {
        return this.transportConnection;
    }

    /** The server's ID for this connection, unique across every transport and never reused. */
    public getConnectionId(): ConnectionId {
        return this.transportConnection.id;
    }

    /** Where the client connected from, whichever transport carried it. */
    public getAddress(): InetAddress {
        return this.transportConnection.address;
    }

    /** The network protocol version the client speaks, of its own edition. */
    public getProtocolVersion(): number {
        return this.codec.protocolVersion;
    }

    /** The transport the client connected over. */
    public getTransport(): TransportName {
        return this.transportConnection.transport;
    }

    /**
     * The round trip time to the client in milliseconds, or undefined before the transport has
     * a sample or when it measures none. A Java player's is the one its keep-alives measure.
     */
    public getRoundTripTime(): number | undefined {
        return this.transportConnection.roundTripTime?.();
    }

    /**
     * The RakNet session under the transport seam.
     * @deprecated Use {@link ClientConnection.getAddress} for the client's address. A client that
     * joined over another transport has no RakNet session.
     * @throws {Error} When the client did not connect over RakNet.
     */
    public getRakNetSession(): RakNetSession {
        if (!(this.transportConnection instanceof RakNetTransportConnection)) {
            throw new PrismarineNetworkErrors.NotRaknetConnection({ id: this.transportConnection.id });
        }
        return this.transportConnection.getRakNetSession();
    }
}
