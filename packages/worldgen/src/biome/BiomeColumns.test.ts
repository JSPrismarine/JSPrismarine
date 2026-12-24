import { describe, expect, it } from 'vitest';

import type { ChunkBiomeCells } from './BiomeColumns';
import { BiomeColumns } from './BiomeColumns';
import type { BiomeColumnResolver, BiomeResolver } from './BiomeSource';

const MIN_Y = -64;
const HEIGHT = 96;
/** The dimension's rows of cells. */
const MIN_QUART_Y = -16;
const QUART_HEIGHT = 24;

const BIOMES = Array.from({ length: 7 }, (_, index) => `biome:${index}`);
const biomeIndexAt = (quartX: number, quartY: number, quartZ: number): number =>
    (((quartX * 31 + quartY * 17 + quartZ * 5) % BIOMES.length) + BIOMES.length) % BIOMES.length;

/** A biome source whose neighboring cells differ, which records what it is asked. */
class RecordedSource {
    /** The cells asked for one at a time. */
    public readonly cells: number[][] = [];
    /** The columns asked for whole. */
    public readonly columns: number[][] = [];
    /** How many more cells to answer before {@link cell} throws. */
    public answers = Number.POSITIVE_INFINITY;

    public readonly cell: BiomeResolver = (quartX, quartY, quartZ) => {
        if (this.answers-- <= 0) throw new RangeError('no biome');
        this.cells.push([quartX, quartY, quartZ]);
        return BIOMES[biomeIndexAt(quartX, quartY, quartZ)]!;
    };

    public column(bottom: number, rows: number): BiomeColumnResolver {
        return (quartX, quartZ, out, at) => {
            this.columns.push([quartX, quartZ]);
            for (let row = 0; row < rows; row++) out[at + row] = biomeIndexAt(quartX, bottom + row, quartZ);
        };
    }
}

const createTable = (options: { readonly byColumn?: boolean; readonly side?: number } = {}) => {
    const source = new RecordedSource();
    const table = new BiomeColumns({
        resolver: source.cell,
        minY: MIN_Y,
        height: HEIGHT,
        ...(options.side === undefined ? {} : { side: options.side }),
        ...(options.byColumn === true
            ? { columnResolver: (bottom, rows) => source.column(bottom, rows), biomes: BIOMES }
            : {})
    });
    return { table, source };
};

/** The biomes of a column's rows, read through {@link BiomeColumns.ids}. */
const readColumn = (table: BiomeColumns, quartX: number, quartZ: number): (string | undefined)[] => {
    const start = table.column(quartX, quartZ);
    return Array.from({ length: table.rows }, (_, row) => table.names[table.ids[start + row]!]);
};

const expectedColumn = (quartX: number, quartZ: number): string[] =>
    Array.from({ length: QUART_HEIGHT + 2 }, (_, row) => BIOMES[biomeIndexAt(quartX, MIN_QUART_Y - 1 + row, quartZ)]!);

/** A chunk's cells the plain way: each cell in order, a palette entry the first time a biome shows up. */
const expectedCells = (chunkX: number, chunkZ: number): ChunkBiomeCells => {
    const palette: string[] = [];
    const indices: number[] = [];
    for (let quartY = 0; quartY < QUART_HEIGHT; quartY++) {
        for (let cellX = 0; cellX < 4; cellX++) {
            for (let cellZ = 0; cellZ < 4; cellZ++) {
                const biome = BIOMES[biomeIndexAt(chunkX * 4 + cellX, MIN_QUART_Y + quartY, chunkZ * 4 + cellZ)]!;
                if (!palette.includes(biome)) palette.push(biome);
                indices.push(palette.indexOf(biome));
            }
        }
    }
    return { palette, indices: Uint16Array.from(indices) };
};

describe.each([
    ['resolved whole', true],
    ['resolved cell by cell', false]
])('a table of columns %s', (_, byColumn) => {
    it('answers every cell as the source does while columns take each other’s slots', () => {
        const { table } = createTable({ byColumn, side: 8 });
        // Walked twice: the second pass meets slots the first pass's later columns took over.
        for (let pass = 0; pass < 2; pass++) {
            for (let quartX = -11; quartX < 11; quartX++) {
                for (let quartZ = -11; quartZ < 11; quartZ++) {
                    expect(readColumn(table, quartX, quartZ)).toEqual(expectedColumn(quartX, quartZ));
                    // One cell of this column, which the table holds, and one of a column it may not.
                    const quartY = MIN_QUART_Y - 2 + ((quartX * 7 + quartZ * 3) & 31);
                    for (const x of [quartX, -quartX]) {
                        expect(table.resolve(x, quartY, quartZ)).toBe(BIOMES[biomeIndexAt(x, quartY, quartZ)]);
                    }
                }
            }
        }
    });

    it('lists a chunk’s biomes in the order its cells name them', () => {
        const { table } = createTable({ byColumn });
        for (const [chunkX, chunkZ] of [
            [0, 0],
            [-3, 5],
            [16, -16]
        ] as const) {
            expect(table.chunkCells(chunkX, chunkZ)).toEqual(expectedCells(chunkX, chunkZ));
        }
    });

    it('resolves a held column once', () => {
        const { table, source } = createTable({ byColumn });
        for (let reader = 0; reader < 2; reader++) {
            table.chunkCells(2, 3);
            table.column(8, 12);
            table.resolve(11, MIN_QUART_Y - 1, 15);
        }
        expect(source.columns.length).toBe(byColumn ? 16 : 0);
        expect(source.cells.length).toBe(byColumn ? 0 : 16 * (QUART_HEIGHT + 2));
    });

    it('holds every column a chunk’s blocks look biomes up in at once', () => {
        const { table } = createTable({ byColumn, side: 8 });
        for (const [chunkX, chunkZ] of [
            [0, 0],
            [1, -2],
            [-5, 3]
        ] as const) {
            const starts = table.columnsAround(chunkX, chunkZ);
            const expected: string[][] = [];
            for (let quartX = chunkX * 4 - 1; quartX <= chunkX * 4 + 4; quartX++) {
                for (let quartZ = chunkZ * 4 - 1; quartZ <= chunkZ * 4 + 4; quartZ++) {
                    expected.push(expectedColumn(quartX, quartZ));
                }
            }
            expect(
                Array.from(starts, (start) =>
                    Array.from(table.ids.subarray(start, start + table.rows), (id) => table.names[id])
                )
            ).toEqual(expected);
        }
    });
});

describe('a cell the table does not hold', () => {
    it('goes to the source alone and takes no slot', () => {
        const { table, source } = createTable({ byColumn: true, side: 8 });
        const held = table.chunkCells(0, 0);
        // The first two lie above and below the rows of a held column, the rest in columns nobody
        // resolved, some of which share a slot with a held one.
        const scattered = [
            [2, MIN_QUART_Y - 2, 3],
            [2, MIN_QUART_Y + QUART_HEIGHT + 1, 3],
            ...Array.from({ length: 40 }, (_, step) => [step * 9 + 4, MIN_QUART_Y + (step % 24), step * 7 - 100])
        ];
        for (const [quartX = 0, quartY = 0, quartZ = 0] of scattered) {
            expect(table.resolve(quartX, quartY, quartZ)).toBe(BIOMES[biomeIndexAt(quartX, quartY, quartZ)]);
        }
        expect(source.cells).toEqual(scattered);
        expect(table.chunkCells(0, 0)).toEqual(held);
        expect(source.columns.length).toBe(16);
    });
});

describe('a chunk another table resolved', () => {
    it('answers its own cells without the source', () => {
        const { table, source } = createTable({ byColumn: true });
        table.remember(-2, 1, expectedCells(-2, 1));
        expect(table.chunkCells(-2, 1)).toEqual(expectedCells(-2, 1));
        for (let quartY = MIN_QUART_Y; quartY < MIN_QUART_Y + QUART_HEIGHT; quartY++) {
            expect(table.resolve(-7, quartY, 6)).toBe(BIOMES[biomeIndexAt(-7, quartY, 6)]);
        }
        expect([source.columns, source.cells]).toEqual([[], []]);
    });

    it('does not answer the rows past the dimension, which a chunk’s cells leave out', () => {
        const { table, source } = createTable({ byColumn: true });
        table.remember(-2, 1, expectedCells(-2, 1));
        for (const quartY of [MIN_QUART_Y - 1, MIN_QUART_Y + QUART_HEIGHT]) {
            expect(table.resolve(-7, quartY, 6)).toBe(BIOMES[biomeIndexAt(-7, quartY, 6)]);
        }
        expect(source.cells).toEqual([
            [-7, MIN_QUART_Y - 1, 6],
            [-7, MIN_QUART_Y + QUART_HEIGHT, 6]
        ]);
        // A reader of the whole column has it resolved again, once.
        expect(readColumn(table, -7, 6)).toEqual(expectedColumn(-7, 6));
        expect(readColumn(table, -7, 6)).toEqual(expectedColumn(-7, 6));
        expect(source.columns).toEqual([[-7, 6]]);
    });

    it('names biomes this table has not met', () => {
        const { table } = createTable();
        const indices = new Uint16Array(QUART_HEIGHT * 16);
        for (let index = 0; index < indices.length; index++) indices[index] = index % 3;
        const cells = { palette: ['biome:5', 'biome:elsewhere', 'biome:0'], indices };
        table.remember(0, 0, cells);
        expect(table.chunkCells(0, 0)).toEqual(cells);
    });

    it('leaves the columns the table holds alone and takes the slots of others', () => {
        const { table, source } = createTable({ side: 8 });
        // The first shares its slot with a column of chunk 2, and the second is one of that chunk's.
        table.column(0, 0);
        table.column(9, 1);
        source.cells.length = 0;
        table.remember(2, 0, expectedCells(2, 0));
        expect(table.chunkCells(2, 0)).toEqual(expectedCells(2, 0));
        // The second still has the rows past the dimension, which a chunk's cells leave out.
        expect(readColumn(table, 9, 1)).toEqual(expectedColumn(9, 1));
        expect(source.cells).toEqual([]);
        // The first lost its slot, so it is resolved again.
        expect(readColumn(table, 0, 0)).toEqual(expectedColumn(0, 0));
        expect(source.cells.length).toBe(QUART_HEIGHT + 2);
    });
});

describe('a source that throws part way up a column', () => {
    it('leaves neither that column nor the one whose slot it took', () => {
        const { table, source } = createTable({ side: 8 });
        table.column(1, 1);
        source.answers = 5;
        expect(() => table.column(9, 1)).toThrow('no biome');
        source.answers = Number.POSITIVE_INFINITY;
        expect(readColumn(table, 1, 1)).toEqual(expectedColumn(1, 1));
        expect(readColumn(table, 9, 1)).toEqual(expectedColumn(9, 1));
    });
});

describe('the heights a table spans', () => {
    it('are those whose jittered lookup reads its rows alone', () => {
        const { table } = createTable();
        // A block's lookup reads the cell two blocks below it and the cell above that one.
        expect(table.spans(MIN_Y, MIN_Y + HEIGHT)).toBe(true);
        expect(table.spans(MIN_Y - 3, MIN_Y + HEIGHT)).toBe(false);
        expect(table.spans(MIN_Y, MIN_Y + HEIGHT + 2)).toBe(false);
    });
});
