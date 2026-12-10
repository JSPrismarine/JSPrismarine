/**
 * Modified UTF-8, the string encoding of Java's `DataInput.readUTF` and `DataOutput.writeUTF`, and
 * so of every string in Java Edition NBT.
 *
 * It differs from standard UTF-8 in two ways. NUL is the two bytes `C0 80`, so the encoding never
 * holds a zero byte. A character outside the Basic Multilingual Plane, such as an emoji, is its
 * UTF-16 surrogate pair with each half encoded on its own in three bytes, six in all, where UTF-8
 * writes four. A Java client that reads standard UTF-8 with an emoji in it fails to decode the
 * packet.
 *
 * Bedrock's NBT is standard UTF-8 and does not use this.
 * @javaSee StringTag.write
 */
import { NbtErrors } from '@jsprismarine/errors/nbt';

/**
 * How many bytes `value` takes as modified UTF-8.
 * @param value - The string to measure.
 * @returns Its encoded length in bytes.
 */
export const modifiedUtf8ByteLength = (value: string): number => {
    let length = 0;
    for (let index = 0; index < value.length; index++) {
        const unit = value.charCodeAt(index);
        if (unit !== 0 && unit < 0x80) length += 1;
        else if (unit < 0x800) length += 2;
        else length += 3;
    }
    return length;
};

/**
 * Encodes a string as modified UTF-8, one UTF-16 code unit at a time.
 * @param value - The string to encode.
 * @returns The encoded bytes, without the length prefix NBT writes before them.
 */
export const encodeModifiedUtf8 = (value: string): Buffer => {
    const bytes = Buffer.allocUnsafe(modifiedUtf8ByteLength(value));
    let cursor = 0;
    for (let index = 0; index < value.length; index++) {
        const unit = value.charCodeAt(index);
        if (unit !== 0 && unit < 0x80) {
            bytes[cursor++] = unit;
        } else if (unit < 0x800) {
            bytes[cursor++] = 0xc0 | (unit >> 6);
            bytes[cursor++] = 0x80 | (unit & 0x3f);
        } else {
            bytes[cursor++] = 0xe0 | (unit >> 12);
            bytes[cursor++] = 0x80 | ((unit >> 6) & 0x3f);
            bytes[cursor++] = 0x80 | (unit & 0x3f);
        }
    }
    return bytes;
};

/**
 * Decodes modified UTF-8. A one-byte `00` reads as NUL, as Java's reader also accepts it, and the
 * three-byte halves of a surrogate pair join into the character they encode.
 * @param bytes - The encoded bytes, without the length prefix.
 * @returns The string.
 * @throws NbtErrors.MalformedModifiedUtf8 on a byte that starts no sequence, a sequence cut short,
 * or a continuation byte that does not start with the bits `10`.
 */
export const decodeModifiedUtf8 = (bytes: Uint8Array): string => {
    const units: number[] = [];
    let cursor = 0;
    while (cursor < bytes.length) {
        const start = cursor;
        const first = bytes[cursor++]!;
        if (first < 0x80) {
            units.push(first);
            continue;
        }

        const extra = (first & 0xe0) === 0xc0 ? 1 : (first & 0xf0) === 0xe0 ? 2 : 0;
        if (extra === 0 || cursor + extra > bytes.length) {
            throw new NbtErrors.MalformedModifiedUtf8({ offset: start });
        }

        let unit = first & (extra === 1 ? 0x1f : 0x0f);
        for (let index = 0; index < extra; index++) {
            const next = bytes[cursor++]!;
            if ((next & 0xc0) !== 0x80) throw new NbtErrors.MalformedModifiedUtf8({ offset: start });
            unit = (unit << 6) | (next & 0x3f);
        }
        units.push(unit);
    }

    // In slices, since `String.fromCharCode` takes its code units as arguments.
    let text = '';
    for (let index = 0; index < units.length; index += 0x2000) {
        text += String.fromCharCode(...units.slice(index, index + 0x2000));
    }
    return text;
};
