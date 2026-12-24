import { describe, expect, it } from 'vitest';

import { BinaryStream } from './BinaryStream';

/** Values whose four bytes all differ, with the sign bit set in some. */
const WORDS = Uint32Array.of(0, 1, 0x01020304, 0x7fffffff, 0x80000000, 0xfedcba98, 0xffffffff);

describe('BinaryStream word runs', () => {
    it('writes the bytes writeUnsignedIntLE writes for each word', () => {
        const run = new BinaryStream();
        const single = new BinaryStream();
        // An odd start, so neither the write index nor the read index falls on a word boundary.
        for (const stream of [run, single]) stream.writeByte(7);
        run.writeWordsLE(WORDS);
        for (const word of WORDS) single.writeUnsignedIntLE(word);

        expect(run.getBuffer().toString('hex')).toBe(single.getBuffer().toString('hex'));
        expect(run.getBuffer().subarray(9, 13).toString('hex')).toBe('04030201');
    });

    it('reads the words back into an array of their own', () => {
        const written = new BinaryStream();
        written.writeByte(7);
        written.writeWordsLE(WORDS);
        written.writeByte(9);
        const bytes = written.getBuffer();

        const read = new BinaryStream(bytes);
        read.readByte();
        const words = read.readWordsLE(WORDS.length);
        expect(words).toStrictEqual(WORDS);
        expect(read.readByte()).toBe(9);

        bytes.fill(0);
        expect(words).toStrictEqual(WORDS);
    });

    it('writes only the part of a larger buffer a view covers', () => {
        const stream = new BinaryStream();
        stream.writeWordsLE(WORDS.subarray(2, 4));

        expect(stream.getBuffer().toString('hex')).toBe('04030201ffffff7f');
    });

    it('refuses a run that goes past the end, whatever its length', () => {
        const stream = new BinaryStream(Buffer.alloc(7));

        expect(() => stream.readWordsLE(2)).toThrow();
        // Checked before the array is made, so a count off the wire cannot ask for the memory.
        expect(() => stream.readWordsLE(2 ** 40)).toThrow(/left in buffer/);
        expect(stream.readWordsLE(1)).toStrictEqual(Uint32Array.of(0));
    });
});
