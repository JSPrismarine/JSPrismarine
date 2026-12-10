import type BinaryStream from '@jsprismarine/binaryutils';
import { ByteOrder } from './ByteOrder';
import { encodeModifiedUtf8 } from './mutf8';
import ByteVal from './types/ByteVal';
import DoubleVal from './types/DoubleVal';
import FloatVal from './types/FloatVal';
import LongVal from './types/LongVal';
import { NBTDefinitions } from './NBTDefinitions';
import NBTTagCompound from './NBTTagCompound';
import NumberVal from './types/NumberVal';
import ShortVal from './types/ShortVal';
import StringVal from './types/StringVal';
import { NbtErrors } from '@jsprismarine/errors/nbt';

export default class NBTWriter {
    private readonly order: ByteOrder;
    private readonly buf: BinaryStream;

    private useVarint = false;

    public constructor(out: BinaryStream, byteOrder: ByteOrder) {
        this.buf = out;
        this.order = byteOrder;
    }

    public setUseVarint(useVarint: boolean): void {
        this.useVarint = useVarint;
    }

    public writeList(list: Set<any>): void {
        this.writeTagHeader(NBTDefinitions.TAG_LIST, '');
        this.writeListValue(list);
    }

    public writeCompound(compound: NBTTagCompound): void {
        this.writeTagHeader(NBTDefinitions.TAG_COMPOUND, compound.getName() ?? '');
        this.writeCompoundValue(compound);
    }

    private writeTagHeader(type: number, name: string): void {
        this.writeByteValue(type);
        this.writeStringValue(name);
    }

    private writeStringValue(value: string | null): void {
        if (value !== null) {
            // Java's NBT strings are modified UTF-8; Bedrock's are standard UTF-8.
            const modified = this.order === ByteOrder.BIG_ENDIAN ? encodeModifiedUtf8(value) : null;
            const byteLength = modified?.byteLength ?? Buffer.byteLength(value, 'utf8');
            if (this.useVarint) {
                this.buf.writeUnsignedVarInt(byteLength);
            } else {
                this.writeStringLength(byteLength);
            }

            if (modified === null) this.buf.writeUTF8String(value);
            else this.buf.write(modified);
        } else if (this.useVarint) {
            this.writeByteValue(0);
        } else {
            this.writeStringLength(0);
        }
    }

    /**
     * A string's byte count, which is unsigned - unlike {@link writeShortValue}, whose values are
     * signed. Keeping the two apart is what lets a string be longer than 32767 bytes while a
     * TAG_Short still round-trips a negative number.
     */
    private writeStringLength(length: number): void {
        if (this.order === ByteOrder.LITTLE_ENDIAN) {
            this.buf.writeUnsignedShortLE(length);
        } else {
            this.buf.writeUnsignedShort(length);
        }
    }

    public writeByteValue(value: number): void {
        this.buf.writeByte(value);
    }

    /**
     * NBT integers are signed, so these three go through the signed writers. The unsigned ones
     * assert on anything below zero, and real Bedrock payloads are full of negative values -
     * `Fire: -20` on an actor, a block entity's `y` below the world floor.
     */
    public writeShortValue(value: number): void {
        if (this.order === ByteOrder.LITTLE_ENDIAN) {
            this.buf.writeShortLE(value);
        } else {
            this.buf.writeShort(value);
        }
    }

    private writeIntegerValue(value: number): void {
        if (this.useVarint) {
            this.buf.writeVarInt(value);
        } else if (this.order === ByteOrder.LITTLE_ENDIAN) {
            this.buf.writeIntLE(value);
        } else {
            this.buf.writeInt(value);
        }
    }

    private writeLongValue(value: bigint): void {
        if (this.useVarint) {
            this.buf.writeVarLong(value);
        } else if (this.order === ByteOrder.LITTLE_ENDIAN) {
            this.buf.writeLongLE(value);
        } else {
            this.buf.writeLong(value);
        }
    }

    private writeFloatValue(value: number): void {
        if (this.order === ByteOrder.LITTLE_ENDIAN) {
            this.buf.writeFloatLE(value);
        } else {
            this.buf.writeFloat(value);
        }
    }

    private writeDoubleValue(value: number): void {
        if (this.order === ByteOrder.LITTLE_ENDIAN) {
            this.buf.writeDoubleLE(value);
        } else {
            this.buf.writeDouble(value);
        }
    }

    private writeByteArrayValue(value: Buffer): void {
        this.writeIntegerValue(value.length);
        this.buf.write(value);
    }

    private writeIntegerArrayValue(value: number[]) {
        this.writeIntegerValue(value.length);
        value.forEach((v) => {
            this.writeIntegerValue(v);
        });
    }

    private writeListValue(value: Set<any>): void {
        if (value.size > 0) {
            // `values()`, not `entries()`: a Set's entries are `[value, value]` pairs, so the type
            // of every list came out as TAG_INT_ARRAY and writing any list at all threw.
            const listNbtType = this.getNBTTypeFromValue(value.values().next().value);
            this.writeByteValue(listNbtType);
            this.writeIntegerValue(value.size);
            for (const rawValue of value) {
                switch (listNbtType) {
                    case NBTDefinitions.TAG_BYTE:
                        this.writeByteValue(rawValue.getValue());
                        break;
                    case NBTDefinitions.TAG_SHORT:
                        this.writeShortValue(rawValue.getValue());
                        break;
                    case NBTDefinitions.TAG_INT:
                        this.writeIntegerValue(rawValue.getValue());
                        break;
                    case NBTDefinitions.TAG_LONG:
                        this.writeLongValue(rawValue.getValue());
                        break;
                    case NBTDefinitions.TAG_FLOAT:
                        this.writeFloatValue(rawValue.getValue());
                        break;
                    case NBTDefinitions.TAG_DOUBLE:
                        this.writeDoubleValue(rawValue.getValue());
                        break;
                    case NBTDefinitions.TAG_BYTE_ARRAY:
                        this.writeByteArrayValue(rawValue);
                        break;
                    case NBTDefinitions.TAG_STRING:
                        this.writeStringValue(rawValue.getValue());
                        break;
                    case NBTDefinitions.TAG_LIST:
                        this.writeListValue(rawValue);
                        break;
                    case NBTDefinitions.TAG_COMPOUND:
                        this.writeCompoundValue(rawValue);
                        break;
                    case NBTDefinitions.TAG_INT_ARRAY:
                        this.writeIntegerArrayValue(rawValue);
                        break;
                    default:
                        throw new NbtErrors.UnknownListType();
                }
            }
        } else {
            // A list with no elements has no element type, and a Bedrock Dedicated Server says
            // so with TAG_END. Writing TAG_BYTE instead is what kept `minecraft:red_shrub` -
            // the one captured block definition with an empty list in it - from matching the
            // capture byte for byte. The reader takes either form, so worlds written with the
            // old byte still load.
            this.writeByteValue(NBTDefinitions.TAG_END);
            this.writeIntegerValue(0);
        }
    }

    private writeCompoundValue(compound: NBTTagCompound): void {
        for (const [key, value] of compound.entries()) {
            const nbtType = this.getNBTTypeFromValue(value);
            this.writeTagHeader(nbtType, key);
            switch (nbtType) {
                case NBTDefinitions.TAG_BYTE:
                    this.writeByteValue(value.getValue());
                    break;
                case NBTDefinitions.TAG_SHORT:
                    this.writeShortValue(value.getValue());
                    break;
                case NBTDefinitions.TAG_INT:
                    this.writeIntegerValue(value.getValue());
                    break;
                case NBTDefinitions.TAG_LONG:
                    this.writeLongValue(value.getValue());
                    break;
                case NBTDefinitions.TAG_FLOAT:
                    this.writeFloatValue(value.getValue());
                    break;
                case NBTDefinitions.TAG_DOUBLE:
                    this.writeDoubleValue(value.getValue());
                    break;
                case NBTDefinitions.TAG_BYTE_ARRAY:
                    this.writeByteArrayValue(value);
                    break;
                case NBTDefinitions.TAG_STRING:
                    this.writeStringValue(value.getValue());
                    break;
                case NBTDefinitions.TAG_LIST:
                    this.writeListValue(value);
                    break;
                case NBTDefinitions.TAG_COMPOUND:
                    this.writeCompoundValue(value);
                    break;
                case NBTDefinitions.TAG_INT_ARRAY:
                    this.writeIntegerArrayValue(value);
                    break;
                default:
                    throw new NbtErrors.UnknownListType();
            }
        }

        this.writeByteValue(NBTDefinitions.TAG_END);
    }

    private getNBTTypeFromValue(value: any): NBTDefinitions {
        if (value instanceof ByteVal) {
            return NBTDefinitions.TAG_BYTE;
        }
        if (value instanceof ShortVal) {
            return NBTDefinitions.TAG_SHORT;
        }
        if (value instanceof NumberVal) {
            return NBTDefinitions.TAG_INT;
        }
        if (value instanceof LongVal) {
            return NBTDefinitions.TAG_LONG;
        }
        if (value instanceof FloatVal) {
            return NBTDefinitions.TAG_FLOAT;
        }
        if (value instanceof DoubleVal) {
            return NBTDefinitions.TAG_DOUBLE;
        }
        if (Buffer.isBuffer(value)) {
            return NBTDefinitions.TAG_BYTE_ARRAY;
        }
        if (value instanceof StringVal) {
            return NBTDefinitions.TAG_STRING;
        }
        if (value instanceof Set) {
            return NBTDefinitions.TAG_LIST;
        }
        if (value instanceof NBTTagCompound) {
            return NBTDefinitions.TAG_COMPOUND;
        }
        if (Array.isArray(value)) {
            return NBTDefinitions.TAG_INT_ARRAY;
        }

        throw new NbtErrors.UnknownValueType({ name: value.constructor.name, value });
    }
}
