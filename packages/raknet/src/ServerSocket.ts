import { randomBytes } from 'node:crypto';
import { EventEmitter } from 'events';
import { isIPv6 } from 'node:net';
import type { RemoteInfo } from 'node:dgram';
import {
    DEFAULT_MAX_PENDING_CONNECTIONS,
    DEFAULT_MAX_PENDING_CONNECTIONS_PER_ADDRESS,
    MIN_DATAGRAM_BYTE_LENGTH,
    RAKNET_TICK_INTERVAL_MS
} from './Constants';
import RakNetSession, { RakNetRole, SessionStatus } from './Session';
import type { SessionOptions } from './Session';
import BitFlags from './protocol/BitFlags';
import { MessageIdentifiers } from './protocol/MessageIdentifiers';
import { OfflineHandler } from './protocol/OfflineHandler';
import type Packet from './protocol/Packet';
import FrameSet from './protocol/FrameSet';
import { monotonicNow } from './utils/Clock';
import type { Logger, RakNetListenerLike } from './RakNetPeer';
import type { ServerName } from './utils/ServerName';
import { UdpDatagramSource } from './DatagramSource';
import type { DatagramSource } from './DatagramSource';
import { validateSocketBufferOptions } from './SocketBuffers';
import type { SocketBufferOptions } from './SocketBuffers';
import { asError } from '@jsprismarine/errors/common';

/** Whether connected datagrams are copied into one buffer or sent as header/content parts. */
export type DatagramSendMode = 'copy' | 'scatter-gather';

/** Keep the iovec count conservative because UDP vector limits vary by platform. */
const MAX_SCATTER_GATHER_FRAMES = 32;

/** What a server's sessions let their peers cost it, before and after the handshake. */
export interface ServerSessionOptions extends SessionOptions {
    /**
     * How many sessions may be in the connected handshake at once. Defaults to
     * {@link DEFAULT_MAX_PENDING_CONNECTIONS}.
     */
    readonly maxPendingConnections?: number;
    /**
     * How many of those one IP address may hold. Defaults to
     * {@link DEFAULT_MAX_PENDING_CONNECTIONS_PER_ADDRESS}.
     */
    readonly maxPendingConnectionsPerAddress?: number;
}

/** A nonzero identifier RakNet advertises in every offline reply. */
const makeGuid = (): bigint => {
    let guid = randomBytes(8).readBigUInt64BE();
    while (guid === 0n) guid = randomBytes(8).readBigUInt64BE();
    return guid;
};

export default class ServerSocket extends EventEmitter implements RakNetListenerLike {
    /** Where datagrams come from and go: a UDP socket of its own unless the constructor was given one. */
    private readonly source: DatagramSource;
    /** Set once {@link start} has the source delivering, and cleared by {@link kill}. */
    private started = false;
    private readonly guid: bigint;
    /**
     * Sessions keyed by "address:port". Every incoming datagram needs this lookup, so it
     * has to be O(1) rather than a scan of the whole connection list.
     * @see https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L3912 (GetRemoteSystemIndex)
     */
    private readonly sessions: Map<string, RakNetSession> = new Map();
    /** The next pass over the sessions, or undefined while there are none and nothing is due. */
    private ticker: NodeJS.Timeout | undefined;
    /** Set by {@link kill}; stops the tick loop and blocks any further send. */
    private stopped = false;

    private readonly offlineHandler = new OfflineHandler(this);
    /** What each new session lets its peer cost it; see {@link setSessionOptions}. */
    private sessionOptions: ServerSessionOptions = {};

    /**
     * @param maxConnections - how many sessions may have finished the handshake at once; see
     * {@link setMaxConnections}. Sessions still in the handshake count against the separate
     * caps in {@link ServerSessionOptions}, and one that finishes while the limit is full is
     * refused.
     * @param _onlineMode - accepted for compatibility and unused. RakNet has no part in
     * Bedrock's online mode: the client never enables RakNet security, and the identity
     * check belongs to the game layer's login.
     * @param serverName - the MOTD line; the socket feeds it the guid and the bound port.
     * @param logger - where the socket reports.
     * @param socketBufferOptions - requested UDP buffers, which the OS may cap.
     * @param datagramSendMode - experimental frame-set send path; copy remains the default.
     * @param serverGuid - optional identifier supplied by a worker-owning facade. Without one the
     * socket takes the guid `serverName` already carries, so an IPv4 and an IPv6 socket sharing
     * one server name answer with the same guid, and draws a fresh one only when it has none.
     * @param source - where datagrams come from and go; a UDP socket of its own when absent.
     */
    public constructor(
        private maxConnections: number,
        _onlineMode: boolean,
        public readonly serverName: ServerName,
        private readonly logger: Logger,
        socketBufferOptions: SocketBufferOptions = {},
        private readonly datagramSendMode: DatagramSendMode = 'copy',
        serverGuid?: bigint,
        source?: DatagramSource
    ) {
        super();
        validateSocketBufferOptions(socketBufferOptions);
        this.source = source ?? new UdpDatagramSource(logger, socketBufferOptions);
        // allocUnsafe would hand us recycled or zeroed memory, not a unique identifier.
        // https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L4525
        const sharedGuid = serverName.getServerId();
        this.guid = serverGuid ?? (sharedGuid === 0n ? makeGuid() : sharedGuid);
        // The MOTD line carries the guid too, and a client matches the two.
        this.serverName.setServerId(this.guid);
    }

    /**
     * Starts the datagram source and ticking sessions. A UDP source binds an IPv6-only socket for
     * an IPv6 address, so the IPv4 and IPv6 listeners of one server never contend for the same
     * traffic.
     *
     * A source that cannot start, such as a socket whose port another program holds, emits
     * `error` and stops. With no `error` listener, the error is thrown, as for any `EventEmitter`.
     * @param address - The address to bind, IPv4 or IPv6.
     * @param port - The port to bind; 0 lets the operating system choose.
     */
    public start(address: string, port: number): void {
        const ipv6 = isIPv6(address);
        this.source
            .start(address, port, (datagram, from) => this.handleMessage(datagram, from))
            .then(
                (bound) => {
                    if (this.stopped) return;
                    this.started = true;
                    // The MOTD advertises the port, and the one that was asked for is not always the
                    // one that was granted: binding port 0 means "any", which the tests use and which
                    // a client reading the MOTD would then be told to connect to.
                    if (ipv6) this.serverName.setPortV6(bound);
                    else this.serverName.setPort(bound);
                    this.emit('listening', bound);
                },
                (error: unknown) => {
                    const failure = asError(error);
                    this.logger.error(`Failed to bind ${address}:${port}, error=${failure.message}`);
                    this.stopped = true;
                    clearTimeout(this.ticker);
                    this.emit('error', failure);
                }
            );

        // Start ticking
        this.tick(RAKNET_TICK_INTERVAL_MS);
    }

    /**
     * Updates the sessions after `delay`, then every tick interval for as long as there are any;
     * {@link addSession} starts it again. Emits `tick` after each pass.
     */
    private tick(delay: number): void {
        // Each tick schedules the next one, so the handle has to be re-captured every
        // time: storing only the first meant clearTimeout later cleared a handle that had
        // already fired, and the loop went on ticking against a closed socket.
        this.ticker = setTimeout(
            () => {
                if (this.stopped) return;

                // Let the poll phase read queued UDP first. Otherwise a timer expiring
                // after a blocked game tick can retransmit an already-acknowledged frame
                // or time out a session whose traffic is waiting in the kernel buffer.
                setImmediate(() => {
                    if (this.stopped) return;

                    const started = monotonicNow();

                    // Rescheduled from `finally`, and each session isolated from the next. This
                    // is the only thing driving acknowledgment, retransmissions and timeouts
                    // for *every* connection, so a single session throwing used to stop all of
                    // them permanently - the loop simply never reached its own next call.
                    try {
                        // One reading for the whole pass: sessions in the same tick should be
                        // judged against the same instant, not against a clock that advances
                        // between them.
                        for (const session of this.sessions.values()) {
                            try {
                                session.update(started);
                            } catch (error: unknown) {
                                this.logger.error(
                                    `Session update failed for client=${session.getAddress()}, error=${
                                        error instanceof Error ? error.message : String(error)
                                    }`
                                );
                            }
                        }
                        this.emit('tick');
                    } finally {
                        // The interval is what the next pass should *start* after, so the work
                        // just done comes out of it. Sleeping a flat interval afterwards made the
                        // real period `interval + work`, which meant the polling rate fell away
                        // precisely as sessions were added and the work grew.
                        this.ticker = undefined;
                        if (!this.stopped && this.sessions.size > 0) {
                            this.tick(RAKNET_TICK_INTERVAL_MS - (monotonicNow() - started));
                        }
                    }
                });
            },
            Math.max(0, delay)
        );
        this.ticker.unref();
    }

    private handleMessage(msg: Buffer, rinfo: RemoteInfo): void {
        // Nothing RakNet can act on fits in two bytes - the shortest acknowledgment is
        // seven, the shortest datagram eight - so RakNet rejects them before the reliability
        // layer rather than letting the decoder discover it.
        // https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L4582
        if (msg.byteLength <= MIN_DATAGRAM_BYTE_LENGTH) return;

        // A malformed datagram must cost the sender its own packet, nothing more. This
        // runs straight off the dgram listener, so anything escaping here becomes an
        // uncaughtException and takes the whole process down with it. RakNet rejects bad
        // packets inline and keeps going.
        // https://github.com/facebookarchive/RakNet/blob/master/Source/ReliabilityLayer.cpp#L888
        try {
            // Offline traffic is recognized by its message id, the way RakNet recognizes it,
            // and not by the datagram header alone: QUERY is 0xfe, which has the VALID bit
            // set, so testing that bit on its own sent every query datagram down the
            // connected path to be dropped as sessionless - and the `raw` event the query
            // listener is built on could never fire.
            // https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L4580
            if ((msg[0]! & BitFlags.VALID) === 0 || msg[0] === MessageIdentifiers.QUERY) {
                this.offlineHandler.process(msg, rinfo);
            } else {
                // Normally RakNet ignores unhandled packets, but we still want some logs...
                // https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L5465
                let session;
                if ((session = this.getSessionByAddress(rinfo)) !== null) {
                    session.handle(msg);
                } else {
                    // May be triggered by the ACK of disconnect packet that is received after session is closed
                    this.logger.debug(
                        `Cannot handle Datagram for unconnected client=${rinfo.address}:${rinfo.port}, bytes=${msg.byteLength}`
                    );
                }
            }
        } catch (error: unknown) {
            this.logger.debug(
                `Discarded malformed datagram from client=${rinfo.address}:${rinfo.port}, error=${
                    error instanceof Error ? error.message : String(error)
                }`
            );
        }
    }

    public kill(): void {
        if (this.stopped) return;

        // Everyone is told the server is going, rather than left to work it out from ten
        // seconds of silence. RakNet's `Shutdown` does the same and then blocks until each
        // reliability layer has drained; this cannot block, so each session says goodbye and
        // is dropped in the same breath - the linger it would otherwise get is worth nothing
        // once the tick loop has stopped, and dropping it here is what emits
        // `closeConnection` while there is still anything listening.
        // https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L1041
        for (const session of this.getSessions()) {
            session.sendFrameQueue();
            session.disconnect('server closed');
            session.disconnectImmediate();
        }

        // Set before clearing the timer: a tick already in flight must not run a session
        // update that would send on a socket we are about to close.
        this.stopped = true;
        clearTimeout(this.ticker);

        // Make sure we don't send any more events.
        this.removeAllListeners();

        // Closed a tick late, on purpose: `dgram.send` is asynchronous however immediate the
        // priority was, so closing the handle in the same tick can drop the goodbyes that
        // have just been queued. The same reason `ClientSocket.kill` defers it.
        this.started = false;
        const source = this.source;
        setImmediate(() => source.close());
    }

    /**
     * Whether the connected sessions leave room for another, against the limit given in the
     * constructor. Sessions still in the handshake do not count: {@link allowPendingConnection}
     * limits those, so peers that never finish a handshake cannot fill the server. A session
     * asks again as it finishes its handshake, so the handshakes admitted while one slot was
     * free cannot all take it.
     * @returns {boolean} if we can hold new connections.
     */
    public allowIncomingConnections(): boolean {
        let connected = 0;
        for (const session of this.sessions.values()) {
            if (session.getState() === SessionStatus.CONNECTED) connected++;
        }
        return connected < this.maxConnections;
    }

    /**
     * Whether `address` may open another handshake: fewer sessions are in the handshake than
     * {@link ServerSessionOptions.maxPendingConnections}, and fewer of them come from that
     * address than {@link ServerSessionOptions.maxPendingConnectionsPerAddress}.
     * @param address - The IP address of the peer asking.
     */
    public allowPendingConnection(address: string): boolean {
        let pending = 0;
        let fromAddress = 0;
        for (const session of this.sessions.values()) {
            if (!session.isHandshaking()) continue;
            pending++;
            if (session.rinfo.address === address) fromAddress++;
        }
        const {
            maxPendingConnections = DEFAULT_MAX_PENDING_CONNECTIONS,
            maxPendingConnectionsPerAddress = DEFAULT_MAX_PENDING_CONNECTIONS_PER_ADDRESS
        } = this.sessionOptions;
        return pending < maxPendingConnections && fromAddress < maxPendingConnectionsPerAddress;
    }

    /**
     * Sets what sessions let their peers cost the server: the handshake caps, which apply at
     * once, and the per-session limits such as the send backlog, which apply to sessions
     * created from now on. Sessions that already exist keep the limits they were created with.
     * @param options - The session options.
     */
    public setSessionOptions(options: ServerSessionOptions): void {
        this.sessionOptions = options;
    }

    /**
     * Returns the maximum number of incoming connections.
     * @returns {number} the maximum connections we can allow.
     */
    public getMaxConnections(): number {
        return this.maxConnections;
    }

    /**
     * Sets the maximum number of allowed incoming connections.
     * @param {number} allowed - maximum number of connections.
     */
    public setMaxConnections(allowed: number): void {
        this.maxConnections = allowed;
    }

    private static sessionKey(address: string, port: number): string {
        return `${address}:${port}`;
    }

    public addSession(rinfo: RemoteInfo, mtuSize: number, incomingGuid: bigint): void {
        const key = ServerSocket.sessionKey(rinfo.address, rinfo.port);
        this.sessions.set(
            key,
            new RakNetSession(this, mtuSize, rinfo, incomingGuid, RakNetRole.SERVER, this.sessionOptions)
        );
        if (this.ticker === undefined && !this.stopped) this.tick(RAKNET_TICK_INTERVAL_MS);
        this.logger.verbose(`Session created for client=${rinfo.address}:${rinfo.port}, mtu=${mtuSize}`);
        this.serverName.setSessionCount(this.sessions.size);
    }

    public removeSession(session: RakNetSession, reason?: string): void {
        const key = ServerSocket.sessionKey(session.rinfo.address, session.rinfo.port);
        // Only drop the entry if it is still this exact session: the address may already
        // have been reused by a newer connection.
        if (this.sessions.get(key) !== session) return;
        this.sessions.delete(key);

        this.emit('closeConnection', session.getAddress(), reason);
        this.logger.verbose(`Closed session for client=${session.getAddress()}, reason=${reason}`);
        this.serverName.setSessionCount(this.sessions.size);
    }

    public getLogger(): Logger {
        return this.logger;
    }

    public getSessions(): RakNetSession[] {
        return Array.from(this.sessions.values());
    }

    public getSessionByAddress(rinfo: RemoteInfo): RakNetSession | null {
        return this.sessions.get(ServerSocket.sessionKey(rinfo.address, rinfo.port)) ?? null;
    }

    public getSessionByGUID(guid: bigint): RakNetSession | null {
        for (const session of this.sessions.values()) {
            if (session.guid === guid) return session;
        }
        return null;
    }

    public getServerGuid(): bigint {
        return this.guid;
    }

    public sendPacket<T extends Packet>(packet: T, rinfo: RemoteInfo): void {
        if (
            this.datagramSendMode === 'scatter-gather' &&
            packet instanceof FrameSet &&
            packet.frames.length <= MAX_SCATTER_GATHER_FRAMES
        ) {
            this.sendBuffers(packet.toBuffers(), rinfo);
            return;
        }

        packet.encode();
        this.sendBuffer(packet.getBuffer(), rinfo);
    }

    private sendBuffers(buffers: readonly Buffer[], rinfo: RemoteInfo): void {
        if (this.stopped || !this.started) return;
        this.source.send(buffers, rinfo.port, rinfo.address);
    }

    public sendBuffer(buffer: Buffer, rinfo: RemoteInfo): void {
        // Sending on a closed socket throws ERR_SOCKET_DGRAM_NOT_RUNNING, which from a
        // timer callback would surface as an uncaughtException.
        if (this.stopped || !this.started) return;
        this.source.send(buffer, rinfo.port, rinfo.address);
    }
}
