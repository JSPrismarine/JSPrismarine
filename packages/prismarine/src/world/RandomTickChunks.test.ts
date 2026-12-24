import { afterEach, describe, expect, it, vi } from 'vitest';

import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import { BlockStateSchemas } from '../block/state/BlockStateSchema';
import { randomTickRows } from '../testing/randomTickChunks.test-utils';
import type { RandomTickRow } from '../testing/randomTickChunks.test-utils';
import BlockStorage from './chunk/BlockStorage';
import Chunk from './chunk/Chunk';
import { ChunkBiomes } from './chunk/ChunkBiomes';
import { Dimensions } from './DimensionType';
import { RandomTickChunkList } from './RandomTickChunks';
import { takesRandomTicks } from './randomTickSections';

const stone = () => BlockRuntimeIds.getByName('minecraft:stone');
const wheat = () => BlockRuntimeIds.getByName('minecraft:wheat');

/** A chunk with stone in one section and a crop in the one above. */
const field = (x: number, z = 0): Chunk => {
    const chunk = new Chunk(x, z);
    chunk.setBlockRuntimeId(1, 5, 1, stone());
    chunk.setBlockRuntimeId(1, 20, 1, wheat());
    return chunk;
};

/** Four fields in a row, the list over them and the light the list asks about. */
const scene = () => {
    const chunks = [0, 1, 2, 3].map((x) => field(x));
    const unlit = new Set<number>();
    /** The x of each chunk asked for its light, in order. */
    const asked: number[] = [];
    let revision = 0;
    const systems = {
        isLightReady: (x: number) => {
            asked.push(x);
            return !unlit.has(x);
        },
        getLightReadyRevision: () => revision
    };
    /** The x of each chunk whose biomes are too warm for ice. */
    const warm = new Set<number>();
    /** The x of each chunk whose biomes the list asked about, which it does as it looks through one. */
    const listings: number[] = [];
    const list = new RandomTickChunkList((chunk) => {
        listings.push(chunk.getX());
        return !warm.has(chunk.getX());
    });

    return {
        chunks,
        systems,
        asked,
        unlit,
        warm,
        listings,
        list,
        visited: (simulated: readonly Chunk[]) => randomTickRows(list.update(simulated, systems)),
        /** Takes a chunk's light away, as a neighbor that loads does. */
        darken: (x: number): void => {
            unlit.add(x);
            revision++;
        },
        /** Finishes a chunk's light, which the systems answer only when they are asked. */
        light: (x: number): void => void unlit.delete(x)
    };
};

/** The rows a list should have, worked out from every palette entry of every section. */
const plainRows = (simulated: readonly Chunk[], unlit: ReadonlySet<number>): RandomTickRow[] =>
    simulated
        .filter((chunk) => !unlit.has(chunk.getX()))
        .map((chunk) => [
            chunk.getX(),
            chunk.getZ(),
            ...Array.from(chunk.getSubChunkEntries())
                .filter(([, section]) =>
                    section.getStorages().some((storage) => storage.getPalette().some(takesRandomTicks))
                )
                .map(([y]) => y * 16)
        ]);

describe('RandomTickChunkList', () => {
    afterEach(() => vi.restoreAllMocks());

    it('lists the simulated chunks in order, with the sections that take random ticks', () => {
        const { chunks, visited } = scene();

        expect(visited([chunks[2]!, chunks[0]!])).toEqual([
            [2, 0, 16],
            [0, 0, 16]
        ]);
    });

    it('hands out the same list, and asks no chunk, while nothing it was made from changes', () => {
        const { chunks, list, systems, asked } = scene();
        const first = list.update(chunks, systems);
        const sections = vi.spyOn(Chunk.prototype, 'getRandomTickSections');
        asked.length = 0;

        // Writes that leave every section ticking or not as it was, as nearly all do.
        chunks[1]!.setBlockRuntimeId(2, 5, 2, stone());
        chunks[1]!.setBlockRuntimeId(2, 21, 2, wheat());
        chunks[1]!.setBlockRuntimeId(1, 20, 1, stone());

        expect(list.update(chunks, systems)).toBe(first);
        expect(sections).not.toHaveBeenCalled();
        expect(asked).toEqual([]);
    });

    it('lets go of its chunks once none is simulated', () => {
        const { list, systems, chunks, unlit } = scene();
        unlit.add(2);
        list.update(chunks, systems);

        expect(randomTickRows(list.update([], systems))).toEqual([]);
        expect([list['chunks'], list['waiting']]).toEqual([[], []]);
    });

    it.each<[string, RandomTickRow, (chunk: Chunk) => void]>([
        ['a block', [1, 0, 0, 16], (chunk) => chunk.setBlockRuntimeId(3, 5, 3, wheat())],
        ['a restored block', [1, 0, 0, 16], (chunk) => chunk.restoreBlockRuntimeId(3, 5, 3, wheat())],
        ['a filled column', [1, 0, 0, 16], (chunk) => chunk.fillColumn(3, 3, 5, 7, wheat())],
        ['one in a new second layer', [1, 0, 0, 16], (chunk) => chunk.setBlockRuntimeId(3, 5, 3, wheat(), 1)],
        ['one in a section made for it', [1, 0, 16, 48], (chunk) => chunk.setBlockRuntimeId(3, 50, 3, wheat())]
    ])('adds the section whose first ticking block is %s', (_path, row, write) => {
        const { chunks, visited, listings } = scene();
        expect(visited(chunks)[1]).toEqual([1, 0, 16]);
        listings.length = 0;

        write(chunks[1]!);

        expect(visited(chunks)).toEqual([[0, 0, 16], row, [2, 0, 16], [3, 0, 16]]);
        // The chunks with nothing new stay where they are in the list.
        expect(listings).toEqual([1]);
    });

    it('leaves a chunk out until its light is done, and asks only the ones it left out', () => {
        const { chunks, visited, asked, darken, light } = scene();
        darken(1);
        darken(2);
        expect(visited(chunks)).toEqual([
            [0, 0, 16],
            [3, 0, 16]
        ]);

        asked.length = 0;
        expect(visited(chunks)).toHaveLength(2);
        expect(asked).toEqual([1, 2]);

        light(2);
        expect(visited(chunks)).toEqual([
            [0, 0, 16],
            [2, 0, 16],
            [3, 0, 16]
        ]);
        light(1);
        expect(visited(chunks)).toHaveLength(4);
        expect(new Set(asked)).toEqual(new Set([1, 2]));
    });

    it('drops a chunk whose light was taken away, and takes it back as it was', () => {
        const { chunks, visited, darken, light, listings } = scene();
        const rows = visited(chunks);
        expect(listings).toEqual([0, 1, 2, 3]);

        darken(2);
        expect(visited(chunks)).toEqual(rows.toSpliced(2, 1));
        light(2);
        expect(visited(chunks)).toEqual(rows);
        expect(listings).toEqual([0, 1, 2, 3]);

        darken(2);
        visited(chunks);
        chunks[2]!.setBlockRuntimeId(3, 5, 3, wheat());
        light(2);
        expect(visited(chunks)).toEqual(rows.with(2, [2, 0, 0, 16]));
        expect(listings).toEqual([0, 1, 2, 3, 2]);
    });

    it('lists the sections again once a plugin changed what a block is', () => {
        const { chunks, visited, listings } = scene();
        const rows = visited(chunks);
        listings.length = 0;

        BlockStateSchemas.reset();

        expect(visited(chunks)).toEqual(rows);
        expect(listings).toEqual([0, 1, 2, 3]);
    });

    it('asks a chunk for its sections as it comes in, and none of the ones that stay', () => {
        const { chunks, visited, unlit } = scene();
        const sections = vi.spyOn(Chunk.prototype, 'getRandomTickSections');
        /** The x of each chunk asked for its sections since the last look. */
        const askedFor = (): number[] => {
            const xs = sections.mock.instances.map((chunk) => (chunk instanceof Chunk ? chunk.getX() : Number.NaN));
            sections.mockClear();
            return xs;
        };
        unlit.add(1);
        visited(chunks);
        expect(askedFor()).toEqual([0, 2, 3]);

        // One leaves from the front, one arrives at the end and one in between is lit at last.
        unlit.delete(1);
        expect(visited([...chunks.slice(1), field(4)])).toEqual([
            [1, 0, 16],
            [2, 0, 16],
            [3, 0, 16],
            [4, 0, 16]
        ]);
        expect(askedFor()).toEqual([1, 4]);
    });

    it('says of each chunk whether its water can freeze, and asks again once its biomes are written', () => {
        const { chunks, list, systems, warm } = scene();
        warm.add(1).add(3);
        const freezes = (): boolean[] => [...list.update(chunks, systems).freezes];
        expect(freezes()).toEqual([true, false, true, false]);

        for (const write of [
            (chunk: Chunk) => chunk.setBiome(17, 250, 2, 12),
            (chunk: Chunk) => chunk.fillBiomeColumn(17, 2, 12),
            (chunk: Chunk) => chunk.setBiomes(new ChunkBiomes(Dimensions.Overworld))
        ]) {
            warm.delete(1);
            write(chunks[1]!);
            expect(freezes()).toEqual([true, true, true, false]);

            warm.add(1);
            write(chunks[1]!);
            expect(freezes()).toEqual([true, false, true, false]);
        }
        expect(list.update(chunks.slice(1), systems).freezes).toEqual([false, true, false]);
    });

    it('is left alone by a chunk that is still being filled', () => {
        const { chunks, visited } = scene();
        visited(chunks);
        const sections = vi.spyOn(Chunk.prototype, 'getRandomTickSections');

        const coming = field(4);
        coming.setBlockRuntimeId(3, 50, 3, wheat(), 1);
        visited(chunks);
        expect(sections).not.toHaveBeenCalled();

        // Once listed, the chunk's own writes count.
        const withIt = [...chunks, coming];
        expect(visited(withIt).at(-1)).toEqual([4, 0, 16, 48]);
        coming.setBlockRuntimeId(3, 80, 3, wheat());
        expect(visited(withIt).at(-1)).toEqual([4, 0, 16, 48, 80]);
    });

    it('stays right as chunks come, go, move, lose their light and are written to', () => {
        const { unlit, warm, listings, list, systems, darken, light } = scene();
        for (let x = 0; x < 2400; x += 3) warm.add(x);
        let state = 7;
        const next = (bound: number): number => {
            state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
            return Math.floor((state / 0x1_0000_0000) * bound);
        };
        let simulated: readonly Chunk[] = [];
        const anyOf = (): Chunk | undefined => simulated[next(simulated.length)];
        let listedChunks = 0;

        for (let step = 0; step < 800; step++) {
            const chunk = anyOf();
            const action = next(9);
            // Chunks come and go in runs, as a player crosses into the next one.
            const run = 1 + next(3);
            if (action < 2 || chunk === undefined)
                simulated = [...simulated, ...Array.from({ length: run }, (_, at) => field(step * 3 + at, step))];
            else if (action === 2) simulated = simulated.toSpliced(simulated.indexOf(chunk), run);
            else if (action === 3) simulated = [...simulated.filter((other) => other !== chunk), chunk];
            else if (action === 4) darken(chunk.getX());
            else if (action === 5) for (const x of unlit) light(x);
            else if (action === 6) chunk.setBlockRuntimeId(next(16), next(320), next(16), wheat(), next(2));
            else chunk.setBlockRuntimeId(next(16), next(320), next(16), next(2) === 0 ? stone() : wheat());

            const listed = list.update(simulated, systems);
            listedChunks += listed.length;
            expect(randomTickRows(listed)).toEqual(plainRows(simulated, unlit));
            const ticking = simulated
                .filter((other) => !unlit.has(other.getX()))
                .flatMap((other) => Array.from(other.getSubChunkEntries(), ([, section]) => section))
                .filter((section) => section.getRandomTickMask() !== undefined);
            expect(listed.freezes).toEqual(listed.x.map((x) => x % 3 !== 0));
            const { words, slots } = listed.sections;
            expect(slots).toEqual(ticking.map((section) => section.getRandomTickMask()?.slot));
            for (const [at, section] of ticking.entries()) {
                expect(words[at]).toBe(section.getRandomTickMask()?.words);
                expect(list.subChunkOf(listed.sections, at)).toBe(section);
            }
        }

        // A step lists the chunks it changed, and leaves the others where they are in the list.
        expect(listings.length).toBeLessThan(listedChunks / 50);
        expect(simulated.length).toBeGreaterThan(20);
        expect(BlockStorage.randomTickEpoch).toBeGreaterThan(0);
    });
});
