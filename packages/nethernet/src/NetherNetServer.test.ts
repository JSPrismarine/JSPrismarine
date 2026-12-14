import { createPublicKey, generateKeyPairSync } from 'node:crypto';
import dgram from 'node:dgram';
import { once } from 'node:events';
import { describe, expect, it, vi } from 'vitest';

import { SEGMENT_BYTES } from './Connection';
import type { Connection } from './Connection';
import { BEDROCK_CURVE } from './es384';
import { LanDiscovery } from './LanDiscovery';
import { NetherNetClient } from './NetherNetClient';
import { NetherNetIdentity } from './NetherNetIdentity';
import { NetherNetServer } from './NetherNetServer';
import { PortAllocator } from './PortAllocator';
import {
    DiscoveryPacketType,
    LAN_PROTOCOL_RELIABLE,
    decodeDiscoveryPacket,
    encodeDiscoveryPacket
} from './protocol/Discovery';
import type { DiscoveryPacket } from './protocol/Discovery';
import { SignalStructure, SignalType } from './protocol/Signal';
import { fakePeer } from './testing/fakePeer.test-utils';
import { loadDriver, nativeAvailable } from './testing/nativeDriver.test.helper';
import type { PeerConfig, WebRtcDriver } from './WebRtcDriver';

const LOOPBACK: PeerConfig = { bindAddress: '127.0.0.1' };

/** Joins a client to a server in this process, carrying the signals between them directly. */
const join = async (driver: WebRtcDriver, server: NetherNetServer) => {
    const opened = once(server, 'openConnection') as Promise<[Connection]>;
    const client: NetherNetClient = new NetherNetClient({
        driver,
        peerConfig: LOOPBACK,
        signal: (signal) => {
            if (signal.type !== SignalType.ConnectRequest) return;
            void server.handleOffer(new SignalStructure(signal.type, signal.connectionId, signal.data, 7n), (reply) =>
                client.handleSignal(reply)
            );
        }
    });
    const connected = once(client, 'connected');
    await client.connect();
    await connected;
    const [connection] = await opened;
    return { client, connection };
};

/** A UDP port nothing holds right now. */
const freePort = async (): Promise<number> => {
    const socket = dgram.createSocket('udp4');
    socket.bind(0, '127.0.0.1');
    await once(socket, 'listening');
    const { port } = socket.address();
    socket.close();
    return port;
};

describe.skipIf(!nativeAvailable())('NetherNet over the native driver', async () => {
    const driver = await loadDriver();

    it('opens a connection both ways, and carries messages of every size intact', async () => {
        const server = new NetherNetServer({ driver, peerConfig: () => LOOPBACK });
        const { client, connection } = await join(driver, server);
        try {
            // One byte, one segment exactly, one more than a segment, and several segments.
            const sizes = [1, SEGMENT_BYTES, SEGMENT_BYTES + 1, 1_000_000];
            const messages = sizes.map((size, index) => Buffer.alloc(size, index + 1));
            const toServer: Buffer[] = [];
            const toClient: Buffer[] = [];
            const delivered = Promise.withResolvers<void>();
            const record = (into: Buffer[]) => (message: Buffer) => {
                into.push(message);
                if (toServer.length >= sizes.length && toClient.length >= sizes.length) delivered.resolve();
            };
            server.on('encapsulated', record(toServer));
            client.on('encapsulated', record(toClient));

            for (const message of messages) client.send(message);
            for (const message of messages) connection.send(message);
            await delivered.promise;

            expect(toServer).toStrictEqual(messages);
            expect(toClient).toStrictEqual(messages);
            expect(server.connections.size).toBe(1);
        } finally {
            client.close();
            server.close();
        }
    });

    it("keeps what the offer's identity proves, and gives WebRTC the offer without it", async () => {
        const server = new NetherNetServer({ driver, peerConfig: () => LOOPBACK });
        const { privateKey } = generateKeyPairSync('ec', { namedCurve: BEDROCK_CURVE });
        const key = createPublicKey(privateKey).export({ type: 'spki', format: 'der' }).toString('base64');
        const stranger = generateKeyPairSync('ec', { namedCurve: BEDROCK_CURVE }).publicKey;
        const opened = once(server, 'openConnection') as Promise<[Connection]>;
        const client: NetherNetClient = new NetherNetClient({
            driver,
            peerConfig: LOOPBACK,
            prepareOffer: (offer) => new NetherNetIdentity(privateKey, { keyFormat: 'der' }).sign(offer),
            signal: (signal) => {
                if (signal.type !== SignalType.ConnectRequest) return;
                void server.handleOffer(signal, (reply) => client.handleSignal(reply));
            }
        });
        try {
            await client.connect();
            const [connection] = await opened;

            expect(await connection.provesKey(key)).toBe(true);
            expect(
                await connection.provesKey(stranger.export({ type: 'spki', format: 'der' }).toString('base64'))
            ).toBe(false);
        } finally {
            client.close();
            server.close();
        }
    });

    it('reports a close from either side with the connection the client picked', async () => {
        const server = new NetherNetServer({ driver, peerConfig: () => LOOPBACK });
        const { client, connection } = await join(driver, server);
        const closed = once(server, 'closeConnection') as Promise<[bigint, string]>;
        const disconnected = once(client, 'disconnect');

        client.close('bye');
        const [id] = await closed;
        await disconnected;

        expect(id).toBe(connection.id);
        expect(server.connections.size).toBe(0);
        server.close();
    });

    it('gathers its answer from the port range a peer is configured with', async () => {
        const port = await freePort();
        const server = new NetherNetServer({
            driver,
            peerConfig: () => ({ ...LOOPBACK, portRangeBegin: port, portRangeEnd: port })
        });
        const answers: string[] = [];
        const client = new NetherNetClient({
            driver,
            peerConfig: LOOPBACK,
            signal: (signal) => {
                if (signal.type !== SignalType.ConnectRequest) return;
                void server.handleOffer(signal, (reply) => {
                    if (reply.type === SignalType.ConnectResponse) answers.push(reply.data);
                    client.handleSignal(reply);
                });
            }
        });
        try {
            const connected = once(client, 'connected');
            await client.connect();
            await connected;

            const ports = [...answers[0]!.matchAll(/^a=candidate:\S+ \d+ udp \d+ \S+ (\d+) typ host/gim)].map(
                ([, candidatePort]) => Number(candidatePort)
            );
            expect(ports.length).toBeGreaterThan(0);
            expect(new Set(ports)).toStrictEqual(new Set([port]));
        } finally {
            client.close();
            server.close();
        }
    });

    it('refuses a channel NetherNet does not open, with an error to the client', async () => {
        const server = new NetherNetServer({ driver, peerConfig: () => LOOPBACK });
        const peer = driver.createPeer(LOOPBACK);
        peer.createDataChannel('SomethingElse');
        const offer = await peer.localDescription();
        const replies: SignalStructure[] = [];
        const closed = once(server, 'closeConnection') as Promise<[bigint, string]>;

        await server.handleOffer(new SignalStructure(SignalType.ConnectRequest, 5n, offer), (reply) => {
            replies.push(reply);
            if (reply.type === SignalType.ConnectResponse) peer.setRemoteDescription('answer', reply.data);
        });
        const [, reason] = await closed;

        expect(reason).toBe('unexpectedchannel:SomethingElse');
        expect(replies.map((reply) => [reply.type, reply.data.length > 0 ? 'data' : ''])).toContainEqual([
            SignalType.ConnectError,
            'data'
        ]);
        peer.close();
        server.close();
    });

    it('gives up on a peer that never opens, after the accept timeout', async () => {
        const server = new NetherNetServer({ driver, peerConfig: () => LOOPBACK, acceptTimeoutMs: 200 });
        const peer = driver.createPeer(LOOPBACK);
        peer.createDataChannel('ReliableDataChannel');
        const offer = await peer.localDescription();
        const replies: string[] = [];
        const closed = once(server, 'closeConnection') as Promise<[bigint, string]>;

        // The answer is never applied, so the client side never connects.
        await server.handleOffer(new SignalStructure(SignalType.ConnectRequest, 6n, offer), (reply) =>
            replies.push(`${reply.type} ${reply.type === SignalType.ConnectError ? reply.data : ''}`)
        );
        const [id, reason] = await closed;

        expect([id, reason]).toStrictEqual([6n, 'connecterror:15']);
        expect(replies).toStrictEqual([`${SignalType.ConnectResponse} `, `${SignalType.ConnectError} 15`]);
        peer.close();
        server.close();
    });

    it('joins over LAN discovery: answers a request, and takes the offer as a discovery message', async () => {
        const lanPort = await freePort();
        const server = new NetherNetServer({ driver, peerConfig: () => LOOPBACK, host: '127.0.0.1', lanPort });
        server.setAdvertisement(Buffer.from('advertisement bytes'));
        await server.listen();
        const discovery = new LanDiscovery({ broadcastAddress: '127.0.0.1', port: lanPort });
        try {
            const found = once(discovery, 'server');
            await discovery.start();
            const [entry] = (await found) as [{ networkId: bigint; advertisement: Buffer }];
            expect(entry.networkId).toBe(server.networkId);
            expect(entry.advertisement).toStrictEqual(Buffer.from('advertisement bytes'));

            const client = new NetherNetClient({
                driver,
                peerConfig: LOOPBACK,
                networkId: discovery.networkId,
                serverNetworkId: server.networkId,
                signal: (signal) => discovery.sendSignal(signal)
            });
            discovery.on('signal', (signal: SignalStructure) => client.handleSignal(signal));
            const opened = once(server, 'openConnection') as Promise<[Connection]>;
            const connected = once(client, 'connected');
            await client.connect();
            const [, [connection]] = await Promise.all([connected, opened]);

            // A LAN offer is signed by no key, so the connection cannot say which one the client holds.
            expect(await connection.provesKey('any key')).toBeUndefined();

            client.close();
        } finally {
            discovery.close();
            server.close();
        }
    });

    it("acknowledges a 1.26.70 client's reliable signal, and answers it reliably until acknowledged", async () => {
        // The resends run on an interval, which the test moves; the sockets stay real.
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
        const lanPort = await freePort();
        const server = new NetherNetServer({ driver, peerConfig: () => LOOPBACK, host: '127.0.0.1', lanPort });
        server.setAdvertisement(Buffer.from('advertisement'));
        await server.listen();
        const client = dgram.createSocket('udp4');
        await new Promise<void>((resolve) => client.bind(0, '127.0.0.1', resolve));
        const received: DiscoveryPacket[] = [];
        client.on('message', (datagram) => received.push(decodeDiscoveryPacket(datagram)));
        const send = (packet: DiscoveryPacket) => client.send(encodeDiscoveryPacket(packet), lanPort, '127.0.0.1');
        const reliables = () => received.filter((packet) => packet.type === DiscoveryPacketType.Reliable).length;
        const responses = () => received.filter((packet) => packet.type === DiscoveryPacketType.Response).length;
        /**
         * Waits until the server has handled everything sent before: it answers datagrams in the
         * order they come, so the answer to a discovery request comes after theirs.
         */
        const settled = async () => {
            const before = responses();
            send({ type: DiscoveryPacketType.Request, senderId: 5n });
            await vi.waitFor(() => expect(responses()).toBe(before + 1));
        };
        try {
            const offer: DiscoveryPacket = {
                type: DiscoveryPacketType.Reliable,
                senderId: 5n,
                recipientId: server.networkId,
                token: 9n,
                sequence: 0n,
                version: LAN_PROTOCOL_RELIABLE,
                message: {
                    type: DiscoveryPacketType.Message,
                    senderId: 5n,
                    recipientId: server.networkId,
                    data: 'CONNECTREQUEST 77 not an offer',
                    version: LAN_PROTOCOL_RELIABLE
                }
            };
            // The repeat is acknowledged again but negotiated once.
            send(offer);
            send(offer);
            await vi.waitFor(() => {
                expect(received.filter((packet) => packet.type === DiscoveryPacketType.Ack)).toHaveLength(2);
                expect(reliables()).toBe(1);
            });
            const ack = received.find((packet) => packet.type === DiscoveryPacketType.Ack);
            expect(ack).toMatchObject({ recipientId: 5n, token: 9n, sequence: 0n });
            const answer = received.find((packet) => packet.type === DiscoveryPacketType.Reliable);
            if (answer?.type !== DiscoveryPacketType.Reliable) throw new TypeError('no reliable answer');
            // A retail client ignores sequence 0.
            expect(answer.sequence).toBe(1n);
            expect(answer.message.data).toMatch(/^CONNECTERROR 77 /);

            // Unacknowledged, it is sent again.
            vi.advanceTimersByTime(250);
            await settled();
            expect(reliables()).toBe(2);

            send({
                type: DiscoveryPacketType.Ack,
                senderId: 5n,
                recipientId: server.networkId,
                token: answer.token,
                sequence: answer.sequence,
                version: LAN_PROTOCOL_RELIABLE
            });
            await settled();
            vi.advanceTimersByTime(10_000);
            await settled();
            expect(reliables()).toBe(2);
        } finally {
            vi.useRealTimers();
            client.close();
            server.close();
        }
    });

    /** The local port of the pair a server-side connection selected. */
    const portOfConnection = (connection: Connection): number | undefined => connection.peer.localAddress()?.port;

    /** Whether a UDP port can be bound on 127.0.0.1 right now. */
    const bindable = async (port: number): Promise<boolean> => {
        const socket = dgram.createSocket('udp4');
        try {
            await new Promise<void>((resolve, reject) => {
                socket.once('error', reject);
                socket.bind(port, '127.0.0.1', resolve);
            });
            return true;
        } catch {
            return false;
        } finally {
            socket.close();
        }
    };

    /** Resolves once the library reports a peer connection closed. */
    const peerClosed = (connection: Connection): Promise<void> =>
        new Promise((resolve) => {
            if (connection.peer.state === 'closed') resolve();
            else
                connection.peer.onStateChange((state) => {
                    if (state === 'closed') resolve();
                });
        });

    // libdatachannel closes the shared socket on a teardown thread after the peer reports
    // `closed`, and says nothing when it is done, so the test checks what the server decides:
    // it closes every peer and gives the port back. Polling `bindable` would time a native thread.
    it('serves two peers on one port at once, and gives the port back after the last one leaves', async () => {
        const port = await freePort();
        const allocator = new PortAllocator({ start: port, end: port });
        const server = new NetherNetServer({ driver, peerConfig: () => LOOPBACK, ports: allocator });
        const first = await join(driver, server);
        const second = await join(driver, server);
        try {
            expect([portOfConnection(first.connection), portOfConnection(second.connection)]).toStrictEqual([
                port,
                port
            ]);
            expect(allocator.loads()).toStrictEqual([{ port, peers: 2 }]);
            expect(await bindable(port)).toBe(false);

            const closed = once(server, 'closeConnection');
            first.client.close();
            await closed;
            expect(allocator.loads()).toStrictEqual([{ port, peers: 1 }]);
            expect(await bindable(port)).toBe(false);

            const lastClosed = once(server, 'closeConnection');
            second.client.close();
            await lastClosed;
            expect(allocator.loads()).toStrictEqual([{ port, peers: 0 }]);
            await Promise.all([peerClosed(first.connection), peerClosed(second.connection)]);
        } finally {
            first.client.close();
            second.client.close();
            server.close();
        }
    });

    it('spreads peers over a range by the fewest peers, and reuses its ports once all are in use', async () => {
        const start = await freePort();
        // Two ports in a row; skip the test's luck if the next one is taken.
        if (!(await bindable(start + 1))) return;
        const allocator = new PortAllocator({ start, end: start + 1 });
        const server = new NetherNetServer({ driver, peerConfig: () => LOOPBACK, ports: allocator });
        const joined = [];
        try {
            for (let index = 0; index < 3; index++) joined.push(await join(driver, server));

            expect(joined.map(({ connection }) => portOfConnection(connection))).toStrictEqual([
                start,
                start + 1,
                start
            ]);
            expect(allocator.loads()).toStrictEqual([
                { port: start, peers: 2 },
                { port: start + 1, peers: 1 }
            ]);
        } finally {
            for (const { client } of joined) client.close();
            server.close();
        }
    });
});

describe('NetherNetServer peer states', () => {
    /** A server whose one peer is a fake the test drives, after the offer for connection 1 is answered. */
    const offered = async () => {
        const fake = fakePeer();
        const driver: WebRtcDriver = { createPeer: () => fake.peer };
        const server = new NetherNetServer({ driver, acceptTimeoutMs: 0 });
        const closed: string[] = [];
        server.on('closeConnection', (_id: bigint, reason: string) => closed.push(reason));
        await server.handleOffer(new SignalStructure(SignalType.ConnectRequest, 1n, 'v=0'), () => {});
        return { fake, server, closed };
    };

    it.each(['disconnected', 'failed'] as const)('drops a connection whose peer is %s', async (state) => {
        const { fake, server, closed } = await offered();
        try {
            fake.state('connected');
            fake.state(state);

            expect(closed).toStrictEqual(['disconnected']);
            expect(server.connections.has(1n)).toBe(false);
        } finally {
            server.close();
        }
    });
});
