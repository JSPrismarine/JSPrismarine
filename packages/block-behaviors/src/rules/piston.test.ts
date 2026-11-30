import { readFileSync } from 'node:fs';

import { blockProperties } from '@jsprismarine/blocks/components';
import { describe, expect, it } from 'vitest';

import { AIR } from '../identifiers';
import type { VoxelDimension } from '../voxelWorld';
import { createVoxelWorld } from '../voxelWorld';
import { performPull, performPush, PISTON_PUSH_LIMIT, pistonFacing, planPush } from './piston';

const piston = { x: 0, y: 0, z: 0 };

const line = (world: VoxelDimension, length: number, identifier = 'minecraft:stone'): void => {
    for (let step = 1; step <= length; step += 1) world.set({ x: step, y: 0, z: 0 }, identifier);
};

describe('planPush', () => {
    it('moves a run up to the limit and refuses one block more', () => {
        const world = createVoxelWorld().overworld;
        line(world, PISTON_PUSH_LIMIT);

        expect(planPush(world, piston, 'east').moved).toHaveLength(PISTON_PUSH_LIMIT);

        world.set({ x: PISTON_PUSH_LIMIT + 1, y: 0, z: 0 }, 'minecraft:stone');

        expect(planPush(world, piston, 'east')).toMatchObject({ blocked: true, moved: [] });
    });

    it('stops on a block whose push reaction is immovable', () => {
        const world = createVoxelWorld().overworld;
        world.defineProperties('minecraft:obsidian', { pushReaction: 'immovable' });
        world.set({ x: 1, y: 0, z: 0 }, 'minecraft:stone');
        world.set({ x: 2, y: 0, z: 0 }, 'minecraft:obsidian');

        expect(planPush(world, piston, 'east')).toMatchObject({ blocked: true });
    });

    it('pushes a retracted piston whatever its push reaction, as Java does', () => {
        const world = createVoxelWorld().overworld;
        world.defineProperties('minecraft:sticky_piston', { pushReaction: 'immovable' });
        world.set({ x: 1, y: 0, z: 0 }, 'minecraft:sticky_piston', { facing_direction: 1 });

        expect(planPush(world, piston, 'east')).toMatchObject({ blocked: false, moved: [{ x: 1, y: 0, z: 0 }] });
    });

    it('breaks a block whose push reaction is popped instead of moving it', () => {
        const world = createVoxelWorld().overworld;
        world.defineProperties('minecraft:torch', { pushReaction: 'popped' });
        world.set({ x: 1, y: 0, z: 0 }, 'minecraft:stone');
        world.set({ x: 2, y: 0, z: 0 }, 'minecraft:torch');

        expect(planPush(world, piston, 'east')).toMatchObject({
            blocked: false,
            destroyed: { x: 2, y: 0, z: 0 }
        });
    });
});

describe('performPush', () => {
    it('cannot push or pull bedrock with the shipped movement classification', () => {
        const definition = JSON.parse(
            readFileSync(new URL('../../../blocks/vanilla_overlay/blocks/bedrock.block.json', import.meta.url), 'utf8')
        );
        const parsed = blockProperties.schema(
            definition['minecraft:block'].components['jsprismarine:block_properties']
        );
        if (!parsed.ok) throw new Error('the shipped bedrock properties must be valid');
        const world = createVoxelWorld().overworld;
        world.defineProperties('minecraft:bedrock', parsed.value);
        world.set({ x: 1, y: 0, z: 0 }, 'minecraft:bedrock');
        expect(performPush(world, piston, 'east')).toBe(false);
        expect(world.identifierAt({ x: 1, y: 0, z: 0 })).toBe('minecraft:bedrock');
        expect(world.identifierAt({ x: 2, y: 0, z: 0 })).toBe(AIR);
        world.set({ x: 1, y: 0, z: 0 }, AIR);
        world.set({ x: 2, y: 0, z: 0 }, 'minecraft:bedrock');
        expect(performPull(world, piston, 'east')).toBe(false);
        expect(world.identifierAt({ x: 2, y: 0, z: 0 })).toBe('minecraft:bedrock');
        expect(world.identifierAt({ x: 1, y: 0, z: 0 })).toBe(AIR);
    });

    it('carries an entity standing where a pushed block arrives one block along', () => {
        const world = createVoxelWorld().overworld;
        world.set({ x: 1, y: 0, z: 0 }, 'minecraft:stone');
        const inFront = world.addEntity('minecraft:pig', { x: 2, y: 0, z: 0 });
        const aside = world.addEntity('minecraft:cow', { x: 2, y: 0, z: 1 });

        expect(performPush(world, piston, 'east')).toBe(true);
        expect(world.entities.find((entity) => entity.id === inFront)?.position).toEqual({ x: 3, y: 0, z: 0 });
        expect(world.entities.find((entity) => entity.id === aside)?.position).toEqual({ x: 2, y: 0, z: 1 });
    });

    it('moves the whole run one position along, far end first', () => {
        const world = createVoxelWorld().overworld;
        world.set({ x: 1, y: 0, z: 0 }, 'minecraft:stone');
        world.set({ x: 2, y: 0, z: 0 }, 'minecraft:oak_log', { pillar_axis: 'x' });

        expect(performPush(world, piston, 'east')).toBe(true);
        expect(world.identifierAt({ x: 1, y: 0, z: 0 })).toBe(AIR);
        expect(world.identifierAt({ x: 2, y: 0, z: 0 })).toBe('minecraft:stone');
        expect(world.identifierAt({ x: 3, y: 0, z: 0 })).toBe('minecraft:oak_log');
        expect(world.stateAt({ x: 3, y: 0, z: 0 }, 'pillar_axis')).toBe('x');
    });

    it('drops the popped block and still moves the run', () => {
        const world = createVoxelWorld().overworld;
        world.defineProperties('minecraft:torch', { pushReaction: 'popped' });
        world.set({ x: 1, y: 0, z: 0 }, 'minecraft:stone');
        world.set({ x: 2, y: 0, z: 0 }, 'minecraft:torch');

        expect(performPush(world, piston, 'east')).toBe(true);
        expect(world.drops.map((entry) => entry.drop.identifier)).toEqual(['minecraft:torch']);
        expect(world.identifierAt({ x: 2, y: 0, z: 0 })).toBe('minecraft:stone');
    });

    it('carries what a pushed block was holding to the new position', () => {
        const world = createVoxelWorld().overworld;
        world.set({ x: 1, y: 0, z: 0 }, 'minecraft:chest');
        world.setBlockData({ x: 1, y: 0, z: 0 }, { items: [{ identifier: 'minecraft:stick', count: 3 }] });

        expect(performPush(world, piston, 'east')).toBe(true);

        // A block write clears the block entity at the position, so a chest written at its
        // new position rather than carried there would arrive empty.
        expect(world.getBlockData({ x: 2, y: 0, z: 0 })).toEqual({
            items: [{ identifier: 'minecraft:stick', count: 3 }]
        });
    });

    it('moves nothing when the run is blocked', () => {
        const world = createVoxelWorld().overworld;
        world.defineProperties('minecraft:bedrock', { pushReaction: 'immovable' });
        world.set({ x: 1, y: 0, z: 0 }, 'minecraft:bedrock');

        expect(performPush(world, piston, 'east')).toBe(false);
        expect(world.identifierAt({ x: 1, y: 0, z: 0 })).toBe('minecraft:bedrock');
    });
});

describe('performPull', () => {
    it('brings back a block that can be pulled', () => {
        const world = createVoxelWorld().overworld;
        world.set({ x: 2, y: 0, z: 0 }, 'minecraft:stone');

        expect(performPull(world, piston, 'east')).toBe(true);
        expect(world.identifierAt({ x: 1, y: 0, z: 0 })).toBe('minecraft:stone');
        expect(world.identifierAt({ x: 2, y: 0, z: 0 })).toBe(AIR);
    });

    it('brings back what the block it pulled was holding', () => {
        const world = createVoxelWorld().overworld;
        world.set({ x: 2, y: 0, z: 0 }, 'minecraft:chest');
        world.setBlockData({ x: 2, y: 0, z: 0 }, { items: [{ identifier: 'minecraft:stick', count: 3 }] });

        expect(performPull(world, piston, 'east')).toBe(true);
        expect(world.getBlockData({ x: 1, y: 0, z: 0 })).toEqual({
            items: [{ identifier: 'minecraft:stick', count: 3 }]
        });
    });

    it('leaves behind a block that only pushes', () => {
        const world = createVoxelWorld().overworld;
        world.defineProperties('minecraft:white_glazed_terracotta', { pushReaction: 'push' });
        world.set({ x: 2, y: 0, z: 0 }, 'minecraft:white_glazed_terracotta');

        expect(performPull(world, piston, 'east')).toBe(false);
        expect(world.identifierAt({ x: 2, y: 0, z: 0 })).toBe('minecraft:white_glazed_terracotta');
    });

    it('has nothing to pull from an empty position', () => {
        const world = createVoxelWorld().overworld;

        expect(performPull(world, piston, 'east')).toBe(false);
    });
});

describe('pistonFacing', () => {
    it("reads Bedrock's reversed horizontal facing values as Java's directions", () => {
        const world = createVoxelWorld().overworld;
        // Java's north-facing piston is Bedrock's facing_direction 3, which other blocks spell south.
        world.set(piston, 'minecraft:piston', { facing_direction: 3 });
        world.set({ x: 0, y: 1, z: 0 }, 'minecraft:piston', { facing_direction: 1 });

        expect(pistonFacing(world.block(piston))).toBe('north');
        expect(pistonFacing(world.block({ x: 0, y: 1, z: 0 }))).toBe('up');
    });

    it('refuses to push a horizontal piston whose head stands in front of it', () => {
        const world = createVoxelWorld().overworld;
        const extended = { x: 1, y: 0, z: 0 };
        world.set(extended, 'minecraft:piston', { facing_direction: 3 });
        world.set({ x: 1, y: 0, z: -1 }, 'minecraft:piston_arm_collision', { facing_direction: 3 });

        expect(planPush(world, piston, 'east')).toMatchObject({ blocked: true });
    });
});
