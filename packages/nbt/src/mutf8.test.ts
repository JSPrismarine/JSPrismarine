import BinaryStream from '@jsprismarine/binaryutils';
import { describe, expect, it } from 'vitest';

import { ByteOrder } from './ByteOrder';
import { decodeModifiedUtf8, encodeModifiedUtf8, modifiedUtf8ByteLength } from './mutf8';
import NBTTagCompound from './NBTTagCompound';
import { StringVal } from './types/Types';

describe('modified UTF-8', () => {
    it('writes NUL as C0 80 and an emoji as two three-byte surrogate halves', () => {
        // U+1F600 is the surrogate pair D83D DE00.
        expect(encodeModifiedUtf8('a\u0000😀').toString('hex')).toBe('61c080eda0bdedb880');
        expect(modifiedUtf8ByteLength('a\u0000😀')).toBe(9);
    });

    it('writes two- and three-byte characters as UTF-8 does', () => {
        expect(encodeModifiedUtf8('§雪')).toEqual(Buffer.from('§雪', 'utf8'));
    });

    it.each(['', 'hello', 'a\u0000b', '😀', '§eBedrock — 雪 🎉\u0000'])('round-trips %j', (text) => {
        expect(decodeModifiedUtf8(encodeModifiedUtf8(text))).toBe(text);
    });

    it('reads a lone zero byte as NUL, as Java does', () => {
        expect(decodeModifiedUtf8(Buffer.from([0x61, 0x00]))).toBe('a\u0000');
    });

    it.each([
        ['a four-byte UTF-8 sequence', 'f09f9880'],
        ['a stray continuation byte', '80'],
        ['a sequence cut short', 'e0a0'],
        ['a bad continuation byte', 'c041']
    ])('refuses %s', (_name, hex) => {
        expect(() => decodeModifiedUtf8(Buffer.from(hex, 'hex'))).toThrow(/Malformed modified UTF-8/);
    });

    it('reads a string longer than one argument list holds', () => {
        const text = '😀'.repeat(20_000);
        expect(decodeModifiedUtf8(encodeModifiedUtf8(text))).toBe(text);
    });
});

describe('NBT strings', () => {
    const write = (order: ByteOrder): Buffer => {
        const root = new NBTTagCompound('😀');
        root.addValue('chat', new StringVal('hi 😀\u0000'));
        const stream = new BinaryStream();
        root.writeToStream(stream, order);
        return stream.getBuffer();
    };

    it("are Java's modified UTF-8 in big-endian NBT", () => {
        const bytes = write(ByteOrder.BIG_ENDIAN);

        expect(bytes.includes(encodeModifiedUtf8('hi 😀\u0000'))).toBe(true);
        expect(bytes.includes(Buffer.from('😀', 'utf8'))).toBe(false);
        // The root name's length counts its six bytes, not UTF-8's four.
        expect(bytes.readUInt16BE(1)).toBe(6);

        const read = NBTTagCompound.readFromStream(new BinaryStream(bytes), ByteOrder.BIG_ENDIAN);
        expect(read.getName()).toBe('😀');
        expect(read.getString('chat', '')).toBe('hi 😀\u0000');
    });

    it("stay Bedrock's standard UTF-8 in little-endian NBT", () => {
        const bytes = write(ByteOrder.LITTLE_ENDIAN);

        expect(bytes.includes(Buffer.from('hi 😀\u0000', 'utf8'))).toBe(true);
        expect(NBTTagCompound.readFromStream(new BinaryStream(bytes), ByteOrder.LITTLE_ENDIAN).getName()).toBe('😀');
    });
});
