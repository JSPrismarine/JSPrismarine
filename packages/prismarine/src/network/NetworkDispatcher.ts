import type { TickWaitTracker } from '../world/TickWaits';
import { trackTickWaits } from '../world/TickWaits';
import type { Logger } from '@jsprismarine/logger';
import type { InetAddress } from '@jsprismarine/raknet';
import type { ServerEventBus } from '../events/ServerEvents';
import { DisconnectReason, PacketCompressionAlgorithm } from '@jsprismarine/minecraft';
import { BatchCodec } from '@jsprismarine/protocol';
import TextPacket from '@jsprismarine/protocol/bedrock/packet/TextPacket';
import RaknetDisconnectEvent from '../events/raknet/RaknetDisconnectEvent';
import type Server from '../Server';
import type SessionManager from '../SessionManager';
import Timer from '../utils/Timer';
import type ClientConnection from './ClientConnection';
import SubClientConnection from './SubClientConnection';
import type { SubClientClose } from './SubClientConnection';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import { readPacketHeader } from '@jsprismarine/protocol/NetworkPacket';
import { takesConnection } from '../player/context/ConnectionContext';
import { ConnectionContexts } from '../player/context/connectionContexts';
import { HandlerContexts } from '../player/context/handlerContexts';
import type { PacketLogFilter } from './PacketLogFilter';
import type { SessionPhase } from './SessionPhase';
import type PacketHandlerRegistry from './PacketHandlerRegistry';
import type { RegisteredHandler } from './PacketHandlerRegistry';
import type { InboundPacketRecord, InboundPacketRecorder } from './InboundPacketTrace';
import { INPUT_ADMISSION_BUDGET_PER_TICK, InputQueue } from '../input/InputQueue';
import type { OutboundPacketRecorder } from './OutboundPacketTrace';
import type { ConnectionId } from './transport/ConnectionId';
import type { Transport, TransportConnection } from './transport/Transport';
import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';

/** A packet paired with the handler it will run, decoded once the phase gate lets it. */
interface GatedPacket {
    readonly packet: NetworkPacket<unknown>;
    readonly handler: RegisteredHandler;
}

/** Where {@link NetworkDispatcher} sent a packet's handler. */
interface Routed {
    /** Whether the handler runs now, so the frame that carried the packet waits for it. */
    readonly now: boolean;
    /** Settles once the handler has run. */
    readonly done: Promise<void>;
}

/**
 * One ordered chain of a connection's inbound work: each piece starts once the one before it has
 * settled. A chain with queued work is in the shared `busy` set until the work is done, which is
 * how {@link NetworkDispatcher.isInboundSettled} finds it.
 */
class WorkChain {
    private tail: Promise<void> = Promise.resolve();
    private queued = 0;
    private parks = 0;
    private readonly busy: Set<WorkChain>;
    /** Told when the piece being run waits only for a tick ({@link trackTickWaits}). */
    public readonly tracker: TickWaitTracker = {
        park: () => void this.parks++,
        unpark: () => void this.parks--
    };

    public constructor(busy: Set<WorkChain>) {
        this.busy = busy;
    }

    /** Whether no work is queued or running. */
    public get idle(): boolean {
        return this.queued === 0;
    }

    /** Whether no work is queued, or the piece being run waits only for a tick. */
    public get settled(): boolean {
        return this.queued === 0 || this.parks > 0;
    }

    /**
     * Queues one piece of work behind the rest.
     *
     * @returns Settles as the work does. A failure does not stop the work queued after it.
     */
    public append(work: () => Promise<void>): Promise<void> {
        this.queued++;
        this.busy.add(this);
        const current = this.tail.then(() => trackTickWaits(this.tracker, work));
        const settle = () => {
            this.queued--;
            if (this.queued === 0) this.busy.delete(this);
        };
        this.tail = current.then(settle, settle);
        return current;
    }
}

/**
 * The most inputs one connection may hold for the input step. A packet past it is dropped, as Bedrock
 * Dedicated Server's packet rate limiter rejects a packet over its limit rather than closing the
 * connection. A client sends about one input per client tick, 20 a second, so it takes a stall of
 * minutes to reach. It is what one step applies, so a connection alone on the server never holds
 * more than one step can clear.
 */
export const MAX_HELD_INPUTS_PER_CONNECTION = INPUT_ADMISSION_BUDGET_PER_TICK;

/** An input held for the input step. */
interface HeldInputState {
    /** Whether the step that applied it is over. */
    past: boolean;
    /** Settles, and never rejects, once the step that applied it is over. */
    readonly settled: Promise<void>;
}

/** How one connection's packets keep their order across lanes. */
interface ConnectionInbound {
    /** Decrypts, decodes and routes the connection's frames in arrival order. */
    readonly frames: WorkChain;
    /** Connection-lane and read-lane handlers that wait behind a held input or behind each other. */
    readonly deferred: WorkChain;
    /** How many of the connection's inputs wait for an input step, or for theirs to end. */
    heldInputs: number;
    /** The input the connection sent last. */
    lastInput: HeldInputState | undefined;
    /** How many input-lane packets were dropped since the connection last met its bound. */
    droppedInputs: number;
    /** How many connection-lane and read-lane handlers wait in {@link deferred}. */
    deferredHandlers: number;
    /** How many of those were dropped since the connection last met its bound. */
    droppedHandlers: number;
}

/** What the dispatcher needs from each collaborator; the server wires its own parts in. */
export interface NetworkDispatcherOptions<C extends TransportConnection> {
    /** Where connections and frames come from. */
    transport: Transport<C>;
    /** The registry of live connections, keyed by connection ID. */
    sessionManager: Pick<SessionManager, 'has' | 'add' | 'get' | 'remove' | 'addSubClient' | 'release'>;
    /** Resolves a packet class name to its handler; packets resolve through each connection's codec. */
    packetHandlerRegistry: Pick<PacketHandlerRegistry, 'getHandler'>;
    /** Where the legacy `raknetDisconnect` event still goes. */
    events: Pick<ServerEventBus, 'emit'>;
    /**
     * Handed to the handlers that still take the whole server, and what the contexts of the
     * others are built from.
     */
    server: Server;
    logger: Logger;
    /** Which packets the traffic log leaves out. */
    logFilter: PacketLogFilter;
    /** Optional sink for accepted inbound packet bytes. Disabled unless the server opts in. */
    inboundPacketRecorder?: InboundPacketRecorder;
    /** Optional sink for clientbound packet bytes. Disabled unless the server opts in. */
    outboundPacketRecorder?: OutboundPacketRecorder;
    /**
     * Where input-lane packets and player removals wait for the input step. Defaults to a queue
     * of the dispatcher's own, which {@link NetworkDispatcher.admitInputs} drains.
     */
    inputs?: InputQueue;
    /** Builds the connection object the session registry holds for a transport connection. */
    createConnection: (connection: C) => ClientConnection;
}

/**
 * Routes what a {@link Transport} surfaces: admits connections into the session registry,
 * tears them down when the transport forgets them, and decodes each inbound frame as a batch
 * of packets dispatched to their registered handlers.
 *
 * Extracted verbatim from the closures `Server.bootstrap` used to install on the RakNet
 * listener; the behavior - duplicate-ID rejection, the legacy `raknetDisconnect` event's
 * place in the teardown, and unknown-id warnings - is unchanged. The pre-login/post-login
 * handler split became the phase gate: each handler declares the session phases it
 * accepts, and a packet outside them is dropped.
 */
export default class NetworkDispatcher<C extends TransportConnection> {
    private readonly sessionManager: NetworkDispatcherOptions<C>['sessionManager'];
    private readonly packetHandlerRegistry: NetworkDispatcherOptions<C>['packetHandlerRegistry'];
    private readonly events: NetworkDispatcherOptions<C>['events'];
    private readonly server: Server;
    private readonly logger: Logger;
    private readonly logFilter: PacketLogFilter;
    private readonly createConnection: NetworkDispatcherOptions<C>['createConnection'];
    private readonly inboundPacketRecorder: NetworkDispatcherOptions<C>['inboundPacketRecorder'];
    private readonly outboundPacketRecorder: NetworkDispatcherOptions<C>['outboundPacketRecorder'];
    private readonly packetPayloads: WeakMap<NetworkPacket<unknown>, Buffer> | undefined;
    private readonly inputs: InputQueue;
    /** How many packets each connection has recorded, which is the next record's sequence. */
    private readonly connectionSequences: WeakMap<ClientConnection, { next: number }> | undefined;
    private readonly replaySequences = new Map<ConnectionId, number>();
    private nextInboundOrder = 0;
    private nextReplayOrder = 0;
    /** These codecs hold only immutable settings, so every connection can reuse them. */
    private readonly compressedBatchCodec = BatchCodec.compressed({ algorithm: PacketCompressionAlgorithm.ZLIB });
    private readonly uncompressedBatchCodec = BatchCodec.uncompressed();
    /** Keeps each reliable-ordered client stream in order through async packet handlers. */
    private readonly connectionInbound = new WeakMap<ClientConnection, ConnectionInbound>();
    /** Every chain with work queued; read by {@link NetworkDispatcher.isInboundSettled}. */
    private readonly busyChains = new Set<WorkChain>();

    public constructor(options: NetworkDispatcherOptions<C>) {
        this.sessionManager = options.sessionManager;
        this.packetHandlerRegistry = options.packetHandlerRegistry;
        this.events = options.events;
        this.server = options.server;
        this.logger = options.logger;
        this.logFilter = options.logFilter;
        this.createConnection = options.createConnection;
        this.inboundPacketRecorder = options.inboundPacketRecorder;
        this.outboundPacketRecorder = options.outboundPacketRecorder;
        this.packetPayloads = options.inboundPacketRecorder === undefined ? undefined : new WeakMap();
        this.inputs = options.inputs ?? new InputQueue();
        this.connectionSequences = options.inboundPacketRecorder === undefined ? undefined : new WeakMap();

        options.transport.onConnect((connection) => this.handleConnect(connection));
        options.transport.onDisconnect((id, address, reason) => this.handleDisconnect(id, address, reason));
        options.transport.onFrame((payload, id) => this.enqueueFrame(payload, id));
    }

    private handleConnect(connection: C): void {
        const id = connection.id;
        // Transports draw IDs from one allocator that never repeats one, so this only trips on a
        // transport that broke that contract; refusing beats letting two clients share a session.
        if (this.sessionManager.has(id)) {
            this.logger.error(`Connection ${id} from ${connection.address} reuses a live connection's ID`);
            connection.close('Connection ID collision');
            return;
        }

        const timer = new Timer();
        this.logger.debug(`${connection.address} is attempting to connect as connection ${id}`);
        const clientConnection = this.createConnection(connection);
        // Traces name a connection by its ID rather than the client's address. A fresh server
        // numbers its connections in the same order, which is what lets playback find them.
        if (this.outboundPacketRecorder !== undefined) {
            clientConnection.setOutboundPacketRecorder(this.outboundPacketRecorder, id, () => this.server.getTick());
        }
        if (this.inboundPacketRecorder !== undefined) this.connectionSequences?.set(clientConnection, { next: 0 });
        this.sessionManager.add(id, clientConnection);
        this.logger.verbose(`New connection handling took §e${timer.stop()} ms§r`);
    }

    private async handleDisconnect(id: ConnectionId, inetAddr: InetAddress, reason: string): Promise<void> {
        const time = Date.now();

        // Claimed before anything is awaited, so nothing that runs during the awaits below can
        // reach a connection that is being torn down.
        const session = this.sessionManager.get(id);
        this.sessionManager.remove(id);
        this.replaySequences.delete(id);

        // Fired for every transport's clients, despite the name: it is the one disconnect event a
        // plugin sees before the player is torn down, whatever carried the connection.
        const event = new RaknetDisconnectEvent(inetAddr, reason);
        await this.events.emit('raknetDisconnect', event);

        if (!session) {
            this.logger.info(`${inetAddr} disconnected due to ${reason}`);
            return;
        }

        // A player's removal is an input, whatever caused it, so it waits for the input step
        // like a packet from the same client would, and after every input that client sent
        // before it. Awaited, so a reconnect from the same address, which the transport orders
        // behind this close, never finds the old player still in its world. Held under the same
        // connection as its packets: the step takes each connection's inputs in order, and under
        // a source of its own the removal could run in an earlier round than the client's inputs.
        await this.inputs.hold(session, () => {
            // Read here, before the tear-down, which detaches the session and takes the player
            // out of its world.
            const playerSession = session.getPlayerSession();
            const spawned = session.hasSpawned();
            // A client that crashes stops answering, so a logged-in player that times out before
            // spawning most often met something the server sent that the client could not take.
            if (!spawned && playerSession !== null && reason === 'timeout') {
                session.reportJoinFailure(
                    this.logger,
                    'The client stopped answering during the join, which is how a client crash looks to the server.'
                );
            }
            // A player in play that lost its connection, with no goodbye from either side: its
            // client shows only a lost connection, so the log says what the server saw.
            if (spawned) session.reportConnectionLoss(this.logger, reason);

            try {
                session.closePlayerSession();
            } catch (error: unknown) {
                this.logger.error(error);
            }

            // A spawned player announces its own departure in chat. For one that never got
            // that far this line is the only trace the connection leaves, so it is kept at a
            // level the default console shows.
            if (spawned) this.logger.debug(`${inetAddr} disconnected due to ${reason}`);
            else {
                const who = playerSession === null ? `${inetAddr}` : `${playerSession.identity.name} (${inetAddr})`;
                this.logger.info(`${who} disconnected during the join due to ${reason}`);
            }
            this.logger.debug(`Player destruction took about ${Date.now() - time} ms`);
        });
    }

    private enqueueFrame(payload: Buffer, id: ConnectionId): Promise<void> {
        const connection = this.sessionManager.get(id);
        if (connection === null) return this.handleFrame(payload, id);
        // On arrival rather than once decoded, so a backlog in the queue below does not make a
        // client that is sending look quiet.
        connection.heard();

        // One queue per connection: frames are decrypted and decoded in arrival order, and each
        // packet is routed before the next (see `route`).
        return this.inboundOf(connection).frames.append(() => this.handleFrame(payload, id, connection));
    }

    /** The order state of one connection, made on its first frame. */
    private inboundOf(connection: ClientConnection): ConnectionInbound {
        let inbound = this.connectionInbound.get(connection);
        if (inbound === undefined) {
            inbound = {
                frames: new WorkChain(this.busyChains),
                deferred: new WorkChain(this.busyChains),
                heldInputs: 0,
                lastInput: undefined,
                droppedInputs: 0,
                deferredHandlers: 0,
                droppedHandlers: 0
            };
            this.connectionInbound.set(connection, inbound);
        }
        return inbound;
    }

    /**
     * Splits a frame's batch and, for each packet in turn, builds it through the connection's
     * codec, pairs it with its handler and routes it. The frame waits only for a handler that runs
     * now, so the packets of one batch are handled strictly in order: a `RequestNetworkSettings`
     * and a `Login` arriving in one batch must not both be decoded before the first one's handler
     * has negotiated the codec.
     *
     * The phase gate runs when the handler's turn comes, so a packet behind a held input is gated
     * on the phase that input leaves the connection in, and the packet is decoded and logged only
     * once the gate admits it. Nothing is decoded before the gate, so a packet nothing handles,
     * such as a clientbound one a peer sends back, or one its connection's phase does not accept
     * is dropped without its body being parsed.
     *
     * A packet after one whose handler turned encryption on is dropped with the rest of its frame.
     * It arrived in the clear, so it proves nothing about the session key: a
     * `ClientToServerHandshake` batched behind a recorded `Login` would otherwise finish that login
     * for whoever replayed it.
     */
    private async handleFrame(payload: Buffer, id: ConnectionId, expectedConnection?: ClientConnection): Promise<void> {
        try {
            const connection = this.sessionManager.get(id);
            if (connection === null || (expectedConnection !== undefined && connection !== expectedConnection)) {
                this.logger.error(`Got a packet from a closed connection (${id})`);
                return;
            }

            const encrypted = connection.isEncrypted;
            const split = this.splitBatch(payload, connection);
            for (const buffer of split instanceof Promise ? await split : split) {
                if (connection.isEncrypted !== encrypted) {
                    this.logger.debug(
                        `Dropped a packet that connection ${connection.getConnectionId()} sent in the clear behind the packet that turned encryption on`
                    );
                    continue;
                }

                const packet = this.buildPacket(buffer, connection);
                if (packet === undefined) continue;
                const gated = this.resolveHandler(packet);
                if (gated === undefined) continue;
                const target = this.connectionFor(packet, connection);
                if (target === undefined) continue;

                const routed = this.route(gated, target);
                if (routed.now) await routed.done;
                // A live handler's failure is logged where it runs, so this only keeps a stray one visible.
                else void routed.done.catch((error: unknown) => this.logger.error(error));
            }
        } catch (error: unknown) {
            this.logger.error(error);
        }
    }

    /**
     * Inflates one frame into the encoded packets batched inside it.
     * @param decrypt - Whether the frame arrived encrypted. A replayed record is rebuilt from the
     * recorded packet bytes and is plain, whatever the original connection negotiated.
     * @returns The packets, or a promise of them when the batch is large enough to inflate elsewhere.
     */
    private splitBatch(
        frame: Buffer,
        connection: ClientConnection,
        decrypt = true
    ): readonly Buffer[] | Promise<readonly Buffer[]> {
        let payload: Buffer;
        try {
            // First and synchronous: the keystream is continuous, so frames must be decrypted in
            // arrival order, which the per-connection frame queue guarantees up to here.
            payload = decrypt ? connection.decryptFrame(frame) : frame;
        } catch (error: unknown) {
            // An altered, dropped or replayed frame leaves the keystream unusable for every frame
            // after it, so the connection ends rather than limping on with garbage.
            this.logger.warn(
                `Closing a connection over an invalid encrypted frame: ${error instanceof Error ? error.message : String(error)}`
            );
            void connection.disconnect('Invalid encrypted packet', false, DisconnectReason.UNEXPECTED_PACKET);
            return [];
        }

        const batchCodec = connection.hasCompression ? this.compressedBatchCodec : this.uncompressedBatchCodec;
        return batchCodec.decodeAdaptive(payload);
    }

    /**
     * Builds one packet over its bytes without decoding it, or returns undefined for an id the
     * connection's codec does not know.
     */
    private buildPacket(buffer: Buffer, connection: ClientConnection): NetworkPacket<unknown> | undefined {
        const header = readPacketHeader(buffer);
        const pid = header.id;

        // Resolved through the codec this connection negotiated, so each session decodes
        // with the id layout of its own protocol version.
        const packet = connection.codec.createPacket(pid, buffer);
        if (packet === null) {
            this.logger.warn(`Packet 0x${pid.toString(16)} isn't implemented`);
            return undefined;
        }
        // Read now rather than when the body is decoded, since they choose the connection whose
        // phase gate the packet meets. The decode reads the same ids again.
        packet.senderSubClientId = header.senderSubClientId;
        packet.targetSubClientId = header.targetSubClientId;

        // Keep the packet-local wire bytes only until the packet is handled. The recorder copies
        // them after the phase gate and immediately before handler dispatch.
        this.packetPayloads?.set(packet, buffer);

        return packet;
    }

    /**
     * Decodes a packet the phase gate admitted.
     * @returns Whether it decoded; a payload that does not is logged.
     */
    private decodePacket(packet: NetworkPacket<unknown>, connection: ClientConnection): boolean {
        try {
            if (packet instanceof TextPacket) packet.serverbound = true;
            packet.decode(connection.codec.context);
            return true;
        } catch (error: unknown) {
            this.logger.error(error);
            this.logger.error(`Error while decoding packet: ${packet.constructor.name}: ${error}`);
            connection.reportJoinFailure(
                this.logger,
                `The server could not read the client's ${packet.getName()}.`,
                error
            );
            return false;
        }
    }

    /** Logs the packet when the traffic-log filter admits it. */
    private logInbound(packet: NetworkPacket<unknown>): void {
        if (this.logger.isEnabled('silly') && this.logFilter.shouldLog(packet)) {
            this.logger.silly(`Received §b${packet.constructor.name}§r packet`);
        }
    }

    /** Pairs the packet with its handler, or returns undefined when no handler is registered for it. */
    private resolveHandler(packet: NetworkPacket<unknown>): GatedPacket | undefined {
        try {
            return { packet, handler: this.packetHandlerRegistry.getHandler(packet.getName()) };
        } catch (error: unknown) {
            this.handlerError(packet, error);
            return undefined;
        }
    }

    /**
     * The connection a packet is for: the one it arrived on, or the split screen player whose
     * sub-client id its header carries.
     *
     * A client stamps a split screen player's packets with the player's id in the header's target
     * bits, as protocols 2193, 2225 and 2259's pinned servers read them. A `SubClientLoginPacket`
     * with an id no player holds adds that player, once the primary connection's own player is in
     * play; its login then runs on the new connection.
     * @bdsSee sub-client-join
     * @returns The connection, or undefined for a packet from a split screen player there is not.
     */
    private connectionFor(packet: NetworkPacket<unknown>, connection: ClientConnection): ClientConnection | undefined {
        const subClientId = packet.targetSubClientId;
        if (subClientId === 0) return connection;

        const subClient = connection.getSubClient(subClientId);
        if (subClient !== undefined) return subClient;

        if (
            packet.getName() === 'SubClientLoginPacket' &&
            connection.phase === 'play' &&
            connection.getPlayerSession() !== null
        ) {
            const added = new SubClientConnection(connection, subClientId, this.logger, (closed, how) =>
                this.subClientClosed(closed, how)
            );
            connection.attachSubClient(added);
            this.sessionManager.addSubClient(added);
            return added;
        }

        this.logger.debug(
            `Dropped §b${packet.getName()}§r: connection ${connection.getConnectionId()} has no split screen player ${subClientId}`
        );
        this.packetPayloads?.delete(packet);
        return undefined;
    }

    /**
     * Takes out the player of a split screen connection that ended while the connection it shares
     * stays open, as the next input of that player, as a transport disconnect takes out a primary
     * player. One that ended along with the primary went in the primary's removal.
     */
    private subClientClosed(connection: SubClientConnection, how: SubClientClose): void {
        this.sessionManager.release(connection);
        if (how === 'withPrimary') return;

        void this.inputs
            .hold(connection, () => {
                const session = connection.getPlayerSession();
                const spawned = connection.hasSpawned();
                try {
                    connection.closePlayerSession();
                } catch (error: unknown) {
                    this.logger.error(error);
                }
                // A spawned player announces its own departure in chat.
                if (!spawned && session !== null) {
                    this.logger.info(`${session.identity.name} left a split screen join before it finished`);
                }
            })
            .catch((error: unknown) => this.logger.error(error));
    }

    /**
     * Decides when a packet's handler runs
     * ([ADR 0009](../../../../docs/adr/0009-external-inputs-enter-once-per-tick.md)):
     *
     * - An input-lane handler is held for the next input step, behind every input its connection
     *   held before it. The frame queue goes on at once, so every input a connection sends before
     *   a step is applied in that step, up to the connection's share of the step's budget. A live
     *   input from a connection that already holds {@link MAX_HELD_INPUTS_PER_CONNECTION} inputs is
     *   dropped.
     * - A connection-lane or read-lane handler from a connection with no held input, and nothing
     *   of its own still waiting, runs now, and the frame queue waits for it.
     * - Any other connection-lane or read-lane handler waits until the step that applies the last
     *   input its connection held before it is over, and until the connection's earlier waiting
     *   handlers have run. A live one from a connection that already has
     *   {@link MAX_HELD_INPUTS_PER_CONNECTION} of them waiting is dropped, as an input over the
     *   bound is: a client that holds one input and floods any other packet would otherwise queue
     *   one closure per packet for as long as a step is late. The frame queue does not wait for it, so the connection's later inputs
     *   are still held in arrival order. A client that sends a move and then asks for something
     *   the move changed gets the answer the move leads to. The step may also have applied inputs
     *   the client sent after the question, so the answer can be newer than the question, never
     *   older.
     *
     * @param recordInbound - Whether to record the packet. A replayed record is already in the trace.
     * @param expectedTick - For a replayed record, the tick its handler must run in.
     */
    private route(
        gated: GatedPacket,
        connection: ClientConnection,
        recordInbound = true,
        expectedTick?: number
    ): Routed {
        const inbound = this.inboundOf(connection);
        const run = () => this.runHandler(gated, connection, recordInbound, expectedTick);

        if (gated.handler.lane === 'input') {
            if (this.overBound(gated.packet, connection, inbound, expectedTick)) {
                return { now: true, done: Promise.resolve() };
            }

            const done = this.inputs.hold(connection, () =>
                this.runInputHandler(gated, connection, recordInbound, expectedTick)
            );
            inbound.heldInputs++;
            const state: HeldInputState = {
                past: false,
                settled: done.then(
                    () => this.passInput(inbound, state),
                    () => this.passInput(inbound, state)
                )
            };
            inbound.lastInput = state;
            return { now: false, done };
        }

        if (inbound.heldInputs === 0 && inbound.deferred.idle) return { now: true, done: run() };
        if (this.overDeferredBound(gated.packet, connection, inbound, expectedTick)) {
            return { now: true, done: Promise.resolve() };
        }

        const input = inbound.heldInputs > 0 ? inbound.lastInput : undefined;
        inbound.deferredHandlers++;
        const done = inbound.deferred.append(async () => {
            try {
                if (input !== undefined && !input.past) {
                    // Waiting only for an input step, which a stepping harness has to run.
                    inbound.deferred.tracker.park();
                    try {
                        await input.settled;
                    } finally {
                        inbound.deferred.tracker.unpark();
                    }
                }
                await run();
            } finally {
                inbound.deferredHandlers--;
            }
        });
        return { now: false, done };
    }

    /**
     * {@link overBound} for the connection-lane and read-lane handlers waiting behind a held
     * input, with the same bound and the same once-per-flood log.
     *
     * @param expectedTick - Set for a replayed record, which is never dropped.
     */
    private overDeferredBound(
        packet: NetworkPacket<unknown>,
        connection: ClientConnection,
        inbound: ConnectionInbound,
        expectedTick: number | undefined
    ): boolean {
        if (expectedTick === undefined && inbound.deferredHandlers >= MAX_HELD_INPUTS_PER_CONNECTION) {
            this.packetPayloads?.delete(packet);
            if (inbound.droppedHandlers === 0) {
                this.logger.warn(
                    `Connection ${connection.getConnectionId()} has ${MAX_HELD_INPUTS_PER_CONNECTION} packets waiting behind its inputs; dropping its packets until an input step lets some run`
                );
            }
            inbound.droppedHandlers++;
            return true;
        }
        if (inbound.droppedHandlers > 0) {
            this.logger.warn(
                `Dropped ${inbound.droppedHandlers} packets from connection ${connection.getConnectionId()} over its bound of ${MAX_HELD_INPUTS_PER_CONNECTION} waiting behind its inputs`
            );
            inbound.droppedHandlers = 0;
        }
        return false;
    }

    /**
     * Whether a live input-lane packet comes from a connection that already holds
     * {@link MAX_HELD_INPUTS_PER_CONNECTION} inputs, and is dropped. The drops are logged once when
     * the connection reaches the bound and summed up when its next input is held, so a flood does
     * not flood the log too.
     *
     * @param expectedTick - Set for a replayed record, which is never dropped: its capture held it
     *   within the bound, and dropping it would make the replay apply other inputs than the capture.
     */
    private overBound(
        packet: NetworkPacket<unknown>,
        connection: ClientConnection,
        inbound: ConnectionInbound,
        expectedTick: number | undefined
    ): boolean {
        if (expectedTick === undefined && inbound.heldInputs >= MAX_HELD_INPUTS_PER_CONNECTION) {
            this.packetPayloads?.delete(packet);
            if (inbound.droppedInputs === 0) {
                this.logger.warn(
                    `Connection ${connection.getConnectionId()} holds ${MAX_HELD_INPUTS_PER_CONNECTION} inputs for the input step; dropping its input-lane packets until a step applies some`
                );
            }
            inbound.droppedInputs++;
            return true;
        }
        if (inbound.droppedInputs > 0) {
            this.logger.warn(
                `Dropped ${inbound.droppedInputs} input-lane packets from connection ${connection.getConnectionId()} over its bound of ${MAX_HELD_INPUTS_PER_CONNECTION} held inputs`
            );
            inbound.droppedInputs = 0;
        }
        return false;
    }

    /** Marks a held input's step as over. */
    private passInput(inbound: ConnectionInbound, input: HeldInputState): void {
        input.past = true;
        inbound.heldInputs--;
    }

    /**
     * Whether a packet's handler may run now: the connection's phase accepts it, and a replayed
     * record runs in its own tick.
     *
     * The phase gate runs here, when the packet's turn comes. A retail client routinely races the
     * next step - `ClientCacheStatus` lands while the login is still being handled - so a live
     * packet outside the handler's phases is dropped with a debug line.
     *
     * @throws {Error} Only for a replayed record that its connection's phase does not accept, or
     *   whose handler runs in another tick than its own.
     */
    private admits({ packet, handler }: GatedPacket, connection: ClientConnection, expectedTick?: number): boolean {
        const phases: readonly SessionPhase[] = handler.phases;
        if (!phases.includes(connection.phase)) {
            if (expectedTick !== undefined) {
                throw new PrismarineNetworkErrors.ReplayPacketRejected({
                    name: packet.getName(),
                    phase: connection.phase
                });
            }
            this.logger.debug(`Dropped §b${packet.constructor.name}§r: not accepted in the ${connection.phase} phase`);
            return false;
        }

        if (expectedTick !== undefined) {
            const currentTick = this.server.getTick();
            if (currentTick !== expectedTick) {
                throw new PrismarineNetworkErrors.ReplayTickMismatch({ expectedTick, currentTick });
            }
        }
        return true;
    }

    /**
     * {@link admits}, then the decode: the packet's body is parsed only once its gate admits it,
     * and one that does not decode is dropped. What decodes is logged.
     *
     * @throws {Error} As {@link admits} does, and for a replayed record that does not decode.
     */
    private admitsDecoded(gated: GatedPacket, connection: ClientConnection, expectedTick?: number): boolean {
        if (!this.admits(gated, connection, expectedTick)) return false;

        const { packet } = gated;
        if (!this.decodePacket(packet, connection)) {
            if (expectedTick !== undefined)
                throw new PrismarineNetworkErrors.ReplayPacketNotDecodable({ name: packet.getName() });
            return false;
        }
        this.logInbound(packet);
        return true;
    }

    /**
     * Runs one connection-lane or read-lane handler, if {@link admitsDecoded} lets it, and unless
     * it is a replay, records its packet with the tick it ran in.
     *
     * @throws {Error} As {@link admitsDecoded} does.
     */
    private async runHandler(
        gated: GatedPacket,
        connection: ClientConnection,
        recordInbound: boolean,
        expectedTick: number | undefined
    ): Promise<void> {
        const { packet, handler } = gated;
        // Decoded where it is applied, so a packet is never decoded twice.
        if (handler.lane === 'input' && !takesConnection(handler)) {
            this.runInputHandler(gated, connection, recordInbound, expectedTick);
            return;
        }
        if (!this.admitsDecoded(gated, connection, expectedTick)) return;

        try {
            // A handshake- or login-phase handler takes the connection's context; every other
            // handler needs the player session that login creates. A packet that reaches
            // the wrong side of that line is dropped rather than handed an object of the
            // wrong shape.
            const session = connection.getPlayerSession();
            if (takesConnection(handler)) {
                if (recordInbound && this.inboundPacketRecorder !== undefined) {
                    this.recordInboundPacket(packet, connection);
                }
                await handler.handle(packet, ConnectionContexts.of(this.server).contextOf(connection, this.inputs));
            } else if (session !== null) {
                if (recordInbound && this.inboundPacketRecorder !== undefined) {
                    this.recordInboundPacket(packet, connection);
                }
                await HandlerContexts.of(this.server).run(handler, packet, session);
            } else this.logger.debug(`Dropped §b${packet.constructor.name}§r: received before login completed`);
        } catch (error: unknown) {
            this.handlerError(packet, error, connection);
        }
    }

    /**
     * Applies one input-lane handler in one call, inside the input step, if {@link admitsDecoded}
     * lets it, and unless it is a replay, records its packet with the tick it ran in. What the
     * handler hands its step's outputs finishes outside the tick.
     *
     * @throws {Error} As {@link admitsDecoded} does.
     */
    private runInputHandler(
        gated: GatedPacket,
        connection: ClientConnection,
        recordInbound: boolean,
        expectedTick: number | undefined
    ): void {
        if (!this.admitsDecoded(gated, connection, expectedTick)) return;
        const { packet, handler } = gated;
        if (handler.lane !== 'input') throw new PrismarineNetworkErrors.NoInputLaneHandler({ name: packet.getName() });

        const report = (error: unknown) => this.handlerError(packet, error, connection);
        try {
            const session = connection.getPlayerSession();
            if (session === null) {
                this.logger.debug(`Dropped §b${packet.constructor.name}§r: received before login completed`);
                return;
            }
            if (recordInbound && this.inboundPacketRecorder !== undefined) this.recordInboundPacket(packet, connection);
            // Not awaited: the outputs finish outside the step, and `report` takes their failures.
            void HandlerContexts.of(this.server).runInput(handler, packet, session, report);
        } catch (error: unknown) {
            report(error);
        }
    }

    /**
     * The input step: applies the input-lane packets and player removals held since the last
     * one, in arrival order, each handler to its end before the next, in one call.
     *
     * @param budget - The most inputs to apply; the rest wait for the next step, in order.
     * @returns How many inputs were applied.
     */
    public admitInputs(budget?: number): number {
        return this.inputs.admit(budget);
    }

    /** How many inputs wait for the next input step. */
    public get pendingInputs(): number {
        return this.inputs.pending;
    }

    /**
     * Whether every frame and replayed record received so far has been decoded and routed, and
     * every handler it led to has run, or waits for the next input step: as a held input, behind
     * one, or for a chunk the step admits. A harness that steps the server reads it to know
     * nothing it sent is still being decoded or handled before it runs the next tick.
     */
    public isInboundSettled(): boolean {
        for (const chain of this.busyChains) {
            if (!chain.settled) return false;
        }
        return true;
    }

    /** Records only packets that have a live handler target, without changing handler flow. */
    private recordInboundPacket(packet: NetworkPacket<unknown>, connection: ClientConnection): void {
        const payload = this.packetPayloads?.get(packet);
        this.packetPayloads?.delete(packet);
        if (payload === undefined || this.inboundPacketRecorder === undefined) return;

        // A split screen player's packets arrive on its primary's transport, in one sequence.
        const order = this.connectionSequences?.get(
            connection instanceof SubClientConnection ? connection.getPrimary() : connection
        );
        if (order === undefined) return;

        const record = {
            connectionId: connection.getConnectionId(),
            order: this.nextInboundOrder,
            sequence: order.next,
            // The tick the handler runs in, which for an input-lane packet is the tick whose
            // input step applied it, and not the tick it arrived in.
            tick: this.server.getTick(),
            protocolVersion: connection.codec.protocolVersion,
            packetName: packet.getName(),
            payload: Buffer.from(payload)
        };
        this.nextInboundOrder += 1;
        order.next += 1;

        try {
            this.inboundPacketRecorder.record(record);
        } catch (error: unknown) {
            // Recording is diagnostic. A sink failure must not drop a packet or stop its handler.
            this.logger.error(`Inbound packet recorder failed for ${packet.getName()}: ${error}`);
            this.logger.error(error);
        }
    }

    /**
     * Dispatches one captured packet through a connection admitted by this dispatcher, on the
     * path a live packet takes.
     *
     * Call it for each record in captured global order, before the server runs the record's tick:
     * a connection-lane or read-lane record runs now, and an input-lane record is held for that
     * tick's input step, as a live packet is. The connection, global order, connection-local
     * sequence and protocol are checked here, so a record that fails them can be corrected and
     * offered again. The bytes, the phase and the tick are checked when the record's turn comes.
     *
     * @param record - The captured packet.
     * @param tickOffset - Added to the record's tick, for a replay that starts at another tick.
     * @returns Settles once the record's handler has run, which for an input-lane record is in
     *   the input step of its tick, so do not wait on it before running that tick.
     * @throws {Error} When the connection, global order, sequence, tick, protocol, or packet does not match.
     */
    public async replayInboundRecord(record: InboundPacketRecord, tickOffset = 0): Promise<void> {
        const connection = this.sessionManager.get(record.connectionId);
        if (connection === null)
            throw new PrismarineNetworkErrors.ReplayConnectionNotOpen({ connectionId: record.connectionId });

        const expectedOrder = this.nextReplayOrder;
        if (record.order !== expectedOrder) {
            throw new PrismarineNetworkErrors.ReplayOutOfOrder({ expectedOrder, order: record.order });
        }

        const expectedSequence = this.replaySequences.get(record.connectionId) ?? 0;
        if (record.sequence !== expectedSequence) {
            throw new PrismarineNetworkErrors.ReplayPacketOutOfSequence({
                connectionId: record.connectionId,
                expectedSequence,
                sequence: record.sequence
            });
        }
        if (connection.codec.protocolVersion !== record.protocolVersion) {
            throw new PrismarineNetworkErrors.ReplayProtocolMismatch({
                protocolVersion: record.protocolVersion,
                connectionCodecProtocolVersion: connection.codec.protocolVersion
            });
        }
        // Taken now rather than once the handler runs: the record after this one may come from
        // another connection, and an input-lane record does not run until its tick's input step.
        this.replaySequences.set(record.connectionId, expectedSequence + 1);
        this.nextReplayOrder = expectedOrder + 1;

        // Use the same per-connection queue as transport frames, and the same routing, so replay
        // cannot overtake an unfinished handler, or a held input, from that client.
        let routed: Routed | undefined;
        await this.inboundOf(connection).frames.append(async () => {
            if (this.sessionManager.get(record.connectionId) !== connection) {
                throw new PrismarineNetworkErrors.ReplayConnectionClosed({
                    connectionId: record.connectionId
                });
            }

            // Traces store packet bytes, not transport batches; rebuild one frame so playback exercises
            // the same compression and batch-decoding path as live traffic.
            const payload = Buffer.from(record.payload);
            const frame = (connection.hasCompression ? this.compressedBatchCodec : this.uncompressedBatchCodec).encode([
                payload
            ]);
            const packetPayloads = await this.splitBatch(frame, connection, false);
            if (packetPayloads.length !== 1) {
                throw new PrismarineNetworkErrors.ReplayFrameHasSeveralPackets({
                    packetName: record.packetName,
                    packetPayloadsCount: packetPayloads.length
                });
            }

            const packet = this.buildPacket(packetPayloads[0]!, connection);
            if (packet === undefined || packet.getName() !== record.packetName) {
                throw new PrismarineNetworkErrors.ReplayPacketNotDecodable({ name: record.packetName });
            }

            const gated = this.resolveHandler(packet);
            if (gated === undefined)
                throw new PrismarineNetworkErrors.ReplayPacketHasNoHandler({ packetName: record.packetName });

            const target = this.connectionFor(packet, connection);
            if (target === undefined) {
                throw new PrismarineNetworkErrors.ReplaySubClientNotOpen({
                    connectionId: record.connectionId,
                    packetName: record.packetName,
                    subClientId: packet.targetSubClientId
                });
            }

            // This input is already in the source trace; playback must not append it a second time.
            routed = this.route(gated, target, false, record.tick + tickOffset);
            if (routed.now) await routed.done;
            // Settled below; handled here so a step that runs first does not leave it unhandled.
            else void routed.done.catch(() => {});
        });
        if (routed !== undefined && !routed.now) await routed.done;
    }

    /**
     * One failure shape for the lookup and the handler itself, as the old dispatch had it. A
     * handler's failure on a connection whose player has not spawned is reported as a failed join.
     */
    private handlerError(packet: NetworkPacket<unknown>, error: unknown, connection?: ClientConnection): void {
        this.logger.error(`Handler error ${packet.constructor.name}-handler: (${error})`);
        this.logger.error(error);
        connection?.reportJoinFailure(
            this.logger,
            `The server failed to handle the client's ${packet.getName()}.`,
            error
        );
    }
}
