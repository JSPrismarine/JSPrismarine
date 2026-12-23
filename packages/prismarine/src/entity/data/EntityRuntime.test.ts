import { LevelSoundEvent } from '@jsprismarine/minecraft';
import { beginMeasuredTick } from '../../testing/changeTicks.test.helper';
import { describe, expect, it } from 'vitest';

import { Activities, MemoryModuleTypes, entityTracker } from '@jsprismarine/entity-brains';
import { navigationProfile, sweepNavigation } from '@jsprismarine/entity-goals';
import type { FilterEntityView } from '@jsprismarine/entities';
import { trustedBy } from '@jsprismarine/entities/components/trust';
import { vanillaItemDefinitions } from '@jsprismarine/items';
import type { ContentEntity } from '../../content/world/adapter';
import { definitionOf } from '../../content/ContentOptions';

import { mergeStatusEffect } from '../StatusEffect';
import { brainEntityOf, brainMobOf } from './brainWorld';
import { isBedOccupied } from './bedSleep';
import { dataEntityRecordOf } from './persistence';
import { entityFixture, entityFixtureStack, FLOOR_Y, TestEntityWorld } from './testing';
import { carriedOf, containerOf, equip, equipmentOf, give, setContainerSlot } from '../../testing/mobSlots.test-utils';

/** A runtime over the entity fixture, with the world a test can poke at. */
const runtimeOf = (world = new TestEntityWorld()) => entityFixture(world);

const brainGoatRuntime = (navigation: 'walk' | 'fly', world = new TestEntityWorld()) =>
    entityFixture(
        world,
        {},
        {
            'minecraft:goat': {
                components: {
                    'minecraft:health': { value: 10, max: 10 },
                    'minecraft:movement': { value: 2 },
                    'minecraft:collision_box': { width: 0.9, height: 1.3 },
                    [`minecraft:navigation.${navigation}`]: {}
                }
            }
        }
    );

const moverRuntime = (world = new TestEntityWorld()) =>
    entityFixture(
        world,
        {},
        {
            'jsprismarine:mover': {
                components: {
                    'minecraft:health': { value: 20, max: 20 },
                    'minecraft:movement': { value: 0.25 },
                    'minecraft:collision_box': { width: 0.6, height: 1.8 },
                    'minecraft:physics': {},
                    'minecraft:navigation.walk': { can_walk: true },
                    'minecraft:jump.static': { jump_power: 0.8 }
                }
            }
        }
    );

const GROUND = { x: 0, y: FLOOR_Y + 1, z: 0 };

describe('EntityRuntime', () => {
    describe('player snapshots', () => {
        it('reads one host player list for an unchanged runtime tick', () => {
            const world = new TestEntityWorld({
                players: [{ id: 99, identifier: 'minecraft:player', position: GROUND }]
            });
            const { runtime } = runtimeOf(world);
            world.playerListReads = 0;

            runtime.tick(1);

            expect(world.playerListReads).toBe(1);
        });

        it('refreshes the player snapshot after an earlier mob damages a player', () => {
            const player: ContentEntity = {
                id: 99,
                identifier: 'minecraft:player',
                position: GROUND
            };
            const world = new TestEntityWorld();
            const { runtime } = entityFixture(
                world,
                {},
                {
                    'jsprismarine:area_attacker': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:physics': { has_gravity: false },
                            'minecraft:area_attack': {
                                cause: 'entity_attack',
                                damage_per_tick: 2,
                                damage_range: 0.15,
                                entity_filter: { test: 'is_family', subject: 'other', value: 'player' }
                            }
                        }
                    }
                }
            );
            const attacker = runtime.spawn('jsprismarine:area_attacker', GROUND);
            const observer = runtime.spawn('minecraft:cow', { ...GROUND, x: 8 });
            if (attacker === undefined || observer === undefined)
                throw new Error('the fixture declares no area attacker or cow');
            for (let tick = 1; tick <= 50; tick += 1) runtime.tick(tick);
            world.players = [player];
            world.onHurt = (id) => {
                if (id === player.id) world.players = [{ ...player, position: { ...GROUND, x: 1000 } }];
            };
            world.playerListReads = 0;

            runtime.tick(51);

            expect(world.hits).toHaveLength(1);
            expect(observer.instance.noActionTime).toBe(51);
            expect(world.playerListReads).toBe(2);
        });
    });

    describe('mob inactivity', () => {
        it('resets Java no-action time only while a player is strictly within 32 blocks', () => {
            const world = new TestEntityWorld();
            const { runtime } = runtimeOf(world);
            const cow = runtime.spawn('minecraft:cow', GROUND);
            if (cow === undefined) throw new Error('the fixture declares no minecraft:cow');

            for (let tick = 0; tick < 100; tick += 1) runtime.tick(tick);
            expect(cow.instance.noActionTime).toBe(100);

            world.players = [{ id: 99, identifier: 'minecraft:player', position: { x: 32, y: 64, z: 0 } }];
            runtime.tick(100);
            expect(cow.instance.noActionTime).toBe(101);

            world.players = [{ id: 99, identifier: 'minecraft:player', position: { x: 31.99, y: 64, z: 0 } }];
            runtime.tick(101);
            expect(cow.instance.noActionTime).toBe(1);
        });

        it('keeps a named mob from idling with no player near, as Java keeps a mob that must persist', () => {
            const world = new TestEntityWorld();
            const { runtime } = runtimeOf(world);
            const named = runtime.spawn('minecraft:cow', GROUND);
            const unnamed = runtime.spawn('minecraft:cow', { ...GROUND, x: 4 });
            if (named === undefined || unnamed === undefined) throw new Error('the fixture declares no minecraft:cow');
            named.body.nameTag = 'Daisy';

            for (let tick = 0; tick < 150; tick += 1) runtime.tick(tick);

            // Reset before the tick counts it, as near a player.
            expect(named.instance.noActionTime).toBe(1);
            expect(unnamed.instance.noActionTime).toBe(150);
        });
    });

    describe('peaceful', () => {
        it('discards a mob Java keeps out of peaceful on its next tick, named or not, and keeps the rest', () => {
            const world = new TestEntityWorld({
                players: [{ id: 99, identifier: 'minecraft:player', position: { x: 2, y: FLOOR_Y + 1, z: 0 } }]
            });
            const { runtime } = entityFixture(
                world,
                {},
                {
                    'minecraft:zombie': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:nameable': {},
                            'minecraft:collision_box': { width: 0.6, height: 1.95 }
                        }
                    }
                }
            );
            const zombie = runtime.spawn('minecraft:zombie', GROUND);
            const cow = runtime.spawn('minecraft:cow', GROUND);
            if (zombie === undefined || cow === undefined) throw new Error('the fixture declares no zombie or cow');
            runtime.nameEntity(zombie.id, 'Kept');

            runtime.tick(1);
            expect(zombie.removed).toBeUndefined();

            // Java's `Mob.checkDespawn` discards it before any persistence rule, which a name is.
            world.difficulty = 'peaceful';
            runtime.tick(2);

            expect(zombie.removed).toBeDefined();
            expect(cow.removed).toBeUndefined();
        });
    });

    describe('warden sonic boom', () => {
        it('routes a hit on a host-owned player through the host effect seam', () => {
            const player: ContentEntity = {
                id: 99,
                identifier: 'minecraft:player',
                position: { x: 0.5, y: FLOOR_Y + 1, z: 8.5 }
            };
            const world = new TestEntityWorld({ players: [player] });
            const { runtime } = entityFixture(
                world,
                {},
                {
                    'minecraft:warden': {
                        components: {
                            'minecraft:health': { value: 500, max: 500 },
                            'minecraft:collision_box': { width: 0.9, height: 2.9 }
                        }
                    }
                }
            );
            const warden = runtime.spawn('minecraft:warden', GROUND);
            if (warden === undefined) throw new Error('the fixture declares no minecraft:warden');

            runtime.sonicBoom(warden.body, player.id);

            expect(world.sonicBoomHits).toHaveLength(1);
            expect(world.sonicBoomHits[0]).toMatchObject({ id: player.id, amount: 10, sourceId: warden.id });
            expect(
                Math.hypot(
                    world.sonicBoomHits[0]!.impulse.x,
                    world.sonicBoomHits[0]!.impulse.y - 0.5,
                    world.sonicBoomHits[0]!.impulse.z
                )
            ).toBeCloseTo(2.5);
        });
    });

    describe('event effects', () => {
        it('routes data-defined sounds, particles, and vibrations through the world', () => {
            const world = new TestEntityWorld();
            const { runtime, reports } = entityFixture(
                world,
                {},
                {
                    'jsprismarine:effectful': {
                        components: { 'minecraft:health': { value: 20, max: 20 } },
                        events: {
                            'jsprismarine:world_effects': {
                                play_sound: { sound: 'mob.cow.say' },
                                emit_particle: { particle: 'minecraft:entity_effect' },
                                emit_vibration: { vibration: 'entity_interact' }
                            }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:effectful', GROUND);
            if (entity === undefined) throw new Error('the fixture declares no entity with world effects');

            entity.instance.fire('jsprismarine:world_effects');
            runtime.tick(1);

            expect(world.sounds).toEqual(['mob.cow.say']);
            expect(world.particles).toEqual(['minecraft:entity_effect']);
            expect(world.gameEvents).toEqual([
                {
                    event: 'minecraft:entity_interact',
                    at: { x: 0, y: FLOOR_Y + 1, z: 0 },
                    sourceId: entity.id
                }
            ]);
            expect(reports).toEqual([]);
        });

        it("plays an ambient call as the entity's own level sound event, which a client voices by its type", () => {
            const world = new TestEntityWorld();
            const { runtime, reports } = entityFixture(
                world,
                {},
                {
                    'jsprismarine:caller': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            // Due every tick, so the first tick plays it.
                            'minecraft:ambient_sound_interval': { value: 0.05, range: 0, event_name: 'ambient' }
                        },
                        events: { 'jsprismarine:growl': { play_sound: { sound: 'mad' } } }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:caller', GROUND);
            if (entity === undefined) throw new Error('the fixture declares no calling entity');

            runtime.tick(1);
            entity.instance.fire('jsprismarine:growl');
            runtime.tick(1);

            expect(world.entitySounds.slice(0, 2)).toEqual([
                { id: entity.id, event: LevelSoundEvent.AMBIENT },
                { id: entity.id, event: LevelSoundEvent.MAD }
            ]);
            expect(world.sounds).toEqual([]);
            expect(reports).toEqual([]);
        });

        it('drops the equipment slot an entity event names', () => {
            const world = new TestEntityWorld();
            const { runtime, reports } = entityFixture(
                world,
                {},
                {
                    'jsprismarine:dropper': {
                        components: { 'minecraft:health': { value: 20, max: 20 } },
                        events: {
                            'jsprismarine:drop_hand': {
                                drop_item: { slot: 'slot.weapon.mainhand' }
                            }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:dropper', GROUND);
            if (entity === undefined) throw new Error('the fixture declares no entity with a drop event');
            equip(entity.body, { mainhand: { identifier: 'minecraft:stick', count: 1 } }, runtime.content());

            entity.instance.fire('jsprismarine:drop_hand');
            runtime.tick(1);

            expect(world.drops).toEqual([{ position: GROUND, item: { identifier: 'minecraft:stick', count: 1 } }]);
            expect(equipmentOf(entity.body).mainhand).toBeUndefined();
            expect(reports).toEqual([]);
        });

        it('executes a data-defined event on the entity’s home block', () => {
            const world = new TestEntityWorld();
            const { runtime } = entityFixture(
                world,
                {},
                {
                    'jsprismarine:home_block_sender': {
                        components: { 'minecraft:health': { value: 20, max: 20 } },
                        events: {
                            'jsprismarine:touch_home': {
                                set_home_position: {},
                                execute_event_on_home_block: { event: 'jsprismarine:on_touch' }
                            }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:home_block_sender', GROUND);
            if (entity === undefined) throw new Error('the fixture declares no entity with a home-block event');

            entity.instance.fire('jsprismarine:touch_home');
            runtime.tick(1);

            expect(world.entityEvents).toEqual([
                {
                    at: GROUND,
                    source: { id: entity.id, identifier: 'jsprismarine:home_block_sender', position: GROUND },
                    name: 'jsprismarine:on_touch'
                }
            ]);
        });
    });

    describe('neighbor queries', () => {
        it('returns family-filtered neighbors once and in spawn order', () => {
            const { runtime } = runtimeOf();
            const first = runtime.spawn('minecraft:cow', { x: 32, y: FLOOR_Y + 1, z: 0 });
            const second = runtime.spawn('minecraft:cow', { x: 0, y: FLOOR_Y + 1, z: 0 });
            if (first === undefined || second === undefined) throw new Error('the fixture declares no cow');

            const center = { x: 16, y: FLOOR_Y + 1, z: 0 };
            expect(runtime.near(center, 32, ['mob'])).toEqual([first, second]);
            expect(runtime.near(center, 32, ['mob', 'cow'])).toEqual([first, second]);
            expect(runtime.near(center, 32, ['mob', 'mob'])).toEqual([first, second]);
            expect(runtime.near(center, 32, ['undeclared'])).toEqual([]);
            expect(runtime.near(center, 32, [])).toEqual([]);
        });

        it('answers in ascending runtime id order after a move reorders a cell', () => {
            const { runtime } = runtimeOf();
            const first = runtime.spawn('minecraft:cow', { x: 0.5, y: FLOOR_Y + 1, z: 0.5 });
            const second = runtime.spawn('minecraft:cow', { x: 32.5, y: FLOOR_Y + 1, z: 0.5 });
            if (first === undefined || second === undefined) throw new Error('the fixture declares no cow');

            // Into the second cow's cell, where it lands behind the second cow in the cell's list.
            first.body.position = { x: 33.5, y: FLOOR_Y + 1, z: 0.5 };

            const center = { x: 33, y: FLOOR_Y + 1, z: 0.5 };
            expect(runtime.near(center, 4)).toEqual([first, second]);
            expect(runtime.inBox({ x: 30, y: FLOOR_Y, z: -2 }, { x: 36, y: FLOOR_Y + 4, z: 3 })).toEqual([
                first,
                second
            ]);
        });
    });

    describe('block queries', () => {
        it('treats an empty identifier list as match-all and keeps nearest-first order', () => {
            const world = new TestEntityWorld();
            world.setBlock({ x: 0, y: FLOOR_Y + 1, z: 0 }, 'minecraft:stone');
            world.setBlock({ x: 1, y: FLOOR_Y + 1, z: 0 }, 'minecraft:stone');
            const { runtime } = runtimeOf(world);
            const center = { x: 0.1, y: FLOOR_Y + 1, z: 0.1 };
            const query = { range: 1, height: 0 };

            const withoutIdentifiers = runtime.blocks(center, query);
            const withEmptyIdentifiers = runtime.blocks(center, { ...query, identifiers: [] });
            const distances = withEmptyIdentifiers.map(({ position }) =>
                Math.hypot(position.x - center.x, position.y - center.y, position.z - center.z)
            );

            expect(withEmptyIdentifiers).toEqual(withoutIdentifiers);
            expect(withEmptyIdentifiers[0]?.position).toEqual({ x: 0, y: FLOOR_Y + 1, z: 0 });
            expect(distances).toEqual([...distances].sort((a, b) => a - b));
        });

        it('returns the same nearest block as the full sort across generated query boxes and ties', () => {
            const world = new TestEntityWorld();
            for (let x = -5; x <= 5; x += 1) {
                for (let y = FLOOR_Y - 2; y <= FLOOR_Y + 3; y += 1) {
                    for (let z = -5; z <= 5; z += 1) {
                        world.setBlock({ x, y, z }, (x + y + z) % 2 === 0 ? 'minecraft:stone' : 'minecraft:dirt');
                    }
                }
            }
            const { runtime } = runtimeOf(world);
            const centers = [
                { x: 0.1, y: FLOOR_Y + 1.2, z: 0.1 },
                { x: 1.7, y: FLOOR_Y + 2.8, z: -1.4 },
                { x: -2.2, y: FLOOR_Y - 0.1, z: 2.6 }
            ];

            for (const center of centers) {
                for (const range of [0, 1, 2, 3]) {
                    for (const height of [0, 1, 2]) {
                        const query = { identifiers: ['minecraft:stone'], range, height };
                        const complete = runtime.blocks(center, query);
                        expect(runtime.blocks(center, { ...query, limit: 1 })).toEqual(complete.slice(0, 1));
                    }
                }
            }

            const tiedWorld = new TestEntityWorld();
            tiedWorld.setBlock({ x: -1, y: FLOOR_Y + 1, z: 0 }, 'minecraft:stone');
            tiedWorld.setBlock({ x: 1, y: FLOOR_Y + 1, z: 0 }, 'minecraft:stone');
            const { runtime: tiedRuntime } = runtimeOf(tiedWorld);
            const center = { x: 0, y: FLOOR_Y + 1, z: 0 };
            const query = { identifiers: ['minecraft:stone'], range: 1, height: 0 };
            const complete = tiedRuntime.blocks(center, query);

            expect(complete[0]?.position).toEqual({ x: -1, y: FLOOR_Y + 1, z: 0 });
            expect(tiedRuntime.blocks(center, { ...query, limit: 1 })).toEqual(complete.slice(0, 1));
        });
    });

    describe('entity facts', () => {
        it('reads a type’s stats off its definition rather than off a table', () => {
            const { runtime } = runtimeOf();
            const cow = runtime.typeFacts().get('minecraft:cow');

            expect(cow).toMatchObject({
                identifier: 'minecraft:cow',
                box: { width: 0.9, height: 1.3 },
                health: 10,
                attackDamage: 2,
                knockbackResistance: 0.25,
                followRange: 24,
                families: ['cow', 'mob'],
                lootTable: 'loot_tables/entities/cow.json'
            });
        });

        it('has no facts at all for a type no pack declared', () => {
            const { runtime } = runtimeOf();

            expect(runtime.typeFacts().get('minecraft:wither')).toBeUndefined();
        });
    });

    describe('component-derived caches', () => {
        it('refreshes frozen families, boxes, navigation profiles, and physics after a group change', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:changing_facts': {
                        components: { 'minecraft:health': { value: 20, max: 20 } },
                        component_groups: {
                            initial: {
                                'minecraft:collision_box': { width: 0.6, height: 1.8 },
                                'minecraft:type_family': { family: ['before'] },
                                'minecraft:physics': {}
                            },
                            changed: {
                                'minecraft:collision_box': { width: 2, height: 3 },
                                'minecraft:type_family': { family: ['after'] },
                                'minecraft:physics': { has_gravity: true, has_collision: false },
                                'minecraft:navigation.fly': {},
                                // A parrot's flight, which still falls; a hovering flyer would not.
                                'minecraft:movement.fly': {},
                                'minecraft:can_fly': {}
                            }
                        },
                        events: {
                            'minecraft:entity_spawned': { add: { component_groups: ['initial'] } },
                            'jsprismarine:change_facts': {
                                remove: { component_groups: ['initial'] },
                                add: { component_groups: ['changed'] }
                            }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:changing_facts', GROUND);
            if (entity === undefined) throw new Error('the fixture declares no component-change entity');

            const initialToken = entity.instance.componentSetToken;
            const initialFamilies = entity.instance.families();
            const initialBox = entity.facts.box;
            const initialProfile = navigationProfile(entity.instance);
            expect(Object.isFrozen(initialFamilies)).toBe(true);
            expect(entity.instance.families()).toBe(initialFamilies);
            expect(entity.facts.box).toBe(initialBox);
            expect(navigationProfile(entity.instance)).toBe(initialProfile);
            expect(initialProfile.kind).toBe('walk');

            entity.instance.fire('jsprismarine:change_facts');
            const initialY = entity.position.y;
            runtime.tick(1);

            const changedFamilies = entity.instance.families();
            const changedProfile = navigationProfile(entity.instance);
            expect(entity.instance.componentSetToken).not.toBe(initialToken);
            expect(Object.isFrozen(changedFamilies)).toBe(true);
            expect(changedFamilies).toEqual(['after']);
            expect(changedFamilies).not.toBe(initialFamilies);
            expect(entity.facts.box).toEqual({ width: 2, height: 3 });
            expect(entity.facts.box).not.toBe(initialBox);
            expect(changedProfile.kind).toBe('fly');
            expect(changedProfile).not.toBe(initialProfile);
            expect(entity.position.y).toBeLessThan(initialY);
        });
    });

    describe('gravity', () => {
        const flyer = (components: Record<string, unknown>) =>
            entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:flyer': {
                        components: {
                            'minecraft:health': { value: 10, max: 10 },
                            'minecraft:collision_box': { width: 1, height: 1 },
                            'minecraft:physics': {},
                            'minecraft:can_fly': {},
                            ...components
                        }
                    }
                }
            ).runtime;
        const aloft = { x: 0, y: FLOOR_Y + 10, z: 0 };

        it('keeps a flyer that hovers in place in the air, as a ghast', () => {
            const runtime = flyer({ 'minecraft:navigation.float': {} });
            const ghast = runtime.spawn('jsprismarine:flyer', aloft);
            if (ghast === undefined) throw new Error('the fixture declares no flyer');

            runtime.tick(20);

            expect(ghast.position.y).toBe(aloft.y);
        });

        it('lets a flyer with movement.fly flutter down, as a parrot', () => {
            const runtime = flyer({ 'minecraft:navigation.fly': {}, 'minecraft:movement.fly': {} });
            const parrot = runtime.spawn('jsprismarine:flyer', aloft);
            if (parrot === undefined) throw new Error('the fixture declares no flyer');

            runtime.tick(20);

            expect(parrot.position.y).toBeLessThan(aloft.y);
        });
    });

    describe('position-dependent filter facts', () => {
        it('feeds world light into brightness filters used by environment sensors', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld({ lightLevel: 15 }),
                {},
                {
                    'jsprismarine:brightness_probe': {
                        components: {
                            'minecraft:environment_sensor': {
                                triggers: {
                                    event: 'jsprismarine:bright',
                                    filters: {
                                        all_of: [
                                            { test: 'light_level', operator: '==', value: 15 },
                                            { test: 'is_brightness', operator: '>', value: 0.49 }
                                        ]
                                    }
                                }
                            }
                        },
                        component_groups: { bright: { 'minecraft:persistent': {} } },
                        events: { 'jsprismarine:bright': { add: { component_groups: ['bright'] } } }
                    }
                }
            );
            const probe = runtime.spawn('jsprismarine:brightness_probe', GROUND);
            if (probe === undefined) throw new Error('the fixture declares no brightness probe');

            const view = probe.instance.filterContext().self;
            expect(view.measure?.('light_level')).toBe(15);
            expect(view.measure?.('is_brightness')).toBe(1);

            runtime.tick(1);
            runtime.tick(2);

            expect(probe.instance.hasComponent('minecraft:persistent')).toBe(true);
        });
    });

    describe('spawning', () => {
        it('runs the spawn event for the cause, and only that one', () => {
            const { runtime } = runtimeOf();

            const spawned = runtime.spawn('jsprismarine:hatchling', GROUND);
            const born = runtime.spawn('jsprismarine:hatchling', GROUND, { cause: 'born' });

            expect(spawned?.instance.activeComponentGroups()).toEqual(['hatched']);
            expect(born?.instance.activeComponentGroups()).toEqual(['grown']);
        });

        it('replaces the built-in spawn event with the one the caller names', () => {
            const { runtime } = runtimeOf();

            const named = runtime.spawn('jsprismarine:hatchling', GROUND, { event: 'jsprismarine:named_spawn' });

            expect(named?.instance.activeComponentGroups()).toEqual(['grown', 'hatched']);
        });

        it('applies what the spawn event did to the entity’s own state', () => {
            const { runtime } = runtimeOf();

            const born = runtime.spawn('jsprismarine:hatchling', GROUND, { cause: 'born' });

            // The `grown` group replaces the base `minecraft:health`, which is the whole point
            // of a component group being a state machine rather than a patch.
            expect(born?.instance.attributes.get('health')?.max).toBe(12);
        });

        it('refuses a type the content declares nothing for, and says so', () => {
            const { runtime, reports } = runtimeOf();

            expect(runtime.spawn('minecraft:wither', GROUND)).toBeUndefined();
            expect(reports.join('\n')).toContain('minecraft:wither');
        });

        it('gives every entity a runtime id of its own', () => {
            const { runtime } = runtimeOf();

            const first = runtime.spawn('minecraft:cow', GROUND);
            const second = runtime.spawn('minecraft:cow', GROUND);

            expect(first?.id).not.toBe(second?.id);
            expect(runtime.entities().toArray()).toHaveLength(2);
        });

        it('announces each entity once its spawn event has run', () => {
            const { runtime, spawned } = runtimeOf();

            runtime.spawn('jsprismarine:hatchling', GROUND);

            expect(spawned).toHaveLength(1);
            expect(spawned[0]?.instance.activeComponentGroups()).toEqual(['hatched']);
        });

        it('announces each removal with the reason it was given', () => {
            const { runtime, removed } = runtimeOf();

            const cow = runtime.spawn('minecraft:cow', GROUND);
            runtime.remove(cow!.id, 'despawn');

            expect(removed).toEqual([{ entity: cow, reason: 'despawn' }]);
        });

        it('keeps a followed entity alive while its chunk is unloaded, and ends it on a death', () => {
            const { runtime } = runtimeOf();
            const cow = runtime.spawn('minecraft:cow', GROUND)!;
            const loose = runtime.spawn('minecraft:cow', GROUND)!;
            runtime.trackIdentity(cow.persistentIdentity);

            runtime.remove(cow.id, 'chunk unload');
            runtime.remove(loose.id, 'chunk unload');

            expect(runtime.isAliveByIdentity(cow.persistentIdentity)).toBe(true);
            expect(runtime.isAliveByIdentity(loose.persistentIdentity)).toBe(false);
        });
    });

    describe('item interactions', () => {
        it('feeds babies through ageable data and advances their growth timer', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:ageable': {
                        components: { 'minecraft:health': { value: 10, max: 10 } },
                        component_groups: {
                            baby: {
                                'minecraft:is_baby': {},
                                'minecraft:ageable': {
                                    duration: 20,
                                    feed_items: [{ item: 'wheat', growth: 0.25, result_item: 'stick' }],
                                    grow_up: { event: 'jsprismarine:grow_up', target: 'self' },
                                    interact_filters: {
                                        all_of: [
                                            { test: 'is_baby' },
                                            { test: 'is_family', subject: 'other', value: 'player' }
                                        ]
                                    }
                                }
                            },
                            adult: { 'minecraft:health': { value: 10, max: 10 } }
                        },
                        events: {
                            'minecraft:entity_born': { add: { component_groups: ['baby'] } },
                            'jsprismarine:grow_up': {
                                add: { component_groups: ['adult'] },
                                remove: { component_groups: ['baby'] }
                            }
                        }
                    },
                    'jsprismarine:player_fixture': {
                        components: { 'minecraft:type_family': { family: ['player'] } }
                    }
                }
            );
            const baby = runtime.spawn('jsprismarine:ageable', GROUND, { cause: 'born' });
            const player = runtime.spawn('jsprismarine:player_fixture', { x: 2, y: 1, z: 2 });
            if (baby === undefined) throw new Error('the fixture declares no ageable entity');
            if (player === undefined) throw new Error('the fixture declares no player');

            expect(runtime.interactWithItem(baby.id, 42, 'minecraft:wheat')).toEqual({ accepted: false });

            expect(runtime.interactWithItem(baby.id, player.id, 'minecraft:wheat')).toEqual({
                accepted: true,
                resultItem: 'minecraft:stick'
            });
            expect(runtime.interactWithItem(baby.id, player.id, 'minecraft:wheat')).toEqual({
                accepted: true,
                resultItem: 'minecraft:stick'
            });

            // Each wheat takes a quarter of the 400-tick duration off, so 200 ticks are left.
            for (let tick = 1; tick <= 199; tick += 1) runtime.tick(tick);
            expect(baby.instance.hasComponent('minecraft:is_baby')).toBe(true);

            runtime.tick(200);
            expect(baby.instance.hasComponent('minecraft:is_baby')).toBe(true);
            runtime.tick(201);
            expect(baby.instance.hasComponent('minecraft:is_baby')).toBe(false);
        });

        it('pauses and resets baby growth through ageable data', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:ageable_controls': {
                        components: {},
                        component_groups: {
                            baby: {
                                'minecraft:is_baby': {},
                                'minecraft:ageable': {
                                    duration: 4,
                                    pause_growth_items: ['golden_dandelion'],
                                    reset_growth_items: ['golden_dandelion', 'clock'],
                                    pause_growth: 'jsprismarine:growth_paused',
                                    reset_growth: { event: 'jsprismarine:growth_reset', target: 'self' },
                                    grow_up: { event: 'jsprismarine:grown', target: 'self' }
                                }
                            },
                            pause_seen: { 'minecraft:persistent': {} },
                            reset_seen: { 'minecraft:fire_immune': {} },
                            adult: {}
                        },
                        events: {
                            'minecraft:entity_born': { add: { component_groups: ['baby'] } },
                            'jsprismarine:growth_paused': { add: { component_groups: ['pause_seen'] } },
                            'jsprismarine:growth_reset': { add: { component_groups: ['reset_seen'] } },
                            'jsprismarine:grown': {
                                add: { component_groups: ['adult'] },
                                remove: { component_groups: ['baby'] }
                            }
                        }
                    }
                }
            );
            const pausedBaby = runtime.spawn('jsprismarine:ageable_controls', GROUND, { cause: 'born' });
            const resetBaby = runtime.spawn('jsprismarine:ageable_controls', GROUND, { cause: 'born' });
            if (pausedBaby === undefined || resetBaby === undefined)
                throw new Error('the fixture declares no ageable baby');

            for (let tick = 1; tick <= 30; tick += 1) runtime.tick(tick);

            expect(runtime.interactWithItem(pausedBaby.id, 42, 'minecraft:golden_dandelion')).toEqual({
                accepted: true
            });
            expect(runtime.interactWithItem(resetBaby.id, 42, 'minecraft:clock')).toEqual({ accepted: true });
            runtime.tick(31);
            expect(pausedBaby.instance.activeComponentGroups()).toContain('pause_seen');
            expect(pausedBaby.instance.activeComponentGroups()).toContain('reset_seen');
            expect(resetBaby.instance.activeComponentGroups()).toContain('reset_seen');

            for (let tick = 32; tick <= 110; tick += 1) runtime.tick(tick);
            expect(resetBaby.instance.hasComponent('minecraft:is_baby')).toBe(true);

            runtime.tick(111);
            expect(resetBaby.instance.hasComponent('minecraft:is_baby')).toBe(false);

            for (let tick = 112; tick <= 131; tick += 1) runtime.tick(tick);
            expect(pausedBaby.instance.hasComponent('minecraft:is_baby')).toBe(true);
        });

        it('drops ageable items when the baby finishes growing', () => {
            const world = new TestEntityWorld();
            const { runtime } = entityFixture(
                world,
                {
                    itemDefinitions: vanillaItemDefinitions().filter(
                        (definition) => definition.identifier === 'minecraft:turtle_scute'
                    )
                },
                {
                    'jsprismarine:ageable_drops': {
                        components: {},
                        component_groups: {
                            baby: {
                                'minecraft:is_baby': {},
                                'minecraft:ageable': {
                                    duration: 0.1,
                                    drop_items: ['turtle_shell_piece'],
                                    grow_up: { event: 'jsprismarine:grown', target: 'self' }
                                }
                            },
                            adult: {}
                        },
                        events: {
                            'minecraft:entity_born': { add: { component_groups: ['baby'] } },
                            'jsprismarine:grown': {
                                add: { component_groups: ['adult'] },
                                remove: { component_groups: ['baby'] }
                            }
                        }
                    }
                }
            );
            const baby = runtime.spawn('jsprismarine:ageable_drops', GROUND, { cause: 'born' });
            if (baby === undefined) throw new Error('the fixture declares no ageable baby');

            runtime.tick(1);
            runtime.tick(2);

            expect(world.drops.map((drop) => drop.item.identifier)).toEqual(['minecraft:turtle_scute']);
            expect(baby.instance.hasComponent('minecraft:is_baby')).toBe(true);

            runtime.tick(3);
            expect(baby.instance.hasComponent('minecraft:is_baby')).toBe(false);
        });

        it('tames an entity from its data and applies its tame event', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:tameable': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:tameable': {
                                probability: 1,
                                tame_items: ['bone'],
                                tame_event: { event: 'jsprismarine:on_tame', target: 'self' }
                            }
                        },
                        component_groups: { tamed: { 'minecraft:is_tamed': {} } },
                        events: { 'jsprismarine:on_tame': { add: { component_groups: ['tamed'] } } }
                    }
                }
            );
            const wolf = runtime.spawn('jsprismarine:tameable', GROUND);
            if (wolf === undefined) throw new Error('the fixture declares no tameable entity');

            expect(runtime.interactWithItem(wolf.id, 42, 'minecraft:bone')).toEqual({ accepted: true });
            expect(wolf.body.owner).toBe(42);
            expect(wolf.instance.hasComponent('minecraft:is_tamed')).toBe(false);

            runtime.tick(1);

            expect(wolf.instance.hasComponent('minecraft:is_tamed')).toBe(true);
        });

        it("picks a spawn event's biome-filtered group from the biome under the entity", () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:biome_wolf': {
                        components: { 'minecraft:health': { value: 8, max: 8 } },
                        component_groups: {
                            plains: { 'minecraft:variant': { value: 1 } },
                            beach: { 'minecraft:variant': { value: 2 } }
                        },
                        events: {
                            'minecraft:entity_spawned': {
                                sequence: [
                                    {
                                        filters: { test: 'has_biome_tag', value: 'minecraft:plains' },
                                        add: { component_groups: ['plains'] }
                                    },
                                    {
                                        filters: { test: 'is_biome', value: 'beach' },
                                        add: { component_groups: ['beach'] }
                                    }
                                ]
                            }
                        }
                    }
                }
            );

            const wolf = runtime.spawn('jsprismarine:biome_wolf', GROUND);

            // The test world's biome is plains, tagged minecraft:plains.
            expect(wolf?.instance.activeComponentGroups()).toEqual(['plains']);
        });

        it('makes a bred newborn with minecraft:trust trust the players who fed its parents', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:fox': {
                        components: {
                            'minecraft:health': { value: 10, max: 10 },
                            'minecraft:breedable': { require_tame: false, breed_items: ['sweet_berries'] }
                        },
                        component_groups: { trusting: { 'minecraft:trust': {} } },
                        events: { 'minecraft:entity_born': { add: { component_groups: ['trusting'] } } }
                    }
                }
            );
            const first = runtime.spawn('jsprismarine:fox', GROUND);
            const second = runtime.spawn('jsprismarine:fox', GROUND);
            if (first === undefined || second === undefined) throw new Error('the fixture declares no fox');
            runtime.interactWithItem(first.id, 42, 'minecraft:sweet_berries');
            runtime.interactWithItem(second.id, 43, 'minecraft:sweet_berries');
            const mate = runtime.mobById(second.id);
            if (mate === undefined) throw new Error('the second fox has no goal view');

            runtime.breedWith(first.body, mate);

            const kit = [...runtime.entities()].find((entity) => entity.id !== first.id && entity.id !== second.id);
            if (kit === undefined) throw new Error('breeding made no kit');
            expect(trustedBy(kit.instance)).toEqual(['player-42', 'player-43']);
            const trusts = kit.instance.filterContext().self.trusts;
            expect(trusts?.({ id: () => 42 })).toBe(true);
            expect(trusts?.({ id: () => 44 })).toBe(false);
            expect(trustedBy(first.instance)).toEqual([]);
        });

        it('seats the riders minecraft:addrider names on the vehicle it spawns with', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:jockey_mount': {
                        components: {
                            'minecraft:health': { value: 16, max: 16 },
                            'minecraft:rideable': {
                                seat_count: 1,
                                family_types: ['rider'],
                                seats: { position: [0, 1, 0] }
                            }
                        },
                        component_groups: {
                            jockey: {
                                'minecraft:addrider': {
                                    riders: [
                                        {
                                            entity_type: 'jsprismarine:jockey_rider',
                                            spawn_event: 'jsprismarine:as_rider'
                                        },
                                        { entity_type: 'jsprismarine:jockey_rider' }
                                    ]
                                }
                            }
                        },
                        events: { 'jsprismarine:with_jockey': { add: { component_groups: ['jockey'] } } }
                    },
                    'jsprismarine:jockey_rider': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:type_family': { family: ['rider'] }
                        },
                        component_groups: { riding: { 'minecraft:is_shaking': {} } },
                        events: { 'jsprismarine:as_rider': { add: { component_groups: ['riding'] } } }
                    }
                }
            );

            const plain = runtime.spawn('jsprismarine:jockey_mount', GROUND);
            if (plain === undefined) throw new Error('the fixture declares no mount');
            expect(runtime.ridersOf(plain.body)).toEqual([]);

            const vehicle = runtime.spawn('jsprismarine:jockey_mount', GROUND, { event: 'jsprismarine:with_jockey' });
            if (vehicle === undefined) throw new Error('the fixture declares no mount');
            const riders = runtime.ridersOf(vehicle.body);
            expect(riders).toHaveLength(1);
            const [rider] = [...runtime.entities()].filter(
                (entity) => entity.identifier === 'jsprismarine:jockey_rider'
            );
            expect(rider?.instance.activeComponentGroups()).toEqual(['riding']);
            expect(riders[0]?.id).toBe(rider?.id);
        });

        it('refuses a spawn its admission check rejects after the spawn event ran', () => {
            const { runtime } = entityFixture(new TestEntityWorld());
            const seen: boolean[] = [];

            const refused = runtime.spawn('jsprismarine:hatchling', GROUND, {
                admit: (entity) => {
                    seen.push(entity.instance.activeComponentGroups().length > 0);
                    return false;
                }
            });

            expect(refused).toBeUndefined();
            expect(seen).toEqual([true]);
            expect([...runtime.entities()]).toEqual([]);
            expect(runtime.spawn('jsprismarine:hatchling', GROUND, { admit: () => true })).toBeDefined();
        });

        it("toggles a tamed pet's sitting when its owner uses an item nothing else takes", () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:pet': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:is_tamed': {},
                            'minecraft:sittable': {}
                        }
                    }
                }
            );
            const pet = runtime.spawn('jsprismarine:pet', GROUND);
            if (pet === undefined) throw new Error('the fixture declares no pet');
            runtime.setOwner(pet.id, 42);
            pet.body.target = 7;

            // Java's Wolf.mobInteract: a stranger's use does nothing, the owner's flips the order.
            expect(runtime.interactWithItem(pet.id, 41, 'minecraft:air')).toEqual({ accepted: false });
            expect(pet.body.sitting).toBe(false);
            expect(runtime.interactWithItem(pet.id, 42, 'minecraft:air')).toEqual({
                accepted: true,
                consumeItem: false
            });
            expect(pet.body.sitting).toBe(true);
            expect(pet.body.target).toBeUndefined();
            expect(runtime.interactWithItem(pet.id, 42, 'minecraft:stick')).toEqual({
                accepted: true,
                consumeItem: false
            });
            expect(pet.body.sitting).toBe(false);
        });

        it('puts an eligible entity in love when fed an item from its data', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:breedable': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:breedable': {
                                require_tame: false,
                                breed_items: [{ item: 'wheat', result_item: 'stick' }]
                            }
                        }
                    }
                }
            );
            const cow = runtime.spawn('jsprismarine:breedable', GROUND);
            if (cow === undefined) throw new Error('the fixture declares no breedable entity');

            expect(runtime.interactWithItem(cow.id, 42, 'minecraft:wheat')).toEqual({
                accepted: true,
                resultItem: 'minecraft:stick'
            });
            expect(cow.body.loveTicks).toBe(600);
            expect(runtime.interactWithItem(cow.id, 42, 'minecraft:stick')).toEqual({ accepted: false });
        });

        it('heals an entity by the amount its healable data declares', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:healable': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:healable': {
                                items: [{ item: 'cooked_beef', heal_amount: 4, result_item: 'stick' }]
                            }
                        }
                    }
                }
            );
            const animal = runtime.spawn('jsprismarine:healable', GROUND);
            if (animal === undefined) throw new Error('the fixture declares no healable entity');
            animal.instance.damage({ cause: 'entity_attack', amount: 8 });

            expect(runtime.interactWithItem(animal.id, 42, 'minecraft:stick')).toEqual({ accepted: false });
            expect(runtime.interactWithItem(animal.id, 42, 'minecraft:cooked_beef')).toEqual({
                accepted: true,
                resultItem: 'minecraft:stick'
            });
            expect(animal.instance.attributes.get('health')?.current).toBe(16);
            expect(runtime.interactWithItem(animal.id, 42, 'minecraft:cooked_beef')).toEqual({
                accepted: true,
                resultItem: 'minecraft:stick'
            });
            expect(animal.instance.attributes.get('health')?.current).toBe(20);
            expect(runtime.interactWithItem(animal.id, 42, 'minecraft:cooked_beef')).toEqual({ accepted: false });
        });

        it('applies a negative interact health amount as damage', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:damaging_interaction': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:interact': { interactions: { health_amount: -4 } }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:damaging_interaction', GROUND);
            if (entity === undefined) throw new Error('the fixture declares no damaging interaction');

            expect(runtime.interactWithItem(entity.id, 42, 'minecraft:stick')).toEqual({
                accepted: true,
                consumeItem: false,
                swing: true
            });
            expect(entity.instance.attributes.get('health')?.current).toBe(16);
        });

        it('hurts by a negative healable amount, so a fatal food kills', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:poisoned_by_food': {
                        components: {
                            'minecraft:health': { value: 6, max: 6 },
                            'minecraft:healable': {
                                force_use: true,
                                items: [{ item: 'cookie', heal_amount: -3.4e38 }]
                            }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:poisoned_by_food', GROUND);
            if (entity === undefined) throw new Error('the fixture declares no healable entity');

            expect(runtime.interactWithItem(entity.id, 42, 'minecraft:cookie')).toEqual({ accepted: true });
            expect(runtime.byId(entity.id)).toBeUndefined();
        });

        it('repairs a damaged entity inventory item and preserves its other stack data', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {
                    itemDefinitions: vanillaItemDefinitions().filter(
                        (definition) => definition.identifier === 'minecraft:diamond_pickaxe'
                    )
                },
                {
                    'jsprismarine:item_repairer': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:inventory': { container_type: 'horse', inventory_size: 1 },
                            'minecraft:interact': {
                                interactions: {
                                    repair_entity_item: { amount: 4, slot: '0' }
                                }
                            }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:item_repairer', GROUND);
            if (entity === undefined) throw new Error('the fixture declares no item repairer');
            setContainerSlot(
                entity.body,
                0,
                {
                    identifier: 'minecraft:diamond_pickaxe',
                    count: 1,
                    damage: 7,
                    customName: 'Field tool',
                    enchantments: { 'minecraft:efficiency': 2 }
                },
                runtime.content()
            );

            expect(runtime.interactWithItem(entity.id, 42, 'minecraft:stick')).toEqual({
                accepted: true,
                consumeItem: false,
                swing: true
            });
            expect(containerOf(entity.body)[0]).toEqual({
                identifier: 'minecraft:diamond_pickaxe',
                count: 1,
                damage: 3,
                customName: 'Field tool',
                enchantments: { 'minecraft:efficiency': 2 }
            });
        });

        it('takes the entity main-hand stack into an empty player hand', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                { itemDefinitions: vanillaItemDefinitions() },
                {
                    'jsprismarine:item_taker': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:inventory': { container_type: 'horse', inventory_size: 1 },
                            'minecraft:interact': { interactions: { take_item: true } }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:item_taker', GROUND);
            if (entity === undefined) throw new Error('the fixture declares no item taker');
            const item = {
                identifier: 'minecraft:diamond_sword',
                count: 1,
                damage: 5,
                customName: 'Returned sword',
                enchantments: { 'minecraft:sharpness': 2 }
            };
            setContainerSlot(entity.body, 0, item, runtime.content());
            entity.body.equipmentInventorySlots.set('mainhand', 0);
            const emptyHand: FilterEntityView = { equipment: () => undefined };

            expect(
                runtime.interactWithItem(entity.id, 42, 'minecraft:air', emptyHand, {
                    identifier: 'minecraft:air',
                    count: 0
                })
            ).toEqual({ accepted: true, consumeItem: false, takenItem: item, swing: true });
            expect(equipmentOf(entity.body).mainhand).toBeUndefined();
            expect(containerOf(entity.body)[0]).toBeUndefined();
        });

        it('checks healable filters and lets force_use accept an item at full health', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:force_use': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:healable': {
                                force_use: true,
                                items: [{ item: 'cookie', heal_amount: 0 }]
                            }
                        }
                    },
                    'jsprismarine:filtered_healing': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:healable': {
                                filters: { test: 'is_baby', value: true },
                                items: [{ item: 'cooked_beef', heal_amount: 4 }]
                            }
                        }
                    }
                }
            );
            const forceUse = runtime.spawn('jsprismarine:force_use', GROUND);
            const filtered = runtime.spawn('jsprismarine:filtered_healing', GROUND);
            if (forceUse === undefined || filtered === undefined)
                throw new Error('the fixture declares no healable entities');
            runtime.hurt(filtered, undefined, 'entity_attack', 8);

            expect(runtime.interactWithItem(forceUse.id, 42, 'minecraft:cookie')).toEqual({ accepted: true });
            expect(runtime.interactWithItem(filtered.id, 42, 'minecraft:cooked_beef')).toEqual({ accepted: false });
            expect(filtered.instance.attributes.get('health')?.current).toBe(12);
        });

        it('returns configured healable item effects with the accepted interaction', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:effect_healing': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:healable': {
                                force_use: true,
                                items: [
                                    {
                                        item: 'cookie',
                                        heal_amount: 0,
                                        effects: [{ name: 'fatal_poison', duration: 1000 }]
                                    }
                                ]
                            }
                        }
                    }
                }
            );
            const effectful = runtime.spawn('jsprismarine:effect_healing', GROUND);
            if (effectful === undefined) throw new Error('the fixture declares no entity with a healable effect');
            expect(runtime.interactWithItem(effectful.id, 42, 'minecraft:cookie')).toEqual({
                accepted: true,
                statusEffects: [{ id: 'fatal_poison', durationTicks: 20_000, amplifier: 0 }]
            });
        });

        it('returns the configured result item after a successful tame', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:bucket_tamer': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:tameable': {
                                probability: 1,
                                tame_items: [{ item: 'milk_bucket', result_item: 'bucket' }]
                            }
                        }
                    }
                }
            );
            const animal = runtime.spawn('jsprismarine:bucket_tamer', GROUND);
            if (animal === undefined) throw new Error('the fixture declares no tameable entity');

            expect(runtime.interactWithItem(animal.id, 42, 'minecraft:milk_bucket')).toEqual({
                accepted: true,
                resultItem: 'minecraft:bucket'
            });
            expect(animal.body.owner).toBe(42);
        });

        it('matches data-defined entity interactions, fires their event, and transforms the held item', () => {
            const world = new TestEntityWorld();
            const { runtime } = entityFixture(
                world,
                {},
                {
                    'jsprismarine:interactable': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:interact': {
                                interactions: [
                                    {
                                        on_interact: {
                                            filters: {
                                                all_of: [
                                                    { test: 'is_family', subject: 'other', value: 'player' },
                                                    {
                                                        test: 'has_equipment',
                                                        subject: 'other',
                                                        domain: 'hand',
                                                        value: 'bucket:0'
                                                    }
                                                ]
                                            },
                                            event: 'jsprismarine:interacted',
                                            target: 'self'
                                        },
                                        use_item: true,
                                        transform_to_item: 'bucket:1',
                                        play_sounds: 'milk'
                                    },
                                    {
                                        on_interact: {
                                            filters: {
                                                test: 'has_equipment',
                                                subject: 'other',
                                                domain: 'hand',
                                                value: 'stick:0'
                                            }
                                        },
                                        play_sounds: ['armor.equip_generic', 'saddle']
                                    }
                                ]
                            }
                        },
                        component_groups: { interacted: { 'minecraft:persistent': {} } },
                        events: { 'jsprismarine:interacted': { add: { component_groups: ['interacted'] } } }
                    }
                }
            );
            const animal = runtime.spawn('jsprismarine:interactable', GROUND);
            if (animal === undefined) throw new Error('the fixture declares no interactable entity');
            const playerView = (itemIdentifier: string): FilterEntityView => ({
                names: (name) => (name === 'is_family' ? ['player'] : undefined),
                equipment: (slot) => (slot === 'hand' ? { identifier: () => itemIdentifier, data: () => 0 } : undefined)
            });

            expect(runtime.interactWithItem(animal.id, 42, 'minecraft:bucket', playerView('minecraft:bucket'))).toEqual(
                {
                    accepted: true,
                    resultItem: 'minecraft:milk_bucket',
                    consumeItem: true,
                    swing: true
                }
            );
            expect(runtime.interactWithItem(animal.id, 42, 'minecraft:stick', playerView('minecraft:stick'))).toEqual({
                accepted: true,
                consumeItem: false,
                swing: true
            });
            expect(runtime.interactWithItem(animal.id, 42, 'minecraft:apple', playerView('minecraft:apple'))).toEqual({
                accepted: false
            });
            // Each a level sound event, which plays as the entity's own.
            expect(world.entitySounds).toEqual([
                { id: animal.id, event: LevelSoundEvent.MILK },
                { id: animal.id, event: LevelSoundEvent.ARMOR_EQUIP_GENERIC },
                { id: animal.id, event: LevelSoundEvent.SADDLE }
            ]);
            expect(world.sounds).toEqual([]);

            runtime.tick(1);

            expect(animal.instance.hasComponent('minecraft:persistent')).toBe(true);
        });

        it('answers a wild mount refusing a saddle as a refusal that keeps the item', () => {
            const world = new TestEntityWorld();
            const { runtime } = entityFixture(
                world,
                {},
                {
                    'jsprismarine:wild_mount': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:tamemount': {
                                min_temper: 0,
                                max_temper: 100,
                                feed_items: [{ item: 'wheat', temper_mod: 3 }],
                                auto_reject_items: [{ item: 'saddle' }]
                            }
                        }
                    }
                }
            );
            const mount = runtime.spawn('jsprismarine:wild_mount', GROUND);
            if (mount === undefined) throw new Error('the fixture declares no wild mount');

            // Java's Horse.mobInteract makes an untamed horse mad and takes nothing: the caller
            // hears no, and that the click is spent on the refusal.
            expect(runtime.interactWithItem(mount.id, 42, 'minecraft:saddle')).toEqual({
                accepted: false,
                refused: true
            });
            expect(world.entitySounds).toEqual([{ id: mount.id, event: LevelSoundEvent.MAD }]);
            expect(equipmentOf(mount.body)).toEqual({});
        });

        it('equips and drops inventory slots through data-driven interactions and filters', () => {
            const world = new TestEntityWorld();
            const { runtime, reports } = entityFixture(
                world,
                {
                    itemDefinitions: vanillaItemDefinitions().filter(
                        (definition) =>
                            definition.identifier === 'minecraft:iron_horse_armor' ||
                            definition.identifier === 'minecraft:diamond_pickaxe'
                    )
                },
                {
                    'jsprismarine:horse': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:inventory': { container_type: 'horse', inventory_size: 2 },
                            'minecraft:interact': {
                                interactions: [
                                    {
                                        equip_item_slot: '1',
                                        on_interact: {
                                            filters: {
                                                all_of: [
                                                    { test: 'is_family', subject: 'other', value: 'player' },
                                                    { test: 'is_sneak_held', subject: 'other', value: false },
                                                    {
                                                        test: 'has_equipment',
                                                        subject: 'other',
                                                        domain: 'hand',
                                                        value: 'iron_horse_armor'
                                                    }
                                                ]
                                            }
                                        }
                                    },
                                    {
                                        drop_item_slot: '1',
                                        drop_item_y_offset: 0.75,
                                        on_interact: {
                                            filters: {
                                                all_of: [
                                                    {
                                                        test: 'has_equipment',
                                                        subject: 'self',
                                                        domain: 'inventory',
                                                        value: 'iron_horse_armor'
                                                    },
                                                    {
                                                        test: 'has_equipment_tag',
                                                        subject: 'self',
                                                        domain: 'inventory',
                                                        value: 'minecraft:is_pickaxe'
                                                    },
                                                    {
                                                        test: 'has_item_with_component',
                                                        subject: 'self',
                                                        value: 'minecraft:tool'
                                                    },
                                                    {
                                                        test: 'actor_has_item_with_enchantment_in_slot',
                                                        subject: 'self',
                                                        domain: 'inventory',
                                                        value: 'minecraft:efficiency'
                                                    },
                                                    {
                                                        test: 'has_damaged_equipment',
                                                        subject: 'self',
                                                        domain: 'inventory',
                                                        value: 'minecraft:diamond_pickaxe'
                                                    }
                                                ]
                                            }
                                        }
                                    }
                                ]
                            }
                        }
                    }
                }
            );
            const horse = runtime.spawn('jsprismarine:horse', GROUND);
            if (horse === undefined) throw new Error('the fixture declares no inventory horse');
            const playerView: FilterEntityView = {
                names: (name) => (name === 'is_family' ? ['player'] : undefined),
                flag: (name) => (name === 'is_sneak_held' ? false : undefined),
                equipment: (slot, index) =>
                    slot === 'hand' && index === 0
                        ? { identifier: () => 'minecraft:iron_horse_armor', data: () => 0 }
                        : undefined
            };
            const heldItem = { identifier: 'minecraft:iron_horse_armor', count: 1, meta: 0 };
            setContainerSlot(
                horse.body,
                0,
                {
                    identifier: 'minecraft:diamond_pickaxe',
                    count: 1,
                    damage: 3,
                    enchantments: { 'minecraft:efficiency': 1 }
                },
                runtime.content()
            );

            expect(runtime.interactWithItem(horse.id, 42, heldItem.identifier, playerView, heldItem)).toEqual({
                accepted: true,
                consumeItem: true,
                swing: true
            });
            // Kept as a stack, which leaves out an aux value of zero.
            const kept = { identifier: 'minecraft:iron_horse_armor', count: 1 };
            expect(containerOf(horse.body)[1]).toEqual(kept);
            expect(equipmentOf(horse.body).body).toEqual(kept);
            // One stack: the body slot reads the inventory slot, and its own slot stays empty.
            expect(horse.body.inventory.container('body').get(0)).toBeNull();
            expect(horse.body.equipmentInventorySlots.get('body')).toBe(1);
            expect(horse.instance.filterContext().self.equipment?.('inventory', 1)?.identifier()).toBe(
                'minecraft:iron_horse_armor'
            );
            expect(horse.instance.filterContext().self.slotFill?.('inventory')).toEqual({ filled: 2, capacity: 2 });

            expect(runtime.interactWithItem(horse.id, 42, 'minecraft:stick')).toEqual({
                accepted: true,
                consumeItem: false,
                swing: true
            });
            expect(containerOf(horse.body)[1]).toBeUndefined();
            expect(equipmentOf(horse.body).body).toBeUndefined();
            expect(world.drops).toEqual([{ position: { x: GROUND.x, y: GROUND.y + 0.75, z: GROUND.z }, item: kept }]);

            // The body slot still points at the empty inventory slot: equipping into it keeps the armor.
            horse.body.equipmentInventorySlots.set('body', 1);
            expect(runtime.interactWithItem(horse.id, 42, heldItem.identifier, playerView, heldItem).accepted).toBe(
                true
            );
            expect(containerOf(horse.body)[1]).toEqual(kept);
            expect(equipmentOf(horse.body).body).toEqual(kept);
            expect(world.drops).toHaveLength(1);
            expect(reports).toEqual([]);
        });

        it('gives the held stack to an entity main hand without a use_item flag', () => {
            const world = new TestEntityWorld();
            const { runtime } = entityFixture(
                world,
                {},
                {
                    'jsprismarine:item_giver': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:interact': { interactions: { give_item: true } }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:item_giver', GROUND);
            if (entity === undefined) throw new Error('the fixture declares no item-giving entity');
            equip(entity.body, { mainhand: { identifier: 'minecraft:bow', count: 1 } }, runtime.content());

            expect(
                runtime.interactWithItem(entity.id, 42, 'minecraft:stick', undefined, {
                    identifier: 'minecraft:stick',
                    count: 4,
                    customName: 'Given stick'
                })
            ).toEqual({ accepted: true, consumeItem: true, swing: true });
            expect(equipmentOf(entity.body).mainhand).toEqual({
                identifier: 'minecraft:stick',
                count: 1,
                customName: 'Given stick'
            });
            expect(world.drops).toEqual([{ position: GROUND, item: { identifier: 'minecraft:bow', count: 1 } }]);
        });

        it('emits the vibration declared by a successful data-defined interaction', () => {
            const world = new TestEntityWorld();
            const { runtime, reports } = entityFixture(
                world,
                {},
                {
                    'jsprismarine:vibration_interaction': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:interact': {
                                interactions: { vibration: 'shear' }
                            }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:vibration_interaction', GROUND);
            if (entity === undefined) throw new Error('the fixture declares no entity with an interaction vibration');

            expect(runtime.interactWithItem(entity.id, 42, 'minecraft:shears')).toEqual({
                accepted: true,
                consumeItem: false,
                swing: true
            });
            expect(world.gameEvents).toEqual([
                {
                    event: 'minecraft:shear',
                    at: GROUND,
                    sourceId: 42
                }
            ]);
            expect(reports).toEqual([]);
        });

        it('spawns the entities declared by a successful data-defined interaction', () => {
            const { runtime, reports } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:interaction_spawner': {
                        components: {
                            'minecraft:interact': {
                                interactions: {
                                    spawn_entities: ['interaction_child', 'jsprismarine:interaction_child'],
                                    use_item: true
                                }
                            }
                        }
                    },
                    'minecraft:interaction_child': { components: {} },
                    'jsprismarine:interaction_child': { components: {} }
                }
            );
            const spawner = runtime.spawn('jsprismarine:interaction_spawner', GROUND);
            if (spawner === undefined) throw new Error('the fixture declares no interaction spawner');

            expect(runtime.interactWithItem(spawner.id, 42, 'minecraft:stick')).toEqual({
                accepted: true,
                consumeItem: true,
                swing: true
            });
            expect(
                runtime
                    .entities()
                    .toArray()
                    .map((entity) => entity.identifier)
                    .sort()
            ).toEqual([
                'jsprismarine:interaction_child',
                'jsprismarine:interaction_spawner',
                'minecraft:interaction_child'
            ]);
            expect(reports).toEqual([]);
        });

        it('enforces each data-defined interaction cooldown per entity', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:cooldown_interaction': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:interact': {
                                interactions: { use_item: true, cooldown: 0.1 }
                            }
                        }
                    },
                    'jsprismarine:attacked_interaction': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:damage_sensor': {
                                triggers: [{ cause: 'entity_attack', deals_damage: 'yes' }]
                            },
                            'minecraft:interact': {
                                interactions: { use_item: true, cooldown_after_being_attacked: 0.1 }
                            }
                        }
                    }
                }
            );
            const cooling = runtime.spawn('jsprismarine:cooldown_interaction', GROUND);
            const independent = runtime.spawn('jsprismarine:cooldown_interaction', GROUND);
            const attacked = runtime.spawn('jsprismarine:attacked_interaction', GROUND);
            if (cooling === undefined || independent === undefined || attacked === undefined)
                throw new Error('the fixture declares no interaction cooldown entities');

            expect(runtime.interactWithItem(cooling.id, 42, 'minecraft:stick')).toEqual({
                accepted: true,
                consumeItem: true,
                swing: true
            });
            expect(runtime.interactWithItem(independent.id, 42, 'minecraft:stick')).toEqual({
                accepted: true,
                consumeItem: true,
                swing: true
            });
            expect(runtime.interactWithItem(cooling.id, 42, 'minecraft:stick')).toEqual({ accepted: false });
            runtime.tick(1);
            expect(runtime.interactWithItem(cooling.id, 42, 'minecraft:stick')).toEqual({ accepted: false });
            runtime.tick(2);
            expect(runtime.interactWithItem(cooling.id, 42, 'minecraft:stick')).toEqual({
                accepted: true,
                consumeItem: true,
                swing: true
            });

            attacked.instance.damage({ cause: 'entity_attack', amount: 1 });
            expect(runtime.interactWithItem(attacked.id, 42, 'minecraft:stick')).toEqual({ accepted: false });
            runtime.tick(3);
            expect(runtime.interactWithItem(attacked.id, 42, 'minecraft:stick')).toEqual({ accepted: false });
            runtime.tick(4);
            expect(runtime.interactWithItem(attacked.id, 42, 'minecraft:stick')).toEqual({
                accepted: true,
                consumeItem: true,
                swing: true
            });
        });
    });

    describe('physics', () => {
        it('indexes large boxes across overlapped cells and refreshes their order, movement, size, and removal', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:changing_box': {
                        components: {
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:physics': { has_gravity: false },
                            'minecraft:pushable': { is_pushable: false }
                        },
                        component_groups: { large: { 'minecraft:collision_box': { width: 10, height: 4 } } },
                        events: { make_large: { add: { component_groups: ['large'] } } }
                    }
                }
            );
            const large = runtime.spawn(
                'jsprismarine:changing_box',
                { x: 4.5, y: GROUND.y, z: 0 },
                { event: 'make_large' }
            );
            const small = runtime.spawn('jsprismarine:changing_box', { x: 0.25, y: GROUND.y, z: 0 });
            if (large === undefined || small === undefined) throw new Error('the fixture declares no changing boxes');

            const around = (x: number) =>
                runtime.inBox({ x: x - 0.25, y: GROUND.y, z: -0.25 }, { x: x + 0.25, y: GROUND.y + 1, z: 0.25 });

            expect(around(0).map((entity) => entity.id)).toEqual([large.id, small.id]);

            large.body.position = { ...large.position, x: 24.5 };
            expect(around(0).map((entity) => entity.id)).toEqual([small.id]);
            expect(around(24.5).map((entity) => entity.id)).toEqual([large.id]);

            runtime.remove(large.id, 'test removal');
            expect(around(24.5)).toEqual([]);

            const growing = runtime.spawn('jsprismarine:changing_box', { x: 4.5, y: GROUND.y, z: 0 });
            if (growing === undefined) throw new Error('the fixture declares no growing box');
            expect(around(0).map((entity) => entity.id)).toEqual([small.id]);

            growing.instance.fire('make_large');
            runtime.tick(1);

            expect(around(0).map((entity) => entity.id)).toEqual([small.id, growing.id]);
        });

        it('rechecks media when a component group changes the box without moving the entity', () => {
            const world = new TestEntityWorld();
            world.setBlock({ x: 1, y: GROUND.y, z: 0 }, 'minecraft:water');
            const { runtime } = entityFixture(
                world,
                {},
                {
                    'jsprismarine:changing_box': {
                        components: {
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:health': { value: 20, max: 20 }
                        },
                        component_groups: { wide: { 'minecraft:collision_box': { width: 2, height: 1.8 } } },
                        events: { 'jsprismarine:make_wide': { add: { component_groups: ['wide'] } } }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:changing_box', { x: 0.5, y: GROUND.y, z: 0.5 });
            if (entity === undefined) throw new Error('the fixture declares no changing-box entity');

            runtime.tick(1);
            expect(entity.body.conditions.has('in_water')).toBe(false);
            const position = entity.body.position;

            entity.instance.fire('jsprismarine:make_wide');
            runtime.tick(2);

            expect(entity.body.position).toBe(position);
            expect(entity.facts.box.width).toBe(2);
            expect(entity.body.conditions.has('in_water')).toBe(true);
        });

        it('rechecks media after moving and after a block edit under a stationary entity', () => {
            const world = new TestEntityWorld();
            world.setBlock({ x: 0, y: GROUND.y, z: 0 }, 'minecraft:water');
            world.setBlock({ x: 2, y: GROUND.y, z: 0 }, 'minecraft:lava');
            const { runtime } = runtimeOf(world);
            const entity = runtime.spawn('minecraft:cow', { x: 0.5, y: GROUND.y, z: 0.5 });
            if (entity === undefined) throw new Error('the fixture declares no cow');

            runtime.tick(1);
            expect(entity.body.conditions.has('in_water')).toBe(true);
            expect(entity.body.conditions.has('in_lava')).toBe(false);

            entity.body.position = { x: 2.5, y: GROUND.y, z: 0.5 };
            runtime.tick(2);
            expect(entity.body.conditions.has('in_water')).toBe(false);
            expect(entity.body.conditions.has('in_lava')).toBe(true);

            entity.body.position = { x: 0.5, y: GROUND.y, z: 0.5 };
            runtime.tick(3);
            expect(entity.body.conditions.has('in_water')).toBe(true);
            const position = entity.body.position;
            world.setBlock({ x: 0, y: GROUND.y, z: 0 }, 'minecraft:lava');
            runtime.tick(4);

            // The cow stays in the cell. Water and lava are passable, so its height may settle.
            expect(entity.body.position.x).toBe(position.x);
            expect(entity.body.position.z).toBe(position.z);
            expect(entity.body.conditions.has('in_water')).toBe(false);
            expect(entity.body.conditions.has('in_lava')).toBe(true);
        });

        it('floats a vanilla-shaped buoyant entity at the water surface', () => {
            const { runtime, world } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:buoyant': {
                        components: {
                            'minecraft:collision_box': { width: 1.4, height: 0.455 },
                            'minecraft:physics': {},
                            'minecraft:buoyant': { liquid_blocks: ['minecraft:water', 'minecraft:flowing_water'] }
                        }
                    }
                }
            );
            for (let x = -1; x <= 1; x += 1) {
                for (let z = -1; z <= 1; z += 1) world.setBlock({ x, y: FLOOR_Y + 1, z }, 'minecraft:water');
            }
            const boat = runtime.spawn('jsprismarine:buoyant', { x: 0.5, y: FLOOR_Y + 1.7, z: 0.5 });
            if (boat === undefined) throw new Error('the fixture declares no buoyant entity');

            for (let tick = 1; tick <= 200; tick += 1) runtime.tick(tick);

            expect(boat.body.conditions.has('in_water')).toBe(true);
            expect(boat.position.y).toBeGreaterThan(FLOOR_Y + 1.6);
            expect(boat.position.y).toBeLessThan(FLOOR_Y + 1.8);
        });

        it('brings a horse-shaped buoyant mob back down out of water', () => {
            // The horse declares `minecraft:buoyant` with `apply_gravity: false` for water only.
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:horse_like': {
                        components: {
                            'minecraft:collision_box': { width: 1.4, height: 1.6 },
                            'minecraft:physics': {},
                            'minecraft:buoyant': {
                                base_buoyancy: 1,
                                apply_gravity: false,
                                can_auto_step_from_liquid: true,
                                movement_type: 'bobbing',
                                liquid_blocks: ['minecraft:water', 'minecraft:flowing_water']
                            }
                        }
                    }
                }
            );
            const jumped = runtime.spawn('jsprismarine:horse_like', { x: 0.5, y: GROUND.y, z: 0.5 });
            const dropped = runtime.spawn('jsprismarine:horse_like', { x: 5.5, y: GROUND.y + 2, z: 0.5 });
            if (jumped === undefined || dropped === undefined) throw new Error('the fixture declares no horse');
            jumped.body.push({ x: 0, y: 0.5, z: 0 });

            let highest = jumped.position.y;
            for (let tick = 1; tick <= 40; tick += 1) {
                runtime.tick(tick);
                highest = Math.max(highest, jumped.position.y);
            }

            expect(highest).toBeGreaterThan(GROUND.y);
            expect(highest).toBeLessThan(GROUND.y + 2);
            expect(jumped.position.y).toBe(GROUND.y);
            expect(jumped.body.velocity.y).toBe(0);
            expect(dropped.position.y).toBe(GROUND.y);
            expect(dropped.body.velocity.y).toBe(0);
        });

        it('tracks water and lava independently across one body scan', () => {
            const world = new TestEntityWorld();
            world.setBlock({ x: 0, y: GROUND.y, z: 0 }, 'minecraft:water');
            world.setBlock({ x: 0, y: GROUND.y + 1, z: 0 }, 'minecraft:lava');
            const { runtime } = entityFixture(
                world,
                {},
                {
                    'jsprismarine:medium_probe': {
                        components: {
                            'minecraft:collision_box': { width: 0.9, height: 1.8 },
                            'minecraft:health': { value: 20, max: 20 }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:medium_probe', { x: 0.5, y: GROUND.y, z: 0.5 });
            if (entity === undefined) throw new Error('the fixture declares no medium probe');

            runtime.tick(1);

            expect(entity.body.conditions.has('in_water')).toBe(true);
            expect(entity.body.conditions.has('in_contact_with_water')).toBe(true);
            expect(entity.body.conditions.has('in_lava')).toBe(true);
            expect(entity.body.conditions.has('is_underwater')).toBe(false);
        });

        it('keeps a walking entity from following a path vertically into the air', () => {
            const { runtime } = moverRuntime();
            const mover = runtime.spawn('jsprismarine:mover', GROUND);
            if (mover === undefined) throw new Error('the fixture declares no mover');
            mover.body.moveTo({ x: 0.5, y: GROUND.y + 4, z: 0.5 }, 1);

            runtime.tick(1);

            expect(mover.position.y).toBe(GROUND.y);
        });

        it('lets minecraft:can_climb move a walking entity vertically on ladders', () => {
            const world = new TestEntityWorld();
            for (const x of [0, 3]) {
                world.setBlock({ x, y: GROUND.y, z: 0 }, 'minecraft:ladder');
                world.setBlock({ x, y: GROUND.y + 1, z: 0 }, 'minecraft:ladder');
            }

            const movement = {
                'minecraft:collision_box': { width: 0.6, height: 1.8 },
                'minecraft:health': { value: 20, max: 20 },
                'minecraft:movement': { value: 0.25 },
                'minecraft:navigation.walk': {},
                'minecraft:physics': {}
            };
            const { runtime } = entityFixture(
                world,
                {},
                {
                    'jsprismarine:ladder_climber': {
                        components: { ...movement, 'minecraft:can_climb': {} }
                    },
                    'jsprismarine:ladder_walker': { components: movement }
                }
            );
            const climber = runtime.spawn('jsprismarine:ladder_climber', { x: 0.5, y: GROUND.y, z: 0.5 });
            const walker = runtime.spawn('jsprismarine:ladder_walker', { x: 3.5, y: GROUND.y, z: 0.5 });
            if (climber === undefined || walker === undefined) throw new Error('the fixture declares no ladder movers');

            expect(navigationProfile(climber.instance).canClimbLadders).toBe(true);
            climber.body.moveTo({ x: 0.5, y: GROUND.y + 1, z: 0.5 }, 1);
            walker.body.moveTo({ x: 3.5, y: GROUND.y + 1, z: 0.5 }, 1);
            runtime.tick(1);

            expect(climber.position.y).toBeGreaterThan(GROUND.y);
            expect(walker.position.y).toBe(GROUND.y);
        });

        it('walks at Java’s stride for its speed, never its speed in blocks a tick', () => {
            const speed = 0.23;
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:walker': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:movement': { value: speed },
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:physics': {},
                            'minecraft:navigation.walk': { can_walk: true }
                        }
                    }
                }
            );
            const walker = runtime.spawn('jsprismarine:walker', GROUND);
            if (walker === undefined) throw new Error('the fixture declares no walker');
            walker.body.moveTo({ x: 40.5, y: GROUND.y, z: 0.5 }, 1);

            const strides: number[] = [];
            for (let tick = 1; tick <= 40; tick += 1) {
                const before = walker.position.x;
                runtime.tick(tick);
                strides.push(walker.position.x - before);
            }

            // Java's travel on default ground settles at 0.98 × speed² / (1 - 0.6 × 0.91), the 0.98
            // being `aiStep`'s damping of the forward input.
            const settled = (0.98 * speed * speed) / (1 - 0.6 * 0.91);
            expect(Math.max(...strides)).toBeLessThanOrEqual(settled + 1e-6);
            expect(strides.at(-1)).toBeCloseTo(settled, 4);
            expect(strides.every((stride, index) => index === 0 || stride >= strides[index - 1]! - 1e-12)).toBe(true);
        });

        it('turns a walker toward its waypoint without pitching its head at the ground', () => {
            const { runtime } = moverRuntime();
            const mover = runtime.spawn('jsprismarine:mover', GROUND);
            if (mover === undefined) throw new Error('the fixture declares no mover');
            mover.body.pitch = 0;
            // A waypoint at the walker's feet, half a block ahead, as a path's next node is.
            mover.body.moveTo({ x: GROUND.x + 2.5, y: GROUND.y, z: GROUND.z }, 1);

            runtime.tick(1);

            expect(mover.position.x).toBeGreaterThan(GROUND.x);
            expect(mover.body.yaw).toBeCloseTo(-90, 6);
            expect(mover.body.pitch).toBe(0);
        });

        it("turns a walker by Java's 90 degrees a tick and walks along the heading it reached", () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'minecraft:zombie': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:movement': { value: 0.25 },
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:physics': {},
                            'minecraft:navigation.walk': { can_walk: true }
                        }
                    }
                }
            );
            const zombie = runtime.spawn('minecraft:zombie', { x: 0.5, y: GROUND.y, z: 0.5 });
            if (zombie === undefined) throw new Error('the fixture declares no zombie');
            zombie.body.yaw = 0;
            // The waypoint is straight behind it, a half turn away.
            zombie.body.moveTo({ x: 0.5, y: GROUND.y, z: -9.5 }, 1);

            runtime.tick(1);

            expect(Math.abs(zombie.body.yaw)).toBeCloseTo(90, 6);
            expect(zombie.position.z).toBeCloseTo(0.5, 6);
            expect(zombie.position.x).not.toBeCloseTo(0.5, 3);

            runtime.tick(2);

            expect(Math.abs(zombie.body.yaw)).toBeCloseTo(180, 6);
            expect(zombie.position.z).toBeLessThan(0.5);
        });

        it("eases a squid's body a tenth of the way toward its waypoint each tick, as Squid.aiStep does", () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'minecraft:squid': {
                        components: {
                            'minecraft:health': { value: 10, max: 10 },
                            'minecraft:movement': { value: 0.2 },
                            'minecraft:collision_box': { width: 0.8, height: 0.8 },
                            'minecraft:physics': {},
                            'minecraft:navigation.walk': { can_walk: true }
                        }
                    }
                }
            );
            const squid = runtime.spawn('minecraft:squid', { x: 0.5, y: GROUND.y, z: 0.5 });
            if (squid === undefined) throw new Error('the fixture declares no squid');
            squid.body.yaw = 0;
            squid.body.moveTo({ x: 0.5, y: GROUND.y, z: -9.5 }, 1);

            runtime.tick(1);

            expect(Math.abs(squid.body.yaw)).toBeCloseTo(18, 6);
            expect(squid.position.z).toBeLessThan(0.5);
        });

        it('keeps a walk’s momentum when its goal stops and starts it again within the tick', () => {
            const { runtime } = moverRuntime();
            const mover = runtime.spawn('jsprismarine:mover', GROUND);
            if (mover === undefined) throw new Error('the fixture declares no mover');
            const destination = { x: 40.5, y: GROUND.y, z: 0.5 };
            mover.body.moveTo(destination, 1);
            for (let tick = 1; tick <= 20; tick += 1) runtime.tick(tick);

            const strides: number[] = [];
            for (let tick = 21; tick <= 30; tick += 1) {
                // What a goal that cannot continue does on a selector pass before it starts again.
                mover.body.stopMoving();
                mover.body.moveTo(destination, 1);
                const before = mover.position.x;
                runtime.tick(tick);
                strides.push(mover.position.x - before);
            }

            expect(Math.min(...strides)).toBeCloseTo((0.98 * 0.25 * 0.25) / (1 - 0.6 * 0.91), 4);
        });

        it('moves a `movement.jump` mob only in its hops, and waits on the ground between them', () => {
            const speed = 0.3;
            const waitTicks = 10;
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:hopper': {
                        components: {
                            'minecraft:health': { value: 4, max: 4 },
                            'minecraft:movement': { value: speed },
                            'minecraft:movement.jump': { jump_delay: [waitTicks / 20, waitTicks / 20] },
                            'minecraft:jump.static': {},
                            'minecraft:collision_box': { width: 0.52, height: 0.52 },
                            'minecraft:physics': {},
                            'minecraft:navigation.walk': { can_walk: true }
                        }
                    }
                }
            );
            const hopper = runtime.spawn('jsprismarine:hopper', GROUND);
            if (hopper === undefined) throw new Error('the fixture declares no hopper');
            hopper.body.moveTo({ x: 40.5, y: GROUND.y, z: 0.5 }, 1);

            const hops: number[] = [];
            let still = 0;
            const waits: number[] = [];
            for (let tick = 1; tick <= 120; tick += 1) {
                const before = hopper.position.x;
                const grounded = hopper.body.velocity.y === 0;
                runtime.tick(tick);
                const stride = hopper.position.x - before;
                expect(stride).toBeLessThanOrEqual((speed * speed) / (1 - 0.6 * 0.91) + 1e-6);
                if (stride === 0) {
                    still += 1;
                    continue;
                }
                if (grounded) {
                    // Every stride that starts on the ground is the take-off of a hop.
                    expect(hopper.body.velocity.y).toBeGreaterThan(0);
                    hops.push(0);
                    if (hops.length > 1) waits.push(still);
                }
                hops[hops.length - 1]! += stride;
                still = 0;
            }

            expect(hops.length).toBeGreaterThanOrEqual(3);
            expect(waits.every((wait) => wait === waitTicks)).toBe(true);
            // Java's small slime covers well under a block in one hop; gliding at its speed covered 0.3 a tick.
            expect(Math.max(...hops)).toBeLessThan(1);
        });

        it('stops a walking entity at the collision box of a solid wall', () => {
            const world = new TestEntityWorld();
            world.setBlock({ x: 1, y: FLOOR_Y + 1, z: 0 }, 'minecraft:stone');
            world.setBlock({ x: 2, y: FLOOR_Y + 1, z: 0 }, 'minecraft:stone');
            world.setBlock({ x: 1, y: FLOOR_Y + 2, z: 0 }, 'minecraft:stone');
            const { runtime } = moverRuntime(world);
            const mover = runtime.spawn('jsprismarine:mover', GROUND);
            if (mover === undefined) throw new Error('the fixture declares no mover');
            mover.body.moveTo({ x: 3.5, y: GROUND.y, z: 0.5 }, 1);

            for (let tick = 1; tick <= 10; tick += 1) runtime.tick(tick);

            expect(mover.position.x).toBeLessThan(1);
        });

        it('does not add a separation impulse when two entities have the same horizontal center', () => {
            const { runtime } = runtimeOf();
            const first = runtime.spawn('minecraft:cow', GROUND);
            const second = runtime.spawn('minecraft:cow', GROUND);
            if (first === undefined || second === undefined) throw new Error('the fixture declares no cow');

            runtime.tick(1);

            expect(first.body.velocity).toEqual({ x: 0, y: 0, z: 0 });
            expect(second.body.velocity).toEqual({ x: 0, y: 0, z: 0 });
            expect(first.position).toEqual(second.position);
        });

        it('does not compound separation impulses through an exactly coincident crowd', () => {
            const { runtime } = runtimeOf();
            const crowd = Array.from({ length: 25 }, () => runtime.spawn('minecraft:cow', GROUND));
            if (crowd.some((entity) => entity === undefined)) throw new Error('the fixture declares no cow');

            runtime.tick(1);

            expect(crowd.every((entity) => entity?.body.velocity.x === 0 && entity.body.velocity.z === 0)).toBe(true);
            expect(crowd).toHaveLength(25);
        });

        it('pushes only the data-defined pushable entity in an overlapping pair', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:fixed': {
                        components: {
                            'minecraft:health': { value: 10, max: 10 },
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:pushable': { is_pushable: false }
                        }
                    },
                    'jsprismarine:pusher': {
                        components: {
                            'minecraft:health': { value: 10, max: 10 },
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:pushable': { is_pushable: true }
                        }
                    }
                }
            );
            const fixed = runtime.spawn('jsprismarine:fixed', { x: 0, y: FLOOR_Y + 1, z: 0 });
            const pusher = runtime.spawn('jsprismarine:pusher', { x: 0.4, y: FLOOR_Y + 1, z: 0 });
            if (fixed === undefined || pusher === undefined) throw new Error('the fixture declares no pusher pair');

            runtime.tick(1);

            expect(fixed.body.velocity).toEqual({ x: 0, y: 0, z: 0 });
            expect(pusher.body.velocity.x).toBeGreaterThan(0);
            expect(pusher.body.velocity.y).toBe(0);
            expect(pusher.body.velocity.z).toBe(0);
        });

        it('jumps onto a one-block step instead of moving upward through it', () => {
            const world = new TestEntityWorld();
            world.setBlock({ x: 1, y: FLOOR_Y + 1, z: 0 }, 'minecraft:stone');
            world.setBlock({ x: 2, y: FLOOR_Y + 1, z: 0 }, 'minecraft:stone');
            const { runtime } = moverRuntime(world);
            const mover = runtime.spawn('jsprismarine:mover', GROUND);
            if (mover === undefined) throw new Error('the fixture declares no mover');
            mover.body.moveTo({ x: 2.5, y: GROUND.y + 1, z: 0.5 }, 1);

            for (let tick = 1; tick <= 40; tick += 1) runtime.tick(tick);

            expect(mover.position.x).toBeGreaterThan(1.5);
            expect(mover.position.y).toBe(GROUND.y + 1);
        });

        it('uses the active jump component when the entity actuator jumps', () => {
            const { runtime } = moverRuntime();
            const mover = runtime.spawn('jsprismarine:mover', GROUND);
            if (mover === undefined) throw new Error('the fixture declares no mover');
            runtime.tick(1);

            mover.instance.actuator?.jump();

            expect(mover.body.velocity.y).toBe(0.8);
        });

        it('lets a zombie and villager fall onto solid ground and run their AI', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld({ dayTime: 2000, random: [0.61, 0.5, 0.5] }),
                {},
                {
                    // A vanilla identifier would run Java's stroll interval (ADR 0024), which this
                    // test's one-tick interval stands in for.
                    'jsprismarine:walker': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:movement': { value: 2 },
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:physics': {},
                            'minecraft:navigation.walk': {},
                            'minecraft:type_family': { family: ['zombie', 'monster', 'mob'] },
                            'minecraft:behavior.random_stroll': {
                                priority: 6,
                                interval: 1,
                                speed_multiplier: 1,
                                xz_dist: 5,
                                y_dist: 1
                            }
                        }
                    },
                    'minecraft:villager_v2': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:movement': { value: 2 },
                            'minecraft:collision_box': { width: 0.6, height: 1.9 },
                            'minecraft:physics': {},
                            'minecraft:navigation.walk': {}
                        }
                    }
                }
            );
            const zombieStart = { ...GROUND, y: GROUND.y + 0.5 };
            const villagerStart = { ...zombieStart, x: 5.5 };
            const previouslySpawnedZombie = runtime.spawn('jsprismarine:walker', zombieStart);
            if (previouslySpawnedZombie === undefined) throw new Error('the fixture declares no jsprismarine:walker');
            const savedZombie = dataEntityRecordOf(previouslySpawnedZombie, undefined);
            runtime.remove(previouslySpawnedZombie.id, 'test restore');
            const zombie = runtime.restore(savedZombie, zombieStart);
            if (zombie === undefined) throw new Error('the fixture could not restore jsprismarine:walker');
            const villager = runtime.spawn('minecraft:villager_v2', villagerStart);

            for (let tick = 1; tick <= 200; tick += 1) runtime.tick(tick);

            expect(zombie?.position.y).toBe(GROUND.y);
            expect(villager?.position.y).toBe(GROUND.y);
            expect(zombie?.position).not.toMatchObject({ x: zombieStart.x, z: zombieStart.z });
            expect(villager?.position).not.toMatchObject({ x: villagerStart.x, z: villagerStart.z });
        });

        it('looks at a player’s eyes from goal-driven AI', () => {
            const player = {
                id: 99,
                identifier: 'minecraft:player',
                position: { x: 4.5, y: GROUND.y, z: 0.5 }
            };
            const { runtime } = entityFixture(
                new TestEntityWorld({ players: [player] }),
                {},
                {
                    'jsprismarine:watcher': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:behavior.look_at_player': {
                                priority: 1,
                                look_distance: 8,
                                probability: 1
                            }
                        }
                    }
                }
            );
            const watcher = runtime.spawn('jsprismarine:watcher', GROUND);
            if (watcher === undefined) throw new Error('the fixture declares no watcher');

            runtime.tick(1);

            expect(watcher.body.pitch).toBeGreaterThan(-5);
            expect(watcher.body.pitch).toBeLessThan(5);
        });

        it('looks at a player’s eyes from brain-driven AI', () => {
            const player = {
                id: 99,
                identifier: 'minecraft:player',
                position: { x: 4.5, y: GROUND.y, z: 0.5 }
            };
            const { runtime } = entityFixture(new TestEntityWorld({ players: [player] }));
            const villager = runtime.spawn('minecraft:villager_v2', GROUND);
            if (villager?.brain === undefined) throw new Error('the fixture villager has no brain');
            const target = runtime.brainWorld().players()[0];
            if (target === undefined) throw new Error('the fixture has no player target');
            villager.brain.setMemory(MemoryModuleTypes.LOOK_TARGET, entityTracker(target));

            runtime.tick(1);

            expect(villager.body.pitch).toBeGreaterThan(-5);
            expect(villager.body.pitch).toBeLessThan(5);
        });

        it('tells a villager within 32 blocks of a rung bell that it heard it, and not one farther off', () => {
            const world = new TestEntityWorld({ gameTime: 500 });
            const { runtime } = entityFixture(world);
            const near = runtime.spawn('minecraft:villager_v2', { ...GROUND, x: 20.5 });
            const far = runtime.spawn('minecraft:villager_v2', { ...GROUND, x: 40.5 });
            if (near?.brain === undefined || far?.brain === undefined)
                throw new Error('the fixture villager has no brain');

            runtime.ringBell({ x: 0, y: GROUND.y, z: 0 });

            expect(near.brain.getMemory(MemoryModuleTypes.HEARD_BELL_TIME)).toBe(500);
            expect(far.brain.getMemory(MemoryModuleTypes.HEARD_BELL_TIME)).toBeUndefined();
        });

        it('aims a launched projectile along its velocity from its own eye position', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:projectile': {
                        components: {
                            'minecraft:collision_box': { width: 0.25, height: 0.25 },
                            'minecraft:projectile': {}
                        }
                    }
                }
            );
            const projectile = runtime.launchProjectile(
                'jsprismarine:projectile',
                GROUND,
                { x: 0, y: 0, z: 1 },
                1,
                0,
                1
            );

            if (projectile === undefined) throw new Error('the fixture projectile did not launch');

            expect(projectile.body.yaw).toBeCloseTo(0);
            expect(projectile.body.pitch).toBeCloseTo(0);
        });

        it('respects entity data that disables gravity', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:buoyant': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:physics': { has_gravity: false }
                        }
                    }
                }
            );
            const spawnPosition = { ...GROUND, y: GROUND.y + 0.5 };
            const buoyant = runtime.spawn('jsprismarine:buoyant', spawnPosition);

            for (let tick = 1; tick <= 10; tick += 1) runtime.tick(tick);

            expect(buoyant?.position.y).toBe(spawnPosition.y);
        });

        it('uses the active air drag modifier when a body coasts through air', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:no_air_drag': {
                        components: {
                            'minecraft:physics': {},
                            'minecraft:air_drag_modifier': { value: 0 }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:no_air_drag', { ...GROUND, y: GROUND.y + 2 });
            if (entity === undefined) throw new Error('the fixture declares no entity without air drag');
            entity.body.push({ x: 1, y: 0, z: 0 });

            runtime.tick(1);

            expect(entity.body.velocity.x).toBe(1);
        });

        it('doubles air resistance when the active air drag modifier is two', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:double_air_drag': {
                        components: {
                            'minecraft:physics': {},
                            'minecraft:air_drag_modifier': { value: 2 }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:double_air_drag', { ...GROUND, y: GROUND.y + 2 });
            if (entity === undefined) throw new Error('the fixture declares no entity with double air drag');
            entity.body.push({ x: 1, y: 0, z: 0 });

            runtime.tick(1);

            expect(entity.body.velocity.x).toBeCloseTo(0.82);
        });

        it('uses lighter vertical than horizontal air drag by default', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                { 'jsprismarine:normal_air_drag': { components: { 'minecraft:physics': {} } } }
            );
            const entity = runtime.spawn('jsprismarine:normal_air_drag', { ...GROUND, y: GROUND.y + 2 });
            if (entity === undefined) throw new Error('the fixture declares no entity with normal air drag');
            entity.body.push({ x: 0, y: 1, z: 0 });

            runtime.tick(1);

            expect(entity.body.velocity.y).toBeCloseTo(0.9016);
        });

        it('uses equal air drag on both axes when the entity data requests uniform drag', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:uniform_air_drag': {
                        components: {
                            'minecraft:physics': {},
                            'minecraft:uses_uniform_air_drag': {}
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:uniform_air_drag', { ...GROUND, y: GROUND.y + 2 });
            if (entity === undefined) throw new Error('the fixture declares no entity with uniform air drag');
            entity.body.push({ x: 0, y: 1, z: 0 });

            runtime.tick(1);

            expect(entity.body.velocity.y).toBeCloseTo(0.8372);
        });

        it('bounces from the ground by the active bounciness value', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:bouncy': {
                        components: {
                            'minecraft:physics': {},
                            'minecraft:bounciness': { value: 1 }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:bouncy', { ...GROUND, y: GROUND.y + 2 });
            if (entity === undefined) throw new Error('the fixture declares no bouncy entity');

            // It only ever moves up after the ground has turned its fall around, so the highest
            // point while rising is the rebound.
            let rebound = GROUND.y;
            for (let tick = 1; tick <= 20; tick += 1) {
                runtime.tick(tick);
                if (entity.body.velocity.y > 0) rebound = Math.max(rebound, entity.position.y);
            }

            expect(rebound).toBeGreaterThan(GROUND.y + 1);
        });

        it('bounces off a slime block under the box edge when the middle is over air, as Java reads mainSupportingBlockPos', () => {
            const { runtime, world } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:edge_bouncy': {
                        components: {
                            'minecraft:physics': {},
                            'minecraft:bounciness': { value: 1 }
                        }
                    }
                }
            );
            const slimeY = FLOOR_Y;
            world.setBlock({ x: 0, y: slimeY, z: 0 }, 'minecraft:slime');
            // The cell beside the slime on the east is air; the body's middle lands over it,
            // while its 1-wide box still overlaps the slime block by 0.1.
            const entity = runtime.spawn('jsprismarine:edge_bouncy', { x: 1.4, y: GROUND.y + 2, z: 0 });
            if (entity === undefined) throw new Error('the fixture declares no edge_bouncy entity');

            let bounced = false;
            for (let tick = 1; tick <= 20; tick += 1) {
                runtime.tick(tick);
                if (entity.body.velocity.y > 0) bounced = true;
            }
            expect(bounced).toBe(true);
        });

        it('applies active bounciness when a buoyant body hits the ground', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:bouncy_buoyant': {
                        components: {
                            'minecraft:physics': {},
                            'minecraft:bounciness': { value: 0.9 },
                            'minecraft:buoyant': {
                                liquid_blocks: ['minecraft:water', 'minecraft:flowing_water']
                            }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:bouncy_buoyant', { ...GROUND, y: GROUND.y + 0.5 });
            if (entity === undefined) throw new Error('the fixture declares no bouncy buoyant entity');
            entity.body.push({ x: 0, y: -1, z: 0 });

            runtime.tick(1);

            // The boat step's 0.04 gravity adds to the downward push before the bounce reverses it.
            expect(entity.position.y).toBe(GROUND.y);
            expect(entity.body.velocity.y).toBeCloseTo(1.04 * 0.9);
        });

        it('loses only air drag on the ground when the active friction modifier is zero', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:no_ground_friction': {
                        components: {
                            'minecraft:physics': {},
                            'minecraft:friction_modifier': { value: 0 }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:no_ground_friction', GROUND);
            if (entity === undefined) throw new Error('the fixture declares no entity without ground friction');
            entity.body.push({ x: 1, y: 0, z: 0 });

            runtime.tick(1);

            // Java's computeModifiedFriction(0.6, 0) is 1, and the 0.91 air drag still applies.
            expect(entity.body.velocity.x).toBeCloseTo(0.91, 9);
        });

        it('applies the block ground friction with a regular friction modifier', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:regular_ground_friction': {
                        components: {
                            'minecraft:physics': {},
                            'minecraft:friction_modifier': { value: 1 }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:regular_ground_friction', GROUND);
            if (entity === undefined) throw new Error('the fixture declares no entity with regular ground friction');
            entity.body.push({ x: 1, y: 0, z: 0 });

            runtime.tick(1);

            expect(entity.body.velocity.x).toBeCloseTo(0.546);
        });

        it('doubles the friction loss when the active friction modifier is two', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:double_ground_friction': {
                        components: {
                            'minecraft:physics': {},
                            'minecraft:friction_modifier': { value: 2 }
                        }
                    }
                }
            );
            const entity = runtime.spawn('jsprismarine:double_ground_friction', GROUND);
            if (entity === undefined) throw new Error('the fixture declares no entity with double ground friction');
            entity.body.push({ x: 1, y: 0, z: 0 });

            runtime.tick(1);

            // Java's computeModifiedFriction(0.6, 2) is 1 - 0.4 * 2, times the 0.91 air drag.
            expect(entity.body.velocity.x).toBeCloseTo(0.2 * 0.91);
        });
    });

    describe('target eligibility', () => {
        it('updates brain combat targetability immediately when a player changes game mode', () => {
            const player = {
                id: 99,
                identifier: 'minecraft:player',
                position: { x: 2.5, y: FLOOR_Y + 1, z: 0.5 },
                creative: false,
                spectator: false
            };
            const world = new TestEntityWorld({ players: [player] });
            const { runtime } = entityFixture(world);
            const cow = runtime.spawn('minecraft:cow', GROUND);
            if (cow === undefined) throw new Error('the fixture declares no minecraft:cow');
            const brainWorld = runtime.brainWorld();
            const brainBody = brainEntityOf(cow, runtime);
            const brainPlayer = brainWorld.players()[0];
            if (brainPlayer === undefined) throw new Error('the test world has no player');

            expect(brainWorld.isAttackable(brainBody, brainPlayer)).toBe(true);

            world.players = [{ ...player, creative: true }];

            expect(brainWorld.isTargetable(brainBody, brainPlayer)).toBe(true);
            expect(brainWorld.isAttackable(brainBody, brainPlayer)).toBe(false);
        });

        it('applies minecraft:angry.filters to player attack targets', () => {
            const player = {
                id: 99,
                identifier: 'minecraft:player',
                position: { x: 2.5, y: FLOOR_Y + 1, z: 0.5 },
                creative: false,
                spectator: false
            };
            const world = new TestEntityWorld({ players: [player] });
            const { runtime } = entityFixture(
                world,
                {},
                {
                    'jsprismarine:angry_hunter': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:angry': {
                                filters: { test: 'is_family', subject: 'other', value: 'player' }
                            }
                        }
                    }
                }
            );
            const attacker = runtime.spawn('jsprismarine:angry_hunter', GROUND);
            const playerMob = runtime.mobById(player.id);
            if (attacker === undefined || playerMob === undefined)
                throw new Error('the fixture cannot resolve the angry hunter and player');
            const goalWorld = runtime.goalWorldFor(attacker.instance);
            if (goalWorld === undefined) throw new Error('the angry hunter has no goal world');
            if (goalWorld.isAttackable === undefined) throw new Error('the goal world cannot check attackability');

            expect(goalWorld.isAttackable(playerMob)).toBe(false);
            runtime.attack(attacker.body, playerMob);
            expect(world.hits).toEqual([]);
        });

        it('draws each melee blow from the damage range minecraft:attack declares', () => {
            const dealt = (random: number): number => {
                const { runtime } = entityFixture(
                    new TestEntityWorld({ random: [random] }),
                    {},
                    {
                        'jsprismarine:brute': {
                            components: {
                                'minecraft:health': { value: 20, max: 20 },
                                'minecraft:attack': { damage: [3, 9] }
                            }
                        },
                        'jsprismarine:dummy': { components: { 'minecraft:health': { value: 100, max: 100 } } }
                    }
                );
                const brute = runtime.spawn('jsprismarine:brute', GROUND);
                const dummy = runtime.spawn('jsprismarine:dummy', { ...GROUND, x: 1 });
                const target = dummy === undefined ? undefined : runtime.mobById(dummy.id);
                if (brute === undefined || dummy === undefined || target === undefined)
                    throw new Error('the fixture cannot spawn the brute and its target');

                runtime.attack(brute.body, target);
                return 100 - (dummy.instance.attributes.get('health')?.current ?? 100);
            };

            expect(dealt(0)).toBe(3);
            expect(dealt(0.5)).toBe(6);
            expect(dealt(0.99)).toBe(9);
        });

        it('ignores creative players and drops a target when a player switches to creative', () => {
            const player = {
                id: 99,
                identifier: 'minecraft:player',
                position: { x: 8.5, y: FLOOR_Y + 1, z: 0.5 },
                creative: true,
                spectator: false
            };
            const world = new TestEntityWorld({ players: [player] });
            const { runtime } = entityFixture(
                world,
                {},
                {
                    // A vanilla identifier would scan on Java's one-in-five draw (ADR 0024).
                    'jsprismarine:hunter': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:movement': { value: 1 },
                            'minecraft:follow_range': { value: 24 },
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:physics': {},
                            'minecraft:navigation.walk': {},
                            'minecraft:type_family': { family: ['zombie', 'monster', 'mob'] },
                            'minecraft:behavior.nearest_attackable_target': {
                                // Scans every selector tick, so the test does not wait on a draw.
                                scan_interval: 0,
                                priority: 1,
                                within_radius: 24,
                                entity_types: [
                                    { filters: { test: 'is_family', subject: 'other', value: 'player' }, max_dist: 24 }
                                ]
                            }
                        }
                    }
                }
            );
            const zombie = runtime.spawn('jsprismarine:hunter', GROUND);

            for (let tick = 1; tick <= 20; tick += 1) runtime.tick(tick);
            expect(zombie?.target).toBeUndefined();

            world.players = [{ ...player, creative: false }];
            for (let tick = 21; tick <= 40; tick += 1) runtime.tick(tick);
            expect(zombie?.target).toBe(player.id);

            world.players = [player];
            runtime.tick(41);
            expect(zombie?.target).toBeUndefined();
        });

        it('blocks attacks on protected entities unless the attacker data allows them', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:protected_target': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:type_family': { family: ['ghast', 'monster'] },
                            'minecraft:cannot_be_attacked': {}
                        }
                    },
                    'jsprismarine:hunter': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:movement': { value: 1 },
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:physics': {},
                            'minecraft:type_family': { family: ['hunter', 'monster'] },
                            'minecraft:behavior.nearest_attackable_target': {
                                // Scans every selector tick, so the test does not wait on Java's one-in-five draw.
                                scan_interval: 0,
                                priority: 1,
                                entity_types: [
                                    { filters: { test: 'is_family', subject: 'other', value: 'ghast' }, max_dist: 16 }
                                ]
                            }
                        }
                    },
                    'jsprismarine:permitted_hunter': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:movement': { value: 1 },
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:physics': {},
                            'minecraft:type_family': { family: ['hunter', 'monster'] },
                            'minecraft:behavior.nearest_attackable_target': {
                                // Scans every selector tick, so the test does not wait on Java's one-in-five draw.
                                scan_interval: 0,
                                priority: 1,
                                entity_types: [
                                    { filters: { test: 'is_family', subject: 'other', value: 'ghast' }, max_dist: 16 }
                                ]
                            }
                        },
                        component_groups: {
                            allowed_target: {
                                'minecraft:ignore_cannot_be_attacked': {
                                    filters: { test: 'is_family', subject: 'other', value: 'ghast' }
                                }
                            },
                            any_target: {
                                'minecraft:ignore_cannot_be_attacked': {}
                            }
                        },
                        events: {
                            'jsprismarine:allow_target': { add: { component_groups: ['allowed_target'] } },
                            'jsprismarine:allow_any_target': {
                                remove: { component_groups: ['allowed_target'] },
                                add: { component_groups: ['any_target'] }
                            },
                            'jsprismarine:disallow_target': {
                                remove: { component_groups: ['allowed_target', 'any_target'] }
                            }
                        }
                    }
                }
            );
            const target = runtime.spawn('jsprismarine:protected_target', GROUND);
            const hunter = runtime.spawn('jsprismarine:hunter', { ...GROUND, x: 3 });
            const permittedHunter = runtime.spawn('jsprismarine:permitted_hunter', { ...GROUND, x: -3 });
            if (target === undefined || hunter === undefined || permittedHunter === undefined)
                throw new Error('the fixture does not declare the protected target and both hunters');

            for (let tick = 1; tick <= 20; tick += 1) runtime.tick(tick);

            expect(hunter.target).toBeUndefined();
            expect(permittedHunter.target).toBeUndefined();

            permittedHunter.instance.fire('jsprismarine:allow_target');
            for (let tick = 21; tick <= 40; tick += 1) runtime.tick(tick);
            expect(permittedHunter.target).toBe(target.id);

            const startingHealth = target.instance.attributes.get('health')?.current;
            if (startingHealth === undefined) throw new Error('the protected target has no health');
            runtime.hurt(target, hunter.id, 'entity_attack', 5);
            runtime.hurt(target, hunter.id, 'projectile', 5);
            runtime.hurt(target, hunter.id, 'entity_explosion', 5);
            expect(target.instance.attributes.get('health')?.current).toBe(startingHealth);

            runtime.hurt(target, permittedHunter.id, 'entity_attack', 5);
            expect(target.instance.attributes.get('health')?.current).toBe(startingHealth - 5);
            runtime.hurt(target, permittedHunter.id, 'projectile', 5);
            expect(target.instance.attributes.get('health')?.current).toBe(startingHealth - 10);

            permittedHunter.instance.fire('jsprismarine:allow_any_target');
            runtime.tick(41);
            runtime.hurt(target, permittedHunter.id, 'entity_attack', 5);
            expect(target.instance.attributes.get('health')?.current).toBe(startingHealth - 15);

            permittedHunter.instance.fire('jsprismarine:disallow_target');
            runtime.tick(42);
            runtime.hurt(target, permittedHunter.id, 'entity_attack', 5);
            expect(target.instance.attributes.get('health')?.current).toBe(startingHealth - 15);
        });
    });

    describe('combat', () => {
        it('area-attacks a large target whose center is outside the attacker box', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:area_attacker': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:physics': { has_gravity: false },
                            'minecraft:pushable': { is_pushable: false },
                            'minecraft:area_attack': {
                                cause: 'entity_attack',
                                damage_per_tick: 2,
                                damage_range: 0
                            }
                        }
                    },
                    'jsprismarine:large_target': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:collision_box': { width: 10, height: 4 },
                            'minecraft:physics': { has_gravity: false },
                            'minecraft:pushable': { is_pushable: false }
                        }
                    }
                }
            );
            const attacker = runtime.spawn('jsprismarine:area_attacker', GROUND);
            const target = runtime.spawn('jsprismarine:large_target', { ...GROUND, x: 4.5 });
            if (attacker === undefined || target === undefined) throw new Error('the fixture declares no large target');

            runtime.tick(1);

            expect(target.instance.attributes.get('health')?.current).toBe(18);
        });

        it('applies area damage to filtered entities and respects each target cooldown', () => {
            const world = new TestEntityWorld();
            const { runtime } = entityFixture(
                world,
                {},
                {
                    'jsprismarine:area_attacker': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:physics': { has_gravity: false },
                            'minecraft:type_family': { family: ['area_attacker'] },
                            'minecraft:area_attack': {
                                cause: 'entity_attack',
                                damage_cooldown: 0.5,
                                damage_per_tick: 6,
                                damage_range: 0.15,
                                entity_filter: { test: 'is_family', subject: 'other', value: 'area_target' }
                            }
                        }
                    },
                    'jsprismarine:area_target': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:physics': { has_gravity: false },
                            'minecraft:type_family': { family: ['area_target'] }
                        }
                    },
                    'jsprismarine:area_bystander': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:physics': { has_gravity: false },
                            'minecraft:type_family': { family: ['bystander'] }
                        }
                    }
                }
            );
            const attacker = runtime.spawn('jsprismarine:area_attacker', GROUND);
            const nearby = runtime.spawn('jsprismarine:area_target', { ...GROUND, x: 0.65 });
            const far = runtime.spawn('jsprismarine:area_target', { ...GROUND, x: 1.1 });
            const bystander = runtime.spawn('jsprismarine:area_bystander', { ...GROUND, x: 0.65, z: 1 });
            if (attacker === undefined || nearby === undefined || far === undefined || bystander === undefined)
                throw new Error('the fixture declares no area-attack entities');

            runtime.tick(1);

            expect(nearby.instance.attributes.get('health')?.current).toBe(14);
            expect(nearby.body.damage.last()).toMatchObject({ sourceId: attacker.id, cause: 'entity_attack' });
            expect(world.attackSounds).toEqual([attacker.id]);
            expect(far.instance.attributes.get('health')?.current).toBe(20);
            expect(bystander.instance.attributes.get('health')?.current).toBe(20);

            runtime.tick(2);
            expect(nearby.instance.attributes.get('health')?.current).toBe(14);
            expect(world.attackSounds).toEqual([attacker.id]);

            runtime.tick(11);
            expect(nearby.instance.attributes.get('health')?.current).toBe(8);
            expect(world.attackSounds).toEqual([attacker.id, attacker.id]);
        });

        it('routes area damage fields to players and respects source and sound settings', () => {
            const world = new TestEntityWorld({
                players: [{ id: 99, identifier: 'minecraft:player', position: GROUND }]
            });
            const { runtime } = entityFixture(
                world,
                {},
                {
                    'jsprismarine:area_attacker': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:physics': { has_gravity: false },
                            'minecraft:area_attack': {
                                cause: 'fire',
                                death_message_override: 'death.attack.area',
                                entity_filter: { test: 'is_family', subject: 'other', value: 'player' },
                                play_attack_sound: false,
                                use_self_as_damage_source: false
                            }
                        }
                    }
                }
            );
            const attacker = runtime.spawn('jsprismarine:area_attacker', GROUND);
            if (attacker === undefined) throw new Error('the fixture declares no area attacker');

            runtime.tick(1);

            expect(world.hits).toEqual([
                {
                    id: 99,
                    amount: 2,
                    cause: 'fire',
                    sourceId: undefined,
                    deathMessageOverride: 'death.attack.area'
                }
            ]);
            expect(world.attackSounds).toEqual([]);
        });

        it('sends a blow at a player out through the host', () => {
            const player = { id: 99, identifier: 'minecraft:player', position: { x: 1, y: FLOOR_Y + 1, z: 0 } };
            const world = new TestEntityWorld({ players: [player] });
            const { runtime } = runtimeOf(world);

            const cow = runtime.spawn('minecraft:cow', GROUND);
            runtime.attack(cow!.body, runtime.mobById(99)!);

            expect(world.hits).toEqual([{ id: 99, amount: 2, cause: 'entity_attack', sourceId: cow!.id }]);
        });

        it("remembers a player's last blow each way, as Java's getLastHurtMob and getLastHurtByMob", () => {
            const player = { id: 99, identifier: 'minecraft:player', position: { x: 1, y: FLOOR_Y + 1, z: 0 } };
            const world = new TestEntityWorld({ players: [player] });
            const { runtime } = runtimeOf(world);

            const attacker = runtime.spawn('minecraft:cow', GROUND);
            const victim = runtime.spawn('minecraft:cow', GROUND);
            runtime.attack(attacker!.body, runtime.mobById(99)!);
            runtime.hurt(victim!, 99, 'entity_attack', 1);

            const owner = runtime.mobById(99);
            expect(owner?.lastHurtBy?.()?.mob.id).toBe(attacker!.id);
            expect(owner?.lastHurt?.()?.mob.id).toBe(victim!.id);

            // Java's LivingEntity.tick forgets the mob that hurt it 100 ticks on.
            world.advance(101);
            expect(runtime.mobById(99)?.lastHurtBy?.()).toBeUndefined();
            expect(runtime.mobById(99)?.lastHurt?.()?.mob.id).toBe(victim!.id);
        });

        it('takes health off an entity this index does hold', () => {
            const { runtime } = runtimeOf();

            const attacker = runtime.spawn('minecraft:cow', GROUND);
            const victim = runtime.spawn('minecraft:cow', GROUND);
            runtime.attack(attacker!.body, runtime.mobById(victim!.id)!);

            expect(victim!.instance.attributes.get('health')?.current).toBe(8);
            expect(victim!.body.damage.last()?.sourceId).toBe(attacker!.id);
        });

        it("lands a mob's blow on a mob inside the last one's grace only for what it adds, as Java's hurtServer does", () => {
            const { runtime } = runtimeOf();
            const attacker = runtime.spawn('minecraft:cow', GROUND);
            const victim = runtime.spawn('minecraft:cow', GROUND);
            const health = (): number | undefined => victim!.instance.attributes.get('health')?.current;
            const target = runtime.mobById(victim!.id)!;

            runtime.attack(attacker!.body, target, 2);
            runtime.attack(attacker!.body, target, 2);
            expect(health()).toBe(8);
            runtime.attack(attacker!.body, target, 5);
            expect(health()).toBe(5);
        });

        it("remembers a mob's last blow each way, as Java's getLastHurtMob and getLastHurtByMob", () => {
            const { runtime } = runtimeOf();
            const attacker = runtime.spawn('minecraft:cow', GROUND);
            const victim = runtime.spawn('minecraft:cow', GROUND);
            runtime.attack(attacker!.body, runtime.mobById(victim!.id)!);

            expect(runtime.mobById(victim!.id)?.lastHurtBy?.()?.mob.id).toBe(attacker!.id);
            expect(runtime.mobById(attacker!.id)?.lastHurt?.()?.mob.id).toBe(victim!.id);

            runtime.remove(attacker!.id, 'test');
            expect(runtime.mobById(victim!.id)?.lastHurtBy?.()).toBeUndefined();
        });

        it("pushes a mob's target 0.4 away from the attacker, less its resistance, as Java's dealDefaultKnockback does", () => {
            const { runtime } = runtimeOf();
            const attacker = runtime.spawn('minecraft:cow', GROUND);
            const victim = runtime.spawn('minecraft:cow', { ...GROUND, x: GROUND.x + 1 });
            runtime.attack(attacker!.body, runtime.mobById(victim!.id)!);

            const resisted = 1 - victim!.facts.knockbackResistance;
            expect(victim!.body.velocity.x).toBeCloseTo(0.4 * resisted);
            expect(victim!.body.velocity.z).toBeCloseTo(0);
        });

        it("adds a ravager's attack knockback the way it faces and slows it, as Java's causeExtraKnockback does", () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'minecraft:ravager': {
                        components: {
                            'minecraft:health': { value: 100, max: 100 },
                            'minecraft:attack': { damage: 2 },
                            'minecraft:collision_box': { width: 1.95, height: 2.2 }
                        }
                    }
                }
            );
            const ravager = runtime.spawn('minecraft:ravager', GROUND);
            const victim = runtime.spawn('minecraft:cow', { ...GROUND, x: GROUND.x + 1 });
            // Facing +x: Java's look is (-sin(yaw), cos(yaw)).
            ravager!.body.yaw = -90;
            ravager!.body.velocity = { x: 0.1, y: 0, z: 0 };
            runtime.attack(ravager!.body, runtime.mobById(victim!.id)!);

            // The blow's 0.4, halved by the second push, then half of Java's attack_knockback 1.5.
            const resisted = 1 - victim!.facts.knockbackResistance;
            expect(victim!.body.velocity.x).toBeCloseTo((0.4 * resisted) / 2 + 0.75 * resisted);
            expect(ravager!.body.velocity.x).toBeCloseTo(0.06);
        });

        it("pushes a sulfur cube carrying a block by its archetype and the blow it is immune to, as Java's SulfurCube does", () => {
            const definitions = entityFixtureStack({
                'minecraft:sulfur_cube': {
                    components: {
                        'minecraft:health': { value: 10, max: 10 },
                        'minecraft:collision_box': { width: 1, height: 1 },
                        // A cube with a block takes no damage, and Java still sizes its push by the blow.
                        'minecraft:damage_sensor': { triggers: { cause: 'all', deals_damage: 'no' } }
                    }
                }
            });
            const tags = new Map(definitions.tags);
            const archetype = 'item/minecraft:sulfur_cube_archetype/slow_bouncy';
            tags.set(archetype, definitionOf('tags', archetype, { values: ['minecraft:stone'] }));
            const { runtime } = entityFixture(new TestEntityWorld(), {
                load: () => ({ definitions: { ...definitions, tags }, diagnostics: [] })
            });
            const attacker = runtime.spawn('minecraft:cow', GROUND);
            const empty = runtime.spawn('minecraft:sulfur_cube', { ...GROUND, x: GROUND.x + 2 });
            const carrying = runtime.spawn('minecraft:sulfur_cube', { ...GROUND, x: GROUND.x + 2, z: GROUND.z + 5 });
            equip(carrying!.body, { mainhand: { identifier: 'minecraft:stone', count: 1 } }, runtime.content());
            const hit = (target: number) => {
                runtime.store.get(target)!.body.velocity = { x: 0, y: 0, z: 0 };
                runtime.damage({
                    target,
                    attacker: attacker!.id,
                    cause: 'entity_attack',
                    amount: 1,
                    source: { route: 'mob_attack', knockback: { origin: attacker!.position, levels: 0 } }
                });
                return runtime.store.get(target)!.body.velocity;
            };

            expect(Math.hypot(hit(empty!.id).x, hit(empty!.id).z)).toBeCloseTo(0.4);
            const pushed = hit(carrying!.id);
            expect(pushed.x).toBeGreaterThan(0);
            expect(Math.hypot(pushed.x, pushed.z)).not.toBeCloseTo(0.4);
        });

        it("throws an iron golem's target up 0.4 beyond the push, as Java's IronGolem.doHurtTarget does", () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'minecraft:iron_golem': {
                        components: {
                            'minecraft:health': { value: 100, max: 100 },
                            'minecraft:attack': { damage: 2 },
                            'minecraft:collision_box': { width: 1.4, height: 2.9 }
                        }
                    }
                }
            );
            const golem = runtime.spawn('minecraft:iron_golem', GROUND);
            const cow = runtime.spawn('minecraft:cow', GROUND);
            const byGolem = runtime.spawn('minecraft:cow', { ...GROUND, x: GROUND.x + 1 });
            const byCow = runtime.spawn('minecraft:cow', { ...GROUND, x: GROUND.x + 1 });
            runtime.attack(golem!.body, runtime.mobById(byGolem!.id)!);
            runtime.attack(cow!.body, runtime.mobById(byCow!.id)!);

            const resisted = 1 - byGolem!.facts.knockbackResistance;
            expect(byGolem!.body.velocity.y - byCow!.body.velocity.y).toBeCloseTo(0.4 * resisted);
        });

        it('shares the attacked target through minecraft:angry.broadcast_anger_on_attack', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:angry_mob': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:type_family': { family: ['mob'] },
                            'minecraft:angry': { broadcast_anger_on_attack: true, broadcast_range: 16 }
                        }
                    },
                    'jsprismarine:attack_target': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:type_family': { family: ['target'] }
                        }
                    }
                }
            );
            const attacker = runtime.spawn('jsprismarine:angry_mob', GROUND);
            const receiver = runtime.spawn('jsprismarine:angry_mob', { ...GROUND, x: 1 });
            const target = runtime.spawn('jsprismarine:attack_target', { ...GROUND, x: 2 });
            if (attacker === undefined || receiver === undefined || target === undefined)
                throw new Error('the fixture declares no anger-broadcast entities');
            const targetMob = runtime.mobById(target.id);
            if (targetMob === undefined) throw new Error('the fixture cannot resolve the attack target');

            runtime.attack(attacker.body, targetMob);

            expect(receiver.target).toBe(target.id);
            expect(receiver.instance.attackTarget?.id?.()).toBe(target.id);
        });

        it("drops a lethal hit's loot at once and removes the mob after Java's 20 ticks of dying", () => {
            const { runtime, world } = runtimeOf();
            const cow = runtime.spawn('minecraft:cow', GROUND);
            if (cow === undefined) throw new Error('the fixture declares no cow');

            runtime.hurt(cow, undefined, 'entity_attack', 10);

            expect(world.drops.map((drop) => drop.item.identifier)).toEqual(['minecraft:leather']);
            for (let tick = 1; tick < 20; tick++) runtime.tick(tick);
            expect(runtime.entities().toArray()).toContain(cow);
            expect(cow.body.deathTime).toBe(19);
            runtime.tick(20);
            expect(runtime.entities().toArray()).not.toContain(cow);
            expect(cow.removed).toBe('death');
        });

        it('shows a mob dying with the killing blow, and gone on the tick it leaves', () => {
            const { runtime, world } = runtimeOf();
            const cow = runtime.spawn('minecraft:cow', GROUND);
            if (cow === undefined) throw new Error('the fixture declares no cow');

            runtime.hurt(cow, undefined, 'entity_attack', 10);
            expect(world.deaths).toEqual([{ id: cow.id, stage: 'dying' }]);

            for (let tick = 1; tick < 20; tick++) runtime.tick(tick);
            expect(world.deaths).toHaveLength(1);
            runtime.tick(20);
            expect(world.deaths).toEqual([
                { id: cow.id, stage: 'dying' },
                { id: cow.id, stage: 'gone' }
            ]);
            expect(cow.removed).toBe('death');
        });
    });

    describe('the goal scheduler', () => {
        it('gives a contested control flag to the better priority', () => {
            const world = new TestEntityWorld({
                players: [{ id: 99, identifier: 'minecraft:player', position: { x: 2, y: FLOOR_Y + 1, z: 0 } }]
            });
            const { runtime } = runtimeOf(world);

            const wanderer = runtime.spawn('jsprismarine:wanderer', GROUND);
            runtime.tick(1);

            // `look_at_player` is priority 2 and `random_stroll` is priority 6; both were
            // forced onto the move flag, and 0 is the highest priority.
            expect(wanderer?.instance.goals.names()).toEqual([
                'minecraft:behavior.look_at_player',
                'minecraft:behavior.random_stroll'
            ]);
            expect(wanderer?.instance.goals.holderOf('move')).toBe('minecraft:behavior.look_at_player');
        });

        it('walks the entity to where the running goal sent it', () => {
            // No players, so `look_at_player` cannot start and the stroll takes the move flag.
            const world = new TestEntityWorld({ random: [0.95, 0.5, 0.5, 0.1] });
            const { runtime } = runtimeOf(world);

            const wanderer = runtime.spawn('jsprismarine:wanderer', GROUND);
            const before = { ...(wanderer?.position ?? GROUND) };
            for (let tick = 1; tick <= 20; tick += 1) runtime.tick(tick);

            expect(wanderer?.instance.goals.holderOf('move')).toBe('minecraft:behavior.random_stroll');
            expect(wanderer?.position).not.toEqual(before);
        });

        it('runs no goals for an entity whose definition declares none', () => {
            // Not a vanilla type: Java decides a vanilla mob's goals, whatever its file declares.
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:still': {
                        components: {
                            'minecraft:health': { value: 10, max: 10 },
                            'minecraft:collision_box': { width: 0.9, height: 1.4 }
                        }
                    }
                }
            );

            const still = runtime.spawn('jsprismarine:still', GROUND);
            runtime.tick(1);

            expect(still?.instance.goals.names()).toEqual([]);
        });
    });

    describe('villager professions', () => {
        /** A villager with two jobs, laid out as the Bedrock pack lays them: a group and a become event each. */
        const professions = () => {
            // Not at game time 0, which is Java's `AcquirePoi` mark for a look not yet scheduled.
            const world = new TestEntityWorld({ gameTime: 1000 });
            const { runtime } = entityFixture(
                world,
                {},
                {
                    'minecraft:villager_v2': {
                        components: {
                            'minecraft:health': { value: 20, max: 20 },
                            'minecraft:collision_box': { width: 0.6, height: 1.9 },
                            'minecraft:physics': {}
                        },
                        component_groups: {
                            unskilled: { 'minecraft:variant': { value: 0 } },
                            librarian: { 'minecraft:variant': { value: 5 } }
                        },
                        events: {
                            'minecraft:entity_spawned': { add: { component_groups: ['unskilled'] } },
                            'minecraft:become_unskilled': { add: { component_groups: ['unskilled'] } },
                            'minecraft:become_librarian': { add: { component_groups: ['librarian'] } }
                        }
                    }
                }
            );
            const villager = runtime.spawn('minecraft:villager_v2', GROUND);
            if (villager?.brain === undefined) throw new Error('the fixture villager has no brain');
            return { runtime, villager, world };
        };

        /** A composter three blocks east and a lectern five, outside the two blocks a villager takes a site within. */
        const composter = { x: 3, y: FLOOR_Y + 1, z: 0 };
        const lectern = { x: 5, y: FLOOR_Y + 1, z: 0 };
        /** The job site a villager's brain claims in one tick, which shows the profession it was built for. */
        const claimedSite = (
            runtime: ReturnType<typeof professions>['runtime'],
            villager: ReturnType<typeof professions>['villager'],
            world: TestEntityWorld
        ) => {
            // Java's `AcquirePoi` takes its first look 0 to 19 ticks after the brain first ticks.
            for (let tick = 0; tick < 21; tick++) {
                runtime.tick(1);
                world.advance();
                const site = villager.brain?.getMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE)?.pos;
                if (site !== undefined) return site;
            }
            return undefined;
        };

        it("gives a villager a profession, takes the old job's group away and builds its brain for the job", () => {
            const { runtime, villager } = professions();
            const unemployed = villager.brain;

            runtime.setVillagerProfession(villager.body, 'minecraft:librarian');

            expect(runtime.villagerProfession(villager)).toBe('minecraft:librarian');
            expect(villager.instance.activeComponentGroups()).not.toContain('unskilled');
            // Not which site it claims: a novice librarian with no lectern yet loses the job to
            // `ResetProfession` before its first look for one comes due, as Java's does.
            expect(villager.brain).toBeDefined();
            expect(villager.brain).not.toBe(unemployed);
        });

        it("tells a brain a neighbor villager's profession, none for the unemployed, and nothing of a cow", () => {
            const { runtime, villager } = professions();
            const brainWorld = runtime.brainWorld();
            const asSeen = (entity: NonNullable<typeof villager>) => brainEntityOf(entity, runtime);
            expect(brainWorld.villagerProfessionOf?.(asSeen(villager))).toBe('minecraft:none');

            runtime.setVillagerProfession(villager.body, 'minecraft:librarian');
            expect(brainWorld.villagerProfessionOf?.(asSeen(villager))).toBe('minecraft:librarian');

            const cow = runtime.spawn('minecraft:cow', { ...GROUND, x: 4 });
            if (cow === undefined) throw new Error('the fixture declares no cow');
            expect(brainWorld.villagerProfessionOf?.(asSeen(cow))).toBeUndefined();
        });

        it('puts the profession and the brain back when the unit that changed them fails', () => {
            const { runtime, villager, world } = professions();
            world.setBlock(composter, 'minecraft:composter');
            world.setBlock(lectern, 'minecraft:lectern');
            runtime.invalidateBlockCaches();
            beginMeasuredTick(runtime.store);

            const outcome = runtime.store.unit(() => {
                runtime.setVillagerProfession(villager.body, 'minecraft:librarian');
                throw new Error('planned');
            });

            expect(outcome.failed).toBe(true);
            expect(runtime.villagerProfession(villager)).toBeUndefined();
            expect(villager.instance.activeComponentGroups()).toContain('unskilled');
            // Unemployed again, so it claims the nearest job site of any kind.
            expect(claimedSite(runtime, villager, world)).toEqual(composter);
        });
    });

    describe('villager sleep', () => {
        const villagerFile = {
            'minecraft:villager_v2': {
                components: {
                    'minecraft:health': { value: 20, max: 20 },
                    'minecraft:movement': { value: 2 },
                    'minecraft:collision_box': { width: 0.6, height: 1.9 },
                    'minecraft:physics': {},
                    'minecraft:navigation.walk': {}
                }
            }
        };
        // Direction 1 points the bed west from its foot, so its head is the half beside the villager.
        const head = { x: 1, y: FLOOR_Y + 1, z: 0 };
        const foot = { x: 2, y: FLOOR_Y + 1, z: 0 };

        /** A villager beside a bed at a time of day, and a way to step both the world and the runtime. */
        const bedroom = (dayTime: number) => {
            const world = new TestEntityWorld({ dayTime, gameTime: 1000 });
            world.setBlock(head, 'minecraft:bed', { direction: 1, head_piece_bit: true, occupied_bit: false });
            world.setBlock(foot, 'minecraft:bed', { direction: 1, head_piece_bit: false, occupied_bit: false });
            // The vanilla datapack's two tags, which name Java's beds; the fixture holds no datapack.
            const definitions = entityFixtureStack(villagerFile);
            const tags = new Map(definitions.tags);
            tags.set(
                'block/minecraft:beds',
                definitionOf('tags', 'block/minecraft:beds', { values: ['minecraft:red_bed'] })
            );
            const sleepable = 'block/minecraft:villagers_can_sleep_on_bed';
            tags.set(sleepable, definitionOf('tags', sleepable, { values: ['#minecraft:beds'] }));
            const { runtime } = entityFixture(world, {
                load: () => ({ definitions: { ...definitions, tags }, diagnostics: [] })
            });
            const villager = runtime.spawn('minecraft:villager_v2', GROUND);
            if (villager === undefined) throw new Error('the fixture declares no minecraft:villager_v2');
            let tick = 0;
            const run = (ticks: number) => {
                for (let step = 0; step < ticks; step += 1) {
                    runtime.tick(tick++);
                    world.advance();
                }
            };
            const occupied = (at: typeof head) => isBedOccupied(world.world, at);
            return { world, runtime, villager, run, occupied };
        };

        it("claims a bed's head as its home at night and lies down in it", () => {
            const { villager, run, occupied } = bedroom(13_000);

            run(40);

            expect(villager.brain?.getMemory(MemoryModuleTypes.HOME)?.pos).toEqual(head);
            expect(villager.body.sleepingPos).toEqual(head);
            expect(occupied(head)).toBe(true);
            expect(villager.brain?.getMemory(MemoryModuleTypes.LAST_SLEPT)).toBeDefined();
        });

        it('gets up beside the bed once morning ends its rest, and remembers when it woke', () => {
            const { world, villager, run, occupied } = bedroom(23_900);
            run(40);
            expect(villager.body.sleepingPos).toEqual(head);

            run(200);

            expect(world.world.level.dayTime()).toBeLessThan(2000);
            expect(villager.body.sleepingPos).toBeUndefined();
            expect(occupied(head)).toBe(false);
            expect(villager.brain?.getMemory(MemoryModuleTypes.LAST_WOKEN)).toBeDefined();
            expect(villager.position.y).toBeLessThan(head.y + 0.4);
        });

        it('gets up and panics when something hits it in bed, and runs from what hit it', () => {
            const { runtime, villager, run } = bedroom(13_000);
            run(40);
            expect(villager.body.sleepingPos).toEqual(head);
            // Farther than the eight blocks the hostile sensor sees, so only the blow can scare it.
            const attacker = runtime.spawn('minecraft:villager_v2', { ...GROUND, x: GROUND.x + 12 });
            if (attacker === undefined) throw new Error('the fixture declares no minecraft:villager_v2');

            runtime.hurt(villager, attacker.id, 'entity_attack', 1);
            expect(villager.body.sleepingPos).toBeUndefined();
            // The hurt-by sensor scans once a second.
            run(21);

            expect(villager.brain?.getMemory(MemoryModuleTypes.HURT_BY_ENTITY)?.id).toBe(String(attacker.id));
            expect(villager.brain?.getActiveNonCoreActivity()).toBe(Activities.PANIC);
            expect(villager.body.sleepingPos).toBeUndefined();
        });

        it('gets up when its bed is broken under it', () => {
            const { world, runtime, villager, run } = bedroom(13_000);
            run(40);
            expect(villager.body.sleepingPos).toEqual(head);

            world.setBlock(head, 'minecraft:air');
            world.setBlock(foot, 'minecraft:air');
            runtime.invalidateBlockCaches();
            run(1);

            expect(villager.body.sleepingPos).toBeUndefined();
            expect(villager.brain?.getMemory(MemoryModuleTypes.LAST_WOKEN)).toBeDefined();
        });
    });

    describe('villager work', () => {
        const villagerFile = {
            'minecraft:villager_v2': {
                components: {
                    'minecraft:health': { value: 20, max: 20 },
                    'minecraft:movement': { value: 2 },
                    'minecraft:collision_box': { width: 0.6, height: 1.9 },
                    'minecraft:physics': {},
                    'minecraft:navigation.walk': {},
                    'minecraft:inventory': { inventory_size: 8, private: true }
                }
            }
        };
        const village = () => {
            const world = new TestEntityWorld();
            const { runtime } = entityFixture(world, {}, villagerFile);
            return { world, runtime };
        };
        const composterAt = { x: 3, y: FLOOR_Y + 1, z: 0 };

        it('lists a composter as a farmer’s job site and gives each site to one villager', () => {
            const { world, runtime } = village();
            world.setBlock(composterAt, 'minecraft:composter');

            const sites = runtime.javaPointsOfInterest(GROUND, 16, (type) => type === 'minecraft:farmer');

            expect(sites).toEqual([{ pos: composterAt, type: 'minecraft:farmer', hasSpace: true }]);
            expect(runtime.claimPoi(composterAt, 1)).toBe(true);
            expect(runtime.claimPoi(composterAt, 2)).toBe(false);
            expect(runtime.javaPointsOfInterest(GROUND, 16, () => true)[0]?.hasSpace).toBe(false);

            runtime.releasePoi(composterAt, 1);
            expect(runtime.claimPoi(composterAt, 2)).toBe(true);
        });

        it('bakes bread at the composter the brain names', () => {
            const { world, runtime } = village();
            world.setBlock(composterAt, 'minecraft:composter');
            const villager = runtime.spawn('minecraft:villager_v2', GROUND);
            if (villager === undefined) throw new Error('the fixture declares no minecraft:villager_v2');
            give(villager.body, ['minecraft:wheat', 'minecraft:wheat', 'minecraft:wheat'], runtime.content());

            expect(runtime.villagerTask(villager.body, 'work_at_composter', composterAt)).toBe(true);

            expect(carriedOf(villager.body)).toEqual(['minecraft:bread']);
        });

        it('has a child only when both are fed, grown and a bed is free', () => {
            const { world, runtime } = village();
            const first = runtime.spawn('minecraft:villager_v2', GROUND);
            const second = runtime.spawn('minecraft:villager_v2', { ...GROUND, x: 1.5 });
            if (first === undefined || second === undefined) throw new Error('no villagers');
            for (const villager of [first, second])
                give(villager.body, [...Array(3).fill('minecraft:bread')], runtime.content());
            const before = runtime.entities().toArray().length;

            expect(runtime.villagerTask(first.body, 'make_love', second.id)).toBe(false);
            expect(runtime.entities().toArray()).toHaveLength(before);

            // A home is a bed's head, which is where a villager sleeps.
            world.setBlock({ x: 4, y: FLOOR_Y + 1, z: 0 }, 'minecraft:bed', { head_piece_bit: true });
            runtime.invalidateBlockCaches();
            expect(runtime.villagerTask(first.body, 'make_love', second.id)).toBe(true);

            expect(runtime.entities().toArray()).toHaveLength(before + 1);
            expect(carriedOf(first.body)).toEqual([]);
            expect(runtime.villagerCanBreed(first.body, second.id)).toBe(false);
        });

        it('remembers the player who fed the golden apple, and discounts that player alone', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    ...villagerFile,
                    'minecraft:zombie_villager_v2': villagerFile['minecraft:villager_v2']
                }
            );
            const zombie = runtime.spawn('minecraft:zombie_villager_v2', GROUND);
            if (zombie === undefined) throw new Error('the fixture declares no zombie villager');

            runtime.interactWithItem(zombie.id, 6, 'minecraft:golden_apple');
            expect(zombie.body.curedBy).toBeUndefined();

            mergeStatusEffect(zombie.body.statusEffects, {
                id: 'minecraft:weakness',
                amplifier: 0,
                durationTicks: 200
            });
            runtime.interactWithItem(zombie.id, 7, 'minecraft:golden_apple');
            const cured = runtime.spawn('minecraft:villager_v2', { ...GROUND, x: 2.5 });
            const bystander = runtime.spawn('minecraft:villager_v2', { ...GROUND, x: 5.5 });
            if (cured === undefined || bystander === undefined) throw new Error('no villagers');
            cured.body.curedBy = zombie.body.curedBy;

            expect(zombie.body.curedBy).toBe('player-7');
            expect(runtime.curedFacts(cured.id, 7)).toEqual({ curedByPlayer: true, nearbyCured: 0 });
            expect(runtime.curedFacts(cured.id, 8)).toEqual({ curedByPlayer: false, nearbyCured: 0 });
            expect(runtime.curedFacts(bystander.id, 8)).toEqual({ curedByPlayer: false, nearbyCured: 1 });
        });

        it('shares food with a villager that has too little', () => {
            const { runtime } = village();
            const first = runtime.spawn('minecraft:villager_v2', GROUND);
            const second = runtime.spawn('minecraft:villager_v2', { ...GROUND, x: 1.5 });
            if (first === undefined || second === undefined) throw new Error('no villagers');
            give(first.body, [...Array(4).fill('minecraft:bread')], runtime.content());

            expect(runtime.villagerTask(first.body, 'trade_with_villager', second.id)).toBe(true);

            expect(carriedOf(second.body)).toEqual(['minecraft:bread', 'minecraft:bread']);
        });
    });

    describe('brains', () => {
        it('runs a brain mob’s brain and reaches an activity', () => {
            const { runtime } = runtimeOf();

            const goat = runtime.spawn('minecraft:goat', GROUND);
            runtime.tick(1);

            expect(goat?.brainMob?.id).toBe('minecraft:goat');
            expect(goat?.brain?.isActive(Activities.IDLE)).toBe(true);
        });

        it('leaves a goal-only entity without a brain', () => {
            const { runtime } = runtimeOf();

            expect(runtime.spawn('minecraft:cow', GROUND)?.brain).toBeUndefined();
        });

        it('runs the goal scheduler for everything that is not a brain mob', () => {
            const { runtime } = runtimeOf();

            expect(runtime.spawn('minecraft:cow', GROUND)?.runsGoals).toBe(true);
            expect(runtime.spawn('minecraft:goat', GROUND)?.runsGoals).toBe(false);
        });

        it('does not run Bedrock goals for a brain-only piglin', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'minecraft:piglin': {
                        components: {
                            'minecraft:health': { value: 16, max: 16 },
                            'minecraft:movement': { value: 0.35 },
                            'minecraft:collision_box': { width: 0.6, height: 1.95 },
                            'minecraft:barter': {},
                            'minecraft:behavior.barter': { priority: 5 }
                        }
                    }
                }
            );

            const piglin = runtime.spawn('minecraft:piglin', GROUND);
            runtime.tick(1);

            expect(piglin?.runsGoals).toBe(false);
            expect(piglin?.instance.goals.runningGoals()).toEqual([]);
        });

        it('routes a walking brain mob around solid blocks', () => {
            const world = new TestEntityWorld();
            world.setBlock({ x: 1, y: FLOOR_Y + 1, z: 0 }, 'minecraft:stone');
            world.setBlock({ x: 1, y: FLOOR_Y + 2, z: 0 }, 'minecraft:stone');
            const { runtime } = brainGoatRuntime('walk', world);
            const goat = runtime.spawn('minecraft:goat', GROUND);
            if (goat?.brain === undefined) throw new Error('the fixture declares no brain for minecraft:goat');

            const mob = brainMobOf(goat, goat.brain, runtime);
            const target = { x: 2.5, y: FLOOR_Y + 1, z: 0.5 };
            expect(mob.navigation.moveTo(target, 1)).toBe(true);
            for (let tick = 0; tick < 30; tick += 1) {
                expect(mob.navigation.moveTo(target, 1)).toBe(true);
                sweepNavigation(goat.instance);
                goat.body.step();
                expect(Math.floor(goat.position.x) === 1 && Math.floor(goat.position.z) === 0).toBe(false);
            }
        });

        it('walks a brain mob up to a solid block it cannot stand in, as a villager walks to its bed', () => {
            const world = new TestEntityWorld();
            world.setBlock({ x: 4, y: FLOOR_Y + 1, z: 0 }, 'minecraft:stone');
            const { runtime } = brainGoatRuntime('walk', world);
            const goat = runtime.spawn('minecraft:goat', GROUND);
            if (goat?.brain === undefined) throw new Error('the fixture declares no brain for minecraft:goat');

            const mob = brainMobOf(goat, goat.brain, runtime);
            const block = { x: 4.5, y: FLOOR_Y + 1, z: 0.5 };
            expect(mob.navigation.canReach(block)).toBe(false);
            expect(mob.navigation.canReach(block, 1)).toBe(true);
            expect(mob.navigation.canApproach?.(block)).toBe(true);
            expect(mob.navigation.moveTo(block, 1)).toBe(true);
            for (let tick = 0; tick < 60; tick += 1) {
                sweepNavigation(goat.instance);
                goat.body.step();
            }

            expect(Math.floor(goat.position.x)).toBe(3);
        });

        it('does not let a walking brain mob fly to a position without ground support', () => {
            const { runtime } = brainGoatRuntime('walk');
            const goat = runtime.spawn('minecraft:goat', GROUND);
            if (goat?.brain === undefined) throw new Error('the fixture declares no brain for minecraft:goat');

            const mob = brainMobOf(goat, goat.brain, runtime);
            const target = { x: 0.5, y: FLOOR_Y + 5, z: 0.5 };
            expect(mob.navigation.canReach(target)).toBe(false);
            expect(mob.navigation.moveTo(target, 1)).toBe(false);
            for (let tick = 0; tick < 30; tick += 1) goat.body.step();

            expect(goat.position.y).toBe(GROUND.y);
        });

        it('lets a brain mob fly when its navigation component allows it', () => {
            const { runtime } = brainGoatRuntime('fly');
            const goat = runtime.spawn('minecraft:goat', GROUND);
            if (goat?.brain === undefined) throw new Error('the fixture declares no brain for minecraft:goat');

            const mob = brainMobOf(goat, goat.brain, runtime);
            const target = { x: 0.5, y: FLOOR_Y + 5, z: 0.5 };
            expect(mob.navigation.moveTo(target, 1)).toBe(true);
            for (let tick = 0; tick < 10; tick += 1) {
                expect(mob.navigation.moveTo(target, 1)).toBe(true);
                sweepNavigation(goat.instance);
                goat.body.step();
            }

            expect(goat.position.y).toBeGreaterThan(GROUND.y);
        });
    });

    describe('death', () => {
        it('drops what the entity’s own loot table rolls', () => {
            const world = new TestEntityWorld();
            const { runtime } = runtimeOf(world);

            const cow = runtime.spawn('minecraft:cow', GROUND);
            runtime.kill(cow!);

            expect(world.drops.map((drop) => drop.item.identifier)).toEqual(['minecraft:leather']);
            for (let tick = 1; tick <= 20; tick++) runtime.tick(tick);
            expect(runtime.entities().toArray()).toHaveLength(0);
        });

        it('saves a mob in its death animation and brings it back dying, where it finishes', () => {
            const world = new TestEntityWorld();
            const { runtime } = runtimeOf(world);
            const cow = runtime.spawn('minecraft:cow', GROUND);
            if (cow === undefined) throw new Error('the fixture declares no cow');
            runtime.kill(cow);
            for (let tick = 1; tick <= 5; tick++) runtime.tick(tick);

            const saved = dataEntityRecordOf(cow, undefined);
            runtime.remove(cow.id, 'test save');
            expect(saved.deathTime).toBe(5);
            const restored = runtime.restore(saved, GROUND);
            if (restored === undefined) throw new Error('the fixture could not restore the cow');

            // Java's `DeathTime`: it goes on from where it was, and leaves after the rest of it.
            for (let tick = 6; tick < 20; tick++) runtime.tick(tick);
            expect(restored.removed).toBeUndefined();
            runtime.tick(20);
            expect(restored.removed).toBe('death');
            expect(world.drops.map((drop) => drop.item.identifier)).toEqual(['minecraft:leather']);
        });

        it('rolls nothing with doMobLoot off, and still takes the entity', () => {
            const world = new TestEntityWorld({ gameRules: { doMobLoot: false } });
            const { runtime } = runtimeOf(world);

            const cow = runtime.spawn('minecraft:cow', GROUND);
            runtime.kill(cow!);

            expect(world.drops).toHaveLength(0);
            for (let tick = 1; tick <= 20; tick++) runtime.tick(tick);
            expect(runtime.entities().toArray()).toHaveLength(0);
        });
    });

    describe('the explosion a killing hit queues', () => {
        /**
         * The vanilla crystal's shape, trimmed to what the runtime reads
         * (bedrock-samples 1.26.50, `behavior_pack/entities/ender_crystal.json`).
         */
        const CRYSTAL = {
            components: {
                'minecraft:collision_box': { width: 2, height: 2 },
                'minecraft:fire_immune': {},
                'minecraft:health': { value: 1, max: 1 },
                'minecraft:on_hurt': { event: 'minecraft:crystal_explode', target: 'self' },
                'minecraft:physics': {}
            },
            component_groups: {
                crystal_exploding: {
                    'minecraft:explode': {
                        causes_fire: false,
                        fuse_lit: true,
                        power: 6,
                        destroy_affected_by_griefing: true,
                        fuse_length: 0
                    }
                }
            },
            events: {
                'minecraft:crystal_explode': { add: { component_groups: ['crystal_exploding'] } }
            }
        };

        it('explodes a killed crystal once, inside the blow that killed it', () => {
            const world = new TestEntityWorld();
            const { runtime, removed } = entityFixture(world, {}, { 'minecraft:ender_crystal': CRYSTAL });
            const crystal = runtime.spawn('minecraft:ender_crystal', GROUND);
            const bystander = runtime.spawn('minecraft:cow', { ...GROUND, x: 3 });
            if (crystal === undefined || bystander === undefined)
                throw new Error('the fixture declares no crystal and cow');

            runtime.hurt(crystal, undefined, 'entity_attack', 1);
            expect(runtime.entities().toArray()).not.toContain(crystal);
            runtime.tick(1);

            expect(removed.map((entry) => [entry.entity.identifier, entry.reason])).toContainEqual([
                'minecraft:ender_crystal',
                'explosion'
            ]);
            expect(world.sounds.filter((sound) => sound === 'random.explode')).toHaveLength(1);
            expect(bystander.instance.attributes.get('health')?.current).toBeLessThan(10);
        });

        it('does not explode a crystal an explosion already destroyed', () => {
            const world = new TestEntityWorld();
            const { runtime, removed } = entityFixture(world, {}, { 'minecraft:ender_crystal': CRYSTAL });
            const first = runtime.spawn('minecraft:ender_crystal', GROUND);
            const second = runtime.spawn('minecraft:ender_crystal', { ...GROUND, x: 3 });
            if (first === undefined || second === undefined) throw new Error('the fixture declares no crystals');

            runtime.hurt(first, undefined, 'entity_attack', 1);
            runtime.tick(1);
            runtime.tick(2);

            expect(first.removed).toBe('explosion');
            expect(second.removed).toBe('death');
            expect(world.sounds.filter((sound) => sound === 'random.explode')).toHaveLength(1);
            expect(removed.map((entry) => entry.entity.identifier)).toEqual([
                'minecraft:ender_crystal',
                'minecraft:ender_crystal'
            ]);
        });

        it('leaves a lit fuse with time on it to die unexploded, as a swelling creeper does', () => {
            const world = new TestEntityWorld();
            const { runtime } = entityFixture(
                world,
                {},
                {
                    'jsprismarine:sweller': {
                        components: {
                            'minecraft:health': { value: 1, max: 1 },
                            'minecraft:collision_box': { width: 0.6, height: 1.8 },
                            'minecraft:physics': {},
                            'minecraft:on_hurt': { event: 'jsprismarine:prime', target: 'self' }
                        },
                        component_groups: {
                            primed: {
                                'minecraft:explode': { fuse_lit: true, fuse_length: 1.5, power: 3 }
                            }
                        },
                        events: { 'jsprismarine:prime': { add: { component_groups: ['primed'] } } }
                    }
                }
            );
            const sweller = runtime.spawn('jsprismarine:sweller', GROUND);
            if (sweller === undefined) throw new Error('the fixture declares no sweller');

            runtime.hurt(sweller, undefined, 'entity_attack', 1);
            runtime.tick(1);

            expect(sweller.removed).toBe('death');
            expect(world.sounds).not.toContain('random.explode');
        });
    });

    describe('the void', () => {
        /** Sixty-five blocks under the test world's -64 floor: one past where the void begins. */
        const BELOW_THE_WORLD = { ...GROUND, y: -64 - 65 };

        it('hurts a mob four half-hearts on the void\u2019s half-second beat', () => {
            const { runtime } = runtimeOf(new TestEntityWorld({ gameTime: 10 }));
            const cow = runtime.spawn('minecraft:cow', BELOW_THE_WORLD);
            if (cow === undefined) throw new Error('the fixture declares no minecraft:cow');

            runtime.tick(1);

            expect(cow.instance.attributes.get('health')?.current).toBe(6);
        });

        it('waits between beats', () => {
            const { runtime } = runtimeOf(new TestEntityWorld({ gameTime: 5 }));
            const cow = runtime.spawn('minecraft:cow', BELOW_THE_WORLD);
            if (cow === undefined) throw new Error('the fixture declares no minecraft:cow');

            runtime.tick(1);

            expect(cow.instance.attributes.get('health')?.current).toBe(10);
        });

        it('leaves a mob alone just above the depth', () => {
            const { runtime } = runtimeOf(new TestEntityWorld({ gameTime: 10 }));
            const cow = runtime.spawn('minecraft:cow', { ...GROUND, y: -64 - 63 });
            if (cow === undefined) throw new Error('the fixture declares no minecraft:cow');

            runtime.tick(1);

            expect(cow.instance.attributes.get('health')?.current).toBe(10);
        });

        it('discards something with no health to take', () => {
            const { runtime } = entityFixture(
                new TestEntityWorld(),
                {},
                {
                    'jsprismarine:pebble': {
                        components: {
                            'minecraft:collision_box': { width: 0.25, height: 0.25 },
                            'minecraft:physics': {}
                        }
                    }
                }
            );
            const pebble = runtime.spawn('jsprismarine:pebble', BELOW_THE_WORLD);
            if (pebble === undefined) throw new Error('the fixture declares no jsprismarine:pebble');

            runtime.tick(1);

            expect(pebble.removed).toBe('fell_out_of_world');
        });
    });

    describe('the dragon damage rules', () => {
        /**
         * The vanilla dragon's shape, trimmed to its damage path
         * (bedrock-samples 1.26.50, `behavior_pack/entities/ender_dragon.json`).
         */
        const DRAGON = {
            components: {
                'minecraft:health': { value: 200, max: 200 },
                'minecraft:collision_box': { width: 13, height: 4 },
                'minecraft:physics': { has_gravity: false, has_collision: false },
                'minecraft:type_family': { family: ['dragon', 'mob'] },
                'minecraft:on_death': { event: 'minecraft:start_death', target: 'self' }
            },
            component_groups: {
                dragon_death: { 'minecraft:behavior.dragondeath': { priority: 0 } }
            },
            events: {
                'minecraft:start_death': { add: { component_groups: ['dragon_death'] } }
            }
        };

        const PLAYER_ID = 99;

        const dragonRuntime = () => {
            const world = new TestEntityWorld({
                players: [{ id: PLAYER_ID, identifier: 'minecraft:player', position: GROUND }]
            });
            const fixture = entityFixture(world, {}, { 'minecraft:ender_dragon': DRAGON });
            const dragon = fixture.runtime.spawn('minecraft:ender_dragon', GROUND);
            if (dragon === undefined) throw new Error('the fixture declares no minecraft:ender_dragon');
            return { ...fixture, dragon };
        };

        it('lands a player blow at a quarter of the amount plus one', () => {
            const { runtime, dragon } = dragonRuntime();

            runtime.hurt(dragon, PLAYER_ID, 'entity_attack', 10);

            expect(dragon.instance.attributes.get('health')?.current).toBe(200 - (10 / 4 + 1));
        });

        it('caps the flat part of the blow at the amount itself', () => {
            const { runtime, dragon } = dragonRuntime();

            runtime.hurt(dragon, PLAYER_ID, 'entity_attack', 0.5);

            expect(dragon.instance.attributes.get('health')?.current).toBe(200 - (0.5 / 4 + 0.5));
        });

        it('ignores a blow from anything that is neither a player nor an explosion', () => {
            const { runtime, dragon } = dragonRuntime();
            const cow = runtime.spawn('minecraft:cow', { ...GROUND, x: 2 });
            if (cow === undefined) throw new Error('the fixture declares no minecraft:cow');

            runtime.hurt(dragon, undefined, 'entity_attack', 10);
            runtime.hurt(dragon, cow.id, 'entity_attack', 10);
            runtime.hurt(dragon, undefined, 'fire_tick', 10);

            expect(dragon.instance.attributes.get('health')?.current).toBe(200);
        });

        it('lands a `/kill` whole, with nobody behind it', () => {
            const { runtime, dragon } = dragonRuntime();

            runtime.hurt(dragon, undefined, 'self_destruct', 200);
            runtime.tick(1);

            expect(dragon.instance.attributes.get('health')?.current).toBe(0);
            expect(dragon.instance.hasComponent('minecraft:behavior.dragondeath')).toBe(true);
        });

        it('counts explosion damage from any source', () => {
            const { runtime, dragon } = dragonRuntime();

            runtime.hurt(dragon, undefined, 'entity_explosion', 8);
            runtime.hurt(dragon, undefined, 'block_explosion', 8);

            expect(dragon.instance.attributes.get('health')?.current).toBe(200 - 2 * (8 / 4 + 1));
        });

        it('announces the death animation to the host once, when the hold begins', () => {
            const { runtime, world, dragon } = dragonRuntime();

            runtime.hurt(dragon, PLAYER_ID, 'entity_attack', 1000);
            runtime.tick(1);
            runtime.tick(2);

            expect(world.deathAnimations).toEqual([dragon.id]);
        });

        it('announces no death animation for a mob that dies outright', () => {
            const { runtime, world } = dragonRuntime();
            const cow = runtime.spawn('minecraft:cow', { ...GROUND, x: 2 });
            if (cow === undefined) throw new Error('the fixture declares no minecraft:cow');

            runtime.hurt(cow, PLAYER_ID, 'entity_attack', 100);
            for (let tick = 1; tick <= 20; tick++) runtime.tick(tick);

            expect(cow.removed).toBe('death');
            expect(world.deathAnimations).toEqual([]);
        });

        it('ignores damage while the death animation holds the dragon', () => {
            const { runtime, dragon } = dragonRuntime();

            runtime.hurt(dragon, PLAYER_ID, 'entity_attack', 1000);
            runtime.tick(1);

            expect(dragon.removed).toBeUndefined();
            expect(dragon.instance.hasComponent('minecraft:behavior.dragondeath')).toBe(true);
            const held = dragon.instance.attributes.get('health')?.current;

            runtime.hurt(dragon, PLAYER_ID, 'entity_attack', 10);

            expect(dragon.instance.attributes.get('health')?.current).toBe(held);
            expect(dragon.removed).toBeUndefined();
        });
    });

    describe('beam, base and invulnerable spawn state', () => {
        it('carries the beam target, base plate and invulnerable state onto the spawned body', () => {
            const { runtime } = runtimeOf();

            const crystal = runtime.spawn('minecraft:cow', GROUND, {
                beamTarget: { x: 0, y: 128, z: 0 },
                showBottom: false,
                invulnerable: true
            });

            expect(crystal?.body.beamTarget).toEqual({ x: 0, y: 128, z: 0 });
            expect(crystal?.body.showBottom).toBe(false);
            expect(crystal?.body.invulnerable).toBe(true);
        });

        it('leaves the three fields at their defaults when the spawn names none', () => {
            const { runtime } = runtimeOf();

            const cow = runtime.spawn('minecraft:cow', GROUND);

            expect(cow?.body.beamTarget).toBeUndefined();
            expect(cow?.body.showBottom).toBeUndefined();
            expect(cow?.body.invulnerable).toBe(false);
        });

        it('refuses melee and explosion damage while the record says invulnerable', () => {
            const { runtime } = runtimeOf();
            const guarded = runtime.spawn('minecraft:cow', GROUND, { invulnerable: true });
            if (guarded === undefined) throw new Error('the fixture declares no minecraft:cow');

            runtime.hurt(guarded, undefined, 'entity_attack', 5);
            runtime.hurt(guarded, undefined, 'entity_explosion', 5);
            runtime.hurt(guarded, undefined, 'block_explosion', 5);

            expect(guarded.instance.attributes.get('health')?.current).toBe(10);
            expect(runtime.entities().toArray()).toContain(guarded);
        });
    });

    describe('counting', () => {
        it('counts entities of one type within a radius', () => {
            const { runtime } = runtimeOf();

            runtime.spawn('minecraft:cow', GROUND);
            runtime.spawn('minecraft:cow', { x: 20, y: FLOOR_Y + 1, z: 0 });

            expect(runtime.countOfType('minecraft:cow', GROUND, 5)).toBe(1);
            expect(runtime.countOfType('minecraft:cow', GROUND, 30)).toBe(2);
        });

        it('counts a population pool only while its entities are alive', () => {
            const { runtime } = runtimeOf();

            const cow = runtime.spawn('minecraft:cow', GROUND, { pool: 'animal' });
            expect(runtime.poolCount('animal')).toBe(1);

            runtime.remove(cow!.id, 'despawn');
            expect(runtime.poolCount('animal')).toBe(0);
        });
    });
});
