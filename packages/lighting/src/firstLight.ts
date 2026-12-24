/**
 * A chunk's first light, computed where the chunk was built.
 *
 * A generation worker lights the chunk it built here, with no neighbors, and the server thread
 * adopts the result with {@link LightEngine.adoptChunk}, which floods only what crosses the
 * chunk's border. A scan on the server thread reads every block of the chunk and floods every
 * source in it.
 */
import type { BlockLightView } from './BlockLightView';
import { CHUNK_COLUMN_COUNT } from './coordinates';
import type { ChunkLight, SectionLight } from './LightEngine';
import { LightEngine } from './LightEngine';
import { MAX_LIGHT_LEVEL, SECTION_SIZE, SECTION_VOLUME } from './LightSection';

/**
 * A chunk's light computed with no neighbors: what a scan and a full flood give a chunk whose
 * neighbors are not loaded.
 * @param view - The chunk's blocks; a position outside the chunk is never read.
 * @param chunkX - The chunk x.
 * @param chunkZ - The chunk z.
 */
export const firstLightOf = (view: BlockLightView, chunkX: number, chunkZ: number): ChunkLight => {
    const engine = new LightEngine(view);
    engine.onChunkLoaded(chunkX, chunkZ);
    engine.flush();
    // The engine was just handed the chunk, so it holds it.
    return engine.exportChunk(chunkX, chunkZ)!;
};

/**
 * A chunk's blocks as flat tables, for {@link firstLightOfColumns}: a small number for each block,
 * its kind, and what each kind does to light.
 */
export interface ChunkLightColumns {
    /** The lowest block y, a multiple of 16. */
    readonly minY: number;
    /** How many blocks tall the chunk is, a multiple of 16. */
    readonly height: number;
    /** Whether the dimension has a sky. */
    readonly hasSkyLight: boolean;
    /** The kind of each block, a column at a time from the bottom up: `(x * 16 + z) * height + (y - minY)`. */
    readonly kinds: Uint16Array;
    /** The highest y in each column, `x * 16 + z`, that may do anything to light, or `minY - 1`. */
    readonly columnTops: Int32Array;
    /** The light each kind gives off. */
    readonly emission: Uint8Array;
    /** How much light each kind takes away. */
    readonly dampening: Uint8Array;
    /** 1 for each section, the lowest first, that may hold a block that gives off light. */
    readonly emittingSections: Uint8Array;
}

/** A queued cell is its column above these bits, which hold how far it is over the chunk's floor. */
const OFFSET_BITS = 16;
const OFFSET_MASK = (1 << OFFSET_BITS) - 1;

/**
 * The steps light takes out of a cell, in the order {@link LightEngine} takes them: west, east,
 * north, south, down and up.
 */
const STEPS = 6;
const SIDEWAYS_STEPS = 4;
const STEP_RISE = Int8Array.of(0, 0, 0, 0, -1, 1);
/** The column each step out of each column leads to, or -1 where it leaves the chunk. */
const STEP_COLUMN = Int16Array.from({ length: CHUNK_COLUMN_COUNT * STEPS }, (_, index) => {
    const column = Math.floor(index / STEPS);
    const sideways = [
        column >> 4 === 0 ? -1 : column - 16,
        column >> 4 === 15 ? -1 : column + 16,
        (column & 15) === 0 ? -1 : column - 1,
        (column & 15) === 15 ? -1 : column + 1
    ];
    return sideways[index % STEPS] ?? column;
});

/** One layer's flood through one chunk. The buffers are kept from chunk to chunk. */
class ChunkFlood {
    private levels = new Uint8Array();
    private queue = new Int32Array(8192);
    private queued = 0;
    /** The sections that hold light, counted from the floor, in the order each got its first. */
    private lit: number[] = [];

    /** Readies the buffers for one layer of a chunk this many blocks tall. */
    public start(height: number): void {
        const cells = CHUNK_COLUMN_COUNT * height;
        if (this.levels.length === cells) this.levels.fill(0);
        else this.levels = new Uint8Array(cells);
        this.queued = 0;
        this.lit = [];
    }

    /** Queues a cell. Its level is read when its turn comes. */
    public push(column: number, offset: number): void {
        if (this.queued === this.queue.length) this.queue = twiceAsLong(this.queue);
        this.queue[this.queued++] = (column << OFFSET_BITS) | offset;
    }

    /** Lights a cell on its own and queues it. */
    public seed(column: number, offset: number, height: number, level: number): void {
        this.levels[column * height + offset] = level;
        if (!this.lit.includes(offset >> 4)) this.lit.push(offset >> 4);
        this.push(column, offset);
    }

    /**
     * Runs the queue out.
     * @param kinds - The kind of each block.
     * @param cost - What a step into a block of each kind takes off the level, at least 1.
     * @param open - How far over the floor each column's open cells start, which hold the full level
     *   and are not stored: the chunk's height for a layer without any.
     */
    public run(kinds: Uint16Array, cost: Uint8Array, open: Int32Array, height: number): void {
        const levels = this.levels;
        const isLit = new Uint8Array(height / SECTION_SIZE);
        for (const section of this.lit) isLit[section] = 1;
        let queue = this.queue;
        let queued = this.queued;

        for (let head = 0; head < queued; head++) {
            const cell = queue[head]!;
            const column = cell >> OFFSET_BITS;
            const offset = cell & OFFSET_MASK;
            const level = offset >= open[column]! ? MAX_LIGHT_LEVEL : levels[column * height + offset]!;
            for (let step = 0; step < STEPS; step++) {
                const nextColumn = STEP_COLUMN[column * STEPS + step]!;
                const nextOffset = offset + STEP_RISE[step]!;
                if (nextColumn < 0 || nextOffset < 0 || nextOffset >= open[nextColumn]!) continue;

                // A step loses at least one level, so a cell this bright gains nothing whatever its
                // block does. Most are, and the block is the dearer read.
                const next = nextColumn * height + nextOffset;
                const held = levels[next]!;
                if (held >= level - 1) continue;
                const target = level - cost[kinds[next]!]!;
                if (held >= target) continue;

                levels[next] = target;
                const section = nextOffset >> 4;
                if (isLit[section] === 0) {
                    isLit[section] = 1;
                    this.lit.push(section);
                }
                if (queued === queue.length) queue = twiceAsLong(queue);
                queue[queued++] = (nextColumn << OFFSET_BITS) | nextOffset;
            }
        }
        this.queue = queue;
    }

    /** The lit sections in the order each was lit, their levels packed two per byte. */
    public sections(minY: number, height: number): SectionLight[] {
        const levels = this.levels;
        return this.lit.map((section) => {
            const packed = new Uint8Array(SECTION_VOLUME / 2);
            for (let column = 0; column < CHUNK_COLUMN_COUNT; column++) {
                const from = column * height + section * SECTION_SIZE;
                const to = (column * SECTION_SIZE) / 2;
                for (let pair = 0; pair < SECTION_SIZE / 2; pair++) {
                    packed[to + pair] = levels[from + pair * 2]! | (levels[from + pair * 2 + 1]! << 4);
                }
            }
            return { y: (minY >> 4) + section, levels: packed };
        });
    }
}

const twiceAsLong = (queue: Int32Array): Int32Array<ArrayBuffer> => {
    const longer = new Int32Array(queue.length * 2);
    longer.set(queue);
    return longer;
};

const chunkFlood = new ChunkFlood();

/** Lights every block that gives off light, a column at a time from the top down, and floods from there. */
const blockLightOf = (blocks: ChunkLightColumns, cost: Uint8Array): SectionLight[] => {
    const { minY, height, kinds, columnTops, emission, emittingSections } = blocks;
    chunkFlood.start(height);
    if (!emittingSections.includes(1)) return [];

    for (let column = 0; column < CHUNK_COLUMN_COUNT; column++) {
        const top = columnTops[column]! - minY;
        for (let section = top >> 4; section >= 0; section--) {
            if (emittingSections[section] !== 1) continue;
            const floor = section * SECTION_SIZE;
            for (let offset = Math.min(top, floor + SECTION_SIZE - 1); offset >= floor; offset--) {
                const level = emission[kinds[column * height + offset]!]!;
                if (level > 0) chunkFlood.seed(column, offset, height, Math.min(level, MAX_LIGHT_LEVEL));
            }
        }
    }
    chunkFlood.run(kinds, cost, new Int32Array(CHUNK_COLUMN_COUNT).fill(height), height);
    return chunkFlood.sections(minY, height);
};

/**
 * Floods the sky light that enters the chunk's covered cells. Each column's lowest open cell lights
 * the block below it, and its cells beside a taller column light that column sideways.
 */
const skyLightOf = (blocks: ChunkLightColumns, cost: Uint8Array, open: Int32Array): SectionLight[] => {
    const { minY, height, kinds } = blocks;
    chunkFlood.start(height);
    for (let column = 0; column < CHUNK_COLUMN_COUNT; column++) {
        const from = open[column]!;
        let to = from + 1;
        for (let step = 0; step < SIDEWAYS_STEPS; step++) {
            const beside = STEP_COLUMN[column * STEPS + step]!;
            if (beside >= 0) to = Math.max(to, open[beside]!);
        }
        for (let offset = from; offset < to; offset++) chunkFlood.push(column, offset);
    }
    chunkFlood.run(kinds, cost, open, height);
    return chunkFlood.sections(minY, height);
};

/**
 * {@link firstLightOf} for a chunk whose blocks are at hand as flat tables, as a generation worker
 * has them: the same scan and the same flood without a view, an engine or an object per block.
 */
export const firstLightOfColumns = (blocks: ChunkLightColumns): ChunkLight => {
    const { minY, height, kinds, columnTops, dampening } = blocks;
    /** How far over the floor the open sky starts in each column. */
    const open = new Int32Array(CHUNK_COLUMN_COUNT);
    for (let column = 0; column < CHUNK_COLUMN_COUNT; column++) {
        let offset = columnTops[column]! - minY;
        while (offset >= 0 && dampening[kinds[column * height + offset]!]! === 0) offset--;
        open[column] = offset + 1;
    }

    // What a step into each kind costs. Light fades by a level a block even through air.
    const cost = new Uint8Array(dampening.length);
    for (let kind = 0; kind < cost.length; kind++) cost[kind] = Math.max(1, dampening[kind]!);
    return {
        heightmap: open.map((offset) => minY + offset),
        block: blockLightOf(blocks, cost),
        sky: blocks.hasSkyLight ? skyLightOf(blocks, cost, open) : []
    };
};

/** Whether one entry of a section list that crossed a thread is a section's light. */
const isSectionLight = (value: unknown): boolean =>
    typeof value === 'object' &&
    value !== null &&
    'y' in value &&
    typeof value.y === 'number' &&
    'levels' in value &&
    value.levels instanceof Uint8Array;

/** Whether a value that crossed a thread boundary is a chunk's light. */
export const isChunkLight = (value: unknown): value is ChunkLight =>
    typeof value === 'object' &&
    value !== null &&
    'heightmap' in value &&
    value.heightmap instanceof Int32Array &&
    'block' in value &&
    Array.isArray(value.block) &&
    value.block.every(isSectionLight) &&
    'sky' in value &&
    Array.isArray(value.sky) &&
    value.sky.every(isSectionLight);

/** Every buffer a chunk's light owns, so a worker moves them rather than copying. */
export const chunkLightBuffers = (light: ChunkLight): ArrayBuffer[] => [
    light.heightmap.buffer,
    ...light.block.map(({ levels }) => levels.buffer),
    ...light.sky.map(({ levels }) => levels.buffer)
];
