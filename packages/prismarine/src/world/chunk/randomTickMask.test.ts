import BinaryStream from '@jsprismarine/binaryutils';
import { afterEach, describe, expect, it } from 'vitest';

import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import { BlockStateSchema, BlockStateSchemas } from '../../block/state/BlockStateSchema';
import { decodePersistentStorage, encodePersistentStorage } from '../providers/leveldb/PersistentBlockStorage';
import { takesRandomTicks } from '../randomTickSections';
import BlockStorage from './BlockStorage';
import { packIndices, packStorage } from './paletteIndices';
import { RANDOM_TICK_MASK_WORDS, fillPackedRandomTickMask, fillRandomTickMask, markRandomTick } from './randomTickMask';

const SECTION_BLOCKS = 4096;

/** The XZY linear indices a mask marks. */
const marked = (mask: Uint32Array): number[] =>
    Array.from({ length: SECTION_BLOCKS }, (_, index) => index).filter(
        (index) => (mask[index >> 5]! & (1 << (index & 31))) !== 0
    );

/** A repeatable stream of numbers below a bound. */
const numbers = (seed: number): ((bound: number) => number) => {
    let state = seed;
    return (bound) => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return Math.floor((state / 0x1_0000_0000) * bound);
    };
};

/** Every state of a few blocks, so a palette of them can outgrow each index width. */
const statesOf = (names: readonly string[]): number[] =>
    names.flatMap((name) =>
        BlockStateSchemas.get(name)!
            .getAllStates()
            .map((state) => BlockRuntimeIds.get(state))
    );

const wheat = () => BlockRuntimeIds.getByName('minecraft:wheat');
const stone = () => BlockRuntimeIds.getByName('minecraft:stone');
const air = () => BlockRuntimeIds.getByName('minecraft:air');

describe('filling a random tick mask', () => {
    it('marks the same blocks from packed words of every width as from the indices one by one', () => {
        const next = numbers(7);
        for (const bits of [1, 2, 3, 4, 5, 6, 8, 16]) {
            const paletteLength = Math.min(2 ** bits, 300);
            const ticks = Uint8Array.from({ length: paletteLength }, () => (next(3) === 0 ? 1 : 0));
            // Runs up each column, as a real section has them, so words repeat.
            const indices = new Uint16Array(SECTION_BLOCKS);
            for (let index = 0, run = 0, entry = 0; index < SECTION_BLOCKS; index++, run--) {
                if (run === 0) {
                    run = 1 + next(40);
                    entry = next(paletteLength);
                }
                indices[index] = entry;
            }
            const expected = Array.from(indices.keys()).filter((index) => ticks[indices[index]!] === 1);
            const mask = new Uint32Array(RANDOM_TICK_MASK_WORDS).fill(0xffffffff);

            fillPackedRandomTickMask(mask, packIndices(indices, bits), bits, ticks);
            expect({ bits, marked: marked(mask) }).toEqual({ bits, marked: expected });

            mask.fill(0xffffffff);
            fillRandomTickMask(mask, indices, ticks);
            expect({ bits, marked: marked(mask) }).toEqual({ bits, marked: expected });
        }
    });

    it('marks every block of a section that holds one block, or none', () => {
        const mask = new Uint32Array(RANDOM_TICK_MASK_WORDS);

        fillPackedRandomTickMask(mask, new Uint32Array(), 0, Uint8Array.of(1));
        expect(marked(mask)).toHaveLength(SECTION_BLOCKS);

        fillPackedRandomTickMask(mask, new Uint32Array(), 0, Uint8Array.of(0));
        expect(marked(mask)).toEqual([]);
    });

    it('marks and clears one block without touching the 31 that share its word', () => {
        const mask = new Uint32Array(RANDOM_TICK_MASK_WORDS);
        for (const index of [0, 30, 31, 32, 4095]) markRandomTick(mask, index, true);
        markRandomTick(mask, 31, false);
        markRandomTick(mask, 33, false);

        expect(marked(mask)).toEqual([0, 30, 32, 4095]);
    });
});

describe('BlockStorage.getRandomTickMask', () => {
    afterEach(() => BlockStateSchemas.reset());

    /** The mask a storage should hold, worked out from each block it reads back. */
    const plainMask = (storage: BlockStorage): number[] =>
        Array.from({ length: SECTION_BLOCKS }, (_, index) => index).filter((index) =>
            takesRandomTicks(storage.getRuntimeId(index >> 8, index & 15, (index >> 4) & 15))
        );

    /** Crops, logs and stairs: 300 or so states, some of which take random ticks. */
    const pool = (): number[] => {
        const ids = statesOf([
            'minecraft:wheat',
            'minecraft:carrots',
            'minecraft:melon_stem',
            'minecraft:cocoa',
            'minecraft:oak_leaves',
            'minecraft:oak_log',
            'minecraft:oak_stairs',
            'minecraft:trapdoor',
            'minecraft:wooden_door',
            'minecraft:lever',
            'minecraft:stone',
            'minecraft:cobblestone_wall'
        ]).slice(0, 320);
        expect(ids.length).toBeGreaterThan(257);
        expect(new Set(ids.map(takesRandomTicks))).toEqual(new Set([true, false]));
        return ids;
    };

    /** A section of 200 blocks out of the pool, unpacked, as each path that makes a storage gets it. */
    const contents = () => {
        const next = numbers(11);
        const ids = pool().slice(0, 40);
        const palette = [air(), ...ids];
        const blocks = new Uint8Array(SECTION_BLOCKS);
        for (let placed = 0; placed < 200; placed++) blocks[next(SECTION_BLOCKS)] = next(palette.length);
        return { blocks, palette };
    };

    /** One storage from each path the server builds one through. */
    const made: Record<string, () => BlockStorage> = {
        'a new section of air': () => new BlockStorage({}),
        'given indices': () => new BlockStorage(contents()),
        'indices a decoder hands over': () => {
            const { blocks, palette } = contents();
            return BlockStorage.fromOwnedIndices(blocks, palette);
        },
        'a finalized section': () => {
            const storage = new BlockStorage(contents());
            storage.pack();
            return storage;
        },
        'words a generation worker packed': () => {
            const { blocks, palette } = contents();
            return BlockStorage.fromPacked(packStorage(blocks, palette.length, 0), palette);
        },
        'a uniform section shared with others': () => {
            const storage = new BlockStorage({ palette: [wheat()] });
            storage.pack();
            return storage;
        },
        'a uniform section a worker packed': () =>
            BlockStorage.fromPacked(packStorage(new Uint8Array(SECTION_BLOCKS).fill(1), 2, 0), [air(), wheat()]),
        'the network form': () => {
            const stream = new BinaryStream();
            new BlockStorage(contents()).networkSerialize(stream);
            return BlockStorage.networkDeserialize(new BinaryStream(stream.getBuffer()));
        },
        'the disk form': () => {
            const stream = new BinaryStream();
            encodePersistentStorage(new BlockStorage(contents()), stream);
            return decodePersistentStorage(new BinaryStream(stream.getBuffer()));
        }
    };

    it.each(Object.keys(made))('follows every write to %s, packed on the way or not', (path) => {
        for (const packs of [true, false]) {
            const storage = made[path]!();
            const mask = storage.getRandomTickMask();
            expect(marked(mask)).toEqual(plainMask(storage));

            const next = numbers(23);
            const ids = [...pool(), air()];
            for (let write = 1; write <= 1200; write++) {
                storage.setBlock(next(16), next(16), next(16), ids[Math.min(next(ids.length), write)]!);
                if (packs && write % 300 === 0) storage.pack();
                if (write % 100 === 0) expect(marked(mask)).toEqual(plainMask(storage));
            }
            // The palette outgrew a byte, so the indices moved to every wider form on the way.
            expect(storage.getPalette().length).toBeGreaterThan(256);
            expect(storage.getRandomTickMask()).toBe(mask);
        }
    });

    it("leaves the masks of sections that share one uniform section's blocks apart", () => {
        const [first, second] = [new BlockStorage({ palette: [wheat()] }), new BlockStorage({ palette: [wheat()] })];
        for (const storage of [first, second]) storage.pack();
        const untouched = second.getRandomTickMask();
        const changed = first.getRandomTickMask();

        first.setBlock(0, 1, 0, stone());

        expect(marked(changed)).toEqual(plainMask(first));
        expect(marked(changed)).not.toContain(1);
        expect(marked(untouched)).toHaveLength(SECTION_BLOCKS);
    });

    it('fills the same mask again once a plugin registered the block a section holds', () => {
        // Grass with a state of the plugin's own, whose runtime id names nothing until it registers.
        const schema = new BlockStateSchema('minecraft:grass_block', {
            variant: { type: 'int', values: [0, 1], default: 0 }
        });
        BlockStateSchemas.register(schema);
        const variant = BlockRuntimeIds.get(schema.createState({ variant: 1 }));
        BlockStateSchemas.reset();

        const storage = new BlockStorage({});
        storage.setBlock(1, 2, 3, variant);
        const mask = storage.getRandomTickMask();
        expect([storage.hasRandomTicks(), marked(mask)]).toEqual([false, []]);

        BlockStateSchemas.register(schema);

        expect(storage.hasRandomTicks()).toBe(true);
        expect(marked(mask)).toEqual([(1 << 8) | (3 << 4) | 2]);
        expect(storage.getRandomTickMask()).toBe(mask);
    });

    it('counts the first block that takes random ticks in a section that had none, and no other write', () => {
        const storage = new BlockStorage({});
        storage.setBlock(0, 0, 0, stone());
        expect(storage.hasRandomTicks()).toBe(false);
        const before = BlockStorage.randomTickEpoch;

        storage.setBlock(1, 0, 0, BlockRuntimeIds.getByName('minecraft:dirt'));
        expect(BlockStorage.randomTickEpoch).toBe(before);

        storage.setBlock(2, 0, 0, wheat());
        expect(BlockStorage.randomTickEpoch).toBe(before + 1);
        expect(storage.hasRandomTicks()).toBe(true);

        storage.setBlock(3, 0, 0, BlockRuntimeIds.getByName('minecraft:grass_block'));
        storage.setBlock(2, 0, 0, stone());
        expect(BlockStorage.randomTickEpoch).toBe(before + 1);
        // The palette keeps the entry, so the section goes on drawing, as Java's does.
        expect(storage.hasRandomTicks()).toBe(true);
    });
});
