import { describe, expect, it, vi } from 'vitest';

import { MAX_SCHEDULED_TICKS_PER_TICK, TICK_PRIORITIES, TickList, TickScheduler } from './scheduler';
import type { ScheduledTick, TickListChange } from './scheduler';
import type { BlockPosition } from './world';

const at = (x: number, y = 0, z = 0): BlockPosition => ({ x, y, z });

const drain = (list: TickList, tick: number, maxTicks?: number): string[] => {
    const ran: string[] = [];
    list.tick(tick, (scheduled) => ran.push(`${scheduled.type}@${scheduled.at.x}`), maxTicks);
    return ran;
};

interface ReferenceTickList {
    readonly queue: ScheduledTick[];
    readonly queued: Set<string>;
    nextOrder: number;
}

const referenceIdentity = (at: BlockPosition, type: string): string => `${at.x},${at.y},${at.z}|${type}`;

const referenceSchedule = (
    list: ReferenceTickList,
    position: BlockPosition,
    type: string,
    triggerTick: number,
    priority: number
): boolean => {
    const key = referenceIdentity(position, type);
    if (list.queued.has(key)) return false;
    list.queued.add(key);
    list.queue.push({ type, at: position, triggerTick, priority, subTickOrder: list.nextOrder++ });
    return true;
};

const referenceTick = (
    list: ReferenceTickList,
    currentTick: number,
    maxTicks: number,
    run: (tick: ScheduledTick) => void,
    canTick?: (chunkX: number, chunkZ: number) => boolean
): number => {
    list.queue.sort(
        (left, right) =>
            left.triggerTick - right.triggerTick ||
            left.priority - right.priority ||
            left.subTickOrder - right.subTickOrder
    );

    // The prior list: one drain-ordered queue, asking about each due tick's chunk in turn.
    const collected: ScheduledTick[] = [];
    let index = 0;
    while (collected.length < maxTicks) {
        const next = list.queue[index];
        if (next === undefined || next.triggerTick > currentTick) break;
        if (canTick !== undefined && !canTick(next.at.x >> 4, next.at.z >> 4)) {
            index++;
            continue;
        }
        list.queue.splice(index, 1);
        list.queued.delete(referenceIdentity(next.at, next.type));
        collected.push(next);
    }

    collected.sort((left, right) => left.priority - right.priority || left.subTickOrder - right.subTickOrder);
    for (const tick of collected) run(tick);
    return collected.length;
};

const tickSignature = (tick: ScheduledTick): string =>
    `${tick.at.x},${tick.at.y},${tick.at.z}|${tick.type}|${tick.triggerTick}|${tick.priority}|${tick.subTickOrder}`;

describe('TickList', () => {
    it('runs nothing before the trigger tick and the tick on it', () => {
        const list = new TickList();
        list.schedule(at(0), 'minecraft:repeater', 4);

        expect(drain(list, 3)).toEqual([]);
        expect(drain(list, 4)).toEqual(['minecraft:repeater@0']);
        expect(list.count()).toBe(0);
    });

    it('holds a due tick in a chunk that may not tick, and runs it once the chunk may', () => {
        const list = new TickList();
        list.schedule(at(16), 'water', 1);
        list.schedule(at(15), 'water', 1);
        let ticking = new Set([0]);
        const ran = (tick: number) => {
            const names: string[] = [];
            list.tick(
                tick,
                (each) => names.push(`${each.type}@${each.at.x}`),
                1,
                (chunkX) => ticking.has(chunkX)
            );
            return names;
        };

        // The held tick counts against no budget: the one in chunk 0 still runs.
        expect(ran(5)).toEqual(['water@15']);
        expect(list.hasScheduledTick(at(16), 'water')).toBe(true);
        expect(ran(6)).toEqual([]);
        ticking = new Set([0, 1]);
        expect(ran(7)).toEqual(['water@16']);
        expect(list.count()).toBe(0);
    });

    it('orders one batch by TickPriority, the jar values -3 through 3', () => {
        const list = new TickList();
        list.schedule(at(0), 'normal', 1, TICK_PRIORITIES.NORMAL);
        list.schedule(at(1), 'extremelyLow', 1, TICK_PRIORITIES.EXTREMELY_LOW);
        list.schedule(at(2), 'extremelyHigh', 1, TICK_PRIORITIES.EXTREMELY_HIGH);
        list.schedule(at(3), 'veryHigh', 1, TICK_PRIORITIES.VERY_HIGH);
        list.schedule(at(4), 'high', 1, TICK_PRIORITIES.HIGH);

        expect(drain(list, 1)).toEqual(['extremelyHigh@2', 'veryHigh@3', 'high@4', 'normal@0', 'extremelyLow@1']);
    });

    it('breaks a priority tie by the order the ticks were scheduled', () => {
        const list = new TickList();
        list.schedule(at(7), 'second', 1);
        list.schedule(at(2), 'first', 1);
        list.schedule(at(5), 'third', 1);

        expect(drain(list, 1)).toEqual(['second@7', 'first@2', 'third@5']);
    });

    it('ignores a second tick for the same position and type', () => {
        const list = new TickList();

        expect(list.schedule(at(0), 'minecraft:repeater', 4)).toBe(true);
        expect(list.schedule(at(0), 'minecraft:repeater', 2)).toBe(false);
        expect(list.count()).toBe(1);
        expect(drain(list, 2)).toEqual([]);
        expect(drain(list, 4)).toEqual(['minecraft:repeater@0']);
    });

    it('keeps one tick per type at a position', () => {
        const list = new TickList();
        list.schedule(at(0), 'minecraft:repeater', 1);
        list.schedule(at(0), 'minecraft:water', 1);

        expect(list.count()).toBe(2);
        expect(list.hasScheduledTick(at(0), 'minecraft:water')).toBe(true);
        expect(list.hasScheduledTick(at(0), 'minecraft:lava')).toBe(false);
    });

    it('reports a tick in the running batch through willTickThisTick', () => {
        const list = new TickList();
        list.schedule(at(0), 'first', 1);
        list.schedule(at(1), 'second', 1);

        const seen: boolean[] = [];
        list.tick(1, () => {
            seen.push(list.willTickThisTick(at(1), 'second'));
        });

        expect(seen).toEqual([true, false]);
        expect(list.willTickThisTick(at(1), 'second')).toBe(false);
    });

    it('snapshots pending ticks in drain order without exposing the live queue', () => {
        const list = new TickList();
        list.schedule(at(3), 'later', 8);
        list.schedule(at(2), 'earlier-late-priority', 3, TICK_PRIORITIES.LOW);
        list.schedule(at(1), 'earlier-high-priority', 3, TICK_PRIORITIES.HIGH);

        const snapshot = list.snapshot();

        expect(
            snapshot.map(({ type, at: position, triggerTick, priority, subTickOrder }) => [
                type,
                position,
                triggerTick,
                priority,
                subTickOrder
            ])
        ).toEqual([
            ['earlier-high-priority', at(1), 3, TICK_PRIORITIES.HIGH, 2],
            ['earlier-late-priority', at(2), 3, TICK_PRIORITIES.LOW, 1],
            ['later', at(3), 8, TICK_PRIORITIES.NORMAL, 0]
        ]);
        Reflect.set(snapshot[0]!.at, 'x', 99);
        expect(list.snapshot()[0]!.at.x).toBe(1);
        expect(list.count()).toBe(3);
    });

    it('leaves a tick scheduled during the batch for a later game tick', () => {
        const list = new TickList();
        list.schedule(at(0), 'chain', 1);

        const ran = list.tick(1, () => {
            list.schedule(at(1), 'chain', 1);
        });

        expect(ran).toBe(1);
        expect(list.count()).toBe(1);
    });

    it('stops at the per-tick budget and runs the rest next tick', () => {
        const list = new TickList();
        for (let i = 0; i < 5; i++) list.schedule(at(i), 'bulk', 1);

        expect(drain(list, 1, 2)).toEqual(['bulk@0', 'bulk@1']);
        expect(list.count()).toBe(3);
        expect(drain(list, 2, 2)).toEqual(['bulk@2', 'bulk@3']);
    });

    it('collects the oldest overdue ticks first when the budget bites', () => {
        const list = new TickList();
        list.schedule(at(0), 'late', 9);
        list.schedule(at(1), 'early', 3);

        expect(drain(list, 10, 1)).toEqual(['early@1']);
    });

    it('matches the prior drain order across generated queues, budgets, and handler scheduling', () => {
        let randomState = 0x51c0ffee;
        const random = (limit: number): number => {
            randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
            return randomState % limit;
        };

        for (let sample = 0; sample < 40; sample++) {
            const actual = new TickList();
            const reference: ReferenceTickList = { queue: [], queued: new Set(), nextOrder: 0 };

            for (let index = 0; index < 80; index++) {
                const position = at(random(32) - 16, random(5) - 2, random(32) - 16);
                const type = `type:${random(6)}`;
                const triggerTick = random(8) + 1;
                const priority = random(7) - 3;
                expect(actual.schedule(position, type, triggerTick, priority)).toBe(
                    referenceSchedule(reference, position, type, triggerTick, priority)
                );
            }

            for (let currentTick = 1; currentTick <= 8; currentTick++) {
                const maxTicks = random(7);
                const actualRun: string[] = [];
                const referenceRun: string[] = [];
                const runActual = (tick: ScheduledTick): void => {
                    actualRun.push(tickSignature(tick));
                    if (tick.type !== 'followup' && tick.subTickOrder % 7 === 0) {
                        actual.schedule(at(1000 + tick.subTickOrder), 'followup', currentTick, tick.priority);
                    }
                };
                const runReference = (tick: ScheduledTick): void => {
                    referenceRun.push(tickSignature(tick));
                    if (tick.type !== 'followup' && tick.subTickOrder % 7 === 0) {
                        referenceSchedule(
                            reference,
                            at(1000 + tick.subTickOrder),
                            'followup',
                            currentTick,
                            tick.priority
                        );
                    }
                };

                expect(actual.tick(currentTick, runActual, maxTicks)).toBe(
                    referenceTick(reference, currentTick, maxTicks, runReference)
                );
                expect(actualRun).toEqual(referenceRun);
                expect(actual.count()).toBe(reference.queue.length);
            }
        }
    });

    it.each([
        ['asking about a chunk every game tick', false],
        ['asking about a chunk once a revision', true]
    ])('matches the prior drain order while chunks are held, released and cleared, %s', (_, withRevision) => {
        let randomState = 0x7e1d0ff;
        const random = (limit: number): number => {
            randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
            return randomState % limit;
        };
        const removeFromReference = (reference: ReferenceTickList, gone: (tick: ScheduledTick) => boolean) => {
            for (let i = reference.queue.length - 1; i >= 0; i--) {
                const tick = reference.queue[i]!;
                if (!gone(tick)) continue;
                reference.queue.splice(i, 1);
                reference.queued.delete(referenceIdentity(tick.at, tick.type));
            }
        };

        for (let sample = 0; sample < 40; sample++) {
            const actual = new TickList();
            const reference: ReferenceTickList = { queue: [], queued: new Set(), nextOrder: 0 };
            const schedule = (position: BlockPosition, type: string, triggerTick: number, priority: number) =>
                expect(actual.schedule(position, type, triggerTick, priority)).toBe(
                    referenceSchedule(reference, position, type, triggerTick, priority)
                );

            let ticking = new Set<number>();
            let revision = 0;
            const answered = new Set<string>();

            for (let currentTick = 1; currentTick <= 16; currentTick++) {
                for (let index = 0; index < 12; index++) {
                    const position = at(random(64) - 32, random(3), random(64) - 32);
                    schedule(position, `type:${random(4)}`, currentTick + random(4), random(7) - 3);
                }
                // Four chunks a side, each of which may tick this game tick or not.
                if (random(3) > 0) {
                    ticking = new Set(Array.from({ length: 16 }, (_, i) => i).filter(() => random(3) > 0));
                    revision++;
                }
                const canTick = (chunkX: number, chunkZ: number) =>
                    ticking.has(((chunkX + 2) & 3) * 4 + ((chunkZ + 2) & 3));
                const asked = (chunkX: number, chunkZ: number) => {
                    const question = `${withRevision ? revision : currentTick}:${chunkX},${chunkZ}`;
                    // A chunk whose last tick ran is forgotten, so it may be asked about again.
                    if (!canTick(chunkX, chunkZ)) expect(answered).not.toContain(question);
                    answered.add(question);
                    return canTick(chunkX, chunkZ);
                };
                if (random(4) === 0) {
                    const [chunkX, chunkZ] = [random(4) - 2, random(4) - 2];
                    actual.clearChunk(chunkX, chunkZ);
                    removeFromReference(reference, (tick) => tick.at.x >> 4 === chunkX && tick.at.z >> 4 === chunkZ);
                }
                const cleared = reference.queue[random(Math.max(1, reference.queue.length))];
                if (cleared !== undefined && random(3) === 0) {
                    const position = { ...cleared.at };
                    actual.clearAt(position);
                    removeFromReference(
                        reference,
                        (tick) => tick.at.x === position.x && tick.at.y === position.y && tick.at.z === position.z
                    );
                }

                const maxTicks = random(3) === 0 ? random(5) : MAX_SCHEDULED_TICKS_PER_TICK;
                const actualRun: string[] = [];
                const referenceRun: string[] = [];
                expect(
                    actual.tick(
                        currentTick,
                        (tick) => actualRun.push(tickSignature(tick)),
                        maxTicks,
                        asked,
                        withRevision ? revision : undefined
                    )
                ).toBe(
                    referenceTick(
                        reference,
                        currentTick,
                        maxTicks,
                        (tick) => referenceRun.push(tickSignature(tick)),
                        canTick
                    )
                );
                expect(actualRun).toEqual(referenceRun);
                expect(actual.count()).toBe(reference.queue.length);
                expect(actual.snapshot().map(tickSignature)).toEqual(reference.queue.map(tickSignature));
                for (const tick of reference.queue) expect(actual.hasScheduledTick(tick.at, tick.type)).toBe(true);
                for (let chunk = 0; chunk < 16; chunk++) {
                    const [chunkX, chunkZ] = [(chunk >> 2) - 2, (chunk & 3) - 2];
                    const inChunk = reference.queue.filter(
                        (tick) => tick.at.x >> 4 === chunkX && tick.at.z >> 4 === chunkZ
                    );
                    expect(actual.ticksInChunk(chunkX, chunkZ).map(tickSignature)).toEqual(inChunk.map(tickSignature));
                    expect(actual.hasTicksInChunk(chunkX, chunkZ)).toBe(inChunk.length > 0);
                }
            }
        }
    });

    it('asks once a game tick whether a chunk may tick, however many of its ticks are due', () => {
        const list = new TickList();
        // A chunk at the edge of the loaded world, full of water waiting for its neighbor to load.
        for (let index = 0; index < 1000; index++) list.schedule(at(index % 16, index >> 4, 0), 'water', 1);
        list.schedule(at(16), 'water', 1);
        let asked = 0;
        const canTick = (chunkX: number): boolean => {
            asked++;
            return chunkX === 1;
        };

        for (let currentTick = 1; currentTick <= 10; currentTick++)
            list.tick(currentTick, () => {}, undefined, canTick);

        // The waiting chunk and the chunk whose one tick ran, on the first game tick; the waiting
        // chunk alone on each after it.
        expect(asked).toBe(11);
        expect(list.count()).toBe(1000);
    });

    it('asks again about a chunk that may not tick only when the revision of the answers changes', () => {
        const list = new TickList();
        for (let index = 0; index < 1000; index++)
            list.schedule(at(index % 16, index >> 4, 0), 'water', 1 + (index % 5));
        let asked = 0;
        let loaded = false;
        const run = (currentTick: number, revision: number): number =>
            list.tick(
                currentTick,
                () => {},
                undefined,
                () => {
                    asked++;
                    return loaded;
                },
                revision
            );

        for (let currentTick = 1; currentTick <= 10; currentTick++) expect(run(currentTick, 7)).toBe(0);
        expect(asked).toBe(1);

        // Another chunk loaded, which changes nothing for this one.
        expect(run(11, 8)).toBe(0);
        expect(asked).toBe(2);

        loaded = true;
        expect(run(12, 9)).toBe(1000);
        expect(asked).toBe(3);
        expect(list.count()).toBe(0);
    });

    it('puts back a held tick a restore names, and leaves it held otherwise', () => {
        const list = new TickList();
        list.schedule(at(16), 'water', 1);
        list.tick(
            1,
            () => {},
            undefined,
            () => false
        );

        list.restore(at(16), 'water', { triggerTick: 4, priority: 0, subTickOrder: 0 });

        const restored = { type: 'water', at: at(16), triggerTick: 4, priority: 0, subTickOrder: 0 };
        expect(list.count()).toBe(1);
        expect(list.snapshot()).toEqual([restored]);
        expect(list.ticksInChunk(1, 0)).toEqual([restored]);
        const ran: string[] = [];
        list.tick(
            4,
            (tick) => ran.push(tick.type),
            undefined,
            () => true
        );
        expect(ran).toEqual(['water']);
    });

    it('sorts nothing for a game tick whose ticks were queued in order, however many wait for later ones', () => {
        const list = new TickList();
        const pending = 1000;
        const due = 125;
        for (let index = 0; index < pending; index++) list.schedule(at(index), 'bulk', index < due ? 1 : 2);

        const sort = vi.spyOn(Array.prototype, 'sort');
        try {
            expect(list.tick(1, () => undefined)).toBe(due);
            expect(sort).not.toHaveBeenCalled();
        } finally {
            sort.mockRestore();
        }
        expect(list.count()).toBe(pending - due);
    });

    it('tells apart the types at one position and the positions that share a slot', () => {
        const list = new TickList();
        const positions = [at(5, 70, 9), at(5 + 1024, 70, 9), at(5, 70, 9 - 1024), at(5, 70 + 2048, 9)];
        const types = ['water', 'lava', 'fire'];
        for (const position of positions) for (const type of types) expect(list.schedule(position, type, 3)).toBe(true);
        for (const position of positions)
            for (const type of types) expect(list.schedule(position, type, 3)).toBe(false);
        expect(list.count()).toBe(12);

        list.restore(positions[1]!, 'lava', null);
        list.clearAt(positions[2]!);
        const queued = positions.map((position) => types.filter((type) => list.hasScheduledTick(position, type)));
        expect(queued).toEqual([types, ['water', 'fire'], [], types]);

        // What a handler is told still runs this game tick is the rest of the batch.
        const rest = list.ticksInChunk(0, 0).length + list.ticksInChunk(64, 0).length;
        expect(rest).toBe(8);
        let left = rest;
        list.tick(3, () => {
            left--;
            const waiting = positions.flatMap((position) =>
                types.filter((type) => list.willTickThisTick(position, type))
            );
            expect(waiting).toHaveLength(left);
        });
        expect(left).toBe(0);
    });

    it('drops queued ticks at a position that was cleared', () => {
        const list = new TickList();
        list.schedule(at(0), 'minecraft:fire', 1);
        list.schedule(at(1), 'minecraft:fire', 1);
        list.clearAt(at(0));

        expect(drain(list, 1)).toEqual(['minecraft:fire@1']);
        expect(list.hasScheduledTick(at(0), 'minecraft:fire')).toBe(false);
    });

    it('reports each tick queued, drained and cleared, in order', () => {
        const list = new TickList();
        const changes: TickListChange[] = [];
        list.observer = (change) => void changes.push(change);
        list.schedule(at(0), 'minecraft:water', 2);
        list.schedule(at(0), 'minecraft:water', 5);
        list.schedule(at(1), 'minecraft:fire', 3, TICK_PRIORITIES.HIGH);
        list.tick(2, () => list.schedule(at(2), 'minecraft:water', 4));
        list.clearAt(at(1));

        expect(changes.map(({ at: { x }, type, before, after }) => [x, type, before, after])).toEqual([
            [0, 'minecraft:water', null, { triggerTick: 2, priority: 0, subTickOrder: 0 }],
            [1, 'minecraft:fire', null, { triggerTick: 3, priority: -1, subTickOrder: 1 }],
            [0, 'minecraft:water', { triggerTick: 2, priority: 0, subTickOrder: 0 }, null],
            [2, 'minecraft:water', null, { triggerTick: 4, priority: 0, subTickOrder: 2 }],
            [1, 'minecraft:fire', { triggerTick: 3, priority: -1, subTickOrder: 1 }, null]
        ]);
    });

    it('reaches the same queue by restoring the reported changes, and back by restoring their before-values', () => {
        const live = new TickList();
        const changes: TickListChange[] = [];
        live.observer = (change) => void changes.push(change);
        for (let x = 0; x < 6; x += 1) live.schedule(at(x), 'minecraft:water', 1 + (x % 3), x % 2);
        live.tick(1, (tick) => live.schedule(at(tick.at.x + 10), 'minecraft:lava', 4));
        live.clearAt(at(2));

        const replayed = new TickList();
        for (const { at: position, type, after } of changes) replayed.restore(position, type, after);
        expect(replayed.snapshot()).toEqual(live.snapshot());
        expect(changes.length).toBeGreaterThan(0);

        for (const { at: position, type, before } of [...changes].reverse()) replayed.restore(position, type, before);
        expect(replayed.snapshot()).toEqual([]);
        // A restore is not reported, and a tick queued after it sorts after every restored one.
        replayed.restore(at(0), 'minecraft:water', { triggerTick: 1, priority: 0, subTickOrder: 40 });
        replayed.schedule(at(1), 'minecraft:water', 1);
        expect(replayed.snapshot().map((tick) => tick.subTickOrder)).toEqual([40, 41]);
        // Six queued, the two due on tick 1 drained, the two they queued, and one cleared.
        expect(changes).toHaveLength(11);
    });

    it('keeps a queued tick where it was scheduled when the caller moves its position', () => {
        const list = new TickList();
        // The caller's own object, which the readonly parameter type does not stop it changing.
        const position = { x: 3, y: 0, z: 0 };
        list.schedule(position, 'minecraft:water', 1);
        position.x = 9;

        expect(list.hasScheduledTick(at(3), 'minecraft:water')).toBe(true);
        list.restore(at(3), 'minecraft:water', null);
        expect(list.count()).toBe(0);
        list.restore(at(3), 'minecraft:water', { triggerTick: 2, priority: 0, subTickOrder: 0 });
        expect(list.snapshot().map((tick) => tick.at)).toEqual([at(3)]);
    });

    it('uses the jar budget of 65536 ticks per list by default', () => {
        expect(MAX_SCHEDULED_TICKS_PER_TICK).toBe(65536);
    });
});

describe('a chunk leaving the tick list', () => {
    const at = (x: number, y: number, z: number): BlockPosition => ({ x, y, z });

    it('takes every tick of the chunk off and leaves the other chunks queued in drain order', () => {
        const list = new TickList();
        list.schedule(at(1, 64, 1), 'minecraft:water', 5);
        list.schedule(at(15, 10, 15), 'minecraft:lava', 3);
        list.schedule(at(16, 64, 0), 'minecraft:water', 4);
        list.schedule(at(-1, 64, 0), 'minecraft:water', 2);

        expect(
            list
                .ticksInChunk(0, 0)
                .map((tick) => tick.type)
                .sort()
        ).toEqual(['minecraft:lava', 'minecraft:water']);
        expect(list.hasTicksInChunk(0, 0)).toBe(true);
        expect(list.hasTicksInChunk(5, 5)).toBe(false);
        expect(list.clearChunk(0, 0)).toBe(2);

        expect(list.count()).toBe(2);
        expect(list.ticksInChunk(0, 0)).toEqual([]);
        expect(list.hasTicksInChunk(0, 0)).toBe(false);
        expect(list.hasScheduledTick(at(1, 64, 1), 'minecraft:water')).toBe(false);
        expect(list.snapshot().map((tick) => tick.at)).toEqual([at(-1, 64, 0), at(16, 64, 0)]);

        const ran: BlockPosition[] = [];
        list.tick(10, (tick) => ran.push(tick.at));
        // A due batch runs in schedule order, Java's intra-tick drain order.
        expect(ran).toEqual([at(16, 64, 0), at(-1, 64, 0)]);
    });

    it('reports the ticks it takes off in the order they were queued, held or not', () => {
        const list = new TickList();
        list.schedule(at(3, 70, 4), 'minecraft:water', 8);
        list.schedule(at(1, 70, 1), 'minecraft:water', 2);
        list.schedule(at(2, 70, 2), 'minecraft:lava', 5);
        list.tick(
            2,
            () => {},
            undefined,
            () => false
        );
        const reported: number[] = [];
        list.observer = (change) => reported.push(change.at.x);

        expect(list.clearChunk(0, 0)).toBe(3);

        expect(reported).toEqual([3, 1, 2]);
        expect(list.count()).toBe(0);
        expect(
            list.tick(
                20,
                () => {},
                undefined,
                () => true
            )
        ).toBe(0);
    });

    it('reports each tick it takes off and lets the same tick be scheduled again', () => {
        const list = new TickList();
        const changes: TickListChange[] = [];
        list.schedule(at(3, 70, 4), 'minecraft:water', 8);
        list.observer = (change) => changes.push(change);

        list.clearChunk(0, 0);
        expect(changes).toEqual([
            {
                at: at(3, 70, 4),
                type: 'minecraft:water',
                before: { triggerTick: 8, priority: TICK_PRIORITIES.NORMAL, subTickOrder: 0 },
                after: null
            }
        ]);

        // The reload schedules it again; the taken-off copy must not run beside it.
        expect(list.schedule(at(3, 70, 4), 'minecraft:water', 9)).toBe(true);
        const ran: number[] = [];
        list.tick(20, (tick) => ran.push(tick.triggerTick));
        expect(ran).toEqual([9]);
    });

    it('touches only the leaving chunk, however many ticks other chunks hold', () => {
        const list = new TickList();
        for (let x = 0; x < 2000; x++) list.schedule(at(32 + x, 64, 0), 'minecraft:water', 100);
        list.schedule(at(2, 64, 2), 'minecraft:water', 100);
        const changes: TickListChange[] = [];
        list.observer = (change) => changes.push(change);

        // Counted, not timed: one tick left, so one change is reported and one tick is gone.
        expect(list.clearChunk(0, 0)).toBe(1);
        expect(changes).toHaveLength(1);
        expect(list.count()).toBe(2000);
        expect(list.clearChunk(0, 0)).toBe(0);
    });
});

describe('TickScheduler', () => {
    it('snapshots block and fluid queues separately', () => {
        const scheduler = new TickScheduler();
        scheduler.list('fluid').schedule(at(0), 'minecraft:water', 4);
        scheduler.list('block').schedule(at(1), 'minecraft:repeater', 3);

        expect(scheduler.snapshot()).toEqual({
            block: [{ type: 'minecraft:repeater', at: at(1), triggerTick: 3, priority: 0, subTickOrder: 0 }],
            fluid: [{ type: 'minecraft:water', at: at(0), triggerTick: 4, priority: 0, subTickOrder: 0 }]
        });
    });

    it('tells an observer which list each change was made to', () => {
        const scheduler = new TickScheduler();
        const kinds: string[] = [];
        scheduler.observe((kind, change) => void kinds.push(`${kind}:${change.type}`));
        scheduler.list('fluid').schedule(at(0), 'minecraft:water', 1);
        scheduler.list('block').schedule(at(1), 'minecraft:repeater', 1);
        scheduler.tick(1, () => {});
        scheduler.observe(undefined);
        scheduler.list('block').schedule(at(2), 'minecraft:repeater', 3);

        expect(kinds).toEqual([
            'fluid:minecraft:water',
            'block:minecraft:repeater',
            'block:minecraft:repeater',
            'fluid:minecraft:water'
        ]);
    });

    it('runs every block tick before any fluid tick, as ServerLevel.tick does', () => {
        const scheduler = new TickScheduler();
        scheduler.list('fluid').schedule(at(0), 'minecraft:water', 1, TICK_PRIORITIES.EXTREMELY_HIGH);
        scheduler.list('block').schedule(at(1), 'minecraft:repeater', 1, TICK_PRIORITIES.EXTREMELY_LOW);

        const ran: string[] = [];
        const count = scheduler.tick(1, (kind, tick) => ran.push(`${kind}:${tick.type}`));

        expect(ran).toEqual(['block:minecraft:repeater', 'fluid:minecraft:water']);
        expect(count).toBe(2);
    });

    it('runs a whole batch without reading the clock', () => {
        const scheduler = new TickScheduler();
        for (let x = 0; x < 5; x += 1) {
            scheduler.list('block').schedule(at(x), 'minecraft:oak_leaves', 1, TICK_PRIORITIES.NORMAL);
            scheduler.list('fluid').schedule(at(x), 'minecraft:water', 1, TICK_PRIORITIES.NORMAL);
        }

        // A clock read would throw here, so a pass that consults one cannot finish.
        const clock = vi.spyOn(performance, 'now').mockImplementation(() => {
            throw new Error('the tick list read the clock');
        });
        try {
            expect(scheduler.tick(1, () => {}, 3)).toBe(6);
            expect(scheduler.tick(2, () => {}, 3)).toBe(4);
        } finally {
            clock.mockRestore();
        }
    });
});
