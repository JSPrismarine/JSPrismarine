import type { RemoteInfo } from 'node:dgram';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    CONNECTION_ATTEMPT_INTERVAL_MS,
    CONNECTION_ATTEMPT_TIMEOUT_MS,
    DEFAULT_MAX_PENDING_CONNECTIONS,
    DEFAULT_MAX_PENDING_CONNECTIONS_PER_ADDRESS,
    HANDSHAKE_TIMEOUT_MS,
    MAX_INBOUND_BUFFER_BYTES,
    SESSION_TIMEOUT_MS
} from './Constants';
import type { DatagramListener, DatagramSource } from './DatagramSource';
import type { RakNetPeer } from './RakNetPeer';
import ServerSocket from './ServerSocket';
import Session, { RakNetRole, SessionStatus } from './Session';
import type { SessionOptions } from './Session';
import ACK from './protocol/ACK';
import Frame from './protocol/Frame';
import FrameReliability from './protocol/FrameReliability';
import FrameSet from './protocol/FrameSet';
import NACK from './protocol/NACK';
import { MessageIdentifiers } from './protocol/MessageIdentifiers';
import type Packet from './protocol/Packet';
import ConnectionRequest from './protocol/login/ConnectionRequest';
import OpenConnectionRequest2 from './protocol/connection/OpenConnectionRequest2';
import InetAddress from './utils/InetAddress';
import { ServerName } from './utils/ServerName';

const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), verbose: vi.fn(), debug: vi.fn(), silly: vi.fn() };
const REMOTE: RemoteInfo = { address: '192.0.2.1', port: 19132, family: 'IPv4', size: 0 };

/** A session with a peer that records what it sends, what it emits and why it was removed. */
const makeSession = (options?: SessionOptions, role = RakNetRole.SERVER) => {
    const sent: Buffer[] = [];
    const emitted: Array<[string, unknown]> = [];
    const removed: string[] = [];
    const peer: RakNetPeer = {
        getLogger: () => logger,
        sendPacket: (packet: Packet) => {
            packet.encode();
            sent.push(Buffer.from(packet.getBuffer()));
        },
        emit: (event: string | symbol, ...args: unknown[]) => {
            emitted.push([String(event), args[0]]);
            return true;
        },
        removeSession: (_session, reason) => {
            removed.push(reason ?? '');
        }
    };
    const session = new Session(peer, 1492, REMOTE, 1n, role, options);
    return { session, sent, emitted, removed };
};

/** One data datagram carrying `frames`. */
const datagram = (sequenceNumber: number, ...frames: Frame[]): Buffer => {
    const frameSet = new FrameSet();
    frameSet.sequenceNumber = sequenceNumber;
    frameSet.frames = frames;
    frameSet.encode();
    return Buffer.from(frameSet.getBuffer());
};

const orderedFrame = (reliableIndex: number, orderChannel: number, orderIndex: number, content: Buffer): Frame => {
    const frame = new Frame();
    frame.reliability = FrameReliability.RELIABLE_ORDERED;
    frame.reliableIndex = reliableIndex;
    frame.orderChannel = orderChannel;
    frame.orderIndex = orderIndex;
    frame.content = content;
    return frame;
};

const connectionRequest = (reliability: FrameReliability, reliableIndex: number): Frame => {
    const request = new ConnectionRequest();
    request.clientGUID = 7n;
    request.requestTimestamp = 1n;
    request.encode();
    const frame = new Frame();
    frame.reliability = reliability;
    frame.reliableIndex = reliableIndex;
    frame.orderChannel = 0;
    frame.orderIndex = reliableIndex;
    frame.content = Buffer.from(request.getBuffer());
    return frame;
};

/** The game messages in what the session sent, by their first byte. */
const sentMessageIds = (sent: readonly Buffer[]): number[] =>
    sent
        .filter((buffer) => (buffer[0]! & 0xc0) === 0x80)
        .flatMap((buffer) => {
            const frameSet = new FrameSet(buffer);
            frameSet.decode();
            return frameSet.frames.map((frame) => frame.content[0]!);
        });

afterEach(() => {
    vi.useRealTimers();
});

describe('a half-open handshake', () => {
    it('is dropped a fixed time after it was created, however much the peer sends', () => {
        vi.useFakeTimers({ toFake: ['performance'] });
        const { session, removed } = makeSession();
        const ack = new ACK();
        ack.sequenceNumbers = [0];
        ack.encode();

        for (let elapsed = 0; elapsed <= HANDSHAKE_TIMEOUT_MS; elapsed += 1_000) {
            session.handle(Buffer.from(ack.getBuffer()));
            vi.advanceTimersByTime(1_000);
            session.update(performance.now());
        }

        expect(removed).toEqual(['handshake timeout']);
        expect(session.isDisconnected()).toBe(true);
    });

    it('is not kept alive by datagrams that do not decode', () => {
        vi.useFakeTimers({ toFake: ['performance'] });
        const { session, removed } = makeSession();
        session['state'] = SessionStatus.CONNECTED;

        for (let elapsed = 0; elapsed <= SESSION_TIMEOUT_MS; elapsed += 1_000) {
            // A data datagram header with a truncated sequence number.
            expect(() => session.handle(Buffer.from([0x84, 0x00, 0x00]))).toThrow();
            vi.advanceTimersByTime(1_000);
            session.update(performance.now());
        }

        expect(removed).toEqual(['timeout']);
    });
});

/** A datagram source a test feeds by hand, recording what the socket sends. */
class FakeSource implements DatagramSource {
    private listener: DatagramListener | undefined;
    public readonly sent: Buffer[] = [];

    public start(_address: string, _port: number, listener: DatagramListener): Promise<number> {
        this.listener = listener;
        return Promise.resolve(19132);
    }

    public send(data: Buffer | readonly Buffer[]): void {
        this.sent.push(Buffer.isBuffer(data) ? data : Buffer.concat(data));
    }

    public close(): void {}

    public deliver(datagram: Buffer, from: RemoteInfo): void {
        this.listener?.(datagram, from);
    }
}

describe('admitting a connection', () => {
    const openServer = async (maxConnections: number) => {
        const source = new FakeSource();
        const name = new ServerName(
            { getConfig: () => ({ getMotd: () => 'x', getGamemode: () => 'survival', getMaxPlayers: () => 2 }) },
            { protocolVersion: 0, minecraftVersions: ['0.0.0'] }
        );
        const server = new ServerSocket(maxConnections, false, name, logger, {}, 'copy', undefined, source);
        const listening = new Promise<void>((resolve) => server.once('listening', () => resolve()));
        server.start('127.0.0.1', 0);
        await listening;
        return { server, source };
    };

    let guid = 100n;
    /** Sends an `OpenConnectionRequest2` and returns the id of the reply, or undefined for none. */
    const requestFrom = (
        source: FakeSource,
        address: string,
        port: number,
        clientGUID: bigint = guid++
    ): number | undefined => {
        const request = new OpenConnectionRequest2();
        request.serverAddress = new InetAddress('127.0.0.1', 19132);
        request.mtuSize = 1400;
        request.clientGUID = clientGUID;
        request.encode();
        source.sent.length = 0;
        source.deliver(Buffer.from(request.getBuffer()), { address, port, family: 'IPv4', size: 0 });
        return source.sent[0]?.[0];
    };

    /** Finishes the connected handshake of the session at `address:port`, as a client would. */
    const completeHandshake = (server: ServerSocket, address: string, port: number): void => {
        const session = server.getSessionByAddress({ address, port, family: 'IPv4', size: 0 })!;
        const frame = orderedFrame(0, 0, 0, Buffer.from([MessageIdentifiers.NEW_INCOMING_CONNECTION]));
        session.handle(datagram(0, frame));
    };

    it('does not count handshakes that never finish against the connection limit', async () => {
        const { server, source } = await openServer(2);
        try {
            const replies = [
                requestFrom(source, '198.51.100.1', 1),
                requestFrom(source, '198.51.100.2', 1),
                requestFrom(source, '198.51.100.3', 1)
            ];

            expect(replies).toEqual([
                MessageIdentifiers.OPEN_CONNECTION_REPLY_2,
                MessageIdentifiers.OPEN_CONNECTION_REPLY_2,
                MessageIdentifiers.OPEN_CONNECTION_REPLY_2
            ]);
        } finally {
            server.kill();
        }
    });

    it('refuses a connection once the connected sessions fill the limit', async () => {
        const { server, source } = await openServer(1);
        try {
            requestFrom(source, '198.51.100.1', 1);
            server.getSessions()[0]!['state'] = SessionStatus.CONNECTED;

            expect(requestFrom(source, '198.51.100.2', 1)).toBe(MessageIdentifiers.NO_FREE_INCOMING_CONNECTIONS);
        } finally {
            server.kill();
        }
    });

    it('refuses a handshake that finishes after the connected sessions filled the limit', async () => {
        const { server, source } = await openServer(1);
        const opened: Session[] = [];
        server.on('openConnection', (session) => opened.push(session));
        try {
            // Both are admitted while the one slot is free.
            requestFrom(source, '198.51.100.1', 1);
            requestFrom(source, '198.51.100.2', 1);

            completeHandshake(server, '198.51.100.1', 1);
            completeHandshake(server, '198.51.100.2', 1);

            const connected = server.getSessions().filter((session) => session.getState() === SessionStatus.CONNECTED);
            expect(connected.map((session) => session.rinfo.address)).toEqual(['198.51.100.1']);
            expect(opened.map((session) => session.rinfo.address)).toEqual(['198.51.100.1']);
        } finally {
            server.kill();
        }
    });

    it('stays silent to a handshake over the per-address cap rather than calling the server full', async () => {
        const { server, source } = await openServer(1_000);
        try {
            const replies = Array.from({ length: DEFAULT_MAX_PENDING_CONNECTIONS_PER_ADDRESS + 1 }, (_, port) =>
                requestFrom(source, '198.51.100.1', port + 1)
            );

            expect(replies.at(-2)).toBe(MessageIdentifiers.OPEN_CONNECTION_REPLY_2);
            expect(replies.at(-1)).toBeUndefined();
            expect(requestFrom(source, '198.51.100.2', 1)).toBe(MessageIdentifiers.OPEN_CONNECTION_REPLY_2);
        } finally {
            server.kill();
        }
    });

    it('stays silent to a handshake over the overall cap', async () => {
        const { server, source } = await openServer(1_000);
        try {
            const replies = Array.from({ length: DEFAULT_MAX_PENDING_CONNECTIONS + 1 }, (_, index) =>
                requestFrom(source, `198.51.${Math.floor(index / 200)}.${(index % 200) + 1}`, 1)
            );

            expect(replies.at(-2)).toBe(MessageIdentifiers.OPEN_CONNECTION_REPLY_2);
            expect(replies.at(-1)).toBeUndefined();
        } finally {
            server.kill();
        }
    });

    it('takes its handshake caps from the session options', async () => {
        const { server, source } = await openServer(1_000);
        server.setSessionOptions({ maxPendingConnections: 3, maxPendingConnectionsPerAddress: 1 });
        try {
            expect(requestFrom(source, '198.51.100.1', 1)).toBe(MessageIdentifiers.OPEN_CONNECTION_REPLY_2);
            expect(requestFrom(source, '198.51.100.1', 2)).toBeUndefined();
            expect(requestFrom(source, '198.51.100.2', 1)).toBe(MessageIdentifiers.OPEN_CONNECTION_REPLY_2);
            expect(requestFrom(source, '198.51.100.3', 1)).toBe(MessageIdentifiers.OPEN_CONNECTION_REPLY_2);
            expect(requestFrom(source, '198.51.100.4', 1)).toBeUndefined();
        } finally {
            server.kill();
        }
    });

    it('connects every client of one address that retries, however many more than the cap', async () => {
        vi.useFakeTimers({ toFake: ['performance'] });
        const { server, source } = await openServer(1_000);
        const address = '198.51.100.1';
        const clients = DEFAULT_MAX_PENDING_CONNECTIONS_PER_ADDRESS * 3;
        try {
            const waiting = new Set(Array.from({ length: clients }, (_, index) => index + 1));
            const refused: number[] = [];
            // Each client asks again every retry interval until its attempt deadline, as
            // ClientSocket does. It finishes its handshake once the server answers, and gives
            // up on a refusal, which ClientSocket treats as final.
            for (let elapsed = 0; elapsed < CONNECTION_ATTEMPT_TIMEOUT_MS && waiting.size > 0;) {
                // Every client still waiting asks before any finishes, so they are all pending at once.
                const replies = [...waiting].map(
                    (port) => [port, requestFrom(source, address, port, 10_000n + BigInt(port))] as const
                );
                for (const [port, reply] of replies) {
                    if (reply === undefined) continue;
                    waiting.delete(port);
                    if (reply === MessageIdentifiers.OPEN_CONNECTION_REPLY_2) completeHandshake(server, address, port);
                    else refused.push(port);
                }
                vi.advanceTimersByTime(CONNECTION_ATTEMPT_INTERVAL_MS);
                elapsed += CONNECTION_ATTEMPT_INTERVAL_MS;
            }

            expect(refused).toEqual([]);
            expect(waiting.size).toBe(0);
            const connected = server.getSessions().filter((session) => session.getState() === SessionStatus.CONNECTED);
            expect(connected).toHaveLength(clients);
        } finally {
            server.kill();
        }
    });
});

describe('the send backlog', () => {
    const fill = (session: Session, bytes: number): void => {
        for (let queued = 0; queued < bytes; queued += 1_000) {
            const frame = new Frame();
            frame.reliability = FrameReliability.RELIABLE_ORDERED;
            frame.orderChannel = 0;
            frame.content = Buffer.alloc(1_000);
            session.sendFrame(frame);
        }
        session.sendFrameQueue();
    };

    it('disconnects a peer that falls further behind than the cap', () => {
        const { session, removed } = makeSession({ maxSendBacklogBytes: 100_000 });

        fill(session, 200_000);
        session.update();

        expect(removed).toEqual(['send backlog']);
    });

    it('counts nothing once every queued datagram has gone out, a canceled retry included', () => {
        const { session, sent } = makeSession();
        session['state'] = SessionStatus.CONNECTED;
        const acknowledge = (...sequenceNumbers: number[]): void => {
            const ack = new ACK();
            ack.sequenceNumbers = sequenceNumbers;
            ack.encode();
            session.handle(Buffer.from(ack.getBuffer()));
        };
        const sequenceOf = (buffer: Buffer): number => {
            const frameSet = new FrameSet(buffer);
            frameSet.decode();
            return frameSet.sequenceNumber;
        };

        // Ten datagrams, which the one-MTU starting window holds back until they are acknowledged.
        fill(session, 10_000);
        acknowledge(sequenceOf(sent[0]!));
        expect(sent).toHaveLength(3);

        // A NACK puts one datagram back in the queue behind the other one still in flight, and
        // an acknowledgment then makes that retry unnecessary.
        const lost = new FrameSet(sent[1]!);
        lost.decode();
        const nack = new NACK();
        nack.sequenceNumbers = [lost.sequenceNumber];
        nack.encode();
        session.handle(Buffer.from(nack.getBuffer()));
        // What handleACK does for a message it acknowledges, done here because no ACK can name
        // a datagram the NACK already dropped from the history.
        const { reliableIndex } = lost.frames[0]!;
        expect(reliableIndex).not.toBeNull();
        if (reliableIndex === null) return;
        session['resendBuffer'].delete(reliableIndex);
        session['cancelQueuedRetransmission'](reliableIndex);

        expect(session['pendingFrameSets'].length).toBeGreaterThan(0);
        for (let round = 0; round < 20 && session['pendingFrameSets'].length > 0; round++) {
            acknowledge(...sent.map(sequenceOf));
        }

        expect(session['pendingFrameSets']).toHaveLength(0);
        expect(session['pendingFrameSetBytes']).toBe(0);
    });

    it('keeps a peer whose backlog stays under the cap', () => {
        const { session, removed } = makeSession({ maxSendBacklogBytes: 100_000 });

        fill(session, 50_000);
        session.update();

        expect(removed).toEqual([]);
    });

    it('disconnects a peer that sends but never acknowledges', () => {
        vi.useFakeTimers({ toFake: ['performance'] });
        const { session, removed } = makeSession();
        session['state'] = SessionStatus.CONNECTED;
        fill(session, 1_000);

        // The peer keeps talking, so the session never goes idle, but never acknowledges.
        for (let elapsed = 0, sequence = 0; elapsed <= SESSION_TIMEOUT_MS + 1_000; elapsed += 500, sequence++) {
            const chatter = new Frame();
            chatter.reliability = FrameReliability.UNRELIABLE;
            chatter.content = Buffer.from([0xfe]);
            session.handle(datagram(sequence, chatter));
            vi.advanceTimersByTime(500);
            session.update(performance.now());
        }

        expect(removed).toEqual(['unacknowledged']);
    });

    it('keeps a peer that acknowledges other datagrams while one message keeps getting lost', () => {
        vi.useFakeTimers({ toFake: ['performance'] });
        const { session, sent, removed } = makeSession();
        session['state'] = SessionStatus.CONNECTED;
        const lostReliableIndex = 0;
        // Small enough that the lost message's retries never close the window on the rest.
        const sendSmall = (): void => {
            const frame = new Frame();
            frame.reliability = FrameReliability.RELIABLE_ORDERED;
            frame.orderChannel = 0;
            frame.content = Buffer.alloc(100);
            session.sendFrame(frame);
            session.sendFrameQueue();
        };
        sendSmall();

        // Every datagram is acknowledged except the ones carrying the first message, which is
        // lost on each retransmission for longer than the session timeout.
        for (let elapsed = 0; elapsed <= SESSION_TIMEOUT_MS * 2; elapsed += 500) {
            sendSmall();
            const delivered = sent
                .filter((buffer) => (buffer[0]! & 0xc0) === 0x80)
                .map((buffer) => {
                    const frameSet = new FrameSet(buffer);
                    frameSet.decode();
                    return frameSet;
                })
                .filter((frameSet) => frameSet.frames.every((frame) => frame.reliableIndex !== lostReliableIndex));
            const ack = new ACK();
            ack.sequenceNumbers = delivered.map((frameSet) => frameSet.sequenceNumber);
            ack.encode();
            session.handle(Buffer.from(ack.getBuffer()));
            vi.advanceTimersByTime(500);
            session.update(performance.now());
        }

        expect(session['resendBuffer'].has(lostReliableIndex)).toBe(true);
        expect(removed).toEqual([]);
    });
});

describe('inbound buffering', () => {
    it('disconnects a peer that makes the session hold more than its byte budget', () => {
        const { session, removed } = makeSession();
        session['state'] = SessionStatus.CONNECTED;
        const content = Buffer.alloc(1_200, 1);

        // Ordering index 0 never arrives on any channel, so everything after it is held.
        let reliableIndex = 0;
        for (let sent = 0; sent <= MAX_INBOUND_BUFFER_BYTES && removed.length === 0; sent += content.byteLength) {
            const channel = reliableIndex % 32;
            const orderIndex = Math.floor(reliableIndex / 32) + 1;
            session.handle(datagram(reliableIndex, orderedFrame(reliableIndex, channel, orderIndex, content)));
            reliableIndex++;
        }

        expect(removed).toEqual(['receive buffer full']);
    });

    it('disconnects a peer whose split message grows past the largest allowed', () => {
        const { session, removed } = makeSession();
        session['state'] = SessionStatus.CONNECTED;

        for (let index = 0; index < 2_048 && removed.length === 0; index++) {
            const fragment = orderedFrame(index, 0, 0, Buffer.alloc(1_400, 2));
            fragment.fragmentId = 1;
            fragment.fragmentIndex = index;
            fragment.fragmentSize = 2_048;
            session.handle(datagram(index, fragment));
        }

        expect(removed).toEqual(['message too large']);
    });

    it('copies a held frame rather than keeping a view of its datagram', () => {
        const { session, emitted } = makeSession();
        session['state'] = SessionStatus.CONNECTED;

        const later = datagram(0, orderedFrame(0, 0, 1, Buffer.from([0xfe, 2])));
        session.handle(later);
        later.fill(0);
        session.handle(datagram(1, orderedFrame(1, 0, 0, Buffer.from([0xfe, 1]))));

        const delivered = emitted.filter(([event]) => event === 'encapsulated').map(([, frame]) => frame);
        expect(delivered.map((frame) => (frame instanceof Frame ? [...frame.content] : []))).toEqual([
            [0xfe, 1],
            [0xfe, 2]
        ]);
    });

    it('drops a datagram larger than the session MTU', () => {
        const { session, emitted, sent } = makeSession();
        session['state'] = SessionStatus.CONNECTED;

        session.handle(datagram(0, orderedFrame(0, 0, 0, Buffer.alloc(session.getMTU(), 0xfe))));
        session.update();

        expect(emitted.filter(([event]) => event === 'encapsulated')).toHaveLength(0);
        expect(sent).toHaveLength(0);
    });
});

describe('answering CONNECTION_REQUEST', () => {
    it('answers the first request, and a repeat of it once', () => {
        const { session, sent } = makeSession();

        for (let index = 0; index < 5; index++) {
            session.handle(datagram(index, connectionRequest(FrameReliability.RELIABLE_ORDERED, index)));
        }

        const accepted = sentMessageIds(sent).filter((id) => id === MessageIdentifiers.CONNECTION_REQUEST_ACCEPTED);
        expect(accepted).toHaveLength(2);
    });

    it('ignores an unreliable request', () => {
        const { session, sent } = makeSession();

        for (let index = 0; index < 5; index++) {
            session.handle(datagram(index, connectionRequest(FrameReliability.UNRELIABLE, index)));
        }

        expect(sentMessageIds(sent)).not.toContain(MessageIdentifiers.CONNECTION_REQUEST_ACCEPTED);
    });
});
