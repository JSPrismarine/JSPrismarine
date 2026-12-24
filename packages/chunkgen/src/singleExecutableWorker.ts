/**
 * Worker-thread entry for a Node single executable application.
 *
 * Piscina resolves worker entry strings as filesystem paths, so the packaged server uses this
 * small message protocol to start its bundled worker from a `data:` URL instead. The pipeline
 * is another SEA asset, imported once per thread, and each result transfers its buffers back.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { getHeapStatistics } from 'node:v8';
import process from 'node:process';
import { performance } from 'node:perf_hooks';
import { writeHeapSnapshot } from 'node:v8';
import { parentPort, threadId, workerData } from 'node:worker_threads';

import type {
    EmbeddedReply,
    EmbeddedTaskMessage,
    EmbeddedWorkerData,
    GenerationResult,
    WorkerPipelineFactory
} from './GenerationPool';
import { decodeReusable, ReusableCache } from './reusableInput';
import { ChunkgenErrors } from '@jsprismarine/errors/chunkgen';
import { asError } from '@jsprismarine/errors/common';

/** Whether a dynamically imported export can build this worker's pipeline. */
const isPipelineFactory = (value: unknown): value is WorkerPipelineFactory => typeof value === 'function';

/** Prevents generation output from depending on which isolate happens to build a chunk. */
const refuseMathRandom = (): never => {
    throw new ChunkgenErrors.MathRandomInGeneration();
};

const port = parentPort;
if (port === null) throw new ChunkgenErrors.WorkerWithoutParentThread();

// The pool is the only code that creates this worker and writes workerData.
const data = workerData as EmbeddedWorkerData;
const heapStats = data.workerHeapStats === undefined ? undefined : new Int32Array(data.workerHeapStats);
const heapSlot = heapStats === undefined ? undefined : Atomics.add(heapStats, 0, 1) + 1;
const startupStats = data.workerStartupStats === undefined ? undefined : new BigInt64Array(data.workerStartupStats);
const startupSlot = startupStats === undefined ? undefined : Atomics.add(startupStats, 0, 1n) + 1n;
let heapSnapshotWritten = false;
if (heapStats !== undefined && heapSlot !== undefined && heapSlot >= heapStats.length) {
    throw new ChunkgenErrors.WorkerHasNoHeapStatsSlot({ threadId });
}
if (
    startupStats !== undefined &&
    startupSlot !== undefined &&
    startupSlot > BigInt(Math.floor((startupStats.length - 1) / 3))
) {
    throw new ChunkgenErrors.WorkerHasNoStartupStatsSlot({ threadId });
}

const loadPipeline = async () => {
    let module: Record<string, unknown>;
    if (data.pipeline.startsWith('sea-asset:')) {
        const asset = data.pipeline.slice('sea-asset:'.length);
        const sea = await import('node:sea');
        if (!sea.isSea()) throw new ChunkgenErrors.EmbeddedPipelineOutsideExecutable({ asset });
        const source = sea.getAsset(asset);
        module = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
    } else {
        module = await import(data.pipeline);
    }

    const factory = module.createGenerationPipeline;
    if (!isPipelineFactory(factory)) throw new ChunkgenErrors.EmbeddedPipelineHasNoFactory({ pipeline: data.pipeline });
    Math.random = refuseMathRandom;
    return factory(data.setup);
};

/** The reusable parts the pool sent, which later tasks name by key. */
const kept = new ReusableCache<unknown>(data.reusableCapacity);

let pipeline: ReturnType<typeof loadPipeline> | undefined;
port.on('message', ({ id, task: sent, reusable }: EmbeddedTaskMessage) => {
    void (async () => {
        let reply: EmbeddedReply;
        try {
            const task = reusable === undefined ? sent : { ...sent, input: decodeReusable(sent.input, reusable, kept) };
            const firstTask = pipeline === undefined;
            const firstTaskStarted = firstTask && startupStats !== undefined ? performance.now() : 0;
            const firstTaskCpu = firstTask && startupStats !== undefined ? process.threadCpuUsage() : undefined;
            pipeline ??= loadPipeline();
            const startedWall = performance.now();
            const startedCpu = process.threadCpuUsage();
            const loaded = await pipeline;
            const ran = await loaded.run(task);
            const taskCpu = process.threadCpuUsage(startedCpu);
            const result: GenerationResult = {
                ...ran,
                workerStats: {
                    wallUs: Math.round((performance.now() - startedWall) * 1000),
                    cpuUs: taskCpu.user + taskCpu.system,
                    ...(loaded.nativeKernel === undefined ? {} : { nativeKernel: loaded.nativeKernel })
                }
            };
            if (firstTask && startupStats !== undefined && startupSlot !== undefined && firstTaskCpu !== undefined) {
                const slot = 1 + Number(startupSlot - 1n) * 3;
                const cpu = process.threadCpuUsage(firstTaskCpu);
                Atomics.store(startupStats, slot, BigInt(Math.round((performance.now() - firstTaskStarted) * 1000)));
                Atomics.store(startupStats, slot + 1, BigInt(cpu.user + cpu.system));
                Atomics.store(startupStats, slot + 2, BigInt(getHeapStatistics().used_heap_size));
            }

            if (!heapSnapshotWritten && data.workerHeapSnapshotDirectory !== undefined) {
                mkdirSync(data.workerHeapSnapshotDirectory, { recursive: true });
                writeHeapSnapshot(join(data.workerHeapSnapshotDirectory, `worker-${threadId}.heapsnapshot`));
                heapSnapshotWritten = true;
            }
            if (heapStats !== undefined && heapSlot !== undefined) {
                Atomics.store(heapStats, heapSlot, getHeapStatistics().used_heap_size);
            }
            reply = { id, ok: true, result };
            port.postMessage(reply, [...result.transferList]);
        } catch (error) {
            const thrown = asError(error);
            reply = {
                id,
                ok: false,
                error: {
                    name: thrown.name,
                    message: thrown.message,
                    ...(thrown.stack === undefined ? {} : { stack: thrown.stack })
                }
            };
            port.postMessage(reply);
        }
    })();
});
