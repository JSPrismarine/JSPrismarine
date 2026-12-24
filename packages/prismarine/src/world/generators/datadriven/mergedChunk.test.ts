import { serialize, deserialize } from 'node:v8';

import { describe, expect, it } from 'vitest';

import { packBiomePalette } from '../../chunk/biomePalette';
import { packChunkMarks } from './chunkMarks';
import type { GenerationRegion, RegionBlock, RegionChunkPatch } from './GenerationRegion';
import type { FeatureView } from './FeatureView';
import { contentsOf, openView, terrainTile } from './featureView.test-utils';
import { createJavaBlockOracle } from './javaBlockOracle';
import {
    isMergedChunkParts,
    isPaletteTranslation,
    isWorkerLightTable,
    mergeFeatureWrites,
    translatePalette,
    translateSlots,
    workerGeneratorLightOf,
    workerLightInstalls
} from './mergedChunk';

const AIR: RegionBlock = { java: { name: 'minecraft:air', properties: {} } };
const STONE: RegionBlock = { java: { name: 'minecraft:stone', properties: {} } };
const LOG_Y: RegionBlock = { java: { name: 'minecraft:oak_log', properties: { axis: 'y' } } };
const BONE: RegionBlock = { java: AIR.java, bedrock: { name: 'minecraft:bone_block', states: { pillar_axis: 'y' } } };

/** A stand-in for the server's mapping, which numbers blocks by name and marks logs as waterlogged. */
const mapping = (block: RegionBlock) => ({
    runtimeId: (block.bedrock?.name ?? block.java.name).length,
    water: block.java.name === 'minecraft:oak_log'
});

describe('the palette translation a merge task carries', () => {
    it('translates each distinct entry once, however many palettes list it', () => {
        let asked = 0;
        const translation = translatePalette(
            // The same stone from the tile and from two patches, as separate objects.
            [AIR, STONE, { ...STONE }, LOG_Y, { java: { ...STONE.java } }],
            (block) => {
                asked++;
                return mapping(block);
            },
            0
        );

        expect(asked).toBe(3);
        expect(translation.keys).toHaveLength(3);
    });

    it('gives a merged palette the runtime ids and water flags the server mapped, by key', () => {
        const translation = translatePalette([AIR, STONE, LOG_Y, BONE], mapping, 0);
        // A merged palette in its own order, built from new objects as a worker builds them.
        const merged = [{ java: { ...AIR.java } }, { ...LOG_Y }, { ...BONE }, { ...STONE }];

        const { runtimeIds, waterSlots } = translateSlots(merged, deserialize(serialize(translation)));

        expect([...runtimeIds]).toEqual(merged.map((block) => mapping(block).runtimeId));
        expect([...waterSlots]).toEqual([0, 1, 0, 0]);
    });

    it('gives a merged palette what each block does to light, when the world told the generator', () => {
        const light = {
            hasSkyLight: true,
            lightOf: (runtimeId: number) => ({ lightEmission: runtimeId % 5, lightDampening: runtimeId % 7 })
        };
        const translation = translatePalette([AIR, STONE, LOG_Y], mapping, 0, light);
        const merged = [AIR, LOG_Y, STONE];
        const runtimeIds = merged.map((block) => mapping(block).runtimeId);

        expect(translateSlots(merged, deserialize(serialize(translation))).light).toEqual({
            hasSkyLight: true,
            emission: Uint8Array.from(runtimeIds, (runtimeId) => runtimeId % 5),
            dampening: Uint8Array.from(runtimeIds, (runtimeId) => runtimeId % 7)
        });
        expect(translateSlots(merged, translatePalette(merged, mapping, 0)).light).toBeUndefined();
    });

    it('refuses a merged entry the translation does not hold, rather than leaving air', () => {
        const translation = translatePalette([AIR, STONE], mapping, 0);

        expect(() => translateSlots([AIR, LOG_Y], translation)).toThrow(RangeError);
    });

    it('survives the process channel and is recognized on the other side', () => {
        const translation = translatePalette([AIR, STONE], mapping, 0);

        expect(isPaletteTranslation(deserialize(serialize(translation)))).toBe(true);
        expect(isPaletteTranslation({ ...translation, water: new Uint8Array(1) })).toBe(false);
    });

    it('recognizes the parts a worker answers with', () => {
        const ids = Uint16Array.from({ length: 4096 }, (_, block) => (block < 100 ? 7 : 12));
        const mixed = packBiomePalette(ids);
        const parts = {
            sections: [],
            biomes: [1, mixed],
            blockEntities: [],
            entitySpawns: [],
            marks: packChunkMarks([{ x: 1, y: 2, z: 3 }])
        };

        expect(isMergedChunkParts(deserialize(serialize(parts)))).toBe(true);
        expect(isMergedChunkParts({ ...parts, marks: [{ x: 1, y: 2, z: 3 }] })).toBe(false);
        expect(isMergedChunkParts({ ...parts, biomes: [1, ids] })).toBe(false);
        expect(isMergedChunkParts({ ...parts, biomes: [1, { ...mixed, bitsPerBlock: 2 }] })).toBe(false);
    });
});

describe('the order a merge lays feature writes in', () => {
    const OAK_LEAVES = { name: 'minecraft:oak_leaves', properties: {} };
    const BIRCH_LEAVES = { name: 'minecraft:birch_leaves', properties: {} };
    const OAK_LOG = { name: 'minecraft:oak_log', properties: { axis: 'y' } };
    const blocks = createJavaBlockOracle(
        new Map([
            ['minecraft:leaves', { values: ['minecraft:oak_leaves', 'minecraft:birch_leaves'] }],
            ['minecraft:replaceable_by_trees', { values: ['#minecraft:leaves'] }]
        ])
    );

    /** One chunk's feature pass over its three by three view, split into the patches it hands out. */
    const pass = (chunkX: number, write: (view: FeatureView) => void): Map<number, RegionChunkPatch> => {
        const view = openView(chunkX, 0);
        write(view);
        return new Map(view.takePatches().map((patch) => [patch.chunkX, patch]));
    };

    // An oak in chunk 0 and a birch in chunk 1 whose canopies cross the border at x = 15 and 16.
    const oak = pass(0, (view) => {
        view.write(14, 70, 4, OAK_LOG);
        for (const x of [15, 16]) view.write(x, 70, 4, OAK_LEAVES);
    });
    const birch = pass(1, (view) => {
        view.write(17, 70, 4, OAK_LOG);
        for (const x of [14, 15, 16]) view.write(x, 70, 4, BIRCH_LEAVES);
    });

    const merged = (chunkX: number, inputs: Parameters<typeof mergeFeatureWrites>[1]): GenerationRegion =>
        mergeFeatureWrites(terrainTile(chunkX, 0, blocks), inputs);

    it('lets the tree that decorated second win on both sides of the border', () => {
        // Chunk 1 is east of chunk 0, so it decorates after it in the merge's one order.
        const west = merged(0, { own: oak.get(0), inbound: [birch.get(0)!], inboundBeforeOwn: 0 });
        const east = merged(1, { own: birch.get(1), inbound: [oak.get(1)!], inboundBeforeOwn: 1 });

        expect(west.stateAt(15, 70, 4)).toEqual(BIRCH_LEAVES);
        expect(east.stateAt(16, 70, 4)).toEqual(BIRCH_LEAVES);
        // Neither canopy cuts the other tree's trunk.
        expect(west.stateAt(14, 70, 4)).toEqual(OAK_LOG);
    });

    it('leaves the terrain tile as it was, for the chunks around it to decorate and merge from', () => {
        const tile = terrainTile(0, 0, blocks);
        for (let y = 60; y < 70; y++) tile.writeName(14, y, 4, 'minecraft:stone');
        const before = contentsOf(tile);

        mergeFeatureWrites(tile, { own: oak.get(0), inbound: [birch.get(0)!], inboundBeforeOwn: 0 });

        // Strictly, because `toEqual` takes any two buffers for equal.
        expect(contentsOf(tile)).toStrictEqual(before);
    });
});

describe('the light table a worker rebuilds from a task', () => {
    it('answers each runtime id from the cloned arrays, and air for an id the table omitted', () => {
        const before = workerLightInstalls.count;
        const light = workerGeneratorLightOf({
            revision: 1,
            hasSkyLight: true,
            runtimeIds: Int32Array.from([11, 22]),
            emission: Uint8Array.from([0, 14]),
            dampening: Uint8Array.from([15, 1]),
            air: { lightEmission: 0, lightDampening: 0 }
        });

        expect(workerLightInstalls.count).toBe(before + 1);
        expect(light.hasSkyLight).toBe(true);
        expect(light.lightOf(11)).toEqual({ lightEmission: 0, lightDampening: 15 });
        expect(light.lightOf(22)).toEqual({ lightEmission: 14, lightDampening: 1 });
        expect(light.lightOf(33)).toEqual({ lightEmission: 0, lightDampening: 0 });
    });

    it('still accepts a table that has no revision', () => {
        expect(
            isWorkerLightTable({
                hasSkyLight: true,
                runtimeIds: Int32Array.from([11]),
                emission: Uint8Array.from([0]),
                dampening: Uint8Array.from([15]),
                air: { lightEmission: 0, lightDampening: 0 }
            })
        ).toBe(true);
    });
});
