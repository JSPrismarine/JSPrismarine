import { createCipheriv, createDecipheriv, createHash, createHmac } from 'node:crypto';
import { NethernetErrors } from '@jsprismarine/errors/nethernet';

/**
 * LAN discovery's packets on UDP 7551. Each datagram is an HMAC-SHA256 checksum of the plain
 * packet followed by the packet encrypted with AES-256-ECB, both keyed with SHA-256 of the
 * application ID `0xDEADBEEF` as a little-endian 64-bit integer. The plain packet is a
 * little-endian u16 length of what follows, a u16 type, the sender's u64 network ID, the u64 LAN
 * protocol version (0 before 1.26.70), and the type's fields.
 */

/**
 * The packet types, as the u16 after the length numbers them. `Reliable` and `Ack` are LAN
 * protocol version 1, which 1.26.70 clients speak: a reliable message carries a signal and is
 * sent again until its recipient acknowledges it.
 */
export const DiscoveryPacketType = {
    Request: 0,
    Response: 1,
    Message: 2,
    Reliable: 3,
    Ack: 4
} as const;

/** The LAN protocol version 1.26.70 brought, which reliable messages and acknowledgments carry. */
export const LAN_PROTOCOL_RELIABLE = 1n;

/**
 * What every packet may carry in the header word older layouts left reserved: the LAN protocol
 * version, 0 before 1.26.70. Absent means 0.
 */
interface Versioned {
    readonly version?: bigint;
}

/** A client asking who is on the network. */
export interface DiscoveryRequest extends Versioned {
    readonly type: typeof DiscoveryPacketType.Request;
    readonly senderId: bigint;
}

/** A server answering with its advertisement, as the bytes `encodeLanAdvertisement` makes. */
export interface DiscoveryResponse extends Versioned {
    readonly type: typeof DiscoveryPacketType.Response;
    readonly senderId: bigint;
    readonly advertisement: Buffer;
}

/** A signal for one peer, as a signal's text. */
export interface DiscoveryMessage extends Versioned {
    readonly type: typeof DiscoveryPacketType.Message;
    readonly senderId: bigint;
    readonly recipientId: bigint;
    readonly data: string;
}

/**
 * A message its sender repeats until the recipient acknowledges it, named by the sender's
 * `token` and the message's `sequence`. It wraps a whole {@link DiscoveryMessage}, unencrypted.
 */
export interface DiscoveryReliable extends Versioned {
    readonly type: typeof DiscoveryPacketType.Reliable;
    readonly senderId: bigint;
    readonly recipientId: bigint;
    readonly token: bigint;
    readonly sequence: bigint;
    readonly message: DiscoveryMessage;
}

/** The acknowledgment of the reliable message `token` and `sequence` name. */
export interface DiscoveryAck extends Versioned {
    readonly type: typeof DiscoveryPacketType.Ack;
    readonly senderId: bigint;
    readonly recipientId: bigint;
    readonly token: bigint;
    readonly sequence: bigint;
}

/** Any discovery packet. */
export type DiscoveryPacket =
    DiscoveryRequest | DiscoveryResponse | DiscoveryMessage | DiscoveryReliable | DiscoveryAck;

const appId = Buffer.alloc(8);
appId.writeBigUInt64LE(0xdeadbeefn);
const KEY = createHash('sha256').update(appId).digest();

const CHECKSUM_BYTES = 32;
/** Length, type, sender and reserved. */
const HEADER_BYTES = 2 + 2 + 8 + 8;

const encrypt = (plain: Buffer): Buffer => {
    const cipher = createCipheriv('aes-256-ecb', KEY, null);
    return Buffer.concat([cipher.update(plain), cipher.final()]);
};

const decrypt = (encrypted: Buffer): Buffer => {
    const decipher = createDecipheriv('aes-256-ecb', KEY, null);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
};

const checksum = (plain: Buffer): Buffer => createHmac('sha256', KEY).update(plain).digest();

const lengthPrefixed = (text: Buffer): Buffer => {
    const length = Buffer.alloc(4);
    length.writeUInt32LE(text.byteLength);
    return Buffer.concat([length, text]);
};

const u64 = (value: bigint): Buffer => {
    const bytes = Buffer.alloc(8);
    bytes.writeBigUInt64LE(value);
    return bytes;
};

/** The packet unencrypted: its header, then the type's fields. */
const plainOf = (packet: DiscoveryPacket): Buffer => {
    let body: Buffer;
    switch (packet.type) {
        case DiscoveryPacketType.Request:
            body = Buffer.alloc(0);
            break;
        case DiscoveryPacketType.Response:
            // The advertisement travels as hex text.
            body = lengthPrefixed(Buffer.from(packet.advertisement.toString('hex'), 'utf8'));
            break;
        case DiscoveryPacketType.Message:
            body = Buffer.concat([u64(packet.recipientId), lengthPrefixed(Buffer.from(packet.data, 'utf8'))]);
            break;
        case DiscoveryPacketType.Reliable:
            body = Buffer.concat([
                u64(packet.recipientId),
                u64(packet.token),
                u64(packet.sequence),
                plainOf(packet.message)
            ]);
            break;
        case DiscoveryPacketType.Ack:
            body = Buffer.concat([u64(packet.recipientId), u64(packet.token), u64(packet.sequence)]);
            break;
    }
    const header = Buffer.alloc(HEADER_BYTES);
    // Version 0 counts what follows the length; version 1 counts the length's own two bytes too,
    // and a 1.26.70 client ignores a reliable message whose length is two short.
    const counted = (packet.version ?? 0n) === 0n ? HEADER_BYTES - 2 : HEADER_BYTES;
    header.writeUInt16LE(counted + body.byteLength, 0);
    header.writeUInt16LE(packet.type, 2);
    header.writeBigUInt64LE(packet.senderId, 4);
    header.writeBigUInt64LE(packet.version ?? 0n, 12);
    return Buffer.concat([header, body]);
};

/**
 * Encodes a packet as the datagram LAN discovery sends.
 * @param packet - The packet.
 * @returns The checksum and the encrypted packet.
 */
export const encodeDiscoveryPacket = (packet: DiscoveryPacket): Buffer => {
    const plain = plainOf(packet);
    return Buffer.concat([checksum(plain), encrypt(plain)]);
};

/**
 * Decodes a datagram from UDP 7551.
 * @param datagram - The datagram.
 * @returns The packet.
 * @throws {Error} When the datagram is short, its checksum does not match, or its type is unknown.
 */
export const decodeDiscoveryPacket = (datagram: Buffer): DiscoveryPacket => {
    if (datagram.byteLength < CHECKSUM_BYTES + 16) throw new NethernetErrors.DiscoveryPacketIsTooShort();
    const plain = decrypt(datagram.subarray(CHECKSUM_BYTES));
    if (!checksum(plain).equals(datagram.subarray(0, CHECKSUM_BYTES))) {
        throw new NethernetErrors.DiscoveryPacketChecksumDoesNotMatch();
    }
    return decodePlain(plain);
};

/** Decodes an unencrypted packet: a datagram's, or the message a reliable message wraps. */
const decodePlain = (plain: Buffer): DiscoveryPacket => {
    if (plain.byteLength < HEADER_BYTES) throw new NethernetErrors.DiscoveryPacketIsTooShort();
    const declared = plain.readUInt16LE(0);
    const type = plain.readUInt16LE(2);
    const senderId = plain.readBigUInt64LE(4);
    const rawVersion = plain.readBigUInt64LE(12);
    const version = rawVersion === 0n ? {} : { version: rawVersion };
    const readText = (at: number): { text: string; end: number } => {
        const length = plain.readUInt32LE(at);
        const end = at + 4 + length;
        if (end > plain.byteLength) throw new NethernetErrors.DiscoveryPacketTextRunsPastEnd();
        return { text: plain.toString('utf8', at + 4, end), end };
    };
    const ids = (): { recipientId: bigint; token: bigint; sequence: bigint } => {
        if (plain.byteLength < HEADER_BYTES + 24) throw new NethernetErrors.DiscoveryPacketIsTooShort();
        return {
            recipientId: plain.readBigUInt64LE(HEADER_BYTES),
            token: plain.readBigUInt64LE(HEADER_BYTES + 8),
            sequence: plain.readBigUInt64LE(HEADER_BYTES + 16)
        };
    };
    switch (type) {
        case DiscoveryPacketType.Request:
            return { type, senderId, ...version };
        case DiscoveryPacketType.Response:
            return { type, senderId, advertisement: Buffer.from(readText(HEADER_BYTES).text, 'hex'), ...version };
        case DiscoveryPacketType.Message: {
            const recipientId = plain.readBigUInt64LE(HEADER_BYTES);
            const { text, end } = readText(HEADER_BYTES + 8);
            let data = text;
            // Retail LAN hosts can undercount an answer with inline candidates in both lengths. The
            // checksum covers the whole datagram, so its tail is the answer's, unless it holds a
            // NUL, which SDP never does and a second appended packet would.
            const tail = plain.subarray(HEADER_BYTES + 12);
            if (
                text.startsWith('CONNECTRESPONSE ') &&
                (end < plain.byteLength || 2 + declared < plain.byteLength) &&
                !tail.includes(0)
            ) {
                data = tail.toString('utf8');
            }
            return { type, senderId, recipientId, data, ...version };
        }
        case DiscoveryPacketType.Reliable: {
            const message = decodePlain(plain.subarray(HEADER_BYTES + 24));
            if (message.type !== DiscoveryPacketType.Message) {
                throw new NethernetErrors.UnknownDiscoveryPacketType({ type: message.type });
            }
            return { type, senderId, ...ids(), message, ...version };
        }
        case DiscoveryPacketType.Ack:
            return { type, senderId, ...ids(), ...version };
        default:
            throw new NethernetErrors.UnknownDiscoveryPacketType({ type });
    }
};

/**
 * The header of a datagram, for a log line: its type, LAN protocol version, the length it
 * declares and the length it has. Undefined when it does not decrypt.
 * @param datagram - The datagram.
 */
export const describeDiscoveryDatagram = (datagram: Buffer): string | undefined => {
    try {
        const plain = decrypt(datagram.subarray(CHECKSUM_BYTES));
        if (plain.byteLength < HEADER_BYTES) return undefined;
        const type = plain.readUInt16LE(2);
        // The first bytes of a reliable message or acknowledgment, whose layout is undocumented.
        const head = type >= DiscoveryPacketType.Reliable ? `, starts ${plain.subarray(0, 96).toString('hex')}` : '';
        return `type ${type}, version ${plain.readBigUInt64LE(12)}, declares ${plain.readUInt16LE(0)} of ${plain.byteLength} bytes${head}`;
    } catch {
        return undefined;
    }
};
