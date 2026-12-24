import BinaryStream from '@jsprismarine/binaryutils';
import { ByteOrder, NBTReader, NBTTagCompound, NBTWriter, Types } from '@jsprismarine/nbt';
import { UNKNOWN_RUNTIME_ID } from '@jsprismarine/protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BlockRuntimeIds } from '../../../block/state/BlockRuntimeIds';
import { BlockStateSchema, BlockStateSchemas } from '../../../block/state/BlockStateSchema';
import { BLOCK_STATE_VERSION, decodePaletteEntry, encodePaletteEntry } from './PersistentPalette';

/** An entry as another program could write it. */
const entryOf = (name: string, version: number, extra?: (entry: NBTTagCompound) => void): Buffer => {
    const entry = new NBTTagCompound();
    entry.addValue('name', new Types.StringVal(name));
    entry.addChild(new NBTTagCompound('states'));
    entry.addValue('version', new Types.NumberVal(version));
    extra?.(entry);
    const stream = new BinaryStream();
    const writer = new NBTWriter(stream, ByteOrder.LITTLE_ENDIAN);
    writer.setUseVarint(false);
    writer.writeCompound(entry);
    return stream.getBuffer();
};

const savedEntry = (runtimeId: number): Buffer => {
    const stream = new BinaryStream();
    encodePaletteEntry(runtimeId, stream);
    return stream.getBuffer();
};

const decode = (entry: Buffer): number => decodePaletteEntry(new BinaryStream(entry));

describe('decodePaletteEntry', () => {
    const stone = BlockRuntimeIds.getByName('minecraft:stone');

    // A reset moves the schema revision, which drops what an earlier test decoded.
    beforeEach(() => BlockStateSchemas.reset());
    afterEach(() => {
        vi.restoreAllMocks();
        BlockStateSchemas.reset();
    });

    it('parses an entry once, however often a world repeats it', () => {
        const sideways = BlockRuntimeIds.tryGetByState('minecraft:oak_log', { pillar_axis: 'x' });
        if (sideways === null) throw new Error('Missing test state');
        const entries = [stone, sideways, stone, sideways, stone];
        const stream = new BinaryStream(Buffer.concat(entries.map(savedEntry)));
        const parse = vi.spyOn(NBTReader.prototype, 'parse');

        expect(entries.map(() => decodePaletteEntry(stream))).toStrictEqual(entries);
        expect(stream.feof()).toBe(true);
        expect(parse).toHaveBeenCalledTimes(2);
    });

    it('resolves a block registered after its entry was first read', () => {
        const entry = entryOf('test:late', BLOCK_STATE_VERSION);
        expect(decode(entry)).toBe(UNKNOWN_RUNTIME_ID);
        expect(decode(entry)).toBe(UNKNOWN_RUNTIME_ID);

        BlockStateSchemas.register(new BlockStateSchema('test:late'));

        expect(decode(entry)).toBe(BlockRuntimeIds.getByName('test:late'));
    });

    it('tells two entries apart that differ in one byte only', () => {
        expect(decode(entryOf('minecraft:stone', 1))).toBe(stone);
        expect(decode(entryOf('minecraft:stonf', 1))).toBe(UNKNOWN_RUNTIME_ID);
        expect(decode(entryOf('minecraft:stone', 2))).toBe(stone);
    });

    it('reads an entry with a tag no block state has, and what follows it', () => {
        const odd = entryOf('minecraft:stone', 1, (entry) => entry.addValue('extra', Buffer.from([1, 2, 3])));
        const dirt = BlockRuntimeIds.getByName('minecraft:dirt');
        const stream = new BinaryStream(Buffer.concat([odd, savedEntry(dirt), odd]));

        expect([stream, stream, stream].map(decodePaletteEntry)).toStrictEqual([stone, dirt, stone]);
        expect(stream.feof()).toBe(true);
    });

    it('refuses an entry broken off at any byte, before and after reading it whole', () => {
        const entry = savedEntry(stone);
        const refuseEveryPrefix = (): void => {
            for (let length = 0; length < entry.length; length++) {
                expect(() => decode(entry.subarray(0, length))).toThrow();
            }
        };

        refuseEveryPrefix();
        expect(decode(entry)).toBe(stone);
        refuseEveryPrefix();
    });
});
