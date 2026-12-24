/**
 * The pool's own worker protocol, over the entry the packaged executables embed.
 *
 * Real threads again, because what is checked is what a worker still holds when its next task
 * arrives. The entry is TypeScript in a checkout, so each worker starts from a data URL that
 * installs the `tsx` the server package declares and imports it.
 */
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

import { GenerationPool } from './GenerationPool';
import type { GenerationTask } from './GenerationPool';
import type { GenerationTransport } from './GenerationTransport';
import { HostedGenerationPool } from './HostedGenerationPool';
import { reusableInput } from './reusableInput';

const KEPT_PIPELINE = fileURLToPath(new URL('../test/keptPipeline.mjs', import.meta.url));

const dataUrl = (source: string): string => `data:text/javascript,${encodeURIComponent(source)}`;
const importing = (...modules: string[]): string =>
    dataUrl(modules.map((module) => `await import(${JSON.stringify(module)});`).join('\n'));
const WORKER = importing(
    pathToFileURL(createRequire(new URL('../../prismarine/package.json', import.meta.url)).resolve('tsx')).href,
    new URL('./singleExecutableWorker.ts', import.meta.url).href
);

/** What the fixture answers a task that carries parts with. */
interface Handed {
    readonly threadId: number;
    readonly names: readonly string[];
    readonly kept: readonly boolean[];
    readonly fields: ReadonlyArray<readonly string[]>;
    readonly counts: ReadonlyArray<readonly number[]>;
}

const opened: GenerationTransport[] = [];
const track = <T extends GenerationTransport>(transport: T): T => {
    opened.push(transport);
    return transport;
};

afterEach(async () => {
    await Promise.all(opened.splice(0).map(async (transport) => transport.destroy()));
});

const part = (name: string) => ({ name, blocks: new SharedArrayBuffer(8) });
const PARTS = { a: part('a'), b: part('b'), c: part('c') };

const task = (chunkX: number, ...names: (keyof typeof PARTS)[]): GenerationTask => ({
    status: 'features',
    chunkX,
    chunkZ: 0,
    dimension: 0,
    input: { parts: names.map((name) => reusableInput(name, PARTS[name])) }
});

const handed = async (transport: GenerationTransport, wanted: GenerationTask): Promise<Handed> =>
    // The fixture's own shape, arriving across a boundary the compiler cannot follow.
    (await transport.run(wanted)).payload as Handed;

describe("a worker that speaks the pool's own protocol", () => {
    it('is sent a part once, and handed the same object for every later task that names it', async () => {
        const pool = track(new GenerationPool({ pipeline: KEPT_PIPELINE, worker: WORKER, workers: 1 }));

        expect(await handed(pool, task(0, 'a', 'b'))).toMatchObject({ names: ['a', 'b'], kept: [false, false] });
        expect(await handed(pool, task(1, 'b', 'c'))).toMatchObject({ names: ['b', 'c'], kept: [true, false] });
        expect(await handed(pool, task(2, 'c', 'a', 'b'))).toMatchObject({
            names: ['c', 'a', 'b'],
            kept: [true, true, true]
        });
    });

    it('reads the blocks this thread wrote, without a copy', async () => {
        const pool = track(new GenerationPool({ pipeline: KEPT_PIPELINE, worker: WORKER, workers: 1 }));
        const blocks = new Int32Array(PARTS.a.blocks);
        Atomics.store(blocks, 0, 10);
        Atomics.store(blocks, 1, 5);

        expect((await handed(pool, task(0, 'a'))).counts).toEqual([[11, 5]]);
        expect(Atomics.load(blocks, 0)).toBe(11);
    });

    it('gets a task whose parts it keeps, when others are free too', async () => {
        const pool = track(new GenerationPool({ pipeline: KEPT_PIPELINE, worker: WORKER, workers: 2 }));
        // At once, so the pool starts both workers and each keeps one part.
        const [first, second] = await Promise.all([handed(pool, task(0, 'a')), handed(pool, task(1, 'b'))]);
        expect(first.threadId).not.toBe(second.threadId);

        for (const [name, holder] of [
            ['b', second],
            ['a', first],
            ['b', second]
        ] as const) {
            expect(await handed(pool, task(2, name))).toMatchObject({ threadId: holder.threadId, kept: [true] });
        }
    });

    it('is sent every part when it replaces one that died', async () => {
        const pool = track(new GenerationPool({ pipeline: KEPT_PIPELINE, worker: WORKER, workers: 1 }));
        const before = await handed(pool, task(0, 'a', 'b'));
        await expect(pool.run({ ...task(1), input: 'exit' })).rejects.toThrow();

        const after = await handed(pool, task(2, 'a', 'b'));
        expect(after).toMatchObject({ names: ['a', 'b'], kept: [false, false] });
        expect(after.threadId).not.toBe(before.threadId);
    });

    it('is sent every part again when it answers that it lost one', async () => {
        // Answers a part named by key with a miss, then with the slots of the message that follows.
        const forgetful = dataUrl(`
            import { parentPort } from 'node:worker_threads';
            parentPort.on('message', ({ id, reusable }) => {
                const sent = reusable.map((slot) => slot.sent);
                parentPort.postMessage(
                    sent.includes(false)
                        ? { id, ok: false, error: { name: 'ReusableMissError', message: 'lost' } }
                        : { id, ok: true, result: { payload: sent, transferList: [] } }
                );
            });
        `);
        const pool = track(new GenerationPool({ pipeline: KEPT_PIPELINE, worker: forgetful, workers: 1 }));

        expect((await pool.run(task(0, 'a'))).payload).toEqual([true]);
        expect((await pool.run(task(1, 'a', 'b'))).payload).toEqual([true, true]);
    });

    it('keeps no more parts than its share of what the host keeps', async () => {
        const pool = track(new GenerationPool({ pipeline: KEPT_PIPELINE, worker: WORKER, workers: 384 }));
        const named = (name: string): GenerationTask => ({
            ...task(0),
            input: { parts: [reusableInput(name, part(name))] }
        });
        // Workers start as tasks need them, and tasks one at a time need one.
        for (let index = 0; index < 33; index++) await pool.run(named(`part ${index}`));

        expect(await handed(pool, named('part 32'))).toMatchObject({ kept: [true] });
        expect(await handed(pool, named('part 0'))).toMatchObject({ kept: [false] });
        expect(pool.workers).toBe(1);
    });
});

describe("a host whose workers speak the pool's own protocol", () => {
    it("keeps a tile's blocks in shared memory for its workers and answers with a copy", async () => {
        const hosted = track(new HostedGenerationPool({ pipeline: KEPT_PIPELINE, worker: WORKER, workers: 1 }));
        const built = await hosted.run({
            status: 'terrain',
            chunkX: 0,
            chunkZ: 0,
            dimension: 0,
            input: 'tile',
            keepResult: { key: 'tile', answer: ['name', 'blocks'] }
        });
        const tile = built.payload as { readonly name: string; readonly blocks: ArrayBuffer };
        expect(tile.blocks).toBeInstanceOf(ArrayBuffer);
        expect([...new Int32Array(tile.blocks)]).toEqual([0, 7]);

        const naming = { ...task(1), input: {}, keptInput: { parts: [{ result: { key: 'tile' } }] } };
        expect(await handed(hosted, naming)).toMatchObject({
            names: ['tile'],
            fields: [['name', 'blocks', 'extra']],
            kept: [false],
            counts: [[1, 7]]
        });
        // The worker's count is in memory it still holds, and this process never sent the tile.
        expect(await handed(hosted, naming)).toMatchObject({ kept: [true], counts: [[2, 7]] });
        expect(hosted.reusableValuesSent).toBe(0);
        expect([...new Int32Array(tile.blocks)]).toEqual([0, 7]);
    });

    it('takes a part whose blocks this process shares between its own threads', async () => {
        const hosted = track(new HostedGenerationPool({ pipeline: KEPT_PIPELINE, worker: WORKER, workers: 1 }));
        const own = part('own');
        new Int32Array(own.blocks)[1] = 3;

        const naming = { ...task(0), input: { parts: [reusableInput('own', own)] } };
        expect(await handed(hosted, naming)).toMatchObject({ names: ['own'], counts: [[1, 3]] });
        expect(new Int32Array(own.blocks)[0]).toBe(0);
    });
});
