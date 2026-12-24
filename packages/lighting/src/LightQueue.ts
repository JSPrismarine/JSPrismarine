import { columnKeyOf } from './coordinates';

/** One entry of a {@link LightQueue}. The queue reuses a single instance, so copy what you keep. */
export class LightNode {
    /** World x. */
    public x = 0;
    /** World y. */
    public y = 0;
    /** World z. */
    public z = 0;
    /** The level the node carries. Increase nodes ignore it; decrease nodes hold the level that went away. */
    public level = 0;
}

const COMPACT_THRESHOLD = 2048;

/** How many nodes one chunk column has queued, in every queue of an engine together. */
export class QueuedColumn {
    public nodes = 0;
}

/**
 * The nodes queued in one chunk column, the oldest at `head`.
 *
 * A node is one number: y above the 12 bits that hold its place in the chunk's x and z and its
 * level. A dimension's y never leaves -2048 to 2047, so it stays a small integer.
 */
class ColumnNodes {
    public readonly nodes: number[] = [];
    public head = 0;

    public constructor(
        public readonly key: number,
        /** World x of the chunk's lowest block. */
        public readonly baseX: number,
        /** World z of the chunk's lowest block. */
        public readonly baseZ: number,
        /** The engine's count for the chunk, which holds this column's nodes for as long as it has any. */
        public readonly queued: QueuedColumn
    ) {}
}

/**
 * A queue of light nodes, kept per chunk column as a flat array with one number per node.
 *
 * A light flood enqueues one node per block it touches, so the queue is the engine's hottest
 * allocation site. Packing a node into a number and handing out a single reused
 * {@link LightNode} keeps a flood of a hundred thousand blocks from allocating a hundred thousand
 * objects.
 *
 * The nodes of one column come out in the order they went in. {@link LightQueue.shift} empties the
 * column that has waited longest before it starts the next, and {@link LightQueue.nextWithin}
 * takes the nodes of a rectangle of columns and reads no other column, so finishing one chunk's
 * light costs the same however much is queued elsewhere.
 */
export class LightQueue {
    /** The columns that hold a node, in the order each got its first. */
    private readonly columns = new Map<number, ColumnNodes>();
    private count = 0;
    /** The column the last push went to and its chunk. A flood pushes into one column many times in a row. */
    private pushColumn: ColumnNodes | undefined;
    private pushChunkX = 0;
    private pushChunkZ = 0;
    /** The column {@link LightQueue.shift} is emptying. */
    private front: ColumnNodes | undefined;
    /** The rectangle {@link LightQueue.nextWithin} walks, by chunk, its ends inclusive. */
    private minChunkX = 0;
    private maxChunkX = 0;
    private minChunkZ = 0;
    private maxChunkZ = 0;
    /** The chunk whose turn it is in that walk, its column, and how many nodes of the turn are left. */
    private turnChunkX = 0;
    private turnChunkZ = 0;
    private turnColumn: ColumnNodes | undefined;
    private turnLeft = 0;
    /** Whether the walk's round through the rectangle has come to a node. */
    private foundInRound = false;
    private readonly cursor = new LightNode();

    /**
     * @param byColumn - Counts of queued nodes by chunk column, shared by every queue of one
     *   engine, so it can say which columns still have light to settle without asking each queue.
     */
    public constructor(private readonly byColumn: Map<number, QueuedColumn> = new Map()) {}

    /** The number of nodes waiting. */
    public get size(): number {
        return this.count;
    }

    /**
     * Appends a node.
     * @param {number} x - World x.
     * @param {number} y - World y.
     * @param {number} z - World z.
     * @param {number} level - The level the node carries; 0 for an increase node.
     */
    public push(x: number, y: number, z: number, level = 0): void {
        const chunkX = x >> 4;
        const chunkZ = z >> 4;
        let column = this.pushColumn;
        if (column === undefined || chunkX !== this.pushChunkX || chunkZ !== this.pushChunkZ) {
            column = this.columnFor(chunkX, chunkZ);
            this.pushColumn = column;
            this.pushChunkX = chunkX;
            this.pushChunkZ = chunkZ;
        }

        column.nodes.push((y << 12) | ((x & 15) << 8) | ((z & 15) << 4) | level);
        column.queued.nodes++;
        this.count++;
    }

    /**
     * Removes and returns the oldest node of the column that has waited longest.
     * @returns {LightNode | undefined} The node, or `undefined` when the queue is empty. The same
     * object comes back from every call and its fields change on the next `shift` or
     * {@link LightQueue.nextWithin}.
     */
    public shift(): LightNode | undefined {
        let column = this.front;
        if (column === undefined) {
            const first = this.columns.values().next();
            if (first.done === true) return undefined;

            column = first.value;
            this.front = column;
        }

        this.take(column);
        return this.cursor;
    }

    /**
     * Starts a walk over a rectangle of chunk columns, whose nodes {@link LightQueue.nextWithin}
     * then takes. It takes the place of a walk that was left unfinished.
     * @param {number} minChunkX - The lowest chunk x of the rectangle.
     * @param {number} maxChunkX - The highest chunk x of the rectangle, inclusive.
     * @param {number} minChunkZ - The lowest chunk z of the rectangle.
     * @param {number} maxChunkZ - The highest chunk z of the rectangle, inclusive.
     */
    public walkWithin(minChunkX: number, maxChunkX: number, minChunkZ: number, maxChunkZ: number): void {
        this.minChunkX = minChunkX;
        this.maxChunkX = maxChunkX;
        this.minChunkZ = minChunkZ;
        this.maxChunkZ = maxChunkZ;
        // The first step ends a round, and so starts one at the lowest corner.
        this.turnChunkX = maxChunkX;
        this.turnChunkZ = maxChunkZ;
        this.turnLeft = 0;
        this.foundInRound = true;
    }

    /**
     * Removes and returns the next node of the rectangle {@link LightQueue.walkWithin} was given.
     * A node queued inside the rectangle during the walk is part of it, so the walk ends once the
     * rectangle holds none. No column outside the rectangle is read.
     *
     * The columns take turns, and a turn hands over the nodes the column held when it started.
     * A flood therefore spreads through the rectangle one step at a time from every source in it,
     * as it does through a single queue, and not to the end of one column before the next begins.
     *
     * Nothing else may take from the queue during a walk.
     * @returns {LightNode | undefined} The node, or `undefined` when the rectangle holds none. The
     * same object comes back from every call, as it does from {@link LightQueue.shift}.
     */
    public nextWithin(): LightNode | undefined {
        while (this.turnLeft === 0) {
            if (!this.nextTurn()) return undefined;
        }

        this.turnLeft--;
        this.take(this.turnColumn!);
        return this.cursor;
    }

    /** Moves the walk to the next column of its rectangle. False after a round that found no node. */
    private nextTurn(): boolean {
        if (this.turnChunkZ < this.maxChunkZ) this.turnChunkZ++;
        else if (this.turnChunkX < this.maxChunkX) {
            this.turnChunkX++;
            this.turnChunkZ = this.minChunkZ;
        } else {
            if (!this.foundInRound) return false;
            this.turnChunkX = this.minChunkX;
            this.turnChunkZ = this.minChunkZ;
            this.foundInRound = false;
        }

        const column = this.columns.get(columnKeyOf(this.turnChunkX, this.turnChunkZ));
        if (column === undefined) return true;

        // What is queued in this column during its turn waits for the column's next turn. The column
        // is let go with its last node, and by then this turn is over.
        this.turnColumn = column;
        this.turnLeft = column.nodes.length - column.head;
        this.foundInRound = true;
        return true;
    }

    /** The column a node in a chunk joins, a new one when the queue holds no node there. */
    private columnFor(chunkX: number, chunkZ: number): ColumnNodes {
        const key = columnKeyOf(chunkX, chunkZ);
        const known = this.columns.get(key);
        if (known !== undefined) return known;

        let queued = this.byColumn.get(key);
        if (queued === undefined) {
            queued = new QueuedColumn();
            this.byColumn.set(key, queued);
        }
        const column = new ColumnNodes(key, chunkX << 4, chunkZ << 4, queued);
        this.columns.set(key, column);
        return column;
    }

    /** Moves a column's oldest node into the cursor, and lets the column go with its last node. */
    private take(column: ColumnNodes): void {
        const { nodes } = column;
        const node = nodes[column.head]! | 0;
        const cursor = this.cursor;
        cursor.x = column.baseX | ((node >> 8) & 15);
        cursor.y = node >> 12;
        cursor.z = column.baseZ | ((node >> 4) & 15);
        cursor.level = node & 15;
        column.head++;
        this.count--;
        column.queued.nodes--;
        if (column.queued.nodes === 0) this.byColumn.delete(column.key);

        if (column.head === nodes.length) {
            this.columns.delete(column.key);
            // Neither may be reached again: the next push to this column starts a new one.
            if (column === this.pushColumn) this.pushColumn = undefined;
            if (column === this.front) this.front = undefined;
        } else if (column.head >= COMPACT_THRESHOLD && column.head * 2 >= nodes.length) {
            nodes.splice(0, column.head);
            column.head = 0;
        }
    }
}
