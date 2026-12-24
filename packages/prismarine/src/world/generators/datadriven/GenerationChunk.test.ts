import { describe, expect, it } from 'vitest';

import Chunk from '../../chunk/Chunk';
import { GenerationChunk } from './GenerationChunk';
import { GenerationRegion } from './GenerationRegion';
import type { RegionBlock } from './GenerationRegion';
import { createJavaBlockOracle } from './javaBlockOracle';
import type { StructureStartPlanEntry } from './javaStructureStarts';
import type { KeptStageResult } from './keptStages';

const region = (): GenerationRegion =>
    new GenerationRegion({
        chunkX: 2,
        chunkZ: -1,
        minY: -64,
        height: 384,
        radius: 0,
        seaLevel: 63,
        seed: 1234n,
        blocks: createJavaBlockOracle(new Map()),
        biomeAt: () => 'minecraft:plains'
    });

const stone: RegionBlock = { java: { name: 'minecraft:stone', properties: {} } };

const kept = (key: string): KeptStageResult => ({ key, forgotten: false });

describe('GenerationChunk', () => {
    it('lets the merge inputs go once the Bedrock chunk is recorded, and keeps the terrain', () => {
        const staged = new GenerationChunk(2, -1);
        const terrain = region();
        staged.recordTerrain(terrain);
        staged.recordMergeInputs({ own: undefined, inbound: [], inboundBeforeOwn: 0 });

        const chunk = new Chunk(2, -1);
        staged.recordChunk(chunk);

        expect(staged.mergeInputs).toBeUndefined();
        expect(staged.bedrockChunk).toBe(chunk);
        expect(staged.terrain).toBe(terrain);
    });

    it('names the tile and the patches a pool keeps, each patch by the chunk it landed in', () => {
        const staged = new GenerationChunk(2, -1);
        const [tile, patches] = [kept('tile'), kept('patches')];
        expect(() => staged.keptTerrain).toThrow('kept terrain tile');

        staged.recordKeptTerrain(tile, [stone]);
        staged.recordKeptFeatures(patches, [
            { chunkX: 3, chunkZ: -1, palette: [] },
            { chunkX: 2, chunkZ: -1, palette: [stone] }
        ]);

        expect(staged.keptTerrain).toEqual({ part: { result: tile }, palette: [stone] });
        expect(staged.keptWritesInto(2, -1)).toEqual({ part: { result: patches, element: 1 }, palette: [stone] });
        expect(staged.keptWritesInto(3, -1)).toEqual({ part: { result: patches, element: 0 }, palette: [] });
        expect(staged.keptWritesInto(1, -1)).toBeUndefined();
    });

    it('holds the starts its terrain was built with until its feature pass has run', () => {
        const starts: StructureStartPlanEntry[] = [{ set: 'minecraft:villages', chunkX: 4, chunkZ: -3, start: null }];
        const staged = new GenerationChunk(2, -1);
        expect(staged.structureStartPlans).toBeUndefined();

        staged.recordStartPlans(starts);
        staged.recordKeptTerrain(kept('tile'), [stone]);
        expect(staged.structureStartPlans).toBe(starts);

        staged.recordKeptFeatures(kept('patches'), []);
        expect(staged.structureStartPlans).toBeUndefined();

        staged.recordStartPlans(starts);
        staged.recordFeatures(new Map());
        expect(staged.structureStartPlans).toBeUndefined();
    });

    it('has the pool let go of what it keeps once the chunk is dropped', () => {
        const forgotten: (readonly string[])[] = [];
        const staged = new GenerationChunk(2, -1, (keys) => forgotten.push(keys));
        const [tile, patches] = [kept('tile'), kept('patches')];
        staged.recordKeptTerrain(tile, [stone]);
        // A pass that wrote nothing is still a result the pool keeps.
        staged.recordKeptFeatures(patches, []);
        expect(forgotten).toEqual([]);

        staged.drop();
        expect(forgotten).toEqual([['tile', 'patches']]);
        expect([tile.forgotten, patches.forgotten]).toEqual([true, true]);
    });

    it('has the pool let go at once of what a body leaves after the chunk was dropped', () => {
        const forgotten: (readonly string[])[] = [];
        const staged = new GenerationChunk(2, -1, (keys) => forgotten.push(keys));
        staged.drop();
        expect(forgotten).toEqual([]);

        const tile = kept('tile');
        staged.recordKeptTerrain(tile, [stone]);
        expect(forgotten).toEqual([['tile']]);
        expect(tile.forgotten).toBe(true);
    });
});
