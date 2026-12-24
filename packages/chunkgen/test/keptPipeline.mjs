/**
 * A pipeline for what a worker keeps between tasks.
 *
 * A `terrain` task answers with a tile whose blocks are in shared memory. Any other task answers
 * with what it was handed: its worker, the names of its parts, and which of them it has held in its
 * hands before, as the very same object. It also counts itself into each part's blocks, which
 * another thread sees only when they share them.
 */
import { threadId } from 'node:worker_threads';

export const createGenerationPipeline = () => {
    const seen = new WeakSet();

    return {
        run({ status, input }) {
            if (input === 'exit') process.exit(19);
            if (status === 'terrain') {
                const blocks = new Int32Array(new SharedArrayBuffer(8));
                blocks[1] = 7;
                return { payload: { name: input, blocks: blocks.buffer, extra: 'not kept' }, transferList: [] };
            }

            const { parts } = input;
            const kept = parts.map((part) => seen.has(part));
            for (const part of parts) {
                seen.add(part);
                Atomics.add(new Int32Array(part.blocks), 0, 1);
            }
            return {
                payload: {
                    threadId,
                    kept,
                    names: parts.map(({ name }) => name),
                    fields: parts.map((part) => Object.keys(part)),
                    counts: parts.map((part) => [...new Int32Array(part.blocks)])
                },
                transferList: []
            };
        }
    };
};
