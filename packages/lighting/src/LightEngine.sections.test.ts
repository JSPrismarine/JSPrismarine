import { describe, expect, it } from 'vitest';

import type { BlockLightView } from './BlockLightView';
import { LightEngine } from './LightEngine';
import { LightSection } from './LightSection';
import { TestBlockLightView, lightBlock } from './testing';

const AIR = lightBlock({});
const STONE = lightBlock({ lightDampening: 15 });
const WATER = lightBlock({ lightDampening: 2 });
const LANTERN = lightBlock({ lightEmission: 10 });

const WORLD_HEIGHT = 24;
/** A 3 by 3 of chunks. */
const CHUNKS = [-1, 0, 1].flatMap((chunkX) => [-1, 0, 1].map((chunkZ) => [chunkX, chunkZ] as const));

/** Uneven ground under roofs that straddle the chunk borders, with a lantern and a pool in every chunk. */
const roughWorld = (): TestBlockLightView => {
    const view = new TestBlockLightView({ minY: 0, maxY: WORLD_HEIGHT });
    for (let x = -16; x < 32; x++) {
        for (let z = -16; z < 32; z++) {
            const height = 2 + ((x * 7 + z * 13) & 3);
            for (let y = 0; y < height; y++) view.place(x, y, z, STONE);
            if (((x + 4) & 15) < 8) view.place(x, 12, z, STONE);
            if ((x & 15) === 14 && (z & 15) === 1) view.place(x, 8, z, LANTERN);
            if ((x & 15) === 6 && (z & 15) > 12) view.place(x, height, z, WATER);
        }
    }
    return view;
};

/** What a server's view adds: whole sections, counting how many are handed out and how many blocks are read. */
const inSections = (view: TestBlockLightView) => {
    const counts = { sections: 0, blocks: 0 };
    const sectioned: BlockLightView = {
        minY: view.minY,
        maxY: view.maxY,
        hasSkyLight: view.hasSkyLight,
        blockAt: (x, y, z) => view.blockAt(x, y, z),
        sectionAt: (chunkX, sectionY, chunkZ) => {
            counts.sections++;
            const [baseX, baseY, baseZ] = [chunkX * 16, sectionY * 16, chunkZ * 16];
            if (view.blockAt(baseX, baseY, baseZ) === undefined) return undefined;
            return {
                at: (index) => {
                    counts.blocks++;
                    return view.blockAt(baseX + (index >> 8), baseY + (index & 15), baseZ + ((index >> 4) & 15)) ?? AIR;
                }
            };
        }
    };
    return { view: sectioned, counts };
};

/** Lights the nine chunks a few hundred nodes at a time, takes a lantern away, and reports the queue after each step. */
const depthsOf = (view: BlockLightView, blocks: TestBlockLightView): number[] => {
    const engine = new LightEngine(view);
    const depths: number[] = [];
    for (const [chunkX, chunkZ] of CHUNKS) {
        engine.onChunkLoaded(chunkX, chunkZ);
        depths.push(engine.flush(700).queued);
    }
    depths.push(engine.settleAround(0, 0, 900).queued);
    blocks.place(14, 8, 1, STONE);
    engine.onBlockChanged({ x: 14, y: 8, z: 1 }, LANTERN, STONE);
    while (engine.pending.queued > 0) depths.push(engine.flush(1500).queued);
    return depths;
};

/** Every level of both layers of the nine chunks. */
const levelsOf = (engine: LightEngine): number[] => {
    const levels: number[] = [];
    for (let x = -16; x < 32; x++)
        for (let z = -16; z < 32; z++)
            for (let y = 0; y < WORLD_HEIGHT; y++)
                levels.push(engine.getBlockLight(x, y, z), engine.getSkyLight(x, y, z));
    return levels;
};

const lit = (view: BlockLightView): LightEngine => {
    const engine = new LightEngine(view);
    for (const [chunkX, chunkZ] of CHUNKS) engine.onChunkLoaded(chunkX, chunkZ);
    engine.flush();
    return engine;
};

describe('LightEngine work order', () => {
    // A replay compares the queue's depth at every tick, so the nodes a budget buys and the ones
    // they queue are behavior: a flood that ends at the same light in another order fails it.
    it('spends each budget on the same nodes, whichever way the view is read', () => {
        const depths = [
            440, 1000, 1570, 2249, 2938, 3570, 4168, 4847, 5494, 5396, 5395, 5071, 4699, 4222, 3666, 3289, 2983, 2394,
            1855, 1436, 998, 454, 0
        ];
        const blocks = roughWorld();
        expect(depthsOf(blocks, blocks)).toEqual(depths);

        const sectioned = roughWorld();
        expect(depthsOf(inSections(sectioned).view, sectioned)).toEqual(depths);
    });
});

describe('LightEngine section reads', () => {
    it('lights a view of sections as it lights a view of single blocks', () => {
        expect(levelsOf(lit(inSections(roughWorld()).view))).toEqual(levelsOf(lit(roughWorld())));
    });

    it('asks for each section once a flush, and reads a block only to raise its light', () => {
        const { view, counts } = inSections(roughWorld());
        const engine = new LightEngine(view);
        for (const [chunkX, chunkZ] of CHUNKS) engine.onChunkLoaded(chunkX, chunkZ);
        counts.sections = 0;
        counts.blocks = 0;
        const { processed } = engine.flush();

        // Two sections stand in each of the nine chunks.
        expect(counts.sections).toBeLessThanOrEqual(CHUNKS.length * 2);
        // Each node looks at up to six neighbors; one as bright as the node could make it is not read.
        expect(processed).toBeGreaterThan(1000);
        expect(counts.blocks).toBeLessThan(processed * 2);
    });

    it('reads the blocks a flush finds, not the ones the last one found', () => {
        const blocks = roughWorld();
        const { view } = inSections(blocks);
        const engine = lit(view);
        for (let y = 5; y < 12; y++) {
            const removed = blocks.place(4, y, 4, STONE);
            engine.onBlockChanged({ x: 4, y, z: 4 }, removed, STONE);
            engine.flush();
        }
        expect(levelsOf(engine)).toEqual(levelsOf(lit(blocks)));
    });

    it('stays inside a dimension whose floor and ceiling cut through a section', () => {
        const blocks = new TestBlockLightView({ minY: 3, maxY: 11, hasSkyLight: false });
        blocks.place(8, 5, 8, LANTERN);
        const engine = new LightEngine(inSections(blocks).view);
        engine.onChunkLoaded(0, 0);
        engine.flush();

        const [section] = engine.exportChunk(0, 0)!.block;
        const light = LightSection.fromBytes(section!.levels);

        expect([2, 3, 10, 11].map((y) => light.get(8, y, 8))).toEqual([0, 8, 5, 0]);
    });

    it('holds back at a chunk the view has not loaded, with or without light stored for it', () => {
        const blocks = roughWorld();
        blocks.unloadChunk(1, 0);
        const engine = new LightEngine(inSections(blocks).view);
        engine.onChunkLoaded(0, 0);
        expect(engine.flush()).toMatchObject({ queued: 0, deferred: 4 });

        // The view lost the chunk while the engine still held it: its light is left as it is.
        const held = roughWorld();
        const holding = lit(inSections(held).view);
        const before = holding.getBlockLight(16, 8, 1);
        held.unloadChunk(1, 0);
        const removed = held.place(14, 8, 1, STONE);
        holding.onBlockChanged({ x: 14, y: 8, z: 1 }, removed, STONE);
        holding.flush();
        expect(before).toBe(8);
        expect(holding.getBlockLight(16, 8, 1)).toBe(before);
        expect(holding.getBlockLight(15, 8, 1)).toBe(0);
    });
});
