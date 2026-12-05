import { feedMount, temperOfMount } from '@jsprismarine/entities/components/tamemount';
import { describe, expect, it } from 'vitest';

import { AIR_STATE } from '@jsprismarine/entities/components/hazards';

import { GoalHarness, testMob } from '../harness';
import { voxelGrid } from '../navigation/voxelGrid';
import type { NavigationView } from '../navigation/view';
import type { GoalWorld } from '../world';

/**
 * The movement family, which holds the `move` flag and walks through the
 * navigator, so these tests watch both the actuator and the path finder.
 */

/** A flat square of stone with three layers of air over it. */
const flatWorld = (size = 32): GoalWorld => {
    const floor = Array.from({ length: size }, () => '#'.repeat(size));
    const air = Array.from({ length: size }, () => '.'.repeat(size));
    const view = voxelGrid([floor, air, air, air]);
    return { navigation: () => view };
};

const walker = { 'minecraft:collision_box': { width: 0.6, height: 1.8 }, 'minecraft:navigation.walk': {} };

describe('minecraft:behavior.rise_to_liquid_level', () => {
    it('floats the entity while its stroll walks it, as Java floats a strider from Strider.tick', () => {
        const size = 16;
        const floor = Array.from({ length: size }, () => '#'.repeat(size));
        const lava = Array.from({ length: size }, () => '!'.repeat(size));
        const air = Array.from({ length: size }, () => '.'.repeat(size));
        const view = voxelGrid([floor, lava, air, air, air]);
        const harness = new GoalHarness({
            goals: {
                'minecraft:behavior.rise_to_liquid_level': { priority: 0, liquid_y_offset: 0.25 },
                'minecraft:behavior.random_stroll': { priority: 8, interval: 0, xz_dist: 4, y_dist: 0 }
            },
            components: {
                ...walker,
                'minecraft:navigation.walk': { can_path_over_lava: true, can_walk_in_lava: true }
            },
            world: { navigation: () => view },
            at: { x: 8.5, y: 1.5, z: 8.5 },
            flags: { in_lava: true }
        });

        harness.tick();

        expect(harness.running()).toEqual([
            'minecraft:behavior.rise_to_liquid_level',
            'minecraft:behavior.random_stroll'
        ]);
        expect(harness.holderOf('move')).toBe('minecraft:behavior.random_stroll');
    });
});

describe('minecraft:behavior.find_cover', () => {
    /**
     * Stone floor, open sky for x below 4 and a roof from x 4 on, dark from x 6 on, with grass
     * under the roof at x 9, which an animal rates 10 however dark it is.
     */
    const shelterView: NavigationView = {
        ...voxelGrid([
            Array.from({ length: 24 }, () => '#'.repeat(24)),
            ...Array.from({ length: 3 }, () => Array.from({ length: 24 }, () => '.'.repeat(24)))
        ]),
        blockAt: (position) =>
            position.y < 1 ? (position.x === 9 ? 'minecraft:grass_block' : 'minecraft:stone') : 'minecraft:air',
        canSeeSky: (position) => position.x < 4,
        lightPathfindingCost: (position) => (position.x >= 6 ? -0.1 : 0.3)
    };

    /** A fox at x 2 that draws `xs` for the x offset of each hide spot, and 0 for y and z. */
    const fox = (xs: readonly number[], world: Partial<GoalWorld> = {}, flags = {}): GoalHarness => {
        let draw = 0;
        return new GoalHarness({
            goals: { 'minecraft:behavior.find_cover': { priority: 6, speed_multiplier: 1.25 } },
            components: walker,
            world: { navigation: () => shelterView, isBrightOutside: () => true, ...world },
            at: { x: 2.5, y: 1, z: 12.5 },
            flags,
            // getHidePos draws x, y and z in turn: 20 for x and z, 6 for y.
            randomInt: (bound) => {
                const index = draw;
                draw += 1;
                if (bound === 6) return 3;
                if (index % 3 === 0) return (xs[Math.floor(index / 3)] ?? 0) + 10 - 2;
                return 10;
            }
        });
    };

    it('walks a fox under open sky in daylight to the first dark spot that cannot see the sky', () => {
        // A spot still under the sky, a roofed one too bright, one over grass, then a dark one.
        const harness = fox([2, 5, 9, 7]);

        harness.tick();
        expect(harness.holderOf('move')).toBe('minecraft:behavior.find_cover');
        harness.tick(40);

        // The path ends within its one-block goal radius of the dark spot at x 7.5.
        const walks = harness.actuator.log.filter((entry) => entry.startsWith('moveTo'));
        expect(walks.at(-1)).toMatch(/^moveTo (6|7)\.5,1,12\.5 @1\.25/);
    });

    it('looks again only after 100 selector updates, and not at night, asleep or in the shade', () => {
        const harness = fox([2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 7]);
        // The first search fails at once; the next waits out the interval of 100.
        harness.tick(101);
        expect(harness.isRunning('minecraft:behavior.find_cover')).toBe(false);
        harness.tick();
        expect(harness.isRunning('minecraft:behavior.find_cover')).toBe(true);

        for (const quiet of [fox([7], { isBrightOutside: () => false }), fox([7], {}, { is_sleeping: true })]) {
            quiet.tick();
            expect(quiet.running()).toEqual([]);
        }
    });
});

describe('minecraft:behavior.random_hover steering', () => {
    /** The x of the first step of one wander per seed, for a bee at x 40 whose home is at x 2. */
    const firstSteps = (steer: number | undefined): readonly number[] =>
        Array.from({ length: 30 }, (_, seed) => {
            let state = seed + 1;
            const size = 48;
            const floor = Array.from({ length: size }, () => '#'.repeat(size));
            const air = Array.from({ length: size }, () => '.'.repeat(size));
            const harness = new GoalHarness({
                goals: {
                    'minecraft:behavior.random_hover': {
                        priority: 12,
                        interval: 0,
                        xz_dist: 8,
                        y_dist: 2,
                        hover_height: [1, 1],
                        ...(steer === undefined ? {} : { home_steer_distance: steer })
                    }
                },
                components: { 'minecraft:navigation.fly': {}, 'minecraft:can_fly': {} },
                world: { navigation: () => voxelGrid([floor, air, air, air, air, air]) },
                at: { x: 40.5, y: 2, z: 24.5 },
                // Park and Miller's generator, so each seed draws its own wander.
                random: () => {
                    state = (state * 16807) % 2147483647;
                    return state / 2147483647;
                }
            });
            harness.entity.setHomePosition({ x: 2.5, y: 2, z: 24.5 });
            harness.tick();
            const step = harness.actuator.log.find((entry) => entry.startsWith('moveTo'));
            return Number(step?.match(/^moveTo ([^,]+),/)?.[1] ?? Number.NaN);
        });

    it('heads back toward home once it is past the steering distance, as Java steers a bee to its hive', () => {
        const steered = firstSteps(24).filter((x) => !Number.isNaN(x));
        expect(steered.length).toBeGreaterThan(10);
        expect(steered.every((x) => x <= 40.5)).toBe(true);

        // With no steering distance, a wander heads any way.
        expect(firstSteps(undefined).some((x) => x > 40.5)).toBe(true);
        // Within the steering distance, it does too.
        expect(firstSteps(64).some((x) => x > 40.5)).toBe(true);
    });
});

describe('minecraft:behavior.random_stroll', () => {
    it('claims the move flag and walks to a position the path finder reached', () => {
        const harness = new GoalHarness({
            goals: {
                'minecraft:behavior.random_stroll': {
                    priority: 6,
                    speed_multiplier: 0.8,
                    interval: 0,
                    xz_dist: 6,
                    y_dist: 1
                }
            },
            components: walker,
            world: flatWorld(),
            at: { x: 8.5, y: 1, z: 8.5 }
        });

        harness.tick();

        expect(harness.holderOf('move')).toBe('minecraft:behavior.random_stroll');
        expect(harness.actuator.count('moveTo')).toBeGreaterThan(0);
    });

    it('does not start when the interval roll fails', () => {
        const harness = new GoalHarness({
            goals: { 'minecraft:behavior.random_stroll': { priority: 6, interval: 120 } },
            components: walker,
            world: flatWorld(),
            at: { x: 4.5, y: 1, z: 4.5 },
            random: () => 0.9
        });

        harness.tick();

        expect(harness.running()).toEqual([]);
    });

    it('uses Java reduced selector delay for the random interval', () => {
        const bounds: number[] = [];
        const harness = new GoalHarness({
            goals: { 'minecraft:behavior.random_stroll': { priority: 6, interval: 120 } },
            components: walker,
            randomInt: (bound) => {
                bounds.push(bound);
                return bound - 1;
            }
        });

        harness.entity.tick();

        expect(bounds).toEqual([60]);
    });

    it('does not draw a stroll interval after 100 ticks without player activity', () => {
        const bounds: number[] = [];
        const harness = new GoalHarness({
            goals: { 'minecraft:behavior.random_stroll': { priority: 6, interval: 120 } },
            components: walker,
            randomInt: (bound) => {
                bounds.push(bound);
                return bound - 1;
            }
        });

        for (let tick = 0; tick < 120; tick += 1) harness.entity.tick();

        expect(harness.entity.noActionTime).toBe(120);
        expect(bounds).toHaveLength(50);
    });

    it('does not start when the path finder reaches nothing', () => {
        const view = voxelGrid([['#'], ['.']]);
        const harness = new GoalHarness({
            goals: { 'minecraft:behavior.random_stroll': { priority: 6, interval: 0 } },
            components: walker,
            world: { navigation: () => view },
            at: { x: 0.5, y: 1, z: 0.5 },
            random: () => 0.9
        });

        harness.tick();

        expect(harness.running()).toEqual([]);
    });
});

describe('minecraft:behavior.float', () => {
    it('claims only the jump flag and jumps while the entity is in a liquid', () => {
        const harness = new GoalHarness({
            goals: { 'minecraft:behavior.float': { priority: 0, chance_per_tick_to_float: 1 } },
            flags: { in_water: true }
        });

        harness.tick(3);

        expect(harness.holderOf('jump')).toBe('minecraft:behavior.float');
        expect(harness.holderOf('move')).toBeUndefined();
        expect(harness.actuator.count('jump')).toBe(3);
    });

    it('stays off on dry land', () => {
        const harness = new GoalHarness({
            goals: { 'minecraft:behavior.float': { priority: 0 } },
            flags: { in_water: false }
        });

        harness.tick(3);

        expect(harness.actuator.count('jump')).toBe(0);
    });
});

describe('minecraft:behavior.panic', () => {
    it('runs only after something damaged the entity', () => {
        const calm = new GoalHarness({
            goals: { 'minecraft:behavior.panic': { priority: 1, speed_multiplier: 1.25 } },
            components: walker,
            world: flatWorld(),
            at: { x: 8.5, y: 1, z: 8.5 }
        });
        calm.tick();
        expect(calm.running()).toEqual([]);

        const hurt = new GoalHarness({
            goals: { 'minecraft:behavior.panic': { priority: 1, speed_multiplier: 1.25 } },
            components: walker,
            world: {
                ...flatWorld(),
                damagers: () => [{ mob: undefined, cause: 'entity_attack', total: 2 }]
            },
            at: { x: 8.5, y: 1, z: 8.5 }
        });
        hurt.tick();
        expect(hurt.holderOf('move')).toBe('minecraft:behavior.panic');
        expect(hurt.actuator.count('moveTo')).toBeGreaterThan(0);
    });

    it('does not panic after a fall when the file names no damage sources, as neither edition does', () => {
        const fallen = (cause: string): GoalHarness =>
            new GoalHarness({
                goals: { 'minecraft:behavior.panic': { priority: 1, speed_multiplier: 1.25 } },
                components: walker,
                world: { ...flatWorld(), damagers: () => [{ mob: undefined, cause, total: 2 }] },
                at: { x: 8.5, y: 1, z: 8.5 }
            });

        const fall = fallen('fall');
        fall.tick();
        expect(fall.running()).toEqual([]);

        const burn = fallen('fire_tick');
        burn.tick();
        expect(burn.holderOf('move')).toBe('minecraft:behavior.panic');
    });

    it('ignores mob damage when ignore_mob_damage is set', () => {
        const harness = new GoalHarness({
            goals: { 'minecraft:behavior.panic': { priority: 1, ignore_mob_damage: true } },
            components: walker,
            world: {
                ...flatWorld(),
                damagers: () => [{ mob: testMob('zombie', { x: 1, y: 1, z: 1 }), cause: 'entity_attack', total: 2 }]
            },
            at: { x: 8.5, y: 1, z: 8.5 }
        });

        harness.tick();

        expect(harness.running()).toEqual([]);
    });
});

describe('minecraft:behavior.avoid_mob_type', () => {
    it('walks away from the threat rather than toward it', () => {
        const wolf = testMob('wolf', { x: 4.5, y: 1, z: 8.5 }, { families: ['wolf'] });
        const harness = new GoalHarness({
            goals: {
                'minecraft:behavior.avoid_mob_type': {
                    priority: 3,
                    entity_types: [
                        {
                            filters: { test: 'is_family', subject: 'other', value: 'wolf' },
                            max_dist: 10,
                            sprint_speed_multiplier: 1.5
                        }
                    ]
                }
            },
            components: walker,
            world: { ...flatWorld(), mobs: () => [wolf] },
            at: { x: 8.5, y: 1, z: 8.5 }
        });

        harness.tick();

        expect(harness.holderOf('move')).toBe('minecraft:behavior.avoid_mob_type');
        const walk = harness.actuator.log.find((entry) => entry.startsWith('moveTo'));
        expect(walk).toBeDefined();
        expect(walk).toContain('@1.5');
    });

    it('walks at the walk speed from a threat 7 or more blocks off, and sprints once it is closer', () => {
        let at = { x: 0.5, y: 1, z: 8.5 };
        const wolf = { ...testMob('wolf', at, { families: ['wolf'] }), position: () => at };
        const harness = new GoalHarness({
            goals: {
                'minecraft:behavior.avoid_mob_type': {
                    priority: 3,
                    entity_types: [
                        {
                            filters: { test: 'is_family', subject: 'other', value: 'wolf' },
                            max_dist: 10,
                            walk_speed_multiplier: 0.8,
                            sprint_speed_multiplier: 1.5
                        }
                    ]
                }
            },
            components: walker,
            world: { ...flatWorld(), mobs: () => [wolf] },
            at: { x: 8.5, y: 1, z: 8.5 }
        });
        harness.actuator.follow = false;

        harness.tick();
        expect(harness.actuator.log.find((entry) => entry.startsWith('moveTo'))).toContain('@0.8');

        at = { x: 6.5, y: 1, z: 8.5 };
        harness.tick();
        expect(harness.actuator.log.filter((entry) => entry.startsWith('moveTo')).at(-1)).toContain('@1.5');
    });

    it('queries only its required families and checks visible threats in nearest-first order', () => {
        const cow = testMob('cow', { x: 2.5, y: 1, z: 8.5 }, { families: ['cow'] });
        const unseenWolf = testMob('unseen-wolf', { x: 4.5, y: 1, z: 8.5 }, { families: ['wolf'] });
        const visibleWolf = testMob('visible-wolf', { x: 5.5, y: 1, z: 8.5 }, { families: ['wolf'] });
        const queries: { radius: number; families: readonly string[] | undefined }[] = [];
        const visibleChecks: (string | number | undefined)[] = [];
        const harness = new GoalHarness({
            goals: {
                'minecraft:behavior.avoid_mob_type': {
                    priority: 3,
                    entity_types: [
                        { filters: { test: 'is_family', subject: 'other', value: 'wolf' }, max_dist: 12 },
                        { filters: { test: 'is_family', subject: 'other', value: 'ocelot' }, max_dist: 8 }
                    ]
                }
            },
            components: walker,
            world: {
                ...flatWorld(),
                mobs: (radius, families) => {
                    queries.push({ radius, families });
                    return [cow, unseenWolf, visibleWolf];
                },
                canSee: (mob) => {
                    visibleChecks.push(mob.id);
                    return mob.id !== unseenWolf.id;
                }
            },
            at: { x: 8.5, y: 1, z: 8.5 }
        });

        harness.tick();

        expect(queries).toEqual([{ radius: 12, families: ['wolf', 'ocelot'] }]);
        expect(visibleChecks).toEqual([unseenWolf.id, visibleWolf.id]);
        expect(harness.holderOf('move')).toBe('minecraft:behavior.avoid_mob_type');
    });

    it('does not scan the world when no entity types are configured', () => {
        let scans = 0;
        const harness = new GoalHarness({
            goals: { 'minecraft:behavior.avoid_mob_type': { priority: 3, entity_types: [] } },
            components: walker,
            world: {
                ...flatWorld(),
                mobs: () => {
                    scans += 1;
                    return [];
                }
            },
            at: { x: 8.5, y: 1, z: 8.5 }
        });

        harness.tick();

        expect(scans).toBe(0);
        expect(harness.running()).toEqual([]);
    });

    it('stays put when nothing it avoids is near', () => {
        const cow = testMob('cow', { x: 4.5, y: 1, z: 8.5 }, { families: ['cow'] });
        const harness = new GoalHarness({
            goals: {
                'minecraft:behavior.avoid_mob_type': {
                    priority: 3,
                    entity_types: [{ filters: { test: 'is_family', subject: 'other', value: 'wolf' }, max_dist: 10 }]
                }
            },
            components: walker,
            world: { ...flatWorld(), mobs: () => [cow] },
            at: { x: 8.5, y: 1, z: 8.5 }
        });

        harness.tick();

        expect(harness.running()).toEqual([]);
    });
});

describe('minecraft:behavior.random_hover', () => {
    it("draws spots hover_height above the ground under them, as Java's HoverRandomPos does", () => {
        const size = 24;
        const floor = Array.from({ length: size }, () => '#'.repeat(size));
        const air = Array.from({ length: size }, () => '.'.repeat(size));
        const view = voxelGrid([floor, ...Array.from({ length: 14 }, () => air)]);
        const harness = new GoalHarness({
            goals: {
                'minecraft:behavior.random_hover': {
                    priority: 1,
                    interval: 1,
                    xz_dist: 8,
                    y_dist: 8,
                    hover_height: [1, 3]
                }
            },
            components: { 'minecraft:navigation.fly': { can_path_over_water: true }, 'minecraft:can_fly': {} },
            world: { navigation: () => view },
            at: { x: 12.5, y: 2, z: 12.5 }
        });

        const heights: number[] = [];
        for (let tick = 0; tick < 300; tick += 1) {
            harness.tick();
            heights.push(harness.actuator.at.y);
        }

        expect(harness.actuator.count('moveTo')).toBeGreaterThan(0);
        // The floor's top is y 1, so 1 to 3 above it is y 2 to 4.
        expect(Math.max(...heights)).toBeLessThanOrEqual(4);
        expect(Math.min(...heights)).toBeGreaterThanOrEqual(2);
    });
});

describe('minecraft:behavior.swim_up_for_breath', () => {
    it("surfaces only once the air supply is below Java's BreathAirGoal 140", () => {
        const water = Array.from({ length: 8 }, () => '~'.repeat(8));
        const air = Array.from({ length: 8 }, () => '.'.repeat(8));
        const view = voxelGrid([Array.from({ length: 8 }, () => '#'.repeat(8)), water, water, water, air]);
        const harness = new GoalHarness({
            goals: { 'minecraft:behavior.swim_up_for_breath': { priority: 1 } },
            components: {
                'minecraft:navigation.generic': { can_swim: true, can_breach: true },
                'minecraft:breathable': { total_supply: 240, breathes_air: true, breathes_water: false }
            },
            world: { navigation: () => view },
            at: { x: 4.5, y: 1, z: 4.5 },
            flags: { is_underwater: true, in_water: true }
        });

        harness.tick();
        expect(harness.running()).toEqual([]);

        harness.entity.componentState.set(AIR_STATE, { remaining: 139, untilHurt: 20 });
        harness.tick();
        expect(harness.running()).toEqual(['minecraft:behavior.swim_up_for_breath']);
    });
});

describe('minecraft:behavior.move_through_village', () => {
    it("strolls toward a village point by day when it is not held to the night, as Java's golem does", () => {
        const harness = new GoalHarness({
            goals: { 'minecraft:behavior.move_through_village': { priority: 1, only_at_night: false } },
            components: walker,
            world: {
                ...flatWorld(),
                poi: (kind) => (kind === 'bed' ? { x: 20.5, y: 1, z: 8.5 } : undefined)
            },
            at: { x: 8.5, y: 1, z: 8.5 },
            randomInt: () => 0,
            random: () => 0.9,
            worldFacts: { timeOfDay: () => 1000 }
        });

        harness.tick();

        expect(harness.running()).toEqual(['minecraft:behavior.move_through_village']);
        expect(harness.actuator.count('moveTo')).toBeGreaterThan(0);
    });

    it('waits for the night when only_at_night is set', () => {
        const harness = new GoalHarness({
            goals: { 'minecraft:behavior.move_through_village': { priority: 1, only_at_night: true } },
            components: walker,
            world: { ...flatWorld(), poi: () => ({ x: 20.5, y: 1, z: 8.5 }) },
            at: { x: 8.5, y: 1, z: 8.5 },
            worldFacts: { timeOfDay: () => 1000 }
        });

        harness.tick();

        expect(harness.running()).toEqual([]);
    });
});

describe('minecraft:behavior.move_to_water', () => {
    it('walks to the water block the world found', () => {
        const harness = new GoalHarness({
            goals: {
                'minecraft:behavior.move_to_water': {
                    priority: 6,
                    search_range: 16,
                    search_height: 2,
                    tick_interval: 1
                }
            },
            components: walker,
            world: {
                ...flatWorld(),
                blocks: () => [{ position: { x: 10, y: 1, z: 8 }, identifier: 'minecraft:water' }]
            },
            at: { x: 8.5, y: 1, z: 8.5 }
        });

        harness.tick();

        expect(harness.actuator.count('moveTo')).toBeGreaterThan(0);
    });
});

describe('minecraft:behavior.move_to_liquid', () => {
    it("searches on its first selector pass and then waits Java's 100 to 199 passes, whatever tick_interval says", () => {
        let searches = 0;
        const harness = new GoalHarness({
            goals: {
                'minecraft:behavior.move_to_liquid': {
                    priority: 7,
                    search_range: 7,
                    search_height: 2,
                    material_type: 'Lava',
                    tick_interval: 20
                }
            },
            components: walker,
            world: {
                ...flatWorld(),
                blocks: () => {
                    searches += 1;
                    return [];
                }
            },
            at: { x: 8.5, y: 1, z: 8.5 },
            // The draw that makes the wait its shortest, ceil((200 + 0) / 2) = 100 passes.
            random: () => 0
        });

        harness.tick();
        expect(searches).toBe(1);

        for (let pass = 0; pass < 100; pass += 1) harness.tick();
        expect(searches).toBe(1);

        harness.tick();
        expect(searches).toBe(2);
    });
});

describe('minecraft:behavior.follow_mob', () => {
    it('follows a mob its filters accept and stops inside stop_distance', () => {
        const friend = testMob('friend', { x: 12.5, y: 1, z: 8.5 }, { families: ['villager'] });
        const harness = new GoalHarness({
            goals: {
                'minecraft:behavior.follow_mob': {
                    priority: 5,
                    search_range: 16,
                    stop_distance: 2,
                    filters: { test: 'is_family', subject: 'other', value: 'villager' }
                }
            },
            components: walker,
            world: { ...flatWorld(), mobs: () => [friend] },
            at: { x: 8.5, y: 1, z: 8.5 }
        });

        harness.tick();

        expect(harness.holderOf('move')).toBe('minecraft:behavior.follow_mob');
        expect(harness.actuator.log).toContain('lookAt 12.5,1,8.5');
    });
});

describe('minecraft:behavior.follow_mob preferred_actor_type', () => {
    it('follows the player a file names without a namespace, ahead of a mob nearer by', () => {
        const player = testMob('player', { x: 14.5, y: 1, z: 8.5 }, { identifier: 'minecraft:player' });
        const cow = testMob('cow', { x: 11.5, y: 1, z: 8.5 }, { identifier: 'minecraft:cow' });
        const harness = new GoalHarness({
            goals: {
                'minecraft:behavior.follow_mob': {
                    priority: 6,
                    search_range: 16,
                    stop_distance: 5,
                    preferred_actor_type: 'player',
                    filters: { test: 'is_family', subject: 'other', value: 'nothing' }
                }
            },
            components: walker,
            world: { ...flatWorld(), mobs: () => [cow, player] },
            at: { x: 8.5, y: 1, z: 8.5 }
        });

        harness.tick();

        expect(harness.holderOf('move')).toBe('minecraft:behavior.follow_mob');
        expect(harness.actuator.log).toContain('lookAt 14.5,1,8.5');
    });
});

describe('minecraft:behavior.flee_sun', () => {
    const openSky = flatWorld().navigation?.();
    if (openSky === undefined) throw new Error('flatWorld must provide a navigation view');
    const sky = {
        ...openSky,
        canSeeSky: (position: { readonly x: number }) => position.x === 8,
        walkTargetValue: () => -0.5
    };
    const baseWorld: GoalWorld = {
        navigation: () => sky,
        isBrightOutside: () => true
    };

    it('checks the Java preconditions before drawing its 20 by 6 by 20 candidate', () => {
        const bounds: number[] = [];
        const harness = new GoalHarness({
            goals: { 'minecraft:behavior.flee_sun': { priority: 2, speed_multiplier: 1 } },
            components: walker,
            flags: { on_fire: true },
            world: baseWorld,
            at: { x: 8.5, y: 1, z: 8.5 },
            randomInt: (bound) => {
                bounds.push(bound);
                const draw = [11, 3, 10][bounds.length - 1];
                if (draw === undefined) throw new Error('flee_sun drew more than three values for its first candidate');
                return draw;
            }
        });

        harness.tick();

        expect(bounds).toEqual([20, 6, 20]);
        expect(harness.actuator.log).toContain('moveTo 9.5,1,8.5 @1');
    });

    it.each([
        ['has an attack target', { world: { ...baseWorld, target: () => testMob('target', { x: 12, y: 1, z: 8 }) } }],
        ['is not bright outside', { world: { ...baseWorld, isBrightOutside: () => false } }],
        ['is not on fire', { flags: { on_fire: false } }],
        [
            'cannot see the sky from its current position',
            {
                world: { ...baseWorld, navigation: () => ({ ...sky, canSeeSky: () => false }) }
            }
        ],
        ['wears a helmet', { headEquipped: true }]
    ])('draws no random values when the mob %s', (_condition, override) => {
        const bounds: number[] = [];
        const harness = new GoalHarness({
            goals: { 'minecraft:behavior.flee_sun': { priority: 2, speed_multiplier: 1 } },
            components: walker,
            flags: { on_fire: true },
            world: baseWorld,
            at: { x: 8.5, y: 1, z: 8.5 },
            randomInt: (bound) => {
                bounds.push(bound);
                return 0;
            },
            ...override
        });

        harness.tick();

        expect(bounds).toEqual([]);
        expect(harness.running()).toEqual([]);
    });
});

describe('minecraft:behavior.mount_pathing', () => {
    it('stays out of the way of a mob that is riding nothing', () => {
        // The adult zombie carries this at priority 2 and `melee_box_attack` at 4, and both
        // claim `move` and `look`. Starting on nothing more than having a target took those
        // flags off the attack and left every zombie in the world standing still in front of
        // the player it had chosen.
        const victim = testMob('victim', { x: 8, y: 1, z: 8.5 });
        const harness = new GoalHarness({
            goals: {
                'minecraft:behavior.mount_pathing': { priority: 2, speed_multiplier: 1.5, track_target: true },
                'minecraft:behavior.melee_box_attack': { priority: 4, speed_multiplier: 1.25 }
            },
            components: walker,
            world: {
                ...flatWorld(),
                target: () => victim,
                mobs: () => [victim],
                canSee: () => true,
                attack: () => undefined,
                knockback: () => undefined
            },
            at: { x: 2.5, y: 1, z: 8.5 }
        });

        harness.tick();

        expect(harness.running()).not.toContain('minecraft:behavior.mount_pathing');
        expect(harness.holderOf('move')).toBe('minecraft:behavior.melee_box_attack');
    });

    it('walks a mounted mob to the target it has', () => {
        const victim = testMob('victim', { x: 8, y: 1, z: 8.5 });
        const horse = testMob('horse', { x: 2.5, y: 1, z: 8.5 });
        const harness = new GoalHarness({
            goals: {
                'minecraft:behavior.mount_pathing': { priority: 2, speed_multiplier: 1.5, track_target: true }
            },
            components: walker,
            world: { ...flatWorld(), target: () => victim, vehicle: () => horse },
            at: { x: 2.5, y: 1, z: 8.5 }
        });

        harness.tick();

        expect(harness.holderOf('move')).toBe('minecraft:behavior.mount_pathing');
        expect(harness.actuator.count('moveTo')).toBeGreaterThan(0);
    });
});

describe('minecraft:behavior.run_around_like_crazy', () => {
    /** An untamed horse with a player on its back, whose rolls the test sets. */
    const buckingHorse = (draw: number) => {
        const player = testMob('rider', { x: 4.5, y: 1, z: 4.5 }, { identifier: 'minecraft:player' });
        const calls: string[] = [];
        const harness = new GoalHarness({
            goals: { 'minecraft:behavior.run_around_like_crazy': { priority: 1, speed_multiplier: 1.2 } },
            components: {
                ...walker,
                'minecraft:tamemount': {
                    min_temper: 0,
                    max_temper: 100,
                    feed_items: [{ item: 'golden_carrot', temper_mod: 5 }]
                }
            },
            // No block view, so the walk takes the actuator's random target.
            world: {
                riders: () => [player],
                ejectRiders: () => calls.push('eject'),
                makeMad: () => calls.push('mad'),
                tameBy: (mob) => calls.push(`tame ${mob.id}`)
            },
            at: { x: 16.5, y: 1, z: 16.5 },
            // Every chance passes, so the horse bucks on the first tick it runs.
            random: () => 0,
            randomInt: () => draw
        });
        harness.actuator.wander = { x: 20.5, y: 1, z: 16.5 };
        return { harness, calls };
    };

    it("throws the player off, gets mad and grows 5 more patient when Java's temper roll fails", () => {
        const { harness, calls } = buckingHorse(0);

        for (let tick = 0; tick < 4 && calls.length === 0; tick++) harness.tick();

        // nextInt(100) of 0 is not below a fresh horse's temper of 0.
        expect(calls).toEqual(['eject', 'mad']);
        expect(temperOfMount(harness.entity)).toBe(5);
    });

    it('tames the horse for its rider once the roll falls below the temper', () => {
        const { harness, calls } = buckingHorse(4);
        // Two failed bucks would raise it to 10; feeding a golden carrot raises it by Java's 5.
        expect(feedMount(harness.entity, 'minecraft:golden_carrot')).toBe(true);

        for (let tick = 0; tick < 4 && calls.length === 0; tick++) harness.tick();

        expect(calls).toEqual(['tame rider']);
    });
});
