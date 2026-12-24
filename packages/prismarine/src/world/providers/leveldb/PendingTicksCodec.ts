/**
 * A chunk's `PendingTicks` record (key tag 0x33): the scheduled ticks it was saved with.
 *
 * Bedrock writes one little endian NBT compound: `currentTick`, the world's tick when it saved,
 * and `tickList`, one compound per tick holding the block state it fires for (`{name, states,
 * version}`, the palette form), the absolute tick it is due on as `time`, and its world `x`, `y`
 * and `z`. Read from a world protocol 2193's pinned Bedrock Dedicated Server saved with lava still spreading.
 */
import BinaryStream from '@jsprismarine/binaryutils';
import { ByteOrder, NBTDefinitions, NBTReader, NBTTagCompound } from '@jsprismarine/nbt';

import { paletteEntryBytes } from './PersistentPalette';

/** One saved tick. */
export interface SavedPendingTick {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** The block state name the tick fires for, such as `minecraft:flowing_water`. */
    readonly name: string;
    /** The absolute game tick it is due on, in the clock `currentTick` reads. */
    readonly time: bigint;
}

/** A decoded `PendingTicks` record. */
export interface SavedPendingTicks {
    readonly currentTick: number;
    readonly ticks: readonly SavedPendingTick[];
}

/** A tick to write, with the runtime id of the block it fires for. */
export interface PendingTickToSave {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly runtimeId: number;
    /** The absolute game tick it is due on. */
    readonly time: number;
}

const Tag = NBTDefinitions.NBTDefinitions;

/** A tag's type and name, as they stand in front of its value. */
const tagHeader = (type: number, name: string): Buffer =>
    Buffer.concat([Buffer.from([type, name.length, 0]), Buffer.from(name)]);

const ROOT = tagHeader(Tag.TAG_COMPOUND, '');
const CURRENT_TICK = tagHeader(Tag.TAG_INT, 'currentTick');
const TICK_LIST = tagHeader(Tag.TAG_LIST, 'tickList');
const BLOCK_STATE = tagHeader(Tag.TAG_COMPOUND, 'blockState');
const TIME = tagHeader(Tag.TAG_LONG, 'time');
const X = tagHeader(Tag.TAG_INT, 'x');
const Y = tagHeader(Tag.TAG_INT, 'y');
const Z = tagHeader(Tag.TAG_INT, 'z');

/** What one saved tick takes beside its block state: the tag headers, the tick, the position and the end tag. */
const TICK_FIELD_BYTES = [BLOCK_STATE, TIME, X, Y, Z].reduce((bytes, tag) => bytes + tag.byteLength, 8 + 3 * 4 + 1);

/**
 * Encodes a chunk's pending ticks, or returns null when it has none, which a writer deletes the
 * record for rather than storing an empty list.
 *
 * Writes the tags itself rather than building a compound per tick: a chunk beside an ocean is
 * saved with hundreds of ticks, all of a few block states whose bytes are kept already.
 *
 * @throws When a tick's block has no registered state, which would leave the record unreadable.
 */
export const encodePendingTicks = (currentTick: number, ticks: readonly PendingTickToSave[]): Buffer | null => {
    const [first] = ticks;
    if (first === undefined) return null;

    // Nearly every tick is a fluid's, so the first block state stands for the size of the rest.
    const tickBytes = TICK_FIELD_BYTES + paletteEntryBytes(first.runtimeId).byteLength;
    const stream = new BinaryStream(undefined, 0, 64 + ticks.length * tickBytes);
    stream.write(ROOT);
    stream.write(CURRENT_TICK);
    stream.writeIntLE(currentTick);
    stream.write(TICK_LIST);
    stream.writeByte(Tag.TAG_COMPOUND);
    stream.writeIntLE(ticks.length);
    for (const { runtimeId, time, x, y, z } of ticks) {
        // The palette form is a root compound; here the same fields stand under a name.
        stream.write(BLOCK_STATE);
        stream.write(paletteEntryBytes(runtimeId).subarray(ROOT.byteLength));
        stream.write(TIME);
        stream.writeLongLE(BigInt(time));
        stream.write(X);
        stream.writeIntLE(x);
        stream.write(Y);
        stream.writeIntLE(y);
        stream.write(Z);
        stream.writeIntLE(z);
        stream.writeByte(Tag.TAG_END);
    }
    stream.writeByte(Tag.TAG_END);
    return stream.getBuffer();
};

/**
 * Decodes a `PendingTicks` record. An entry missing a field is skipped rather than failing the
 * chunk, as a malformed block entity is.
 */
export const decodePendingTicks = (value: Buffer): SavedPendingTicks => {
    const reader = new NBTReader(new BinaryStream(value), ByteOrder.LITTLE_ENDIAN);
    reader.setUseVarint(false);
    const root = reader.parse();

    const ticks: SavedPendingTick[] = [];
    for (const entry of root.getList('tickList', false) ?? []) {
        if (!(entry instanceof NBTTagCompound)) continue;
        const name = entry.getCompound('blockState', false)?.getString('name', '') ?? '';
        if (name === '' || !entry.has('time') || !entry.has('x') || !entry.has('y') || !entry.has('z')) continue;
        ticks.push({
            x: entry.getNumber('x', 0),
            y: entry.getNumber('y', 0),
            z: entry.getNumber('z', 0),
            name,
            time: entry.getLong('time', 0n)
        });
    }

    return { currentTick: root.getNumber('currentTick', 0), ticks };
};
