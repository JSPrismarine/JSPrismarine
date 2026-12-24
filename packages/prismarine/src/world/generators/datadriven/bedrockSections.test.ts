import { describe, expect, it } from 'vitest';

import type { PackedStorage } from '../../chunk/paletteIndices';
import { packedStorageBuffers, paletteIndexAt } from '../../chunk/paletteIndices';
import { packStorage } from '../../chunk/packStorage.test-utils';
import type { BedrockSectionsInput } from './bedrockSections';
import { BLOCKS_PER_SECTION, buildBedrockSections, isBedrockSections, isBedrockSectionsInput } from './bedrockSections';

/**
 * The block pass exactly as `DataDrivenGenerator.buildSubChunks` ran it on the server thread
 * before it moved, reduced to plain arrays. Kept as the reference the moved function is held to.
 */
const reference = (input: BedrockSectionsInput) => {
    const { slots, columnTops, runtimeIds, waterSlots, air, minY, height } = input;
    let top = minY - 1;
    for (let column = 0; column < 256; column++) {
        if (columnTops[column]! > top) top = columnTops[column]!;
    }

    const out: { section: number; blocks: number[]; palette: number[]; water?: number[] }[] = [];
    const localSlots = new Int32Array(runtimeIds.length);
    for (let section = minY >> 4; section <= top >> 4; section++) {
        const sectionMinY = section * 16;
        const blocks = new Uint16Array(4096);
        let waterBlocks: Uint16Array | undefined;
        const sectionPalette = [air];
        const byRuntimeId = new Map<number, number>([[air, 0]]);
        localSlots.fill(-1);
        for (let localX = 0; localX < 16; localX++) {
            for (let localZ = 0; localZ < 16; localZ++) {
                const column = localX * 16 + localZ;
                const columnBase = column * height - minY;
                const target = (localX << 8) | (localZ << 4);
                const columnTop = Math.min(columnTops[column]!, sectionMinY + 15);
                for (let y = sectionMinY; y <= columnTop; y++) {
                    const slot = slots[columnBase + y]!;
                    let local = localSlots[slot]!;
                    if (local < 0) {
                        const runtimeId = runtimeIds[slot]!;
                        local = byRuntimeId.get(runtimeId) ?? sectionPalette.push(runtimeId) - 1;
                        byRuntimeId.set(runtimeId, local);
                        localSlots[slot] = local;
                    }
                    blocks[target | (y & 0xf)] = local;
                    if (waterSlots[slot] === 1) {
                        waterBlocks ??= new Uint16Array(4096);
                        waterBlocks[target | (y & 0xf)] = 1;
                    }
                }
            }
        }
        if (sectionPalette.length === 1) continue;
        out.push({
            section,
            blocks: [...blocks],
            palette: sectionPalette,
            ...(waterBlocks === undefined ? {} : { water: [...waterBlocks] })
        });
    }
    return out;
};

/** A small deterministic generator, so every run builds the same chunks. */
const lcg = (seed: number) => {
    let state = seed >>> 0;
    return (bound: number): number => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state % bound;
    };
};

const AIR = 0;

/**
 * A synthetic chunk: a palette whose slots include air, duplicates that share a runtime id, and
 * waterlogged states, filled to varying column heights.
 */
const chunk = (seed: number, minY = -64, height = 384): BedrockSectionsInput => {
    const next = lcg(seed);
    const paletteSize = 4 + next(40);
    const runtimeIds = new Int32Array(paletteSize);
    const waterSlots = new Uint8Array(paletteSize);
    for (let slot = 0; slot < paletteSize; slot++) {
        // Slot 0 and roughly one in eight others are air; the rest draw from a small id range so
        // two slots often share a runtime id.
        runtimeIds[slot] = slot === 0 || next(8) === 0 ? AIR : 100 + next(12);
        waterSlots[slot] = next(6) === 0 ? 1 : 0;
    }

    const slots = new Uint16Array(256 * height);
    const columnTops = new Int32Array(256);
    for (let column = 0; column < 256; column++) {
        // Some columns are empty, the rest stop anywhere in the chunk.
        const top = next(10) === 0 ? minY - 1 : minY + next(height);
        columnTops[column] = top;
        for (let y = minY; y <= top; y++) slots[column * height + (y - minY)] = next(paletteSize);
    }

    return { kind: 'bedrock-sections', slots, columnTops, runtimeIds, waterSlots, air: AIR, minY, height };
};

/** The region slots {@link sectionOf} builds from: air, three blocks, and a waterlogged one of each kind. */
const SLOTS = { air: 0, stone: 1, dirt: 2, gravel: 3, wetFence: 4, wetAir: 5, moreStone: 6 } as const;

/** One section whose block at each position a function names, filled to its top or to a column height. */
const sectionOf = (
    slotAt: (x: number, y: number, z: number) => keyof typeof SLOTS,
    columnTop: (x: number, z: number) => number = () => 15
): BedrockSectionsInput => {
    const slots = new Uint16Array(BLOCKS_PER_SECTION);
    const columnTops = new Int32Array(256);
    for (let column = 0; column < 256; column++) {
        const top = columnTop(column >> 4, column & 15);
        columnTops[column] = top;
        for (let y = 0; y <= top; y++) slots[column * 16 + y] = SLOTS[slotAt(column >> 4, y, column & 15)];
    }
    return {
        kind: 'bedrock-sections',
        slots,
        columnTops,
        runtimeIds: Int32Array.of(AIR, 101, 102, 103, 104, AIR, 101),
        waterSlots: Uint8Array.of(0, 0, 0, 0, 1, 1, 0),
        air: AIR,
        minY: 0,
        height: 16
    };
};

/** What the packer that walks plain indices makes of the reference's sections. */
const packedReference = (input: BedrockSectionsInput): ReturnType<typeof buildBedrockSections> =>
    reference(input).map(({ section, blocks, palette, water }) => ({
        section,
        blocks: packStorage(blocks, palette.length, 0),
        palette: Int32Array.from(palette),
        ...(water === undefined ? {} : { water: packStorage(water, 2, 0) })
    }));

/** How many buffers each section's layers are kept in: one where the network reads the persistent words. */
const bufferCounts = (sections: ReturnType<typeof buildBedrockSections>) =>
    sections.map(({ blocks, water }) => [
        packedStorageBuffers(blocks).length,
        water === undefined ? 0 : packedStorageBuffers(water).length
    ]);

/** A packed storage's indices, read back one by one. */
const indicesOf = ({ words, bitsPerBlock }: PackedStorage): number[] =>
    Array.from({ length: BLOCKS_PER_SECTION }, (_, index) => paletteIndexAt(words, bitsPerBlock, index));

const plain = (sections: ReturnType<typeof buildBedrockSections>) =>
    sections.map(({ section, blocks, palette, water }) => ({
        section,
        blocks: indicesOf(blocks),
        palette: [...palette],
        ...(water === undefined ? {} : { water: indicesOf(water) })
    }));

describe('the block pass', () => {
    it('builds exactly the sections the server-thread pass built, over many synthetic chunks', () => {
        for (let seed = 1; seed <= 40; seed++) {
            const input = chunk(seed);
            const sections = buildBedrockSections(input);
            expect(plain(sections), `seed ${seed}`).toEqual(reference(input));
            expect(sections, `seed ${seed}`).toEqual(packedReference(input));
        }
    });

    it('agrees in a dimension with a different floor and height', () => {
        for (let seed = 1; seed <= 10; seed++) {
            const input = chunk(seed, 0, 256);
            expect(plain(buildBedrockSections(input)), `seed ${seed}`).toEqual(reference(input));
        }
    });

    it.each<[string, BedrockSectionsInput]>([
        ['one block throughout', sectionOf(() => 'stone')],
        ['one block under two slots', sectionOf((x) => (x % 2 === 0 ? 'stone' : 'moreStone'))],
        ['no air', sectionOf((x, y) => (y < 4 ? 'stone' : x < 3 ? 'dirt' : 'gravel'))],
        ['air first', sectionOf((x, y) => (x === 0 && y < 3 ? 'air' : y < 9 ? 'stone' : 'dirt'))],
        ['air between its blocks', sectionOf((x) => (x < 3 ? 'stone' : x < 5 ? 'air' : 'dirt'))],
        ['air last', sectionOf((x) => (x < 3 ? 'stone' : x < 15 ? 'dirt' : 'air'))],
        [
            'open sky over its first column',
            sectionOf(
                () => 'stone',
                (x, z) => (x + z === 0 ? 7 : 15)
            )
        ],
        [
            'an empty first column',
            sectionOf(
                () => 'dirt',
                (x, z) => (x + z === 0 ? -1 : 15)
            )
        ],
        [
            'open sky over its last column',
            sectionOf(
                (x) => (x < 9 ? 'stone' : 'gravel'),
                (x, z) => (x + z === 30 ? 2 : 15)
            )
        ],
        ['a waterlogged block first', sectionOf((x) => (x === 0 ? 'wetFence' : 'stone'))],
        ['a waterlogged block later', sectionOf((x) => (x === 9 ? 'wetFence' : 'stone'))],
        ['waterlogged blocks throughout', sectionOf(() => 'wetFence')],
        [
            'waterlogged blocks up to open sky',
            sectionOf(
                () => 'wetFence',
                () => 9
            )
        ],
        ['water beside its block', sectionOf((x) => (x === 0 ? 'wetAir' : 'stone'))]
    ])('packs a section of %s as the plain packer does', (_, input) => {
        const sections = buildBedrockSections(input);

        expect(sections).toEqual(packedReference(input));
        expect(bufferCounts(sections)).toEqual(bufferCounts(packedReference(input)));
    });

    it('packs sections of every width as the plain packer does', () => {
        const widths = new Set<number>();
        for (const kinds of [2, 3, 4, 5, 8, 9, 16, 17, 32, 33, 64, 65, 256, 257, 400]) {
            // Each block of a run of `kinds`, some columns short of the section's top.
            const slots = Uint16Array.from({ length: BLOCKS_PER_SECTION }, (_, cell) => cell % kinds);
            for (const columnTops of [
                new Int32Array(256).fill(15),
                Int32Array.from({ length: 256 }, (_, c) => c % 17)
            ]) {
                const input: BedrockSectionsInput = {
                    kind: 'bedrock-sections',
                    slots,
                    columnTops: columnTops.map((top) => Math.min(top, 15)),
                    // No block is air in every other chunk, so the network's palette is one shorter.
                    runtimeIds: Int32Array.from({ length: kinds }, (_, slot) => slot + (kinds % 2)),
                    waterSlots: new Uint8Array(kinds),
                    air: AIR,
                    minY: 0,
                    height: 16
                };

                const sections = buildBedrockSections(input);

                expect(sections, `${kinds} kinds`).toEqual(packedReference(input));
                for (const { blocks } of sections) widths.add(blocks.bitsPerBlock).add(blocks.network.bitsPerBlock);
            }
        }
        expect([...widths].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 8, 16]);
    });

    it('leaves out sections that hold only air, including slots that translate to air', () => {
        const input = chunk(7);
        const allAir = { ...input, runtimeIds: new Int32Array(input.runtimeIds.length) };

        expect(buildBedrockSections(allAir)).toEqual([]);
        expect(reference(allAir)).toEqual([]);
    });

    it('arrives intact after crossing to another thread', () => {
        const sections = buildBedrockSections(chunk(3));
        // A worker posts the result through the structured clone algorithm.
        const crossed: unknown = structuredClone(sections);

        if (!isBedrockSections(crossed)) throw new Error('the sections did not survive the crossing');
        expect(plain(crossed)).toEqual(plain(sections));
        expect(isBedrockSectionsInput(structuredClone(chunk(3)))).toBe(true);
    });

    it('refuses shapes it was not built to read', () => {
        // Unpacked indices, as the pass handed over before it packed its sections.
        expect(
            isBedrockSections([{ section: 0, blocks: new Uint16Array(BLOCKS_PER_SECTION), palette: new Int32Array(1) }])
        ).toBe(false);
        expect(isBedrockSections([{ section: 0, blocks: new Uint16Array(BLOCKS_PER_SECTION) }])).toBe(false);
        expect(isBedrockSectionsInput({ kind: 'bedrock-sections' })).toBe(false);
    });
});
