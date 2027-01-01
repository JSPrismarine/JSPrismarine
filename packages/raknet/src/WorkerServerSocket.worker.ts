import { isIPv6 } from 'node:net';
import { parentPort, workerData } from 'node:worker_threads';
import type { RemoteInfo } from 'node:dgram';
import Frame from './protocol/Frame';
import type { Logger } from './RakNetPeer';
import { RakNetPriority } from './Session';
import type RakNetSession from './Session';
import { RingDatagramSource } from './RingDatagramSource';
import type { WorkerSharedPort } from './RingDatagramSource';
import ServerSocket from './ServerSocket';
import SharedByteRing from './SharedByteRing';
import WorkerEventQueue from './WorkerEventQueue';
import WorkerPump from './WorkerPump';
import { ServerName } from './utils/ServerName';
import { MOTD_ORDERS } from './utils/RefreshBank';
import type { MotdRotation } from './utils/RefreshBank';
import type { ServerNameSnapshot } from './utils/ServerName';
import type { SocketBufferOptions } from './SocketBuffers';
import { RaknetErrors } from '@jsprismarine/errors/raknet';

const EVENT_CONNECTED = 1;
const EVENT_FRAME = 2;
const EVENT_CLOSED = 3;
const EVENT_RAW = 4;
const EVENT_ROUND_TRIP = 5;
const COMMAND_FRAME = 1;
const COMMAND_DISCONNECT = 2;
const COMMAND_DISCONNECT_IMMEDIATE = 3;
const COMMAND_RAW = 4;
const EVENT_HEADER_BYTES = 9;
const MAX_PENDING_BYTES = 8 * 1024 * 1024;

interface WorkerServerOptions {
    readonly address: string;
    readonly port: number;
    readonly maxConnections: number;
    readonly serverGuid: string;
    readonly name: ServerNameSnapshot;
    readonly socketBufferOptions: SocketBufferOptions;
    readonly outboundMemory: SharedArrayBuffer;
    readonly inboundMemory: SharedArrayBuffer;
    readonly metricsMemory: SharedArrayBuffer;
    readonly ringCapacity: number;
    /** The rings of a port the native networking library shares with RakNet, when this listener uses one. */
    readonly sharedPort?: WorkerSharedPort;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const isMotdRotation = (value: unknown): value is MotdRotation =>
    isRecord(value) &&
    Array.isArray(value.motds) &&
    value.motds.every((motd) => typeof motd === 'string') &&
    MOTD_ORDERS.some((order) => order === value.order);

const isServerNameSnapshot = (value: unknown): value is ServerNameSnapshot =>
    isRecord(value) &&
    typeof value.motd === 'string' &&
    (value.rotation === undefined || isMotdRotation(value.rotation)) &&
    typeof value.name === 'string' &&
    typeof value.protocol === 'number' &&
    typeof value.version === 'string' &&
    typeof value.onlinePlayers === 'number' &&
    typeof value.maxPlayers === 'number' &&
    typeof value.gamemode === 'string' &&
    typeof value.serverId === 'string' &&
    typeof value.port === 'number' &&
    typeof value.portV6 === 'number';

const isWorkerOptions = (value: unknown): value is WorkerServerOptions =>
    isRecord(value) &&
    typeof value.address === 'string' &&
    typeof value.port === 'number' &&
    typeof value.maxConnections === 'number' &&
    typeof value.serverGuid === 'string' &&
    isServerNameSnapshot(value.name) &&
    isRecord(value.socketBufferOptions) &&
    value.outboundMemory instanceof SharedArrayBuffer &&
    value.inboundMemory instanceof SharedArrayBuffer &&
    value.metricsMemory instanceof SharedArrayBuffer &&
    typeof value.ringCapacity === 'number' &&
    (value.sharedPort === undefined ||
        (isRecord(value.sharedPort) &&
            value.sharedPort.inbound instanceof SharedArrayBuffer &&
            value.sharedPort.outbound instanceof SharedArrayBuffer &&
            (value.sharedPort.family === 4 || value.sharedPort.family === 6) &&
            typeof value.sharedPort.port === 'number'));

const options = workerData;
if (!isWorkerOptions(options)) throw new RaknetErrors.WorkerReceivedInvalidStartupData();
if (!parentPort) throw new RaknetErrors.WorkerHasNoParentPort();

const workerPort = parentPort;
const inbound = new SharedByteRing(options.ringCapacity, options.outboundMemory);
const outbound = new SharedByteRing(options.ringCapacity, options.inboundMemory);
const metrics = new Int32Array(options.metricsMemory);
const pendingEvents = new WorkerEventQueue(outbound, MAX_PENDING_BYTES);
let nextSessionId = 1;
const idsByAddress = new Map<string, number>();
const sessionsById = new Map<number, RakNetSession>();
/** What the metrics last saw of each session, and the round trip time last reported to the main thread. */
const lastSessionMetrics = new Map<
    number,
    { retransmissions: number; roundTrips: number; reportedRoundTripMs: number | undefined }
>();

const makeLogger = (): Logger => {
    const write = (level: string, values: unknown[]): void => {
        workerPort.postMessage({
            type: 'log',
            level,
            text: values
                .map((value) => (value instanceof Error ? `${value.name}: ${value.message}` : String(value)))
                .join(' ')
        });
    };

    return {
        info: (...values: unknown[]) => write('info', values),
        warn: (...values: unknown[]) => write('warn', values),
        error: (...values: unknown[]) => write('error', values),
        verbose: (...values: unknown[]) => write('verbose', values),
        debug: (...values: unknown[]) => write('debug', values),
        silly: (...values: unknown[]) => write('silly', values)
    };
};

const workerLogger = makeLogger();
const serverName = new ServerName(
    {
        getConfig: () => ({
            getMotd: () => options.name.motd,
            getGamemode: () => options.name.gamemode,
            getMaxPlayers: () => options.name.maxPlayers
        })
    },
    { protocolVersion: options.name.protocol, minecraftVersions: [options.name.version] }
);

// This copy mirrors the main thread's name, player count included: the count the main thread
// reports is what the pong says, not the sessions this worker's socket happens to hold.
serverName.ownPlayerCount();

const applyServerName = (snapshot: ServerNameSnapshot): void => {
    serverName.update({ motd: snapshot.motd, rotation: snapshot.rotation, name: snapshot.name });
    serverName.setProtocol(snapshot.protocol);
    serverName.setVersion(snapshot.version);
    serverName.setOnlinePlayerCount(snapshot.onlinePlayers);
    serverName.setMaxPlayerCount(snapshot.maxPlayers);
    serverName.setGamemode(snapshot.gamemode);
    serverName.setServerId(BigInt(snapshot.serverId));
    serverName.setPort(snapshot.port);
    serverName.setPortV6(snapshot.portV6);
};
applyServerName(options.name);

/** Settles the shared port's attach once the main thread says the rings are attached. */
let resolveAttached: ((outboundWakePort: number) => void) | undefined;

const server = new ServerSocket(
    options.maxConnections,
    false,
    serverName,
    workerLogger,
    options.socketBufferOptions,
    'copy',
    BigInt(options.serverGuid),
    options.sharedPort === undefined
        ? undefined
        : new RingDatagramSource(
              options.sharedPort,
              options.sharedPort.family,
              options.sharedPort.port,
              // The main thread holds the native library; it attaches the rings and answers.
              (wakePort) =>
                  new Promise<number>((resolve) => {
                      resolveAttached = resolve;
                      workerPort.postMessage({ type: 'attach-rings', wakePort });
                  })
          )
);

const writeEvent = (type: number, id: number, address: string, port: number, payload: Buffer): void => {
    const addressBytes = Buffer.from(address);
    const header = Buffer.allocUnsafe(EVENT_HEADER_BYTES);
    header[0] = type;
    header.writeUInt32LE(id, 1);
    header.writeUInt16LE(port, 5);
    header.writeUInt16LE(addressBytes.byteLength, 7);
    const parts = [header, addressBytes, payload];
    if (pendingEvents.write(parts)) {
        if (pendingEvents.waiting) pump.retry();
        return;
    }

    workerLogger.error(`Inbound worker ring and ${MAX_PENDING_BYTES}-byte staging queue are full`);
    const session = sessionsById.get(id);
    if (session && !session.isClosing()) session.disconnectImmediate('network worker inbound queue overflow');
};

server.on('openConnection', (session: RakNetSession) => {
    const id = nextSessionId++;
    const address = session.getAddress();
    sessionsById.set(id, session);
    idsByAddress.set(address.toToken(), id);

    const payload = Buffer.allocUnsafe(10);
    payload.writeUInt16LE(session.getMTU(), 0);
    payload.writeBigUInt64LE(session.guid, 2);
    writeEvent(EVENT_CONNECTED, id, address.getAddress(), address.getPort(), payload);
});

server.on('encapsulated', (frame: Frame, address: { toToken(): string; getAddress(): string; getPort(): number }) => {
    const id = idsByAddress.get(address.toToken());
    if (id === undefined) return;
    writeEvent(EVENT_FRAME, id, address.getAddress(), address.getPort(), frame.content);
});

server.on(
    'closeConnection',
    (address: { toToken(): string; getAddress(): string; getPort(): number }, reason?: string) => {
        const id = idsByAddress.get(address.toToken());
        if (id === undefined) return;
        writeEvent(EVENT_CLOSED, id, address.getAddress(), address.getPort(), Buffer.from(reason ?? 'closed'));
        idsByAddress.delete(address.toToken());
        sessionsById.delete(id);
        lastSessionMetrics.delete(id);
    }
);

server.on('raw', (buffer: Buffer, address: { getAddress(): string; getPort(): number }) => {
    writeEvent(EVENT_RAW, 0, address.getAddress(), address.getPort(), buffer);
});

/** Carries out the main thread's commands in order. @returns Whether there were any. */
const drainCommands = (): boolean => {
    for (let found = false; ; found = true) {
        const command = inbound.tryRead();
        if (command === null || command.byteLength === 0) return found;

        const type = command[0]!;
        if (type === COMMAND_FRAME && command.byteLength >= 8) {
            const sessionId = command.readUInt32LE(1);
            const reliability = command[5]!;
            const orderChannel = command[6]!;
            const priority = command[7]!;
            const session = sessionsById.get(sessionId);
            if (!session || reliability > 7 || orderChannel >= 32 || priority > RakNetPriority.IMMEDIATE) {
                continue;
            }

            const frame = new Frame();
            frame.reliability = reliability;
            frame.orderChannel = orderChannel;
            frame.content = command.subarray(8);
            session.sendFrame(frame, priority);
            continue;
        }

        if ((type === COMMAND_DISCONNECT || type === COMMAND_DISCONNECT_IMMEDIATE) && command.byteLength >= 7) {
            const sessionId = command.readUInt32LE(1);
            const reasonLength = command.readUInt16LE(5);
            if (7 + reasonLength > command.byteLength) continue;
            const reason = command.toString('utf8', 7, 7 + reasonLength);
            const session = sessionsById.get(sessionId);
            if (!session) continue;
            if (type === COMMAND_DISCONNECT) session.disconnect(reason);
            else session.disconnectImmediate(reason);
            continue;
        }

        if (type === COMMAND_RAW && command.byteLength >= EVENT_HEADER_BYTES) {
            const port = command.readUInt16LE(5);
            const addressLength = command.readUInt16LE(7);
            const payloadOffset = EVENT_HEADER_BYTES + addressLength;
            if (payloadOffset > command.byteLength) continue;
            const address = command.toString('utf8', EVENT_HEADER_BYTES, payloadOffset);
            const rinfo: RemoteInfo = { address, port, family: isIPv6(address) ? 'IPv6' : 'IPv4', size: 0 };
            server.sendBuffer(command.subarray(payloadOffset), rinfo);
        }
    }
};

const updateMetrics = (): void => {
    let sampled = false;
    for (const [id, session] of sessionsById) {
        const previous = lastSessionMetrics.get(id) ?? {
            retransmissions: 0,
            roundTrips: 0,
            reportedRoundTripMs: undefined
        };
        const retransmissions = session.getRetransmissionCount();
        const roundTrips = session.getRoundTripSampleCount();
        if (retransmissions > previous.retransmissions) {
            Atomics.add(metrics, 1, retransmissions - previous.retransmissions);
        }
        const rtt = session.getRTT();
        let reportedRoundTripMs = previous.reportedRoundTripMs;
        if (rtt !== null) {
            const rttMicros = Math.max(0, Math.round(rtt * 1000));
            let old = Atomics.load(metrics, 0);
            while (rttMicros > old) {
                const seen = Atomics.compareExchange(metrics, 0, old, rttMicros);
                if (seen === old) break;
                old = seen;
            }
            // The main thread hears of the estimate when it moves by a whole millisecond, not on
            // every acknowledgment, which keeps the ring for frames.
            if (Math.round(rtt) !== reportedRoundTripMs) {
                reportedRoundTripMs = Math.round(rtt);
                const payload = Buffer.allocUnsafe(4);
                payload.writeUInt32LE(Math.min(rttMicros, 0xffffffff), 0);
                writeEvent(EVENT_ROUND_TRIP, id, '', 0, payload);
            }
        }
        // Counted after the round trip event is written, so a main thread that sees the count
        // finds the event behind it in the inbound ring.
        if (roundTrips > previous.roundTrips) {
            Atomics.add(metrics, 2, roundTrips - previous.roundTrips);
            sampled = true;
        }
        lastSessionMetrics.set(id, { retransmissions, roundTrips, reportedRoundTripMs });
    }
    // Wakes `WorkerServerSocket.waitForRoundTripSamples`.
    if (sampled) Atomics.notify(metrics, 2);
};

const pump = new WorkerPump(inbound, () => {
    pendingEvents.drain();
    return drainCommands() || pendingEvents.waiting;
});

// Only a session's acknowledgments and retransmissions move the figures, so a server without one
// has nothing to report.
server.on('tick', updateMetrics);

server.once('listening', (port: number) => {
    workerPort.postMessage({ type: 'ready', port, serverGuid: server.getServerGuid().toString() });
});
// A port another program holds fails the worker the way a crash would, and the parent reports it.
server.once('error', (error: Error) => {
    workerPort.postMessage({ type: 'failure', text: error.message });
});
server.start(options.address, options.port);

workerPort.on('message', (message: unknown) => {
    if (typeof message !== 'object' || message === null || !('type' in message)) return;
    if (message.type === 'stop') {
        drainCommands();
        pump.stop();
        server.kill();
        workerPort.close();
        return;
    }

    if (message.type === 'wake') {
        pump.wake();
        return;
    }

    if (
        message.type === 'rings-attached' &&
        'outboundWakePort' in message &&
        typeof message.outboundWakePort === 'number'
    ) {
        resolveAttached?.(message.outboundWakePort);
        resolveAttached = undefined;
        return;
    }

    if (message.type === 'max-connections' && 'value' in message && typeof message.value === 'number') {
        server.setMaxConnections(message.value);
        return;
    }

    if (message.type === 'server-name' && 'snapshot' in message && isServerNameSnapshot(message.snapshot)) {
        applyServerName(message.snapshot);
    }
});

workerPort.on('close', () => {
    pump.stop();
    server.kill();
});

// Commands may have been written before this thread could hear of them.
pump.wake();
