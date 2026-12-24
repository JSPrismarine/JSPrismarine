import { describe, expect, it, vi } from 'vitest';

import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import { BlockStateSchemas } from '../block/state/BlockStateSchema';
import Chunk from './chunk/Chunk';
import { RandomTickChunkList } from './RandomTickChunkList';

const stone = () => BlockRuntimeIds.getByName('minecraft:stone');
const wheat = () => BlockRuntimeIds.getByName('minecraft:wheat');

/** Four chunks in a row, each with stone in one section and a crop in the one above. */
const scene = () => {
    const chunks = [0, 1, 2, 3].map((x) => {
        const chunk = new Chunk(x, 0);
        chunk.setBlockRuntimeId(1, 5, 1, stone());
        chunk.setBlockRuntimeId(1, 20, 1, wheat());
        return chunk;
    });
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
    const list = new RandomTickChunkList();
    const visited = (simulated: readonly Chunk[]) =>
        list.update(simulated, systems).map(({ x, sections }) => [x, ...sections.map(({ y }) => y)]);

    return {
        chunks,
        systems,
        asked,
        list,
        visited,
        /** Takes a chunk's light away, as a neighbor that loads does. */
        darken: (x: number): void => {
            unlit.add(x);
            revision++;
        },
        /** Finishes a chunk's light, which the systems answer only when they are asked. */
        light: (x: number): void => void unlit.delete(x)
    };
};

describe('RandomTickChunkList', () => {
    it('lists the simulated chunks in order, with the sections that take random ticks', () => {
        const { chunks, visited } = scene();

        expect(visited([chunks[2]!, chunks[0]!])).toEqual([
            [2, 16],
            [0, 16]
        ]);
    });

    it('hands out the same list, and asks no chunk, while nothing it was made from changes', () => {
        const { chunks, list, systems, asked } = scene();
        const first = list.update(chunks, systems);
        const sections = chunks.map((chunk) => vi.spyOn(chunk, 'getRandomTickSections'));
        asked.length = 0;

        // Writes that leave every section ticking or not as it was, as nearly all do.
        chunks[1]!.setBlockRuntimeId(2, 5, 2, stone());
        chunks[1]!.setBlockRuntimeId(2, 21, 2, wheat());
        chunks[1]!.setBlockRuntimeId(1, 20, 1, stone());

        expect(list.update(chunks, systems)).toBe(first);
        expect(sections.map(({ mock }) => mock.calls.length)).toEqual([0, 0, 0, 0]);
        expect(asked).toEqual([]);
    });

    it('lists the chunks again when the simulated ones changed', () => {
        const { chunks, visited } = scene();
        expect(visited(chunks)).toHaveLength(4);

        expect(visited(chunks.slice(1))).toEqual([
            [1, 16],
            [2, 16],
            [3, 16]
        ]);
    });

    it.each<[string, number, (chunk: Chunk) => void]>([
        ['a block', 0, (chunk) => chunk.setBlockRuntimeId(3, 5, 3, wheat())],
        ['a restored block', 0, (chunk) => chunk.restoreBlockRuntimeId(3, 5, 3, wheat())],
        ['a filled column', 0, (chunk) => chunk.fillColumn(3, 3, 5, 7, wheat())],
        ['a new second layer', 0, (chunk) => chunk.setBlockRuntimeId(3, 5, 3, wheat(), 1)],
        ['a section made for it', 48, (chunk) => chunk.setBlockRuntimeId(3, 50, 3, wheat())]
    ])('adds the section whose first ticking block is %s', (_path, y, write) => {
        const { chunks, visited } = scene();
        expect(visited(chunks)[1]).toEqual([1, 16]);

        write(chunks[1]!);

        expect(new Set(visited(chunks)[1])).toEqual(new Set([1, 16, y]));
        expect(visited(chunks)[2]).toEqual([2, 16]);
    });

    it('leaves a chunk out until its light is done, and asks only the ones it left out', () => {
        const { chunks, visited, asked, darken, light } = scene();
        darken(1);
        darken(2);
        expect(visited(chunks)).toEqual([
            [0, 16],
            [3, 16]
        ]);

        asked.length = 0;
        expect(visited(chunks)).toHaveLength(2);
        expect(asked).toEqual([1, 2]);

        light(2);
        expect(visited(chunks)).toEqual([
            [0, 16],
            [2, 16],
            [3, 16]
        ]);
        light(1);
        expect(visited(chunks)).toHaveLength(4);
    });

    it('drops a chunk whose light was taken away', () => {
        const { chunks, visited, darken } = scene();
        expect(visited(chunks)).toHaveLength(4);

        darken(3);

        expect(visited(chunks)).toHaveLength(3);
    });

    it('lists the sections again once a plugin changed what a block is', () => {
        const { chunks, list, systems } = scene();
        const first = list.update(chunks, systems);

        BlockStateSchemas.reset();

        expect(list.update(chunks, systems)).not.toBe(first);
    });
});
