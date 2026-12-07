import { describe, expect, it } from 'vitest';

import { firstLightOf } from './firstLight';
import { LightEngine } from './LightEngine';
import { TestBlockLightView, lightBlock } from './testing';

const STONE = lightBlock({ lightDampening: 15 });
const LEAVES = lightBlock({ lightDampening: 1 });
const WATER = lightBlock({ lightDampening: 2 });
const GLOWSTONE = lightBlock({ lightEmission: 15 });
const LIT_FURNACE = lightBlock({ lightEmission: 7, lightDampening: 15 });

const WORLD_HEIGHT = 32;
/** A 3 by 3 of chunks, so the middle one has a neighbor on every side. */
const CHUNKS = [-1, 0, 1].flatMap((chunkX) => [-1, 0, 1].map((chunkZ) => [chunkX, chunkZ] as const));

/** Mulberry32, so a failing run is reproducible from its seed. */
const randomFrom = (seed: number): (() => number) => {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
};

/**
 * Uneven ground with caves, overhangs that cross chunk borders, emitters next to borders and
 * light-dampening blocks, so light crosses every border both ways.
 */
const terrain = (seed: number, hasSkyLight = true): TestBlockLightView => {
    const random = randomFrom(seed);
    const view = new TestBlockLightView({ minY: 0, maxY: WORLD_HEIGHT, hasSkyLight });
    for (let x = -16; x < 32; x++) {
        for (let z = -16; z < 32; z++) {
            const height = 4 + Math.floor(random() * 14);
            for (let y = 0; y < height; y++) {
                if (y > 2 && random() < 0.15) continue;
                view.place(x, y, z, STONE);
            }
            const roll = random();
            if (roll < 0.05) view.place(x, height, z, GLOWSTONE);
            else if (roll < 0.08) view.place(x, Math.floor(random() * height), z, LIT_FURNACE);
            else if (roll < 0.16) view.place(x, height, z, LEAVES);
            else if (roll < 0.24) view.place(x, height, z, WATER);
            if (random() < 0.12) view.place(x, height + 3, z, STONE);
        }
    }
    return view;
};

const settle = (engine: LightEngine): void => {
    while (engine.flush(4096).queued > 0);
};

/** Every difference between two engines' light over the 3 by 3, the first ten of them. */
const differences = (left: LightEngine, right: LightEngine): string[] => {
    const found: string[] = [];
    for (let x = -16; x < 32 && found.length < 10; x++) {
        for (let z = -16; z < 32 && found.length < 10; z++) {
            for (let y = 0; y < WORLD_HEIGHT && found.length < 10; y++) {
                const block = [left.getBlockLight(x, y, z), right.getBlockLight(x, y, z)];
                if (block[0] !== block[1]) found.push(`block light at ${x},${y},${z}: ${block[0]} against ${block[1]}`);
                const sky = [left.getSkyLight(x, y, z), right.getSkyLight(x, y, z)];
                if (sky[0] !== sky[1]) found.push(`sky light at ${x},${y},${z}: ${sky[0]} against ${sky[1]}`);
            }
        }
    }
    return found;
};

describe('LightEngine.adoptChunk', () => {
    it.each([1, 2, 3, 4])('ends at the light a scan gives, chunk by chunk in any order, seed %i', (seed) => {
        const view = terrain(seed);
        const random = randomFrom(seed * 31);
        const order = [...CHUNKS].sort(() => random() - 0.5);

        const scanned = new LightEngine(view);
        for (const [chunkX, chunkZ] of order) {
            scanned.onChunkLoaded(chunkX, chunkZ);
            settle(scanned);
        }

        const adopted = new LightEngine(view);
        for (const [chunkX, chunkZ] of order) {
            adopted.adoptChunk(chunkX, chunkZ, firstLightOf(view, chunkX, chunkZ));
            settle(adopted);
        }

        expect(differences(adopted, scanned)).toEqual([]);
    });

    it('ends at the same light when the chunks are taken in before any of them floods', () => {
        const view = terrain(9);

        const scanned = new LightEngine(view);
        for (const [chunkX, chunkZ] of CHUNKS) scanned.onChunkLoaded(chunkX, chunkZ);
        settle(scanned);

        const adopted = new LightEngine(view);
        for (const [chunkX, chunkZ] of CHUNKS) adopted.adoptChunk(chunkX, chunkZ, firstLightOf(view, chunkX, chunkZ));
        settle(adopted);

        expect(differences(adopted, scanned)).toEqual([]);
    });

    it('ends at the same light in a dimension without a sky', () => {
        const view = terrain(5, false);

        const scanned = new LightEngine(view);
        const adopted = new LightEngine(view);
        for (const [chunkX, chunkZ] of CHUNKS) {
            scanned.onChunkLoaded(chunkX, chunkZ);
            adopted.adoptChunk(chunkX, chunkZ, firstLightOf(view, chunkX, chunkZ));
        }
        settle(scanned);
        settle(adopted);

        expect(differences(adopted, scanned)).toEqual([]);
    });

    it('floods far less on the thread that adopts a chunk than a scan of it does', () => {
        const view = terrain(2);
        const flooded = (take: (engine: LightEngine, chunkX: number, chunkZ: number) => void): number => {
            const engine = new LightEngine(view);
            for (const [chunkX, chunkZ] of CHUNKS) {
                if (chunkX === 0 && chunkZ === 0) continue;
                engine.onChunkLoaded(chunkX, chunkZ);
            }
            settle(engine);
            take(engine, 0, 0);
            let processed = 0;
            for (;;) {
                const result = engine.flush(4096);
                processed += result.processed;
                if (result.queued === 0) return processed;
            }
        };

        const scan = flooded((engine, chunkX, chunkZ) => engine.onChunkLoaded(chunkX, chunkZ));
        const light = firstLightOf(view, 0, 0);
        const adopt = flooded((engine, chunkX, chunkZ) => engine.adoptChunk(chunkX, chunkZ, light));

        // The adopting thread floods the border; a scan floods every source in the chunk.
        expect(adopt).toBeLessThan(scan / 2);
    });

    it('refuses light in a shape it does not store', () => {
        const engine = new LightEngine(terrain(1));
        const light = firstLightOf(terrain(1), 0, 0);

        expect(() => engine.adoptChunk(0, 0, { ...light, heightmap: new Int32Array(10) })).toThrow(RangeError);
        expect(() => engine.adoptChunk(0, 0, { ...light, block: [{ y: 0, levels: new Uint8Array(10) }] })).toThrow(
            RangeError
        );
    });
});
