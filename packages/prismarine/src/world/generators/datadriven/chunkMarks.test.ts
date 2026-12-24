import { describe, expect, it } from 'vitest';

import Chunk from '../../chunk/Chunk';
import type { PendingFluidTick, PendingShapeUpdate } from '../../chunk/Chunk';
import { packChunkMarks, recordChunkMarks } from './chunkMarks';
import type { RegionFluidTick } from './GenerationRegion';

/** What a chunk carries once the requested marks went through their packed form. */
const recorded = (requested: readonly RegionFluidTick[], chunkX: number, chunkZ: number) => {
    const chunk = new Chunk(chunkX, chunkZ);
    recordChunkMarks(packChunkMarks(requested), chunk);
    return { ticks: chunk.getPendingFluidTicks(), shapes: chunk.getPendingShapeUpdates() };
};

/** The same two lists filed one position at a time, each position once in each. */
const filedOneByOne = (requested: readonly RegionFluidTick[]) => {
    const ticks: PendingFluidTick[] = [];
    const shapes: PendingShapeUpdate[] = [];
    for (const { x, y, z, postProcess } of requested) {
        const at = (other: PendingShapeUpdate): boolean => other.x === x && other.y === y && other.z === z;
        if (!ticks.some(at)) ticks.push({ x, y, z, delay: 0 });
        if (postProcess === true && !shapes.some(at)) shapes.push({ x, y, z });
    }
    return { ticks, shapes };
};

describe('the marks a merged chunk brings', () => {
    it('keeps both lists in the order each use was first asked for', () => {
        const early = { x: 1, y: 5, z: 2 };
        const late = { x: 3, y: 6, z: 4 };

        // The tick at `early` comes first, but its shape update only after the one at `late`.
        expect(
            recorded([early, { ...late, postProcess: true }, late, { ...early, postProcess: true }, early], 0, 0)
        ).toEqual({
            ticks: [
                { ...early, delay: 0 },
                { ...late, delay: 0 }
            ],
            shapes: [late, early]
        });
    });

    it('files what filing each position by itself does, anywhere in the world', () => {
        let state = 0x2c9f1b;
        const random = (below: number): number => {
            state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
            return Math.floor((state / 0x1_0000_0000) * below);
        };
        for (const [chunkX, chunkZ] of [
            [0, 0],
            [-1, 7],
            [1_874_999, -1_875_000]
        ] as const) {
            // Few enough positions that most are asked for more than once, from the lowest block a
            // Java dimension type allows to the highest.
            const heights = [-2032, -64, -1, 0, 62, 319, 2031];
            const requested = Array.from({ length: 600 }, (): RegionFluidTick => {
                const at = {
                    x: chunkX * 16 + random(16),
                    y: heights[random(heights.length)]!,
                    z: chunkZ * 16 + random(3) * 7
                };
                return random(2) === 0 ? at : { ...at, postProcess: true };
            });

            expect(recorded(requested, chunkX, chunkZ)).toEqual(filedOneByOne(requested));
        }
    });

    it('sends each position once for a repeated mark', () => {
        const mark = { x: 9, y: 40, z: 9, postProcess: true };

        expect(packChunkMarks([mark, mark, { x: 9, y: 40, z: 9 }])).toHaveLength(1);
        expect(packChunkMarks([])).toHaveLength(0);
    });
});
