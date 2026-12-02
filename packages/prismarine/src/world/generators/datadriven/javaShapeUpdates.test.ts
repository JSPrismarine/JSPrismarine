import type { BlockState } from '@jsprismarine/features';
import { describe, expect, it } from 'vitest';

import { settleShapes, shapeReaderOf, updateShapesAtEdge } from './javaShapeUpdates';
import type { StructureWriter } from './javaStructureWorld';

const AIR: BlockState = { name: 'minecraft:air', properties: {} };

/** A writer over a map of blocks, air everywhere else. */
const writerOver = (blocks: Map<string, BlockState>): StructureWriter => ({
    level: {
        minY: -64,
        height: 384,
        seaLevel: 63,
        baseHeight: () => 64,
        baseBlock: () => AIR,
        noiseBiome: () => 'minecraft:plains'
    },
    blockAt: (x, y, z) => blocks.get(`${x},${y},${z}`) ?? AIR,
    setBlock: (x, y, z, state) => {
        blocks.set(`${x},${y},${z}`, state);
        return true;
    },
    setBedrockBlock: () => true,
    setBlockEntity: () => undefined,
    spawnEntity: () => undefined,
    heightAt: () => 64,
    hasTag: () => false,
    isFaceSturdy: (state) => state.name === 'minecraft:stone'
});

const door = (name: string, half: string, facing: string): BlockState => ({
    name,
    properties: { facing, half, hinge: 'left', open: 'false', powered: 'false' }
});

describe('settleShapes on a door', () => {
    it('gives the lower half the upper half state, keeping which half it is', () => {
        const blocks = new Map([
            ['0,64,0', door('minecraft:spruce_door', 'lower', 'south')],
            ['0,65,0', door('minecraft:spruce_door', 'upper', 'north')]
        ]);

        settleShapes(writerOver(blocks), [[0, 64, 0]]);

        expect(blocks.get('0,64,0')).toEqual(door('minecraft:spruce_door', 'lower', 'north'));
    });

    it('takes the other half block when it is a different door, as any door is a partner', () => {
        const blocks = new Map([
            ['0,64,0', door('minecraft:oak_door', 'lower', 'north')],
            ['0,65,0', door('minecraft:spruce_door', 'upper', 'north')]
        ]);

        settleShapes(writerOver(blocks), [[0, 64, 0]]);

        expect(blocks.get('0,64,0')?.name).toBe('minecraft:spruce_door');
    });

    it('turns a half with no door beside it into air', () => {
        const blocks = new Map([
            ['0,64,0', door('minecraft:oak_door', 'lower', 'north')],
            ['5,70,5', door('minecraft:oak_door', 'upper', 'north')],
            ['5,71,5', door('minecraft:oak_door', 'upper', 'north')]
        ]);

        settleShapes(writerOver(blocks), [
            [0, 64, 0],
            [5, 71, 5]
        ]);

        expect(blocks.get('0,64,0')).toEqual(AIR);
        // An upper half above another upper half has no lower half under it.
        expect(blocks.get('5,71,5')).toEqual(AIR);
    });
});

describe('updateShapesAtEdge', () => {
    const fence = (east: string): BlockState => ({
        name: 'minecraft:oak_fence',
        properties: { east, north: 'false', south: 'false', west: 'false', waterlogged: 'false' }
    });

    it('turns a block beside a template toward what the template placed next to it', () => {
        const blocks = new Map([
            ['0,64,0', fence('false')],
            ['1,64,0', { name: 'minecraft:stone', properties: {} }]
        ]);
        const writer = writerOver(blocks);

        // The template placed the stone alone, so only the stone is inside it.
        updateShapesAtEdge(writer, [[1, 64, 0]], shapeReaderOf(writer), (x, y, z, state) =>
            writer.setBlock(x, y, z, state)
        );

        expect(blocks.get('0,64,0')).toEqual(fence('true'));
    });

    it('leaves the blocks inside the template to their own settling', () => {
        const blocks = new Map([
            ['0,64,0', fence('false')],
            ['1,64,0', { name: 'minecraft:stone', properties: {} }]
        ]);
        const writer = writerOver(blocks);

        updateShapesAtEdge(
            writer,
            [
                [0, 64, 0],
                [1, 64, 0]
            ],
            shapeReaderOf(writer),
            (x, y, z, state) => writer.setBlock(x, y, z, state)
        );

        expect(blocks.get('0,64,0')).toEqual(fence('false'));
    });
});
