import { describe, expect, it } from 'vitest';

import { definitionOf } from '../../content/ContentOptions';
import type { ExtraEntities } from './testing';
import { entityFixture, entityFixtureStack, FLOOR_Y, TestEntityWorld } from './testing';

const FEET = { x: 0.5, y: FLOOR_Y + 1, z: 0.5 };

const DEFINITIONS: ExtraEntities = {
    'minecraft:snow_golem': {
        components: {
            'minecraft:health': { value: 4, max: 4 },
            'minecraft:collision_box': { width: 0.7, height: 1.9 },
            'minecraft:trail': { block_type: 'minecraft:snow_layer' }
        }
    },
    // The cold sulfur cube's trail, 1.26.70's frost walker disk.
    'minecraft:sulfur_cube': {
        components: {
            'minecraft:health': { value: 4, max: 4 },
            'minecraft:collision_box': { width: 0.98, height: 0.98 },
            'minecraft:trail': {
                block_type: 'minecraft:frosted_ice',
                shape: 'circle',
                extent: 3,
                offset: [0, -1, 0],
                place_only_on_block_position_change: true,
                placement_filter: {
                    all_of: [{ test: 'on_ground' }, { test: 'is_riding', value: false }]
                },
                placement_checks: 'standard',
                placement_conditions: [
                    {
                        y_offset: 0,
                        block_types: [
                            { name: 'minecraft:water', states: { liquid_depth: 0 } },
                            { name: 'minecraft:flowing_water', states: { liquid_depth: 0 } }
                        ]
                    },
                    { y_offset: 1, block_types: ['minecraft:air'] }
                ]
            }
        }
    },
    'minecraft:ravager': {
        components: {
            'minecraft:health': { value: 100, max: 100 },
            'minecraft:collision_box': { width: 1.95, height: 2.2 },
            'minecraft:break_blocks': { breakable_blocks: ['oak_leaves', 'melon_block'] }
        }
    },
    'minecraft:breeze': {
        components: {
            'minecraft:health': { value: 30, max: 30 },
            'minecraft:collision_box': { width: 0.6, height: 1.77 },
            'minecraft:physics': { has_gravity: false }
        }
    },
    // A living mob that floats where it is put, to swim in the water the cube would freeze.
    'jsprismarine:swimmer': {
        components: {
            'minecraft:health': { value: 10, max: 10 },
            'minecraft:collision_box': { width: 0.9, height: 0.9 },
            'minecraft:physics': { has_gravity: false }
        }
    },
    'jsprismarine:arrow': {
        components: {
            'minecraft:collision_box': { width: 0.25, height: 0.25 },
            'minecraft:physics': { has_gravity: false },
            'minecraft:projectile': { on_hit: { impact_damage: { damage: 2 } } }
        }
    }
};

/** A runtime over the fixture with Java's leaves and `deflects_projectiles` tags cut down to what the tests use. */
const runtimeWith = (world: TestEntityWorld) =>
    entityFixture(
        world,
        {
            load: () => ({
                definitions: {
                    ...entityFixtureStack(DEFINITIONS),
                    tags: new Map([
                        [
                            'block/minecraft:leaves',
                            definitionOf('tags', 'block/minecraft:leaves', { values: ['minecraft:oak_leaves'] })
                        ],
                        [
                            'entity_type/minecraft:deflects_projectiles',
                            definitionOf('tags', 'entity_type/minecraft:deflects_projectiles', {
                                values: ['minecraft:breeze']
                            })
                        ]
                    ])
                },
                diagnostics: []
            })
        },
        DEFINITIONS
    );

describe('a snow golem', () => {
    it('leaves snow in the air it stands in', () => {
        const world = new TestEntityWorld();
        const { runtime } = runtimeWith(world);
        runtime.spawn('minecraft:snow_golem', FEET);
        runtime.tick(1);
        expect(world.world.blocks.get({ x: 0, y: FLOOR_Y + 1, z: 0 })?.identifier).toBe('minecraft:snow_layer');
        expect(world.gameEvents.map((event) => event.event)).toContain('minecraft:block_place');
    });

    it('leaves no snow with mobGriefing off', () => {
        const world = new TestEntityWorld({ gameRules: { mobGriefing: false } });
        const { runtime } = runtimeWith(world);
        runtime.spawn('minecraft:snow_golem', FEET);
        runtime.tick(1);
        expect(world.world.blocks.get({ x: 0, y: FLOOR_Y + 1, z: 0 })?.identifier).not.toBe('minecraft:snow_layer');
    });
});

describe('a trail with placement conditions', () => {
    it('places nothing in the air at its feet on dry ground', () => {
        const world = new TestEntityWorld();
        const { runtime } = runtimeWith(world);
        runtime.spawn('minecraft:sulfur_cube', FEET);
        runtime.tick(1);
        runtime.tick(2);
        expect(world.world.blocks.get({ x: 0, y: FLOOR_Y + 1, z: 0 })?.identifier).not.toBe('minecraft:frosted_ice');
        expect(world.gameEvents.map((event) => event.event)).not.toContain('minecraft:block_place');
    });

    it('freezes the still water within its extent, as Java replaces a disk', () => {
        const world = new TestEntityWorld();
        const { runtime } = runtimeWith(world);
        for (let x = -4; x <= 4; x += 1)
            for (let z = -4; z <= 4; z += 1)
                if (x !== 0 || z !== 0) world.setBlock({ x, y: FLOOR_Y, z }, 'minecraft:water', { liquid_depth: 0 });
        world.setBlock({ x: 0, y: FLOOR_Y, z: 2 }, 'minecraft:water', { liquid_depth: 3 });
        runtime.spawn('minecraft:sulfur_cube', FEET);
        runtime.tick(1);
        runtime.tick(2);
        const at = (x: number, z: number) => world.world.blocks.get({ x, y: FLOOR_Y, z })?.identifier;
        expect(at(2, 0)).toBe('minecraft:frosted_ice');
        expect(at(-2, -2)).toBe('minecraft:frosted_ice');
        // Block centers 3 or more blocks from the cube are out of the disk, and flowing water stays.
        expect(at(3, 0)).toBe('minecraft:water');
        expect(at(-3, 0)).toBe('minecraft:water');
        expect(at(0, 2)).toBe('minecraft:water');
        expect(at(0, 0)).toBe('minecraft:stone');
    });

    it('spares the water a mob swims in, as Java tests minecraft:unobstructed', () => {
        const world = new TestEntityWorld();
        const { runtime } = runtimeWith(world);
        for (let x = -2; x <= 2; x += 1)
            for (let z = -2; z <= 2; z += 1)
                if (x !== 0 || z !== 0) world.setBlock({ x, y: FLOOR_Y, z }, 'minecraft:water', { liquid_depth: 0 });
        runtime.spawn('jsprismarine:swimmer', { x: 2.5, y: FLOOR_Y + 0.05, z: 0.5 });
        runtime.spawn('minecraft:sulfur_cube', FEET);
        runtime.tick(1);
        runtime.tick(2);
        const at = (x: number, z: number) => world.world.blocks.get({ x, y: FLOOR_Y, z })?.identifier;
        expect(at(2, 0)).toBe('minecraft:water');
        expect(at(-2, 0)).toBe('minecraft:frosted_ice');
    });
});

describe('a ravager', () => {
    /** Pushes a ravager into a wall of one block for some ticks and answers whether the wall still stands. */
    const wallStands = (block: string): boolean => {
        const world = new TestEntityWorld();
        const { runtime } = runtimeWith(world);
        const wall = { x: 3, y: FLOOR_Y + 1, z: 0 };
        for (const dz of [-1, 0, 1])
            for (const dy of [0, 1, 2]) world.setBlock({ x: wall.x, y: wall.y + dy, z: dz }, block);
        const ravager = runtime.spawn('minecraft:ravager', FEET);
        if (ravager === undefined) throw new Error('the fixture spawned no ravager');
        for (let tick = 1; tick <= 20; tick += 1) {
            ravager.body.velocity = { ...ravager.body.velocity, x: 0.3 };
            runtime.tick(tick);
        }
        return world.world.blocks.get(wall)?.identifier === block;
    };

    it('breaks the leaves it walks into', () => {
        expect(wallStands('minecraft:oak_leaves')).toBe(false);
    });

    it('breaks no other block, whatever the pack lists', () => {
        expect(wallStands('minecraft:melon_block')).toBe(true);
    });
});

describe('a breeze', () => {
    it('turns an arrow back unharmed', () => {
        const world = new TestEntityWorld();
        const { runtime } = runtimeWith(world);
        const breeze = runtime.spawn('minecraft:breeze', FEET);
        const arrow = runtime.spawn('jsprismarine:arrow', { ...FEET, x: FEET.x - 3, y: FEET.y + 1 });
        if (breeze === undefined || arrow === undefined) throw new Error('the fixture spawned no breeze or arrow');
        arrow.body.velocity = { x: 1.5, y: 0, z: 0 };
        for (let tick = 1; tick <= 4; tick += 1) runtime.tick(tick);
        expect(breeze.instance.attributes.value('health')).toBe(30);
        expect(arrow.body.velocity.x).toBeLessThan(0);
    });
});
