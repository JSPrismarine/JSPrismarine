import BinaryStream from '@jsprismarine/binaryutils';
import NetworkBinaryStream from './NetworkBinaryStream';
import type { ProtocolContext } from './bedrock/ProtocolContext';
import { netIdFor, protocolVersion } from './bedrock/wire/versions/v2193';
import { ProtocolCodecErrors } from '@jsprismarine/errors/protocol/codec';

const PACKET_ID_MASK = 0x3ff;
const SUB_CLIENT_MASK = 0x03;
const SENDER_SUB_CLIENT_SHIFT = 10;
const TARGET_SUB_CLIENT_SHIFT = 12;

/** The header of a Bedrock packet: its id and the two split-screen sub-client ids. */
export interface PacketHeader {
    /** The packet id, the header's low ten bits. */
    readonly id: number;
    /** The two bits above the id. */
    readonly senderSubClientId: number;
    /** The two bits above the sender sub-client id. */
    readonly targetSubClientId: number;
}

/**
 * Reads a Bedrock packet's header varint and how many bytes it takes. A truncated varint yields
 * what the bytes present hold.
 */
const readHeaderVarint = (buffer: Uint8Array): { value: number; length: number } => {
    let value = 0;
    let length = 0;

    for (let shift = 0; shift < 35; shift += 7) {
        const byte = buffer[shift / 7];
        if (byte === undefined) break;

        length++;
        value |= (byte & 0x7f) << shift;
        if ((byte & 0x80) === 0) break;
    }

    return { value, length };
};

/**
 * Reads the packet id from a Bedrock packet header without consuming its body.
 *
 * The header is an unsigned varint. Its low ten bits are the packet id; sender and target
 * subclient ids occupy the bits above them. For a truncated varint, the bytes that are present
 * still contribute to the returned id; callers can pass it through their ordinary packet lookup.
 * @param buffer - Encoded packet bytes positioned at the header.
 * @returns The packet id in the low ten bits of the header.
 */
export const readPacketId = (buffer: Uint8Array): number => readHeaderVarint(buffer).value & PACKET_ID_MASK;

/**
 * Reads a Bedrock packet's whole header without consuming its body, as {@link readPacketId}
 * reads its id.
 * @param buffer - Encoded packet bytes positioned at the header.
 * @returns The packet id and both sub-client ids.
 */
export const readPacketHeader = (buffer: Uint8Array): PacketHeader => {
    const { value } = readHeaderVarint(buffer);
    return {
        id: value & PACKET_ID_MASK,
        senderSubClientId: (value >> SENDER_SUB_CLIENT_SHIFT) & SUB_CLIENT_MASK,
        targetSubClientId: (value >> TARGET_SUB_CLIENT_SHIFT) & SUB_CLIENT_MASK
    };
};

/**
 * An encoded packet with its sub-client ids replaced and its id and body left as they are.
 *
 * For a server that encodes a packet once and sends it to several players sharing one
 * connection: each copy carries the sub-client ids of the player it is for. The header can
 * change length, since the ids set bits a one-byte varint lacks.
 * @param buffer - One encoded packet, header first.
 * @param subClients - The sub-client ids to write.
 * @returns `buffer` itself when its header already carries these ids, else a new buffer.
 */
export const withSubClientIds = (
    buffer: Buffer,
    { senderSubClientId, targetSubClientId }: Omit<PacketHeader, 'id'>
): Buffer => {
    const { value, length } = readHeaderVarint(buffer);
    const header =
        (value & PACKET_ID_MASK) |
        ((senderSubClientId & SUB_CLIENT_MASK) << SENDER_SUB_CLIENT_SHIFT) |
        ((targetSubClientId & SUB_CLIENT_MASK) << TARGET_SUB_CLIENT_SHIFT);
    if (header === value) return buffer;

    const bytes: number[] = [];
    let rest = header;
    while (rest > 0x7f) {
        bytes.push((rest & 0x7f) | 0x80);
        rest >>>= 7;
    }
    bytes.push(rest);
    return Buffer.concat([Buffer.from(bytes), buffer.subarray(length)]);
};

/**
 * A Bedrock packet with its wire header and packet-specific payload codec.
 *
 * The header is one varuint32: the low 10 bits are the packet id, the next two bits the
 * sender sub-client id, and the next two bits the target sub-client id. The docs have no
 * separate page for the header; each packet page lists it as the `ID` varuint before the
 * body. Typed packet classes supply a payload object and implement both payload directions.
 * {@link https://mojang.github.io/bedrock-protocol-docs/1.26.51/#packets}
 */
export default abstract class NetworkPacket<T = unknown> extends BinaryStream {
    // The actual packet id is represented by the first 10 bits of the packet ID.
    private static PID_MASK = PACKET_ID_MASK;
    private static SUB_CLIENT_MASK = SUB_CLIENT_MASK;

    // Next 2 bits are the sender sub client ID.
    private static SENDER_SUB_CLIENT_SHIFT = SENDER_SUB_CLIENT_SHIFT;
    // Next 2 bits are the target sub client ID.
    private static TARGET_SUB_CLIENT_SHIFT = TARGET_SUB_CLIENT_SHIFT;

    public senderSubClientId = 0;
    public targetSubClientId = 0;
    /** Version stamped by the connection codec for version-gated payloads. */
    public codecProtocol = protocolVersion;
    protected encoded = false;
    private networkId: number | undefined;

    /**
     * Constructs a new network packet.
     * @param packetData - The packet data to include in the network packet.
     */
    public constructor(
        private packetData: T | null = null,
        buffer?: Buffer
    ) {
        super(buffer);
    }

    /**
     * The packet's name, which keys its wire id in each version's packet table, its handler and
     * its traffic log lines. Each packet class returns its own class name. A class that extends a
     * concrete packet overrides this too: otherwise it inherits its parent's name and wire id.
     * @returns The packet class name, for example `'TextPacket'`.
     */
    public abstract getName(): string;

    /**
     * Gets the wire id stamped by a version codec, or the packet class's default id.
     * @returns The packet id for this instance.
     */
    public getId(): number {
        return this.networkId ?? this.getDefaultId();
    }

    /**
     * Stamps the id selected by a negotiated protocol version.
     * @param id - The packet id in that version's table.
     */
    public setNetId(id: number): void {
        this.networkId = id;
    }

    /** @returns Whether this packet already has encoded bytes in its stream. */
    public getEncoded(): boolean {
        return this.encoded;
    }

    /**
     * Encodes the packet into this instance's write buffer for callers that queue packet objects.
     * @param context - Versioned registries and captured data for this connection.
     */
    public encode(context?: ProtocolContext): void {
        const stream = new NetworkBinaryStream();
        this.serialize(stream, context);
        this.reuse(stream.copyOut());
        this.encoded = true;
    }

    /**
     * Encodes this packet into a fresh stream and returns its backing view for immediate batch assembly.
     * Use {@link encode} when the packet bytes need to be retained independently of the batch.
     * @param context - Versioned registries and captured data for this connection.
     * @returns A view over the encoded bytes.
     */
    public encodeTransient(context?: ProtocolContext): Buffer {
        const stream = new NetworkBinaryStream();
        const encoded = this.serialize(stream, context);
        this.encoded = true;
        return encoded;
    }

    /**
     * Decodes a packet from this instance's read buffer.
     * @param context - Versioned registries and captured data for this connection.
     */
    public decode(context?: ProtocolContext): void {
        const buffer = this.getReadBuffer();
        if (buffer === null) throw new ProtocolCodecErrors.NoReadBuffer({ name: this.getName() });

        const stream = new NetworkBinaryStream(buffer);
        this.deserialize(stream, context);
        this.setReadIndex(stream.getReadIndex());
        this.encoded = true;
    }

    /** Writes the Bedrock packet header to this instance's write buffer. */
    public encodeHeader(): void {
        this.writeUnsignedVarInt(this.headerValue());
    }

    /** Reads and validates the Bedrock packet header from this instance's read buffer. */
    public decodeHeader(): void {
        this.readHeaderFromSelf();
    }

    /**
     * Serializes the packet body, using server-supplied tables when the payload needs them.
     * @param stream - The stream positioned after the packet header.
     * @param packetData - The typed body to encode.
     * @param context - Versioned registries and captured data for this connection.
     */
    protected abstract serializePayload(stream: NetworkBinaryStream, packetData: T, context?: ProtocolContext): void;

    /**
     * Legacy mutable-field body hook implemented by `FieldNetworkPacket`.
     * @param _context - Versioned registries and captured data for this connection.
     */
    public encodePayload(_context?: ProtocolContext): void {}

    /**
     * Serializes the network packet into a binary stream.
     * @param stream - The binary stream to serialize into.
     * @param context - Optional protocol data supplied for the connection.
     * @returns The serialized network packet as a Buffer.
     */
    public serialize(stream: NetworkBinaryStream, context?: ProtocolContext): Buffer {
        if (this.packetData === null) throw new ProtocolCodecErrors.PacketHasNoData({ id: this.getId().toString(16) });
        if (context !== undefined) this.codecProtocol = context.protocolVersion;
        stream.writeUnsignedVarInt(this.headerValue());
        this.serializePayload(stream, this.packetData, context);
        return stream.getBuffer();
    }

    /**
     * Deserializes the packet body, using server-supplied tables when the payload needs them.
     * @param stream - The stream positioned after the packet header.
     * @param context - Versioned registries and captured data for this connection.
     * @returns The typed packet body.
     */
    protected abstract deserializePayload(stream: NetworkBinaryStream, context?: ProtocolContext): T;

    /**
     * Legacy mutable-field body hook implemented by `FieldNetworkPacket`.
     * @param _context - Versioned registries and captured data for this connection.
     */
    public decodePayload(_context?: ProtocolContext): void {}

    /**
     * Deserializes the network packet from a binary stream.
     * @param stream - The stream containing the packet header and body.
     * @param context - Optional protocol data supplied for the connection.
     * @returns The typed packet body.
     */
    public deserialize(stream: NetworkBinaryStream, context?: ProtocolContext): T {
        this.readHeader(stream);
        if (context !== undefined) this.codecProtocol = context.protocolVersion;
        try {
            this.packetData = this.deserializePayload(stream, context);
        } catch (e: unknown) {
            throw new ProtocolCodecErrors.PayloadNotDecodable({ e });
        }
        return this.packetData;
    }

    /**
     * Returns the packet body object supplied to the constructor or produced by `deserialize`.
     * @returns The typed payload, or `null` before one has been supplied or decoded.
     */
    public getPacketData(): T | null {
        return this.packetData;
    }

    /** Encoded packet ID and split-screen ids, shared by both wire directions. */
    private headerValue(): number {
        return (
            this.getId() |
            (this.senderSubClientId << NetworkPacket.SENDER_SUB_CLIENT_SHIFT) |
            (this.targetSubClientId << NetworkPacket.TARGET_SUB_CLIENT_SHIFT)
        );
    }

    /** Reads the header from an arbitrary stream, as `serialize` and `deserialize` do. */
    private readHeader(stream: NetworkBinaryStream): void {
        const header = stream.readUnsignedVarInt();
        this.applyHeader(header);
    }

    /** Reads the header through this packet's own stream cursor. */
    private readHeaderFromSelf(): void {
        this.applyHeader(this.readUnsignedVarInt());
    }

    /** Validates and unpacks a header value. */
    private applyHeader(header: number): void {
        const pid = header & NetworkPacket.PID_MASK;
        const expected = this.getId();
        if (pid !== expected) throw new ProtocolCodecErrors.PacketIdMismatch({ expected, pid });

        this.senderSubClientId = (header >> NetworkPacket.SENDER_SUB_CLIENT_SHIFT) & NetworkPacket.SUB_CLIENT_MASK;
        this.targetSubClientId = (header >> NetworkPacket.TARGET_SUB_CLIENT_SHIFT) & NetworkPacket.SUB_CLIENT_MASK;
    }

    /** Default id supplied by a typed packet class or by the version's packet table. */
    protected getDefaultId(): number {
        const tableId = netIdFor(this.getName());
        if (tableId !== undefined) return tableId;

        const id: unknown = Reflect.get(this, 'id');
        if (typeof id !== 'number') throw new ProtocolCodecErrors.PacketHasNoDefaultNetworkId({ name: this.getName() });
        return id;
    }
}
