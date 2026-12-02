import { createLegacyRandom } from '@jsprismarine/structures';
import { describe, expect, it } from 'vitest';

import { FeaturePiece, ListPiece } from './javaStructureJigsaw';
import type { StructureWriter } from './javaStructureWorld';

/** A writer whose features place or fail as told, recording the ones it was asked for. */
const writerPlacing = (placing: (feature: string) => boolean, asked: string[]): StructureWriter => ({
    level: {
        minY: -64,
        height: 384,
        seaLevel: 63,
        baseHeight: () => 64,
        baseBlock: () => ({ name: 'minecraft:stone', properties: {} }),
        noiseBiome: () => 'minecraft:plains'
    },
    blockAt: () => ({ name: 'minecraft:air', properties: {} }),
    setBlock: () => true,
    setBedrockBlock: () => true,
    setBlockEntity: () => undefined,
    spawnEntity: () => undefined,
    heightAt: () => 64,
    hasTag: () => false,
    placeFeature: (feature) => {
        const name = typeof feature === 'string' ? feature : JSON.stringify(feature);
        asked.push(name);
        return placing(name);
    }
});

const BOX = { minX: 0, minY: 64, minZ: 0, maxX: 0, maxY: 64, maxZ: 0 };
const ADAPTATION = { groundLevelDelta: 1, ignoresTerrainAdaptation: true };

describe('a jigsaw list piece', () => {
    it("stops at the first member that fails, keeping the earlier members' work", () => {
        const feature = (name: string): FeaturePiece => new FeaturePiece(name, [0, 64, 0], ADAPTATION);
        const list = new ListPiece(BOX, [feature('first'), feature('fails'), feature('after')], ADAPTATION);
        const asked: string[] = [];

        const placed = list.place(
            writerPlacing((name) => name !== 'fails', asked),
            createLegacyRandom(1)
        );

        expect(placed).toBe(false);
        expect(asked).toEqual(['first', 'fails']);
    });

    it('places every member when each succeeds', () => {
        const feature = (name: string): FeaturePiece => new FeaturePiece(name, [0, 64, 0], ADAPTATION);
        const asked: string[] = [];

        expect(
            new ListPiece(BOX, [feature('a'), feature('b')], ADAPTATION).place(
                writerPlacing(() => true, asked),
                createLegacyRandom(1)
            )
        ).toBe(true);
        expect(asked).toEqual(['a', 'b']);
    });
});
