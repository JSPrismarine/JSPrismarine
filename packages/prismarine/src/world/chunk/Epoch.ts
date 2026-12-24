/**
 * Counts the changes of one kind, wherever in this process they happen.
 *
 * A reader keeps the count beside what it read, which stays right while the count stands still.
 */
export class Epoch {
    private changes = 0;

    /** How many changes there were so far. */
    public get current(): number {
        return this.changes;
    }

    /** Counts one more change. */
    public advance(): void {
        this.changes++;
    }
}

/**
 * Counts every block write and storage swap. A chunk whose last block revision was read at the
 * current count cannot have changed since, so it skips summing its sections.
 */
export const blockWriteEpoch = new Epoch();

/**
 * Counts what makes a list of the sections that take random ticks wrong: a section asked whether it
 * does gets its first palette entry that does or another storage, or a chunk asked for its sections
 * gets another sub chunk. A list made at the current count misses none, and none ever leaves it,
 * since a palette only grows. A write to the biomes of such a chunk counts too, since they say
 * whether water can freeze there. A chunk nobody asked yet counts nothing as it is filled.
 */
export const randomTickEpoch = new Epoch();

/**
 * Counts each time a chunk comes to hold its first block entity of a kind the world ticks, or loses
 * its last, so what was read of the kinds a chunk holds stays right while the count stands still.
 */
export const tickableEpoch = new Epoch();
