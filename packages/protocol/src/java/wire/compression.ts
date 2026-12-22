/**
 * Java Edition's compressed frames, which a connection uses after `Set Compression`.
 *
 * Each frame then starts with the uncompressed length as a VarInt: zero for a packet sent as is,
 * below the threshold, or the length of what zlib inflates to. The frame's own length, written by
 * the transport, comes before that.
 */
import { promisify } from 'node:util';
import { deflate, deflateSync, inflateSync } from 'node:zlib';

import BinaryStream from '@jsprismarine/binaryutils';
import { ProtocolWireErrors } from '@jsprismarine/errors/protocol/wire';

import { varInt } from './javaTypes';

/** The longest packet a client may say a compressed frame inflates to, as the vanilla server allows. */
const MAX_UNCOMPRESSED = 8_388_608;

const deflateOnPool = promisify<Buffer, Buffer>(deflate);

/** A frame's bytes: the length its body inflates to, zero for a packet sent as is, then the body. */
const frameOf = (length: number, body: Buffer): Buffer => {
    const stream = new BinaryStream();
    varInt.write(stream, length);
    stream.write(body);
    return stream.getBuffer();
};

/**
 * A packet as a compressed connection frames it.
 * @param packet - The packet id and fields.
 * @param threshold - The smallest packet compressed.
 * @returns The frame's bytes.
 */
export const compressFrame = (packet: Buffer, threshold: number): Buffer =>
    packet.byteLength < threshold ? frameOf(0, packet) : frameOf(packet.byteLength, deflateSync(packet));

/**
 * The same bytes as {@link compressFrame}, deflated on libuv's thread pool rather than the calling
 * thread. The caller keeps the connection's frames in order while it waits.
 * @param packet - The packet id and fields, which must not change until the frame is ready.
 * @param threshold - The smallest packet compressed.
 * @returns The frame's bytes.
 */
export const compressFrameAsync = async (packet: Buffer, threshold: number): Promise<Buffer> =>
    packet.byteLength < threshold ? frameOf(0, packet) : frameOf(packet.byteLength, await deflateOnPool(packet));

/**
 * The packet inside a compressed connection's frame.
 * @param frame - The frame's bytes.
 * @param threshold - The smallest packet the client compresses.
 * @returns The packet id and fields.
 * @throws {Error} When the frame names a length the threshold or the limit rules out, or inflates to another length.
 */
export const decompressFrame = (frame: Buffer, threshold: number): Buffer => {
    const stream = new BinaryStream(frame);
    const length = varInt.read(stream);
    const body = stream.readRemaining();
    if (length === 0) return body;
    if (length < threshold || length > MAX_UNCOMPRESSED) {
        throw new ProtocolWireErrors.JavaFrameLengthOutOfRange({ length, threshold });
    }
    const packet = inflateSync(body, { maxOutputLength: length });
    if (packet.byteLength !== length) {
        throw new ProtocolWireErrors.JavaFrameLengthOutOfRange({ length, threshold });
    }
    return packet;
};
