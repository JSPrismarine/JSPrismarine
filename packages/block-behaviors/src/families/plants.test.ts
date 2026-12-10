import { describe, expect, it } from 'vitest';

import type { BlockPosition, HookBlock } from '@jsprismarine/blocks';

import { bindFamily, heldItem, silkTouchTool } from '../harness';
import { AIR } from '../identifiers';
import { MAX_CROP_GROWTH } from '../rules/growth';
import { createVoxelWorld, OVERWORLD, VoxelDimension, VoxelWorld } from '../voxelWorld';
import {
    bambooFamily,
    climbingFamily,
    cropFamily,
    dripleafFamily,
    eggFamily,
    floraFamily,
    leavesFamily,
    saplingFamily,
    SINCE_MUSHROOM_CENTER_SUPPORT,
    TREE_TRUNK_HEIGHT
} from './plants';

const ground = { x: 0, y: 0, z: 0 };
const plant = { x: 0, y: 1, z: 0 };

/** A world that answers the one support tag bamboo reads. */
const bambooSupportWorld = (): VoxelWorld => {
    const world = createVoxelWorld();
    world.overworld.tag('minecraft:supports_bamboo', 'minecraft:gravel');
    return world;
};

/** A world that answers the plant support tags, one ground block each. */
const vegetationSupportWorld = (): VoxelWorld => {
    const world = createVoxelWorld();
    const ground = world.overworld;
    ground.tag('minecraft:supports_dry_vegetation', 'minecraft:sand');
    ground.tag('minecraft:supports_vegetation', 'minecraft:dirt');
    ground.tag('minecraft:supports_cactus', 'minecraft:sand');
    ground.tag('minecraft:supports_sugar_cane', 'minecraft:sand');
    ground.tag('minecraft:supports_lily_pad', 'minecraft:water');
    ground.tag('minecraft:supports_azalea', 'minecraft:rooted_dirt');
    ground.tag('minecraft:supports_mangrove_propagule', 'minecraft:muddy_mangrove_roots');
    ground.tag('minecraft:supports_wither_rose', 'minecraft:netherrack');
    return world;
};

class MissingGroundDimension extends VoxelDimension {
    public override getBlock(position: BlockPosition): HookBlock | undefined {
        if (position.x === ground.x && position.y === ground.y && position.z === ground.z) return undefined;
        return super.getBlock(position);
    }
}

class MissingGroundWorld extends VoxelWorld {
    private readonly missingGroundDimension = new MissingGroundDimension(OVERWORLD);

    public override at(dimension = OVERWORLD): MissingGroundDimension {
        if (dimension !== OVERWORLD) throw new Error(`Unexpected test dimension: ${dimension}`);
        return this.missingGroundDimension;
    }
}

describe('cropFamily', () => {
    it('grows a stage per random tick that the chance comes up on', () => {
        const harness = bindFamily(cropFamily, 'minecraft:wheat');
        harness.dimension.set(ground, 'minecraft:farmland', { moisturized_amount: 7 });
        harness.dimension.set(plant, 'minecraft:wheat', { growth: 0 });
        harness.dimension.queueRandom(0.1, 0.1, 0.9, 0.1);

        harness.randomTicks(plant, 4);

        expect(harness.dimension.stateAt(plant, 'growth')).toBe(3);
    });

    it('stops at the last stage', () => {
        const harness = bindFamily(cropFamily, 'minecraft:carrots');
        harness.dimension.set(ground, 'minecraft:farmland', { moisturized_amount: 7 });
        harness.dimension.set(plant, 'minecraft:carrots', { growth: MAX_CROP_GROWTH });
        harness.dimension.queueRandom(0.01);

        harness.randomTick(plant);

        expect(harness.dimension.stateAt(plant, 'growth')).toBe(MAX_CROP_GROWTH);
    });

    it('does not grow off farmland', () => {
        const harness = bindFamily(cropFamily, 'minecraft:wheat');
        harness.dimension.set(ground, 'minecraft:dirt');
        harness.dimension.set(plant, 'minecraft:wheat', { growth: 0 });
        harness.dimension.queueRandom(0.01);

        harness.randomTick(plant);

        expect(harness.dimension.stateAt(plant, 'growth')).toBe(0);
    });

    it('pops when the farmland under it goes', () => {
        const harness = bindFamily(cropFamily, 'minecraft:wheat');
        harness.dimension.set(ground, 'minecraft:dirt');
        harness.dimension.set(plant, 'minecraft:wheat', { growth: 3 });

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
        expect(harness.dimension.drops.map((entry) => entry.drop.identifier)).toEqual(['minecraft:wheat']);
    });

    it('keeps a crop when an unrelated side block changes', () => {
        const harness = bindFamily(cropFamily, 'minecraft:wheat');
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:wheat', { growth: 3 });

        harness.neighborChanged(plant, 'north');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:wheat');
    });

    it('grows a cave vine head down into air, one year older, as Java does', () => {
        const harness = bindFamily(cropFamily, 'minecraft:cave_vines');
        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:moss_block');
        harness.dimension.set(plant, 'minecraft:cave_vines_head_with_berries', { growing_plant_age: 7 });
        // The growth draw passes Java's 0.1 and the berry draw misses its 0.11.
        harness.dimension.queueRandom(0.05, 0.5);

        harness.randomTick(plant);

        expect(harness.dimension.identifierAt({ x: 0, y: 0, z: 0 })).toBe('minecraft:cave_vines');
        expect(harness.dimension.stateAt({ x: 0, y: 0, z: 0 }, 'growing_plant_age')).toBe(8);
        // The old head is body now, and keeps its berries.
        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:cave_vines_body_with_berries');
    });

    it('leaves a cave vine body alone on a random tick', () => {
        const harness = bindFamily(cropFamily, 'minecraft:cave_vines');
        harness.dimension.set(plant, 'minecraft:cave_vines', { growing_plant_age: 3 });
        harness.dimension.set({ x: 0, y: 0, z: 0 }, 'minecraft:cave_vines', { growing_plant_age: 4 });
        harness.dimension.queueRandom(0.01, 0.01);

        harness.randomTick(plant);

        expect(harness.dimension.stateAt(plant, 'growing_plant_age')).toBe(3);
        expect(harness.dimension.identifierAt({ x: 0, y: -1, z: 0 })).toBe(AIR);
    });

    it('stops a cave vine head at age 25', () => {
        const harness = bindFamily(cropFamily, 'minecraft:cave_vines');
        harness.dimension.set(plant, 'minecraft:cave_vines', { growing_plant_age: 25 });
        harness.dimension.queueRandom(0.01, 0.01);

        harness.randomTick(plant);

        expect(harness.dimension.identifierAt({ x: 0, y: 0, z: 0 })).toBe(AIR);
        expect(harness.dimension.stateAt(plant, 'growing_plant_age')).toBe(25);
    });

    it('makes a cave vine body with berries the head, at a fresh age, once the vine below it is cut', () => {
        const harness = bindFamily(cropFamily, 'minecraft:cave_vines');
        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:moss_block');
        harness.dimension.set(plant, 'minecraft:cave_vines_body_with_berries', { growing_plant_age: 3 });
        const cut = harness.block({ x: 0, y: 0, z: 0 });
        // The age draw, Java's nextInt(25), lands on 10.
        harness.dimension.queueRandom(0.41);

        harness.neighborChanged(plant, 'down', cut, { ...cut, identifier: 'minecraft:cave_vines' });

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:cave_vines_head_with_berries');
        expect(harness.dimension.stateAt(plant, 'growing_plant_age')).toBe(10);
    });

    it('keeps a cave vine head and its age when what is below it changes and was never vine', () => {
        const harness = bindFamily(cropFamily, 'minecraft:cave_vines');
        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:moss_block');
        harness.dimension.set(plant, 'minecraft:cave_vines', { growing_plant_age: 24 });
        const below = harness.block({ x: 0, y: 0, z: 0 });
        harness.dimension.queueRandom(0.41);

        harness.neighborChanged(plant, 'down', below, { ...below, identifier: 'minecraft:stone' });
        harness.neighborChanged(plant, 'down', below);

        expect(harness.dimension.stateAt(plant, 'growing_plant_age')).toBe(24);
    });

    it('ignores side changes to cave vines and keeps them joined to the vine above', () => {
        const harness = bindFamily(cropFamily, 'minecraft:cave_vines');
        harness.dimension.set(plant, 'minecraft:cave_vines', { growing_plant_age: 0 });
        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:cave_vines_body_with_berries');

        harness.neighborChanged(plant, 'west');
        harness.neighborChanged(plant, 'up');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:cave_vines');
    });

    it('does not pop cocoa when its neighbor changes below', () => {
        const harness = bindFamily(cropFamily, 'minecraft:cocoa');
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:cocoa', { age: 0, facing_direction: 2 });

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:cocoa');
    });

    it('ignores the rooted lower face of an upper pitcher plant', () => {
        const harness = bindFamily(cropFamily, 'minecraft:pitcher_plant');
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:pitcher_plant', { upper_block_bit: true });

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:pitcher_plant');
    });

    it('harvests a ripe berry bush back to its first stage', () => {
        const harness = bindFamily(cropFamily, 'minecraft:sweet_berry_bush');
        harness.dimension.set(plant, 'minecraft:sweet_berry_bush', { growth: 3 });

        expect(harness.interact(plant)).toBe(true);
        expect(harness.dimension.drops.map((entry) => entry.drop)).toEqual([
            { identifier: 'minecraft:sweet_berries', count: 3 }
        ]);
        expect(harness.dimension.stateAt(plant, 'growth')).toBe(1);
    });

    it('keeps a berry bush on tagged vegetation support when its ground updates', () => {
        const harness = bindFamily(cropFamily, 'minecraft:sweet_berry_bush', { world: vegetationSupportWorld() });
        harness.dimension.set(ground, 'minecraft:dirt');
        harness.dimension.set(plant, 'minecraft:sweet_berry_bush', { growth: 1 });

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:sweet_berry_bush');
        expect(harness.dimension.drops).toEqual([]);
    });

    it('pops a berry bush when its support tag rejects the ground', () => {
        const harness = bindFamily(cropFamily, 'minecraft:sweet_berry_bush', { world: vegetationSupportWorld() });
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:sweet_berry_bush', { growth: 1 });

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });
});

describe('saplingFamily', () => {
    it("ages on a one-in-seven roll and then grows a tree on another, as Java's randomTick does", () => {
        const harness = bindFamily(saplingFamily, 'minecraft:oak_sapling');
        harness.dimension.set(ground, 'minecraft:dirt');
        harness.dimension.set(plant, 'minecraft:oak_sapling', { age_bit: false });

        harness.dimension.queueRandom(0.5);
        harness.randomTick(plant);
        expect(harness.dimension.stateAt(plant, 'age_bit')).toBe(false);

        harness.dimension.queueRandom(0.01);
        harness.randomTick(plant);

        expect(harness.dimension.stateAt(plant, 'age_bit')).toBe(true);
        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:oak_sapling');

        harness.dimension.queueRandom(0.01);
        harness.randomTick(plant);

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:oak_log');
        expect(harness.dimension.identifierAt({ x: 0, y: TREE_TRUNK_HEIGHT, z: 0 })).toBe('minecraft:oak_log');
        expect(harness.dimension.identifierAt({ x: 1, y: TREE_TRUNK_HEIGHT, z: 1 })).toBe('minecraft:oak_leaves');
    });

    it('takes bone meal on a 45 percent roll and spends it on a failed one too', () => {
        const harness = bindFamily(saplingFamily, 'minecraft:oak_sapling');
        harness.dimension.set(ground, 'minecraft:dirt');
        harness.dimension.set(plant, 'minecraft:oak_sapling', { age_bit: false });

        harness.dimension.queueRandom(0.9);
        expect(harness.boneMeal(plant)).toBe(true);
        expect(harness.dimension.stateAt(plant, 'age_bit')).toBe(false);

        harness.dimension.queueRandom(0.2);
        expect(harness.boneMeal(plant)).toBe(true);
        expect(harness.dimension.stateAt(plant, 'age_bit')).toBe(true);
    });

    it('grows a bamboo sapling into bamboo with a shoot above it, never into a tree', () => {
        const harness = bindFamily(saplingFamily, 'minecraft:bamboo_sapling');
        harness.dimension.set(ground, 'minecraft:dirt');
        harness.dimension.set(plant, 'minecraft:bamboo_sapling', { age_bit: false });
        harness.dimension.setLight({ x: 0, y: 2, z: 0 }, 15);

        harness.dimension.queueRandom(0.5);
        harness.randomTick(plant);
        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:bamboo_sapling');

        harness.dimension.queueRandom(0.2);
        harness.randomTick(plant);

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:bamboo');
        expect(harness.dimension.identifierAt({ x: 0, y: 2, z: 0 })).toBe('minecraft:bamboo');
        expect(harness.dimension.stateAt({ x: 0, y: 2, z: 0 }, 'bamboo_leaf_size')).toBe('small_leaves');
    });

    it('takes bone meal on a bamboo sapling only with air above it', () => {
        const harness = bindFamily(saplingFamily, 'minecraft:bamboo_sapling');
        harness.dimension.set(ground, 'minecraft:dirt');
        harness.dimension.set(plant, 'minecraft:bamboo_sapling', { age_bit: false });
        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:stone');

        expect(harness.boneMeal(plant)).toBeUndefined();

        harness.dimension.set({ x: 0, y: 2, z: 0 }, AIR);
        expect(harness.boneMeal(plant)).toBe(true);
        expect(harness.dimension.identifierAt({ x: 0, y: 2, z: 0 })).toBe('minecraft:bamboo');
    });

    it('does not grow in the dark', () => {
        const harness = bindFamily(saplingFamily, 'minecraft:oak_sapling');
        harness.dimension.set(ground, 'minecraft:dirt');
        harness.dimension.set(plant, 'minecraft:oak_sapling', { age_bit: true });
        harness.dimension.setLight({ x: 0, y: 2, z: 0 }, 4);

        harness.randomTick(plant);

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:oak_sapling');
    });

    it('pops off a block that is not soil', () => {
        const harness = bindFamily(saplingFamily, 'minecraft:oak_sapling');
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:oak_sapling', { age_bit: false });

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('keeps a sapling when an unrelated side block changes', () => {
        const harness = bindFamily(saplingFamily, 'minecraft:oak_sapling');
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:oak_sapling', { age_bit: false });

        harness.neighborChanged(plant, 'east');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:oak_sapling');
    });

    it('keeps a propagule on its tagged mangrove support when the ground updates', () => {
        const harness = bindFamily(saplingFamily, 'minecraft:mangrove_propagule', {
            world: vegetationSupportWorld()
        });
        harness.dimension.set(ground, 'minecraft:muddy_mangrove_roots');
        harness.dimension.set(plant, 'minecraft:mangrove_propagule');

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:mangrove_propagule');
        expect(harness.dimension.drops).toEqual([]);
    });

    it('grows a planted propagule into a mangrove in the light', () => {
        const harness = bindFamily(saplingFamily, 'minecraft:mangrove_propagule');
        harness.dimension.set(ground, 'minecraft:mud');
        harness.dimension.set(plant, 'minecraft:mangrove_propagule', { propagule_stage: 0, hanging: false });
        harness.dimension.setLight({ x: 0, y: 2, z: 0 }, 15);
        harness.dimension.queueRandom(0);

        harness.randomTick(plant);

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:mangrove_log');
    });

    it('grows no tree through a block in the way of its trunk, and leaves both as they were', () => {
        const harness = bindFamily(saplingFamily, 'minecraft:mangrove_propagule');
        const glass = { x: 0, y: 3, z: 0 };
        harness.dimension.set(ground, 'minecraft:mud');
        harness.dimension.set(plant, 'minecraft:mangrove_propagule', { propagule_stage: 0, hanging: false });
        harness.dimension.set(glass, 'minecraft:glass');
        harness.dimension.setLight({ x: 0, y: 2, z: 0 }, 15);
        harness.dimension.queueRandom(0);

        harness.randomTick(plant);

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:mangrove_propagule');
        expect(harness.dimension.identifierAt(glass)).toBe('minecraft:glass');
    });

    it('ages a hanging propagule on every random tick, in the dark too, and grows no tree from it', () => {
        const harness = bindFamily(saplingFamily, 'minecraft:mangrove_propagule');
        harness.dimension.set(plant, 'minecraft:mangrove_propagule', { propagule_stage: 3, hanging: true });

        harness.randomTick(plant);
        harness.randomTick(plant);

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:mangrove_propagule');
        expect(harness.dimension.stateAt(plant, 'propagule_stage')).toBe(4);
    });
});

describe('leavesFamily', () => {
    it('keeps leaves within six blocks of a log and decays the seventh', () => {
        const harness = bindFamily(leavesFamily, 'minecraft:oak_leaves');
        harness.dimension.fill({ x: 0, y: 0, z: 0 }, { x: 6, y: 0, z: 0 }, 'minecraft:oak_leaves', {
            persistent_bit: false,
            update_bit: false
        });
        harness.dimension.set({ x: 7, y: 0, z: 0 }, 'minecraft:oak_log');

        harness.dimension.queueRandom(0.9);
        harness.randomTick({ x: 1, y: 0, z: 0 });

        expect(harness.dimension.identifierAt({ x: 1, y: 0, z: 0 })).toBe('minecraft:oak_leaves');

        harness.dimension.queueRandom(0.9);
        harness.randomTick({ x: 0, y: 0, z: 0 });

        expect(harness.dimension.identifierAt({ x: 0, y: 0, z: 0 })).toBe(AIR);
    });

    it('drops nothing from a canopy Java built, however many random ticks it gets', () => {
        // The reported flood: thousands of items appearing as new chunks started ticking.
        // A radius-4 rule condemned 59 of the 1173 leaves in one generated chunk where
        // Java's condemns 4, and every condemned leaf is a break with a chance of a drop.
        // This is the shape that broke, a canopy whose outer leaves are five and six steps
        // from the trunk, random-ticked until every position has had a turn.
        const harness = bindFamily(leavesFamily, 'minecraft:oak_leaves');
        const canopy: { x: number; y: number; z: number }[] = [];

        for (let y = 0; y <= 2; y += 1) {
            const reach = 3 - y;
            for (let x = -reach; x <= reach; x += 1) {
                for (let z = -reach; z <= reach; z += 1) {
                    if (x === 0 && z === 0 && y < 2) continue;
                    canopy.push({ x, y, z });
                }
            }
        }

        for (const position of canopy) {
            harness.dimension.set(position, 'minecraft:oak_leaves', { persistent_bit: false, update_bit: false });
        }
        harness.dimension.fill({ x: 0, y: -4, z: 0 }, { x: 0, y: 1, z: 0 }, 'minecraft:oak_log');

        for (const position of canopy) {
            harness.dimension.queueRandom(0);
            harness.randomTick(position);
        }

        expect(harness.dimension.drops).toEqual([]);
        expect(canopy.filter((position) => harness.dimension.identifierAt(position) === AIR)).toEqual([]);
    });

    it('never decays a placed leaf block', () => {
        const harness = bindFamily(leavesFamily, 'minecraft:oak_leaves');
        harness.dimension.set(plant, 'minecraft:oak_leaves', { persistent_bit: true, update_bit: false });

        harness.randomTick(plant);

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:oak_leaves');
    });

    it("decays through the world's own destruction, so its loot table decides the sapling, sticks and apple", () => {
        const harness = bindFamily(leavesFamily, 'minecraft:birch_leaves');
        harness.dimension.set(plant, 'minecraft:birch_leaves', { persistent_bit: false, update_bit: false });
        const destroyed: (typeof plant)[] = [];
        Object.assign(harness.dimension, {
            destroyBlock: (position: typeof plant) => {
                destroyed.push(position);
                harness.dimension.set(position, AIR);
                return true;
            }
        });

        harness.randomTick(plant);

        expect(destroyed).toEqual([plant]);
        expect(harness.dimension.drops).toEqual([]);
    });

    it('comes away whole to shears or silk touch and shreds otherwise', () => {
        const harness = bindFamily(leavesFamily, 'minecraft:oak_leaves');
        harness.dimension.set(plant, 'minecraft:oak_leaves', { persistent_bit: true, update_bit: false });

        harness.breakBlock(plant, { itemStack: heldItem('minecraft:shears') });

        expect(harness.dimension.drops.map((entry) => entry.drop)).toEqual([
            { identifier: 'minecraft:oak_leaves', count: 1 }
        ]);

        harness.dimension.set(plant, 'minecraft:oak_leaves', { persistent_bit: true, update_bit: false });
        harness.breakBlock(plant, { itemStack: silkTouchTool('minecraft:iron_hoe') });

        expect(harness.dimension.drops).toHaveLength(2);

        harness.dimension.set(plant, 'minecraft:oak_leaves', { persistent_bit: true, update_bit: false });
        harness.breakBlock(plant);

        expect(harness.dimension.drops).toHaveLength(2);
        expect(harness.dimension.particles.at(-1)?.name).toBe('minecraft:leaf_particle');
    });

    it('writes nothing when a neighbor changes', () => {
        // The decay check reads the canopy fresh on every random tick, so a neighbor
        // change has nothing to record. Writing update_bit here used to cost two block
        // writes per leaf per tick forever: clearing it notified the six neighbors, each
        // un-flagged leaf flagged itself again, and the canopy never settled. A 125-leaf
        // slab churned 248 writes a tick, each one a packet, a light update, seven
        // scheduled physics positions and six more notifications.
        const harness = bindFamily(leavesFamily, 'minecraft:oak_leaves');
        harness.dimension.set(plant, 'minecraft:oak_leaves', { persistent_bit: false, update_bit: false });

        harness.neighborChanged(plant, 'north');

        expect(harness.dimension.stateAt(plant, 'update_bit')).toBe(false);
        expect(harness.dimension.scheduled).toEqual([]);
    });
});

describe('cropFamily: bone meal', () => {
    it("grows wheat two to five stages, as Java's CropBlock does, and refuses a grown crop", () => {
        const harness = bindFamily(cropFamily, 'minecraft:wheat');
        const at = { x: 0, y: 1, z: 0 };
        harness.dimension.set(at, 'minecraft:wheat', { growth: 0 });

        // Mth.nextInt(random, 2, 5) at 0.99 is 5.
        harness.dimension.queueRandom(0.99);
        expect(harness.boneMeal(at)).toBe(true);
        expect(harness.dimension.stateAt(at, 'growth')).toBe(5);

        harness.dimension.queueRandom(0);
        expect(harness.boneMeal(at)).toBe(true);
        expect(harness.dimension.stateAt(at, 'growth')).toBe(7);

        expect(harness.boneMeal(at)).toBeUndefined();
    });

    it('grows a cave vine its berries once', () => {
        const harness = bindFamily(cropFamily, 'minecraft:cave_vines');
        const at = { x: 0, y: 1, z: 0 };
        harness.dimension.set(at, 'minecraft:cave_vines', { growing_plant_age: 0 });

        expect(harness.boneMeal(at)).toBe(true);
        expect(harness.dimension.identifierAt(at)).toBe('minecraft:cave_vines_head_with_berries');
        expect(harness.boneMeal(at)).toBeUndefined();
    });
});

describe('cropFamily: cocoa', () => {
    it('stays on a jungle log in front of it and pops when the log goes', () => {
        const harness = bindFamily(cropFamily, 'minecraft:cocoa');
        const pod = { x: 0, y: 1, z: 0 };
        // Direction 2 faces north, toward the log it grows on.
        harness.dimension.set({ x: 0, y: 1, z: -1 }, 'minecraft:jungle_log');
        harness.dimension.set(pod, 'minecraft:cocoa', { direction: 2, age: 0 });

        harness.neighborChanged(pod, 'north');
        expect(harness.dimension.identifierAt(pod)).toBe('minecraft:cocoa');

        harness.dimension.set({ x: 0, y: 1, z: -1 }, 'minecraft:air');
        harness.neighborChanged(pod, 'north');
        expect(harness.dimension.identifierAt(pod)).toBe('minecraft:air');
    });
});

describe('floraFamily: frogspawn', () => {
    it("hatches two to five tadpoles into the water under it on its scheduled tick, as Java's FrogspawnBlock does", () => {
        const harness = bindFamily(floraFamily, 'minecraft:frog_spawn');
        harness.dimension.set(ground, 'minecraft:water');
        harness.dimension.set(plant, 'minecraft:frog_spawn');
        harness.dimension.queueRandom(0);
        harness.place(plant);
        expect(harness.dimension.scheduled.at(-1)?.delay).toBe(3600);

        // The last of the count's range, then the offsets of each tadpole.
        harness.dimension.queueRandom(0.99, ...Array.from({ length: 10 }, () => 0.5));
        harness.tick(plant);

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
        const tadpoles = harness.dimension.entities.filter((entity) => entity.identifier === 'minecraft:tadpole');
        expect(tadpoles).toHaveLength(5);
        expect(tadpoles[0]?.position).toEqual({ x: 0.5, y: 0.5, z: 0.5 });
    });
});

describe('floraFamily', () => {
    it("keeps a lily pad on water and pops it off anything else, as Java's WaterlilyBlock does", () => {
        const harness = bindFamily(floraFamily, 'minecraft:waterlily');
        const pad = { x: 0, y: 2, z: 0 };
        harness.dimension.set({ x: 0, y: 1, z: 0 }, 'minecraft:water');
        harness.dimension.set(pad, 'minecraft:waterlily');

        harness.neighborChanged(pad, 'down');
        expect(harness.dimension.identifierAt(pad)).toBe('minecraft:waterlily');

        harness.dimension.set({ x: 0, y: 1, z: 0 }, 'minecraft:stone');
        harness.neighborChanged(pad, 'down');
        expect(harness.dimension.identifierAt(pad)).toBe('minecraft:air');
    });

    it('pops off stone and stays on dirt', () => {
        const harness = bindFamily(floraFamily, 'minecraft:poppy');
        harness.dimension.set(ground, 'minecraft:dirt');
        harness.dimension.set(plant, 'minecraft:poppy');

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:poppy');

        harness.dimension.set(ground, 'minecraft:stone');
        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('keeps a mushroom on stone in the dark and pops it in daylight', () => {
        const harness = bindFamily(floraFamily, 'minecraft:brown_mushroom');
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:brown_mushroom');
        harness.dimension.setLight(plant, 12);

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:brown_mushroom');

        harness.dimension.setLight(plant, 13);
        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it("holds a mushroom up by the ground alone, in any light, from 26.4's center support on", () => {
        const harness = bindFamily(floraFamily, 'minecraft:brown_mushroom');
        harness.dimension.runsJavaDataVersion = SINCE_MUSHROOM_CENTER_SUPPORT;
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:brown_mushroom');
        harness.dimension.setLight(plant, 15);

        harness.neighborChanged(plant, 'down');

        // 26.3 pops this one, as the daylight test above shows; 26.4 keeps it.
        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:brown_mushroom');

        harness.dimension.set(ground, 'minecraft:glass');
        harness.neighborChanged(plant, 'down');

        // Glass holds a center up, so dampening no longer matters either.
        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:brown_mushroom');

        harness.dimension.set(ground, AIR);
        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('keeps a mushroom on mycelium in daylight', () => {
        const harness = bindFamily(floraFamily, 'minecraft:red_mushroom');
        harness.dimension.set(ground, 'minecraft:mycelium');
        harness.dimension.set(plant, 'minecraft:red_mushroom');

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:red_mushroom');
    });

    it('pops a mushroom in the dark from a block light passes through', () => {
        const harness = bindFamily(floraFamily, 'minecraft:brown_mushroom');
        harness.dimension.defineLightDampening('minecraft:glass', 0);
        harness.dimension.set(ground, 'minecraft:glass');
        harness.dimension.set(plant, 'minecraft:brown_mushroom');
        harness.dimension.setLight(plant, 0);

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('keeps a dead bush on sand when a nearby block changes', () => {
        const harness = bindFamily(floraFamily, 'minecraft:deadbush');
        harness.dimension.set(ground, 'minecraft:sand');
        harness.dimension.set(plant, 'minecraft:deadbush');

        harness.neighborChanged(plant, 'north');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:deadbush');
        expect(harness.dimension.drops).toEqual([]);
    });

    it('keeps a dead bush when its tagged sand support updates', () => {
        const harness = bindFamily(floraFamily, 'minecraft:deadbush', { world: vegetationSupportWorld() });
        harness.dimension.set(ground, 'minecraft:sand');
        harness.dimension.set(plant, 'minecraft:deadbush');

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:deadbush');
        expect(harness.dimension.drops).toEqual([]);
    });

    it.each([
        ['cactus', 'sand'],
        ['sugar_cane', 'sand'],
        ['lily_pad', 'water'],
        ['azalea', 'rooted_dirt'],
        ['wither_rose', 'netherrack']
    ])('keeps %s on its tagged %s support when the ground updates', (name, support) => {
        const harness = bindFamily(floraFamily, `minecraft:${name}`, { world: vegetationSupportWorld() });
        harness.dimension.set(ground, `minecraft:${support}`);
        harness.dimension.set(plant, `minecraft:${name}`);

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(`minecraft:${name}`);
        expect(harness.dimension.drops).toEqual([]);
    });

    it.each([
        { name: 'deadbush', support: 'red_sand', family: floraFamily },
        { name: 'deadbush', support: 'orange_terracotta', family: floraFamily },
        { name: 'cactus', support: 'sand', family: floraFamily },
        { name: 'sugar_cane', support: 'sand', family: floraFamily },
        { name: 'lily_pad', support: 'water', family: floraFamily },
        { name: 'azalea', support: 'rooted_dirt', family: floraFamily },
        { name: 'mangrove_propagule', support: 'muddy_mangrove_roots', family: saplingFamily },
        { name: 'wither_rose', support: 'netherrack', family: floraFamily }
    ])('keeps $name on $support without a block-tag API', ({ name, support, family }) => {
        const harness = bindFamily(family, `minecraft:${name}`);
        harness.dimension.set(ground, `minecraft:${support}`);
        harness.dimension.set(plant, `minecraft:${name}`);

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(`minecraft:${name}`);
    });

    it('pops a dead bush from glazed terracotta', () => {
        const harness = bindFamily(floraFamily, 'minecraft:deadbush');
        harness.dimension.set(ground, 'minecraft:orange_glazed_terracotta');
        harness.dimension.set(plant, 'minecraft:deadbush');

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('pops a plant when its support position cannot be read', () => {
        const harness = bindFamily(floraFamily, 'minecraft:deadbush', { world: new MissingGroundWorld() });
        harness.dimension.set(plant, 'minecraft:deadbush');

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('takes the upper half of a tall plant with the lower one', () => {
        const harness = bindFamily(floraFamily, 'minecraft:tall_grass');
        harness.dimension.set(ground, 'minecraft:dirt');
        harness.dimension.set(plant, 'minecraft:tall_grass', { upper_block_bit: true });

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('keeps the upper half when a side neighbor changes', () => {
        const harness = bindFamily(floraFamily, 'minecraft:tall_grass');
        harness.dimension.set(ground, 'minecraft:tall_grass', { upper_block_bit: false });
        harness.dimension.set(plant, 'minecraft:tall_grass', { upper_block_bit: true });

        harness.neighborChanged(plant, 'east');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:tall_grass');
    });

    it('keeps the lower half joined to its upper half', () => {
        const harness = bindFamily(floraFamily, 'minecraft:tall_grass');
        harness.dimension.set(ground, 'minecraft:dirt');
        harness.dimension.set(plant, 'minecraft:tall_grass', { upper_block_bit: false });
        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:tall_grass', { upper_block_bit: true });

        harness.neighborChanged(plant, 'up');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:tall_grass');
    });

    it('pops the lower half when its ground loses support', () => {
        const harness = bindFamily(floraFamily, 'minecraft:tall_grass');
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:tall_grass', { upper_block_bit: false });
        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:tall_grass', { upper_block_bit: true });

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('pops wildflowers when their support is outside the vegetation fallback', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:wildflowers');
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:wildflowers');

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('pops leaf litter when its supporting top face goes', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:leaf_litter');
        harness.dimension.set(plant, 'minecraft:leaf_litter');

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });
});

describe('bambooFamily', () => {
    it('pops a dead coral fan without the wall behind it, and keeps one that has it', () => {
        const harness = bindFamily(bambooFamily, 'minecraft:dead_brain_coral_wall_fan');
        const fan = { x: 0, y: 1, z: 0 };
        // Facing north (2), the fan hangs on the block to its south.
        harness.dimension.set({ x: 0, y: 1, z: 1 }, 'minecraft:stone');
        harness.dimension.set(fan, 'minecraft:dead_brain_coral_wall_fan', { coral_direction: 2 });

        harness.neighborChanged(fan, 'south');
        expect(harness.dimension.identifierAt(fan)).toBe('minecraft:dead_brain_coral_wall_fan');

        harness.dimension.set({ x: 0, y: 1, z: 1 }, 'minecraft:air');
        harness.neighborChanged(fan, 'south');
        expect(harness.dimension.identifierAt(fan)).toBe('minecraft:air');
    });

    it('breaks either half of tall seagrass whose other half is gone', () => {
        const harness = bindFamily(bambooFamily, 'minecraft:seagrass');
        const top = { ...plant, y: plant.y + 1 };
        harness.dimension.set({ ...plant, y: plant.y - 1 }, 'minecraft:sand');
        harness.dimension.set(plant, 'minecraft:seagrass', { sea_grass_type: 'double_bot' });
        harness.dimension.set(top, 'minecraft:seagrass', { sea_grass_type: 'double_top' });

        harness.neighborChanged(plant, 'up');
        harness.neighborChanged(top, 'down');
        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:seagrass');
        expect(harness.dimension.identifierAt(top)).toBe('minecraft:seagrass');

        harness.dimension.set(top, 'minecraft:water', { liquid_depth: 0 });
        harness.neighborChanged(plant, 'up');
        expect(harness.dimension.identifierAt(plant)).not.toBe('minecraft:seagrass');
    });

    it('breaks kelp a tick after it loses its ground, and never holds it on magma', () => {
        const harness = bindFamily(bambooFamily, 'minecraft:kelp');
        const ground = { x: 0, y: 0, z: 0 };
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:kelp', { kelp_age: 0 });
        harness.neighborChanged(plant, 'down');
        expect(harness.dimension.scheduled).toEqual([]);

        harness.dimension.set(ground, 'minecraft:magma');
        harness.neighborChanged(plant, 'down');
        expect(harness.dimension.scheduled).toEqual([{ position: plant, delay: 1 }]);
        harness.tick(plant);
        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it("grows a kelp head up into water at Java's chance and leaves its body alone", () => {
        const harness = bindFamily(bambooFamily, 'minecraft:kelp');
        harness.dimension.set({ x: 0, y: 0, z: 0 }, 'minecraft:kelp', { kelp_age: 2 });
        harness.dimension.set(plant, 'minecraft:kelp', { kelp_age: 3 });
        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:water', { liquid_depth: 0 });
        harness.dimension.queueRandom(0.1, 0.1);

        harness.randomTick({ x: 0, y: 0, z: 0 });
        harness.randomTick(plant);

        expect(harness.dimension.stateAt({ x: 0, y: 0, z: 0 }, 'kelp_age')).toBe(2);
        expect(harness.dimension.identifierAt({ x: 0, y: 2, z: 0 })).toBe('minecraft:kelp');
        expect(harness.dimension.stateAt({ x: 0, y: 2, z: 0 }, 'kelp_age')).toBe(4);
        // The grown head keeps its water, or the client draws an air pocket around it (#3891).
        expect(harness.dimension.getLiquid({ x: 0, y: 2, z: 0 })?.identifier).toBe('minecraft:water');
    });

    it('grows a stalk up to its limit', () => {
        const harness = bindFamily(bambooFamily, 'minecraft:reeds');
        harness.dimension.set(ground, 'minecraft:sand');
        harness.dimension.set(plant, 'minecraft:reeds', { age: 0 });
        harness.dimension.queueRandom(0.01);

        harness.randomTick(plant);

        expect(harness.dimension.identifierAt({ x: 0, y: 2, z: 0 })).toBe('minecraft:reeds');
    });

    it('writes the bamboo growth counter without adding an unsupported state', () => {
        const harness = bindFamily(bambooFamily, 'minecraft:bamboo');
        const states = {
            age_bit: 0,
            bamboo_leaf_size: 'large_leaves',
            bamboo_stalk_thickness: 'thick'
        };
        const above = { x: 0, y: 2, z: 0 };
        harness.dimension.set(plant, 'minecraft:bamboo', states);
        harness.dimension.queueRandom(0.01);

        harness.randomTick(plant);

        expect(harness.dimension.identifierAt(above)).toBe('minecraft:bamboo');
        expect(harness.dimension.block(above).states).toEqual(states);
        expect(harness.dimension.block(above).states.age).toBeUndefined();
    });

    it('takes every block above it when it breaks', () => {
        const harness = bindFamily(bambooFamily, 'minecraft:bamboo');
        harness.dimension.fill({ x: 0, y: 1, z: 0 }, { x: 0, y: 4, z: 0 }, 'minecraft:bamboo', { age_bit: false });

        harness.breakBlock(plant);

        expect(harness.dimension.identifierAt({ x: 0, y: 4, z: 0 })).toBe(AIR);
        expect(harness.dimension.drops).toHaveLength(4);
    });

    it('keeps a stalk rooted on gravel, which the bamboo support tag allows', () => {
        const harness = bindFamily(bambooFamily, 'minecraft:bamboo', { world: bambooSupportWorld() });
        harness.dimension.set(ground, 'minecraft:gravel');
        harness.dimension.set(plant, 'minecraft:bamboo');

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:bamboo');
        expect(harness.dimension.drops).toEqual([]);
    });

    it('keeps soil support when the host cannot query Java block tags', () => {
        const harness = bindFamily(bambooFamily, 'minecraft:bamboo');
        harness.dimension.set(ground, 'minecraft:dirt');
        harness.dimension.set(plant, 'minecraft:bamboo');

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:bamboo');
        expect(harness.dimension.drops).toEqual([]);
    });

    it('pops a stalk whose ground is outside the bamboo support tag', () => {
        const harness = bindFamily(bambooFamily, 'minecraft:bamboo', { world: bambooSupportWorld() });
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:bamboo');

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
        expect(harness.dimension.drops).toHaveLength(1);
    });

    it('keeps a stalk when an unrelated side block changes', () => {
        const harness = bindFamily(bambooFamily, 'minecraft:bamboo');
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:bamboo');

        harness.neighborChanged(plant, 'north');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:bamboo');
    });

    it("gives coral out of water 60 to 99 ticks whichever neighbor changed, as Java's CoralBlock does", () => {
        const harness = bindFamily(bambooFamily, 'minecraft:brain_coral');
        harness.dimension.set(plant, 'minecraft:brain_coral');
        harness.dimension.queueRandom(0.99);

        harness.neighborChanged(plant, 'west');

        expect(harness.dimension.scheduled).toEqual([{ position: plant, delay: 99 }]);
    });

    it('spares coral with water on any side, and coral that found water before its tick', () => {
        const wet = bindFamily(bambooFamily, 'minecraft:brain_coral');
        wet.dimension.set(plant, 'minecraft:brain_coral');
        wet.dimension.set({ x: 1, y: 1, z: 0 }, 'minecraft:water');
        wet.neighborChanged(plant, 'east');
        expect(wet.dimension.scheduled).toEqual([]);

        wet.tick(plant);
        expect(wet.dimension.identifierAt(plant)).toBe('minecraft:brain_coral');

        const dry = bindFamily(bambooFamily, 'minecraft:brain_coral');
        dry.dimension.set(plant, 'minecraft:brain_coral');
        dry.tick(plant);
        expect(dry.dimension.identifierAt(plant)).toBe('minecraft:dead_brain_coral');
    });
});

describe('climbingFamily: nether vines', () => {
    it("grows twisting vines up and weeping vines down into air at Java's chance, one year older", () => {
        const twisting = bindFamily(climbingFamily, 'minecraft:twisting_vines');
        twisting.dimension.set(plant, 'minecraft:twisting_vines', { twisting_vines_age: 0 });
        twisting.dimension.queueRandom(0.05);
        twisting.randomTick(plant);
        expect(twisting.dimension.identifierAt({ x: 0, y: 2, z: 0 })).toBe('minecraft:twisting_vines');
        expect(twisting.dimension.stateAt({ x: 0, y: 2, z: 0 }, 'twisting_vines_age')).toBe(1);

        const weeping = bindFamily(climbingFamily, 'minecraft:weeping_vines');
        weeping.dimension.set(plant, 'minecraft:weeping_vines', { weeping_vines_age: 4 });
        weeping.dimension.queueRandom(0.05);
        weeping.randomTick(plant);
        expect(weeping.dimension.identifierAt(ground)).toBe('minecraft:weeping_vines');
        expect(weeping.dimension.stateAt(ground, 'weeping_vines_age')).toBe(5);
    });

    it('leaves a vine as it is on a roll above the chance, or once it is 25 years old', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:twisting_vines');
        harness.dimension.set(plant, 'minecraft:twisting_vines', { twisting_vines_age: 0 });
        harness.dimension.queueRandom(0.1);
        harness.randomTick(plant);
        expect(harness.dimension.identifierAt({ x: 0, y: 2, z: 0 })).toBe(AIR);

        harness.dimension.set(plant, 'minecraft:twisting_vines', { twisting_vines_age: 25 });
        harness.dimension.queueRandom(0);
        harness.randomTick(plant);
        expect(harness.dimension.identifierAt({ x: 0, y: 2, z: 0 })).toBe(AIR);
    });

    it('pops a twisting vine without a block below it and a weeping vine without one above, a tick later', () => {
        const twisting = bindFamily(climbingFamily, 'minecraft:twisting_vines');
        twisting.dimension.set(plant, 'minecraft:twisting_vines', { twisting_vines_age: 0 });
        twisting.neighborChanged(plant, 'down');
        expect(twisting.dimension.identifierAt(plant)).toBe('minecraft:twisting_vines');
        expect(twisting.dimension.scheduled).toEqual([{ position: plant, delay: 1 }]);
        twisting.tick(plant);
        expect(twisting.dimension.identifierAt(plant)).toBe(AIR);

        const weeping = bindFamily(climbingFamily, 'minecraft:weeping_vines');
        weeping.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:netherrack');
        weeping.dimension.set(plant, 'minecraft:weeping_vines', { weeping_vines_age: 0 });
        weeping.neighborChanged(plant, 'down');
        expect(weeping.dimension.identifierAt(plant)).toBe('minecraft:weeping_vines');
        weeping.dimension.set({ x: 0, y: 2, z: 0 }, AIR);
        weeping.neighborChanged(plant, 'up');
        weeping.tick(plant);
        expect(weeping.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('keeps a vine whose support came back before its tick', () => {
        const weeping = bindFamily(climbingFamily, 'minecraft:weeping_vines');
        weeping.dimension.set(plant, 'minecraft:weeping_vines', { weeping_vines_age: 0 });
        weeping.neighborChanged(plant, 'up');
        weeping.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:netherrack');
        weeping.tick(plant);
        expect(weeping.dimension.identifierAt(plant)).toBe('minecraft:weeping_vines');
    });
});

describe('climbingFamily', () => {
    it('keeps a vine attached to a tree when a nearby block changes', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:vine');
        const tree = { x: 1, y: 1, z: 0 };
        harness.dimension.set(plant, 'minecraft:vine', { vine_direction_bits: 8 });
        harness.dimension.set(tree, 'minecraft:jungle_log');

        harness.neighborChanged(plant, 'west');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:vine');
        expect(harness.dimension.drops).toEqual([]);
    });

    it('pops a vine when its last attached face loses support', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:vine');
        const support = { x: 1, y: 1, z: 0 };
        harness.dimension.set(plant, 'minecraft:vine', { vine_direction_bits: 8 });
        harness.dimension.set(support, 'minecraft:jungle_log');
        harness.dimension.set(support, AIR);

        harness.neighborChanged(plant, 'east');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('keeps a vine when one of two attached faces loses support', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:vine');
        const east = { x: 1, y: 1, z: 0 };
        const west = { x: -1, y: 1, z: 0 };
        harness.dimension.set(plant, 'minecraft:vine', { vine_direction_bits: 10 });
        harness.dimension.set(east, 'minecraft:jungle_log');
        harness.dimension.set(west, 'minecraft:jungle_log');
        harness.dimension.set(east, AIR);

        harness.neighborChanged(plant, 'east');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:vine');
    });

    it('keeps lichen on a side attachment when a different face changes', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:glow_lichen');
        harness.dimension.set(plant, 'minecraft:glow_lichen', { multi_face_direction_bits: 32 });
        harness.dimension.set({ x: 1, y: 1, z: 0 }, 'minecraft:jungle_log');

        harness.neighborChanged(plant, 'west');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:glow_lichen');
        expect(harness.dimension.drops).toEqual([]);
    });

    it("takes off only the face that lost its support, as Java's MultifaceBlock.updateShape does", () => {
        const harness = bindFamily(climbingFamily, 'minecraft:glow_lichen');
        const west = { x: -1, y: 1, z: 0 };
        // East is 32 and west 8 in Bedrock's direction order; nothing stands to the east.
        harness.dimension.set(plant, 'minecraft:glow_lichen', { multi_face_direction_bits: 40 });
        harness.dimension.set(west, 'minecraft:jungle_log');

        harness.neighborChanged(plant, 'east');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:glow_lichen');
        expect(harness.dimension.stateAt(plant, 'multi_face_direction_bits')).toBe(8);
    });

    it('pops lichen when its last attached face loses support', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:glow_lichen');
        const east = { x: 1, y: 1, z: 0 };
        harness.dimension.set(plant, 'minecraft:glow_lichen', { multi_face_direction_bits: 32 });
        harness.dimension.set(east, AIR);

        harness.neighborChanged(plant, 'east');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('checks the ground face for wildflowers', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:wildflowers');
        harness.dimension.set(ground, 'minecraft:dirt');
        harness.dimension.set(plant, 'minecraft:wildflowers');

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:wildflowers');
    });

    it('keeps leaf litter on a sturdy top face', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:leaf_litter');
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:leaf_litter');

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:leaf_litter');
    });

    it('keeps a vertical chain when its upper support remains', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:chain');
        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:chain', { pillar_axis: 'y' });

        harness.neighborChanged(plant, 'up');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:chain');
    });

    it('pops a vertical chain when its last support goes', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:chain');
        harness.dimension.set(plant, 'minecraft:chain', { pillar_axis: 'y' });

        harness.neighborChanged(plant, 'down');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('ignores side changes to hanging roots and pops them when the ceiling goes', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:hanging_roots');
        const ceiling = { x: 0, y: 2, z: 0 };
        harness.dimension.set(ceiling, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:hanging_roots');

        harness.neighborChanged(plant, 'east');
        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:hanging_roots');

        harness.dimension.set(ceiling, AIR);
        harness.neighborChanged(plant, 'up');
        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('keeps a hanging vine attached above through an up-face update', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:weeping_vines');
        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:weeping_vines', { weeping_vines_age: 0 });

        harness.neighborChanged(plant, 'up');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:weeping_vines');
    });

    it('gives scaffolding a stability distance from the supported block', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:scaffolding');
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:scaffolding', { stability: 7, stability_check: true });
        harness.dimension.set({ x: 1, y: 1, z: 0 }, 'minecraft:scaffolding', { stability: 7, stability_check: true });

        harness.place(plant);

        expect(harness.dimension.stateAt(plant, 'stability')).toBe(0);

        harness.neighborChanged({ x: 1, y: 1, z: 0 }, 'west');

        expect(harness.dimension.stateAt({ x: 1, y: 1, z: 0 }, 'stability')).toBe(1);
    });

    it('marks scaffolding held up only from the side as a bottom where the palette has the state', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:scaffolding');
        const side = { x: 1, y: 1, z: 0 };
        const above = { x: 0, y: 2, z: 0 };
        const start = { stability: 7, stability_check: true, bottom: false };
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:scaffolding', start);
        harness.dimension.set(side, 'minecraft:scaffolding', start);
        harness.dimension.set(above, 'minecraft:scaffolding', start);

        harness.place(plant);
        harness.neighborChanged(side, 'west');
        harness.neighborChanged(above, 'down');

        // On a sturdy face, distance 0: no bottom. Beside it, distance 1 over air: a bottom.
        // On top of scaffolding: never a bottom.
        expect(harness.dimension.stateAt(plant, 'bottom')).toBe(false);
        expect(harness.dimension.stateAt(side, 'bottom')).toBe(true);
        expect(harness.dimension.stateAt(above, 'bottom')).toBe(false);
    });

    it('writes no scaffolding bottom on a palette without the state', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:scaffolding');
        const side = { x: 1, y: 1, z: 0 };
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:scaffolding', { stability: 0, stability_check: true });
        harness.dimension.set(side, 'minecraft:scaffolding', { stability: 7, stability_check: true });

        harness.neighborChanged(side, 'west');

        expect(harness.dimension.stateAt(side, 'bottom')).toBeUndefined();
    });

    it('holds a vine back from a bare hand and gives it up to shears', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:vine');
        harness.dimension.set(plant, 'minecraft:vine', { vine_direction_bits: 1 });

        harness.breakBlock(plant);

        expect(harness.dimension.drops).toEqual([]);

        harness.dimension.set(plant, 'minecraft:vine', { vine_direction_bits: 1 });
        harness.breakBlock(plant, { itemStack: heldItem('minecraft:shears') });

        expect(harness.dimension.drops.map((entry) => entry.drop)).toEqual([
            { identifier: 'minecraft:vine', count: 1 }
        ]);
    });

    it('drops a ladder to a bare hand, because only the vines need cutting', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:ladder');
        harness.dimension.set(plant, 'minecraft:ladder', { facing_direction: 3 });

        harness.breakBlock(plant);

        expect(harness.dimension.drops.map((entry) => entry.drop.identifier)).toEqual(['minecraft:ladder']);
    });

    it('pops a ladder whose wall goes', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:ladder');
        harness.dimension.set(plant, 'minecraft:ladder', { facing_direction: 3 });

        harness.neighborChanged(plant, 'north');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('ignores changes on a ladder face away from its support', () => {
        const harness = bindFamily(climbingFamily, 'minecraft:ladder');
        harness.dimension.set({ x: 0, y: 1, z: -1 }, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:ladder', { facing_direction: 3 });

        harness.neighborChanged(plant, 'east');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:ladder');
    });
});

describe('dripleafFamily', () => {
    it('keeps a ceiling-attached spore blossom when a side block changes', () => {
        const harness = bindFamily(dripleafFamily, 'minecraft:spore_blossom');
        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:oak_leaves');
        harness.dimension.set(plant, 'minecraft:spore_blossom');

        harness.neighborChanged(plant, 'west');

        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:spore_blossom');
        expect(harness.dimension.drops).toEqual([]);
    });

    it('pops a spore blossom when its ceiling support goes', () => {
        const harness = bindFamily(dripleafFamily, 'minecraft:spore_blossom');
        const ceiling = { x: 0, y: 2, z: 0 };
        harness.dimension.set(ceiling, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:spore_blossom');
        harness.dimension.set(ceiling, AIR);

        harness.neighborChanged(plant, 'up');

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('ignores side changes to dripleaf and checks its lower support face', () => {
        const harness = bindFamily(dripleafFamily, 'minecraft:big_dripleaf');
        harness.dimension.set(plant, 'minecraft:big_dripleaf', { big_dripleaf_tilt: 'none' });

        harness.neighborChanged(plant, 'west');
        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:big_dripleaf');

        harness.neighborChanged(plant, 'down');
        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });

    it('tilts a stage per scheduled tick and then resets', () => {
        const harness = bindFamily(dripleafFamily, 'minecraft:big_dripleaf');
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(plant, 'minecraft:big_dripleaf', { big_dripleaf_tilt: 'none' });

        harness.stepOn(plant);

        expect(harness.dimension.stateAt(plant, 'big_dripleaf_tilt')).toBe('unstable');

        harness.tick(plant);
        harness.tick(plant);

        expect(harness.dimension.stateAt(plant, 'big_dripleaf_tilt')).toBe('full_tilt');

        harness.tick(plant);

        expect(harness.dimension.stateAt(plant, 'big_dripleaf_tilt')).toBe('none');
    });
});

describe('eggFamily', () => {
    it("cracks twice on sand and then hatches a baby turtle for each egg, as Java's TurtleEggBlock does", () => {
        const harness = bindFamily(eggFamily, 'minecraft:turtle_egg');
        harness.dimension.tag('minecraft:sand', 'minecraft:sand');
        harness.dimension.set(ground, 'minecraft:sand');
        harness.dimension.set(plant, 'minecraft:turtle_egg', {
            cracked_state: 'no_cracks',
            turtle_egg_count: 'two_egg'
        });
        harness.dimension.queueRandom(0, 0, 0);

        harness.randomTicks(plant, 3);

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
        expect(harness.dimension.entities.map((entity) => [entity.identifier, entity.options?.event])).toEqual([
            ['minecraft:turtle', 'minecraft:entity_born'],
            ['minecraft:turtle', 'minecraft:entity_born']
        ]);
    });

    it('stays put off sand, and moves on every tick in the hour before dawn', () => {
        const offSand = bindFamily(eggFamily, 'minecraft:turtle_egg');
        offSand.dimension.tag('minecraft:sand', 'minecraft:sand');
        offSand.dimension.set(ground, 'minecraft:dirt');
        offSand.dimension.set(plant, 'minecraft:turtle_egg', { cracked_state: 'no_cracks' });
        offSand.dimension.queueRandom(0);
        offSand.randomTick(plant);
        expect(offSand.dimension.stateAt(plant, 'cracked_state')).toBe('no_cracks');

        const dawn = bindFamily(eggFamily, 'minecraft:turtle_egg');
        dawn.dimension.tag('minecraft:sand', 'minecraft:sand');
        dawn.dimension.set(ground, 'minecraft:sand');
        dawn.dimension.set(plant, 'minecraft:turtle_egg', { cracked_state: 'no_cracks' });
        // A roll no ordinary hour passes, which the hour before dawn passes all the same.
        dawn.dimension.time = 21_500;
        dawn.dimension.queueRandom(0.99);
        dawn.randomTick(plant);
        expect(dawn.dimension.stateAt(plant, 'cracked_state')).toBe('cracked');
    });

    it("cracks a sniffer egg on scheduled ticks and hatches a baby sniffer, as Java's SnifferEggBlock does", () => {
        const harness = bindFamily(eggFamily, 'minecraft:sniffer_egg');
        harness.dimension.set(plant, 'minecraft:sniffer_egg', { cracked_state: 'no_cracks' });
        harness.dimension.queueRandom(0);
        harness.place(plant);
        // A third of a day, on ground that does not hurry it.
        expect(harness.dimension.scheduled.at(-1)?.delay).toBe(8000);

        for (let tick = 0; tick < 3; tick += 1) harness.tick(plant);

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
        expect(harness.dimension.entities.map((entity) => [entity.identifier, entity.options?.event])).toEqual([
            ['minecraft:sniffer', 'minecraft:entity_born']
        ]);
    });

    it('breaks when something lands on it', () => {
        const harness = bindFamily(eggFamily, 'minecraft:turtle_egg');
        harness.dimension.set(plant, 'minecraft:turtle_egg', { cracked_state: 'no_cracks' });
        harness.dimension.queueRandom(0);

        harness.fallOn(plant, 2);

        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });
});

describe('picking and moving', () => {
    it("picks a glow berry off a cave vine and leaves it without berries, as Java's CaveVines.use does", () => {
        const harness = bindFamily(cropFamily, 'minecraft:cave_vines_head_with_berries');
        harness.dimension.set(plant, 'minecraft:cave_vines_head_with_berries', { growing_plant_age: 0 });

        expect(harness.interact(plant)).toBe(true);
        expect(harness.dimension.drops.map((entry) => entry.drop)).toEqual([
            { identifier: 'minecraft:glow_berries', count: 1 }
        ]);
        expect(harness.dimension.identifierAt(plant)).toBe('minecraft:cave_vines');
    });

    it("moves a dragon egg to air nearby when used, as Java's DragonEggBlock.teleport does", () => {
        const harness = bindFamily(eggFamily, 'minecraft:dragon_egg');
        harness.dimension.set(plant, 'minecraft:dragon_egg');

        expect(harness.interact(plant)).toBe(true);
        expect(harness.dimension.identifierAt(plant)).toBe(AIR);
    });
});

describe('a projectile', () => {
    it("tips a big dripleaf all the way over, as Java's BigDripleafBlock.onProjectileHit does", () => {
        const harness = bindFamily(dripleafFamily, 'minecraft:big_dripleaf');
        harness.dimension.set(plant, 'minecraft:big_dripleaf', { big_dripleaf_tilt: 'none', big_dripleaf_head: true });
        harness.projectileHit(plant);
        expect(harness.dimension.stateAt(plant, 'big_dripleaf_tilt')).toBe('full_tilt');
        expect(harness.dimension.scheduled.at(-1)?.delay).toBe(100);
    });

    it('breaks a chorus flower when it may break blocks', () => {
        const kept = bindFamily(bambooFamily, 'minecraft:chorus_flower');
        kept.dimension.set(plant, 'minecraft:chorus_flower', { age: 0 });
        kept.projectileHit(plant, { mayBreak: false });
        expect(kept.dimension.identifierAt(plant)).toBe('minecraft:chorus_flower');

        const broken = bindFamily(bambooFamily, 'minecraft:chorus_flower');
        broken.dimension.set(plant, 'minecraft:chorus_flower', { age: 0 });
        broken.projectileHit(plant);
        expect(broken.dimension.identifierAt(plant)).toBe(AIR);
    });
});

describe('wall and soil support', () => {
    const at = { x: 0, y: 1, z: 0 };

    it('holds a shelf mushroom by the wall behind it, not the ground', () => {
        const harness = bindFamily(floraFamily, 'minecraft:shelf_mushroom');
        const wall = { x: 0, y: 1, z: 1 };
        harness.dimension.set(wall, 'minecraft:oak_log');
        harness.dimension.set(at, 'minecraft:shelf_mushroom', { 'minecraft:cardinal_direction': 'north', growth: 0 });

        harness.neighborChanged(at, 'down');
        expect(harness.dimension.identifierAt(at)).toBe('minecraft:shelf_mushroom');

        harness.dimension.set(wall, AIR);
        harness.neighborChanged(at, 'south');
        expect(harness.dimension.identifierAt(at)).toBe(AIR);
    });

    it("breaks a big dripleaf on a block outside Java's supports_big_dripleaf tag", () => {
        const harness = bindFamily(dripleafFamily, 'minecraft:big_dripleaf');
        harness.dimension.tag('minecraft:supports_big_dripleaf', 'minecraft:clay');
        const ground = { x: 0, y: 0, z: 0 };
        harness.dimension.set(ground, 'minecraft:clay');
        harness.dimension.set(at, 'minecraft:big_dripleaf', { big_dripleaf_head: true });

        harness.neighborChanged(at, 'down');
        expect(harness.dimension.identifierAt(at)).toBe('minecraft:big_dripleaf');

        harness.dimension.set(ground, 'minecraft:stone');
        harness.neighborChanged(at, 'down');
        expect(harness.dimension.identifierAt(at)).toBe(AIR);
    });
});

describe('chorus plants', () => {
    const at = { x: 0, y: 1, z: 0 };
    const ground = { x: 0, y: 0, z: 0 };

    it('connects down to end stone and breaks a tick after losing it', () => {
        const harness = bindFamily(bambooFamily, 'minecraft:chorus_plant');
        harness.dimension.set(ground, 'minecraft:end_stone');
        harness.dimension.set(at, 'minecraft:chorus_plant');

        harness.neighborChanged(at, 'down');
        expect(harness.dimension.stateAt(at, 'minecraft:connection_down')).toBe(true);

        harness.dimension.set(ground, AIR);
        harness.neighborChanged(at, 'down');
        expect(harness.dimension.identifierAt(at)).toBe('minecraft:chorus_plant');
        harness.tick(at);
        expect(harness.dimension.identifierAt(at)).toBe(AIR);
    });

    it('stays beside a chorus plant that stands on end stone', () => {
        const harness = bindFamily(bambooFamily, 'minecraft:chorus_plant');
        const side = { x: 1, y: 1, z: 0 };
        harness.dimension.set({ x: 1, y: 0, z: 0 }, 'minecraft:end_stone');
        harness.dimension.set(side, 'minecraft:chorus_plant');
        harness.dimension.set(at, 'minecraft:chorus_plant');

        harness.neighborChanged(at, 'east');
        expect(harness.dimension.stateAt(at, 'minecraft:connection_east')).toBe(true);
        expect(harness.dimension.scheduled).toEqual([]);
    });

    it('refuses a placement with nothing to hold it and connects one that has', () => {
        const chorus = { identifier: 'minecraft:chorus_plant', states: {} };
        const harness = bindFamily(bambooFamily, 'minecraft:chorus_plant');
        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:chorus_plant');
        expect(harness.beforePlace(at, 'down', undefined, chorus)).toBe(true);

        harness.dimension.set(ground, 'minecraft:end_stone');
        expect(harness.beforePlace(at, 'down', undefined, chorus)).toBe(false);
        harness.dimension.set(at, 'minecraft:chorus_plant');
        harness.place(at);
        expect(harness.dimension.stateAt(at, 'minecraft:connection_down')).toBe(true);
        expect(harness.dimension.stateAt(at, 'minecraft:connection_up')).toBe(true);
        expect(harness.dimension.stateAt(at, 'minecraft:connection_east')).toBe(false);
    });
});

describe('bamboo placement', () => {
    it('refuses bamboo placed into water', () => {
        const at = { x: 0, y: 1, z: 0 };
        const bamboo = { identifier: 'minecraft:bamboo', states: {} };
        const harness = bindFamily(bambooFamily, 'minecraft:bamboo');
        harness.dimension.set({ x: 0, y: 0, z: 0 }, 'minecraft:dirt');
        expect(harness.beforePlace(at, 'up', undefined, bamboo)).toBe(false);

        harness.dimension.set(at, 'minecraft:water');
        expect(harness.beforePlace(at, 'up', undefined, bamboo)).toBe(true);
    });
});

describe('light a plant needs', () => {
    const at = { x: 0, y: 1, z: 0 };

    it('breaks a crop in light under 8 whichever neighbor changed', () => {
        const harness = bindFamily(cropFamily, 'minecraft:wheat');
        harness.dimension.set({ x: 0, y: 0, z: 0 }, 'minecraft:farmland');
        harness.dimension.set(at, 'minecraft:wheat', { growth: 0 });

        harness.dimension.setLight(at, 8);
        harness.neighborChanged(at, 'north');
        expect(harness.dimension.identifierAt(at)).toBe('minecraft:wheat');

        harness.dimension.setLight(at, 7);
        harness.neighborChanged(at, 'north');
        expect(harness.dimension.identifierAt(at)).toBe(AIR);
    });

    it('breaks a mushroom on stone in light 13 whichever neighbor changed', () => {
        const harness = bindFamily(floraFamily, 'minecraft:red_mushroom');
        harness.dimension.set({ x: 0, y: 0, z: 0 }, 'minecraft:stone');
        harness.dimension.set(at, 'minecraft:red_mushroom');
        harness.dimension.setLight(at, 13);

        harness.neighborChanged(at, 'east');

        expect(harness.dimension.identifierAt(at)).toBe(AIR);
    });
});

describe('cropFamily: ravagers', () => {
    const at = { x: 0, y: 1, z: 0 };
    const ravager = { identifier: 'minecraft:ravager', position: at };

    it('breaks a crop a ravager walks through, unless mobs may not change blocks', () => {
        const trample = (griefing: boolean) => {
            const harness = bindFamily(cropFamily, 'minecraft:wheat');
            Object.assign(harness.dimension, { mobGriefing: () => griefing });
            harness.dimension.set({ x: 0, y: 0, z: 0 }, 'minecraft:farmland');
            harness.dimension.set(at, 'minecraft:wheat', { growth: 7 });
            harness.stepOn(at, ravager);
            return harness.dimension.identifierAt(at);
        };
        expect(trample(true)).toBe(AIR);
        expect(trample(false)).toBe('minecraft:wheat');
    });
});
