import { describe, expect, it } from 'vitest';

import { createVoxelWorld } from '../voxelWorld';
import type { ItemDrop } from '../world';
import { detectorRailSignal } from './analog';

const origin = { x: 0, y: 64, z: 0 };
const stack = (count: number): ItemDrop => ({ identifier: 'minecraft:stone', count });

/** A detector rail at the origin, powered or not, and the world it is in. */
const railIn = (powered: boolean) => {
    const world = createVoxelWorld().overworld;
    world.set(origin, 'minecraft:detector_rail', { rail_data_bit: powered, rail_direction: 0 });
    return world;
};

describe('detectorRailSignal', () => {
    it('reads how full a container minecart on a powered rail is', () => {
        const world = railIn(true);
        world.addEntity('minecraft:hopper_minecart', origin, {
            items: [stack(64), undefined, undefined, undefined, undefined]
        });

        // One full slot of five: 1/5 of the way, `lerpDiscrete(0.2, 0, 15)`.
        expect(detectorRailSignal(world, world.block(origin))).toBe(3);
    });

    it("reads a command block minecart's success count before any container minecart's fill", () => {
        const world = railIn(true);
        world.addEntity('minecraft:chest_minecart', origin, { items: new Array(27).fill(stack(64)) });
        world.addEntity('minecraft:command_block_minecart', origin, { successCount: 4 });

        expect(detectorRailSignal(world, world.block(origin))).toBe(4);
    });

    it('reads 0 for a plain minecart, and for any minecart on an unpowered rail', () => {
        const plain = railIn(true);
        plain.addEntity('minecraft:minecart', origin);
        expect(detectorRailSignal(plain, plain.block(origin))).toBe(0);

        const unpowered = railIn(false);
        unpowered.addEntity('minecraft:chest_minecart', origin, { items: new Array(27).fill(stack(64)) });
        expect(detectorRailSignal(unpowered, unpowered.block(origin))).toBe(0);
    });
});
