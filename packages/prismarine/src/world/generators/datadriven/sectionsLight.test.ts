import { createHash } from 'node:crypto';

import { createTestWorld } from '@jsprismarine/engine-systems';
import { describe, expect, it } from 'vitest';

import { BlockRuntimeIds } from '../../../block/state/BlockRuntimeIds';
import BlockStorage from '../../chunk/BlockStorage';
import Chunk from '../../chunk/Chunk';
import SubChunk from '../../chunk/SubChunk';
import { maxY } from '../../Dimension';
import { Dimensions } from '../../DimensionType';
import type { WorldSystemsView } from '../../WorldSystems';
import { WorldSystems } from '../../WorldSystems';
import type { BedrockSection } from './bedrockSections';
import { buildBedrockSections } from './bedrockSections';
import type { PaletteTranslation } from './mergedChunk';
import { paletteLightOf } from './mergedChunk';
import { lightSections } from './sectionsLight';

const OVERWORLD = Dimensions.Overworld;
/** The blocks the terrain draws from: opaque, emitting, see-through and light-dampening ones. */
const MATERIALS = [
    'minecraft:air',
    'minecraft:stone',
    'minecraft:glowstone',
    'minecraft:glass',
    'minecraft:water',
    'minecraft:oak_leaves',
    'minecraft:sea_lantern'
].map((name) => BlockRuntimeIds.getByName(name));
const AIR = MATERIALS[0]!;
/** A 3 by 3 of chunks, so the middle one has a neighbor on every side. */
const CHUNKS = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((z) => ({ x, z })));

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
 * One chunk's sections as the worker's block pass builds them: ground at varying heights with
 * caves, emitters and overhangs, over the region palette `MATERIALS` indexes.
 */
const sectionsOf = (seed: number): BedrockSection[] => {
    const random = randomFrom(seed);
    const { minY, height } = OVERWORLD;
    const slots = new Uint16Array(256 * height);
    const columnTops = new Int32Array(256);
    for (let column = 0; column < 256; column++) {
        const ground = 40 + Math.floor(random() * 24);
        const at = (y: number, slot: number) => {
            slots[column * height + (y - minY)] = slot;
        };
        for (let y = minY; y < ground; y++) at(y, y > minY + 4 && random() < 0.2 ? 0 : 1);
        let top = ground - 1;
        const roll = random();
        if (roll < 0.05) at((top = ground), 2);
        else if (roll < 0.08) at(ground - 1 - Math.floor(random() * 8), 6);
        else if (roll < 0.16) at((top = ground), 5);
        else if (roll < 0.24) at((top = ground), 4);
        if (random() < 0.1) at((top = ground + 4), 1);
        columnTops[column] = top;
    }
    return buildBedrockSections({
        kind: 'bedrock-sections',
        slots,
        columnTops,
        runtimeIds: Int32Array.from(MATERIALS),
        waterSlots: new Uint8Array(MATERIALS.length),
        air: AIR,
        minY,
        height
    });
};

/** A chunk built from sections as `DataDrivenGenerator.buildSubChunks` builds it. */
const chunkOf = (x: number, z: number, sections: readonly BedrockSection[]): Chunk =>
    new Chunk(
        x,
        z,
        new Map(
            sections.map(({ section, blocks, palette }) => [
                section,
                new SubChunk(new Map([[0, BlockStorage.fromPacked(blocks, Array.from(palette))]]))
            ])
        ),
        OVERWORLD
    );

/** A world of the 3 by 3, whose light model takes each chunk's first light from `firstLight` when given. */
const worldOf = (
    chunks: ReadonlyMap<string, Chunk>,
    firstLight?: (x: number, z: number) => ReturnType<typeof lightSections>
) => {
    const view: WorldSystemsView = {
        dimension: OVERWORLD,
        blockAt: (x, y, z) => {
            const chunk = chunks.get(`${x >> 4},${z >> 4}`);
            if (chunk === undefined) return undefined;
            const block = chunk.getBlock(x & 15, y, z & 15);
            return { name: block.name, states: block.properties };
        },
        loadedChunks: () => CHUNKS,
        ...(firstLight === undefined ? {} : { takeFirstLight: firstLight })
    };
    return new WorldSystems({ view, world: createTestWorld() });
};

/** Both light layers at every block of a chunk, hashed. */
const lightDigest = (systems: WorldSystems, chunkX: number, chunkZ: number): string => {
    const values: number[] = [];
    for (let x = chunkX * 16; x < chunkX * 16 + 16; x++) {
        for (let z = chunkZ * 16; z < chunkZ * 16 + 16; z++) {
            for (let y = OVERWORLD.minY; y <= maxY(OVERWORLD); y++) {
                values.push(systems.lighting.getBlockLight(x, y, z), systems.lighting.getSkyLight(x, y, z));
            }
        }
    }
    return createHash('sha256').update(Uint8Array.from(values)).digest('hex');
};

describe("a chunk's first light from its generation worker", () => {
    it.each([1, 2])('lights the world as a scan of the same chunks does, seed %i', (seed) => {
        const sections = new Map(CHUNKS.map(({ x, z }, index) => [`${x},${z}`, sectionsOf(seed * 100 + index)]));
        const chunks = new Map(CHUNKS.map(({ x, z }) => [`${x},${z}`, chunkOf(x, z, sections.get(`${x},${z}`)!)]));

        const scanned = worldOf(chunks);
        // The worker reads what each block does to light from the same model the world reads.
        const translation: PaletteTranslation = {
            keys: MATERIALS.map(String),
            runtimeIds: Int32Array.from(MATERIALS),
            water: new Uint8Array(MATERIALS.length),
            air: AIR,
            light: paletteLightOf(MATERIALS, AIR, {
                hasSkyLight: OVERWORLD.java.hasSkylight,
                lightOf: (runtimeId) => scanned.lightPropertiesOfRuntimeId(runtimeId)
            })
        };
        const adopted = worldOf(chunks, (x, z) =>
            lightSections(x, z, sections.get(`${x},${z}`)!, translation, OVERWORLD)
        );

        for (const { x, z } of CHUNKS) {
            scanned.onChunkLoaded(x, z);
            adopted.onChunkLoaded(x, z);
        }
        scanned.lighting.flush();
        adopted.lighting.flush();

        expect(adopted.firstLightCounts).toEqual({ adopted: CHUNKS.length, scanned: 0 });
        for (const { x, z } of CHUNKS) {
            expect(lightDigest(adopted, x, z), `chunk ${x}, ${z}`).toBe(lightDigest(scanned, x, z));
        }
    });

    it('is given up for a scan once a block of the chunk changed after it was computed', () => {
        const light = { heightmap: new Int32Array(256), block: [], sky: [] };
        const kept = chunkOf(0, 0, sectionsOf(1));
        kept.setFirstLight(light);
        const changed = chunkOf(0, 0, sectionsOf(1));
        changed.setFirstLight(light);
        changed.setBlockRuntimeId(3, 70, 3, MATERIALS[1]!);

        // Dropped by the write itself, so a chunk that waits outside the light ring does not keep it.
        expect(Reflect.get(changed, 'firstLight')).toBeUndefined();
        expect(kept.takeFirstLight()).toBe(light);
        // Taken once: the world takes a chunk in once.
        expect(kept.takeFirstLight()).toBeUndefined();
        expect(changed.takeFirstLight()).toBeUndefined();
    });

    it('computes no light when the world gave the generator none', () => {
        const translation: PaletteTranslation = {
            keys: [],
            runtimeIds: new Int32Array(),
            water: new Uint8Array(),
            air: AIR
        };

        expect(lightSections(0, 0, sectionsOf(1), translation, OVERWORLD)).toBeUndefined();
    });
});
