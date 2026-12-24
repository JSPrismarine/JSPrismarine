/**
 * Java's scheduled block and fluid ticks.
 *
 * Transcribed from `net.minecraft.world.ticks.LevelTicks`, `LevelChunkTicks` and
 * `ScheduledTick` in the pinned 26.3 server jar. Resolved block families use it
 * for delayed behavior such as repeater transitions, fluid flow, and fire spread.
 *
 * A scheduled tick is a request to run a block's `tick` method at a future game
 * tick. An immediate neighbor update is not scheduled at all: it runs inside the
 * call that changed the block, where the active block family can react and
 * schedule any later work it needs.
 */

import type { BlockPosition, TickKind } from './world';
import { samePosition } from './world';

/**
 * Java's `TickPriority` values, lowest first. The numbers are the enum's own
 * `value` field, read from `TickPriority` in the 26.3 jar, and the comparator
 * sorts on them directly.
 *
 * The data-driven redstone family uses these values for repeaters and
 * comparators. Their priority rules match `DiodeBlock.checkTickOnNeighbor`.
 */
export const TICK_PRIORITIES = {
    EXTREMELY_HIGH: -3,
    VERY_HIGH: -2,
    HIGH: -1,
    NORMAL: 0,
    LOW: 1,
    VERY_LOW: 2,
    EXTREMELY_LOW: 3
} as const;

/** One of the {@link TICK_PRIORITIES} values. */
export type TickPriority = (typeof TICK_PRIORITIES)[keyof typeof TICK_PRIORITIES];

/**
 * How many ticks one game tick may run, per tick list.
 *
 * `ServerLevel.tick` passes 65536 to both `blockTicks.tick` and
 * `fluidTicks.tick` in the 26.3 jar. Bedrock's limit is 100 per chunk, which
 * this package does not implement; see the README.
 */
export const MAX_SCHEDULED_TICKS_PER_TICK = 65536;

/** One queued tick. */
export interface ScheduledTick {
    /** The block or fluid identifier whose tick method runs. */
    readonly type: string;
    readonly at: BlockPosition;
    /** The game tick this fires on. */
    readonly triggerTick: number;
    readonly priority: number;
    /** The order the tick was scheduled in, Java's `subTickOrder`. */
    readonly subTickOrder: number;
}

/** What a drained tick's handler receives. */
export type TickHandler = (tick: ScheduledTick) => void;

/** When a queued tick fires and where it sorts: everything a tick holds besides its position and type. */
export type ScheduledTickTiming = {
    readonly triggerTick: number;
    readonly priority: number;
    readonly subTickOrder: number;
};

/**
 * One tick queued on a list or taken off it, as a host that records the lists sees it. `before`
 * is null for a tick that was queued and `after` is null for one that was taken off, whether it
 * ran or was cleared.
 */
export interface TickListChange {
    readonly at: BlockPosition;
    readonly type: string;
    readonly before: ScheduledTickTiming | null;
    readonly after: ScheduledTickTiming | null;
}

/** Hears every change to one tick list. */
export type TickListObserver = (change: TickListChange) => void;

const timingOf = ({ triggerTick, priority, subTickOrder }: ScheduledTick): ScheduledTickTiming => ({
    triggerTick,
    priority,
    subTickOrder
});

const copyOf = ({ type, at, triggerTick, priority, subTickOrder }: ScheduledTick): ScheduledTick => ({
    type,
    at: { x: at.x, y: at.y, z: at.z },
    triggerTick,
    priority,
    subTickOrder
});

/** A chunk as one number, which no other chunk within 2 ** 25 of the origin has, far past the world border. */
const chunkKeyOf = (chunkX: number, chunkZ: number): number => chunkX * 0x4000000 + chunkZ;

/**
 * Java's `ScheduledTick.DRAIN_ORDER`: trigger tick, then priority, then the
 * order the ticks were scheduled in.
 */
const drainOrder = (a: ScheduledTick, b: ScheduledTick): number =>
    a.triggerTick - b.triggerTick || a.priority - b.priority || a.subTickOrder - b.subTickOrder;

/**
 * Java's `ScheduledTick.INTRA_TICK_DRAIN_ORDER`: priority, then schedule order.
 * The trigger tick is deliberately not a tiebreaker, so a high-priority tick
 * runs before a lower-priority one that has been waiting longer.
 */
const intraTickDrainOrder = (a: ScheduledTick, b: ScheduledTick): number =>
    a.priority - b.priority || a.subTickOrder - b.subTickOrder;

/** A tick while a list holds it: what was asked for, and where the list filed it. */
class QueuedTick implements ScheduledTick {
    /** The next tick in the same slot of the {@link TickIndex} that holds this one. */
    public nextInSlot: QueuedTick | undefined;
    /** The tick its chunk queued before this one. */
    public previousInChunk: QueuedTick | undefined;
    /** The tick its chunk queued after this one. */
    public nextInChunk: QueuedTick | undefined;
    /** Cleared once the tick is taken off the list. The bucket or the held list it is in skips it then. */
    public queued = true;

    public constructor(
        public readonly type: string,
        public readonly at: BlockPosition,
        public readonly triggerTick: number,
        public readonly priority: number,
        public readonly subTickOrder: number,
        public readonly chunk: ChunkTicks
    ) {}
}

/** The ticks one chunk has queued, Java's `LevelChunkTicks`, linked in the order they were queued. */
class ChunkTicks {
    public first: QueuedTick | undefined;
    public last: QueuedTick | undefined;
    /**
     * Due ticks that wait here, out of their buckets, because the chunk could not tick when they
     * came due. A player at the edge of the loaded world leaves thousands of fluid ticks waiting for
     * chunks that are not loaded yet, and none of them is read again until its chunk may tick.
     */
    public held: QueuedTick[] | undefined;
    /** Whether the chunk may tick, which holds for the round of asking it was asked in. */
    public mayTick = true;
    public askedIn = 0;

    public constructor(
        public readonly x: number,
        public readonly z: number
    ) {}
}

/** The ticks that come due on one game tick. */
class TickBucket {
    public readonly ticks: QueuedTick[] = [];
    /** Whether `ticks` is in drain order, which a tick that outranks one queued before it ends. */
    public ordered = true;

    /** Adds a tick that comes due on this bucket's game tick. */
    public push(tick: QueuedTick): void {
        const last = this.ticks[this.ticks.length - 1];
        if (last !== undefined && intraTickDrainOrder(last, tick) > 0) this.ordered = false;
        this.ticks.push(tick);
    }
}

/**
 * Finds a tick by its position and type without building a string of them.
 *
 * A slot is a number made of the position's low bits. The ticks that share one, which are those of
 * several types at one position and those of positions 1024 blocks apart, form a chain through
 * {@link QueuedTick.nextInSlot}, and a lookup compares each of them in full.
 */
class TickIndex {
    private readonly slots = new Map<number, QueuedTick>();

    private static slotOf({ x, y, z }: BlockPosition): number {
        return ((x & 1023) << 21) | ((z & 1023) << 11) | (y & 2047);
    }

    /** The first tick of the chain a position's ticks are in. */
    public chainAt(at: BlockPosition): QueuedTick | undefined {
        return this.slots.get(TickIndex.slotOf(at));
    }

    /** The tick filed for a position and type, or undefined when there is none. */
    public find(at: BlockPosition, type: string): QueuedTick | undefined {
        let tick = this.chainAt(at);
        while (tick !== undefined && !(samePosition(tick.at, at) && tick.type === type)) tick = tick.nextInSlot;
        return tick;
    }

    /** Files a tick, which no index may hold already. */
    public add(tick: QueuedTick): void {
        const slot = TickIndex.slotOf(tick.at);
        tick.nextInSlot = this.slots.get(slot);
        this.slots.set(slot, tick);
    }

    /** Takes out a tick this index holds. */
    public remove(tick: QueuedTick): void {
        const slot = TickIndex.slotOf(tick.at);
        const next = tick.nextInSlot;
        tick.nextInSlot = undefined;
        let before = this.slots.get(slot);
        if (before === tick) {
            if (next === undefined) this.slots.delete(slot);
            else this.slots.set(slot, next);
            return;
        }
        while (before !== undefined && before.nextInSlot !== tick) before = before.nextInSlot;
        if (before !== undefined) before.nextInSlot = next;
    }
}

/**
 * One tick list: Java's `LevelTicks` for a single kind, block or fluid.
 *
 * Java shards the queue per chunk and merges the shards in `drainContainers`. This queues the ticks
 * of the whole world by the game tick they come due on, which produces the same order whenever every
 * due tick has the same trigger tick. The two differ only for a backlog that the per-tick budget left
 * behind, and there this ordering is the stricter one: it runs the oldest ticks first.
 *
 * A game tick costs the ticks due on it, however many are queued for later ones, and unloading a
 * chunk costs the chunk's own.
 */
export class TickList {
    /** Every queued tick by position and type. */
    private readonly index = new TickIndex();
    /** The chunks with a tick queued, by {@link chunkKeyOf}. */
    private readonly chunks = new Map<number, ChunkTicks>();
    /** The chunk the last tick was queued in. A fluid that spreads queues many in one chunk in a row. */
    private lastChunk: ChunkTicks | undefined;
    /** The queued ticks that are not held, by the game tick they come due on. */
    private readonly buckets = new Map<number, TickBucket>();
    /** The game ticks that have a bucket, the latest first, so the next one due is at the end. */
    private readonly bucketed: number[] = [];
    /** The chunks that hold due ticks; see {@link ChunkTicks.held}. */
    private readonly holding = new Set<ChunkTicks>();
    private queuedCount = 0;
    /** The current round of asking which chunks may tick: a game tick, or a revision of the answers. */
    private round = 0;
    /** The revision the round is for, or undefined when it is one game tick's. */
    private roundRevision: number | undefined;
    private batch: QueuedTick[] = [];
    /** Where in the batch the next tick to run is. */
    private batchNext = 0;
    /** The batch's ticks still to run, once {@link TickList.willTickThisTick} has asked about one. */
    private batchIndex: TickIndex | undefined;
    private subTickCounter = 0;

    /**
     * Hears each tick queued and each tick taken off, in the order they happen. A host that keeps
     * a history of its world sets it; {@link TickList.restore} does not report to it.
     */
    public observer: TickListObserver | undefined;

    /**
     * Queue a tick, unless one is already queued for the same position and type.
     *
     * Java's `LevelChunkTicks.schedule` adds to a `ticksPerPosition` set first
     * and drops the tick when the set already holds it, which is the rule the
     * wiki states for repeaters: "any attempt to schedule a tick while one
     * already exists is completely ignored".
     *
     * @param at - The position the tick fires for.
     * @param type - The block or fluid identifier.
     * @param triggerTick - The absolute game tick to fire on.
     * @param priority - One of {@link TICK_PRIORITIES}, defaulting to `NORMAL`.
     * @returns True when the tick was queued, false when one already existed.
     */
    schedule(at: BlockPosition, type: string, triggerTick: number, priority: number = TICK_PRIORITIES.NORMAL): boolean {
        if (this.index.find(at, type) !== undefined) return false;
        const tick = this.enqueue(at, type, triggerTick, priority, this.subTickCounter++);
        this.observer?.({ at: tick.at, type, before: null, after: timingOf(tick) });
        return true;
    }

    /**
     * Puts one tick back as a recorded change left it, without reporting it: queued with the
     * timing given, or taken off when the timing is null. A host undoes a change or replays its
     * history through this.
     *
     * @param at - The tick's position.
     * @param type - The block or fluid identifier.
     * @param timing - What the tick holds, or null for no tick at that position and type.
     */
    restore(at: BlockPosition, type: string, timing: ScheduledTickTiming | null): void {
        const queued = this.index.find(at, type);
        if (queued !== undefined) this.dequeue(queued);
        if (timing === null) return;
        this.enqueue(at, type, timing.triggerTick, timing.priority, timing.subTickOrder);
        // Ticks queued after this sort after it, as they did when it was first queued.
        this.subTickCounter = Math.max(this.subTickCounter, timing.subTickOrder + 1);
    }

    /** Whether a tick is queued for this position and type. */
    hasScheduledTick(at: BlockPosition, type: string): boolean {
        return this.index.find(at, type) !== undefined;
    }

    /**
     * Whether a queued tick is in the batch the current game tick is running,
     * which is Java's `LevelTicks.willTickThisTick`. A diode calls it to avoid
     * rescheduling a tick that is about to run.
     */
    willTickThisTick(at: BlockPosition, type: string): boolean {
        if (this.batchNext >= this.batch.length) return false;
        // Built by the first question of a game tick, as Java's `calculateTickSetIfNeeded` does:
        // most batches hold no diode, and nothing else asks.
        let index = this.batchIndex;
        if (index === undefined) {
            index = new TickIndex();
            for (let i = this.batchNext; i < this.batch.length; i++) index.add(this.batch[i]!);
            this.batchIndex = index;
        }
        return index.find(at, type) !== undefined;
    }

    /** How many ticks are queued. */
    count(): number {
        return this.queuedCount;
    }

    /**
     * Whether any tick is queued for a position inside one chunk, without copying them.
     *
     * @param chunkX - The chunk's x, in chunks.
     * @param chunkZ - The chunk's z, in chunks.
     */
    hasTicksInChunk(chunkX: number, chunkZ: number): boolean {
        return this.chunks.has(chunkKeyOf(chunkX, chunkZ));
    }

    /**
     * Copies the ticks queued for positions inside one chunk, in drain order, as
     * {@link TickList.snapshot} lists them. Reads no other chunk's ticks.
     *
     * @param chunkX - The chunk's x, in chunks.
     * @param chunkZ - The chunk's z, in chunks.
     */
    ticksInChunk(chunkX: number, chunkZ: number): readonly ScheduledTick[] {
        const chunk = this.chunks.get(chunkKeyOf(chunkX, chunkZ));
        if (chunk === undefined) return [];
        const ticks: ScheduledTick[] = [];
        for (let tick = chunk.first; tick !== undefined; tick = tick.nextInChunk) ticks.push(copyOf(tick));
        return ticks.sort(drainOrder);
    }

    /**
     * Takes every tick of one chunk off the list, which is what Java's `LevelTicks.removeContainer`
     * does when the chunk unloads. A host saves them with the chunk first and schedules them again
     * when it loads.
     *
     * @param chunkX - The chunk's x, in chunks.
     * @param chunkZ - The chunk's z, in chunks.
     * @returns How many ticks were taken off.
     */
    clearChunk(chunkX: number, chunkZ: number): number {
        const before = this.queuedCount;
        let tick = this.chunks.get(chunkKeyOf(chunkX, chunkZ))?.first;
        while (tick !== undefined) {
            const next = tick.nextInChunk;
            this.takeOff(tick);
            tick = next;
        }
        return before - this.queuedCount;
    }

    /**
     * Copies the pending ticks in drain order for diagnostics and replay comparisons.
     *
     * Each position is copied too, so callers cannot mutate a queued tick through the returned
     * state.
     */
    snapshot(): readonly ScheduledTick[] {
        const ticks: ScheduledTick[] = [];
        for (const chunk of this.chunks.values())
            for (let tick = chunk.first; tick !== undefined; tick = tick.nextInChunk) ticks.push(copyOf(tick));
        return ticks.sort(drainOrder);
    }

    /** Remove every queued tick at one position, which a destroyed block needs. */
    clearAt(at: BlockPosition): void {
        let tick = this.index.chainAt(at);
        while (tick !== undefined) {
            const next = tick.nextInSlot;
            if (samePosition(tick.at, at)) this.takeOff(tick);
            tick = next;
        }
    }

    /**
     * Collect every tick due at `currentTick`, up to the budget, and run them.
     *
     * Collection takes the oldest ticks first, as Java's per-chunk queues do.
     * The collected batch then runs in `INTRA_TICK_DRAIN_ORDER`, priority before
     * schedule order. A tick scheduled by a handler during the batch lands in a
     * later game tick, never in the batch being run, which is what makes a
     * repeater chain take its delay rather than collapsing into one tick.
     *
     * The budget is a count and nothing else. The list reads no clock, so a slow host runs the
     * same ticks as a fast one and only takes longer to do it.
     *
     * @param currentTick - The game tick to run.
     * @param run - Called once per due tick, in order.
     * @param maxTicks - The per-tick budget, defaulting to Java's 65536. Due ticks past it stay
     * queued, still due, and run first on the next game tick.
     * @param canTick - Whether a chunk's ticks may run now, Java's `LevelTicks` tick check. A due
     * tick in a chunk that may not stays queued, still due, and counts against no budget.
     * @param canTickRevision - A number that changes whenever an answer of `canTick` may have
     * changed. A chunk is then asked about once a revision. Without it, a chunk with a due tick is
     * asked about once every game tick.
     * @returns How many ticks ran.
     */
    tick(
        currentTick: number,
        run: TickHandler,
        maxTicks: number = MAX_SCHEDULED_TICKS_PER_TICK,
        canTick?: (chunkX: number, chunkZ: number) => boolean,
        canTickRevision?: number
    ): number {
        const ready: QueuedTick[] = [];
        // The oldest due ticks run first, up to the budget, as one drain-ordered queue would take
        // them; the rest go back to wait, still due.
        const merged = this.collectDue(ready, currentTick, canTick, canTickRevision);
        for (const late of ready.splice(maxTicks)) this.bucketFor(late.triggerTick).push(late);

        for (let i = 0; i < ready.length; i++) this.takeOff(ready[i]!);

        // The ticks of one game tick are in this order already.
        if (merged) ready.sort(intraTickDrainOrder);
        this.beginBatch(ready);
        for (let i = 0; i < ready.length; i++) run(this.nextInBatch());
        this.beginBatch([]);
        return ready.length;
    }

    /** Puts a batch where {@link TickList.willTickThisTick} looks for the ticks still to run. */
    private beginBatch(ticks: QueuedTick[]): void {
        this.batch = ticks;
        this.batchNext = 0;
        this.batchIndex = undefined;
    }

    /** The batch's next tick, which from now on is running and no longer waiting to run. */
    private nextInBatch(): QueuedTick {
        const tick = this.batch[this.batchNext++]!;
        this.batchIndex?.remove(tick);
        return tick;
    }

    /**
     * Takes every due tick that may run out of its bucket or its chunk's held list, in drain order,
     * and holds the due ticks of chunks that may not tick.
     *
     * @returns Whether the ticks came from more than one place, and so may have different trigger
     * ticks.
     */
    private collectDue(
        ready: QueuedTick[],
        currentTick: number,
        canTick: ((chunkX: number, chunkZ: number) => boolean) | undefined,
        canTickRevision: number | undefined
    ): boolean {
        let released = false;
        if (canTickRevision === undefined || canTickRevision !== this.roundRevision) {
            this.roundRevision = canTickRevision;
            this.round++;
            for (const chunk of this.holding) {
                if (!this.mayTick(chunk, canTick)) continue;
                this.holding.delete(chunk);
                for (const tick of chunk.held ?? []) if (tick.queued) ready.push(tick);
                chunk.held = undefined;
                released = true;
            }
        }

        let taken = 0;
        for (;;) {
            const due = this.bucketed[this.bucketed.length - 1];
            if (due === undefined || due > currentTick) break;
            this.bucketed.pop();
            const bucket = this.buckets.get(due)!;
            this.buckets.delete(due);
            taken++;
            const { ticks } = bucket;
            if (!bucket.ordered) ticks.sort(intraTickDrainOrder);
            for (let i = 0; i < ticks.length; i++) {
                const tick = ticks[i]!;
                if (!tick.queued) continue;
                const chunk = tick.chunk;
                if (this.mayTick(chunk, canTick)) ready.push(tick);
                else if (chunk.held === undefined) {
                    chunk.held = [tick];
                    this.holding.add(chunk);
                } else chunk.held.push(tick);
            }
        }

        // Buckets come out in drain order already, so only released held ticks need merging.
        if (released) ready.sort(drainOrder);
        return released || taken > 1;
    }

    /** Whether a chunk may tick, asked once a round. */
    private mayTick(chunk: ChunkTicks, canTick: ((chunkX: number, chunkZ: number) => boolean) | undefined): boolean {
        if (chunk.askedIn !== this.round) {
            chunk.askedIn = this.round;
            chunk.mayTick = canTick === undefined || canTick(chunk.x, chunk.z);
        }
        return chunk.mayTick;
    }

    /** Queues a tick no position and type of which is queued, without reporting it. */
    private enqueue(
        at: BlockPosition,
        type: string,
        triggerTick: number,
        priority: number,
        subTickOrder: number
    ): QueuedTick {
        // A copy, so a caller that moves its own position afterwards cannot move the queued tick
        // away from where the index filed it.
        const position = { x: at.x, y: at.y, z: at.z };
        const chunk = this.chunkFor(at.x >> 4, at.z >> 4);
        const tick = new QueuedTick(type, position, triggerTick, priority, subTickOrder, chunk);

        tick.previousInChunk = chunk.last;
        if (chunk.last === undefined) chunk.first = tick;
        else chunk.last.nextInChunk = tick;
        chunk.last = tick;

        this.index.add(tick);
        this.bucketFor(triggerTick).push(tick);
        this.queuedCount++;
        return tick;
    }

    /** Takes a tick off the list and reports it. */
    private takeOff(tick: QueuedTick): void {
        this.dequeue(tick);
        this.observer?.({ at: tick.at, type: tick.type, before: timingOf(tick), after: null });
    }

    /**
     * Takes a tick out of the index and out of its chunk, without reporting it. It stays in the
     * bucket or the held list it waits in, which skips it once it gets there: finding it there would
     * read the ticks of other chunks.
     */
    private dequeue(tick: QueuedTick): void {
        tick.queued = false;
        this.queuedCount--;
        this.index.remove(tick);

        const { chunk, previousInChunk: previous, nextInChunk: next } = tick;
        tick.previousInChunk = undefined;
        tick.nextInChunk = undefined;
        if (previous === undefined) chunk.first = next;
        else previous.nextInChunk = next;
        if (next === undefined) chunk.last = previous;
        else next.previousInChunk = previous;
        if (chunk.first !== undefined) return;

        this.chunks.delete(chunkKeyOf(chunk.x, chunk.z));
        if (chunk.held !== undefined) this.holding.delete(chunk);
        if (this.lastChunk === chunk) this.lastChunk = undefined;
    }

    /** The queued ticks of one chunk, which a chunk without any gets an empty list for. */
    private chunkFor(chunkX: number, chunkZ: number): ChunkTicks {
        const last = this.lastChunk;
        if (last !== undefined && last.x === chunkX && last.z === chunkZ) return last;

        const key = chunkKeyOf(chunkX, chunkZ);
        let chunk = this.chunks.get(key);
        if (chunk === undefined) {
            chunk = new ChunkTicks(chunkX, chunkZ);
            this.chunks.set(key, chunk);
        }
        this.lastChunk = chunk;
        return chunk;
    }

    /** The bucket of one game tick, in its place among the others. */
    private bucketFor(triggerTick: number): TickBucket {
        let bucket = this.buckets.get(triggerTick);
        if (bucket === undefined) {
            bucket = new TickBucket();
            this.buckets.set(triggerTick, bucket);
            // Read from the end, where the soonest are: most ticks are due within a few game ticks.
            let place = this.bucketed.length;
            while (place > 0 && this.bucketed[place - 1]! < triggerTick) place--;
            this.bucketed.splice(place, 0, triggerTick);
        }
        return bucket;
    }
}

/**
 * The block tick list and the fluid tick list, which `ServerLevel.tick` runs in
 * that order: `blockTicks.tick` before `fluidTicks.tick`, both before block
 * events and entities.
 */
export class TickScheduler {
    private readonly lists: Record<TickKind, TickList> = { block: new TickList(), fluid: new TickList() };

    /** One of the two tick lists. */
    list(kind: TickKind): TickList {
        return this.lists[kind];
    }

    /**
     * Hears every change to both lists, each with the list it was made to, or stops when given
     * undefined.
     */
    observe(observer: ((kind: TickKind, change: TickListChange) => void) | undefined): void {
        for (const kind of ['block', 'fluid'] as const)
            this.lists[kind].observer = observer === undefined ? undefined : (change) => observer(kind, change);
    }

    /** Copies pending block and fluid ticks without changing their live drain order. */
    snapshot(): { readonly block: readonly ScheduledTick[]; readonly fluid: readonly ScheduledTick[] } {
        return { block: this.lists.block.snapshot(), fluid: this.lists.fluid.snapshot() };
    }

    /**
     * Run one game tick: block ticks first, then fluid ticks, matching the order
     * in `ServerLevel.tick`.
     *
     * @param currentTick - The game tick to run.
     * @param run - Called with each due tick and the list it came from.
     * @param maxTicks - The per-list budget, defaulting to Java's 65536.
     * @param canTick - Whether a list's ticks in a chunk may run now; see {@link TickList.tick}.
     * @param canTickRevision - Changes whenever an answer of `canTick` may; see {@link TickList.tick}.
     * @returns How many ticks ran across both lists.
     */
    tick(
        currentTick: number,
        run: (kind: TickKind, tick: ScheduledTick) => void,
        maxTicks: number = MAX_SCHEDULED_TICKS_PER_TICK,
        canTick?: (kind: TickKind, chunkX: number, chunkZ: number) => boolean,
        canTickRevision?: number
    ): number {
        const tickList = (kind: TickKind): number =>
            this.lists[kind].tick(
                currentTick,
                (tick) => run(kind, tick),
                maxTicks,
                canTick === undefined ? undefined : (chunkX, chunkZ) => canTick(kind, chunkX, chunkZ),
                canTickRevision
            );
        const blocks = tickList('block');
        return blocks + tickList('fluid');
    }
}
