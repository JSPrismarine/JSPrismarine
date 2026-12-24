import type { RandomTickMask } from '@jsprismarine/engine-systems';
import { describe, expect, it, vi } from 'vitest';

import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import { BlockStateSchemas } from '../block/state/BlockStateSchema';
import BlockStorage from './chunk/BlockStorage';
import Chunk from './chunk/Chunk';
import SubChunk from './chunk/SubChunk';
import { takesRandomTicks } from './randomTickSections';

const idOf = (name: string, states?: Record<string, string | number>): number => {
    const runtimeId = BlockRuntimeIds.tryGetByState(name, states);
    expect(runtimeId).not.toBeNull();
    return runtimeId!;
};

/** A storage that records how many times something read a block rather than the palette. */
class CountingStorage extends BlockStorage {
    public blockReads = 0;

    public constructor() {
        super({});
    }

    public override getRuntimeId(bx: number, by: number, bz: number): number {
        this.blockReads += 1;
        return super.getRuntimeId(bx, by, bz);
    }

    public override getRandomTickMask(): RandomTickMask {
        this.blockReads += 4096;
        return super.getRandomTickMask();
    }
}

/** A sub chunk with one block written into the layer given, the rest air. */
const sectionHolding = (name: string, states?: Record<string, string | number>, layer = 0): SubChunk => {
    const section = new SubChunk();
    section.setBlock(1, 2, 3, idOf(name, states), layer);
    return section;
};

/** The linear indices of the blocks a section's mask marks, or undefined for a section that is skipped. */
const tickingBlocks = (section: SubChunk): number[] | undefined => {
    const mask = section.getRandomTickMask();
    if (mask === undefined) return undefined;
    return Array.from({ length: 4096 }, (_, index) => index).filter((index) => mask.has(index));
};

/** The lowest y of each section a chunk's random ticks draw from. */
const sectionsOf = (chunk: Chunk): number[] =>
    chunk.getRandomTickSections().corners.filter((_corner, at) => at % 3 === 1);

describe('takesRandomTicks', () => {
    it("answers the mapping table, which is Java's `BlockState.isRandomlyTicking`", () => {
        expect(takesRandomTicks(idOf('minecraft:wheat'))).toBe(true);
        expect(takesRandomTicks(idOf('minecraft:stone'))).toBe(false);
        expect(takesRandomTicks(idOf('minecraft:air'))).toBe(false);
    });

    it('answers per state, so a crop stops ticking once it is grown', () => {
        expect(takesRandomTicks(idOf('minecraft:wheat', { growth: 3 }))).toBe(true);
        expect(takesRandomTicks(idOf('minecraft:wheat', { growth: 7 }))).toBe(false);
    });

    it('keeps Bedrock eligibility for states whose Java spellings differ', () => {
        for (const growth of [0, 1, 3, 5]) {
            expect(takesRandomTicks(idOf('minecraft:pitcher_crop', { growth, upper_block_bit: 0 }))).toBe(true);
        }
        expect(takesRandomTicks(idOf('minecraft:cocoa', { age: 2, direction: 2 }))).toBe(false);
        expect(takesRandomTicks(idOf('minecraft:melon_stem', { facing_direction: 2, growth: 7 }))).toBe(false);
    });

    it('answers false for an id no registered block produces, rather than throwing', () => {
        expect(takesRandomTicks(0x7f_ff_ff_ff)).toBe(false);
    });
});

describe('SubChunk.getRandomTickMask', () => {
    it('skips a section of solid stone, which is the one an empty test kept', () => {
        const section = new SubChunk();
        for (let y = 0; y < 16; y++) section.setBlock(0, y, 0, idOf('minecraft:stone'), 0);

        expect(section.isEmpty()).toBe(false);
        expect(section.getRandomTickMask()).toBeUndefined();
    });

    it('skips an empty section', () => {
        expect(new SubChunk().getRandomTickMask()).toBeUndefined();
    });

    it('draws for a section holding one randomly ticking block among four thousand', () => {
        const section = new SubChunk();
        for (let y = 0; y < 16; y++) section.setBlock(0, y, 0, idOf('minecraft:stone'), 0);
        section.setBlock(5, 6, 7, idOf('minecraft:wheat'), 0);

        expect(tickingBlocks(section)).toEqual([(5 << 8) | (7 << 4) | 6]);
    });

    it('counts the second block layer, where a waterlogged position keeps its fluid, and ticks none of its blocks', () => {
        expect(tickingBlocks(sectionHolding('minecraft:wheat', undefined, 1))).toEqual([]);
        // A sub chunk built from its layers can lack the first one.
        const liquidOnly = new BlockStorage({});
        liquidOnly.setBlock(1, 2, 3, idOf('minecraft:wheat'));
        expect(tickingBlocks(new SubChunk(new Map([[1, liquidOnly]])))).toEqual([]);
    });

    it('keeps drawing for a palette entry whose last block was replaced', () => {
        // Java counts a section's ticking blocks and stops drawing with the last one. The palette
        // keeps the entry, so the section still draws here, and the draws land on blocks that take
        // no tick and are discarded.
        const section = sectionHolding('minecraft:wheat');
        section.setBlock(1, 2, 3, idOf('minecraft:stone'), 0);

        expect(section.getBlock(1, 2, 3).name).toBe('minecraft:stone');
        expect(tickingBlocks(section)).toEqual([]);
    });

    it('reads the palette rather than the 4096 blocks', () => {
        const storage = new CountingStorage();
        storage.setBlock(1, 2, 3, idOf('minecraft:stone'));

        expect(new SubChunk(new Map([[0, storage]])).getRandomTickMask()).toBeUndefined();
        expect(storage.blockReads).toBe(0);
    });
});

describe('chunk random-tick section cache', () => {
    it('reuses its section list until a stored section changes', () => {
        const section = new SubChunk();
        section.setBlock(1, 2, 3, idOf('minecraft:stone'), 0);
        const chunk = new Chunk(2, -1, new Map([[3, section]]));

        const stoneSections = chunk.getRandomTickSections();
        expect(stoneSections).toHaveLength(0);
        expect(chunk.getRandomTickSections()).toBe(stoneSections);

        section.setBlock(1, 2, 3, idOf('minecraft:wheat'), 0);
        const cropSections = chunk.getRandomTickSections();
        expect(cropSections.corners).toEqual([32, 48, -16]);
        expect(cropSections.words[0]).toBe(section.getRandomTickMask()?.words);
        expect(cropSections.slots).toEqual([section.getRandomTickMask()?.slot]);
        expect(chunk.getRandomTickSections()).toBe(cropSections);
    });

    it('invalidates when a caller writes through the live block storage', () => {
        const storage = new BlockStorage({});
        const chunk = new Chunk(0, 0, new Map([[0, new SubChunk(new Map([[0, storage]]))]]));
        expect(sectionsOf(chunk)).toEqual([]);

        storage.setBlock(1, 2, 3, idOf('minecraft:wheat'));

        expect(sectionsOf(chunk)).toEqual([0]);
    });

    it('sees a block that ticks reach a sub chunk through another chunk that holds it', () => {
        const section = sectionHolding('minecraft:stone');
        const first = new Chunk(0, 0, new Map([[2, section]]));
        const second = new Chunk(1, 0, new Map([[2, section]]));
        expect([sectionsOf(first), sectionsOf(second)]).toEqual([[], []]);

        second.setBlockRuntimeId(1, 34, 3, idOf('minecraft:wheat'));

        expect([sectionsOf(first), sectionsOf(second)]).toEqual([[32], [32]]);
    });

    it('asks again once a plugin changed what a block is', () => {
        const chunk = new Chunk(0, 0, new Map([[0, sectionHolding('minecraft:stone')]]));
        const before = chunk.getRandomTickSections();

        BlockStateSchemas.reset();

        expect(chunk.getRandomTickSections()).not.toBe(before);
        expect(sectionsOf(chunk)).toEqual([]);
    });
});

describe('Chunk.getRandomTickSections', () => {
    it('answers the same list, asking no section, until one gets its first block that ticks', () => {
        const chunk = new Chunk(0, 0);
        chunk.setBlockRuntimeId(1, 5, 1, idOf('minecraft:stone'));
        const other = new Chunk(1, 0);
        other.setBlockRuntimeId(1, 5, 1, idOf('minecraft:stone'));
        const before = chunk.getRandomTickSections();
        expect([before.length, other.getRandomTickSections().length]).toEqual([0, 0]);
        const asked = vi.spyOn(SubChunk.prototype, 'getRandomTickMask');

        chunk.setBlockRuntimeId(1, 6, 1, idOf('minecraft:stone'));
        other.setBlockRuntimeId(2, 5, 2, idOf('minecraft:wheat'));
        expect(chunk.getRandomTickSections()).toBe(before);
        expect(asked).not.toHaveBeenCalled();
        expect(sectionsOf(other)).toEqual([0]);

        chunk.setBlockRuntimeId(2, 5, 2, idOf('minecraft:wheat'));
        const ticking = chunk.getRandomTickSections();
        expect(sectionsOf(chunk)).toEqual([0]);

        chunk.setBlockRuntimeId(3, 5, 3, idOf('minecraft:wheat'));
        chunk.setBlockRuntimeId(2, 5, 2, idOf('minecraft:stone'));
        expect(chunk.getRandomTickSections()).toBe(ticking);
        asked.mockRestore();
    });
});
