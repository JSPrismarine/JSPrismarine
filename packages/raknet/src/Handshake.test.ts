import BinaryStream from '@jsprismarine/binaryutils';
import Dgram from 'node:dgram';
import { once } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_MTU_SIZE, MIN_MTU_SIZE, OFFLINE_MESSAGE_DATA_ID } from './Constants';
import ServerSocket from './ServerSocket';
import Frame from './protocol/Frame';
import FrameReliability from './protocol/FrameReliability';
import ACK from './protocol/ACK';
import BitFlags from './protocol/BitFlags';
import FrameSet from './protocol/FrameSet';
import { MessageIdentifiers } from './protocol/MessageIdentifiers';
import UnconnectedPong from './protocol/offline/UnconnectedPong';
import { ServerName } from './utils/ServerName';

/**
 * Drives a real ServerSocket over loopback UDP with hand-built packets, so the whole
 * offline handshake and the reliability layer are exercised the way a client exercises
 * them - no mocks between the socket and the session.
 */

const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), verbose: vi.fn(), debug: vi.fn(), silly: vi.fn() };
const serverName: any = {
    toString: () => 'MCPE;test;0;0;0;0;0;',
    lineFor: () => 'MCPE;test;0;0;0;0;0;',
    setOnlinePlayerCount: vi.fn(),
    setSessionCount: vi.fn(),
    setPort: vi.fn(),
    setServerId: vi.fn(),
    getServerId: () => 0n
};

const CLIENT_GUID = 0x0123456789abcdefn;

let running: { server: ServerSocket; client: Dgram.Socket } | null = null;

afterEach(() => {
    running?.client.close();
    running?.server.kill();
    running = null;
});

const start = async (name = serverName) => {
    const server = new ServerSocket(10, false, name, logger);
    // ServerSocket.start binds asynchronously; listen for the port before anything else awaits.
    const listening = new Promise<number>((resolve, reject) => {
        server.once('listening', resolve);
        server.once('error', reject);
    });
    server.start('127.0.0.1', 0);

    const client = Dgram.createSocket('udp4');
    const inbox: Buffer[] = [];
    client.on('message', (msg) => inbox.push(msg));
    await new Promise<void>((resolve) => client.bind(0, '127.0.0.1', resolve));

    const port = await listening;

    running = { server, client };

    const send = (buffer: Buffer) => client.send(buffer, port, '127.0.0.1');
    /** The oldest reply not yet taken, waiting for the next datagram when there is none. */
    const next = async (): Promise<Buffer> => {
        while (inbox.length === 0) await once(client, 'message');
        return inbox.shift()!;
    };

    return { server, send, next, inbox, port };
};

const openConnectionRequest1 = (mtuProbe: number) => {
    const stream = new BinaryStream();
    stream.writeByte(MessageIdentifiers.OPEN_CONNECTION_REQUEST_1);
    stream.write(OFFLINE_MESSAGE_DATA_ID);
    stream.writeByte(11); // RAKNET_PROTOCOL_VERSION
    const header = stream.getBuffer();
    return Buffer.concat([header, Buffer.alloc(Math.max(0, mtuProbe - header.byteLength))]);
};

const openConnectionRequest2 = (mtuSize: number, serverPort: number) => {
    const stream = new BinaryStream();
    stream.writeByte(MessageIdentifiers.OPEN_CONNECTION_REQUEST_2);
    stream.write(OFFLINE_MESSAGE_DATA_ID);
    stream.writeByte(4); // IPv4
    for (const byte of [127, 0, 0, 1]) stream.writeByte(~byte & 0xff);
    stream.writeUnsignedShort(serverPort);
    stream.writeUnsignedShort(mtuSize);
    stream.writeLong(CLIENT_GUID);
    return stream.getBuffer();
};

const unconnectedPing = (timestamp: bigint) => {
    const stream = new BinaryStream();
    stream.writeByte(MessageIdentifiers.UNCONNECTED_PING);
    stream.writeLong(timestamp);
    stream.write(OFFLINE_MESSAGE_DATA_ID);
    return stream.getBuffer();
};

const isAcknowledgment = (buffer: Buffer) =>
    (buffer[0]! & (BitFlags.VALID | BitFlags.ACK)) === (BitFlags.VALID | BitFlags.ACK);

/** Wraps a payload into a reliable ordered frame inside a datagram. */
const datagram = (sequenceNumber: number, reliableIndex: number, orderIndex: number, payload: Buffer) => {
    const frame = new Frame();
    frame.reliability = FrameReliability.RELIABLE_ORDERED;
    frame.orderChannel = 0;
    frame.reliableIndex = reliableIndex;
    frame.orderIndex = orderIndex;
    frame.content = payload;

    const frameSet = new FrameSet();
    frameSet.sequenceNumber = sequenceNumber;
    frameSet.frames = [frame];
    frameSet.encode();
    return frameSet.getBuffer();
};

const connectionRequest = () => {
    const stream = new BinaryStream();
    stream.writeByte(MessageIdentifiers.CONNECTION_REQUEST);
    stream.writeLong(CLIENT_GUID);
    stream.writeLong(BigInt(Date.now()));
    stream.writeByte(0);
    return stream.getBuffer();
};

const newIncomingConnection = (serverPort: number) => {
    const stream = new BinaryStream();
    stream.writeByte(MessageIdentifiers.NEW_INCOMING_CONNECTION);
    const address = () => {
        stream.writeByte(4);
        for (const byte of [127, 0, 0, 1]) stream.writeByte(~byte & 0xff);
        stream.writeUnsignedShort(serverPort);
    };
    address();
    for (let i = 0; i < 20; i++) address();
    stream.writeLong(BigInt(Date.now()));
    stream.writeLong(BigInt(Date.now()));
    return stream.getBuffer();
};

describe('offline handshake over a real socket', () => {
    it('answers an unconnected ping', async () => {
        const { send, next } = await start();

        send(unconnectedPing(1234n));

        const reply = await next();
        expect(reply[0]).toBe(MessageIdentifiers.UNCONNECTED_PONG);
    });

    it('answers every offline packet with the same server guid, and advertises it in the MOTD', async () => {
        const name = new ServerName(
            {
                getConfig: () => ({
                    getMotd: () => 'guid test',
                    getGamemode: () => 'Survival',
                    getMaxPlayers: () => 20
                })
            },
            { protocolVersion: 2193, minecraftVersions: ['1.26.51'] }
        );
        const { server, send, next } = await start(name);
        const guid = server.getServerGuid();

        // Unsigned, as RakNet's RakNetGUID is and as a Bedrock Dedicated Server prints it in
        // the MOTD. Generated signed, half of all servers advertised a negative number there.
        expect(guid).toBeGreaterThan(0n);

        const ping = new BinaryStream();
        ping.writeByte(MessageIdentifiers.UNCONNECTED_PING);
        ping.writeUnsignedLong(1234n);
        ping.write(OFFLINE_MESSAGE_DATA_ID);
        ping.writeUnsignedLong(CLIENT_GUID);
        send(ping.getBuffer());

        const pong = new UnconnectedPong(await next());
        pong.decode();
        expect(pong.serverGuid).toBe(guid);
        // The seventh field of the MOTD line is the guid. Nothing set it before, so a
        // client saw the real guid in the header and 0 in the line.
        expect(pong.serverName.split(';')[6]).toBe(guid.toString());

        send(openConnectionRequest1(1200));
        const reply1 = await next();
        expect(reply1[0]).toBe(MessageIdentifiers.OPEN_CONNECTION_REPLY_1);
        expect(reply1.readBigUInt64BE(1 + OFFLINE_MESSAGE_DATA_ID.byteLength)).toBe(guid);

        send(openConnectionRequest2(1200, name.getPort()));
        const reply2 = await next();
        expect(reply2[0]).toBe(MessageIdentifiers.OPEN_CONNECTION_REPLY_2);
        expect(reply2.readBigUInt64BE(1 + OFFLINE_MESSAGE_DATA_ID.byteLength)).toBe(guid);
    });

    it('ignores a ping carrying the wrong magic', async () => {
        const { send, next } = await start();

        const forged = new BinaryStream();
        forged.writeByte(MessageIdentifiers.UNCONNECTED_PING);
        forged.writeLong(1234n);
        forged.write(Buffer.alloc(OFFLINE_MESSAGE_DATA_ID.byteLength, 0x41));
        send(forged.getBuffer());

        // A genuine ping behind it. The server reads datagrams in the order they arrive, so the
        // first answer is the forged ping's if it got one; the timestamps tell them apart.
        send(unconnectedPing(5678n));

        const pong = new UnconnectedPong(await next());
        pong.decode();
        expect(pong.timestamp).toBe(5678n);
    });

    it('re-answers a duplicate OpenConnectionRequest2, but only while the handshake is running', async () => {
        const { server, send, next, port: serverPort } = await start();

        const opened: any[] = [];
        server.on('openConnection', (session) => opened.push(session));

        send(openConnectionRequest1(1200));
        expect((await next())[0]).toBe(MessageIdentifiers.OPEN_CONNECTION_REPLY_1);
        send(openConnectionRequest2(1200, serverPort));
        expect((await next())[0]).toBe(MessageIdentifiers.OPEN_CONNECTION_REPLY_2);

        // The session exists but nothing has been agreed on it yet, so a repeat is the
        // duplicate of a request whose reply was lost, and gets the same reply again.
        send(openConnectionRequest2(1200, serverPort));
        expect((await next())[0]).toBe(MessageIdentifiers.OPEN_CONNECTION_REPLY_2);

        const connected = once(server, 'openConnection');
        send(datagram(0, 0, 0, connectionRequest()));
        send(datagram(1, 1, 1, newIncomingConnection(serverPort)));
        await connected;
        expect(opened).toHaveLength(1);

        // Connected now, so the same request must be refused rather than answered: anyone
        // able to spoof a connected client's source address could otherwise talk the server
        // back through its handshake.
        send(openConnectionRequest2(1200, serverPort));

        let refused = false;
        for (let i = 0; i < 20 && !refused; i++) {
            const reply = await next();
            expect(reply[0]).not.toBe(MessageIdentifiers.OPEN_CONNECTION_REPLY_2);
            if (reply[0] === MessageIdentifiers.ALREADY_CONNECTED) refused = true;
        }
        expect(refused).toBe(true);
    });

    it('negotiates an MTU and never trusts the one the client claims', async () => {
        const { server, send, next, port } = await start();

        send(openConnectionRequest1(1200));
        const reply1 = await next();
        expect(reply1[0]).toBe(MessageIdentifiers.OPEN_CONNECTION_REPLY_1);

        // Claim an impossible MTU: the session must be built with a clamped one.
        send(openConnectionRequest2(9, port));
        const reply2 = await next();
        expect(reply2[0]).toBe(MessageIdentifiers.OPEN_CONNECTION_REPLY_2);

        const session = server.getSessions()[0]!;
        expect(session).toBeDefined();
        expect(session.getMTU()).toBeGreaterThan(0);
        expect(session.getMTU() + 28).toBeGreaterThanOrEqual(MIN_MTU_SIZE);
        expect(session.getMTU() + 28).toBeLessThanOrEqual(MAX_MTU_SIZE);
    });
});

describe('connected handshake over a real socket', () => {
    it('completes the full handshake and delivers game packets in order', async () => {
        const { server, send, next, port: serverPort } = await start();

        const opened: any[] = [];
        server.on('openConnection', (session) => opened.push(session));
        const encapsulated: number[] = [];
        server.on('encapsulated', (frame) => encapsulated.push(frame.content[1]));

        send(openConnectionRequest1(1200));
        expect((await next())[0]).toBe(MessageIdentifiers.OPEN_CONNECTION_REPLY_1);
        send(openConnectionRequest2(1200, serverPort));
        expect((await next())[0]).toBe(MessageIdentifiers.OPEN_CONNECTION_REPLY_2);

        // ConnectionRequest -> ConnectionRequestAccepted
        send(datagram(0, 0, 0, connectionRequest()));

        let accepted = false;
        for (let i = 0; i < 20 && !accepted; i++) {
            const reply = await next();
            if ((reply[0]! & 0x80) === 0 || (reply[0]! & 0x60) !== 0) continue; // skip ACK/NACK
            const frameSet = new FrameSet(reply);
            frameSet.decode();
            for (const frame of frameSet.frames) {
                if (frame.content[0] === MessageIdentifiers.CONNECTION_REQUEST_ACCEPTED) {
                    accepted = true;
                    // H6: this must be reliable, otherwise losing it stalls the handshake.
                    expect(frame.isReliable()).toBe(true);
                }
            }
        }
        expect(accepted).toBe(true);

        // NewIncomingConnection completes the handshake.
        const connected = once(server, 'openConnection');
        send(datagram(1, 1, 1, newIncomingConnection(serverPort)));
        await connected;
        expect(opened).toHaveLength(1);

        // Now the reliability layer proper: send three game packets out of order, with
        // one duplicated, and expect them delivered once each in the right order.
        const game = (payload: number) => Buffer.from([0xfe, payload]);
        send(datagram(4, 4, 4, game(0xc3)));
        send(datagram(2, 2, 2, game(0xc1)));
        send(datagram(3, 3, 3, game(0xc2)));
        send(datagram(5, 3, 3, game(0xc2))); // duplicate of the previous message

        // The acknowledgment of the duplicate's datagram says the server has read it, so a
        // second delivery would already be in the list.
        for (;;) {
            const reply = await next();
            if (!isAcknowledgment(reply)) continue;
            const ack = new ACK(reply);
            ack.decode();
            if (ack.contains(5)) break;
        }

        expect(encapsulated).toEqual([0xc1, 0xc2, 0xc3]);
    });

    it('survives a flood of malformed datagrams without dying', async () => {
        const { server, send, next, port: serverPort } = await start();

        send(openConnectionRequest1(1200));
        await next();
        send(openConnectionRequest2(1200, serverPort));
        await next();

        // Everything the audit found: unknown offline id, empty datagram, negative frame
        // length, hostile ordering channel, truncated ACK, absurd sequence number.
        send(Buffer.from([0x7b]));
        send(Buffer.alloc(0));
        send(Buffer.from([0x84, 0x00, 0x00, 0x00, 0x00, 0xff, 0xe8]));
        send(Buffer.from([0x84, 0x01, 0x00, 0x00, 0x60, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0xc8, 0x15]));
        send(Buffer.from([0xc0, 0xff, 0xff]));
        send(Buffer.from([0x84, 0xff, 0xff, 0xff]));
        send(Buffer.from([0xa0, 0x00, 0x01, 0x01, 0x00, 0x00]));

        // Still alive and still serving. The server reads datagrams in arrival order, so this
        // ping is answered only after every malformed one above has been handled.
        send(unconnectedPing(1234n));

        let sawPong = false;
        for (let i = 0; i < 20 && !sawPong; i++) {
            const reply = await next();
            if (reply[0] === MessageIdentifiers.UNCONNECTED_PONG) sawPong = true;
        }
        expect(sawPong).toBe(true);
        expect(server.getSessions().length).toBeGreaterThanOrEqual(0);
    });
});
