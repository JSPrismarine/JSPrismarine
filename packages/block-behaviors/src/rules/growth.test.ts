import type { BlockPosition } from '@jsprismarine/blocks';
import { BLOCK_FACES } from '@jsprismarine/blocks';
import { describe, expect, it, vi } from 'vitest';

import { offset } from '../geometry';
import { createVoxelWorld } from '../voxelWorld';
import type { VoxelDimension } from '../voxelWorld';
import {
    advanceCounter,
    cropGrowthChance,
    hasNearbyLog,
    isLogName,
    MAX_CROP_GROWTH,
    MAX_LEAF_DISTANCE
} from './growth';

const crop = { x: 0, y: 1, z: 0 };
const ground = { x: 0, y: 0, z: 0 };

describe('cropGrowthChance', () => {
    it('is higher on moist farmland than on dry', () => {
        const world = createVoxelWorld().overworld;
        world.set(ground, 'minecraft:farmland', { moisturized_amount: 7 });
        world.set(crop, 'minecraft:wheat', { growth: 0 });

        expect(cropGrowthChance(world, world.block(crop))).toBe(1 / 4);

        world.set(ground, 'minecraft:farmland', { moisturized_amount: 0 });

        expect(cropGrowthChance(world, world.block(crop))).toBe(1 / 8);
    });

    it('is zero off farmland and zero in the dark', () => {
        const world = createVoxelWorld().overworld;
        world.set(ground, 'minecraft:dirt');
        world.set(crop, 'minecraft:wheat', { growth: 0 });

        expect(cropGrowthChance(world, world.block(crop))).toBe(0);

        world.set(ground, 'minecraft:farmland', { moisturized_amount: 7 });
        world.setLight({ x: 0, y: 2, z: 0 }, 4);

        expect(cropGrowthChance(world, world.block(crop))).toBe(0);
    });
});

describe('advanceCounter', () => {
    it('moves the counter when the chance comes up and stops at the maximum', () => {
        const world = createVoxelWorld().overworld;
        world.set(crop, 'minecraft:wheat', { growth: 0 });
        world.queueRandom(0.1, 0.9);

        expect(advanceCounter(world, world.block(crop), 'growth', MAX_CROP_GROWTH, 0.5)).toBe(true);
        expect(world.stateAt(crop, 'growth')).toBe(1);

        expect(advanceCounter(world, world.block(crop), 'growth', MAX_CROP_GROWTH, 0.5)).toBe(false);
        expect(world.stateAt(crop, 'growth')).toBe(1);

        world.set(crop, 'minecraft:wheat', { growth: MAX_CROP_GROWTH });

        expect(advanceCounter(world, world.block(crop), 'growth', MAX_CROP_GROWTH, 1)).toBe(false);
    });
});

describe('isLogName', () => {
    it('matches the four log spellings', () => {
        expect(isLogName('minecraft:oak_log')).toBe(true);
        expect(isLogName('minecraft:stripped_birch_wood')).toBe(true);
        expect(isLogName('minecraft:crimson_stem')).toBe(true);
        expect(isLogName('minecraft:warped_hyphae')).toBe(true);
        expect(isLogName('minecraft:oak_leaves')).toBe(false);
    });

    it('rejects mushroom_stem, which Java leaves out of #logs', () => {
        expect(isLogName('minecraft:mushroom_stem')).toBe(false);
    });
});

/** The search {@link hasNearbyLog} makes, over whole blocks and one key a position. */
const plainlyHasNearbyLog = (world: VoxelDimension, leaf: BlockPosition): boolean => {
    const keyOf = ({ x, y, z }: BlockPosition): string => `${x},${y},${z}`;
    const seen = new Set([keyOf(leaf)]);
    let frontier = [leaf];
    for (let distance = 1; distance <= MAX_LEAF_DISTANCE; distance += 1) {
        const next: BlockPosition[] = [];
        for (const at of frontier.flatMap((from) => BLOCK_FACES.map((face) => offset(from, face)))) {
            if (seen.has(keyOf(at))) continue;
            seen.add(keyOf(at));
            const block = world.getBlock(at);
            if (block === undefined || isLogName(block.identifier)) return true;
            if (block.identifier.endsWith('_leaves')) next.push(at);
        }
        frontier = next;
    }
    return false;
};

/** Every position up to `steps` face steps from the origin, the origin left out. */
const positionsWithin = (steps: number): BlockPosition[] => {
    const positions: BlockPosition[] = [];
    for (let x = -steps; x <= steps; x += 1) {
        for (let y = -steps; y <= steps; y += 1) {
            for (let z = -steps; z <= steps; z += 1) {
                const distance = Math.abs(x) + Math.abs(y) + Math.abs(z);
                if (distance > 0 && distance <= steps) positions.push({ x, y, z });
            }
        }
    }
    return positions;
};

describe('hasNearbyLog', () => {
    it('finds a log through a chain of leaves six blocks long', () => {
        const world = createVoxelWorld().overworld;
        world.fill({ x: 0, y: 0, z: 0 }, { x: 5, y: 0, z: 0 }, 'minecraft:oak_leaves');
        world.set({ x: 6, y: 0, z: 0 }, 'minecraft:oak_log');

        expect(MAX_LEAF_DISTANCE).toBe(6);
        expect(hasNearbyLog(world, world.block({ x: 0, y: 0, z: 0 }))).toBe(true);
    });

    it('does not find one a seventh block away, which is Java DECAY_DISTANCE', () => {
        const world = createVoxelWorld().overworld;
        world.fill({ x: 0, y: 0, z: 0 }, { x: 6, y: 0, z: 0 }, 'minecraft:oak_leaves');
        world.set({ x: 7, y: 0, z: 0 }, 'minecraft:oak_log');

        expect(hasNearbyLog(world, world.block({ x: 0, y: 0, z: 0 }))).toBe(false);
    });

    it('keeps the corner of a wide canopy, which Bedrock four would condemn', () => {
        // Java's cherry and dark oak foliage placers reach four blocks out from the branch
        // they hang on, so the corner of the layer is six steps from the trunk through
        // leaves. Every leaf Java's TreeFeature.updateLeaves numbered survives, and the
        // radius-4 rule took this one.
        const world = createVoxelWorld().overworld;
        world.fill({ x: -3, y: 0, z: -3 }, { x: 3, y: 0, z: 3 }, 'minecraft:oak_leaves');
        world.set({ x: 0, y: 0, z: 0 }, 'minecraft:oak_log');

        for (let x = -3; x <= 3; x += 1) {
            for (let z = -3; z <= 3; z += 1) {
                if (x === 0 && z === 0) continue;
                expect(hasNearbyLog(world, world.block({ x, y: 0, z }))).toBe(true);
            }
        }
    });

    it('does not walk through anything but leaves', () => {
        const world = createVoxelWorld().overworld;
        world.set({ x: 0, y: 0, z: 0 }, 'minecraft:oak_leaves');
        world.set({ x: 1, y: 0, z: 0 }, 'minecraft:stone');
        world.set({ x: 2, y: 0, z: 0 }, 'minecraft:oak_log');

        expect(hasNearbyLog(world, world.block({ x: 0, y: 0, z: 0 }))).toBe(false);
    });

    it('counts a position it cannot read as holding the leaf up', () => {
        const world = createVoxelWorld().overworld;
        world.set({ x: 0, y: 0, z: 0 }, 'minecraft:oak_leaves');
        world.unload({ x: 1, y: 0, z: 0 });

        expect(hasNearbyLog(world, world.block({ x: 0, y: 0, z: 0 }))).toBe(true);
    });

    it('answers as a plain search does over random canopies, whichever way the host reads a block', () => {
        const leaf = { x: 0, y: 0, z: 0 };
        const dice = createVoxelWorld().overworld;
        const around = positionsWithin(MAX_LEAF_DISTANCE + 1);
        const canopies = 200;
        let held = 0;
        for (let canopy = 0; canopy < canopies; canopy += 1) {
            const world = createVoxelWorld().overworld;
            world.set(leaf, 'minecraft:oak_leaves');
            for (const at of around) {
                const roll = dice.random();
                if (roll < 0.4) world.set(at, 'minecraft:oak_leaves');
                else if (roll < 0.41) world.set(at, 'minecraft:oak_log');
                else if (roll < 0.5) world.set(at, 'minecraft:stone');
                else if (roll > 0.998) world.unload(at);
            }

            const expected = plainlyHasNearbyLog(world, leaf);
            if (expected) held += 1;
            expect(hasNearbyLog(world, world.block(leaf))).toBe(expected);
            world.shareStates();
            expect(hasNearbyLog(world, world.block(leaf))).toBe(expected);
        }
        // Both answers came up often, so neither passes by never being asked for.
        expect(held).toBeGreaterThan(canopies / 10);
        expect(held).toBeLessThan((canopies * 9) / 10);
    });

    it('reads each block in reach of a leaf once, however many leaves lead to it', () => {
        const world = createVoxelWorld().overworld;
        world.fill({ x: -7, y: -7, z: -7 }, { x: 7, y: 7, z: 7 }, 'minecraft:oak_leaves');
        const reads = vi.spyOn(world, 'getBlock');

        expect(hasNearbyLog(world, world.block({ x: 0, y: 0, z: 0 }))).toBe(false);
        expect(reads).toHaveBeenCalledTimes(positionsWithin(MAX_LEAF_DISTANCE).length);
    });
});
