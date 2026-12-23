/**
 * The field types of the Java Edition wire that Bedrock's lack.
 *
 * Java writes fixed-width numbers big-endian. Its VarInt is a signed 32-bit number in LEB128
 * groups, so a negative one takes all five bytes. A string is Bedrock's, a VarInt byte length and
 * then UTF-8, with a longest length in characters that the reader enforces.
 */
import BinaryStream from '@jsprismarine/binaryutils';
import { ProtocolWireErrors } from '@jsprismarine/errors/protocol/wire';
import { ByteOrder, NBTStreamReader, NBTTagCompound } from '@jsprismarine/nbt';
import { decodeModifiedUtf8, encodeModifiedUtf8, modifiedUtf8ByteLength } from '@jsprismarine/nbt/mutf8';
import type { TextComponent } from '@jsprismarine/text/component';
import { parseTextComponent } from '@jsprismarine/text/parse';

import type { WireType } from '../../wire/fieldTypes';
import { custom, string } from '../../wire/fieldTypes';

/** NBT's String tag id. */
const NBT_STRING = 8;

/** `VarInt`: a signed 32-bit integer, seven bits a byte, least significant group first. */
export const varInt: WireType<number> = custom<number>(
    'VarInt',
    (s, v) => s.writeUnsignedVarInt(v >>> 0),
    (s) => s.readUnsignedVarInt() | 0
);

/** `Optional VarInt`: zero for none, or the value plus one, as vanilla's `OPTIONAL_VAR_INT` writes it. */
export const optionalVarInt: WireType<number | null> = custom<number | null>(
    'Optional VarInt',
    (s, v) => s.writeUnsignedVarInt(v === null ? 0 : (v + 1) >>> 0),
    (s) => {
        const value = s.readUnsignedVarInt() | 0;
        return value === 0 ? null : value - 1;
    }
);

/** `Unsigned Short`: a big-endian unsigned 16-bit integer. */
export const unsignedShort: WireType<number> = custom<number>(
    'Unsigned Short',
    (s, v) => s.writeUnsignedShort(v),
    (s) => s.readUnsignedShort()
);

/** `Short`: a big-endian signed 16-bit integer. */
export const short: WireType<number> = custom<number>(
    'Short',
    (s, v) => s.writeShort(v),
    (s) => s.readShort()
);

/** `Int`: a big-endian signed 32-bit integer. */
export const int: WireType<number> = custom<number>(
    'Int',
    (s, v) => s.writeInt(v),
    (s) => s.readInt()
);

/** `Float`: a big-endian IEEE 754 single. */
export const float: WireType<number> = custom<number>(
    'Float',
    (s, v) => s.writeFloat(v),
    (s) => s.readFloat()
);

/** `Double`: a big-endian IEEE 754 double. */
export const double: WireType<number> = custom<number>(
    'Double',
    (s, v) => s.writeDouble(v),
    (s) => s.readDouble()
);

/** `Long`: a big-endian signed 64-bit integer. */
export const long: WireType<bigint> = custom<bigint>(
    'Long',
    (s, v) => s.writeLong(v),
    (s) => s.readLong()
);

/** `VarLong`: a signed 64-bit integer, seven bits a byte, least significant group first. */
export const varLong: WireType<bigint> = custom<bigint>(
    'VarLong',
    (s, v) => s.writeUnsignedVarLong(BigInt.asUintN(64, v)),
    (s) => BigInt.asIntN(64, s.readUnsignedVarLong())
);

/** A vector of three doubles. */
export interface JavaVector {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** The largest coordinate an `LpVec3` holds; a larger one is clamped to it. */
const LP_ABS_MAX = 1.7179869183e10;
/** The smallest largest coordinate an `LpVec3` tells from zero. */
const LP_ABS_MIN = 3.051944088384301e-5;
/** What a coordinate quantizes to at most, of the 15 bits each one has. */
const LP_MAX_QUANTIZED = 32766;

/** A coordinate as `LpVec3` writes it: NaN as zero, and clamped into range. */
const lpSanitize = (value: number): number =>
    Number.isNaN(value) ? 0 : Math.min(Math.max(value, -LP_ABS_MAX), LP_ABS_MAX);

/** A coordinate from -1 to 1 as its 15 bits, a half rounded up. */
const lpPack = (value: number): bigint => BigInt(Math.round((value * 0.5 + 0.5) * LP_MAX_QUANTIZED));

/** 15 bits back to a coordinate from -1 to 1. */
const lpUnpack = (bits: bigint): number =>
    (Math.min(Number(bits & 0x7fffn), LP_MAX_QUANTIZED) * 2) / LP_MAX_QUANTIZED - 1;

/**
 * `LpVec3`: a vector in six bytes, and a VarInt more for a large one. The low two bits of the
 * first byte are the scale, the largest coordinate rounded up; a bit beside them says a VarInt
 * carries the scale's higher bits. Each coordinate, divided by the scale, then takes 15 bits.
 * The zero vector, and one too small to tell from it, is one zero byte.
 * @javaSource LpVec3.read
 * @javaSource LpVec3.write
 */
export const lpVec3: WireType<JavaVector> = custom<JavaVector>(
    'LpVec3',
    (s, vector) => {
        const x = lpSanitize(vector.x);
        const y = lpSanitize(vector.y);
        const z = lpSanitize(vector.z);
        const largest = Math.max(Math.abs(x), Math.abs(y), Math.abs(z));
        if (largest < LP_ABS_MIN) {
            s.writeByte(0);
            return;
        }
        const scale = Math.ceil(largest);
        const continued = (scale & 3) !== scale;
        const header = BigInt(continued ? (scale & 3) | 4 : scale);
        const packed = header | (lpPack(x / scale) << 3n) | (lpPack(y / scale) << 18n) | (lpPack(z / scale) << 33n);
        s.writeByte(Number(packed & 0xffn));
        s.writeByte(Number((packed >> 8n) & 0xffn));
        s.writeInt(Number(BigInt.asIntN(32, packed >> 16n)));
        if (continued) s.writeUnsignedVarInt(Math.floor(scale / 4) >>> 0);
    },
    (s) => {
        const first = s.readByte();
        if (first === 0) return { x: 0, y: 0, z: 0 };
        const second = s.readByte();
        const packed = (BigInt(s.readUnsignedInt()) << 16n) | (BigInt(second) << 8n) | BigInt(first);
        let scale = first & 3;
        if ((first & 4) === 4) scale += (s.readUnsignedVarInt() >>> 0) * 4;
        return {
            x: lpUnpack(packed >> 3n) * scale,
            y: lpUnpack(packed >> 18n) * scale,
            z: lpUnpack(packed >> 33n) * scale
        };
    }
);

/** A block's place in the world. */
export interface JavaBlockPosition {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** `Position`: one long, x in the top 26 bits, then z in 26 and y in the low 12, as `BlockPos.asLong` packs it. */
export const blockPosition: WireType<JavaBlockPosition> = custom<JavaBlockPosition>(
    'Position',
    (s, { x, y, z }) =>
        s.writeLong(
            BigInt.asIntN(
                64,
                (BigInt.asUintN(26, BigInt(x)) << 38n) |
                    (BigInt.asUintN(26, BigInt(z)) << 12n) |
                    BigInt.asUintN(12, BigInt(y))
            )
        ),
    (s) => {
        const packed = s.readLong();
        return {
            x: Number(BigInt.asIntN(26, packed >> 38n)),
            y: Number(BigInt.asIntN(12, packed)),
            z: Number(BigInt.asIntN(26, packed >> 12n))
        };
    }
);

/**
 * A section's place, in sections: one long, x in the top 22 bits, then z in 22 and y in the low
 * 20, as `SectionPos.asLong` packs it.
 */
export const sectionPosition: WireType<JavaBlockPosition> = custom<JavaBlockPosition>(
    'Section Position',
    (s, { x, y, z }) =>
        s.writeLong(
            BigInt.asIntN(
                64,
                (BigInt.asUintN(22, BigInt(x)) << 42n) |
                    (BigInt.asUintN(22, BigInt(z)) << 20n) |
                    BigInt.asUintN(20, BigInt(y))
            )
        ),
    (s) => {
        const packed = s.readLong();
        return {
            x: Number(BigInt.asIntN(22, packed >> 42n)),
            y: Number(BigInt.asIntN(20, packed)),
            z: Number(BigInt.asIntN(22, packed >> 20n))
        };
    }
);

/**
 * `String (n)`: UTF-8 behind a VarInt byte length, at most `max` characters.
 *
 * Java counts the limit in UTF-16 code units, which is what a JavaScript string's length is.
 * @param max - The most characters the field allows.
 * @returns The field type.
 */
export const javaString = (max: number): WireType<string> =>
    custom<string>(
        `String (${max})`,
        (s, v) => string.write(s, v),
        (s) => {
            const value = string.read(s);
            if (value.length > max) throw new ProtocolWireErrors.JavaStringTooLong({ length: value.length, max });
            return value;
        }
    );

/**
 * A UUID's 32 hexadecimal digits in the 8-4-4-4-12 groups Java writes it in.
 * @param hex - The digits, without hyphens.
 * @returns The hyphenated UUID.
 */
export const hyphenatedUuid = (hex: string): string =>
    `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;

/** `UUID`: sixteen bytes, most significant first, as the hyphenated lowercase string. */
export const uuid: WireType<string> = custom<string>(
    'UUID',
    (s, v) => s.write(Buffer.from(v.replaceAll('-', ''), 'hex')),
    (s) => hyphenatedUuid(s.read(16).toString('hex'))
);

/** Text a Java client shows: a component of `@jsprismarine/text`. */
export type JavaText = TextComponent;

/** NBT's tag ids, for the text components a packet carries. */
const NBT_END = 0;
const NBT_BYTE = 1;
const NBT_INT = 3;
const NBT_LIST = 9;
const NBT_COMPOUND = 10;

/**
 * NBT's string payload: an unsigned short byte length, then the string as Java's modified UTF-8,
 * which writes an emoji as two three-byte surrogate halves and NUL as `C0 80`.
 * @javaSee StringTag.write
 */
const writeNbtString = (s: BinaryStream, value: string): void => {
    const bytes = encodeModifiedUtf8(value);
    s.writeUnsignedShort(bytes.byteLength);
    s.write(bytes);
};

/** Reads what {@link writeNbtString} writes. */
const readNbtString = (s: BinaryStream): string => decodeModifiedUtf8(s.read(s.readUnsignedShort()));

/** What a text component is made of as plain data, which is what its NBT holds. */
type TextData = string | boolean | number | readonly TextData[] | { readonly [key: string]: TextData | undefined };

/** How deep a component's NBT may nest, the depth vanilla reads. @javaSee NbtAccounter.MAX_STACK_DEPTH */
const MAX_TEXT_DEPTH = 512;

const isTextList = (value: TextData): value is readonly TextData[] => Array.isArray(value);

const textTagOf = (value: TextData): number => {
    if (typeof value === 'string') return NBT_STRING;
    if (typeof value === 'boolean') return NBT_BYTE;
    if (typeof value === 'number') return NBT_INT;
    return isTextList(value) ? NBT_LIST : NBT_COMPOUND;
};

/** The payload of one value of a text component, after its tag id. */
const writeTextPayload = (s: BinaryStream, value: TextData): void => {
    if (typeof value === 'string') writeNbtString(s, value);
    else if (typeof value === 'boolean') s.writeByte(value ? 1 : 0);
    else if (typeof value === 'number') s.writeInt(value);
    else if (isTextList(value)) {
        // A list holds one tag type. A number array (e.g. NBT block coordinates) is written
        // as an int list, not a list of compounds, so Java can read it back as numbers.
        if (value.every((item) => typeof item === 'number')) {
            s.writeByte(NBT_INT);
            s.writeInt(value.length);
            for (const item of value) s.writeInt(item);
        } else {
            s.writeByte(NBT_COMPOUND);
            s.writeInt(value.length);
            // A list holds one tag type, so each part is a compound: plain text under `text`.
            for (const part of value) writeTextPayload(s, typeof part === 'string' ? { text: part } : part);
        }
    } else {
        for (const [key, field] of Object.entries(value)) {
            // Vanilla refuses an empty `extra`.
            if (field === undefined || (isTextList(field) && field.length === 0)) continue;
            s.writeByte(textTagOf(field));
            writeNbtString(s, key);
            writeTextPayload(s, field);
        }
        s.writeByte(NBT_END);
    }
};

/**
 * Reads what {@link writeTextPayload} writes, and the wrapper vanilla puts around an entry of a
 * list of mixed tags, a compound whose one name is empty.
 * @javaSee ListTag.tryUnwrap
 */
const readTextPayload = (s: BinaryStream, tag: number, depth = 0, allowNumber = false): TextData => {
    if (depth > MAX_TEXT_DEPTH) throw new ProtocolWireErrors.JavaTextComponentTooDeep({ limit: MAX_TEXT_DEPTH });
    if (tag === NBT_STRING) return readNbtString(s);
    if (tag === NBT_BYTE) return s.readByte() !== 0;
    if (tag === NBT_INT) {
        if (!allowNumber) throw new ProtocolWireErrors.JavaTextComponentNotString({ tag });
        return s.readInt();
    }
    if (tag === NBT_LIST) {
        const element = s.readByte();
        const count = s.readInt();
        const parts: TextData[] = [];
        for (let i = 0; i < count; i++) parts.push(readTextPayload(s, element, depth + 1, true));
        return parts;
    }
    if (tag !== NBT_COMPOUND) throw new ProtocolWireErrors.JavaTextComponentNotString({ tag });
    const fields = new Map<string, TextData>();
    for (let field = s.readByte(); field !== NBT_END; field = s.readByte()) {
        const name = readNbtString(s);
        fields.set(name, readTextPayload(s, field, depth + 1, true));
    }
    // Text with nothing else to it reads as the bare string it was before a list wrapped it.
    const only = fields.size === 1 ? (fields.get('') ?? fields.get('text')) : undefined;
    return only ?? Object.fromEntries(fields);
};

/** A component as the plain data its NBT holds, named field by field so the compiler checks each. */
const textDataOf = (text: TextComponent): TextData => {
    if (typeof text === 'string') return text;
    const { click_event: click, hover_event: hover, ...own } = text;
    const args = 'translate' in text ? text.with : undefined;
    const extra = 'extra' in text ? text.extra : undefined;
    return {
        ...(own as Record<string, TextData | undefined>),
        ...(args !== undefined ? { with: args.map(textDataOf) } : {}),
        ...(click !== undefined ? { click_event: { ...(click as Record<string, TextData | undefined>) } } : {}),
        ...(hover !== undefined
            ? {
                  hover_event: {
                      action: hover.action,
                      value:
                          hover.action === 'show_text'
                              ? textDataOf(hover.value)
                              : hover.action === 'show_entity'
                                ? { ...hover.value, name: textDataOf(hover.value.name) }
                                : (hover.value as TextData | undefined)
                  }
              }
            : {}),
        ...(extra !== undefined ? { extra: extra.map(textDataOf) } : {})
    };
};

/**
 * `Text Component` as network NBT: a String tag with no name for plain text, or a compound for
 * anything else. The configuration and play phases carry text this way; the login phase still
 * carries JSON. Writing and reading both refuse a field `@jsprismarine/text` does not have, such as
 * an item's hover, so anything written reads back.
 * @javaSee ComponentSerialization.CODEC
 */
export const textComponent: WireType<JavaText> = custom<JavaText>(
    'Text Component',
    (s, v) => {
        const valid = parseTextComponent(v);
        const data = textDataOf(valid);
        s.writeByte(textTagOf(data));
        writeTextPayload(s, data);
    },
    (s) => parseTextComponent(readTextPayload(s, s.readByte()))
);

/**
 * `NBT` as the network writes it: a compound's tag id, then its payload with no root name, which
 * the network has left out since 1.20.2. The nbt package writes a named root, so the name's
 * length is cut out on the way out and put back on the way in. The compound read back has an
 * empty name.
 * @javaSource ByteBufCodecs.TRUSTED_COMPOUND_TAG
 */
export const networkCompound: WireType<NBTTagCompound> = custom<NBTTagCompound>(
    'NBT',
    (s, compound) => {
        const named = new BinaryStream();
        compound.writeToStream(named, ByteOrder.BIG_ENDIAN);
        const bytes = named.getBuffer();
        const nameLength = modifiedUtf8ByteLength(compound.getName() ?? '');
        s.writeByte(bytes[0]!);
        s.write(bytes.subarray(3 + nameLength));
    },
    (s) => {
        const start = s.getReadIndex();
        const rest = s.readRemaining();
        const named = new BinaryStream(Buffer.concat([rest.subarray(0, 1), Buffer.alloc(2), rest.subarray(1)]));
        const compound = NBTTagCompound.readFromStream(
            named,
            ByteOrder.BIG_ENDIAN,
            false,
            NBTStreamReader.PEER_ALLOCATION_LIMIT
        );
        // The two name bytes put back were never on the wire.
        s.setReadIndex(start + named.getReadIndex() - 2);
        return compound;
    }
);

/**
 * `Optional NBT`: a compound as {@link networkCompound} writes it, or a lone end tag for none.
 * @javaSource ByteBufCodecs.OPTIONAL_COMPOUND_TAG
 */
export const optionalNetworkCompound: WireType<NBTTagCompound | null> = custom<NBTTagCompound | null>(
    'Optional NBT',
    (s, compound) => {
        if (compound === null) s.writeByte(0);
        else networkCompound.write(s, compound);
    },
    (s) => {
        const start = s.getReadIndex();
        if (s.readByte() === 0) return null;
        s.setReadIndex(start);
        return networkCompound.read(s);
    }
);
