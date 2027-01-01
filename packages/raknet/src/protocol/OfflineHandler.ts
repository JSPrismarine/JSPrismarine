import {
    MAX_MTU_SIZE,
    MIN_MTU_SIZE,
    OFFLINE_MESSAGE_DATA_ID,
    RAKNET_PROTOCOL_VERSION,
    UDP_HEADER_SIZE
} from '../Constants';
import InetAddress from '../utils/InetAddress';

import BinaryStream from '@jsprismarine/binaryutils';
import type { RemoteInfo } from 'node:dgram';
import type ServerSocket from '../ServerSocket';
import { MessageIdentifiers } from './MessageIdentifiers';
import IncompatibleProtocolVersion from './connection/IncompatibleProtocolVersion';
import OpenConnectionReply1 from './connection/OpenConnectionReply1';
import OpenConnectionReply2 from './connection/OpenConnectionReply2';
import OpenConnectionRequest2 from './connection/OpenConnectionRequest2';
import UnconnectedPing from './offline/UnconnectedPing';
import UnconnectedPong from './offline/UnconnectedPong';

/**
 * Keeps a peer-supplied MTU inside the range the reliability layer can actually work with.
 * @see https://github.com/facebookarchive/RakNet/blob/master/Source/MTUSize.h#L33
 */
const clampMTU = (mtuSize: number): number =>
    Number.isFinite(mtuSize) ? Math.min(Math.max(Math.trunc(mtuSize), MIN_MTU_SIZE), MAX_MTU_SIZE) : MIN_MTU_SIZE;

/** Where OFFLINE_MESSAGE_DATA_ID sits inside each offline packet, and the shortest such packet. */
const MAGIC_OFFSET_AFTER_ID = 1;
const MAGIC_OFFSET_AFTER_ID_AND_TIMESTAMP = 1 + 8;
const MIN_UNCONNECTED_PING_LENGTH = 1 + 8 + 16;
const MIN_OPEN_CONNECTION_REQUEST_1_LENGTH = 1 + 16 + 1;
const MIN_OPEN_CONNECTION_REQUEST_2_LENGTH = 1 + 16 + 7 + 2 + 8;
const UNCONNECTED_PONG_PREFIX_LENGTH = 1 + 8;

type OfflineHandlerListener = Pick<
    ServerSocket,
    | 'addSession'
    | 'allowIncomingConnections'
    | 'allowPendingConnection'
    | 'emit'
    | 'getLogger'
    | 'getServerGuid'
    | 'getSessionByAddress'
    | 'getSessionByGUID'
    | 'sendBuffer'
    | 'sendPacket'
    | 'serverName'
>;

/**
 * Confirms a packet really is the offline message it claims to be, before anything is
 * decoded from it. RakNet performs exactly this check - right magic, at the right offset,
 * in a packet long enough to hold it - as the condition for treating a datagram as offline.
 * @see https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L4587
 */
const isOfflineMessage = (msg: Buffer, magicOffset: number, minimumLength: number): boolean =>
    msg.byteLength >= minimumLength &&
    msg.compare(
        OFFLINE_MESSAGE_DATA_ID,
        0,
        OFFLINE_MESSAGE_DATA_ID.byteLength,
        magicOffset,
        magicOffset + OFFLINE_MESSAGE_DATA_ID.byteLength
    ) === 0;

/** The most MOTD lines whose encoded pong is kept. A server that rotates more encodes some of them again. */
const MAX_CACHED_PONG_TAILS = 32;

export class OfflineHandler {
    /** The pong's bytes after the timestamp, by the MOTD line they carry: one line for each MOTD a server rotates. */
    private readonly cachedPongTails = new Map<string, { readonly serverGuid: bigint; readonly bytes: Buffer }>();

    public constructor(private readonly listener: OfflineHandlerListener) {}

    public process(msg: Buffer, rinfo: RemoteInfo): void {
        if (msg.byteLength < 1) return;

        switch (msg[0]) {
            // https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L4638
            case MessageIdentifiers.UNCONNECTED_PING_OPEN_CONNECTIONS:
                if (!this.listener.allowIncomingConnections()) {
                    return;
                }
            case MessageIdentifiers.UNCONNECTED_PING:
                if (!isOfflineMessage(msg, MAGIC_OFFSET_AFTER_ID_AND_TIMESTAMP, MIN_UNCONNECTED_PING_LENGTH)) {
                    this.discard(msg, rinfo, 'bad magic or truncated UnconnectedPing');
                    return;
                }

                const ping = new UnconnectedPing(msg);
                ping.decode();

                this.listener.sendBuffer(this.createUnconnectedPong(ping.timestamp, rinfo.address), rinfo);
                break;
            // https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L5127
            case MessageIdentifiers.OPEN_CONNECTION_REQUEST_1:
                if (!isOfflineMessage(msg, MAGIC_OFFSET_AFTER_ID, MIN_OPEN_CONNECTION_REQUEST_1_LENGTH)) {
                    this.discard(msg, rinfo, 'bad magic or truncated OpenConnectionRequest1');
                    return;
                }

                // Don't waste resources by allocating a packet if we know version mismatches
                const remoteProtocol = msg[1 + OFFLINE_MESSAGE_DATA_ID.byteLength];
                if (remoteProtocol !== RAKNET_PROTOCOL_VERSION) {
                    const response = new IncompatibleProtocolVersion();
                    response.protocol = RAKNET_PROTOCOL_VERSION;
                    response.serverGUID = this.listener.getServerGuid();
                    this.listener.sendPacket(response, rinfo);
                    return;
                }

                const reply1 = new OpenConnectionReply1();
                reply1.serverGUID = this.listener.getServerGuid();

                // The request is padded to probe the path MTU, so its size is the MTU
                // the client is testing. Clamp it: everything downstream sizes buffers
                // against this value.
                // https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L5183
                reply1.mtuSize = clampMTU(msg.byteLength + UDP_HEADER_SIZE);

                this.listener.sendPacket(reply1, rinfo);
                break;
            // https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L5198
            case MessageIdentifiers.OPEN_CONNECTION_REQUEST_2:
                if (!isOfflineMessage(msg, MAGIC_OFFSET_AFTER_ID, MIN_OPEN_CONNECTION_REQUEST_2_LENGTH)) {
                    this.discard(msg, rinfo, 'bad magic or truncated OpenConnectionRequest2');
                    return;
                }

                const request = new OpenConnectionRequest2(msg);
                request.decode();

                // The MTU comes straight off the wire and is fully attacker controlled.
                // Session.sendFrame derives its fragment size from it, and a value below
                // the frame overhead yields a non-positive size.
                // https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L3638
                const mtuSize = clampMTU(request.mtuSize);

                // "In use" is RakNet's `isActive`, which stays true while a system is on its
                // way out: a session still saying goodbye holds its address, and a request
                // arriving in that window is a collision rather than a free slot.
                const addrSession = this.listener.getSessionByAddress(rinfo);
                const addressInUse = addrSession !== null && !addrSession.isDisconnected();
                const guidSession = this.listener.getSessionByGUID(request.clientGUID);
                const guidInUse = guidSession !== null && !guidSession.isDisconnected();

                const reply2 = new OpenConnectionReply2();
                reply2.serverGuid = this.listener.getServerGuid();
                reply2.clientAddress = new InetAddress(rinfo.address, rinfo.port);
                reply2.mtuSize = mtuSize;

                if (addressInUse && guidInUse) {
                    // Same session, and it has not finished the handshake: the request is
                    // the duplicate of one whose reply was lost, and gets the same reply
                    // again. RakNet tests its connectMode for exactly this, and answers
                    // ID_ALREADY_CONNECTED otherwise - so a peer spoofing the source address
                    // of a *connected* client cannot make us re-open its handshake.
                    // https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L5269
                    if (addrSession === guidSession && addrSession.isHandshaking()) {
                        this.listener.sendPacket(reply2, rinfo);
                        return;
                    }
                    this.sendAlreadyConnected(rinfo);
                    return;
                }

                // One of the two is taken but not the other: someone else holds this guid, or
                // this address belongs to a session the peer has forgotten about.
                if ((!addressInUse && guidInUse) || (addressInUse && !guidInUse)) {
                    this.sendAlreadyConnected(rinfo);
                    return;
                }

                // Connected sessions are held to the connection limit, and a full server is a
                // final answer.
                if (!this.listener.allowIncomingConnections()) {
                    const str = new BinaryStream();
                    str.writeByte(MessageIdentifiers.NO_FREE_INCOMING_CONNECTIONS);
                    str.write(OFFLINE_MESSAGE_DATA_ID);
                    str.writeUnsignedLong(this.listener.getServerGuid());
                    this.listener.sendBuffer(str.getBuffer(), rinfo);
                    return;
                }

                // Handshakes have a limit of their own, overall and per address. A request over
                // it gets no reply: a refusal would end the client's attempt, while silence has
                // it ask again, and the retry gets in once a handshake ahead of it finishes.
                if (!this.listener.allowPendingConnection(rinfo.address)) {
                    this.discard(msg, rinfo, 'too many pending handshakes');
                    return;
                }

                this.listener.addSession(rinfo, mtuSize, request.clientGUID);

                this.listener.sendPacket(reply2, rinfo);
                break;
            case MessageIdentifiers.QUERY:
                this.listener.emit('raw', msg, new InetAddress(rinfo.address, rinfo.port));
                break;
            default:
                // RakNet ignores traffic it does not recognize; anything reachable from
                // an unauthenticated UDP socket must never be able to raise.
                // https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L5452
                this.discard(msg, rinfo, 'unknown unconnected packet id');
        }
    }

    private discard(msg: Buffer, rinfo: RemoteInfo, reason: string): void {
        this.listener
            .getLogger()
            .debug(
                `Discarded offline packet ID=0x${msg[0]!.toString(16)} from client=${rinfo.address}:${rinfo.port}, reason=${reason}`
            );
    }

    private createUnconnectedPong(timestamp: bigint, client: string): Buffer {
        const serverGuid = this.listener.getServerGuid();
        const serverName = this.listener.serverName.lineFor(client);
        let tail = this.cachedPongTails.get(serverName);
        if (tail === undefined || tail.serverGuid !== serverGuid) {
            const template = new UnconnectedPong();
            template.timestamp = 0n;
            template.serverGuid = serverGuid;
            template.serverName = serverName;
            template.encode();
            // Cache everything after the per-ping timestamp, using the packet's own encoder
            // so the offline magic and RakNet string length stay tied to the wire contract.
            tail = {
                serverGuid,
                bytes: Buffer.from(template.getWriteBuffer().subarray(UNCONNECTED_PONG_PREFIX_LENGTH))
            };
            // A line nothing sends anymore, such as one with an old player count, leaves with the rest.
            if (this.cachedPongTails.size >= MAX_CACHED_PONG_TAILS) this.cachedPongTails.clear();
            this.cachedPongTails.set(serverName, tail);
        }

        // dgram may retain the buffer until its send callback; never rewrite a shared header.
        const response = Buffer.allocUnsafe(UNCONNECTED_PONG_PREFIX_LENGTH + tail.bytes.byteLength);
        response[0] = MessageIdentifiers.UNCONNECTED_PONG;
        response.writeBigUInt64BE(timestamp, 1);
        tail.bytes.copy(response, UNCONNECTED_PONG_PREFIX_LENGTH);
        return response;
    }

    private sendAlreadyConnected(remote: RemoteInfo): void {
        const str = new BinaryStream();
        str.writeByte(MessageIdentifiers.ALREADY_CONNECTED);
        str.write(OFFLINE_MESSAGE_DATA_ID);
        str.writeUnsignedLong(this.listener.getServerGuid());
        this.listener.sendBuffer(str.getBuffer(), remote);
    }
}
