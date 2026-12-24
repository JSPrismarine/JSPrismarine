/**
 * Results of generation tasks that stay in the pool for later tasks to read.
 *
 * Only workers read the 200 KB of blocks a terrain tile holds: the feature passes around it, then
 * its chunk's merge. Handed to the caller, every tile crosses to the server thread and is held
 * there, and one the generation host has let go of crosses back. So a task can ask the pool to keep
 * its result under a key and to answer with the few fields the caller reads, and a later task names
 * the result where its input would have carried it.
 *
 * The caller says when a result is finished with, since only it knows which tasks are still to
 * come. It also names the task that builds each result, so a pool that does not hold one, such as a
 * replacement host's, runs that task again and gets the same bytes.
 */
import type { GenerationResult, GenerationTask } from './GenerationPool';
import { reusableInput, ReusableMissError } from './reusableInput';

/** Asks a pool to keep a task's result, and says what of it the caller gets. */
export interface KeepResult {
    /** The key later tasks name the result by. A key never names two results. */
    readonly key: string;
    /** The payload's fields the caller gets, or those of each element when the payload is a list. */
    readonly answer: readonly string[];
}

/** A result a pool keeps, as a later task names it. */
export interface KeptResult {
    /** The key it was kept under. */
    readonly key: string;
    /**
     * The task that builds it, which the pool runs again when it does not hold the result. Every
     * caller names it; the server leaves it out of what it sends a host that holds the result.
     */
    readonly task?: GenerationTask;
    /**
     * Set once the caller has let go of the result. A task that still names it then gets it, built
     * again if it has to be, but the pool no longer keeps it: nothing would tell it to stop.
     */
    readonly forgotten?: boolean;
}

/** A part of a task's input that the pool takes from a result it keeps. */
export interface KeptPart {
    readonly result: KeptResult;
    /** Which element to take when the result's payload is a list. Left out, the part is the whole payload. */
    readonly element?: number;
}

/** The parts of a task's input that come from kept results, by the input field each one fills. */
export type KeptInput = Readonly<Record<string, KeptPart | readonly KeptPart[]>>;

const isPartList = (parts: KeptPart | readonly KeptPart[]): parts is readonly KeptPart[] => Array.isArray(parts);

/** Replaces every part of an input, keeping the field it fills. */
export const mapKeptParts = <Replacement>(
    kept: KeptInput,
    replace: (part: KeptPart) => Replacement
): Record<string, Replacement | Replacement[]> =>
    Object.fromEntries(
        Object.entries(kept).map(([field, parts]) => [field, isPartList(parts) ? parts.map(replace) : replace(parts)])
    );

const pick = (value: unknown, fields: readonly string[]): unknown =>
    Object.fromEntries(Object.entries(Object(value)).filter(([field]) => fields.includes(field)));

/** The results a pool keeps, by key. */
export class KeptResults {
    private readonly payloads = new Map<string, unknown>();
    /** Results being built again, so the tasks that need one wait for the same run. */
    private readonly rebuilding = new Map<string, Promise<unknown>>();

    /** Keeps a result's payload, and returns the result its caller gets. */
    public keep(result: GenerationResult, { key, answer }: KeepResult): GenerationResult {
        const { payload } = result;
        this.payloads.set(key, payload);
        return {
            ...result,
            payload: Array.isArray(payload) ? payload.map((element) => pick(element, answer)) : pick(payload, answer),
            // The buffers stay here with the payload.
            transferList: []
        };
    }

    /** Lets go of results. A task that was already given its parts keeps them. */
    public forget(keys: Iterable<string>): void {
        for (const key of keys) {
            this.payloads.delete(key);
            this.rebuilding.delete(key);
        }
    }

    /**
     * Puts a task's kept parts into its input.
     *
     * A whole result goes in as a {@link reusableInput}, since several tasks read it, and an
     * element of one goes in as it is.
     *
     * @param input - The rest of the task's input.
     * @param kept - The parts to put in.
     * @param rebuild - Runs a task for its whole result.
     * @returns The input, or a promise of it when a result has to be built again first.
     * @throws ReusableMissError when a result is not held and its name carries no task to build it.
     */
    public fill(
        input: unknown,
        kept: KeptInput,
        rebuild: (task: GenerationTask) => Promise<GenerationResult>
    ): unknown {
        const results = new Map(
            Object.values(kept)
                .flat()
                .map(({ result }) => [result.key, result])
        );
        // Every name is checked before anything is built again for the others.
        for (const { key, task } of results.values()) {
            if (task === undefined && !this.payloads.has(key) && !this.rebuilding.has(key)) {
                throw new ReusableMissError(key);
            }
        }

        const payloads = new Map<string, unknown>();
        const waits: Promise<unknown>[] = [];
        for (const result of results.values()) {
            const payload = this.payloadOf(result, rebuild);
            payloads.set(result.key, payload);
            if (payload instanceof Promise) waits.push(payload.then((built) => payloads.set(result.key, built)));
        }

        const filled = (): unknown =>
            Object.assign(
                {},
                input,
                mapKeptParts(kept, ({ result, element }) => {
                    const payload = payloads.get(result.key);
                    if (element === undefined) return reusableInput(result.key, payload);
                    return Array.isArray(payload) ? payload[element] : undefined;
                })
            );
        return waits.length === 0 ? filled() : Promise.all(waits).then(filled);
    }

    /** A result's payload, or a promise of it while it is being built again. */
    private payloadOf(
        { key, task, forgotten }: KeptResult,
        rebuild: (task: GenerationTask) => Promise<GenerationResult>
    ): unknown {
        if (this.payloads.has(key)) return this.payloads.get(key);
        const running = this.rebuilding.get(key);
        if (running !== undefined || task === undefined) return running;

        const rebuilt = rebuild(task).then(
            ({ payload }) => {
                // Forgotten in the meantime, it goes to the tasks that wait for it and no further.
                if (this.settle(key, rebuilt) && forgotten !== true) this.payloads.set(key, payload);
                return payload;
            },
            (error: unknown) => {
                this.settle(key, rebuilt);
                throw error;
            }
        );
        this.rebuilding.set(key, rebuilt);
        return rebuilt;
    }

    /** Ends the run that built a result again. Answers whether the result is still wanted. */
    private settle(key: string, rebuilt: Promise<unknown>): boolean {
        return this.rebuilding.get(key) === rebuilt && this.rebuilding.delete(key);
    }
}
