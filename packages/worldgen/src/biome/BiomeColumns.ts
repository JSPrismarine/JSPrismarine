import { BiomeManager } from './BiomeManager';
import type { BiomeColumnResolver, BiomeResolver } from './BiomeSource';

/** The side of a chunk in biome cells. */
const CHUNK_CELLS = 4;

/** How many columns a chunk holds. */
const CHUNK_COLUMNS = CHUNK_CELLS * CHUNK_CELLS;

/** How many columns the jittered lookups of a chunk's blocks reach along x and along z. */
const LOOKUP_CELLS = CHUNK_CELLS + 2;

/**
 * How many columns a table holds along x and along z.
 *
 * A chunk's surface pass reads the 6 by 6 columns around it, so a chunk finds the columns its
 * neighbors resolved as long as the table keeps them. Over a recorded run of three moving players,
 * a worker resolved 29.1 columns a chunk with 64 along each side, against 28.1 with no limit.
 */
const TABLE_SIDE = 64;

/** What a slot of the table holds, from least to most. */
const EMPTY = 0;
/** The rows inside the dimension, which is what a chunk's cells give. */
const INSIDE = 1;
/** Every row. */
const WHOLE = 2;

/** The biomes of one chunk's cells. */
export interface ChunkBiomeCells {
    /** Each biome the chunk holds, in the order its cells first name them. */
    readonly palette: readonly string[];
    /** One palette index per cell, by y, then x, then z. */
    readonly indices: Uint16Array<ArrayBuffer>;
}

/** What a {@link BiomeColumns} answers from. */
export interface BiomeColumnsOptions {
    /** The biome of any one cell. */
    readonly resolver: BiomeResolver;
    /** The dimension's lowest block. */
    readonly minY: number;
    /** The dimension's height in blocks. */
    readonly height: number;
    /**
     * Binds a resolver of whole columns, with the answers `resolver` gives, to columns of `rows`
     * cells from `bottom` up. A table without one resolves a column cell by cell.
     */
    readonly columnResolver?: (bottom: number, rows: number) => BiomeColumnResolver | undefined;
    /** The biomes the column resolver's indices name. */
    readonly biomes?: readonly string[];
    /** How many columns to hold along x and along z, a power of two of at least 8; 64 by default. */
    readonly side?: number;
}

/**
 * A dimension's biomes, resolved a column of cells at a time and kept as small integers.
 *
 * Java never asks a biome source the same cell twice: `createBiomes` fills the chunk's biome array,
 * and every later stage reads that array. This server's stages read this table instead. A chunk
 * spans 1536 cells, and a multi-noise lookup per cell would sample six density functions and search
 * the climate tree for each, where the cells of a column share five of the six values.
 *
 * A column also holds the row of cells below the dimension and the row above it, which the jittered
 * lookup of a block near either end can pick.
 *
 * The table is direct-mapped: a column has one slot, and a colliding column takes the slot over.
 * The coordinates are compared before a slot is read, so an eviction costs a resolution and never an
 * answer. A cell's biome depends on the source and the seed alone, so a column held is never stale.
 */
export class BiomeColumns {
    /** The y of row 0 in cells, one cell below the dimension. */
    public readonly bottom: number;
    /** How many rows a column has: the dimension's cells, one below them and one above. */
    public readonly rows: number;
    /** The biome each id names. It grows when a new biome is met. */
    public readonly names: string[];
    /** Every held column's ids; {@link column} answers where one starts. */
    public readonly ids: Uint16Array;
    /**
     * The biome of one cell. Where the table does not hold the cell, the source answers for that
     * cell alone and nothing is stored, so a search over scattered cells resolves no whole columns
     * and evicts none.
     */
    public readonly resolve: BiomeResolver;

    private readonly side: number;
    private readonly keyX: Int32Array;
    private readonly keyZ: Int32Array;
    private readonly states: Uint8Array;
    private readonly idsByName: Map<string, number>;
    private readonly cellResolver: BiomeResolver;
    private readonly columnResolver: BiomeColumnResolver | undefined;

    public constructor(options: BiomeColumnsOptions) {
        this.bottom = (options.minY >> 2) - 1;
        this.rows = (options.height >> 2) + 2;
        this.names = [...(options.biomes ?? [])];
        this.idsByName = new Map(this.names.map((name, id) => [name, id]));
        this.cellResolver = options.resolver;
        this.columnResolver = options.columnResolver?.(this.bottom, this.rows);
        this.side = options.side ?? TABLE_SIDE;
        const slots = this.side * this.side;
        this.ids = new Uint16Array(slots * this.rows);
        this.keyX = new Int32Array(slots);
        this.keyZ = new Int32Array(slots);
        this.states = new Uint8Array(slots);
        this.resolve = (quartX, quartY, quartZ) => {
            const slot = this.slotOf(quartX, quartZ);
            const row = quartY - this.bottom;
            const top = this.rows - 1;
            const needed = row > 0 && row < top ? INSIDE : WHOLE;
            if (row < 0 || row > top || this.stateOf(slot, quartX, quartZ) < needed) {
                return this.cellResolver(quartX, quartY, quartZ);
            }
            return this.names[this.ids[slot * this.rows + row]!]!;
        };
    }

    /** Whether a column holds every cell the jittered lookup of a block from `minY` to `maxY` can pick. */
    public spans(minY: number, maxY: number): boolean {
        const top = this.bottom + this.rows - 1;
        return this.bottom <= BiomeManager.parentCell(minY) && BiomeManager.parentCell(maxY) + 1 <= top;
    }

    /**
     * Where the ids of a column start in {@link ids}, resolving the column when the table does not
     * hold all of it. A later call can hand the slot to another column.
     */
    public column(quartX: number, quartZ: number): number {
        return this.startOf(quartX, quartZ, WHOLE);
    }

    /**
     * Where the ids of every column that a chunk's blocks can look their biome up in start, by x,
     * then z: the chunk's 4 by 4 columns and the ring around them. The table holds them all until
     * another column is resolved, since two columns share a slot only when they lie at least
     * `side` apart along x or along z.
     */
    public columnsAround(chunkX: number, chunkZ: number): Int32Array {
        const starts = new Int32Array(LOOKUP_CELLS * LOOKUP_CELLS);
        let column = 0;
        for (let cellX = -1; cellX <= CHUNK_CELLS; cellX++) {
            for (let cellZ = -1; cellZ <= CHUNK_CELLS; cellZ++) {
                starts[column++] = this.column(chunkX * CHUNK_CELLS + cellX, chunkZ * CHUNK_CELLS + cellZ);
            }
        }
        return starts;
    }

    /** The biomes of one chunk's cells. */
    public chunkCells(chunkX: number, chunkZ: number): ChunkBiomeCells {
        const starts = new Int32Array(CHUNK_COLUMNS);
        for (let column = 0; column < CHUNK_COLUMNS; column++) {
            starts[column] = this.startOf(
                chunkX * CHUNK_CELLS + (column >> 2),
                chunkZ * CHUNK_CELLS + (column & (CHUNK_CELLS - 1)),
                INSIDE
            );
        }

        const { ids, names } = this;
        const height = this.rows - 2;
        const palette: string[] = [];
        // Each id's palette index plus one, or 0 for a biome no cell has named yet.
        const entries = new Uint16Array(names.length);
        const indices = new Uint16Array(height * CHUNK_COLUMNS);
        let cell = 0;
        for (let row = 1; row <= height; row++) {
            for (let column = 0; column < CHUNK_COLUMNS; column++) {
                const id = ids[starts[column]! + row]!;
                let entry = entries[id]!;
                if (entry === 0) {
                    entry = palette.push(names[id]!);
                    entries[id] = entry;
                }
                indices[cell++] = entry - 1;
            }
        }
        return { palette, indices };
    }

    /**
     * Stores the cells of a chunk that a table over the same source and seed resolved, such as one
     * in another worker, so this one need not resolve them again.
     */
    public remember(chunkX: number, chunkZ: number, cells: ChunkBiomeCells): void {
        const { ids, rows } = this;
        const { indices } = cells;
        const paletteIds = Uint16Array.from(cells.palette, (name) => this.idOf(name));
        for (let column = 0; column < CHUNK_COLUMNS; column++) {
            const quartX = chunkX * CHUNK_CELLS + (column >> 2);
            const quartZ = chunkZ * CHUNK_CELLS + (column & (CHUNK_CELLS - 1));
            const slot = this.slotOf(quartX, quartZ);
            if (this.stateOf(slot, quartX, quartZ) !== EMPTY) continue;

            const start = slot * rows;
            let cell = column;
            for (let row = 1; row < rows - 1; row++) {
                ids[start + row] = paletteIds[indices[cell]!]!;
                cell += CHUNK_COLUMNS;
            }
            this.hold(slot, quartX, quartZ, INSIDE);
        }
    }

    /** Where a column's ids start, once its slot holds at least the rows of `needed`. */
    private startOf(quartX: number, quartZ: number, needed: number): number {
        const slot = this.slotOf(quartX, quartZ);
        const start = slot * this.rows;
        if (this.stateOf(slot, quartX, quartZ) >= needed) return start;

        // A resolver that throws leaves the slot empty rather than half filled.
        this.states[slot] = EMPTY;
        if (this.columnResolver !== undefined) {
            this.columnResolver(quartX, quartZ, this.ids, start);
        } else {
            for (let row = 0; row < this.rows; row++) {
                this.ids[start + row] = this.idOf(this.cellResolver(quartX, this.bottom + row, quartZ));
            }
        }
        this.hold(slot, quartX, quartZ, WHOLE);
        return start;
    }

    private slotOf(quartX: number, quartZ: number): number {
        const mask = this.side - 1;
        return (quartX & mask) * this.side + (quartZ & mask);
    }

    /** What a slot holds of one column, which is nothing when another column took it. */
    private stateOf(slot: number, quartX: number, quartZ: number): number {
        return this.keyX[slot] === quartX && this.keyZ[slot] === quartZ ? this.states[slot]! : EMPTY;
    }

    private hold(slot: number, quartX: number, quartZ: number, state: number): void {
        this.keyX[slot] = quartX;
        this.keyZ[slot] = quartZ;
        this.states[slot] = state;
    }

    private idOf(name: string): number {
        const known = this.idsByName.get(name);
        if (known !== undefined) return known;
        const id = this.names.push(name) - 1;
        this.idsByName.set(name, id);
        return id;
    }
}
