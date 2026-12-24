import type { BiomeResolver } from '@jsprismarine/worldgen';
import { BiomeManager } from '@jsprismarine/worldgen';

import type { GenerationRegionPayload } from './GenerationRegion';

/** How many chunks a feature pass reads along each axis: its own and the one on either side. */
const CHUNKS_ACROSS = 3;
const CELLS_ACROSS = CHUNKS_ACROSS * 4;

/** Where the biomes a feature pass reads come from. */
export interface FeatureBiomesOptions {
    /** The nine terrain tiles around the pass's chunk, in any order. */
    readonly tiles: readonly GenerationRegionPayload[];
    /** The lowest y the dimension generates, and how many y levels it generates. */
    readonly minY: number;
    readonly height: number;
    /** The world's block lookup, for its jitter. */
    readonly biomes: BiomeManager;
    /** The biome of any cell of the world. */
    readonly cells: BiomeResolver;
    /**
     * Whether {@link cells} answers for the tiles' own cells as well. Near old chunks it does,
     * since the blended biomes there are its own.
     */
    readonly blended: boolean;
}

/** The biome cells one tile carries; see `RegionBiomeCells`. */
interface TileCells {
    readonly palette: readonly string[];
    readonly indices: Uint16Array;
}

/**
 * The biomes one chunk's feature pass reads.
 *
 * Java's pass asks the biome palettes of the chunks around it, which their `biomes` status filled.
 * The terrain tiles carry the same cells, so a lookup finds its cell in a tile where it would
 * otherwise sample the climate there again.
 */
export class FeatureBiomes {
    /** Every biome of the nine chunks, which decides what features the pass runs at all. */
    public readonly palette: ReadonlySet<string>;

    private readonly firstQuartX: number;
    private readonly firstQuartY: number;
    private readonly firstQuartZ: number;
    private readonly quartHeight: number;
    /** Each chunk's cells, in rows of z and then along x, and undefined where {@link cells} answers. */
    private readonly tiles: readonly (TileCells | undefined)[];
    private readonly cells: BiomeResolver;
    private readonly manager: BiomeManager;

    /** Reads the biomes around a chunk. */
    public constructor(
        chunkX: number,
        chunkZ: number,
        { tiles, minY, height, biomes, cells, blended }: FeatureBiomesOptions
    ) {
        this.firstQuartX = (chunkX - 1) * 4;
        this.firstQuartY = minY >> 2;
        this.firstQuartZ = (chunkZ - 1) * 4;
        this.quartHeight = height >> 2;
        this.cells = cells;
        this.manager = biomes.withResolver((quartX, quartY, quartZ) => this.cellAt(quartX, quartY, quartZ));

        const byPlace = new Array<TileCells | undefined>(CHUNKS_ACROSS * CHUNKS_ACROSS);
        const palette = new Set<string>();
        for (const { chunkX: x, chunkZ: z, biomeCells } of tiles) {
            if (blended || biomeCells === undefined) {
                this.collectBiomes(x, z, palette);
                continue;
            }
            for (const biome of biomeCells.palette) palette.add(biome);
            byPlace[(x - chunkX + 1) * CHUNKS_ACROSS + z - chunkZ + 1] = {
                palette: biomeCells.palette,
                indices: new Uint16Array(biomeCells.indices)
            };
        }
        this.tiles = byPlace;
        this.palette = palette;
    }

    /** The biome at a block position. */
    public getBiome(x: number, y: number, z: number): string {
        return this.manager.getBiome(x, y, z);
    }

    /**
     * Whether the lookup at a block position reads cells of the nine chunks alone, and so answers
     * one of {@link palette}. It picks one of eight cells, the block's parent cell and the next one
     * along each axis.
     */
    public staysInside(x: number, y: number, z: number): boolean {
        const cellX = BiomeManager.parentCell(x) - this.firstQuartX;
        const cellY = BiomeManager.parentCell(y) - this.firstQuartY;
        const cellZ = BiomeManager.parentCell(z) - this.firstQuartZ;
        return (
            cellX >= 0 &&
            cellX < CELLS_ACROSS - 1 &&
            cellY >= 0 &&
            cellY < this.quartHeight - 1 &&
            cellZ >= 0 &&
            cellZ < CELLS_ACROSS - 1
        );
    }

    /** The biome of a cell, from the tile it lies in when that tile carries it. */
    private cellAt(quartX: number, quartY: number, quartZ: number): string {
        const x = quartX - this.firstQuartX;
        const y = quartY - this.firstQuartY;
        const z = quartZ - this.firstQuartZ;
        if (x >= 0 && x < CELLS_ACROSS && y >= 0 && y < this.quartHeight && z >= 0 && z < CELLS_ACROSS) {
            const tile = this.tiles[(x >> 2) * CHUNKS_ACROSS + (z >> 2)];
            const biome = tile?.palette[tile.indices[y * 16 + (x & 3) * 4 + (z & 3)]!];
            if (biome !== undefined) return biome;
        }
        return this.cells(quartX, quartY, quartZ);
    }

    /** Adds the biomes of a chunk whose tile does not answer for them, cell by cell. */
    private collectBiomes(chunkX: number, chunkZ: number, palette: Set<string>): void {
        for (let quartX = chunkX * 4; quartX < chunkX * 4 + 4; quartX++) {
            for (let quartZ = chunkZ * 4; quartZ < chunkZ * 4 + 4; quartZ++) {
                for (let level = 0; level < this.quartHeight; level++) {
                    palette.add(this.cells(quartX, this.firstQuartY + level, quartZ));
                }
            }
        }
    }
}
