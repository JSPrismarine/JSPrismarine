import { CHUNK_ADMISSION_BUDGET_PER_TICK } from './ChunkAdmissions';
import type { TickWaitTracker } from './TickWaits';
import { trackTickWaits } from './TickWaits';
import { chunkWorkerCount } from './generators/chunkConcurrency';

/** A queue the scheduler can drain: one player's outstanding chunks. */
export interface SchedulableSender {
    isEmpty(): boolean;
    next(): { x: number; z: number } | null;
    /** Restores a coordinate when a loaded-chunk delivery cannot fit this connection's byte cap. */
    enqueue?(x: number, z: number): void;
}

/**
 * Whether a recipient could queue a loaded chunk without waiting for generation capacity.
 *
 * `inline` on a chunk that is not loaded says its world's generator builds it on this thread
 * with no worker pool, so the delivery waits for the inline depth rather than the worker depth.
 */
export type CachedChunkDelivery =
    { kind: 'queued'; queuedBytes: number } | { kind: 'not-loaded'; inline?: boolean } | { kind: 'backpressure' };

/** What the scheduler needs of a player: a queue, and a way to deliver one chunk. */
export interface ChunkRecipient {
    readonly sender: SchedulableSender;

    /** Queues an already-loaded chunk synchronously, or reports that generation is still needed. */
    tryDeliverLoaded?(x: number, z: number): CachedChunkDelivery;

    /** Resolves once the chunk is on its way; rejects if it could not be produced. */
    deliver(x: number, z: number): Promise<void>;

    /** Dispatches whatever `deliver` produced but has not sent yet. */
    flush(): Promise<void>;

    /** Dropped from the rotation when this goes false. */
    isConnected(): boolean;

    /**
     * Whether the recipient takes another chunk this tick, for a client that paces its own; a
     * recipient that answers false is passed over as though its queue were empty.
     */
    admits?(): boolean;

    /** Moves the recipient's own pace on by a tick, once each scheduler tick, joined or not. */
    paceTick?(): void;
}

/** How long a tick may spend starting chunk deliveries, out of the 50 ms a tick has. */
export const DEFAULT_BUDGET_MS = 5;

/**
 * How many chunk requests the server may have in flight.
 *
 * The generator has its own admission queue, sized to its worker count. Keeping a second set of
 * requests here lets it know upcoming player targets early enough to prioritize their status
 * tasks. A host without a worker still keeps two requests in flight; its generator serializes
 * the work itself.
 */
export const DEFAULT_DEPTH = Math.max(1, chunkWorkerCount()) * 2;

/**
 * How many deliveries of chunks a generator builds inline may be in flight.
 *
 * No worker pool waits behind them, so the worker depth does not apply. Each one waits for the
 * input step after its chunk is ready, and one step admits at most this many, so starting more
 * per tick would only lengthen the wait.
 */
export const DEFAULT_INLINE_DEPTH = CHUNK_ADMISSION_BUDGET_PER_TICK;

/**
 * Told about a chunk that could not be produced or sent. `coord` is absent when the failure
 * was a flush, which covers a whole batch rather than one coordinate.
 */
export type ChunkFailureHandler = (error: unknown, coord?: { x: number; z: number }) => void;

/**
 * Hands out chunks to players a little at a time.
 *
 * Two properties matter here, and both come from the same loop:
 *
 * - **It never waits for generation.** A tick starts work within its time budget and returns;
 *   deliveries continue in the background, up to the configured depth. A player with six
 *   hundred chunks queued costs the same per tick as one with six.
 * - **It is fair.** Players are served round robin, one chunk each per pass, so ten people
 *   joining at once all start seeing terrain rather than the first in the list getting
 *   everything and the rest waiting their turn.
 *
 * The budget is checked against elapsed time rather than a chunk count on purpose: even starting
 * a delivery has variable cost, and counting chunks could spend too long in a tick.
 */
export class ChunkScheduler {
    private readonly recipients = new Set<ChunkRecipient>();

    /** Coordinates held for custom senders that do not expose a way to requeue. */
    private readonly deferred = new Map<ChunkRecipient, Array<{ x: number; z: number }>>();

    /** Where the last pass stopped, so the next one does not always start at the same player. */
    private cursor = 0;

    /** Deliveries still generating, shared across ticks so the server loop never waits for them. */
    private readonly inFlight = new Set<Promise<void>>();

    /** How many of {@link inFlight} are chunks a generator builds inline, which the inline depth holds. */
    private inlineInFlight = 0;

    /** Recipients with completed chunks that need their partial batch dispatched. */
    private readonly readyToFlush = new Set<ChunkRecipient>();

    /** Recipients whose current batch flush is still in progress. */
    private readonly flushing = new Set<ChunkRecipient>();

    /**
     * Flushes still dispatching, kept apart from {@link inFlight} because that set's size is
     * the delivery depth gate and a flush must not eat into it. Read by {@link close} and
     * {@link settled}.
     */
    private readonly flushTasks = new Set<Promise<void>>();

    /** Deliveries whose chunk waits for the next input step, and how many waits each has. */
    private readonly parkedTasks = new Map<Promise<void>, number>();
    private parkedDeliveries = 0;
    private parkListeners: (() => void)[] = [];

    public constructor(
        private budgetMs: number = DEFAULT_BUDGET_MS,
        private readonly onFailure: ChunkFailureHandler = () => {},
        private depth: number = DEFAULT_DEPTH,
        private readonly inlineDepth: number = DEFAULT_INLINE_DEPTH
    ) {}

    public add(recipient: ChunkRecipient): void {
        this.recipients.add(recipient);
    }

    public remove(recipient: ChunkRecipient): void {
        this.recipients.delete(recipient);
        this.readyToFlush.delete(recipient);
        this.deferred.delete(recipient);
    }

    public setBudget(budgetMs: number): void {
        this.budgetMs = Math.max(0, budgetMs);
    }

    /** How many chunk deliveries may be generating at once. Clamped to at least one. */
    public setDepth(depth: number): void {
        this.depth = Math.max(1, Math.trunc(depth));
    }

    /**
     * Whether no delivery is generating and no flush is dispatching. Work that waits for the
     * next tick does not count: chunks still queued, which {@link pending} counts, finished
     * deliveries the next tick flushes, and deliveries whose chunk waits for the next input step
     * to admit it.
     */
    public isIdle(): boolean {
        return this.inFlight.size === this.parkedDeliveries && this.flushTasks.size === 0;
    }

    /**
     * Resolves once {@link isIdle} holds. A harness that steps the server waits on it so each
     * tick starts the deliveries its budget allows from the same point, whatever the host's speed.
     */
    public async settled(): Promise<void> {
        while (!this.isIdle()) {
            const moving = [...this.inFlight].filter((task) => !this.parkedTasks.has(task));
            const park = this.nextPark();
            try {
                await Promise.race([Promise.allSettled([...moving, ...this.flushTasks]), park.parked]);
            } finally {
                // Only a park clears the listeners, so one left behind by a race the deliveries won
                // would stay until the next park, one more for each such wait.
                park.cancel();
            }
        }
    }

    /**
     * Settles when a delivery next parks on a tick, which can make the scheduler idle.
     *
     * @returns The wait, and a cancel that drops its listener once nothing waits on it.
     */
    private nextPark(): { readonly parked: Promise<void>; readonly cancel: () => void } {
        let listener!: () => void;
        const parked = new Promise<void>((resolve) => {
            listener = resolve;
        });
        this.parkListeners.push(listener);
        return {
            parked,
            cancel: () => {
                const index = this.parkListeners.indexOf(listener);
                if (index !== -1) this.parkListeners.splice(index, 1);
            }
        };
    }

    public get pending(): number {
        let total = 0;
        for (const recipient of this.recipients) {
            if (!recipient.sender.isEmpty() || (this.deferred.get(recipient)?.length ?? 0) > 0) total++;
        }

        return total;
    }

    /**
     * Starts cached deliveries within the tick budget, then generation within budget and depth.
     *
     * @param now - injectable clock, so tests can drive the budget deterministically.
     * @returns How many deliveries started.
     */
    public tick(now: () => number = () => Date.now()): Promise<number> {
        const started = now();
        let deliveriesStarted = 0;

        // Snapshot: delivering can disconnect a player, and mutating the set mid-pass would
        // invalidate the rotation.
        //
        // Not connected means *skipped*, never dropped. A player is registered while still
        // being set up and only counts as connected at the end of that, so a tick landing in
        // between would otherwise delete them from the rotation permanently - and nothing
        // ever re-registers, leaving that player in the void with no chunks at all. Removal
        // is explicit, from `remove` when the session ends.
        const active = [...this.recipients].filter((recipient) => recipient.isConnected());

        if (active.length === 0) return Promise.resolve(0);
        for (const recipient of active) recipient.paceTick?.();
        if (this.cursor >= active.length) this.cursor = 0;
        for (const recipient of active) {
            if (this.readyToFlush.has(recipient)) this.flushRecipient(recipient);
        }

        const begin = (recipient: ChunkRecipient, coord: { x: number; z: number }, inline: boolean): void => {
            // The delivery can park before its task exists, so count those waits until it does.
            let started: Promise<void> | undefined;
            let earlyParks = 0;
            const tracker: TickWaitTracker = {
                park: () => {
                    if (started === undefined) earlyParks++;
                    else this.parkTask(started, 1);
                },
                unpark: () => {
                    if (started === undefined) earlyParks--;
                    else this.parkTask(started, -1);
                }
            };
            let delivery: Promise<void>;
            try {
                delivery = trackTickWaits(tracker, () => recipient.deliver(coord.x, coord.z));
            } catch (error: unknown) {
                delivery = Promise.reject(error);
            }

            const task: Promise<void> = delivery
                .then(
                    () => {
                        if (this.recipients.has(recipient)) this.readyToFlush.add(recipient);
                    },
                    (error: unknown) => {
                        this.onFailure(error, coord);
                    }
                )
                .finally(() => {
                    this.inFlight.delete(task);
                    if (inline) this.inlineInFlight--;
                    this.parkTask(task, -(this.parkedTasks.get(task) ?? 0));
                });

            started = task;
            this.inFlight.add(task);
            if (inline) this.inlineInFlight++;
            if (earlyParks > 0) this.parkTask(task, earlyParks);
        };

        // One chunk per player per turn - that is the fairness - until either the budget
        // runs out or a full lap finds nobody with anything left to send.
        let emptyInARow = 0;
        while (emptyInARow < active.length && now() - started < this.budgetMs) {
            const recipient = active[this.cursor]!;
            this.cursor = (this.cursor + 1) % active.length;

            if (recipient.admits?.() === false) {
                emptyInARow++;
                continue;
            }
            const deferred = this.deferred.get(recipient);
            const next = deferred?.shift() ?? recipient.sender.next();
            if (!next) {
                emptyInARow++;
                continue;
            }

            const cached = recipient.tryDeliverLoaded?.(next.x, next.z);
            if (cached?.kind === 'queued') {
                this.readyToFlush.add(recipient);
                deliveriesStarted++;
                emptyInARow = 0;
                continue;
            }

            // A deferral counts toward the lap like an empty queue: the chunk goes back, and a
            // lap of nothing but deferrals ends the pass. Resetting the count here kept two or
            // more deferring players alternating forever once the depth was reached, and under
            // a clock that does not move the loop never left.
            const inline = cached?.kind === 'not-loaded' && cached.inline === true;
            const atDepth = inline
                ? this.inlineInFlight >= this.inlineDepth
                : this.inFlight.size - this.inlineInFlight >= this.depth;
            if (cached?.kind === 'backpressure' || atDepth) {
                if (recipient.sender.enqueue) recipient.sender.enqueue(next.x, next.z);
                else {
                    // Back to the front, so the nearest chunk is still the next one tried.
                    const queued = this.deferred.get(recipient) ?? [];
                    queued.unshift(next);
                    this.deferred.set(recipient, queued);
                }
                emptyInARow++;
                continue;
            }

            begin(recipient, next, inline);
            deliveriesStarted++;
            emptyInARow = 0;
        }

        // Cached deliveries are queued synchronously, so flush them in this same pass rather
        // than waiting for the asynchronous completion callback used by generation.
        for (const recipient of active) {
            if (this.readyToFlush.has(recipient)) this.flushRecipient(recipient);
        }

        return Promise.resolve(deliveriesStarted);
    }

    /** Counts waits on a tick for one delivery, keeping {@link parkedDeliveries} in step. */
    private parkTask(task: Promise<void>, change: number): void {
        const before = this.parkedTasks.get(task) ?? 0;
        const after = before + change;
        if (after > 0) this.parkedTasks.set(task, after);
        else this.parkedTasks.delete(task);
        if (before === 0 && after > 0) {
            this.parkedDeliveries++;
            const listeners = this.parkListeners;
            this.parkListeners = [];
            for (const listener of listeners) listener();
        } else if (before > 0 && after <= 0) {
            this.parkedDeliveries--;
        }
    }

    /** Flushes ready chunks in order without making a server tick wait for the network. */
    private flushRecipient(recipient: ChunkRecipient): void {
        if (this.flushing.has(recipient)) return;
        this.flushing.add(recipient);

        const flush = async (): Promise<void> => {
            while (this.readyToFlush.delete(recipient)) {
                try {
                    await recipient.flush();
                } catch (error: unknown) {
                    this.onFailure(error);
                }
            }
        };

        const task = flush().finally(() => {
            this.flushTasks.delete(task);
            this.flushing.delete(recipient);
            if (this.readyToFlush.has(recipient)) this.flushRecipient(recipient);
        });
        this.flushTasks.add(task);
    }

    /**
     * Drops every recipient and waits for the background work already started.
     *
     * For shutdown, before the worlds close: a delivery is a chunk still generating, and one
     * left running would land in a world mid-teardown. Dropping the recipients first means a
     * delivery that completes while this waits finds nobody to flush to. The scheduler stays
     * usable afterwards - `reload()` disables and re-enables the same server instance.
     */
    public async close(): Promise<void> {
        this.recipients.clear();
        this.readyToFlush.clear();
        this.deferred.clear();

        // A delivery's `finally` may start one last flush, so drain until both sets stay empty.
        while (this.inFlight.size > 0 || this.flushTasks.size > 0) {
            await Promise.allSettled([...this.inFlight, ...this.flushTasks]);
        }
    }
}

export default ChunkScheduler;
