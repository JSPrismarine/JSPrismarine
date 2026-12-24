import { PacketCompressionAlgorithm } from '@jsprismarine/minecraft';
import type { CompressionSettings } from './CompressionCodec';
import { CompressionCodec } from './CompressionCodec';
import { ProtocolCodecErrors } from '@jsprismarine/errors/protocol/codec';

/** The id every batch carries, and the only packet id RakNet ever sees from Minecraft. */
export const BATCH_PACKET_ID = 0xfe;

/** An empty final fixed-Huffman block that closes a concatenation of full-flush fragments. */
const FINAL_DEFLATE_BLOCK = Buffer.from([0x03, 0x00]);

/** Small compressed bodies are cheaper to inflate on the caller than to queue in libuv. */
const SYNC_INFLATE_BODY_LIMIT = 8 * 1024;

/**
 * The most packets one batch may hold, gophertunnel's figure for what a client sends. The
 * inflate ceiling caps a batch's bytes only, and at two bytes a packet about 16 KB of zlib
 * would split into 8 million packets before the peer has logged in.
 */
export const MAX_PACKETS_PER_BATCH = 812;

/** What a {@link BatchCodec} accepts beyond its compression. */
export interface BatchCodecOptions {
    /**
     * The most packets {@link BatchCodec.decode} takes from one batch, {@link MAX_PACKETS_PER_BATCH}
     * by default. A client lifts it with `Number.POSITIVE_INFINITY`, as gophertunnel's dialer
     * does: a server coalesces a tick's small packets, so its batches can hold more.
     */
    readonly maxPacketsPerBatch?: number;
}

/**
 * A batch: the outermost Minecraft layer, sitting directly inside a RakNet frame.
 *
 * ```
 * 0xFE │ [algorithm byte] │ ⟨varint len, packet⟩ ⟨varint len, packet⟩ …
 * ```
 *
 * The algorithm byte is present if and only if compression has been *negotiated* - which is
 * not the same as this batch being compressed, and conflating the two is the trap here. A
 * connection sends `RequestNetworkSettings` and receives `NetworkSettings` with no prefix at
 * all; from the packet after that one, every batch carries a prefix, and a peer is free to
 * make it {@link UNCOMPRESSED_BATCH} whenever compressing would not pay. So the two states
 * are two codecs - {@link BatchCodec.uncompressed} and {@link BatchCodec.compressed} - and a
 * connection replaces one with the other exactly once.
 *
 * Nothing here knows what a packet *is*: a batch is a list of opaque buffers. That is what
 * lets a proxy route on ids it has no definition for, and what keeps this usable from both
 * sides of a connection.
 */
export class BatchCodec {
    private constructor(
        private readonly compression: CompressionCodec | null,
        private readonly maxPacketsPerBatch: number
    ) {}

    /**
     * The pre-negotiation form, carrying no algorithm byte. Only `RequestNetworkSettings`
     * and `NetworkSettings` itself travel this way.
     */
    public static uncompressed({ maxPacketsPerBatch = MAX_PACKETS_PER_BATCH }: BatchCodecOptions = {}): BatchCodec {
        return new BatchCodec(null, maxPacketsPerBatch);
    }

    /** The post-negotiation form: every batch carries an algorithm byte. */
    public static compressed(
        settings: CompressionSettings | CompressionCodec,
        { maxPacketsPerBatch = MAX_PACKETS_PER_BATCH }: BatchCodecOptions = {}
    ): BatchCodec {
        return new BatchCodec(
            settings instanceof CompressionCodec ? settings : new CompressionCodec(settings),
            maxPacketsPerBatch
        );
    }

    /** Whether compression has been negotiated, i.e. whether batches carry a prefix byte. */
    public isCompressionEnabled(): boolean {
        return this.compression !== null;
    }

    public encode(packets: readonly Buffer[]): Buffer {
        if (this.compression === null) {
            return BatchCodec.joinPackets(packets, BATCH_PACKET_ID);
        }

        const payload = BatchCodec.joinPackets(packets);
        const algorithm = this.compression.algorithmFor(payload.byteLength);
        return BatchCodec.frame(algorithm, this.compression.compress(payload));
    }

    /** The same, with the deflate handed to zlib's asynchronous API. */
    public async encodeAsync(packets: readonly Buffer[]): Promise<Buffer> {
        if (this.compression === null) {
            return BatchCodec.joinPackets(packets, BATCH_PACKET_ID);
        }

        const payload = BatchCodec.joinPackets(packets);
        const algorithm = this.compression.algorithmFor(payload.byteLength);
        return BatchCodec.frame(algorithm, await this.compression.compressAsync(payload));
    }

    /**
     * Encodes one packet's length and bytes as an independently reusable raw-deflate fragment.
     * @param packet - One already encoded packet.
     * @returns The non-final raw-deflate fragment for that packet.
     */
    public encodeFullFlushFragment(packet: Buffer): Buffer {
        if (this.compression === null) throw new ProtocolCodecErrors.FragmentWithoutCompression();

        return this.compression.compressFullFlush(BatchCodec.joinPackets([packet]));
    }

    /**
     * Encodes one packet fragment using zlib's asynchronous API.
     * @param packet - One already encoded packet.
     * @returns The non-final raw-deflate fragment for that packet.
     */
    public encodeFullFlushFragmentAsync(packet: Buffer): Promise<Buffer> {
        if (this.compression === null) throw new ProtocolCodecErrors.FragmentWithoutCompression();

        return this.compression.compressFullFlushAsync(BatchCodec.joinPackets([packet]));
    }

    /**
     * Assembles a normal Bedrock batch from cached full-flush fragments.
     *
     * The final empty block is the only final marker in the stream. Each fragment ended with
     * `Z_FULL_FLUSH`, so it has no back-reference into another packet and can be shared safely.
     * @param packets - The decoded packet bytes in the order the client must receive them.
     * @param fragments - One cached `encodeFullFlushFragment` result per packet.
     * @returns A compressed Bedrock batch carrying the concatenated packet stream.
     */
    public encodeFullFlushFragments(packets: readonly Buffer[], fragments: readonly Buffer[]): Buffer {
        const payload = BatchCodec.joinPackets(packets);
        if (this.compression === null) return Buffer.concat([Buffer.from([BATCH_PACKET_ID]), payload]);

        const algorithm = this.compression.algorithmFor(payload.byteLength);
        if (algorithm !== PacketCompressionAlgorithm.ZLIB) return this.encode(packets);
        if (packets.length !== fragments.length) {
            throw new ProtocolCodecErrors.FragmentCountMismatch({
                packetsCount: packets.length,
                fragmentsCount: fragments.length
            });
        }

        return BatchCodec.frame(algorithm, Buffer.concat([...fragments, FINAL_DEFLATE_BLOCK]));
    }

    public decode(batch: Buffer): Buffer[] {
        const { algorithm, body } = this.split(batch);

        return BatchCodec.splitPackets(
            this.compression === null ? body : this.compression.decompress(algorithm, body),
            this.maxPacketsPerBatch
        );
    }

    /** The async entry point; small compressed bodies inflate inline, and larger ones use zlib's async API. */
    public async decodeAsync(batch: Buffer): Promise<Buffer[]> {
        return this.decodeAdaptive(batch);
    }

    /**
     * Decodes a batch as {@link BatchCodec.decodeAsync} does, and returns its packets at once when
     * nothing has to be waited for, so a short gameplay frame costs its caller no promise.
     * @param batch - The batch, with its id.
     * @returns The packets, or a promise of them when zlib's async API inflates the body.
     */
    public decodeAdaptive(batch: Buffer): Buffer[] | Promise<Buffer[]> {
        const { algorithm, body } = this.split(batch);
        if (this.compression === null) return BatchCodec.splitPackets(body, this.maxPacketsPerBatch);

        // The bound is on compressed input bytes: short gameplay frames avoid pool
        // contention, while larger transfers keep inflation off the main thread.
        if (algorithm !== PacketCompressionAlgorithm.NONE && body.byteLength > SYNC_INFLATE_BODY_LIMIT) {
            return this.compression
                .decompressAsync(algorithm, body)
                .then((payload) => BatchCodec.splitPackets(payload, this.maxPacketsPerBatch));
        }
        return BatchCodec.splitPackets(this.compression.decompress(algorithm, body), this.maxPacketsPerBatch);
    }

    private static frame(algorithm: PacketCompressionAlgorithm, body: Buffer): Buffer {
        return Buffer.concat([Buffer.from([BATCH_PACKET_ID, CompressionCodec.toPrefix(algorithm)]), body]);
    }

    /** Strips the id and, when compression is on, the algorithm byte. */
    private split(batch: Buffer): { algorithm: PacketCompressionAlgorithm; body: Buffer } {
        if (batch.byteLength < 1 || batch[0] !== BATCH_PACKET_ID) {
            throw new ProtocolCodecErrors.NotBatch({
                batchPacketId: BATCH_PACKET_ID.toString(16),
                batch: batch[0]?.toString(16)
            });
        }

        if (this.compression === null) {
            return { algorithm: PacketCompressionAlgorithm.NONE, body: batch.subarray(1) };
        }

        if (batch.byteLength < 2) {
            throw new ProtocolCodecErrors.BatchMissingCompressionByte();
        }

        return { algorithm: CompressionCodec.fromPrefix(batch[1]!), body: batch.subarray(2) };
    }

    private static joinPackets(packets: readonly Buffer[], headerByte?: number): Buffer {
        // Count first so the final frame is allocated once; uncompressed batches reserve their ID byte here.
        let byteLength = headerByte === undefined ? 0 : 1;
        for (const packet of packets) {
            byteLength += BatchCodec.unsignedVarIntByteLength(packet.byteLength) + packet.byteLength;
        }

        const output = Buffer.allocUnsafe(byteLength);
        let cursor = 0;
        if (headerByte !== undefined) output[cursor++] = headerByte;
        for (const packet of packets) {
            cursor = BatchCodec.writeUnsignedVarInt(output, cursor, packet.byteLength);
            packet.copy(output, cursor);
            cursor += packet.byteLength;
        }
        return output;
    }

    /** Number of bytes in the unsigned LEB128 packet-length prefix. */
    private static unsignedVarIntByteLength(value: number): number {
        let length = 1;
        while (value >= 0x80) {
            value >>>= 7;
            length++;
        }
        return length;
    }

    /** Writes a packet-length prefix without allocating a temporary stream or buffer. */
    private static writeUnsignedVarInt(output: Buffer, offset: number, value: number): number {
        while (value > 0x7f) {
            output[offset++] = (value & 0x7f) | 0x80;
            value >>>= 7;
        }
        output[offset++] = value;
        return offset;
    }

    /**
     * Splits the decompressed payload back into packets.
     *
     * A manual cursor rather than a `BinaryStream`, for the offsets: every length here is
     * peer-controlled and has to be checked against what is actually left, and saying
     * *where* a batch went wrong is most of the value of noticing. An empty payload yields
     * no packets rather than throwing - the `do/while` this replaced always ran once and
     * tried to read a varint out of nothing.
     */
    private static splitPackets(payload: Buffer, maxPackets: number): Buffer[] {
        const packets: Buffer[] = [];
        let cursor = 0;

        while (cursor < payload.byteLength) {
            const start = cursor;
            if (packets.length >= maxPackets) {
                throw new ProtocolCodecErrors.BatchTooManyPackets({ maxPackets, start });
            }
            const { value: length, next } = BatchCodec.readUnsignedVarInt(payload, cursor);
            cursor = next;

            if (length === 0) {
                throw new ProtocolCodecErrors.EmptyBatchPacket({ start });
            }
            if (length > payload.byteLength - cursor) {
                throw new ProtocolCodecErrors.BatchPacketTruncated({
                    start,
                    length,
                    value: payload.byteLength - cursor
                });
            }

            packets.push(payload.subarray(cursor, cursor + length));
            cursor += length;
        }

        return packets;
    }

    /** LEB128, matching `BinaryStream.readUnsignedVarInt` including its over-long rejection. */
    private static readUnsignedVarInt(buffer: Buffer, offset: number): { value: number; next: number } {
        let value = 0;
        let cursor = offset;

        for (let shift = 0; shift <= 28; shift += 7) {
            if (cursor >= buffer.byteLength) {
                throw new ProtocolCodecErrors.BatchLengthTruncated({ offset });
            }

            const byte = buffer[cursor++]!;
            value |= (byte & 0x7f) << shift;

            if ((byte & 0x80) === 0) {
                // Bits above the 32nd would otherwise be shifted off and discarded, so an
                // over-long encoding such as `ff ff ff ff 7f` would decode to the same
                // value as the canonical `ff ff ff ff 0f`.
                if (shift === 28 && (byte & 0x70) !== 0) {
                    throw new ProtocolCodecErrors.BatchLengthOverflow({ offset });
                }

                // `>>> 0` because the accumulator is int32: without it everything from 2^31
                // up comes back negative.
                return { value: value >>> 0, next: cursor };
            }
        }

        throw new ProtocolCodecErrors.BatchLengthUnterminated({ offset });
    }
}
