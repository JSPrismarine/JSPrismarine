/**
 * A pipeline module for the pool's own tests.
 *
 * Plain JavaScript with explicit extensions, because a worker thread imports it through Node
 * rather than through the bundler, and a dev checkout resolves `@jsprismarine/*` to TypeScript.
 * It stands in for the server's real one: built once per worker, handed a setup value, and
 * answering with a flat buffer the pool transfers.
 */
import { appendFileSync } from 'node:fs';
import { threadId } from 'node:worker_threads';

/** A task's number: its input, the `value` of it, or the number of the kept result that `value` is. */
const numberOf = (input) => {
    if (typeof input !== 'object' || input === null) return Number(input ?? 0);
    return typeof input.value === 'object' ? new Int32Array(input.value.blocks)[3] : Number(input.value);
};

export const createGenerationPipeline = (setup) => {
    if (setup?.fail === 'setup') throw new Error('this pipeline refuses to be built');

    // Counted per worker, so a test can tell the factory ran once rather than once per task.
    let built = 1;

    return {
        run(task) {
            if (setup?.fail === 'task') throw new Error(`no terrain at ${task.chunkX}, ${task.chunkZ}`);

            // One line per task started, so a test can count how often a task ran.
            if (setup?.logFile !== undefined) appendFileSync(setup.logFile, `${task.chunkX}\n`);

            // Holds the thread busy, so a test can block a worker for a known time.
            if (setup?.spinMs !== undefined) {
                const until = performance.now() + setup.spinMs;
                while (performance.now() < until);
            }

            const blocks = new Int32Array(4);
            blocks[0] = task.chunkX;
            blocks[1] = task.chunkZ;
            blocks[2] = setup?.seed ?? 0;
            blocks[3] = numberOf(task.input);

            return {
                payload: { status: task.status, threadId, built, blocks: blocks.buffer },
                transferList: [blocks.buffer]
            };
        }
    };
};
