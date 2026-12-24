import { describe, expect, it, vi } from 'vitest';
import type { BiomeResolver } from '@jsprismarine/worldgen';
import { BiomeManager } from '@jsprismarine/worldgen';

import { FeatureBiomes } from './FeatureBiomes';
import { terrainTile } from './featureView.test-utils';
import type { GenerationRegionPayload } from './GenerationRegion';

const MIN_Y = -64;
const HEIGHT = 96;
const CHUNK = { x: -3, z: 5 };

/** A world whose biomes change every cell or two, so a wrong cell gives a wrong biome. */
const worldCells: BiomeResolver = (quartX, quartY, quartZ) =>
    `biome:${Math.imul(quartX * 31 + quartY * 17 + quartZ * 7, 0x9e3779b1) >>> 29}`;

/** A world of a few wide biomes, the way most of one is. */
const wideCells: BiomeResolver = (quartX, quartY, quartZ) =>
    quartX < (CHUNK.x + 1) * 4 - 1
        ? quartY < 0 && quartZ < CHUNK.z * 4 + 2
            ? 'biome:cave'
            : 'biome:west'
        : 'biome:east';

/** The nine tiles around {@link CHUNK}, each with its own chunk's cells as a terrain pass stores them. */
const tilesWithCells = (cells: BiomeResolver = worldCells): GenerationRegionPayload[] => {
    const tiles: GenerationRegionPayload[] = [];
    for (let chunkX = CHUNK.x - 1; chunkX <= CHUNK.x + 1; chunkX++) {
        for (let chunkZ = CHUNK.z - 1; chunkZ <= CHUNK.z + 1; chunkZ++) {
            const palette: string[] = [];
            const indices = new Uint16Array((HEIGHT / 4) * 16);
            for (let cell = 0; cell < indices.length; cell++) {
                const biome = cells(chunkX * 4 + ((cell >> 2) & 3), MIN_Y / 4 + (cell >> 4), chunkZ * 4 + (cell & 3));
                if (!palette.includes(biome)) palette.push(biome);
                indices[cell] = palette.indexOf(biome);
            }
            tiles.push({
                ...terrainTile(chunkX, chunkZ).workerInput(),
                biomeCells: { palette, indices: indices.buffer }
            });
        }
    }
    return tiles;
};

const open = (
    tiles: readonly GenerationRegionPayload[],
    cells: BiomeResolver,
    blended = false,
    biomes = new BiomeManager(worldCells, 99n)
) => new FeatureBiomes(CHUNK.x, CHUNK.z, { tiles, minY: MIN_Y, height: HEIGHT, biomes, cells, blended });

/** Every biome of the nine chunks, read cell by cell. */
const biomesAround = (cells: BiomeResolver): ReadonlySet<string> => {
    const biomes = new Set<string>();
    for (let quartX = (CHUNK.x - 1) * 4; quartX < (CHUNK.x + 2) * 4; quartX++) {
        for (let quartZ = (CHUNK.z - 1) * 4; quartZ < (CHUNK.z + 2) * 4; quartZ++) {
            for (let quartY = MIN_Y / 4; quartY < (MIN_Y + HEIGHT) / 4; quartY++)
                biomes.add(cells(quartX, quartY, quartZ));
        }
    }
    return biomes;
};

/** Positions along each axis of the nine chunks, close together at both edges and past them. */
const positions = function* (): Generator<{ x: number; y: number; z: number }> {
    const along = (from: number, size: number) =>
        [-3, -1, 0, 1, 2, 3, 13, size >> 1, size - 4, size - 3, size - 2, size - 1, size, size + 2].map(
            (at) => from + at
        );
    for (const x of along((CHUNK.x - 1) * 16, 48)) {
        for (const y of along(MIN_Y, HEIGHT)) for (const z of along((CHUNK.z - 1) * 16, 48)) yield { x, y, z };
    }
};

describe('the biomes of a feature pass', () => {
    it('answers every lookup as the world does, and asks it only for the cells no tile carries', () => {
        const world = new BiomeManager(worldCells, 99n);
        const asked: Array<readonly [quartX: number, quartY: number, quartZ: number]> = [];
        const cells: BiomeResolver = (...cell) => {
            asked.push(cell);
            return worldCells(...cell);
        };
        const biomes = open([...tilesWithCells()].reverse(), cells);
        expect(biomes.palette).toEqual(biomesAround(worldCells));
        expect(asked).toEqual([]);

        for (const { x, y, z } of positions()) expect(biomes.getBiome(x, y, z)).toBe(world.getBiome(x, y, z));
        const insideTiles = asked.filter(
            ([quartX, quartY, quartZ]) =>
                quartX >> 2 >= CHUNK.x - 1 &&
                quartX >> 2 <= CHUNK.x + 1 &&
                quartZ >> 2 >= CHUNK.z - 1 &&
                quartZ >> 2 <= CHUNK.z + 1 &&
                quartY >= MIN_Y / 4 &&
                quartY < (MIN_Y + HEIGHT) / 4
        );
        expect(asked.length).toBeGreaterThan(0);
        expect(insideTiles).toEqual([]);
    });

    it('finds the borders of wide biomes where the world has them', () => {
        const world = new BiomeManager(wideCells, 99n);
        const biomes = open(tilesWithCells(wideCells), wideCells);
        const found = new Set<string>();
        for (const { x, y, z } of positions()) {
            const biome = biomes.getBiome(x, y, z);
            expect(biome).toBe(world.getBiome(x, y, z));
            found.add(biome);
        }
        // Block by block across both borders, where the jitter decides.
        for (let x = (CHUNK.x + 1) * 16 - 12; x < (CHUNK.x + 1) * 16 + 4; x++) {
            for (let y = -8; y < 8; y++) {
                for (let z = CHUNK.z * 16; z < CHUNK.z * 16 + 16; z++) {
                    expect(biomes.getBiome(x, y, z)).toBe(world.getBiome(x, y, z));
                }
            }
        }
        expect(found).toEqual(new Set(['biome:cave', 'biome:west', 'biome:east']));
    });

    it('finds a lone cell from the blocks on every side of it', () => {
        // So far apart that the eight cells of a lookup hold one of them at most.
        const isLone = (quart: number) => (quart & 3) === 1;
        const cells: BiomeResolver = (quartX, quartY, quartZ) =>
            isLone(quartX) && isLone(quartY) && isLone(quartZ) ? 'biome:lone' : 'biome:wide';
        const world = new BiomeManager(cells, 99n);
        const biomes = open(tilesWithCells(cells), cells);
        const wrong: string[] = [];
        const corners = new Set<string>();
        for (let x = (CHUNK.x - 1) * 16 + 2; x < (CHUNK.x + 2) * 16 - 4; x++) {
            for (let z = (CHUNK.z - 1) * 16 + 2; z < (CHUNK.z + 2) * 16 - 4; z++) {
                for (let y = 0; y < 16; y++) {
                    const biome = biomes.getBiome(x, y, z);
                    if (biome !== world.getBiome(x, y, z)) wrong.push(`${x} ${y} ${z}`);
                    if (biome !== 'biome:lone') continue;
                    corners.add([x, y, z].map((block) => isLone(BiomeManager.parentCell(block))).join());
                }
            }
        }
        expect(wrong).toEqual([]);
        expect(corners.size).toBe(8);
    });

    it('works no jitter out where the eight cells of a lookup agree', () => {
        const manager = new BiomeManager(worldCells, 99n);
        const jittered = vi.spyOn(manager, 'withResolver');
        const biomes = open(tilesWithCells(wideCells), wideCells, false, manager);
        const border = (CHUNK.x + 1) * 16 - 4;

        // The lookup at a block takes the cell it is in after moving two blocks down, and the next.
        expect(biomes.getBiome(border - 3, 20, CHUNK.z * 16)).toBe('biome:west');
        expect(biomes.getBiome(border + 2, 20, CHUNK.z * 16)).toBe('biome:east');
        expect(jittered).not.toHaveBeenCalled();

        biomes.getBiome(border - 2, 20, CHUNK.z * 16);
        biomes.getBiome(border + 1, 20, CHUNK.z * 16);
        expect(jittered).toHaveBeenCalledTimes(1);
    });

    it('knows which lookups stay inside the nine chunks', () => {
        const biomes = open(tilesWithCells(), worldCells);
        const inside = (block: number, from: number, size: number) => {
            const cell = (block - 2) >> 2;
            return cell >= from >> 2 && cell + 1 < (from + size) >> 2;
        };
        let stayed = 0;
        for (const { x, y, z } of positions()) {
            const expected =
                inside(x, (CHUNK.x - 1) * 16, 48) && inside(y, MIN_Y, HEIGHT) && inside(z, (CHUNK.z - 1) * 16, 48);
            expect(biomes.staysInside(x, y, z)).toBe(expected);
            if (expected) stayed++;
        }
        expect(stayed).toBeGreaterThan(0);
    });

    it('reads a chunk whose tile carries no cells from the world', () => {
        const world = new BiomeManager(worldCells, 99n);
        const tiles = tilesWithCells().map((tile, index) =>
            index === 4 ? terrainTile(tile.chunkX, tile.chunkZ).workerInput() : tile
        );
        const biomes = open(tiles, worldCells);
        expect(biomes.palette).toEqual(biomesAround(worldCells));
        for (const { x, y, z } of positions()) expect(biomes.getBiome(x, y, z)).toBe(world.getBiome(x, y, z));
    });

    it('takes every biome from the blended world near old chunks, whatever the tiles carry', () => {
        const blendedCells: BiomeResolver = (quartX, quartY, quartZ) =>
            quartX < CHUNK.x * 4 ? 'biome:old' : worldCells(quartX, quartY, quartZ);
        const world = new BiomeManager(blendedCells, 99n);
        const biomes = open(tilesWithCells(), blendedCells, true);
        expect(biomes.palette).toEqual(biomesAround(blendedCells));
        for (const { x, y, z } of positions()) expect(biomes.getBiome(x, y, z)).toBe(world.getBiome(x, y, z));
    });
});
