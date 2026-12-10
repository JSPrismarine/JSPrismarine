import BinaryStream from '@jsprismarine/binaryutils';
import { describe, expect, it } from 'vitest';

import { ByteOrder } from './ByteOrder';
import { NBTDefinitions } from './NBTDefinitions';
import NBTReader from './NBTReader';
import NBTStreamReader from './NBTStreamReader';

/** Network NBT: a root compound with an empty name, then `body`, then the root's end tag. */
const networkRoot = (body: (stream: BinaryStream) => void): Buffer => {
    const stream = new BinaryStream();
    stream.writeByte(NBTDefinitions.TAG_COMPOUND);
    stream.writeUnsignedVarInt(0);
    body(stream);
    stream.writeByte(NBTDefinitions.TAG_END);
    return stream.getBuffer();
};

/**
 * A root compound holding one list named `l` of `count` empty elements of `type`. Every empty
 * element this suite uses is written as zero bytes: an end tag, a zero length, or both.
 */
const listOf = (type: number, count: number, bytesEach = 1): Buffer =>
    networkRoot((stream) => {
        stream.writeByte(NBTDefinitions.TAG_LIST);
        stream.writeUnsignedVarInt(1);
        stream.write(Buffer.from('l'));
        stream.writeByte(type);
        stream.writeVarInt(count);
        stream.write(Buffer.alloc(count * bytesEach));
    });

/** `levels` lists nested inside each other under the root compound, the innermost empty. */
const nestedLists = (levels: number): Buffer =>
    networkRoot((stream) => {
        stream.writeByte(NBTDefinitions.TAG_LIST);
        stream.writeUnsignedVarInt(1);
        stream.write(Buffer.from('l'));
        for (let level = 1; level < levels; level++) {
            stream.writeByte(NBTDefinitions.TAG_LIST);
            stream.writeVarInt(1);
        }
        stream.writeByte(NBTDefinitions.TAG_END);
        stream.writeVarInt(0);
    });

const parse = (buffer: Buffer, allocateLimit?: number) => {
    const reader = new NBTReader(new BinaryStream(buffer), ByteOrder.LITTLE_ENDIAN);
    reader.setUseVarint(true);
    if (allocateLimit !== undefined) reader.setAllocateLimit(allocateLimit);
    return reader.parse();
};

describe('NBTReader limits', () => {
    it('reads 512 levels of nesting, the root included, and refuses a 513th', () => {
        // The root compound is the first level, so 511 lists fit under it.
        expect(() => parse(nestedLists(511))).not.toThrow();
        expect(() => parse(nestedLists(512))).toThrow(/depth > 512/);
    });

    it('refuses nesting deep enough to overflow the stack, with or without a budget', () => {
        expect(() => parse(nestedLists(100_000))).toThrow(/depth > 512/);
    });

    it.each([
        ['empty compounds', NBTDefinitions.TAG_COMPOUND, 1],
        ['empty byte arrays', NBTDefinitions.TAG_BYTE_ARRAY, 1],
        ['empty strings', NBTDefinitions.TAG_STRING, 1],
        ['empty lists', NBTDefinitions.TAG_LIST, 2]
    ])('charges a peer budget for a list of a million %s', (_name, type, bytesEach) => {
        // A byte or two of input each, and an object apiece once read.
        const hostile = listOf(type, 1_000_000, bytesEach);

        expect(() => parse(hostile, NBTStreamReader.PEER_ALLOCATION_LIMIT)).toThrow(/reaching the set limit/);
    });

    it('reads a list of a thousand compounds within the peer budget', () => {
        const compounds = listOf(NBTDefinitions.TAG_COMPOUND, 1000);

        expect(parse(compounds, NBTStreamReader.PEER_ALLOCATION_LIMIT).getList('l', false)?.size).toBe(1000);
    });

    it.each([
        ['ints', NBTDefinitions.TAG_INT],
        ['longs', NBTDefinitions.TAG_LONG]
    ])('reads a varint list of %s that take one byte each', (_name, type) => {
        // Zero is one varint byte, where a fixed-width int takes four and a long eight.
        const small = listOf(type, 1000);

        expect(parse(small, NBTStreamReader.PEER_ALLOCATION_LIMIT).getList('l', false)?.size).toBe(1000);
    });

    it('keeps no budget unless one is set, for data read from disk', () => {
        const compounds = listOf(NBTDefinitions.TAG_COMPOUND, 100_000);

        expect(parse(compounds).getList('l', false)?.size).toBe(100_000);
    });
});
