import { describe, expect, it } from 'vitest';

import { GenerationPool, GenerationPoolClosedError } from './GenerationPool';
import type { GenerationResult, GenerationTask, TaskRunner } from './GenerationPool';
import { KeptResults } from './keptResults';
import type { KeptInput, KeptPart, KeptResult } from './keptResults';
import { ReusableMissError, unwrapReusable } from './reusableInput';

const task = (chunkX: number, more: Partial<GenerationTask> = {}): GenerationTask => ({
    status: 'terrain',
    chunkX,
    chunkZ: 0,
    dimension: 0,
    ...more
});

const resultOf = (payload: unknown, transferList: readonly ArrayBuffer[] = []): GenerationResult => ({
    payload,
    transferList
});

const tileOf = (chunkX: number) => ({
    palette: [`stone ${chunkX}`],
    cached: true,
    states: new Uint16Array([chunkX]).buffer
});

/** A whole result by its key, with whatever else its name carries. */
const whole = (key: string, more: Omit<KeptResult, 'key'> = {}): KeptPart => ({ result: { key, ...more } });

/** A rebuild whose runs finish when the test says, recorded by the task's chunk. */
class ManualRebuild {
    public readonly asked: number[] = [];
    private readonly waiting: { task: GenerationTask; finish: (result: GenerationResult) => void; fail: () => void }[] =
        [];

    public readonly run = (asked: GenerationTask): Promise<GenerationResult> => {
        this.asked.push(asked.chunkX);
        return new Promise((resolve, reject) => {
            this.waiting.push({ task: asked, finish: resolve, fail: () => reject(new Error('the worker failed')) });
        });
    };

    public finish(): void {
        for (const { task: finished, finish } of this.waiting.splice(0)) finish(resultOf(tileOf(finished.chunkX)));
    }

    public fail(): void {
        for (const { fail } of this.waiting.splice(0)) fail();
    }
}

/** What a worker would be sent for an input. */
const filled = (kept: KeptResults, parts: KeptInput, rebuild: ManualRebuild, input: unknown = {}): unknown => {
    const complete = kept.fill(input, parts, rebuild.run);
    return complete instanceof Promise ? complete.then(unwrapReusable) : unwrapReusable(complete);
};

describe('KeptResults', () => {
    it('answers with the fields asked for and puts the whole payload into a later task', () => {
        const kept = new KeptResults();
        const states = new Uint16Array([7]).buffer;
        const payload = { palette: ['stone'], cached: false, states };

        const answer = kept.keep(resultOf(payload, [states]), { key: 'tile', answer: ['palette', 'cached', 'absent'] });

        expect(answer).toEqual(resultOf({ palette: ['stone'], cached: false }));
        const rebuild = new ManualRebuild();
        expect(filled(kept, { terrain: whole('tile', { task: task(1) }) }, rebuild, { seed: '1' })).toEqual({
            seed: '1',
            terrain: payload
        });
        expect(rebuild.asked).toEqual([]);
    });

    it('answers for each element of a list, and gives a later task the elements it names', () => {
        const kept = new KeptResults();
        const patches = [0, 1, 2].map((chunkX) => ({ chunkX, writes: new ArrayBuffer(chunkX) }));

        const answer = kept.keep(resultOf(patches), { key: 'patches', answer: ['chunkX'] });

        expect(answer.payload).toEqual([{ chunkX: 0 }, { chunkX: 1 }, { chunkX: 2 }]);
        const patch = (element: number): KeptPart => ({ result: { key: 'patches' }, element });
        expect(filled(kept, { own: patch(1), inbound: [patch(2), patch(0)] }, new ManualRebuild())).toEqual({
            own: patches[1],
            inbound: [patches[2], patches[0]]
        });
    });

    it('builds a result it does not hold once, for every task that needs it, and keeps it again', async () => {
        const kept = new KeptResults();
        const rebuild = new ManualRebuild();
        const one = whole('one', { task: task(1) });
        const two = whole('two', { task: task(2) });

        const first = filled(kept, { terrain: [one, two, one] }, rebuild);
        // The server sends a name alone once it has asked for the result again.
        const second = filled(kept, { terrain: whole('one') }, rebuild);
        rebuild.finish();

        expect(await first).toEqual({ terrain: [tileOf(1), tileOf(2), tileOf(1)] });
        expect(await second).toEqual({ terrain: tileOf(1) });
        expect(filled(kept, { terrain: whole('two') }, rebuild)).toEqual({ terrain: tileOf(2) });
        expect(rebuild.asked).toEqual([1, 2]);
    });

    it('lets go of a result that is forgotten, also while it is being built again', async () => {
        const kept = new KeptResults();
        const rebuild = new ManualRebuild();
        kept.keep(resultOf(tileOf(1)), { key: 'one', answer: [] });
        kept.forget(['one', 'never kept']);
        expect(() => kept.fill({}, { terrain: whole('one') }, rebuild.run)).toThrow(ReusableMissError);

        const waiting = filled(kept, { terrain: whole('one', { task: task(1) }) }, rebuild);
        kept.forget(['one']);
        rebuild.finish();

        expect(await waiting).toEqual({ terrain: tileOf(1) });
        expect(() => kept.fill({}, { terrain: whole('one') }, rebuild.run)).toThrow(ReusableMissError);
    });

    it('keeps nothing of a run whose result was forgotten, though a second run for it has begun', async () => {
        const kept = new KeptResults();
        const first = new ManualRebuild();
        const second = new ManualRebuild();
        const before = filled(kept, { terrain: whole('one', { task: task(1) }) }, first);
        kept.forget(['one']);
        const after = filled(kept, { terrain: whole('one', { task: task(1), forgotten: true }) }, second);

        first.finish();
        expect(await before).toEqual({ terrain: tileOf(1) });
        second.finish();
        expect(await after).toEqual({ terrain: tileOf(1) });

        expect(() => kept.fill({}, { terrain: whole('one') }, first.run)).toThrow(ReusableMissError);
    });

    it('keeps no result that was forgotten before it had to be built again', async () => {
        const kept = new KeptResults();
        const rebuild = new ManualRebuild();

        const waiting = filled(kept, { terrain: whole('one', { task: task(1), forgotten: true }) }, rebuild);
        rebuild.finish();

        expect(await waiting).toEqual({ terrain: tileOf(1) });
        expect(() => kept.fill({}, { terrain: whole('one') }, rebuild.run)).toThrow(ReusableMissError);
    });

    it('refuses a name without a task before it builds any other result', () => {
        const rebuild = new ManualRebuild();
        const parts = { terrain: [whole('one', { task: task(1) }), whole('lost')] };

        expect(() => new KeptResults().fill({}, parts, rebuild.run)).toThrow(ReusableMissError);
        expect(rebuild.asked).toEqual([]);
    });

    it('fails the tasks that wait for a result it cannot build, and builds it for the next one', async () => {
        const kept = new KeptResults();
        const rebuild = new ManualRebuild();
        const parts = { terrain: whole('one', { task: task(1) }) };

        const failing = [filled(kept, parts, rebuild), filled(kept, parts, rebuild)];
        rebuild.fail();
        for (const waiting of failing) await expect(waiting).rejects.toThrow('the worker failed');

        const next = filled(kept, parts, rebuild);
        rebuild.finish();
        expect(await next).toEqual({ terrain: tileOf(1) });
        expect(rebuild.asked).toEqual([1, 1]);
    });
});

describe('a pool that keeps results', () => {
    /** A runner that answers each task with a tile and lets the test hold the answers back. */
    const poolOver = () => {
        const sent: GenerationTask[] = [];
        const answers: (() => void)[] = [];
        const runner: TaskRunner = {
            threads: [],
            destroy: () => Promise.resolve(),
            run: (given) => {
                sent.push(given);
                return new Promise((resolve) => {
                    answers.push(() => resolve(resultOf(tileOf(given.chunkX))));
                });
            }
        };
        const pool = new GenerationPool({ pipeline: 'unused', workers: 1, inFlight: 1 }, () => runner);
        return { pool, sent, answerNext: () => answers.shift()?.() };
    };

    it('sends a worker the parts a task names, and neither their names nor their tasks', async () => {
        const { pool, sent, answerNext } = poolOver();
        const terrain = task(1, { keepResult: { key: 'one', answer: ['palette'] } });
        const built = pool.run(terrain);
        answerNext();
        expect((await built).payload).toEqual({ palette: ['stone 1'] });

        const reader = pool.run(
            task(2, { status: 'full', input: { seed: '1' }, keptInput: { terrain: whole('one', { task: terrain }) } })
        );
        answerNext();
        await reader;

        expect(sent[1]).toEqual(task(2, { status: 'full', input: { seed: '1', terrain: tileOf(1) } }));
        expect(sent).toHaveLength(2);
    });

    it('gives a task that waits for a worker its parts though they are forgotten before it runs', async () => {
        const { pool, sent, answerNext } = poolOver();
        const terrain = task(1, { keepResult: { key: 'one', answer: [] } });
        const built = pool.run(terrain);
        answerNext();
        await built;

        const busy = pool.run(task(9));
        const reader = task(2, { keptInput: { terrain: whole('one') } });
        const canceled = task(3, { keptInput: { terrain: whole('one') } });
        const waiting = pool.run(reader);
        const dropped = expect(pool.run(canceled)).rejects.toThrow();
        pool.forget(['one']);
        // The predicate gets the task the caller asked for, not the one with its parts put in.
        expect(pool.cancel((given) => given !== canceled)).toBe(1);
        await dropped;

        answerNext();
        await busy;
        answerNext();
        await waiting;
        expect(sent.map(({ chunkX }) => chunkX)).toEqual([1, 9, 2]);
        expect(sent[2]?.input).toEqual({ terrain: tileOf(1) });
    });

    it('builds a kept result again through the tasks that built what it was made from', async () => {
        const { pool, sent, answerNext } = poolOver();
        const terrain = task(1, { keepResult: { key: 'one', answer: [] } });
        const features = task(2, {
            status: 'features',
            keptInput: { terrain: [whole('one', { task: terrain })] },
            keepResult: { key: 'patches', answer: [] }
        });

        // Neither was ever kept here, as in the pool of a replacement host.
        const own = whole('patches', { task: features });
        const merged = pool.run(task(3, { status: 'full', keptInput: { own } }));
        for (const status of ['terrain', 'features', 'full']) {
            await expect.poll(() => sent.at(-1)?.status).toBe(status);
            answerNext();
        }

        await merged;
        expect(sent[2]?.input).toEqual({ own: tileOf(2) });
    });

    it('refuses a task that still waits for a kept part when the pool closes', async () => {
        const { pool, sent, answerNext } = poolOver();
        const terrain = task(1, { keepResult: { key: 'one', answer: [] } });
        const reader = pool.run(task(2, { keptInput: { terrain: whole('one', { task: terrain }) } }));
        const refused = expect(reader).rejects.toThrow(GenerationPoolClosedError);
        expect(sent).toHaveLength(1);

        await pool.destroy();
        answerNext();

        await refused;
        expect(sent).toHaveLength(1);
    });
});
