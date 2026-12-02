import { describe, expect, it } from 'vitest';

import type { BlockPosition } from '@jsprismarine/blocks';
import { javaBlockStateToBedrock } from '@jsprismarine/mapping';

import { javaStateOf } from '../state';
import { createVoxelWorld } from '../voxelWorld';
import type { VoxelDimension } from '../voxelWorld';
import { isStraightRail, potentialRailConnections, railConnections, updateRailShape } from './railState';

const at = (x: number, y: number, z: number): BlockPosition => ({ x, y, z });

/** Sets a Java rail state, as Bedrock's palette spells it, without placing it. */
const setRail = (world: VoxelDimension, position: BlockPosition, name: string, shape = 'north_south'): void => {
    const properties: Record<string, string> = { shape, waterlogged: 'false' };
    if (name !== 'minecraft:rail') properties['powered'] = 'false';
    const mapped = javaBlockStateToBedrock(name, properties);
    if (mapped.kind !== 'mapped') throw new Error(`${name} has no Bedrock state`);
    world.set(position, mapped.bedrock.name, mapped.bedrock.states);
};

/** Sets a rail and runs what placing it does, `BaseRailBlock.updateDir` with `first`. */
const placeRail = (world: VoxelDimension, position: BlockPosition, name = 'minecraft:rail'): void => {
    setRail(world, position, name);
    updateRailShape(world, world.block(position), true);
};

const shapeAt = (world: VoxelDimension, position: BlockPosition): string | undefined =>
    javaStateOf(world.block(position))?.properties['shape'];

describe('rail shape', () => {
    it("turns a rail and its neighbor to run into each other, as Java's RailState.place does", () => {
        const world = createVoxelWorld().overworld;
        placeRail(world, at(5, 1, 5));
        placeRail(world, at(6, 1, 5));

        expect(shapeAt(world, at(5, 1, 5))).toBe('east_west');
        expect(shapeAt(world, at(6, 1, 5))).toBe('east_west');
    });

    it('curves a plain rail joining two rails at a right angle', () => {
        const world = createVoxelWorld().overworld;
        placeRail(world, at(5, 1, 5));
        placeRail(world, at(6, 1, 5));
        placeRail(world, at(5, 1, 6));

        expect(shapeAt(world, at(5, 1, 5))).toBe('south_east');
        expect(shapeAt(world, at(5, 1, 6))).toBe('north_south');
    });

    it.each(['minecraft:powered_rail', 'minecraft:detector_rail', 'minecraft:activator_rail'])(
        'keeps a %s straight where a plain rail would curve',
        (name) => {
            const world = createVoxelWorld().overworld;
            placeRail(world, at(5, 1, 5), name);
            placeRail(world, at(6, 1, 5), name);
            placeRail(world, at(5, 1, 6), name);

            expect(shapeAt(world, at(5, 1, 5))).toBe('east_west');
            expect(shapeAt(world, at(5, 1, 6))).toBe('north_south');
        }
    );

    it('slopes a rail up onto a rail one block higher', () => {
        const world = createVoxelWorld().overworld;
        world.set(at(7, 1, 8), 'minecraft:stone');
        placeRail(world, at(6, 1, 8));
        placeRail(world, at(7, 2, 8));

        expect(shapeAt(world, at(6, 1, 8))).toBe('ascending_east');
        expect(shapeAt(world, at(7, 2, 8))).toBe('east_west');
        expect(railConnections(world, world.block(at(6, 1, 8)))).toEqual([at(5, 1, 8), at(7, 2, 8)]);
    });

    it('leaves a rail that already joins two alone when a third arrives beside it', () => {
        const world = createVoxelWorld().overworld;
        placeRail(world, at(5, 1, 5));
        placeRail(world, at(4, 1, 5));
        placeRail(world, at(6, 1, 5));
        placeRail(world, at(5, 1, 6));

        expect(shapeAt(world, at(5, 1, 5))).toBe('east_west');
        expect(shapeAt(world, at(5, 1, 6))).toBe('north_south');
        expect(potentialRailConnections(world, world.block(at(5, 1, 5)))).toBe(3);
    });

    it('turns a junction toward the south and the east without power, and the west with it', () => {
        const world = createVoxelWorld().overworld;
        placeRail(world, at(5, 1, 5));
        placeRail(world, at(4, 1, 5));
        placeRail(world, at(6, 1, 5));
        placeRail(world, at(5, 1, 6));

        world.setPower(at(5, 1, 5), 15);
        updateRailShape(world, world.block(at(5, 1, 5)), false);
        expect(shapeAt(world, at(5, 1, 5))).toBe('south_west');

        world.setPower(at(5, 1, 5), 0);
        updateRailShape(world, world.block(at(5, 1, 5)), false);
        expect(shapeAt(world, at(5, 1, 5))).toBe('south_east');
    });

    it('tells a plain rail from the straight ones by its shapes', () => {
        const java = (name: string) => ({ name, properties: {} });
        expect(isStraightRail(java('minecraft:rail'))).toBe(false);
        expect(isStraightRail(java('minecraft:powered_rail'))).toBe(true);
        expect(isStraightRail(java('minecraft:detector_rail'))).toBe(true);
        expect(isStraightRail(java('minecraft:activator_rail'))).toBe(true);
    });
});
