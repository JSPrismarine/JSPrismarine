import { describe, expect, it } from 'vitest';

import { VoxelWorld } from '../voxelWorld';
import { beaconLevels } from './beacon';

const beacon = { x: 0, y: 4, z: 0 };

describe('beaconLevels', () => {
    it("counts the blocks the host's tag names as the pyramid", () => {
        const dimension = new VoxelWorld().overworld;
        dimension.tag('minecraft:beacon_base_blocks', 'minecraft:copper_block');
        dimension.fill({ x: -1, y: 3, z: -1 }, { x: 1, y: 3, z: 1 }, 'minecraft:copper_block');
        dimension.fill({ x: -2, y: 2, z: -2 }, { x: 2, y: 2, z: 2 }, 'minecraft:iron_block');

        expect(beaconLevels(dimension, beacon)).toBe(1);
    });

    it('stops at the first layer with a block missing', () => {
        const dimension = new VoxelWorld().overworld;
        dimension.fill({ x: -1, y: 3, z: -1 }, { x: 1, y: 3, z: 1 }, 'minecraft:gold_block');
        dimension.fill({ x: -2, y: 2, z: -2 }, { x: 2, y: 2, z: 2 }, 'minecraft:emerald_block');
        dimension.set({ x: 2, y: 2, z: -2 }, 'minecraft:stone');

        expect(beaconLevels(dimension, beacon)).toBe(1);
    });
});
