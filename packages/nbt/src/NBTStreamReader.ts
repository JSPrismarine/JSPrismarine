import type BinaryStream from '@jsprismarine/binaryutils';
import { Allocation } from './Allocation';
import { ByteOrder } from './ByteOrder';
import ByteVal from './types/ByteVal';
import DoubleVal from './types/DoubleVal';
import FloatVal from './types/FloatVal';
import LongVal from './types/LongVal';
import NumberVal from './types/NumberVal';
import ShortVal from './types/ShortVal';
import StringVal from './types/StringVal';
import { NbtErrors } from '@jsprismarine/errors/nbt';
import { decodeModifiedUtf8 } from './mutf8';
import { MAX_DEPTH } from './snbt';

export default class NBTStreamReader {
    /**
     * The allocation budget for NBT a peer sent, the 2 MiB Java gives a packet's compound. Pass it
     * to {@link setAllocateLimit} for anything read off the network; data read from disk keeps no
     * budget.
     * @javaSee ByteBufCodecs.COMPOUND_TAG
     */
    public static readonly PEER_ALLOCATION_LIMIT = 2 * 1024 * 1024;

    protected input: BinaryStream;
    protected byteOrder: ByteOrder;

    private useVarint = false;
    private allocateLimit = -1;
    /** How many compounds and lists the read is inside. */
    private depth = 0;

    protected constructor(input: any, byteOrder: ByteOrder) {
        this.input = input;
        this.byteOrder = byteOrder;
    }

    public isUsingVarint(): boolean {
        return this.useVarint;
    }

    public setUseVarint(useVarint: boolean): void {
        this.useVarint = useVarint;
    }

    public setAllocateLimit(allocateLimit: number): void {
        this.allocateLimit = allocateLimit;
    }

    protected readByteValue(): ByteVal {
        this.expectInput(1, NbtErrors.ExpectedByte);
        return new ByteVal(this.input.readByte());
    }

    protected readStringValue(): StringVal {
        // The bytes are charged below; this is the string object, which an empty one costs too.
        this.alterAllocationLimit(Allocation.STRING);
        const length: number = this.useVarint ? this.input.readUnsignedVarInt() : this.readStringLength();
        this.expectInput(length, NbtErrors.ExpectedString);

        const data: Buffer = this.input.read(length);

        // Java's NBT strings are modified UTF-8; Bedrock's are standard UTF-8.
        return new StringVal(
            this.byteOrder === ByteOrder.BIG_ENDIAN ? decodeModifiedUtf8(data) : data.toString('utf8')
        );
    }

    protected readShortValue(): ShortVal {
        this.expectInput(2, NbtErrors.ExpectedShort);

        if (this.byteOrder === ByteOrder.LITTLE_ENDIAN) {
            return new ShortVal(this.input.readShortLE());
        }

        return new ShortVal(this.input.readShort());
    }

    /** The unsigned counterpart of {@link readShortValue}, for string byte counts only. */
    private readStringLength(): number {
        this.expectInput(2, NbtErrors.ExpectedStringLength);

        if (this.byteOrder === ByteOrder.LITTLE_ENDIAN) {
            return this.input.readUnsignedShortLE();
        }

        return this.input.readUnsignedShort();
    }

    protected readIntValue(): NumberVal {
        if (this.useVarint) {
            return new NumberVal(this.input.readVarInt());
        }

        this.expectInput(4, NbtErrors.ExpectedInt);

        if (this.byteOrder === ByteOrder.LITTLE_ENDIAN) {
            return new NumberVal(this.input.readIntLE());
        }

        return new NumberVal(this.input.readInt());
    }

    protected readLongValue(): LongVal {
        if (this.useVarint) {
            return new LongVal(this.input.readVarLong());
        }

        this.expectInput(8, NbtErrors.ExpectedLong);

        if (this.byteOrder === ByteOrder.LITTLE_ENDIAN) {
            return new LongVal(this.input.readLongLE());
        }

        return new LongVal(this.input.readLong());
    }

    protected readFloatValue(): FloatVal {
        this.expectInput(4, NbtErrors.ExpectedLong);

        if (this.byteOrder === ByteOrder.LITTLE_ENDIAN) {
            return new FloatVal(this.input.readFloatLE());
        }

        return new FloatVal(this.input.readFloat());
    }

    protected readDoubleValue(): DoubleVal {
        this.expectInput(8, NbtErrors.ExpectedDouble);

        if (this.byteOrder === ByteOrder.LITTLE_ENDIAN) {
            return new DoubleVal(this.input.readDoubleLE());
        }

        return new DoubleVal(this.input.readDouble());
    }

    protected readByteArrayValue(): Buffer {
        const size = this.readLength(NbtErrors.NegativeByteArrayLength);
        this.expectInput(size, NbtErrors.ExpectedByteArray);
        return this.input.read(size);
    }

    protected readIntArrayValue(): number[] {
        const size = this.readLength(NbtErrors.NegativeIntArrayLength);
        this.expectInput(this.isUsingVarint() ? size : size * 4, NbtErrors.ExpectedIntArray);
        const result: number[] = [];
        for (let i = 0; i < size; i++) {
            result.push(this.readIntValue().getValue());
        }

        return result;
    }

    /**
     * Reads a signed element count and refuses a negative one. Counting backward is not a
     * shape any NBT writer produces, and a negative size used to slip past the bounds and
     * allocation checks below and move the stream's read index backward.
     */
    protected readLength(error: new () => Error): number {
        const length = this.readIntValue().getValue();
        if (length < 0) throw new error();
        return length;
    }

    protected expectInput(remaining: number, error: new () => Error, alterAllocationLimit = true): void {
        if (alterAllocationLimit) {
            this.alterAllocationLimit(remaining);
        }

        // Measured, not read: `readRemaining()` allocates a Buffer view of the whole tail and has
        // to be rewound afterwards, and this runs once per tag in the payload.
        const length = this.input.getBuffer().byteLength - this.input.getReadIndex();
        if (length < remaining) {
            throw new error();
        }
    }

    /**
     * Enters a compound or a list, refusing a {@link MAX_DEPTH}th level below the root as Java
     * does, which also keeps nested lists from overflowing the stack.
     * @javaSee NbtAccounter.pushDepth
     */
    protected pushDepth(): void {
        if (this.depth >= MAX_DEPTH) throw new NbtErrors.NestedTooDeep({ maxDepth: MAX_DEPTH });
        this.depth++;
    }

    /** Leaves the compound or list {@link pushDepth} entered. */
    protected popDepth(): void {
        this.depth--;
    }

    public alterAllocationLimit(remaining: number): void {
        if (this.allocateLimit !== -1) {
            if (this.allocateLimit - remaining < 0) {
                throw new NbtErrors.AllocationLimitReached();
            } else {
                this.allocateLimit -= remaining;
            }
        }
    }
}
