import { coordinatePairKey } from './positionKeys';
import type { CoordinatePairKey } from './positionKeys';

/**
 * Positions whose block should be given a chance to react, and when.
 *
 * Every kind of block physics is the same shape of problem: something changed *there*, so something
 * else may now have to happen *here*. Sand needs to know the block beneath it went away, a flower
 * needs to know the same, and water needs to know a hole opened beside it. Rather than have each of
 * those walk the world looking for work, a change announces itself and the blocks around it are
 * queued to look at their own situation once.
 *
 * Three properties earn this its own class:
 *
 * - **Deduplication.** Breaking one block queues its six neighbors, and each of those may queue
 *   theirs; without collapsing repeats, a column of falling sand queues the same positions over and
 *   over and the queue grows faster than it drains.
 * - **Delay.** Water spreads on a timer rather than instantly, and a falling block descends a block
 *   at a time. Both need to say "look at this again shortly" without blocking anything.
 * - **A budget.** A large enough cascade - a lake breached into a cavern - must not be allowed to
 *   take the tick down with it. Work left over is simply carried to the next tick.
 */

/**
 * How many updates one tick may process before leaving the rest for the next.
 *
 * A count and nothing else, so the same queue drains the same way on every host. A host too slow
 * to run this many in a tick's period ticks slower and does not process fewer.
 */
export const BLOCK_UPDATE_BUDGET_PER_TICK = 4096;

/** Integer world coordinates queued for a block-physics check. */
export interface BlockUpdate {
    x: number;
    y: number;
    z: number;
}

/** A position that waits, linked to the ones queued before and after it. */
class PendingUpdate {
    public dueTick = 0;
    public previous: PendingUpdate | undefined;
    public next: PendingUpdate | undefined;

    public constructor(
        public readonly x: number,
        public readonly y: number,
        public readonly z: number,
        public readonly chunk: PendingChunk
    ) {}
}

/** The positions waiting in one chunk. */
class PendingChunk {
    /** By {@link cellOf}. */
    public readonly updates = new Map<number, PendingUpdate>();

    public constructor(
        public readonly x: number,
        public readonly z: number
    ) {}
}

/** A block position as one number no other position of its chunk has. */
const cellOf = (x: number, y: number, z: number): number => (y * 16 + (z & 15)) * 16 + (x & 15);

/**
 * Hears one change to the queue: a position queued, moved to an earlier tick or taken off. The
 * due tick before and after, null for no update at the position.
 */
export type BlockUpdateObserver = (
    x: number,
    y: number,
    z: number,
    before: number | null,
    after: number | null
) => void;

/**
 * Coalesces delayed block-physics checks and drains them within a per-tick budget.
 *
 * The world's change log records every change to the queue through {@link BlockUpdateScheduler.observer},
 * so undoing a unit that wrote a block also takes back the updates the write queued, and a
 * snapshot of the queue plus the log reaches the queue a later tick holds.
 */
export class BlockUpdateScheduler {
    /**
     * The chunks with a position waiting, by {@link coordinatePairKey}.
     *
     * A position waits once. Re-queuing one that is already waiting keeps the *earlier* of the two
     * times: a block asked to look at itself now and also in five ticks should look now, and
     * looking twice would be wasted work.
     */
    private readonly chunks = new Map<CoordinatePairKey, PendingChunk>();

    /** The chunk of the last position asked about. The seven a change queues are mostly in one. */
    private lastChunk: PendingChunk | undefined;

    /** The waiting positions in the order they are processed in, which is the order they were queued in. */
    private first: PendingUpdate | undefined;
    private last: PendingUpdate | undefined;
    private waiting = 0;

    /** Earliest due tick, allowing an all-future queue to return without scanning. */
    private earliestDue = Number.POSITIVE_INFINITY;

    /**
     * Hears each change in the order it happens. The world sets it to its change log;
     * {@link BlockUpdateScheduler.restore} does not report to it.
     */
    public observer: BlockUpdateObserver | undefined;

    /**
     * Queues a position to be looked at.
     * @param {number} x - World x.
     * @param {number} y - World y.
     * @param {number} z - World z.
     * @param {number} now - The current tick.
     * @param {number} [delay=1] - Ticks to wait. Never zero: a block reacting within the change
     * that caused it would recurse through the whole cascade in one call.
     */
    public schedule(x: number, y: number, z: number, now: number, delay = 1): void {
        const dueTick = now + Math.max(1, delay);
        const waiting = this.find(x, y, z);
        if (waiting !== undefined && waiting.dueTick <= dueTick) return;

        const before = waiting?.dueTick ?? null;
        this.put(waiting ?? this.append(x, y, z), dueTick);
        this.observer?.(x, y, z, before, dueTick);
    }

    /**
     * Queues the six blocks touching a position, and the position itself.
     *
     * What a change announces. The block that changed is included because it may itself now be
     * unsupported - placing a flower and pulling the ground out from under it in the same breath.
     */
    public scheduleAround(x: number, y: number, z: number, now: number, delay = 1): void {
        this.schedule(x, y, z, now, delay);

        this.schedule(x + 1, y, z, now, delay);
        this.schedule(x - 1, y, z, now, delay);
        this.schedule(x, y + 1, z, now, delay);
        this.schedule(x, y - 1, z, now, delay);
        this.schedule(x, y, z + 1, now, delay);
        this.schedule(x, y, z - 1, now, delay);
    }

    /**
     * Puts one position back as a recorded change left it, without reporting it: queued for the
     * tick given, or taken off when it is null. A position already queued keeps its place in the
     * processing order, and a new one goes last, as a schedule does.
     */
    public restore(x: number, y: number, z: number, dueTick: number | null): void {
        const waiting = this.find(x, y, z);
        if (dueTick !== null) this.put(waiting ?? this.append(x, y, z), dueTick);
        else if (waiting !== undefined) this.remove(waiting);
    }

    /** How many positions are waiting. */
    public size(): number {
        return this.waiting;
    }

    /**
     * Whether any position inside one chunk is waiting.
     * @param {number} chunkX - The chunk's x, in chunks.
     * @param {number} chunkZ - The chunk's z, in chunks.
     */
    public hasPendingInChunk(chunkX: number, chunkZ: number): boolean {
        return this.chunks.has(coordinatePairKey(chunkX, chunkZ));
    }

    /**
     * Copies pending positions and due ticks in their processing order.
     *
     * The order is meaningful: when the per-tick budget leaves work queued, the next positions
     * processed depend on it.
     */
    public snapshot(): readonly { readonly dueTick: number; readonly position: BlockUpdate }[] {
        const queued: { readonly dueTick: number; readonly position: BlockUpdate }[] = [];
        for (let update = this.first; update !== undefined; update = update.next)
            queued.push({ dueTick: update.dueTick, position: { x: update.x, y: update.y, z: update.z } });
        return queued;
    }

    /** Takes every position off the queue, reporting each. */
    public clear(): void {
        for (let update = this.first; update !== undefined; update = update.next) this.takeOff(update);
    }

    /**
     * Takes the updates that have come due.
     * @param {number} now - The current tick.
     * @returns {BlockUpdate[]} At most {@link BLOCK_UPDATE_BUDGET_PER_TICK} of them; the rest stay queued.
     */
    public due(now: number): BlockUpdate[] {
        const ready: BlockUpdate[] = [];
        if (this.earliestDue > now) return ready;

        let update = this.first;
        this.earliestDue = Number.POSITIVE_INFINITY;
        while (update !== undefined && ready.length < BLOCK_UPDATE_BUDGET_PER_TICK) {
            if (update.dueTick > now) this.comesDue(update.dueTick);
            else {
                ready.push({ x: update.x, y: update.y, z: update.z });
                this.takeOff(update);
            }
            update = update.next;
        }
        // The ones the budget left are looked at on the next tick.
        if (update !== undefined) this.comesDue(now);
        return ready;
    }

    /** The update waiting at a position, or undefined when there is none. */
    private find(x: number, y: number, z: number): PendingUpdate | undefined {
        return this.chunkOf(x, z)?.updates.get(cellOf(x, y, z));
    }

    /** What the chunk of block x and z has waiting, or undefined when it has nothing. */
    private chunkOf(x: number, z: number): PendingChunk | undefined {
        const chunkX = x >> 4;
        const chunkZ = z >> 4;
        if (this.lastChunk?.x === chunkX && this.lastChunk.z === chunkZ) return this.lastChunk;
        const chunk = this.chunks.get(coordinatePairKey(chunkX, chunkZ));
        if (chunk !== undefined) this.lastChunk = chunk;
        return chunk;
    }

    /** Queues a position no update waits at, behind every other. */
    private append(x: number, y: number, z: number): PendingUpdate {
        let chunk = this.chunkOf(x, z);
        if (chunk === undefined) {
            chunk = new PendingChunk(x >> 4, z >> 4);
            this.chunks.set(coordinatePairKey(chunk.x, chunk.z), chunk);
            this.lastChunk = chunk;
        }
        const update = new PendingUpdate(x, y, z, chunk);
        chunk.updates.set(cellOf(x, y, z), update);
        update.previous = this.last;
        if (this.last === undefined) this.first = update;
        else this.last.next = update;
        this.last = update;
        this.waiting += 1;
        return update;
    }

    /** Sets the tick a position comes due on. */
    private put(update: PendingUpdate, dueTick: number): void {
        update.dueTick = dueTick;
        this.comesDue(dueTick);
    }

    /** Takes a position off the queue. It still leads to the one behind it, for the walk that took it off. */
    private remove(update: PendingUpdate): void {
        const { chunk, previous, next } = update;
        chunk.updates.delete(cellOf(update.x, update.y, update.z));
        if (chunk.updates.size === 0) {
            this.chunks.delete(coordinatePairKey(chunk.x, chunk.z));
            if (this.lastChunk === chunk) this.lastChunk = undefined;
        }
        if (previous === undefined) this.first = next;
        else previous.next = next;
        if (next === undefined) this.last = previous;
        else next.previous = previous;
        this.waiting -= 1;
    }

    /** Takes a position off the queue and reports it. */
    private takeOff(update: PendingUpdate): void {
        this.remove(update);
        this.observer?.(update.x, update.y, update.z, update.dueTick, null);
    }

    /** Notes that a position comes due on a tick; see {@link earliestDue}. */
    private comesDue(dueTick: number): void {
        if (Number.isNaN(dueTick)) this.earliestDue = Number.NEGATIVE_INFINITY;
        else if (dueTick < this.earliestDue) this.earliestDue = dueTick;
    }
}

export default BlockUpdateScheduler;
