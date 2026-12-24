/**
 * The player systems over a store player: the same survival rules a legacy player runs, written
 * through logged component fields and run from the entity pass, reading loaded chunks only.
 * Asserted as health, component values and change log entries.
 */
import { AIR_STATE } from '@jsprismarine/entities';
import { Gametype, LevelEvent } from '@jsprismarine/minecraft';
import { describe, expect, it } from 'vitest';

import { PLAYER_IDENTIFIER } from '../playerOverlay';
import {
    enteredStorePlayer,
    fieldsOf,
    logged,
    SHIPPED_PLAYER,
    storePlayerFixture
} from '../../testing/storePlayer.test.helper';
import UUID from '@jsprismarine/protocol/bedrock/wire/structures/UUID';

import { Item } from '../../item/Item';

import { definitionOf } from '../../content/ContentOptions';
import type { ContentPosition } from '../../content/world/adapter';
import { moveStorePlayer, spawnStorePlayer, StorePlayers } from './storePlayers';
import type { DataEntity } from './DataEntity';
import { THORNS_HIT_SOUND } from './EntityRuntime';
import { SINCE_FALL_RESET_INSIDE_BLOCK } from './fallResetting';
import type { EntityWorldFacts } from './host';
import type { EntityFixture } from './testing';
import { entityFixtureStack, FLOOR_Y, TestEntityWorld } from './testing';
import { beginMeasuredTick } from '../../testing/changeTicks.test.helper';

/** A store player standing on the fixture's floor, and its components. */
const standingPlayer = (fixture: EntityFixture, at = { x: 0.5, y: FLOOR_Y + 1, z: 0.5 }) => {
    const player = fixture.runtime.spawn(PLAYER_IDENTIFIER, at)!;
    return { player, components: fixture.runtime.playerSystems.componentsOf(player) };
};

const healthOf = (entity: DataEntity) => entity.instance.attributes.get('health')?.current;

/** The block a store player standing on the floor has its eyes in. */
const HEAD = { x: 0, y: FLOOR_Y + 2, z: 0 };

/**
 * Ticks the runtime `count` times from `from`, inside one logged tick each, and returns every
 * entry, the ones the store held from between ticks included.
 */
const ticks = (fixture: EntityFixture, count: number, from = 1) => {
    const entries = [];
    const { store } = fixture.runtime;
    for (let tick = from; tick < from + count; tick += 1) {
        store.beginTick();
        fixture.runtime.tick(tick);
        entries.push(...(store.sealTick()?.entries ?? []));
    }
    return entries;
};

/** Reports one client move of a store player, as the input step would. */
const report = (fixture: EntityFixture, player: DataEntity, at: { x?: number; y: number }, onGround: boolean) =>
    fixture.runtime.applyClientMovement(player.id, {
        position: { x: at.x ?? 0.5, y: at.y, z: 0.5 },
        yaw: 0,
        pitch: 0,
        onGround
    });

/** Drops a store player from `height` blocks above the floor to it, a block a report, and lands it. */
const dropFrom = (fixture: EntityFixture, player: DataEntity, height: number) =>
    logged(fixture.runtime, () => {
        report(fixture, player, { y: FLOOR_Y + 1 + height }, false);
        for (let fallen = 1; fallen <= height; fallen += 1)
            report(fixture, player, { y: FLOOR_Y + 1 + height - fallen }, fallen === height);
    });

describe('a store player', () => {
    describe('hunger', () => {
        it('starves on the four-second clock with an empty bar, through the damage pipeline', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            components.set('vitals.food', 0);

            const quiet = logged(fixture.runtime, () => fixture.runtime.tick(79));
            expect(healthOf(player)).toBe(20);
            expect(fieldsOf(quiet, 'attribute:health')).toHaveLength(0);

            const starved = logged(fixture.runtime, () => fixture.runtime.tick(80));
            expect(healthOf(player)).toBe(19);
            expect(fieldsOf(starved, 'attribute:health')).toHaveLength(1);
        });

        it.each([
            ['easy', 11, 10],
            ['easy', 10, 10],
            ['normal', 2, 1],
            ['normal', 1, 1],
            ['hard', 1, 0]
        ] as const)('starves a player on %s from %d health to %d', (difficulty, health, after) => {
            const fixture = storePlayerFixture(new TestEntityWorld({ difficulty }));
            const { player, components } = standingPlayer(fixture);
            components.set('vitals.food', 0);
            player.instance.attributes.set('health', health);

            fixture.runtime.tick(80);

            expect(healthOf(player)).toBe(after);
        });

        it('keeps the food bar on Peaceful and refills it, healing a hurt player', () => {
            const fixture = storePlayerFixture(new TestEntityWorld({ difficulty: 'peaceful' }));
            const { player, components } = standingPlayer(fixture);
            components.set('vitals.food', 10);
            components.set('vitals.saturation', 0);
            components.set('vitals.exhaustion', 5);
            player.instance.attributes.set('health', 15);

            fixture.runtime.tick(20);

            // The exhaustion is spent without costing food, and the tick adds a point of food and
            // half a heart.
            expect(components.get('vitals.exhaustion')).toBe(1);
            expect(components.get('vitals.food')).toBe(11);
            expect(healthOf(player)).toBe(16);
        });

        it('heals a well-fed player and pays for it in exhaustion, food once saturation is gone', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            components.set('vitals.saturation', 0);
            player.instance.attributes.set('health', 15);

            const healed = logged(fixture.runtime, () => fixture.runtime.tick(80));

            expect(healthOf(player)).toBe(16);
            expect(components.get('vitals.exhaustion')).toBe(6);
            expect(fieldsOf(healed, 'vitals.exhaustion')).toHaveLength(1);

            // The next tick spends it, as Java's FoodData.tick does: one point of food and two
            // left over.
            const spent = logged(fixture.runtime, () => fixture.runtime.tick(81));
            expect(components.get('vitals.food')).toBe(19);
            expect(components.get('vitals.exhaustion')).toBe(2);
            expect(fieldsOf(spent, 'vitals.food')).toHaveLength(1);
            expect(fieldsOf(spent, 'vitals.exhaustion')).toHaveLength(1);
        });

        it('heals a full, saturated player every half second, spending the saturation', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            player.instance.attributes.set('health', 15);

            // A fresh player holds 5 saturation, so Java's FoodData.tick heals 5 / 6 at tick 10.
            fixture.runtime.tick(10);

            expect(healthOf(player)).toBeCloseTo(15 + 5 / 6, 10);
            expect(components.get('vitals.exhaustion')).toBe(5);
        });

        it('does not heal with natural regeneration turned off', () => {
            const fixture = storePlayerFixture(new TestEntityWorld({ gameRules: { naturalRegeneration: false } }));
            const { player } = standingPlayer(fixture);
            player.instance.attributes.set('health', 15);

            fixture.runtime.tick(80);
            expect(healthOf(player)).toBe(15);
        });

        it('undoes a hunger write with the unit that made it', () => {
            const fixture = storePlayerFixture();
            const { components } = standingPlayer(fixture);

            const entries = logged(fixture.runtime, () => {
                const outcome = fixture.runtime.store.unit(() => {
                    components.set('vitals.food', 7);
                    throw new Error('planned');
                });
                expect(outcome.failed).toBe(true);
            });

            expect(components.get('vitals.food')).toBe(20);
            expect(fieldsOf(entries, 'vitals.food')).toHaveLength(0);
        });
    });

    describe('breath', () => {
        it('empties with the head underwater, one logged entry a tick', () => {
            const fixture = storePlayerFixture();
            fixture.world.setBlock(HEAD, 'minecraft:water');
            const { components } = standingPlayer(fixture);

            const entries = ticks(fixture, 3);

            expect(components.get('vitals.air')).toBe(components.maxAir() - 3);
            expect(components.get('vitals.breathing')).toBe(false);
            expect(fieldsOf(entries, 'vitals.air')).toHaveLength(3);
            expect(fieldsOf(entries, 'vitals.breathing')).toHaveLength(1);
        });

        it('keeps air at the Respiration rate for a helmet worn on the store player', () => {
            // The fixture stack carries no enchantments, so the test brings Java's own
            // respiration definition, whose oxygen bonus is what the fix reads.
            const fixture = storePlayerFixture(new TestEntityWorld({ random: [0.5] }), {
                load: () => ({
                    definitions: {
                        ...entityFixtureStack(),
                        enchantments: new Map([
                            [
                                'minecraft:respiration',
                                definitionOf('enchantments', 'minecraft:respiration', {
                                    anvil_cost: 2,
                                    description: { translate: 'enchantment.minecraft.respiration' },
                                    effects: {
                                        'minecraft:attributes': [
                                            {
                                                amount: {
                                                    type: 'minecraft:linear',
                                                    base: 1.0,
                                                    per_level_above_first: 1.0
                                                },
                                                attribute: 'minecraft:oxygen_bonus',
                                                id: 'minecraft:enchantment.respiration',
                                                operation: 'add_value'
                                            }
                                        ]
                                    },
                                    max_cost: { base: 60, per_level_above_first: 15 },
                                    max_level: 3,
                                    min_cost: { base: 10, per_level_above_first: 10 },
                                    primary_items: '#minecraft:enchantable/head',
                                    slots: ['head'],
                                    supported_items: '#minecraft:enchantable/head',
                                    weight: 2
                                })
                            ]
                        ])
                    },
                    diagnostics: []
                })
            });
            const { player, entity } = enteredStorePlayer(fixture);
            fixture.world.setBlock(HEAD, 'minecraft:water');
            player
                .getInventory()
                .setEquipment(
                    'head',
                    new Item({ name: 'minecraft:iron_helmet', enchantments: { 'minecraft:respiration': 3 } })
                );
            const components = fixture.runtime.playerSystems.componentsOf(entity);

            ticks(fixture, 3);

            expect(components.get('vitals.air')).toBe(components.maxAir());
            expect(components.get('vitals.breathing')).toBe(false);
        });

        it('drowns an empty player two half-hearts a second, and once only', () => {
            const fixture = storePlayerFixture();
            fixture.world.setBlock(HEAD, 'minecraft:water');
            const { player, components } = standingPlayer(fixture);
            // A full, saturated bar would heal between the blows, as Java's does.
            components.set('vitals.saturation', 0);
            components.set('vitals.air', 0);

            ticks(fixture, 19);
            expect(healthOf(player)).toBe(20);
            ticks(fixture, 1, 20);
            expect(healthOf(player)).toBe(18);
            // The shipped `minecraft:breathable` keeps no air for a player, so it drowns nobody.
            expect(player.instance.componentState.get(AIR_STATE)).toBeUndefined();
        });

        it('empties without drowning when the drowning game rule is off', () => {
            const fixture = storePlayerFixture(new TestEntityWorld({ gameRules: { drowningDamage: false } }));
            fixture.world.setBlock(HEAD, 'minecraft:water');
            const { player, components } = standingPlayer(fixture);
            components.set('vitals.air', 0);

            ticks(fixture, 40);
            expect(healthOf(player)).toBe(20);
        });

        it("refills four ticks a tick out of the water, as Java's increaseAirSupply does", () => {
            const fixture = storePlayerFixture();
            const { components } = standingPlayer(fixture);
            components.set('vitals.air', 100);
            components.set('vitals.breathing', false);

            ticks(fixture, 2);
            expect(components.get('vitals.air')).toBe(108);
            expect(components.get('vitals.breathing')).toBe(true);
        });

        it('waits over a chunk that is not loaded, and loads nothing', () => {
            const fixture = storePlayerFixture(new TestEntityWorld({ unloadedFromX: 0 }));
            const { components } = standingPlayer(fixture);
            components.set('vitals.air', 100);
            // The setup's own write, held from between ticks, is not the ticks' to log.
            beginMeasuredTick(fixture.runtime.store);
            fixture.runtime.store.sealTick();

            const entries = ticks(fixture, 5);
            expect(components.get('vitals.air')).toBe(100);
            expect(fieldsOf(entries, 'vitals.air')).toHaveLength(0);
        });
    });

    describe('suffocation', () => {
        it('hurts a player whose eyes are in a block once a grace period, as Java does', () => {
            const fixture = storePlayerFixture();
            fixture.world.setBlock(HEAD, 'minecraft:stone');
            const { player, components } = standingPlayer(fixture);
            // A full, saturated bar would heal between the blows, as Java's does.
            components.set('vitals.saturation', 0);

            ticks(fixture, 1);
            expect(healthOf(player)).toBe(19);
            ticks(fixture, 9, 2);
            expect(healthOf(player)).toBe(19);
            ticks(fixture, 1, 11);
            expect(healthOf(player)).toBe(18);
        });

        it('leaves a player whose eyes are in the air alone', () => {
            const fixture = storePlayerFixture();
            const { player } = standingPlayer(fixture);

            ticks(fixture, 20);
            expect(healthOf(player)).toBe(20);
        });

        it('spares a creative player', () => {
            const fixture = storePlayerFixture();
            fixture.world.setBlock(HEAD, 'minecraft:stone');
            const { player } = standingPlayer(fixture);
            fixture.runtime.playerSystems.setGamemode(player, Gametype.CREATIVE);

            ticks(fixture, 20);
            expect(healthOf(player)).toBe(20);
        });
    });

    describe('falls', () => {
        it('takes a half-heart for every block past the third, through the damage pipeline', () => {
            const fixture = storePlayerFixture();
            const { player } = standingPlayer(fixture);

            const entries = dropFrom(fixture, player, 10);

            expect(healthOf(player)).toBe(13);
            expect(fieldsOf(entries, 'attribute:health')).toHaveLength(1);
            expect(fieldsOf(entries, 'vitals.fallDistance').length).toBeGreaterThan(0);
        });

        it('starts the fall at the top of a jump', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);

            report(fixture, player, { y: FLOOR_Y + 2 }, false);
            expect(components.get('vitals.fallDistance')).toBe(0);
            report(fixture, player, { y: FLOOR_Y + 1 }, true);
            expect(healthOf(player)).toBe(20);
            expect(components.get('vitals.fallDistance')).toBe(0);
        });

        it('asks which blocks the player passes only while a fall is in progress', () => {
            const read: ContentPosition[] = [];
            /** The fixture's world, noting each block it is asked for. */
            class ReadWorld extends TestEntityWorld {
                public override get world(): EntityWorldFacts {
                    const { blocks, ...facts } = super.world;
                    const get = (at: ContentPosition) => {
                        read.push(at);
                        return blocks.get(at);
                    };
                    return { ...facts, blocks: { ...blocks, get } };
                }
            }
            const fixture = storePlayerFixture(new ReadWorld());
            const { player } = standingPlayer(fixture);
            /** The cells of the player's own box it reads while its client reports one move. */
            const passedIn = (at: { x?: number; y: number }, onGround: boolean): number => {
                read.length = 0;
                report(fixture, player, at, onGround);
                return read.filter(({ y }) => y >= Math.floor(at.y)).length;
            };

            report(fixture, player, { y: FLOOR_Y + 1 }, true);

            expect(passedIn({ x: 0.75, y: FLOOR_Y + 1 }, true)).toBe(0);
            expect(passedIn({ x: 0.75, y: FLOOR_Y + 2 }, false)).toBe(0);
            expect(passedIn({ x: 0.75, y: FLOOR_Y + 1.5 }, false)).toBeGreaterThan(0);
        });

        it('lands softly on a block under the feet that breaks a fall', () => {
            const fixture = storePlayerFixture();
            fixture.world.setBlock({ x: 0, y: FLOOR_Y, z: 0 }, 'minecraft:slime');
            const { player } = standingPlayer(fixture);

            dropFrom(fixture, player, 10);
            expect(healthOf(player)).toBe(20);
        });

        it('lands softly in a block of #minecraft:climbable, not in glow lichen or hanging roots', () => {
            const withClimbable = {
                load: () => {
                    const stack = entityFixtureStack({ [PLAYER_IDENTIFIER]: SHIPPED_PLAYER });
                    return {
                        definitions: {
                            ...stack,
                            tags: new Map([
                                ...stack.tags,
                                [
                                    'block/minecraft:climbable',
                                    definitionOf('tags', 'block/minecraft:climbable', { values: ['minecraft:ladder'] })
                                ]
                            ])
                        },
                        diagnostics: []
                    };
                }
            };

            const climbable = storePlayerFixture(undefined, withClimbable);
            climbable.world.setBlock({ x: 0, y: FLOOR_Y + 1, z: 0 }, 'minecraft:ladder');
            const { player: climber } = standingPlayer(climbable);
            dropFrom(climbable, climber, 10);
            expect(healthOf(climber)).toBe(20);

            for (const nonClimbable of ['minecraft:glow_lichen', 'minecraft:hanging_roots']) {
                const fixture = storePlayerFixture(undefined, withClimbable);
                fixture.world.setBlock({ x: 0, y: FLOOR_Y + 1, z: 0 }, nonClimbable);
                const { player } = standingPlayer(fixture);
                dropFrom(fixture, player, 10);
                expect(healthOf(player), nonClimbable).toBe(13);
            }
        });

        it('starts its fall again at a block of #minecraft:fall_damage_resetting it passes', () => {
            const resetting = 'block/minecraft:fall_damage_resetting';
            const withResetting = {
                load: () => {
                    const stack = entityFixtureStack({ [PLAYER_IDENTIFIER]: SHIPPED_PLAYER });
                    const tag = definitionOf('tags', resetting, { values: ['minecraft:web', 'minecraft:vine'] });
                    return {
                        definitions: { ...stack, tags: new Map([...stack.tags, [resetting, tag]]) },
                        diagnostics: []
                    };
                }
            };
            /** Drops a player from 10 blocks past `block` 5 up, `step` blocks a report, and answers its health. */
            const fallPast = (block: string, step: number, dataVersion?: number) => {
                const world = new TestEntityWorld();
                world.javaDataVersion = dataVersion;
                const fixture = storePlayerFixture(world, withResetting);
                fixture.world.setBlock({ x: 0, y: FLOOR_Y + 1 + 5, z: 0 }, block);
                const { player } = standingPlayer(fixture);
                logged(fixture.runtime, () => {
                    report(fixture, player, { y: FLOOR_Y + 1 + 10 }, false);
                    for (let fallen = step; fallen <= 10; fallen += step)
                        report(fixture, player, { y: FLOOR_Y + 1 + 10 - fallen }, fallen === 10);
                });
                return healthOf(player);
            };

            // A vine holds nobody. Half a block a report is under the block a tick 26.3's ray needs,
            // so the fall counts in full; 26.4 starts it again as the feet leave the vine, and the
            // five blocks under it cost 2.
            expect(fallPast('minecraft:vine', 0.5)).toBe(13);
            expect(fallPast('minecraft:vine', 0.5, SINCE_FALL_RESET_INSIDE_BLOCK)).toBe(18);
            // A block a report is long enough for 26.3's ray, which ends the fall before the move
            // into the vine counts, so that block adds to the five under it and costs one more.
            expect(fallPast('minecraft:vine', 1)).toBe(17);
            expect(fallPast('minecraft:vine', 1, SINCE_FALL_RESET_INSIDE_BLOCK)).toBe(18);
            // A cobweb holds a player that is not flying in both releases, as `Player.makeStuckInBlock`
            // defers to `Entity.makeStuckInBlock`, for as long as the box passes it: the last report
            // it holds the player on puts the feet two under the web, and the three blocks left are
            // a fall that costs nothing.
            for (const dataVersion of [undefined, SINCE_FALL_RESET_INSIDE_BLOCK])
                for (const step of [0.5, 1]) expect(fallPast('minecraft:web', step, dataVersion)).toBe(20);
        });

        it("takes a fifth of the fall's damage on hay, as HayBlock.fallOn deals it", () => {
            const fixture = storePlayerFixture();
            fixture.world.setBlock({ x: 0, y: FLOOR_Y, z: 0 }, 'minecraft:hay_block');
            const { player } = standingPlayer(fixture);

            dropFrom(fixture, player, 10);
            // floor((10 - 3) * 0.2).
            expect(healthOf(player)).toBe(19);
        });

        it('is not hurt with the fall damage game rule off', () => {
            const fixture = storePlayerFixture(new TestEntityWorld({ gameRules: { fallDamage: false } }));
            const { player } = standingPlayer(fixture);

            dropFrom(fixture, player, 10);
            expect(healthOf(player)).toBe(20);
        });

        it('is not hurt landing where no chunk is loaded, and loads none', () => {
            const fixture = storePlayerFixture(new TestEntityWorld({ unloadedFromX: 0 }));
            const { player } = standingPlayer(fixture);

            dropFrom(fixture, player, 10);
            expect(healthOf(player)).toBe(20);
        });

        it("reads the ground from the body's on_ground condition, which is no component field", () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);

            logged(fixture.runtime, () => report(fixture, player, { y: FLOOR_Y + 1 }, true));

            expect(player.body.conditions.has('on_ground')).toBe(true);
            expect(Object.keys(components.snapshot())).not.toContain('movement.onGround');
        });

        it('charges a walk on the ground in exhaustion, and a long jump as a teleport not at all', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);

            report(fixture, player, { x: 2.5, y: FLOOR_Y + 1 }, true);
            expect(components.get('vitals.exhaustion')).toBeCloseTo(0.02);

            report(fixture, player, { x: 40.5, y: FLOOR_Y + 1 }, true);
            expect(components.get('vitals.exhaustion')).toBeCloseTo(0.02);
        });
    });

    describe('meals', () => {
        it('finishes a meal on the store tick its time is up with the same item in hand, as plain logged data', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            fixture.world.held.set(player.id, 'minecraft:bread');

            const begun = logged(fixture.runtime, () => {
                expect(fixture.runtime.playerSystems.beginMeal(player, 32)).toBe(true);
            });
            // The meal began in the store's second tick, after the one that sealed the spawn. The
            // level clock never moves here.
            expect(components.get('consumption.meal')).toEqual({ startedAt: 2, ticks: 32, item: 'minecraft:bread' });
            expect(fieldsOf(begun, 'consumption.meal')).toHaveLength(1);

            ticks(fixture, 31, 2);
            expect(fixture.world.meals).toEqual([]);

            const finished = ticks(fixture, 1, 33);
            expect(fixture.world.meals).toEqual([{ playerId: player.id, item: 'minecraft:bread' }]);
            expect(components.get('consumption.meal')).toBeNull();
            expect(fieldsOf(finished, 'consumption.meal')).toHaveLength(1);
        });

        it('keeps the clock of a meal reported again part way through', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            fixture.world.held.set(player.id, 'minecraft:bread');

            fixture.runtime.playerSystems.beginMeal(player, 32);
            ticks(fixture, 10);
            fixture.runtime.playerSystems.beginMeal(player, 32);
            expect(components.get('consumption.meal')?.startedAt).toBe(0);
        });

        it('ends a meal without finishing it when another item is in hand by then', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            fixture.world.held.set(player.id, 'minecraft:bread');
            fixture.runtime.playerSystems.beginMeal(player, 32);

            fixture.world.held.set(player.id, 'minecraft:stone');
            ticks(fixture, 32);
            expect(fixture.world.meals).toEqual([]);
            expect(components.get('consumption.meal')).toBeNull();
        });

        it('forgets a meal that is let go of, and undoes one that began in a unit that threw', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            fixture.world.held.set(player.id, 'minecraft:bread');

            fixture.runtime.playerSystems.beginMeal(player, 32);
            fixture.runtime.playerSystems.cancelMeal(player);
            expect(components.get('consumption.meal')).toBeNull();

            logged(fixture.runtime, () => {
                fixture.runtime.store.unit(() => {
                    fixture.runtime.playerSystems.beginMeal(player, 32);
                    throw new Error('planned');
                });
            });
            expect(components.get('consumption.meal')).toBeNull();
        });

        it('begins no meal with an empty hand', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            expect(fixture.runtime.playerSystems.beginMeal(player, 32)).toBe(false);
            expect(components.get('consumption.meal')).toBeNull();
        });
    });

    describe('as a StorePlayer', () => {
        it('shares one set of components with the systems, logged and run by them', () => {
            const fixture = storePlayerFixture();
            const { player, entity } = enteredStorePlayer(fixture);

            const entries = logged(fixture.runtime, () => {
                player.setFood(0);
                fixture.runtime.tick(80);
            });

            expect(fixture.runtime.playerSystems.componentsOf(entity).get('vitals.food')).toBe(0);
            expect(fieldsOf(entries, 'vitals.food')).toHaveLength(1);
            expect(player.getHealth()).toBe(19);
        });
    });

    describe('mining', () => {
        /** The floor block under a standing player, mined from above. */
        const mined = (fixture: EntityFixture) => ({
            x: 0,
            y: FLOOR_Y,
            z: 0,
            face: 1,
            runtimeId: fixture.world.runtimeIdOf('minecraft:stone'),
            progressPerTick: 900,
            breakTicks: 73,
            startedAt: 0
        });

        it('animates the cracks every tick: the particles off the face, then the progress', () => {
            const fixture = storePlayerFixture(new TestEntityWorld({ runtimeIds: true }));
            const { player } = standingPlayer(fixture);
            const mining = mined(fixture);
            fixture.runtime.playerSystems.setMining(player, mining);

            ticks(fixture, 2);

            const crack = [
                {
                    at: { x: 0.5, y: FLOOR_Y + 0.5, z: 0.5 },
                    event: LevelEvent.PARTICLES_CRACK_BLOCK_UP,
                    data: mining.runtimeId
                },
                { at: { x: 0, y: FLOOR_Y, z: 0 }, event: LevelEvent.UPDATE_BLOCK_CRACKING, data: 900 }
            ];
            expect(fixture.world.levelEvents).toEqual([...crack, ...crack]);
        });

        it('stops the cracks once the block is no longer the one being mined, and forgets it', () => {
            const fixture = storePlayerFixture(new TestEntityWorld({ runtimeIds: true }));
            const { player, components } = standingPlayer(fixture);
            fixture.runtime.playerSystems.setMining(player, mined(fixture));
            fixture.world.setBlock({ x: 0, y: FLOOR_Y, z: 0 }, 'minecraft:dirt');
            // The setup's own write, held from between ticks, is not the ticks' to log.
            beginMeasuredTick(fixture.runtime.store);
            fixture.runtime.store.sealTick();

            const entries = ticks(fixture, 2);

            expect(fixture.world.levelEvents).toEqual([
                { at: { x: 0, y: FLOOR_Y, z: 0 }, event: LevelEvent.STOP_BLOCK_CRACKING, data: 0 }
            ]);
            expect(components.get('mining.block')).toBeNull();
            expect(fieldsOf(entries, 'mining.block')).toHaveLength(1);
        });

        it('asks for the break of a block the server breaks every tick, and leaves the mining to the break', () => {
            const fixture = storePlayerFixture(new TestEntityWorld({ runtimeIds: true }));
            const { player, components } = standingPlayer(fixture);
            const mining = { ...mined(fixture), serverBreaks: true as const };
            fixture.runtime.playerSystems.setMining(player, mining);

            ticks(fixture, 2);
            expect(fixture.world.minedBreaks).toEqual([
                { playerId: player.id, at: { x: 0, y: FLOOR_Y, z: 0 } },
                { playerId: player.id, at: { x: 0, y: FLOOR_Y, z: 0 } }
            ]);
            expect(components.get('mining.block')).toEqual(mining);
        });

        it('leaves the break of a block the client reports to the client', () => {
            const fixture = storePlayerFixture(new TestEntityWorld({ runtimeIds: true }));
            const { player } = standingPlayer(fixture);
            fixture.runtime.playerSystems.setMining(player, mined(fixture));

            ticks(fixture, 2);
            expect(fixture.world.minedBreaks).toEqual([]);
        });

        it('waits over a chunk that is not loaded, and sends nothing', () => {
            const fixture = storePlayerFixture(new TestEntityWorld({ unloadedFromX: 0, runtimeIds: true }));
            const { player, components } = standingPlayer(fixture);
            const mining = mined(fixture);
            fixture.runtime.playerSystems.setMining(player, mining);

            ticks(fixture, 3);
            expect(fixture.world.levelEvents).toEqual([]);
            expect(components.get('mining.block')).toEqual(mining);
        });

        it('stops the cracks when the mining ends without the client saying so', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            fixture.runtime.playerSystems.setMining(player, mined(fixture));

            fixture.runtime.playerSystems.stopMining(player);
            fixture.runtime.playerSystems.stopMining(player);

            expect(fixture.world.levelEvents).toEqual([
                { at: { x: 0, y: FLOOR_Y, z: 0 }, event: LevelEvent.STOP_BLOCK_CRACKING, data: 0 }
            ]);
            expect(components.get('mining.block')).toBeNull();
        });
    });

    describe('rest', () => {
        it("counts Java's time since rest every tick awake, and holds it at 0 asleep and after a death", () => {
            const fixture = storePlayerFixture();
            const { player } = standingPlayer(fixture);
            const rest = () => fixture.runtime.playerSystems.timeSinceRestOf(player);

            ticks(fixture, 5);
            expect(rest()).toBe(5);

            player.body.sleepingPos = { x: 0, y: 64, z: 0 };
            ticks(fixture, 3, 6);
            expect(rest()).toBe(0);

            player.body.sleepingPos = undefined;
            ticks(fixture, 4, 9);
            expect(rest()).toBe(4);

            fixture.runtime.hurt(player, undefined, 'entity_attack', 50);
            expect(rest()).toBe(0);
        });
    });

    describe('death and revival', () => {
        it('ends the drowning and the mining in the blow that kills it', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            components.set('vitals.drowningTicks', 7);
            fixture.runtime.playerSystems.setMining(player, {
                x: 0,
                y: FLOOR_Y,
                z: 0,
                face: 1,
                runtimeId: 1,
                progressPerTick: 9,
                breakTicks: 7282,
                startedAt: 0
            });

            fixture.runtime.hurt(player, undefined, 'entity_attack', 50);

            expect(components.get('vitals.drowningTicks')).toBe(0);
            expect(components.get('mining.block')).toBeNull();
            expect(fixture.world.levelEvents.map(({ event }) => event)).toEqual([LevelEvent.STOP_BLOCK_CRACKING]);
        });

        it('takes no stack while dead, so its own death drop stays on the ground until it revives', () => {
            const world = new TestEntityWorld();
            const fixture = storePlayerFixture(world);
            const { player } = standingPlayer(fixture);
            world.players = [{ id: player.id, identifier: PLAYER_IDENTIFIER, position: player.position }];
            fixture.runtime.hurt(player, undefined, 'entity_attack', 50);

            const item = fixture.runtime.droppedItems.spawn(
                { ...player.position },
                { stack: { name: 'minecraft:cobblestone', count: 1 } }
            );
            for (let tick = 1; tick <= 20; tick += 1) fixture.runtime.tick(tick);

            expect(world.given).toEqual([]);
            expect(item?.removed).toBeUndefined();

            fixture.runtime.revive(player.id);
            for (let tick = 21; tick <= 40; tick += 1) fixture.runtime.tick(tick);
            expect(item?.removed).toBe('picked_up');
        });

        it('comes back fed, with full lungs and a body at rest, and the log says so', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            components.set('vitals.food', 3);
            components.set('vitals.air', 40);
            components.set('movement.sprinting', true);
            fixture.runtime.hurt(player, undefined, 'entity_attack', 50);

            const revival = logged(fixture.runtime, () => {
                expect(fixture.runtime.revive(player.id)).toBe(true);
            });

            expect(components.get('vitals.food')).toBe(20);
            expect(components.get('vitals.air')).toBe(components.maxAir());
            expect(components.get('movement.sprinting')).toBe(false);
            expect(fieldsOf(revival, 'vitals.food')).toHaveLength(1);
            expect(revival.filter((entry) => entry.kind === 'membership')).toHaveLength(0);
        });
    });

    describe('game mode', () => {
        it('spares a creative player hunger, breath and falls, and logs and undoes the change', () => {
            const fixture = storePlayerFixture();
            fixture.world.setBlock(HEAD, 'minecraft:water');
            const { player, components } = standingPlayer(fixture);
            components.set('vitals.food', 0);

            const change = logged(fixture.runtime, () => components.set('abilities.gamemode', Gametype.CREATIVE));
            expect(fieldsOf(change, 'abilities.gamemode')).toHaveLength(1);
            ticks(fixture, 80);
            expect(components.get('vitals.air')).toBe(components.maxAir());
            expect(dropFrom(fixture, player, 10)).toBeDefined();
            expect(healthOf(player)).toBe(20);

            fixture.runtime.store.beginTick();
            fixture.runtime.store.unit(() => {
                components.set('abilities.gamemode', Gametype.SURVIVAL);
                throw new Error('undo it');
            });
            fixture.runtime.store.sealTick();
            expect(components.get('abilities.gamemode')).toBe(Gametype.CREATIVE);
        });

        it.each([Gametype.SURVIVAL_VIEWER, Gametype.CREATIVE_VIEWER])(
            'undoes a change away from viewer mode %i to it',
            (viewer) => {
                const fixture = storePlayerFixture();
                const { components } = standingPlayer(fixture);
                logged(fixture.runtime, () => components.set('abilities.gamemode', viewer));

                fixture.runtime.store.beginTick();
                fixture.runtime.store.unit(() => {
                    components.set('abilities.gamemode', Gametype.SURVIVAL);
                    throw new Error('undo it');
                });
                fixture.runtime.store.sealTick();

                expect(fixture.runtime.store.broken).toBeUndefined();
                expect(components.get('abilities.gamemode')).toBe(viewer);
            }
        );

        it('turns blows aside in creative but the void and /kill, and every blow in spectator', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            const blow = (cause: string, amount = 2) =>
                fixture.runtime.damage({ target: player.id, cause, amount, source: { route: 'command' } });

            components.set('abilities.gamemode', Gametype.CREATIVE);
            expect(blow('entity_attack').committed).toBe(false);
            expect(blow('void').committed).toBe(true);
            expect(blow('self_destruct').committed).toBe(true);
            expect(healthOf(player)).toBe(16);

            components.set('abilities.gamemode', Gametype.SPECTATOR);
            expect(blow('void').committed).toBe(false);
            expect(blow('self_destruct').committed).toBe(false);
            expect(healthOf(player)).toBe(16);

            components.set('abilities.gamemode', Gametype.SURVIVAL);
            expect(blow('entity_attack').committed).toBe(true);
            expect(healthOf(player)).toBe(14);
        });

        it('spends its absorption before its health, as a golden apple gives it', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            components.set('attributes.absorption', 4);

            fixture.runtime.damage({
                target: player.id,
                cause: 'entity_attack',
                amount: 6,
                source: { route: 'command', mitigated: true }
            });

            expect(components.get('attributes.absorption')).toBe(0);
            expect(healthOf(player)).toBe(18);
        });

        it('plays the thorns sound for a blow of Thorns its absorption soaks whole', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            components.set('attributes.absorption', 4);

            fixture.runtime.damage({
                target: player.id,
                cause: 'thorns',
                amount: 2,
                source: { route: 'component', graced: true, mitigated: true }
            });

            expect(healthOf(player)).toBe(20);
            expect(fixture.world.sounds).toEqual([THORNS_HIT_SOUND]);
        });

        it('feeds and drains through the saturation and hunger effects', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            components.set('vitals.food', 10);

            fixture.runtime.playerSystems.statusEffectTicked(player, { id: 'minecraft:saturation', amplifier: 0 });
            expect(components.get('vitals.food')).toBe(11);

            fixture.runtime.playerSystems.statusEffectTicked(player, { id: 'minecraft:hunger', amplifier: 0 });
            expect(components.get('vitals.exhaustion')).toBeGreaterThan(0);
        });

        it('reaches a player in adventure as in survival', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            components.set('abilities.gamemode', Gametype.ADVENTURE);
            components.set('vitals.food', 0);

            ticks(fixture, 1, 80);

            expect(healthOf(player)).toBe(19);
        });
    });

    describe('inputs', () => {
        it('writes sprinting and sneaking as logged component fields', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);

            const entries = logged(fixture.runtime, () => {
                fixture.runtime.playerSystems.setSprinting(player, true);
                fixture.runtime.playerSystems.setSneaking(player, true);
            });

            expect(components.get('movement.sprinting')).toBe(true);
            expect(components.get('movement.sneaking')).toBe(true);
            expect(fieldsOf(entries, 'movement.sprinting')).toHaveLength(1);
            expect(fieldsOf(entries, 'movement.sneaking')).toHaveLength(1);
        });

        it('charges a sprint jump four times what a standing jump costs', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);

            fixture.runtime.playerSystems.jumped(player);
            const standing = components.get('vitals.exhaustion');
            fixture.runtime.playerSystems.setSprinting(player, true);
            fixture.runtime.playerSystems.jumped(player);

            expect(standing).toBeGreaterThan(0);
            expect(components.get('vitals.exhaustion') - standing).toBeCloseTo(standing * 4);
        });

        it('ends the fall in progress when the server moves the player', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            report(fixture, player, { y: FLOOR_Y + 11 }, false);
            report(fixture, player, { y: FLOOR_Y + 5 }, false);
            expect(components.get('vitals.fallDistance')).toBe(6);

            expect(fixture.runtime.teleportPlayer(player.id, { x: 0.5, y: FLOOR_Y + 2, z: 0.5 })).toBe(true);
            expect(components.get('vitals.fallDistance')).toBe(0);
            expect(player.body.teleports).toBe(1);
            report(fixture, player, { y: FLOOR_Y + 1 }, true);

            expect(healthOf(player)).toBe(20);
        });

        it('keeps the head yaw a client reports beside its move', () => {
            const fixture = storePlayerFixture();
            const player = spawnStorePlayer(
                fixture.runtime,
                new StorePlayers(),
                { x: 0.5, y: FLOOR_Y + 1, z: 0.5 },
                {
                    uuid: UUID.fromRandom(),
                    name: 'Steve',
                    xuid: '',
                    subject: { kind: 'offline', name: 'Steve' }
                }
            )!;

            const moved = moveStorePlayer(fixture.runtime, player, {
                position: { x: 1.5, y: FLOOR_Y + 1, z: 0.5 },
                yaw: 30,
                pitch: 5,
                onGround: true,
                headYaw: 45
            });

            expect(moved).toBe(true);
            expect([player.yaw, player.pitch, player.headYaw]).toEqual([30, 5, 45]);
            expect(player.isOnGround()).toBe(true);
            expect(player.entity?.position.x).toBe(1.5);
        });
    });

    describe('the entity pass', () => {
        it('ticks a player outside the ticking chunks, where a mob waits', () => {
            const fixture = storePlayerFixture();
            const { player, components } = standingPlayer(fixture);
            const cow = fixture.runtime.spawn('minecraft:cow', { x: 4.5, y: FLOOR_Y + 1, z: 0.5 })!;
            components.set('vitals.food', 0);
            const ticked: number[] = [];

            logged(fixture.runtime, () =>
                fixture.runtime.tick(80, (position) => {
                    ticked.push(position.x);
                    return false;
                })
            );

            expect(healthOf(player)).toBe(19);
            expect(ticked).toContain(cow.position.x);
            expect(ticked).not.toContain(player.position.x);
        });
    });
});
