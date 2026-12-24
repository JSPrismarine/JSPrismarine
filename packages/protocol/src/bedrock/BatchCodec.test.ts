import BinaryStream from '@jsprismarine/binaryutils';
import { PacketCompressionAlgorithm } from '@jsprismarine/minecraft';
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { BATCH_PACKET_ID, BatchCodec, MAX_PACKETS_PER_BATCH } from './BatchCodec';
import { CompressionCodec, UNCOMPRESSED_BATCH } from './CompressionCodec';

const zlib = () => BatchCodec.compressed({ algorithm: PacketCompressionAlgorithm.ZLIB });

/** What a peer puts on the wire, built without going through the codec under test. */
const handBuilt = (packets: Buffer[]): Buffer => {
    const stream = new BinaryStream();
    for (const packet of packets) {
        stream.writeUnsignedVarInt(packet.byteLength);
        stream.write(packet);
    }
    return stream.getBuffer();
};

/** Produces repeatable high-entropy bytes that do not shrink below the async inflate cutoff. */
const noisyBytes = (length: number): Buffer => {
    const bytes = Buffer.allocUnsafe(length);
    let state = 0x6d2b79f5;
    for (let index = 0; index < length; index++) {
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        bytes[index] = state & 0xff;
    }
    return bytes;
};

const packetDigest = (packets: readonly Buffer[]): string => {
    const hash = createHash('sha256');
    for (const packet of packets) hash.update(`${packet.byteLength}:`).update(packet);
    return hash.digest('hex');
};

describe('BatchCodec, before compression is negotiated', () => {
    const codec = BatchCodec.uncompressed();

    it('carries no algorithm byte at all', () => {
        // `RequestNetworkSettings` is 0xc1 and travels this way, as does the
        // `NetworkSettings` that answers it. A prefix byte here would be read as part of
        // the first packet's length varint.
        const encoded = codec.encode([Buffer.from([0xc1, 0x01, 0x02])]);

        expect(encoded[0]).toBe(BATCH_PACKET_ID);
        expect(encoded[1]).toBe(3); // the length varint, not an algorithm
        expect(encoded.subarray(2)).toEqual(Buffer.from([0xc1, 0x01, 0x02]));
    });

    it('round-trips', () => {
        const packets = [Buffer.from([0xc1, 0x00]), Buffer.from([0x8f])];
        expect(codec.decode(codec.encode(packets))).toEqual(packets);
    });

    it('matches the previous layout across packet-length varint boundaries', () => {
        const packets = [
            Buffer.from([0x01]),
            Buffer.alloc(127, 0x02),
            Buffer.alloc(128, 0x03),
            Buffer.alloc(16_383, 0x04)
        ];
        const encoded = codec.encode(packets);

        expect(encoded).toStrictEqual(Buffer.concat([Buffer.from([BATCH_PACKET_ID]), handBuilt(packets)]));
        expect(codec.decode(encoded)).toEqual(packets);
    });
});

describe('BatchCodec, once compression is negotiated', () => {
    it('compresses and names the algorithm', () => {
        const payload = Buffer.alloc(512, 0x41);
        const encoded = zlib().encode([payload]);

        expect(encoded[0]).toBe(BATCH_PACKET_ID);
        expect(encoded[1]).toBe(PacketCompressionAlgorithm.ZLIB);
        expect(encoded.byteLength).toBeLessThan(payload.byteLength);
    });

    it('round-trips through the compressed form', () => {
        const packets = [Buffer.alloc(400, 0x01), Buffer.from([0x09, 0xff]), Buffer.alloc(2048, 0x7e)];
        const codec = zlib();

        expect(codec.decode(codec.encode(packets))).toEqual(packets);
    });

    it('reads a batch the peer chose not to compress', () => {
        // A peer may send 0xff at any time, whatever we negotiated - and this is precisely
        // the case that used to surface as "Failed to inflate batched content" a few
        // packets into an otherwise completed login.
        const packets = [Buffer.from([0x09, 0x01, 0x02])];
        const wire = Buffer.concat([Buffer.from([BATCH_PACKET_ID, UNCOMPRESSED_BATCH]), handBuilt(packets)]);

        expect(zlib().decode(wire)).toEqual(packets);
    });

    it('leaves a payload below the threshold uncompressed, and says so', () => {
        const codec = BatchCodec.compressed({ algorithm: PacketCompressionAlgorithm.ZLIB, threshold: 256 });
        const small = Buffer.from([0x09, 0x01]);

        const encoded = codec.encode([small]);
        expect(encoded[1]).toBe(UNCOMPRESSED_BATCH);
        expect(codec.decode(encoded)).toEqual([small]);

        const large = Buffer.alloc(512, 0x41);
        expect(codec.encode([large])[1]).toBe(PacketCompressionAlgorithm.ZLIB);
    });

    it('treats a threshold of zero as "never compress", not as "always"', () => {
        // Mojang's compressionThreshold of 0 disables compression; read as a plain
        // `byteLength >= threshold` it would mean the exact opposite.
        const codec = BatchCodec.compressed({ algorithm: PacketCompressionAlgorithm.ZLIB, threshold: 0 });
        const encoded = codec.encode([Buffer.alloc(4096, 0x41)]);

        expect(encoded[1]).toBe(UNCOMPRESSED_BATCH);
        expect(encoded.byteLength).toBeGreaterThan(4096);
    });

    it('agrees with the async path byte for byte', async () => {
        const packets = [Buffer.alloc(3_000, 0x33), Buffer.from([0x0b])];
        const codec = zlib();

        expect(await codec.encodeAsync(packets)).toEqual(codec.encode(packets));
        expect(await codec.decodeAsync(codec.encode(packets))).toEqual(packets);
    });

    it('round-trips Snappy batches in both codec paths', async () => {
        const packets = [Buffer.from([0x09, 0x01]), Buffer.alloc(512, 0x41), Buffer.from('bedrock batch')];
        const codec = BatchCodec.compressed({ algorithm: PacketCompressionAlgorithm.SNAPPY });
        const encoded = codec.encode(packets);

        expect(encoded[1]).toBe(PacketCompressionAlgorithm.SNAPPY);
        expect(codec.decode(encoded)).toEqual(packets);
        expect(await codec.encodeAsync(packets)).toEqual(encoded);
        expect(await codec.decodeAsync(encoded)).toEqual(packets);
    });

    it('frames a no-compression negotiation with the one-byte None prefix', () => {
        const packets = [Buffer.alloc(512, 0x41)];
        const codec = BatchCodec.compressed({ algorithm: PacketCompressionAlgorithm.NONE });
        const encoded = codec.encode(packets);

        expect(encoded[1]).toBe(UNCOMPRESSED_BATCH);
        expect(encoded.byteLength).toBeGreaterThan(packets[0]!.byteLength);
        expect(codec.decode(encoded)).toEqual(packets);
    });

    it.each([1, 2, 4, 9])('round-trips %i independently compressed full-flush fragments', (count) => {
        const packets = Array.from({ length: count }, (_unused, index) => {
            const length = [1, 127, 128, 1_024, 16_385][index % 5]!;
            return Buffer.from(Array.from({ length }, (_byte, offset) => (index * 37 + offset * 13) & 0xff));
        });
        const codec = BatchCodec.compressed({ algorithm: PacketCompressionAlgorithm.ZLIB, level: 1 });
        const fragments = packets.map((packet) => codec.encodeFullFlushFragment(packet));
        const encoded = codec.encodeFullFlushFragments(packets, fragments);

        expect(codec.decode(encoded)).toEqual(packets);
    });

    it('matches the async fragment path and falls back when the configured threshold is not met', async () => {
        const packets = [Buffer.alloc(32_768, 0x2a), Buffer.from([0x09, 0x01])];
        const codec = zlib();
        const fragments = await Promise.all(packets.map((packet) => codec.encodeFullFlushFragmentAsync(packet)));
        const assembled = codec.encodeFullFlushFragments(packets, fragments);

        expect(codec.decode(assembled)).toEqual(packets);

        const uncompressed = BatchCodec.compressed({ algorithm: PacketCompressionAlgorithm.ZLIB, threshold: 0 });
        expect(uncompressed.encodeFullFlushFragments(packets, [])).toEqual(uncompressed.encode(packets));
    });

    it('keeps decoded packet digests while inflating small bodies synchronously and large ones asynchronously', async () => {
        const codec = zlib();
        const frames = [codec.encode([noisyBytes(150)]), codec.encode([noisyBytes(32 * 1024)])];
        expect(frames[0]!.subarray(2).byteLength).toBeLessThan(8 * 1024);
        expect(frames[1]!.subarray(2).byteLength).toBeGreaterThan(16 * 1024);

        const synchronousPackets = frames.flatMap((frame) => codec.decode(frame));
        const synchronousInflate = vi.spyOn(CompressionCodec.prototype, 'decompress');
        const asynchronousInflate = vi.spyOn(CompressionCodec.prototype, 'decompressAsync');
        const asynchronousPackets: Buffer[] = [];
        try {
            for (const frame of frames) asynchronousPackets.push(...(await codec.decodeAsync(frame)));

            expect(synchronousInflate).toHaveBeenCalledTimes(1);
            expect(asynchronousInflate).toHaveBeenCalledTimes(1);
            expect(packetDigest(asynchronousPackets)).toBe(packetDigest(synchronousPackets));
        } finally {
            vi.restoreAllMocks();
        }
    });

    it('answers an adaptive decode at once, and with a promise only when a large body inflates on the pool', async () => {
        const codec = zlib();
        const small = [noisyBytes(150), noisyBytes(20)];
        const large = [noisyBytes(32 * 1024), noisyBytes(20)];

        expect(codec.decodeAdaptive(codec.encode(small))).toStrictEqual(small);
        const plain = Buffer.concat([Buffer.from([BATCH_PACKET_ID, UNCOMPRESSED_BATCH]), handBuilt(large)]);
        expect(codec.decodeAdaptive(plain)).toStrictEqual(large);
        expect(BatchCodec.uncompressed().decodeAdaptive(BatchCodec.uncompressed().encode(large))).toStrictEqual(large);

        const inflating = codec.decodeAdaptive(codec.encode(large));
        expect(inflating).toBeInstanceOf(Promise);
        expect(await inflating).toStrictEqual(large);
    });
});

describe('BatchCodec, malformed input', () => {
    const codec = zlib();

    const wire = (payload: Buffer) => Buffer.concat([Buffer.from([BATCH_PACKET_ID, UNCOMPRESSED_BATCH]), payload]);

    it('yields nothing for an empty batch instead of throwing', () => {
        // The `do/while` this replaced always ran once, so an empty payload made it read a
        // varint out of a zero length buffer.
        expect(codec.decode(wire(Buffer.alloc(0)))).toEqual([]);
        expect(BatchCodec.uncompressed().decode(Buffer.from([BATCH_PACKET_ID]))).toEqual([]);
    });

    it('rejects a packet claiming more bytes than are left', () => {
        expect(() => codec.decode(wire(Buffer.from([0x40, 0x01, 0x02])))).toThrow(/declares 64 bytes, 2 remain/);
    });

    it('rejects a zero length packet', () => {
        expect(() => codec.decode(wire(Buffer.from([0x00])))).toThrow(/zero length packet at offset 0/);
    });

    it('rejects a batch holding more packets than the limit', () => {
        // Two bytes a packet, so about 16 KB of zlib would otherwise split into 8 million of them.
        const packets = (count: number) => Array.from({ length: count }, () => Buffer.from([0x01]));

        expect(codec.decode(wire(handBuilt(packets(MAX_PACKETS_PER_BATCH))))).toHaveLength(MAX_PACKETS_PER_BATCH);
        expect(() => codec.decode(wire(handBuilt(packets(MAX_PACKETS_PER_BATCH + 1))))).toThrow(
            new RegExp(`more than ${MAX_PACKETS_PER_BATCH} packets`)
        );
        expect(() =>
            BatchCodec.uncompressed().decode(
                Buffer.concat([Buffer.from([BATCH_PACKET_ID]), handBuilt(packets(MAX_PACKETS_PER_BATCH + 1))])
            )
        ).toThrow(new RegExp(`more than ${MAX_PACKETS_PER_BATCH} packets`));
    });

    it('takes any number of packets when the limit is lifted', async () => {
        const unlimited = BatchCodec.compressed(
            { algorithm: PacketCompressionAlgorithm.ZLIB },
            { maxPacketsPerBatch: Number.POSITIVE_INFINITY }
        );
        const packets = Array.from({ length: MAX_PACKETS_PER_BATCH * 2 }, () => Buffer.from([0x01]));

        expect(unlimited.decode(wire(handBuilt(packets)))).toHaveLength(packets.length);
        expect(await unlimited.decodeAsync(wire(handBuilt(packets)))).toHaveLength(packets.length);
    });

    it('rejects a varint that runs off the end', () => {
        expect(() => codec.decode(wire(Buffer.from([0xff, 0xff])))).toThrow(/runs past the end/);
    });

    it('rejects an over-long varint encoding', () => {
        expect(() => codec.decode(wire(Buffer.from([0xff, 0xff, 0xff, 0xff, 0x7f])))).toThrow(/overflows 32 bits/);
    });

    it('rejects a buffer that is not a batch', () => {
        expect(() => codec.decode(Buffer.from([0x09, 0x01]))).toThrow(/Not a batch/);
    });

    it('rejects a batch truncated before its algorithm byte', () => {
        expect(() => codec.decode(Buffer.from([BATCH_PACKET_ID]))).toThrow(/algorithm byte is missing/);
    });

    it('refuses to inflate a payload past the ceiling', () => {
        // A zip bomb: 4 MiB of zeroes deflates to almost nothing, and both a client and a
        // server read compressed bytes from a peer they have not authenticated.
        const bomb = Buffer.concat([
            Buffer.from([BATCH_PACKET_ID, PacketCompressionAlgorithm.ZLIB]),
            deflateRawSync(Buffer.alloc(4 * 1024 * 1024))
        ]);
        const guarded = BatchCodec.compressed({
            algorithm: PacketCompressionAlgorithm.ZLIB,
            maxDecompressedLength: 64 * 1024
        });

        let error: unknown;
        try {
            guarded.decode(bomb);
        } catch (reason: unknown) {
            error = reason;
        }
        expect(error).toMatchObject({ code: 'ERR_BUFFER_TOO_LARGE' });
    });

    it('enforces the output ceiling when a large compressed body uses asynchronous inflate', async () => {
        const bomb = Buffer.concat([
            Buffer.from([BATCH_PACKET_ID, PacketCompressionAlgorithm.ZLIB]),
            deflateRawSync(Buffer.concat([Buffer.alloc(4 * 1024 * 1024), noisyBytes(32 * 1024)]))
        ]);
        expect(bomb.subarray(2).byteLength).toBeGreaterThan(16 * 1024);
        const guarded = BatchCodec.compressed({
            algorithm: PacketCompressionAlgorithm.ZLIB,
            maxDecompressedLength: 64 * 1024
        });

        const error = await guarded.decodeAsync(bomb).catch((reason: unknown) => reason);
        expect(error).toMatchObject({ code: 'ERR_BUFFER_TOO_LARGE' });
    });
});

describe('CompressionCodec prefix widths', () => {
    it('maps between the byte form and the negotiated form', () => {
        // NetworkSettings negotiates in a two byte field where none is 0xffff; each batch
        // repeats it in one byte where none is 0xff.
        expect(CompressionCodec.fromPrefix(UNCOMPRESSED_BATCH)).toBe(PacketCompressionAlgorithm.NONE);
        expect(CompressionCodec.fromPrefix(PacketCompressionAlgorithm.ZLIB)).toBe(PacketCompressionAlgorithm.ZLIB);
        expect(CompressionCodec.toPrefix(PacketCompressionAlgorithm.NONE)).toBe(UNCOMPRESSED_BATCH);
        expect(CompressionCodec.toPrefix(PacketCompressionAlgorithm.ZLIB)).toBe(PacketCompressionAlgorithm.ZLIB);
    });

    it('reads and writes Snappy blocks, including overlapping copies', () => {
        const snappy = new CompressionCodec({ algorithm: PacketCompressionAlgorithm.SNAPPY });
        const repeated = Buffer.from('xababab');
        // 7-byte output, then literal "xab", then offset=2 / length=4 overlapping copy.
        const peerBlock = Buffer.from([0x07, 0x08, 0x78, 0x61, 0x62, 0x0e, 0x02, 0x00]);

        expect(CompressionCodec.decompress(PacketCompressionAlgorithm.SNAPPY, peerBlock)).toEqual(repeated);
        expect(CompressionCodec.decompress(PacketCompressionAlgorithm.SNAPPY, snappy.compress(repeated))).toEqual(
            repeated
        );
    });

    it('rejects Snappy blocks that exceed the decoded-size ceiling', () => {
        // Five-byte length prefix for 100 bytes, followed by one literal tag.
        expect(() => CompressionCodec.decompress(PacketCompressionAlgorithm.SNAPPY, Buffer.from([100, 0]), 64)).toThrow(
            /limit is 64/
        );
    });

    it('rejects a Snappy block declaring more than its input could expand to, before allocating it', () => {
        // Six bytes: a length prefix of 16 MiB, then one empty-literal tag. A tag expands at
        // most about 21 times, so these could never produce it.
        const block = Buffer.from([0x80, 0x80, 0x80, 0x08, 0x00, 0x00]);
        const allocate = vi.spyOn(Buffer, 'allocUnsafe');
        try {
            expect(() => CompressionCodec.decompress(PacketCompressionAlgorithm.SNAPPY, block)).toThrow(
                /declares 16777216 bytes, more than 6 bytes can expand to/
            );
            expect(allocate).not.toHaveBeenCalled();
        } finally {
            vi.restoreAllMocks();
        }
    });

    it('takes a Snappy block that expands as far as a copy can', () => {
        // A one-byte literal, then 2-byte-offset copies of 64 bytes each: 3 bytes for 64.
        const copies = 1000;
        const parts = [Buffer.from([0x00, 0x61])];
        for (let index = 0; index < copies; index++) parts.push(Buffer.from([(63 << 2) | 0x02, 0x01, 0x00]));
        const length = 1 + copies * 64;
        const prefix = Buffer.from([0x80 | (length & 0x7f), 0x80 | ((length >> 7) & 0x7f), length >> 14]);

        expect(
            CompressionCodec.decompress(PacketCompressionAlgorithm.SNAPPY, Buffer.concat([prefix, ...parts]))
        ).toEqual(Buffer.alloc(length, 'a'));
    });
});
