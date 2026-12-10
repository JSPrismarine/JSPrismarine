import { describe, expect, it } from 'vitest';

import Chunk from './chunk/Chunk';
import type { BiomeFillRegion, BiomeFillWorld } from './biomeFill';
import { fillBiome } from './biomeFill';

const PLAINS = 1;
const DESERT = 2;
const FOREST = 4;
const LIMIT = 32_768;

/** A world whose loaded chunks are the ones given, each of plains. */
const worldOf = (...chunks: Chunk[]): BiomeFillWorld => ({
    getLoadedChunk: (x, z) => chunks.find((chunk) => chunk.getX() === x && chunk.getZ() === z) ?? null
});

const region = (
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number
): BiomeFillRegion => ({
    minX,
    minY,
    minZ,
    maxX,
    maxY,
    maxZ
});

const everyBiome = () => true;

describe('fillBiome', () => {
    it('sets the biome of every block of the region and counts the blocks it changed', () => {
        const chunk = new Chunk(0, 0);
        const outcome = fillBiome(worldOf(chunk), region(1, 60, 2, 3, 61, 2), DESERT, everyBiome, LIMIT);

        expect(outcome).toEqual({ kind: 'filled', count: 6, chunks: [chunk] });
        expect([chunk.getBiome(1, 60, 2), chunk.getBiome(3, 61, 2)]).toEqual([DESERT, DESERT]);
        // One block past each face is left alone.
        expect([chunk.getBiome(0, 60, 2), chunk.getBiome(4, 60, 2), chunk.getBiome(1, 62, 2)]).toEqual([
            PLAINS,
            PLAINS,
            PLAINS
        ]);
    });

    it('counts only the blocks whose biome changed, and lists only the chunks they are in', () => {
        const west = new Chunk(-1, 0);
        const east = new Chunk(0, 0);
        east.setBiome(0, 64, 0, DESERT);
        const outcome = fillBiome(worldOf(west, east), region(-2, 64, 0, 0, 64, 0), DESERT, everyBiome, LIMIT);

        expect(outcome).toEqual({ kind: 'filled', count: 2, chunks: [west] });
    });

    it('replaces only the biomes the filter accepts', () => {
        const chunk = new Chunk(0, 0);
        chunk.setBiome(5, 64, 5, FOREST);
        const outcome = fillBiome(
            worldOf(chunk),
            region(4, 64, 5, 6, 64, 5),
            DESERT,
            (current) => current === FOREST,
            LIMIT
        );

        expect(outcome).toMatchObject({ kind: 'filled', count: 1 });
        expect([4, 5, 6].map((x) => chunk.getBiome(x, 64, 5))).toEqual([PLAINS, DESERT, PLAINS]);
    });

    it('reports no changes when every block already has the biome', () => {
        const chunk = new Chunk(0, 0);

        expect(fillBiome(worldOf(chunk), region(0, 0, 0, 3, 3, 3), PLAINS, everyBiome, LIMIT)).toEqual({
            kind: 'no-changes'
        });
    });

    it('refuses a region bigger than the limit before it reads a chunk', () => {
        const outcome = fillBiome(worldOf(), region(0, 0, 0, 9, 9, 9), DESERT, everyBiome, 999);

        expect(outcome).toEqual({ kind: 'too-big', limit: 999, volume: 1000 });
    });

    it('changes nothing when a chunk the region reaches is not loaded', () => {
        const chunk = new Chunk(0, 0);
        const outcome = fillBiome(worldOf(chunk), region(10, 64, 0, 20, 64, 0), DESERT, everyBiome, LIMIT);

        expect(outcome).toEqual({ kind: 'not-loaded' });
        expect(chunk.getBiome(10, 64, 0)).toBe(PLAINS);
    });

    it("skips the height outside the chunk's world", () => {
        const chunk = new Chunk(0, 0);
        const { minY } = chunk.getDimension();
        const outcome = fillBiome(worldOf(chunk), region(0, minY - 2, 0, 0, minY, 0), DESERT, everyBiome, LIMIT);

        expect(outcome).toMatchObject({ kind: 'filled', count: 1 });
    });
});
