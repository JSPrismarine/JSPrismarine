/**
 * What a world does when several callers want the same chunk at once.
 *
 * Worth its own file because the answer used to be "generate it once per caller". A chunk is
 * asked for from the preload, from every player whose view distance reaches it, and from the
 * engine systems, and those arrive in the same turn far more often than not.
 */
import type { GenerationPriority } from '@jsprismarine/chunkgen';
import type { Logger } from '@jsprismarine/logger';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Config } from '../config/Config';
import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import { inertEntityRuntime, testContent } from '../testing/entityServer';
import type Server from '../Server';
import { stub, stubOf } from '../testing/stub.test.helper';
import Chunk from './chunk/Chunk';
import type { DimensionType } from './DimensionType';
import { Dimensions } from './DimensionType';
import type { Generator } from './Generator';
import type { ChunkAdmissionRecord } from './ChunkAdmissions';
import { ChunkCompletionQueue } from './ChunkCompletionQueue';
import type { ChunkCompletionScheduler } from './ChunkCompletionQueue';
import { runInTick } from './TickContext';
import { trackTickWaits } from './TickWaits';
import BaseProvider from './providers/BaseProvider';
import { World } from './World';
import { WorldSystems } from './WorldSystems';
import { encodeSubChunk } from './providers/leveldb/SubChunkCodec';
import { TEST_OVERWORLD_STEM, fakeLevel } from '../testing/level';

/** A world whose provider counts its reads and answers only when the test lets it. */
const testWorld = (
    readChunk: BaseProvider['readChunk'],
    generator: Generator = stub<Generator>({}),
    completionQueue?: ChunkCompletionScheduler
) => {
    const logger = stub<Logger>({
        info: () => {},
        warn: () => {},
        error: () => {},
        debug: () => {},
        verbose: () => {}
    });

    const server = stub<Server>({
        getLogger: () => logger,
        getConfig: () => stub<Config>({ getEntityTrackingInterval: () => 20 }),
        getContent: () => testContent(),
        getEntityRuntime: () => inertEntityRuntime()
    });

    return new World({
        name: 'chunk-request-test',
        path: 'chunk-request-test',
        server,
        level: fakeLevel({ server, provider: stubOf(BaseProvider, { readChunk, writeChunk: async () => {} }) }),
        stem: TEST_OVERWORLD_STEM,
        generator,
        ...(completionQueue === undefined ? {} : { completionQueue })
    });
};

/** A promise with its resolver, so a test decides when the provider answers. */
const deferred = <T>(): { promise: Promise<T>; resolve: (value: T) => void } => {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((settle) => {
        resolve = settle;
    });

    return { promise, resolve };
};

/** A few turns of the microtask queue, enough for a provider that answers at once. */
const turns = async (): Promise<void> => {
    for (let turn = 0; turn < 10; turn++) await Promise.resolve();
};

describe('world chunk requests', () => {
    afterEach(() => vi.restoreAllMocks());

    it('generates a chunk once when several callers ask for it in the same turn', async () => {
        const gate = deferred<void>();
        const readChunk = vi.fn(async (_dimension: DimensionType, x: number, z: number) => {
            await gate.promise;
            return new Chunk(x, z, new Map(), Dimensions.Overworld);
        });
        const world = testWorld(readChunk);

        const asked = Promise.all([world.getChunk(4, 4), world.getChunk(4, 4), world.getChunk(4, 4)]);
        gate.resolve();
        const chunks = await asked;

        expect(readChunk).toHaveBeenCalledTimes(1);
        // The same instance, not three that happen to hold the same blocks: a caller that
        // writes a block into one has to be writing into the one everybody else is reading.
        expect(chunks[1]).toBe(chunks[0]);
        expect(chunks[2]).toBe(chunks[0]);
    });

    it('keeps different chunks apart while both are in flight', async () => {
        const gate = deferred<void>();
        const readChunk = vi.fn(async (_dimension: DimensionType, x: number, z: number) => {
            await gate.promise;
            return new Chunk(x, z, new Map(), Dimensions.Overworld);
        });
        const world = testWorld(readChunk);

        const asked = Promise.all([world.getChunk(1, 1), world.getChunk(2, 2)]);
        gate.resolve();
        const [first, second] = await asked;

        expect(readChunk).toHaveBeenCalledTimes(2);
        expect([first!.getX(), second!.getX()]).toEqual([1, 2]);
    });

    it('answers from memory once the chunk has arrived, without asking again', async () => {
        const readChunk = vi.fn(
            async (_dimension: DimensionType, x: number, z: number) => new Chunk(x, z, new Map(), Dimensions.Overworld)
        );
        const world = testWorld(readChunk);

        const first = await world.getChunk(7, 7);
        const second = await world.getChunk(7, 7);

        expect(readChunk).toHaveBeenCalledTimes(1);
        expect(second).toBe(first);
    });

    it('packs provider chunks before publishing them to the loaded world', async () => {
        const chunk = new Chunk(0, 0, new Map(), Dimensions.Overworld);
        const stone = BlockRuntimeIds.getByName('minecraft:stone');
        const dirt = BlockRuntimeIds.getByName('minecraft:dirt');
        chunk.setBlockRuntimeId(4, -60, 9, stone);
        chunk.setBlockRuntimeId(5, -59, 10, dirt);

        const levelChunk = chunk.networkSerialize();
        const persistent = Array.from(chunk.getSubChunkEntries(), ([index, subChunk]) =>
            encodeSubChunk(subChunk, index)
        );
        const storage = chunk.getSubChunk(-4)!.getStorages()[0]!;
        expect(storage.getIndexStorageByteLength()).toBe(4096);

        const world = testWorld(async () => chunk);
        const loaded = await world.getChunk(0, 0);

        expect(loaded).toBe(chunk);
        expect(storage.getIndexStorageByteLength()).toBeLessThan(4096);
        expect(loaded.networkSerialize()).toEqual(levelChunk);
        expect(Array.from(loaded.getSubChunkEntries(), ([index, subChunk]) => encodeSubChunk(subChunk, index))).toEqual(
            persistent
        );
        expect(loaded.getBlockRuntimeId(4, -60, 9)).toBe(stone);
        expect(loaded.getBlockRuntimeId(5, -59, 10)).toBe(dirt);

        loaded.setBlockRuntimeId(6, -58, 11, stone);
        expect(loaded.getBlockRuntimeId(6, -58, 11)).toBe(stone);
    });

    it('passes the urgency a caller asked with down to the provider', async () => {
        const seen: Array<GenerationPriority | undefined> = [];
        const readChunk: BaseProvider['readChunk'] = async (_dimension, x, z, _seed, _generator, _config, options) => {
            seen.push(options?.urgency);
            return new Chunk(x, z, new Map(), Dimensions.Overworld);
        };
        const world = testWorld(readChunk);

        await world.getChunk(0, 0, { urgency: 'idle' });
        await world.getChunk(1, 0, { urgency: 'soon' });
        await world.getChunk(2, 0);

        expect(seen).toEqual(['idle', 'soon', undefined]);
    });

    it('moves a chunk already in flight up when a caller wants it more', async () => {
        const gate = deferred<void>();
        const raised: Array<[number, number, GenerationPriority]> = [];
        const generator = stub<Generator>({
            raiseUrgency: (cx, cz, urgency) => void raised.push([cx, cz, urgency])
        });
        const world = testWorld(async (_dimension, x, z) => {
            await gate.promise;
            return new Chunk(x, z, new Map(), Dimensions.Overworld);
        }, generator);

        const slow = world.getChunk(5, 6, { urgency: 'idle' });
        // The second caller joins the load the first started, so the only way it can be
        // served sooner is for that load to change bands.
        const urgent = world.getChunk(5, 6, { urgency: 'immediate' });
        gate.resolve();
        await Promise.all([slow, urgent]);

        expect(raised).toEqual([[5, 6, 'immediate']]);
    });

    it('keeps a ready chunk out of the loaded set until the input step admits it', async () => {
        const queue = new ChunkCompletionQueue(undefined, { tick: () => 40 });
        const records: ChunkAdmissionRecord[] = [];
        queue.admissions.setRecorder({ record: (record) => void records.push(record) });
        queue.activate();
        const lit: string[] = [];
        vi.spyOn(WorldSystems.prototype, 'onChunkLoaded').mockImplementation((x, z) => void lit.push(`${x},${z}`));
        const world = testWorld(
            async (_dimension, x, z) => new Chunk(x, z, new Map(), Dimensions.Overworld),
            stub<Generator>({}),
            queue
        );

        let ready = false;
        const background = world.getChunk(5, 6, { urgency: 'idle' }).then((chunk) => {
            ready = true;
            return chunk;
        });
        await turns();

        // Read, and waiting only for a tick: not in the world, and not counted as loading.
        expect(world.getLoadedChunk(5, 6)).toBeNull();
        expect(world.getPendingChunkLoadCount()).toBe(0);
        expect(queue.admissions.pending).toBe(1);
        expect(lit).toEqual([]);
        expect(ready).toBe(false);

        expect(await queue.admissions.admit(41)).toBe(1);
        const chunk = await background;
        expect(world.getLoadedChunk(5, 6)).toBe(chunk);
        // Lighting and the fluid scan are part of the admission, not later work.
        expect(lit).toEqual(['5,6']);
        expect(queue.snapshot().byLabel['chunk-fluids']?.completed).toBe(1);
        expect(records).toEqual([
            expect.objectContaining({
                tick: 41,
                world: 'chunk-request-test/minecraft:overworld',
                change: 'enter',
                x: 5,
                z: 6,
                step: 'input',
                digest: expect.stringMatching(/^[0-9a-f]{64}$/)
            })
        ]);
    });

    it('holds a chunk a tick asks for until an input step admits it, since no tick waits for one', async () => {
        const queue = new ChunkCompletionQueue();
        queue.activate();
        vi.spyOn(WorldSystems.prototype, 'onChunkLoaded').mockImplementation(() => {});
        const world = testWorld(
            async (_dimension, x, z) => new Chunk(x, z, new Map(), Dimensions.Overworld),
            stub<Generator>({}),
            queue
        );

        const asked = runInTick(() => world.getChunk(1, 1));
        await turns();
        expect(world.getLoadedChunk(1, 1)).toBeNull();
        expect(queue.admissions.pending).toBe(1);

        expect(queue.admissions.admit(1)).toBe(1);
        expect(world.getLoadedChunk(1, 1)).toBe(await asked);
        expect(queue.admissions.snapshot()).toMatchObject({ pending: 0, admitted: 1, admittedIdle: 0 });
    });

    it('tells the waiting work that it is parked on a tick until the chunk is admitted', async () => {
        const queue = new ChunkCompletionQueue();
        queue.activate();
        vi.spyOn(WorldSystems.prototype, 'onChunkLoaded').mockImplementation(() => {});
        const gate = deferred<void>();
        const world = testWorld(
            async (_dimension, x, z) => {
                await gate.promise;
                return new Chunk(x, z, new Map(), Dimensions.Overworld);
            },
            stub<Generator>({}),
            queue
        );
        let parks = 0;
        const tracker = { park: () => void parks++, unpark: () => void parks-- };

        const waiting = trackTickWaits(tracker, () => world.getChunk(4, 4));
        await turns();
        // Still reading: that waits on the provider, not on a tick.
        expect(parks).toBe(0);
        expect(world.getPendingChunkLoadCount()).toBe(1);

        gate.resolve();
        await turns();
        expect(parks).toBe(1);

        await queue.admissions.admit(1);
        await waiting;
        expect(parks).toBe(0);
    });

    it('takes an unloaded chunk out of the world at the input step, not when its save finishes', async () => {
        const queue = new ChunkCompletionQueue(undefined, { tick: () => 9 });
        const records: ChunkAdmissionRecord[] = [];
        queue.admissions.setRecorder({ record: (record) => void records.push(record) });
        vi.spyOn(WorldSystems.prototype, 'onChunkLoaded').mockImplementation(() => {});
        const world = testWorld(
            async (_dimension, x, z) => new Chunk(x, z, new Map(), Dimensions.Overworld),
            stub<Generator>({}),
            queue
        );
        const chunk = await world.getChunk(7, 7);
        queue.activate();

        const unloading = world['unloadChunks']([chunk]);
        await turns();
        expect(world.getLoadedChunk(7, 7)).toBe(chunk);

        await queue.admissions.admit(10);
        await unloading;
        expect(world.getLoadedChunk(7, 7)).toBeNull();
        expect(records.map(({ change, tick, step }) => [change, tick, step])).toEqual([
            ['enter', 9, 'inline'],
            ['leave', 10, 'input']
        ]);
    });

    it('schedules the fluid ticks a chunk brings, where fluid still stands, and scans for nothing else', async () => {
        const water = BlockRuntimeIds.getByName('minecraft:water');
        const readChunk = vi.fn(async (_dimension: DimensionType, x: number, z: number) => {
            const chunk = new Chunk(x, z, new Map(), Dimensions.Overworld);
            // Water over air, which used to be found and ticked whether Java ticks it or not.
            chunk.setBlockRuntimeId(1, 70, 1, water);
            chunk.setBlockRuntimeId(4, 64, 4, water);
            chunk.getPendingFluidTicks().push(
                { x: x * 16 + 4, y: 64, z: z * 16 + 4, delay: 0 },
                // Generation asked for it, but something took the fluid's place since.
                { x: x * 16 + 6, y: 64, z: z * 16 + 6, delay: 0 }
            );
            return chunk;
        });
        const world = testWorld(readChunk);

        const chunk = await world.getChunk(2, 3);

        const scheduled = world
            .getSystems()
            .ticks.list('fluid')
            .snapshot()
            .map(({ at, type }) => ({ ...at, type }));
        expect(scheduled).toEqual([{ x: 36, y: 64, z: 52, type: 'minecraft:water' }]);
        // Handed over once, so a chunk that stays in memory does not schedule them again.
        expect(chunk.getPendingFluidTicks()).toEqual([]);
    });

    it("schedules a waterlogged block's water from the liquid layer, where Java's fluid state is", async () => {
        const water = BlockRuntimeIds.getByName('minecraft:water');
        const fence = BlockRuntimeIds.getByName('minecraft:oak_fence');
        const readChunk = vi.fn(async (_dimension: DimensionType, x: number, z: number) => {
            const chunk = new Chunk(x, z, new Map(), Dimensions.Overworld);
            chunk.setBlockRuntimeId(4, 64, 4, fence);
            chunk.setBlockRuntimeId(4, 64, 4, water, 1);
            // A fence with nothing in its liquid layer holds no water to tick.
            chunk.setBlockRuntimeId(6, 64, 6, fence);
            chunk
                .getPendingFluidTicks()
                .push(
                    { x: x * 16 + 4, y: 64, z: z * 16 + 4, delay: 0 },
                    { x: x * 16 + 6, y: 64, z: z * 16 + 6, delay: 0 }
                );
            return chunk;
        });
        const world = testWorld(readChunk);

        await world.getChunk(2, 3);

        const scheduled = world
            .getSystems()
            .ticks.list('fluid')
            .snapshot()
            .map(({ at, type }) => ({ ...at, type }));
        expect(scheduled).toEqual([{ x: 36, y: 64, z: 52, type: 'minecraft:water' }]);
        expect(world.loadedLiquidAt(36, 64, 52)).toEqual({ name: 'minecraft:water', states: { liquid_depth: 0 } });
        expect(world.loadedLiquidAt(38, 64, 54)).toBeUndefined();
    });

    it("runs a chunk's fluid ticks only while its eight neighbors are loaded", async () => {
        const world = testWorld(async (_dimension, x, z) => new Chunk(x, z, new Map(), Dimensions.Overworld));
        const systems = world.getSystems();
        const fluids = systems.ticks.list('fluid');
        const schedule = (tick: number) => fluids.schedule({ x: 36, y: 64, z: 52 }, 'minecraft:water', tick);
        for (let x = 1; x <= 3; x++) for (let z = 2; z <= 4; z++) if (x !== 3 || z !== 4) await world.getChunk(x, z);

        schedule(1);
        expect(systems.tick(1).scheduled).toBe(0);
        // Loaded, and no neighbor of the waiting chunk.
        await world.getChunk(5, 3);
        expect(systems.tick(2).scheduled).toBe(0);
        await world.getChunk(3, 4);
        expect(systems.tick(3).scheduled).toBe(1);

        // Waits again once a neighbor left, until it is back.
        expect(world.replayChunkLeave(1, 2)).toBe(true);
        schedule(4);
        expect(systems.tick(4).scheduled).toBe(0);
        await world.getChunk(1, 2);
        expect(systems.tick(5).scheduled).toBe(1);
        expect(fluids.count()).toBe(0);
    });

    it('settles the blocks a chunk brings shape updates for, once the chunks beside them are loaded', async () => {
        const water = BlockRuntimeIds.getByName('minecraft:water');
        const torch = BlockRuntimeIds.getByName('minecraft:torch');
        const readChunk = vi.fn(async (_dimension: DimensionType, x: number, z: number) => {
            const chunk = new Chunk(x, z, new Map(), Dimensions.Overworld);
            if (x !== 2 || z !== 3) return chunk;
            chunk.setBlockRuntimeId(5, 64, 5, torch);
            chunk.setBlockRuntimeId(4, 64, 4, water);
            chunk.setBlockRuntimeId(0, 64, 5, torch);
            chunk.getPendingShapeUpdates().push(
                { x: 37, y: 64, z: 53 },
                // A fluid block's mark is its tick alone, as Java leaves a `LiquidBlock` be.
                { x: 36, y: 64, z: 52 },
                // On the west edge, beside chunk 1,3.
                { x: 32, y: 64, z: 53 }
            );
            return chunk;
        });
        const world = testWorld(readChunk);
        const settled: string[] = [];
        vi.spyOn(testContent().world.blockWorld, 'updateShape').mockImplementation((at) => {
            settled.push(`${at.x},${at.y},${at.z}`);
        });

        const chunk = await world.getChunk(2, 3);

        expect(settled).toEqual(['37,64,53']);
        expect(chunk.getPendingShapeUpdates()).toEqual([{ x: 32, y: 64, z: 53 }]);

        // The north and south sides of the edge block are in its own chunk; only the west one waits.
        await world.getChunk(1, 3);

        expect(settled).toEqual(['37,64,53', '32,64,53']);
        expect(chunk.getPendingShapeUpdates()).toEqual([]);
    });

    describe('settling a freshly generated chunk', () => {
        /** A provider that generates every chunk it is asked for, as one with no stored chunks does. */
        const generating = (pendingAt?: { x: number; z: number }) =>
            vi.fn(async (_dimension: DimensionType, x: number, z: number) => {
                const chunk = new Chunk(x, z, new Map(), Dimensions.Overworld);
                if (pendingAt !== undefined && pendingAt.x === x && pendingAt.z === z) {
                    chunk.setBlockRuntimeId(4, 64, 4, BlockRuntimeIds.getByName('minecraft:water'));
                    chunk.getPendingFluidTicks().push({ x: x * 16 + 4, y: 64, z: z * 16 + 4, delay: 0 });
                }
                chunk.markFreshlyGenerated();
                return chunk;
            });

        const loadAround = async (world: World, radius: number): Promise<void> => {
            const loads: Promise<Chunk>[] = [];
            for (let x = -radius; x <= radius; x++)
                for (let z = -radius; z <= radius; z++) loads.push(world.getChunk(x, z));
            await Promise.all(loads);
        };

        it('settles a generated chunk, and not one read from storage', async () => {
            const world = testWorld(generating());
            await world.getChunk(0, 0);
            expect(world.isChunkSettling(0, 0)).toBe(true);

            const stored = testWorld(async (_dimension, x, z) => new Chunk(x, z, new Map(), Dimensions.Overworld));
            await stored.getChunk(0, 0);
            expect(stored.isChunkSettling(0, 0)).toBe(false);
        });

        it('ends once the chunk and its eight neighbors are loaded with no fluid tick left', async () => {
            const world = testWorld(generating({ x: 1, z: 0 }));
            await loadAround(world, 2);

            world.releaseSettledChunks(20);

            // Every neighbor loaded and quiet.
            expect(world.isChunkSettling(-1, -1)).toBe(false);
            // A neighbor still has generated water to tick, which may yet pour across the border.
            expect(world.isChunkSettling(0, 0)).toBe(true);
            expect(world.isChunkSettling(1, 0)).toBe(true);
            // On the edge of what is loaded, with neighbors that may yet load and pour into it.
            expect(world.isChunkSettling(2, 2)).toBe(true);
        });

        it('waits for the block updates a neighbor still has queued', async () => {
            const world = testWorld(generating());
            await loadAround(world, 2);

            // A write queues updates around it, as a fluid's or a falling block's does.
            world.setLoadedBlockRuntimeId(20, 64, 20, BlockRuntimeIds.getByName('minecraft:stone'), 0);
            world.releaseSettledChunks(20);

            expect(world.isChunkSettling(0, 0)).toBe(true);
            expect(world.isChunkSettling(-1, -1)).toBe(false);
        });

        it('looks only every twentieth tick', async () => {
            const world = testWorld(generating());
            await loadAround(world, 1);

            world.releaseSettledChunks(19);
            expect(world.isChunkSettling(0, 0)).toBe(true);
            world.releaseSettledChunks(20);
            expect(world.isChunkSettling(0, 0)).toBe(false);
        });
    });

    it('lets a later caller try again after a request failed', async () => {
        let attempt = 0;
        const readChunk = vi.fn(async (_dimension: DimensionType, x: number, z: number) => {
            attempt++;
            if (attempt === 1) throw new Error('the disk said no');
            return new Chunk(x, z, new Map(), Dimensions.Overworld);
        });
        const world = testWorld(readChunk);

        // Both callers see the one failure, rather than the second waiting on a promise that
        // is never going to be replaced.
        const [first, second] = await Promise.allSettled([world.getChunk(3, 9), world.getChunk(3, 9)]);
        expect(first!.status).toBe('rejected');
        expect(second!.status).toBe('rejected');
        expect(readChunk).toHaveBeenCalledTimes(1);

        await expect(world.getChunk(3, 9)).resolves.toBeInstanceOf(Chunk);
        expect(readChunk).toHaveBeenCalledTimes(2);
    });
});
