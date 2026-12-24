import { describe, expect, it } from 'vitest';

import { columnKeyOf } from './coordinates';
import { LightQueue } from './LightQueue';
import type { QueuedColumn } from './LightQueue';

/** The x of every node a queue still holds, oldest first; empties the queue. */
const drain = (queue: LightQueue): number[] => {
    const seen: number[] = [];
    for (let node = queue.shift(); node !== undefined; node = queue.shift()) seen.push(node.x);
    return seen;
};

describe('LightQueue shift', () => {
    it('empties the column that has waited longest before it starts the next', () => {
        const queue = new LightQueue();
        for (const x of [40, 0, 41, 1, 100]) queue.push(x, 0, 0);

        expect(queue.size).toBe(5);
        expect(drain(queue)).toEqual([40, 41, 0, 1, 100]);
        expect(queue.size).toBe(0);
    });

    it('hands a node pushed to the column it is emptying out after the nodes already there', () => {
        const queue = new LightQueue();
        queue.push(0, 0, 0);
        queue.push(40, 0, 0);

        expect(queue.shift()?.x).toBe(0);
        queue.push(1, 0, 0);

        // The first column ran out, so the node waits behind the column that was already queued.
        expect(drain(queue)).toEqual([40, 1]);
    });
});

describe('LightQueue nextWithin', () => {
    /** Walks a row of chunks from x 0, and gives the x of each node, which `visit` sees as it comes. */
    const walk = (
        queue: LightQueue,
        maxChunkX: number,
        visit: (x: number) => void = () => {},
        limit = Number.POSITIVE_INFINITY
    ): number[] => {
        const taken: number[] = [];
        queue.walkWithin(0, maxChunkX, 0, 0);
        while (taken.length < limit) {
            const node = queue.nextWithin();
            if (node === undefined) break;

            taken.push(node.x);
            visit(node.x);
        }
        return taken;
    };

    it('takes the nodes of the chunk rectangle, each column oldest first, and leaves the rest queued', () => {
        const queue = new LightQueue();
        for (const x of [0, 40, 17, 100, 3, 33]) queue.push(x, 0, 0);

        expect(walk(queue, 1)).toEqual([0, 3, 17]);
        expect(queue.size).toBe(3);
        expect(drain(queue)).toEqual([40, 33, 100]);
    });

    it('goes through the rectangle by x and then by z', () => {
        const queue = new LightQueue();
        for (const [x, z] of [
            [16, 16],
            [16, 0],
            [0, 16],
            [0, 0],
            [-16, 0]
        ] as const) {
            queue.push(x, 0, z);
        }

        const taken: (readonly [number, number])[] = [];
        queue.walkWithin(-1, 1, 0, 1);
        for (let node = queue.nextWithin(); node !== undefined; node = queue.nextWithin()) taken.push([node.x, node.z]);

        expect(taken).toEqual([
            [-16, 0],
            [0, 0],
            [0, 16],
            [16, 0],
            [16, 16]
        ]);
    });

    it('gives each column a turn before any column a second one', () => {
        const queue = new LightQueue();
        queue.push(0, 0, 0);
        queue.push(16, 0, 0);

        // Each node queues the next block along in its own column, three steps deep.
        const taken = walk(queue, 1, (x) => {
            if ((x & 15) < 2) queue.push(x + 1, 0, 0);
        });

        expect(taken).toEqual([0, 16, 1, 17, 2, 18]);
    });

    it('takes the nodes queued inside the rectangle on the way, and not those outside', () => {
        const queue = new LightQueue();
        queue.push(1, 0, 0);

        const taken = walk(queue, 0, (x) => {
            if (x < 4) {
                queue.push(x + 1, 0, 0);
                queue.push(x + 64, 0, 0);
            }
        });

        expect(taken).toEqual([1, 2, 3, 4]);
        expect(drain(queue)).toEqual([65, 66, 67]);
    });

    it('leaves the rest of the rectangle queued when the walk stops early, and starts over in the next', () => {
        const queue = new LightQueue();
        for (const x of [0, 1, 17, 40, 2, 3]) queue.push(x, 0, 0);

        expect(walk(queue, 1, () => {}, 2)).toEqual([0, 1]);
        expect(queue.size).toBe(4);
        expect(walk(queue, 1, () => {}, 3)).toEqual([2, 3, 17]);
        expect(drain(queue)).toEqual([40]);
    });

    it('keeps the per column counts in step with what it takes', () => {
        const counts = new Map<number, QueuedColumn>();
        const queue = new LightQueue(counts);
        queue.push(0, 0, 0);
        queue.push(1, 0, 0);
        queue.push(16, 0, 0);

        walk(queue, 0);

        expect(counts.has(columnKeyOf(0, 0))).toBe(false);
        expect(counts.get(columnKeyOf(1, 0))).toMatchObject({ nodes: 1 });
    });

    it('is empty once everything it held was taken', () => {
        const queue = new LightQueue();
        queue.push(0, 0, 0);
        queue.push(1, 0, 0);

        expect(walk(queue, 0)).toEqual([0, 1]);
        expect(queue.nextWithin()).toBeUndefined();
        expect(queue.size).toBe(0);
        expect(queue.shift()).toBeUndefined();

        queue.push(5, 0, 0, 7);
        expect(queue.size).toBe(1);
        expect(queue.shift()).toMatchObject({ x: 5, level: 7 });
    });
});
