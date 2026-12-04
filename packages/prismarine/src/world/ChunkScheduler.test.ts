import { describe, expect, it } from 'vitest';

import ChunkSender from '../player/ChunkSender';
import ChunkScheduler from './ChunkScheduler';
import type { ChunkRecipient } from './ChunkScheduler';
import { currentTickWaitTracker } from './TickWaits';

/** A player stand-in: a real queue, and a record of what was delivered. */
const fakeRecipient = (chunks: Array<[number, number]>, costMs = 0, clock?: { now: number }) => {
    const sender = new ChunkSender();
    for (const [x, z] of chunks) sender.enqueue(x, z);

    const delivered: Array<[number, number]> = [];
    const recipient: ChunkRecipient = {
        sender,
        deliver: async (x, z) => {
            delivered.push([x, z]);
            if (clock) clock.now += costMs; // pretend the work took time
        },
        flush: async () => {},
        isConnected: () => true
    };

    return { recipient, delivered, sender };
};

describe('world', () => {
    describe('ChunkScheduler', () => {
        it('sends everything when the budget is generous', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 3);
            const { recipient, delivered } = fakeRecipient([
                [0, 0],
                [1, 0],
                [2, 0]
            ]);
            scheduler.add(recipient);

            const sent = await scheduler.tick();

            expect(sent).toBe(3);
            expect(delivered.length).toBe(3);
        });

        it('passes over a recipient whose own pace takes no more, and serves the rest', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 3);
            const paced = fakeRecipient([
                [0, 0],
                [1, 0]
            ]);
            let allowance = 1;
            paced.recipient.admits = () => allowance > 0;
            const deliver = paced.recipient.deliver;
            paced.recipient.deliver = async (x, z) => {
                allowance -= 1;
                await deliver(x, z);
            };
            const other = fakeRecipient([
                [5, 5],
                [6, 5]
            ]);
            scheduler.add(paced.recipient);
            scheduler.add(other.recipient);

            await scheduler.tick();

            expect(paced.delivered).toEqual([[0, 0]]);
            expect(other.delivered).toHaveLength(2);
            expect(paced.sender.size).toBe(1);
        });

        it('counts a delivery whose chunk waits for the next input step as idle', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 2);
            const admitted: Array<() => void> = [];
            const sender = new ChunkSender();
            sender.enqueue(0, 0);
            scheduler.add({
                sender,
                // A chunk that is ready but held for the input step: the delivery reports the
                // wait as a world load does, through the tracker it runs under.
                deliver: async () => {
                    const tracker = currentTickWaitTracker();
                    await Promise.resolve();
                    tracker?.park();
                    await new Promise<void>((resolve) => void admitted.push(resolve));
                    tracker?.unpark();
                },
                flush: async () => {},
                isConnected: () => true
            });

            // Settles although the delivery has not finished: only a tick moves it on.
            await scheduler.tick();
            await scheduler.settled();
            expect(scheduler.isIdle()).toBe(true);
            expect(admitted).toHaveLength(1);

            // The input step admits the chunk; the delivery moves on from the next microtask.
            admitted[0]!();
            await Promise.resolve();
            expect(scheduler.isIdle()).toBe(false);
            await scheduler.settled();
            expect(scheduler.isIdle()).toBe(true);
        });

        it('settles once the deliveries a tick started have finished, leaving queued chunks for the next', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 1);
            const finish: Array<() => void> = [];
            const sender = new ChunkSender();
            sender.enqueue(0, 0);
            sender.enqueue(1, 0);
            scheduler.add({
                sender,
                deliver: () => new Promise<void>((resolve) => void finish.push(resolve)),
                flush: async () => {},
                isConnected: () => true
            });

            await scheduler.tick();
            expect(scheduler.isIdle()).toBe(false);
            let settled = false;
            const settling = scheduler.settled().then(() => {
                settled = true;
            });
            await Promise.resolve();
            expect(settled).toBe(false);

            finish[0]!();
            await settling;
            // The depth of one held the second chunk back; it waits for a tick, not for this.
            expect(scheduler.isIdle()).toBe(true);
            expect(scheduler.pending).toBe(1);
            expect(finish).toHaveLength(1);
        });

        it('leaves no park listener behind when the deliveries finish without parking', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 1);
            const finish: Array<() => void> = [];
            const sender = new ChunkSender();
            for (let x = 0; x < 3; x++) sender.enqueue(x, 0);
            scheduler.add({
                sender,
                deliver: () => new Promise<void>((resolve) => void finish.push(resolve)),
                flush: async () => {},
                isConnected: () => true
            });

            for (let wait = 0; wait < 3; wait++) {
                await scheduler.tick();
                const settling = scheduler.settled();
                finish[wait]!();
                await settling;
                expect(scheduler['parkListeners']).toHaveLength(0);
            }
            expect(finish).toHaveLength(3);
        });

        it('stops at the budget and resumes on the next tick', async () => {
            // The property the whole design rests on: a long queue costs a bounded amount
            // per tick instead of running to completion and freezing the server.
            const clock = { now: 0 };
            const queued: Array<[number, number]> = [];
            for (let i = 0; i < 100; i++) queued.push([i, 0]);
            const scheduler = new ChunkScheduler(5, () => {}, queued.length);
            const { recipient, delivered } = fakeRecipient(queued, 1, clock);
            scheduler.add(recipient);

            const first = await scheduler.tick(() => clock.now);
            expect(first).toBeLessThanOrEqual(6); // ~5 chunks at 1ms each
            expect(delivered.length).toBe(first);

            clock.now += 50; // next tick
            const second = await scheduler.tick(() => clock.now);
            expect(second).toBeGreaterThan(0);
            expect(delivered.length).toBe(first + second);
        });

        it('shares the budget between players instead of draining one', async () => {
            // Ten players joining together must all start seeing terrain.
            const clock = { now: 0 };
            const scheduler = new ChunkScheduler(10, () => {}, 10);

            const players = Array.from({ length: 10 }, () =>
                fakeRecipient(
                    Array.from({ length: 50 }, (_, i): [number, number] => [i, 0]),
                    1,
                    clock
                )
            );
            for (const player of players) scheduler.add(player.recipient);

            await scheduler.tick(() => clock.now);

            const counts = players.map((player) => player.delivered.length);
            expect(Math.min(...counts)).toBeGreaterThan(0); // nobody starved
            expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
        });

        it('carries the rotation across ticks so the same player is not always first', async () => {
            const clock = { now: 0 };
            const scheduler = new ChunkScheduler(2);

            const a = fakeRecipient(
                [
                    [0, 0],
                    [1, 0],
                    [2, 0]
                ],
                1,
                clock
            );
            const b = fakeRecipient(
                [
                    [0, 1],
                    [1, 1],
                    [2, 1]
                ],
                1,
                clock
            );
            scheduler.add(a.recipient);
            scheduler.add(b.recipient);

            await scheduler.tick(() => clock.now);
            clock.now += 50;
            await scheduler.tick(() => clock.now);

            expect(Math.abs(a.delivered.length - b.delivered.length)).toBeLessThanOrEqual(1);
        });

        it('sends each player their own nearest chunks first', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 3);
            const { recipient, delivered, sender } = fakeRecipient([
                [9, 9],
                [1, 1],
                [5, 5]
            ]);
            sender.setCenter(0, 0);
            scheduler.add(recipient);

            await scheduler.tick();

            expect(delivered).toEqual([
                [1, 1],
                [5, 5],
                [9, 9]
            ]);
        });

        it('ends the pass when every player is held back by the depth, under a clock that never moves', async () => {
            // Two players and a depth of one, the shape of a two-core host: once the first
            // delivery is in flight every other chunk is deferred. A lap of deferrals must end
            // the pass even though the budget is never spent.
            const scheduler = new ChunkScheduler(1000, () => {}, 1);
            const started: Array<[number, number]> = [];
            const player = (chunks: Array<[number, number]>): ChunkRecipient => {
                const sender = new ChunkSender();
                for (const [x, z] of chunks) sender.enqueue(x, z);
                return {
                    sender,
                    deliver: (x, z) => {
                        started.push([x, z]);
                        return new Promise<void>(() => {});
                    },
                    flush: async () => {},
                    isConnected: () => true
                };
            };
            const a = player([
                [0, 0],
                [1, 0]
            ]);
            const b = player([[0, 1]]);
            scheduler.add(a);
            scheduler.add(b);

            expect(await scheduler.tick(() => 0)).toBe(1);
            expect(started).toEqual([[0, 0]]);
            expect(a.sender.isEmpty()).toBe(false);
            expect(b.sender.isEmpty()).toBe(false);
        });

        it('keeps a sender without `enqueue` in order across deferrals', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 1);
            const queue = [
                { x: 0, z: 0 },
                { x: 1, z: 0 },
                { x: 2, z: 0 },
                { x: 3, z: 0 }
            ];
            const started: number[] = [];
            const pending: Array<() => void> = [];
            const recipient: ChunkRecipient = {
                sender: { isEmpty: () => queue.length === 0, next: () => queue.shift() ?? null },
                deliver: (x) => {
                    started.push(x);
                    return new Promise<void>((resolve) => pending.push(resolve));
                },
                flush: async () => {},
                isConnected: () => true
            };
            scheduler.add(recipient);

            for (let tick = 0; tick < 4; tick++) {
                await scheduler.tick(() => 0);
                pending.shift()?.();
                await Promise.resolve();
                await Promise.resolve();
            }

            expect(started).toEqual([0, 1, 2, 3]);
        });

        it('starts more resident chunks in one tick than the generation depth', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 2);
            const sender = new ChunkSender();
            sender.setCenter(0, 0);
            for (const [x, z] of [
                [4, 0],
                [3, 0],
                [2, 0],
                [1, 0],
                [0, 0]
            ])
                sender.enqueue(x!, z!);

            const delivered: Array<[number, number]> = [];
            let generationCalls = 0;
            const recipient: ChunkRecipient = {
                sender,
                tryDeliverLoaded: (x, z) => {
                    delivered.push([x, z]);
                    return { kind: 'queued', queuedBytes: 1024 };
                },
                deliver: async () => {
                    generationCalls++;
                },
                flush: async () => {},
                isConnected: () => true
            };
            scheduler.add(recipient);

            expect(await scheduler.tick()).toBe(5);
            await scheduler.close();

            expect(delivered).toEqual([
                [0, 0],
                [1, 0],
                [2, 0],
                [3, 0],
                [4, 0]
            ]);
            expect(generationCalls).toBe(0);
        });

        it('starts chunks a generator builds inline past the worker depth, up to the inline depth', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 1, 4);
            const sender = new ChunkSender();
            for (let x = 0; x < 10; x++) sender.enqueue(x, 0);
            const pending: Array<() => void> = [];
            const recipient: ChunkRecipient = {
                sender,
                tryDeliverLoaded: () => ({ kind: 'not-loaded', inline: true }),
                deliver: () => new Promise<void>((resolve) => void pending.push(resolve)),
                flush: async () => {},
                isConnected: () => true
            };
            scheduler.add(recipient);

            expect(await scheduler.tick()).toBe(4);
            expect(sender.size).toBe(6);

            // The next tick starts as many as finished, never more than the inline depth.
            for (const resolve of pending.splice(0, 2)) resolve();
            await Promise.resolve();
            await Promise.resolve();
            expect(await scheduler.tick()).toBe(2);

            for (const resolve of pending.splice(0)) resolve();
            await scheduler.close();
        });

        it('keeps chunks that need a worker at the worker depth while inline ones fill theirs', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 1, 3);
            const inlineSender = new ChunkSender();
            const pooledSender = new ChunkSender();
            for (let x = 0; x < 5; x++) {
                inlineSender.enqueue(x, 0);
                pooledSender.enqueue(x, 10);
            }
            const pending: Array<() => void> = [];
            const deliver = () => new Promise<void>((resolve) => void pending.push(resolve));
            const started = { inline: 0, pooled: 0 };
            scheduler.add({
                sender: inlineSender,
                tryDeliverLoaded: () => {
                    started.inline++;
                    return { kind: 'not-loaded', inline: true };
                },
                deliver,
                flush: async () => {},
                isConnected: () => true
            });
            scheduler.add({
                sender: pooledSender,
                tryDeliverLoaded: () => {
                    started.pooled++;
                    return { kind: 'not-loaded' };
                },
                deliver,
                flush: async () => {},
                isConnected: () => true
            });

            // Three inline deliveries and the one a worker depth of one allows.
            expect(await scheduler.tick()).toBe(4);
            expect(inlineSender.size).toBe(2);
            expect(pooledSender.size).toBe(4);

            for (const resolve of pending.splice(0)) resolve();
            await scheduler.close();
        });

        it('keeps resident delivery inside the tick budget while exceeding generation depth', async () => {
            const clock = { now: 0 };
            const scheduler = new ChunkScheduler(5, () => {}, 1);
            const sender = new ChunkSender();
            for (let x = 0; x < 20; x++) sender.enqueue(x, 0);

            const delivered: number[] = [];
            const recipient: ChunkRecipient = {
                sender,
                tryDeliverLoaded: (x) => {
                    delivered.push(x);
                    clock.now += 1;
                    return { kind: 'queued', queuedBytes: 1 };
                },
                deliver: async () => {
                    throw new Error('resident chunks must not enter generation');
                },
                flush: async () => {},
                isConnected: () => true
            };
            scheduler.add(recipient);

            const firstTick = await scheduler.tick(() => clock.now);
            expect(firstTick).toBe(5);
            expect(delivered).toHaveLength(5);
            expect(sender.size).toBe(15);

            clock.now += 50;
            expect(await scheduler.tick(() => clock.now)).toBeGreaterThan(0);
            await scheduler.close();
        });

        it('restores a resident chunk when its recipient has reached the byte limit', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 1);
            const sender = new ChunkSender();
            sender.enqueue(1, 0);
            let hasCapacity = false;
            const recipient: ChunkRecipient = {
                sender,
                tryDeliverLoaded: () => (hasCapacity ? { kind: 'queued', queuedBytes: 1 } : { kind: 'backpressure' }),
                deliver: async () => {
                    throw new Error('a resident chunk must not enter generation');
                },
                flush: async () => {},
                isConnected: () => true
            };
            scheduler.add(recipient);

            expect(await scheduler.tick()).toBe(0);
            expect(sender.has(1, 0)).toBe(true);

            hasCapacity = true;
            expect(await scheduler.tick()).toBe(1);
            expect(sender.has(1, 0)).toBe(false);
            await scheduler.close();
        });

        it('skips a player who is not connected', async () => {
            const scheduler = new ChunkScheduler(1000);
            const { recipient, delivered } = fakeRecipient([[0, 0]]);
            scheduler.add({ ...recipient, isConnected: () => false });

            expect(await scheduler.tick()).toBe(0);
            expect(delivered).toEqual([]);
        });

        it('keeps a player who is not connected yet, and serves them once they are', async () => {
            // The join race: a session registers itself while the player is still being set
            // up, and only counts as connected at the very end of that. A tick landing in
            // between used to delete them from the rotation for good - nothing re-registers,
            // so that player got no chunks at all and sat in the void.
            const scheduler = new ChunkScheduler(1000);
            const { recipient, delivered } = fakeRecipient([
                [0, 0],
                [1, 0]
            ]);

            let online = false;
            scheduler.add({ ...recipient, isConnected: () => online });

            expect(await scheduler.tick()).toBe(0); // skipped, not dropped
            expect(delivered).toEqual([]);

            online = true;
            expect(await scheduler.tick()).toBe(2);
            expect(delivered.length).toBe(2);
        });

        it('serves a player again after a tick in which they were skipped', async () => {
            const scheduler = new ChunkScheduler(1000);
            const a = fakeRecipient([[0, 0]]);
            const b = fakeRecipient([[1, 1]]);

            let bOnline = false;
            scheduler.add(a.recipient);
            scheduler.add({ ...b.recipient, isConnected: () => bOnline });

            await scheduler.tick();
            expect(a.delivered.length).toBe(1);
            expect(b.delivered.length).toBe(0);

            bOnline = true;
            await scheduler.tick();
            expect(b.delivered.length).toBe(1);
        });

        it('forgets a player only when told to', async () => {
            const scheduler = new ChunkScheduler(1000);
            const { recipient } = fakeRecipient([[0, 0]]);
            scheduler.add(recipient);

            scheduler.remove(recipient);
            expect(await scheduler.tick()).toBe(0);
        });

        it('does nothing, cheaply, when every queue is empty', async () => {
            const scheduler = new ChunkScheduler(1000);
            scheduler.add(fakeRecipient([]).recipient);
            scheduler.add(fakeRecipient([]).recipient);

            expect(await scheduler.tick()).toBe(0);
        });

        it('counts the dispatching work, not only the producing', async () => {
            // The point of the change: a chunk already in memory is nearly free to produce
            // but still costs to serialise and compress. While that happened outside the
            // measured window the scheduler timed almost nothing and overran the tick.
            const clock = { now: 0 };
            const scheduler = new ChunkScheduler(5);

            const sender = new ChunkSender();
            for (let i = 0; i < 100; i++) sender.enqueue(i, 0);

            let produced = 0;
            const recipient: ChunkRecipient = {
                sender,
                // Cheap to produce...
                deliver: async () => {
                    produced++;
                    clock.now += 2; // ...but dispatching inside deliver costs
                },
                flush: async () => {},
                isConnected: () => true
            };
            scheduler.add(recipient);

            await scheduler.tick(() => clock.now);

            // 5 ms of budget at 2 ms a chunk: a handful, not the whole hundred.
            expect(produced).toBeLessThanOrEqual(4);
        });

        it('keeps several chunks outstanding rather than awaiting each in turn', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 4);
            const sender = new ChunkSender();
            for (let i = 0; i < 20; i++) sender.enqueue(i, 0);

            let inFlight = 0;
            let peak = 0;
            const release: Array<() => void> = [];
            scheduler.add({
                sender,
                deliver: async () => {
                    inFlight++;
                    peak = Math.max(peak, inFlight);
                    await new Promise<void>((resolve) => release.push(resolve));
                    inFlight--;
                },
                flush: async () => {},
                isConnected: () => true
            });

            const settle = async (): Promise<void> => {
                for (let turn = 0; turn < 8; turn++) await Promise.resolve();
            };

            let started = await scheduler.tick(() => 0);
            await settle();
            expect(peak).toBe(4);

            for (let served = 0; served < 20; served++) {
                release.shift()?.();
                await settle();
                started += await scheduler.tick(() => 0);
                await settle();
            }

            expect(started).toBe(20);
            expect(peak).toBe(4);
        });

        it('returns while a chunk is still being generated', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 1);
            const sender = new ChunkSender();
            sender.enqueue(0, 0);

            let finish: () => void = () => {};
            const generation = new Promise<void>((resolve) => {
                finish = resolve;
            });
            let returned = false;
            let generated = false;
            scheduler.add({
                sender,
                deliver: async () => {
                    await generation;
                    generated = true;
                },
                flush: async () => {},
                isConnected: () => true
            });

            const tick = scheduler.tick().then(() => {
                returned = true;
            });
            await Promise.resolve();
            await Promise.resolve();
            const returnedBeforeGeneration = returned;

            finish();
            await tick;

            expect(returnedBeforeGeneration).toBe(true);
            expect(generated).toBe(true);
        });

        it('does not flush a delivery after its recipient is removed', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 1);
            const sender = new ChunkSender();
            sender.enqueue(0, 0);

            let finish: () => void = () => {};
            const generation = new Promise<void>((resolve) => {
                finish = resolve;
            });
            let flushed = 0;
            const recipient: ChunkRecipient = {
                sender,
                deliver: () => generation,
                flush: async () => {
                    flushed++;
                },
                isConnected: () => true
            };
            scheduler.add(recipient);

            await scheduler.tick();
            scheduler.remove(recipient);
            finish();
            for (let turn = 0; turn < 4; turn++) await Promise.resolve();
            await scheduler.tick();

            expect(flushed).toBe(0);
        });

        it('starts only deliveries that fit the tick budget', async () => {
            const clock = { now: 0 };
            const scheduler = new ChunkScheduler(5, () => {}, 4);
            const sender = new ChunkSender();
            for (let i = 0; i < 20; i++) sender.enqueue(i, 0);

            let finished = 0;
            scheduler.add({
                sender,
                deliver: async () => {
                    clock.now += 3;
                    await Promise.resolve();
                    finished++;
                },
                flush: async () => {},
                isConnected: () => true
            });

            const started = await scheduler.tick(() => clock.now);

            expect(started).toBe(2);
            expect(finished).toBe(started);
            expect(finished).toBeLessThan(20);
        });

        it('flushes a partial batch rather than leaving it for the next tick', async () => {
            const scheduler = new ChunkScheduler(1000);
            const sender = new ChunkSender();
            sender.enqueue(0, 0);

            let flushed = 0;
            scheduler.add({
                sender,
                deliver: async () => {},
                flush: async () => {
                    flushed++;
                },
                isConnected: () => true
            });

            await scheduler.tick();
            expect(flushed).toBe(0);

            await scheduler.tick();
            expect(flushed).toBe(1);
        });

        it('does not flush when it sent nothing', async () => {
            const scheduler = new ChunkScheduler(1000);
            let flushed = 0;
            scheduler.add({
                sender: new ChunkSender(),
                deliver: async () => {},
                flush: async () => {
                    flushed++;
                },
                isConnected: () => true
            });

            await scheduler.tick();
            expect(flushed).toBe(0);
        });

        it('survives a chunk that cannot be produced, and reports it', async () => {
            // A broken chunk is reported without making the scheduler's tick fail.
            const failures: Array<{ x: number; z: number } | undefined> = [];
            const scheduler = new ChunkScheduler(1000, (_error, coord) => failures.push(coord));

            const sender = new ChunkSender();
            sender.enqueue(0, 0);
            scheduler.add({
                sender,
                deliver: () => {
                    throw new Error('generation failed');
                },
                flush: async () => {},
                isConnected: () => true
            });

            await expect(scheduler.tick()).resolves.toBe(1);
            expect(failures).toEqual([{ x: 0, z: 0 }]);
        });

        it('keeps serving everyone else when one player fails', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 3);

            const broken = new ChunkSender();
            broken.enqueue(0, 0);
            scheduler.add({
                sender: broken,
                deliver: async () => {
                    throw new Error('generation failed');
                },
                flush: async () => {},
                isConnected: () => true
            });

            const healthy = fakeRecipient([
                [1, 1],
                [2, 2]
            ]);
            scheduler.add(healthy.recipient);

            expect(await scheduler.tick()).toBe(3);
            expect(healthy.delivered.length).toBe(2);
        });

        it('survives a flush that fails', async () => {
            const failures: unknown[] = [];
            const scheduler = new ChunkScheduler(1000, (error) => failures.push(error));

            const sender = new ChunkSender();
            sender.enqueue(0, 0);
            scheduler.add({
                sender,
                deliver: async () => {},
                flush: async () => {
                    throw new Error('compression failed');
                },
                isConnected: () => true
            });

            await expect(scheduler.tick()).resolves.toBe(1);
            await scheduler.tick();
            expect(failures.length).toBe(1);
        });

        it('sends nothing at all with a zero budget', async () => {
            const scheduler = new ChunkScheduler(0);
            const { recipient, delivered } = fakeRecipient([
                [0, 0],
                [1, 1]
            ]);
            scheduler.add(recipient);

            expect(await scheduler.tick()).toBe(0);
            expect(delivered).toEqual([]);
        });

        it('close waits for a delivery still generating and never flushes it', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 1);
            const sender = new ChunkSender();
            sender.enqueue(0, 0);

            let finish: () => void = () => {};
            const generation = new Promise<void>((resolve) => {
                finish = resolve;
            });
            let flushed = 0;
            scheduler.add({
                sender,
                deliver: () => generation,
                flush: async () => {
                    flushed++;
                },
                isConnected: () => true
            });
            await scheduler.tick();

            let closed = false;
            const closing = scheduler.close().then(() => {
                closed = true;
            });
            for (let turn = 0; turn < 4; turn++) await Promise.resolve();
            const closedBeforeGeneration = closed;

            finish();
            await closing;

            expect(closedBeforeGeneration).toBe(false);
            expect(flushed).toBe(0);
        });

        it('close waits for a flush already dispatching', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 1);
            const sender = new ChunkSender();
            sender.enqueue(0, 0);

            let finish: () => void = () => {};
            const dispatch = new Promise<void>((resolve) => {
                finish = resolve;
            });
            let flushDone = false;
            scheduler.add({
                sender,
                deliver: async () => {},
                flush: async () => {
                    await dispatch;
                    flushDone = true;
                },
                isConnected: () => true
            });
            // First tick delivers; second starts the flush of what the first produced.
            await scheduler.tick();
            for (let turn = 0; turn < 4; turn++) await Promise.resolve();
            await scheduler.tick();

            const closing = scheduler.close();
            finish();
            await closing;

            expect(flushDone).toBe(true);
        });

        it('serves a player added after close, so a reload starts clean', async () => {
            const scheduler = new ChunkScheduler(1000, () => {}, 2);
            const before = fakeRecipient([[0, 0]]);
            scheduler.add(before.recipient);
            await scheduler.close();

            const after = fakeRecipient([[1, 1]]);
            scheduler.add(after.recipient);
            expect(await scheduler.tick()).toBe(1);
            expect(after.delivered).toEqual([[1, 1]]);
            expect(before.delivered).toEqual([]);
        });
    });
});
