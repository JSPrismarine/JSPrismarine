import { describe, expect, it } from 'vitest';

import type { BlockUpdate } from './BlockUpdateScheduler';
import { BLOCK_UPDATE_BUDGET_PER_TICK, BlockUpdateScheduler } from './BlockUpdateScheduler';

describe('BlockUpdateScheduler', () => {
    it('snapshots due ticks and positions in processing order', () => {
        const scheduler = new BlockUpdateScheduler();
        scheduler.schedule(1, 2, 3, 10, 4);
        scheduler.schedule(4, 5, 6, 10, 1);
        // An earlier retry updates the due tick in place without moving the existing queue entry.
        scheduler.schedule(1, 2, 3, 10, 2);

        const snapshot = scheduler.snapshot();
        expect(snapshot).toEqual([
            { dueTick: 12, position: { x: 1, y: 2, z: 3 } },
            { dueTick: 11, position: { x: 4, y: 5, z: 6 } }
        ]);
        snapshot[0]!.position.x = 99;
        expect(scheduler.snapshot()[0]!.position.x).toBe(1);
        expect(scheduler.due(20)).toEqual([
            { x: 1, y: 2, z: 3 },
            { x: 4, y: 5, z: 6 }
        ]);
    });
});

describe('BlockUpdateScheduler by chunk', () => {
    it('knows which chunks hold a waiting position as they are queued, taken and restored', () => {
        const scheduler = new BlockUpdateScheduler();
        scheduler.schedule(1, 64, 1, 10);
        scheduler.schedule(-1, 64, 33, 10, 5);

        expect(scheduler.hasPendingInChunk(0, 0)).toBe(true);
        expect(scheduler.hasPendingInChunk(-1, 2)).toBe(true);
        expect(scheduler.hasPendingInChunk(1, 0)).toBe(false);

        scheduler.due(11);
        expect(scheduler.hasPendingInChunk(0, 0)).toBe(false);
        expect(scheduler.hasPendingInChunk(-1, 2)).toBe(true);

        scheduler.restore(1, 64, 1, 20);
        expect(scheduler.hasPendingInChunk(0, 0)).toBe(true);
        scheduler.restore(1, 64, 1, null);
        expect(scheduler.hasPendingInChunk(0, 0)).toBe(false);

        scheduler.clear();
        expect(scheduler.hasPendingInChunk(-1, 2)).toBe(false);
    });
});

describe('BlockUpdateScheduler changes', () => {
    it('reports each position queued, moved earlier and taken off, and restoring them reaches the same queue in the same order', () => {
        const live = new BlockUpdateScheduler();
        const changes: [number, number, number, number | null, number | null][] = [];
        live.observer = (x, y, z, before, after) => void changes.push([x, y, z, before, after]);
        live.schedule(1, 64, 1, 10, 4);
        live.scheduleAround(0, 64, 0, 10, 2);
        // Later than the queued time, so nothing changes and nothing is reported.
        live.schedule(1, 64, 1, 10, 9);
        live.schedule(0, 64, 0, 10, 1);
        live.due(11);

        expect(changes).toEqual([
            [1, 64, 1, null, 14],
            [0, 64, 0, null, 12],
            [1, 64, 0, null, 12],
            [-1, 64, 0, null, 12],
            [0, 65, 0, null, 12],
            [0, 63, 0, null, 12],
            [0, 64, 1, null, 12],
            [0, 64, -1, null, 12],
            [0, 64, 0, 12, 11],
            [0, 64, 0, 11, null]
        ]);

        const replayed = new BlockUpdateScheduler();
        let reported = 0;
        replayed.observer = () => void (reported += 1);
        for (const [x, y, z, , after] of changes) replayed.restore(x, y, z, after);

        expect(reported).toBe(0);
        expect(replayed.snapshot()).toEqual(live.snapshot());
        expect(replayed.due(14)).toEqual(live.due(14));
    });

    it('goes back to where it was by restoring the before-values, newest first', () => {
        const scheduler = new BlockUpdateScheduler();
        scheduler.schedule(0, 64, 0, 10, 5);
        const before = scheduler.snapshot();
        const changes: [number, number, number, number | null][] = [];
        scheduler.observer = (x, y, z, was) => void changes.push([x, y, z, was]);
        scheduler.scheduleAround(0, 64, 0, 10, 1);
        for (const [x, y, z, was] of changes.reverse()) scheduler.restore(x, y, z, was);

        expect(scheduler.snapshot()).toEqual(before);
        expect(scheduler.due(15)).toEqual([{ x: 0, y: 64, z: 0 }]);
    });
});

/** The queue as one list in processing order, which every question walks. */
class PlainQueue {
    public updates: { readonly position: BlockUpdate; dueTick: number }[] = [];
    public readonly changes: (number | null)[][] = [];

    private at({ x, y, z }: BlockUpdate) {
        return this.updates.find(({ position }) => position.x === x && position.y === y && position.z === z);
    }

    public schedule(position: BlockUpdate, dueTick: number): void {
        const before = this.at(position)?.dueTick;
        if (before !== undefined && before <= dueTick) return;
        this.restore(position, dueTick);
        this.changes.push([position.x, position.y, position.z, before ?? null, dueTick]);
    }

    public restore(position: BlockUpdate, dueTick: number | null): void {
        const waiting = this.at(position);
        if (dueTick === null) this.updates = this.updates.filter((update) => update !== waiting);
        else if (waiting === undefined) this.updates.push({ position, dueTick });
        else waiting.dueTick = dueTick;
    }

    public due(now: number): BlockUpdate[] {
        const taken = this.updates.filter(({ dueTick }) => dueTick <= now).slice(0, BLOCK_UPDATE_BUDGET_PER_TICK);
        this.updates = this.updates.filter((update) => !taken.includes(update));
        for (const { position, dueTick } of taken)
            this.changes.push([position.x, position.y, position.z, dueTick, null]);
        return taken.map(({ position }) => position);
    }
}

describe('BlockUpdateScheduler against a plain list', () => {
    it('holds, hands out and reports the same positions in the same order, whatever is queued and undone', () => {
        for (const seed of [1, 2, 3]) {
            let state = seed;
            const roll = (bound: number): number => {
                state = (Math.imul(state, 1103515245) + 12345) >>> 0;
                return Math.floor((state / 2 ** 32) * bound);
            };
            /** A position in one of nine chunks around the origin, high up, at zero or far below. */
            const position = (): BlockUpdate => ({
                x: roll(48) - 24,
                y: [319, 0, -64][roll(3)]! - roll(2),
                z: roll(48) - 24
            });
            const scheduler = new BlockUpdateScheduler();
            const plain = new PlainQueue();
            const changes: (number | null)[][] = [];
            scheduler.observer = (x, y, z, before, after) => void changes.push([x, y, z, before, after]);

            for (let tick = 0; tick < 100; tick += 1) {
                for (let count = roll(30); count > 0; count -= 1) {
                    const at = position();
                    const delay = roll(4);
                    scheduler.schedule(at.x, at.y, at.z, tick, delay);
                    plain.schedule(at, tick + Math.max(1, delay));
                }
                for (let count = roll(4); count > 0; count -= 1) {
                    const at = roll(2) === 0 ? position() : (plain.updates[0]?.position ?? position());
                    const dueTick = roll(2) === 0 ? null : tick + roll(6);
                    scheduler.restore(at.x, at.y, at.z, dueTick);
                    plain.restore(at, dueTick);
                }

                expect(scheduler.snapshot()).toEqual(plain.updates);
                expect(scheduler.size()).toBe(plain.updates.length);
                const waitingIn = new Set(plain.updates.map(({ position: { x, z } }) => `${x >> 4},${z >> 4}`));
                const heldIn = new Set<string>();
                for (let x = -3; x <= 3; x += 1)
                    for (let z = -3; z <= 3; z += 1) if (scheduler.hasPendingInChunk(x, z)) heldIn.add(`${x},${z}`);
                expect(heldIn).toEqual(waitingIn);
                expect(scheduler.due(tick)).toEqual(plain.due(tick));
            }
            expect(changes).toEqual(plain.changes);
        }
    });

    it('hands out the rest of a full tick first on the next one', () => {
        const scheduler = new BlockUpdateScheduler();
        const waiting = BLOCK_UPDATE_BUDGET_PER_TICK + 2;
        for (let x = 0; x < waiting; x += 1) scheduler.schedule(x, 64, 0, 0);
        expect(scheduler.due(1)).toHaveLength(BLOCK_UPDATE_BUDGET_PER_TICK);

        scheduler.schedule(-1, 64, 0, 1);
        expect(scheduler.due(2)).toEqual([
            { x: waiting - 2, y: 64, z: 0 },
            { x: waiting - 1, y: 64, z: 0 },
            { x: -1, y: 64, z: 0 }
        ]);
        expect(scheduler.size()).toBe(0);
    });

    it('takes every position off and starts over', () => {
        const scheduler = new BlockUpdateScheduler();
        const taken: (number | null)[][] = [];
        scheduler.scheduleAround(0, 64, 0, 0, 3);
        scheduler.observer = (x, y, z, before, after) => void taken.push([x, y, z, before, after]);
        scheduler.clear();

        expect(taken).toHaveLength(7);
        expect(taken[0]).toEqual([0, 64, 0, 3, null]);
        expect(scheduler.size()).toBe(0);
        expect(scheduler.due(3)).toEqual([]);

        scheduler.schedule(5, 64, 5, 3);
        expect(scheduler.due(4)).toEqual([{ x: 5, y: 64, z: 5 }]);
    });
});
