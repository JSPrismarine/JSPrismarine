/**
 * The host process, driven over a real child.
 *
 * Real processes for the same reason `GenerationPool.test.ts` uses real threads: what is worth
 * checking belongs to the boundary. That the answer is the same through both transports, that a
 * host killed mid-task is replaced and the task retried to the same bytes, that the host's
 * priority really is lowered, that a host that cannot start hands its work to the in-process
 * pool, and that nothing is left running afterwards.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os, { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createGenerationTransport } from './createGenerationTransport';
import { GenerationCanceledError, GenerationPool } from './GenerationPool';
import type { GenerationResult } from './GenerationPool';
import type { GenerationTransport } from './GenerationTransport';
import { compiledHostCommand, HostedGenerationPool } from './HostedGenerationPool';
import { copySharedFields, decodeShared, encodeShared } from './hostProtocol';
import { GENERATION_HOST_ROLE } from './hostRole';
import { REUSABLE_MISS, reusableInput, ReusableMissError } from './reusableInput';

const FAKE_PIPELINE = fileURLToPath(new URL('../test/fakePipeline.mjs', import.meta.url));

const opened: GenerationTransport[] = [];
const track = <T extends GenerationTransport>(transport: T): T => {
    opened.push(transport);
    return transport;
};

afterEach(async () => {
    await Promise.all(opened.splice(0).map(async (transport) => transport.destroy()));
});

/** The bytes a fixture result carries, which is what a digest would hash. */
const bytesOf = (result: GenerationResult): number[] => {
    // The fixture's own shape, arriving across a boundary the compiler cannot follow.
    const payload = result.payload as { blocks: ArrayBuffer; status: string };
    return [...new Int32Array(payload.blocks)];
};

const GRID = Array.from({ length: 12 }, (_unused, index) => [index % 4, Math.trunc(index / 4)] as const);

const runGrid = async (transport: GenerationTransport, order: readonly (readonly [number, number])[]) =>
    Promise.all(
        order.map(async ([chunkX, chunkZ]) => ({
            key: `${chunkX},${chunkZ}`,
            bytes: bytesOf(
                await transport.run({ status: 'terrain', chunkX, chunkZ, dimension: 0, input: chunkX + chunkZ })
            )
        }))
    );

describe('HostedGenerationPool', () => {
    it('gives the same bytes through the host as through the in-process pool, in any order', async () => {
        const hosted = track(new HostedGenerationPool({ pipeline: FAKE_PIPELINE, workers: 2, setup: { seed: 7 } }));
        const local = track(new GenerationPool({ pipeline: FAKE_PIPELINE, workers: 2, setup: { seed: 7 } }));

        const viaHost = await runGrid(hosted, GRID);
        const viaLocal = await runGrid(local, [...GRID].reverse());

        const byKey = (rows: typeof viaHost) => Object.fromEntries(rows.map((row) => [row.key, row.bytes]));
        expect(byKey(viaHost)).toEqual(byKey(viaLocal));
        expect(hosted.hostPid).toBeTypeOf('number');
    }, 60_000);

    it('runs the host at a lowered operating system priority', async () => {
        // The runner's own priority is whatever its host gave it: -10 on GitHub's macOS runners and
        // below normal on Windows. What matters is that starting the host leaves it alone.
        const serverPriority = os.getPriority(process.pid);
        const hosted = track(new HostedGenerationPool({ pipeline: FAKE_PIPELINE, workers: 1 }));
        await hosted.run({ status: 'terrain', chunkX: 0, chunkZ: 0, dimension: 0 });

        expect(hosted.priorityLowered).toBe(true);
        // Windows reports its priority class mapped back onto the same scale.
        expect(os.getPriority(hosted.hostPid!)).toBe(os.constants.priority.PRIORITY_LOW);
        expect(os.getPriority(process.pid)).toBe(serverPriority);
    }, 60_000);

    it('replaces a host killed mid-task and retries the task to the same bytes', async () => {
        const expected = bytesOf(
            await track(new GenerationPool({ pipeline: FAKE_PIPELINE, workers: 1, setup: { spinMs: 400 } })).run({
                status: 'terrain',
                chunkX: 3,
                chunkZ: 4,
                dimension: 0
            })
        );
        const hosted = track(new HostedGenerationPool({ pipeline: FAKE_PIPELINE, workers: 1, setup: { spinMs: 400 } }));
        // Starts the host and builds its worker before the kill, so the kill lands inside a task.
        await hosted.run({ status: 'terrain', chunkX: 0, chunkZ: 0, dimension: 0 });
        const firstPid = hosted.hostPid!;

        const pending = hosted.run({ status: 'terrain', chunkX: 3, chunkZ: 4, dimension: 0 });
        await new Promise((resolve) => setTimeout(resolve, 150));
        process.kill(firstPid, 'SIGKILL');

        expect(bytesOf(await pending)).toEqual(expected);
        expect(hosted.hostPid).not.toBe(firstPid);
        expect(hosted.usingFallback).toBe(false);
    }, 60_000);

    it('hands the worker a reusable part every time, and sends it again to a replacement host', async () => {
        const hosted = track(new HostedGenerationPool({ pipeline: FAKE_PIPELINE, workers: 1 }));
        const task = (chunkX: number) => ({
            status: 'terrain' as const,
            chunkX,
            chunkZ: 0,
            dimension: 0,
            input: { value: reusableInput('tile', 5) }
        });

        // Sent with its value, then by its key alone.
        expect(bytesOf(await hosted.run(task(1)))[3]).toBe(5);
        expect(bytesOf(await hosted.run(task(2)))[3]).toBe(5);
        expect(hosted.reusableValuesSent).toBe(1);
        expect(hosted.reusableSentFor('value')).toEqual({ values: 1, keys: 1 });
        expect(hosted.reusableSentFor('terrain')).toEqual({ values: 0, keys: 0 });

        const firstPid = hosted.hostPid!;
        process.kill(firstPid, 'SIGKILL');
        await vi.waitFor(() => expect(hosted.hostPid).not.toBe(firstPid));

        // The replacement holds nothing, so the value goes again.
        expect(bytesOf(await hosted.run(task(3)))[3]).toBe(5);
        expect(hosted.reusableValuesSent).toBe(2);
        expect(hosted.reusableSentFor('value')).toEqual({ values: 2, keys: 1 });
        expect(hosted.hostPid).not.toBe(firstPid);
        // The in-process pool takes the marker's value too.
        const local = track(new GenerationPool({ pipeline: FAKE_PIPELINE, workers: 1 }));
        expect(bytesOf(await local.run(task(4)))[3]).toBe(5);
    }, 60_000);

    it('keeps a result in the host, and builds it again for a host that does not hold it', async () => {
        const logFile = join(mkdtempSync(join(tmpdir(), 'jsp-host-')), 'runs.log');
        const hosted = track(new HostedGenerationPool({ pipeline: FAKE_PIPELINE, workers: 1, setup: { logFile } }));
        const runsOf = (x: number) =>
            readFileSync(logFile, 'utf8')
                .split('\n')
                .filter((line) => line === `${x}`).length;
        const built = {
            status: 'terrain' as const,
            chunkX: 1,
            chunkZ: 0,
            dimension: 0,
            input: { value: reusableInput('seven', 7) },
            keepResult: { key: 'built', answer: ['status'] }
        };
        const reader = (chunkX: number) => ({
            status: 'features' as const,
            chunkX,
            chunkZ: 0,
            dimension: 0,
            keptInput: { value: { result: { key: 'built', task: built } } }
        });

        expect((await hosted.run(built)).payload).toEqual({ status: 'terrain' });
        expect(bytesOf(await hosted.run(reader(2)))[3]).toBe(7);
        expect(hosted.keptResultsRebuilt).toBe(0);
        expect(runsOf(1)).toBe(1);

        // A replacement host holds nothing, so it runs the task again, once for both readers.
        const firstPid = hosted.hostPid!;
        process.kill(firstPid, 'SIGKILL');
        await vi.waitFor(() => expect(hosted.hostPid).not.toBe(firstPid));
        const readers = await Promise.all([hosted.run(reader(3)), hosted.run(reader(4))]);
        expect(readers.map((result) => bytesOf(result)[3])).toEqual([7, 7]);
        expect(hosted.keptResultsRebuilt).toBe(1);
        expect(runsOf(1)).toBe(2);

        // And so does the host that was told to forget it.
        hosted.forget(['built', 'never kept']);
        expect(bytesOf(await hosted.run(reader(5)))[3]).toBe(7);
        expect(runsOf(1)).toBe(3);
        rmSync(dirname(logFile), { recursive: true, force: true });
    });

    it('builds a result through the tasks that built what it was made from, in a host that never held one', async () => {
        const at = { chunkX: 1, chunkZ: 0, dimension: 0 };
        const tile = {
            ...at,
            status: 'terrain' as const,
            input: { value: reusableInput('seven', 7) },
            keepResult: { key: 'tile', answer: [] }
        };
        const patches = {
            ...at,
            status: 'features' as const,
            keptInput: { value: { result: { key: 'tile', task: tile } } },
            keepResult: { key: 'patches', answer: [] }
        };
        const { value: terrain } = patches.keptInput;
        const own = { result: { key: 'patches', task: patches } };

        // Whichever of the two the task lists first, though the patches are made from the tile.
        for (const keptInput of [
            { value: own, terrain },
            { terrain, value: own }
        ]) {
            const hosted = track(new HostedGenerationPool({ pipeline: FAKE_PIPELINE, workers: 1 }));
            expect(bytesOf(await hosted.run({ ...at, status: 'full', keptInput }))[3]).toBe(7);
            expect(hosted.keptResultsRebuilt).toBe(2);
        }
    });

    it('keeps nothing it builds again for a task whose names were let go of', async () => {
        const logFile = join(mkdtempSync(join(tmpdir(), 'jsp-host-')), 'runs.log');
        const hosted = track(new HostedGenerationPool({ pipeline: FAKE_PIPELINE, workers: 1, setup: { logFile } }));
        const at = { chunkZ: 0, dimension: 0 };
        const tile = {
            ...at,
            chunkX: 1,
            status: 'terrain' as const,
            input: 7,
            keepResult: { key: 'tile', answer: [] }
        };
        const read = async (chunkX: number, forgotten: boolean): Promise<number | undefined> => {
            const result = await hosted.run({
                ...at,
                chunkX,
                status: 'features',
                input: { other: reusableInput('other', 5) },
                keptInput: { value: { result: { key: 'tile', task: tile, forgotten } } }
            });
            return bytesOf(result)[3];
        };

        expect(await read(2, false)).toBe(7);
        expect(await read(3, false)).toBe(7);
        hosted.forget(['tile']);
        expect(await read(4, true)).toBe(7);
        expect(await read(5, true)).toBe(7);

        // Kept for the second reader, then built once for each that still names it.
        const runs = readFileSync(logFile, 'utf8').trim().split('\n');
        expect(runs.filter((line) => line === '1')).toHaveLength(3);
        expect(hosted.keptResultsRebuilt).toBe(3);
        // The host was never named a result it had let go of, which has every value sent again.
        expect(hosted.reusableValuesSent).toBe(1);
        rmSync(dirname(logFile), { recursive: true, force: true });
    });

    it('builds a result whose run failed in the host for the next task that names it', async () => {
        const hosted = track(new HostedGenerationPool({ pipeline: FAKE_PIPELINE, workers: 1 }));
        const at = { chunkX: 1, chunkZ: 0, dimension: 0 };
        const read = async (input: unknown): Promise<GenerationResult> => {
            const result = { key: 'tile', task: { ...at, status: 'terrain' as const, input } };
            return hosted.run({ ...at, status: 'features', keptInput: { value: { result } } });
        };

        // The fixture cannot read this input, so the host keeps nothing, though the server counts on it.
        await expect(read({ value: { blocks: -1 } })).rejects.toThrow('array length');
        expect(bytesOf(await read(7))[3]).toBe(7);
    });

    it('refuses a name that no task builds, as the pool in this process does', async () => {
        const nameless = {
            status: 'features' as const,
            chunkX: 1,
            chunkZ: 0,
            dimension: 0,
            keptInput: { value: { result: { key: 'never built' } } }
        };

        const local = track(new GenerationPool({ pipeline: FAKE_PIPELINE, workers: 1 }));
        await expect(local.run(nameless)).rejects.toMatchObject({ name: REUSABLE_MISS });
        const hosted = track(new HostedGenerationPool({ pipeline: FAKE_PIPELINE, workers: 1 }));
        await expect(hosted.run(nameless)).rejects.toMatchObject({ name: REUSABLE_MISS });
    });

    it('passes an ordinary input shaped like the reusable wire forms through untouched', async () => {
        const hosted = track(new HostedGenerationPool({ pipeline: FAKE_PIPELINE, workers: 1 }));
        const local = track(new GenerationPool({ pipeline: FAKE_PIPELINE, workers: 1 }));
        // A host that read these as protocol would answer a miss for `nothing` and be sent the task
        // again, alone or beside a real marker.
        const ordinary = { put: { __reusablePut: 'x', value: 9 }, ref: { __reusableRef: 'nothing' } };
        const task = (value: unknown) => ({
            status: 'terrain' as const,
            chunkX: 1,
            chunkZ: 0,
            dimension: 0,
            input: { value, ...ordinary }
        });

        expect(bytesOf(await hosted.run(task(6)))).toEqual(bytesOf(await local.run(task(6))));
        const mixed = task(reusableInput('six', 6));
        expect(bytesOf(await hosted.run(mixed))).toEqual(bytesOf(await local.run(mixed)));
        expect(bytesOf(await hosted.run(mixed))[3]).toBe(6);
    }, 60_000);

    it('runs a task submitted during a restart once on the replacement', async () => {
        const logFile = join(mkdtempSync(join(tmpdir(), 'jsp-host-')), 'runs.log');
        const hosted = track(
            new HostedGenerationPool({ pipeline: FAKE_PIPELINE, workers: 1, setup: { spinMs: 300, logFile } })
        );
        await hosted.run({ status: 'terrain', chunkX: 0, chunkZ: 0, dimension: 0 });

        const first = hosted.run({ status: 'terrain', chunkX: 1, chunkZ: 0, dimension: 0 });
        await new Promise((resolve) => setTimeout(resolve, 100));
        process.kill(hosted.hostPid!, 'SIGKILL');
        // Asked for while the replacement is still starting.
        await new Promise((resolve) => setTimeout(resolve, 20));
        const second = hosted.run({ status: 'terrain', chunkX: 2, chunkZ: 0, dimension: 0 });
        await Promise.all([first, second]);

        const started = readFileSync(logFile, 'utf8').trim().split('\n').map(Number);
        const count = (x: number) => started.filter((value) => value === x).length;
        // The first task started on the old host and again on the new one; the second only on the new one.
        expect(count(1)).toBe(2);
        expect(count(2)).toBe(1);
        rmSync(dirname(logFile), { recursive: true, force: true });
    }, 60_000);

    it('runs in process and says why when the host cannot start', async () => {
        const reasons: string[] = [];
        const hosted = track(
            new HostedGenerationPool({
                pipeline: FAKE_PIPELINE,
                workers: 1,
                hostEntry: fileURLToPath(new URL('../test/exitPipeline.mjs', import.meta.url)),
                onFallback: (reason) => reasons.push(reason)
            })
        );

        const built = { status: 'terrain' as const, chunkX: 1, chunkZ: 2, dimension: 0, input: 7 };
        const result = await hosted.run(built);

        expect(bytesOf(result).slice(0, 2)).toEqual([1, 2]);
        expect(hosted.usingFallback).toBe(true);
        expect(reasons).toHaveLength(1);
        // The pool in this process keeps results as the host's does.
        const kept = { ...built, keepResult: { key: 'built', answer: [] } };
        await hosted.run(kept);
        const reader = { ...built, status: 'features' as const, input: {} };
        const named = { ...reader, keptInput: { value: { result: { key: 'built' } } } };
        expect(bytesOf(await hosted.run(named))[3]).toBe(7);
        hosted.forget(['built']);
        await expect(hosted.run(named)).rejects.toThrow(ReusableMissError);
        const again = await hosted.run({ ...reader, keptInput: { value: { result: { key: 'built', task: kept } } } });
        expect(bytesOf(again)[3]).toBe(7);
    }, 60_000);

    it('drops a waiting task on cancel and keeps the class of the refusal', async () => {
        const hosted = track(
            new HostedGenerationPool({ pipeline: FAKE_PIPELINE, workers: 1, inFlight: 1, setup: { spinMs: 300 } })
        );
        await hosted.run({ status: 'terrain', chunkX: 0, chunkZ: 0, dimension: 0 });

        const running = hosted.run({ status: 'terrain', chunkX: 1, chunkZ: 0, dimension: 0 }, 'idle');
        const waiting = hosted.run({ status: 'terrain', chunkX: 2, chunkZ: 0, dimension: 0 }, 'idle');
        const rejected = expect(waiting).rejects.toBeInstanceOf(GenerationCanceledError);
        await new Promise((resolve) => setTimeout(resolve, 100));
        hosted.cancel((task) => task.chunkX !== 2);

        await rejected;
        await expect(running).resolves.toBeDefined();
    }, 60_000);

    it('leaves no host process behind after destroy', async () => {
        const hosted = new HostedGenerationPool({ pipeline: FAKE_PIPELINE, workers: 1 });
        await hosted.run({ status: 'terrain', chunkX: 0, chunkZ: 0, dimension: 0 });
        const pid = hosted.hostPid!;

        await hosted.destroy();

        expect(() => process.kill(pid, 0)).toThrow();
    }, 60_000);
});

describe('a Bun-compiled executable', () => {
    const EMBEDDED_WORKER = 'file:///$bunfs/root/chunkgen/src/singleExecutableWorker.js';
    const EMBEDDED_PIPELINE = 'file:///$bunfs/root/prismarine/src/chunkPipeline.js';

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('starts its host by running itself again with the host role', () => {
        expect(compiledHostCommand()).toEqual({
            command: process.execPath,
            args: ['--role', GENERATION_HOST_ROLE]
        });
    });

    it('can start a host once its worker and the host role are embedded, without a host file on disk', () => {
        vi.stubGlobal('Bun', { main: '/$bunfs/root/Server.js' });
        vi.stubGlobal('JSP_EMBEDDED_GENERATION_WORKER', EMBEDDED_WORKER);
        vi.stubGlobal('JSP_EMBEDDED_GENERATION_HOST', true);

        expect(HostedGenerationPool.unavailable({ pipeline: EMBEDDED_PIPELINE, workers: 1 })).toBe(undefined);
    });

    it('does not run itself again when its entry was not built to answer the host role', () => {
        vi.stubGlobal('Bun', { main: '/$bunfs/root/Server.js' });
        vi.stubGlobal('JSP_EMBEDDED_GENERATION_WORKER', EMBEDDED_WORKER);

        expect(HostedGenerationPool.unavailable({ pipeline: EMBEDDED_PIPELINE, workers: 1 })).toMatch(
            /without a generation host role/
        );
    });

    it('still reports a worker that was not embedded', () => {
        vi.stubGlobal('Bun', { main: '/$bunfs/root/Server.js' });
        vi.stubGlobal('JSP_EMBEDDED_GENERATION_HOST', true);

        expect(HostedGenerationPool.unavailable({ pipeline: EMBEDDED_PIPELINE, workers: 1 })).toMatch(
            /without its worker entrypoints/
        );
    });
});

describe('createGenerationTransport', () => {
    it('builds an in-process pool when asked to, and a host otherwise', async () => {
        const local = createGenerationTransport({ pipeline: FAKE_PIPELINE, workers: 1, host: 'in-process' });
        const hosted = createGenerationTransport({ pipeline: FAKE_PIPELINE, workers: 1, host: 'process' });
        track(local.transport);
        track(hosted.transport);

        expect(local.mode).toBe('in-process');
        expect(hosted.mode).toBe('process');
    });

    it('says why when the pipeline is not on disk', () => {
        const reasons: string[] = [];
        const built = createGenerationTransport({
            pipeline: '/nowhere/pipeline.mjs',
            workers: 1,
            host: 'process',
            onFallback: (reason) => reasons.push(reason)
        });
        track(built.transport);

        expect(built.mode).toBe('in-process');
        expect(built.reason).toContain('not on disk');
        expect(reasons).toEqual([built.reason]);
    });
});

describe('shared buffer encoding', () => {
    it('puts shared buffers back into shared memory after a trip through plain bytes', () => {
        const shared = new SharedArrayBuffer(4);
        new Uint8Array(shared).set([1, 2, 3, 4]);
        const setup = { carve: true, bundle: shared, tables: new Map([['plains', shared]]), list: [shared] };

        const encoded = encodeShared(setup) as typeof setup;
        expect(encoded.bundle).not.toBeInstanceOf(SharedArrayBuffer);
        const decoded = decodeShared(structuredClone(encoded)) as typeof setup;

        expect(decoded.carve).toBe(true);
        expect(decoded.bundle).toBeInstanceOf(SharedArrayBuffer);
        expect([...new Uint8Array(decoded.bundle)]).toEqual([1, 2, 3, 4]);
        expect([...new Uint8Array(decoded.tables.get('plains')!)]).toEqual([1, 2, 3, 4]);
        expect([...new Uint8Array(decoded.list[0]!)]).toEqual([1, 2, 3, 4]);
        expect(decoded.bundle).not.toBe(shared);
    });

    it("copies a tile's shared fields into ordinary memory, and leaves a tile without them as it is", () => {
        const shared = Uint16Array.of(5, 6, 7);
        const tile = { chunkX: 1, states: new SharedArrayBuffer(6), highest: new ArrayBuffer(4) };
        new Uint16Array(tile.states).set(shared);

        const copied = copySharedFields(tile);
        // Strictly, because `toEqual` takes any two buffers for equal.
        expect(copied).toStrictEqual({ chunkX: 1, states: shared.buffer, highest: tile.highest });
        expect(copySharedFields(copied)).toBe(copied);
        expect(copySharedFields('payload')).toBe('payload');
    });
});
