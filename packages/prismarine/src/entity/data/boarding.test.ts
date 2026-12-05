import { describe, expect, it } from 'vitest';

import { Item } from '../../item/Item';
import type { DataEntity } from './DataEntity';
import type { EntityFixture } from './testing';
import { entityFixture, FLOOR_Y, TestEntityWorld } from './testing';
import { escapeVector } from './dismount';

const GROUND = { x: 0.5, y: FLOOR_Y + 1, z: 0.5 };
const PLAYER = 9001;
const OTHER_PLAYER = 9002;

const BOAT_SEATS = {
    interact_text: 'action.interact.ride.boat',
    seat_count: 2,
    seats: [
        { min_rider_count: 0, max_rider_count: 1, position: [0, -0.2, 0] },
        { min_rider_count: 2, max_rider_count: 2, position: [0.2, -0.2, 0] },
        { min_rider_count: 2, max_rider_count: 2, position: [-0.6, -0.2, 0] }
    ]
};

/** A boat, a one-seat cart, a pig that seats only a baby zombie, and a mount with exit events. */
const fixtureOf = (): EntityFixture =>
    entityFixture(
        new TestEntityWorld({
            players: [
                { id: PLAYER, identifier: 'minecraft:player', position: { ...GROUND, x: GROUND.x + 1 } },
                { id: OTHER_PLAYER, identifier: 'minecraft:player', position: { ...GROUND, x: GROUND.x - 1 } },
                { id: 9003, identifier: 'minecraft:player', position: { ...GROUND, z: GROUND.z + 1 } }
            ]
        }),
        {},
        {
            'minecraft:boat': {
                components: {
                    'minecraft:type_family': { family: ['boat', 'inanimate'] },
                    'minecraft:collision_box': { width: 1.375, height: 0.5625 },
                    'minecraft:rideable': BOAT_SEATS
                }
            },
            'minecraft:minecart': {
                components: {
                    'minecraft:type_family': { family: ['minecart', 'inanimate'] },
                    'minecraft:collision_box': { width: 0.98, height: 0.7 },
                    'minecraft:rideable': {
                        interact_text: 'action.interact.ride.minecart',
                        seat_count: 1,
                        seats: { position: [0, -0.2, 0] }
                    }
                }
            },
            'jsprismarine:unsaddled': {
                components: {
                    'minecraft:health': { value: 10, max: 10 },
                    'minecraft:rideable': {
                        seat_count: 1,
                        family_types: ['baby_undead'],
                        seats: { position: [0, 0.7, 0] }
                    }
                }
            },
            'jsprismarine:counted_mount': {
                components: {
                    'minecraft:health': { value: 10, max: 10 },
                    'minecraft:rideable': {
                        interact_text: 'action.interact.mount',
                        seat_count: 1,
                        seats: { position: [0, 1, 0] },
                        on_rider_enter_event: 'jsprismarine:entered',
                        on_rider_exit_event: 'jsprismarine:left'
                    }
                },
                component_groups: {
                    'jsprismarine:ridden': { 'minecraft:is_tamed': {} }
                },
                events: {
                    'jsprismarine:entered': { add: { component_groups: ['jsprismarine:ridden'] } },
                    'jsprismarine:left': { remove: { component_groups: ['jsprismarine:ridden'] } }
                }
            },
            'jsprismarine:saddled': {
                components: { 'minecraft:health': { value: 10, max: 10 } },
                component_groups: {
                    'jsprismarine:saddle': {
                        'minecraft:rideable': { seat_count: 1, seats: { position: [0, 0.7, 0] } }
                    }
                },
                events: {
                    'minecraft:entity_spawned': { add: { component_groups: ['jsprismarine:saddle'] } },
                    'jsprismarine:unsaddle': { remove: { component_groups: ['jsprismarine:saddle'] } }
                }
            },
            'jsprismarine:walker': {
                components: { 'minecraft:health': { value: 10, max: 10 } }
            },
            'jsprismarine:horse': {
                components: {
                    'minecraft:health': { value: 10, max: 10 },
                    'minecraft:rideable': {
                        interact_text: 'action.interact.ride.horse',
                        seat_count: 1,
                        family_types: ['player'],
                        seats: { position: [0, 1, 0] }
                    },
                    'minecraft:input_ground_controlled': {},
                    'minecraft:can_power_jump': {},
                    'minecraft:inventory': { inventory_size: 2, container_type: 'horse' },
                    'minecraft:equippable': {
                        slots: [
                            {
                                slot: 0,
                                item: 'saddle',
                                accepted_items: ['saddle'],
                                on_equip: { event: 'jsprismarine:saddle' },
                                on_unequip: { event: 'jsprismarine:unsaddle' }
                            },
                            { slot: 1, item: 'horsearmordiamond', accepted_items: ['horsearmordiamond'] }
                        ]
                    }
                },
                component_groups: {
                    'jsprismarine:tamed': { 'minecraft:is_tamed': {} },
                    'jsprismarine:saddled': { 'minecraft:is_saddled': {} }
                },
                events: {
                    'jsprismarine:tame': { add: { component_groups: ['jsprismarine:tamed'] } },
                    'jsprismarine:saddle': { add: { component_groups: ['jsprismarine:saddled'] } },
                    'jsprismarine:unsaddle': { remove: { component_groups: ['jsprismarine:saddled'] } }
                }
            }
        }
    );

const spawned = (fixture: EntityFixture, identifier: string): DataEntity => {
    const entity = fixture.runtime.spawn(identifier, GROUND, {});
    if (entity === undefined) throw new Error(`the fixture declares no ${identifier}`);
    return entity;
};

const ridersOf = (fixture: EntityFixture, vehicle: DataEntity): readonly number[] =>
    fixture.runtime.riderIdsOf(vehicle.id);

describe('a player clicking a vehicle', () => {
    it('boards a boat, and a second player takes the other seat', () => {
        const fixture = fixtureOf();
        const boat = spawned(fixture, 'minecraft:boat');

        expect(fixture.runtime.boardByClick(boat.id, PLAYER, false)).toBe(true);
        expect(fixture.runtime.boardByClick(boat.id, OTHER_PLAYER, false)).toBe(true);
        expect(ridersOf(fixture, boat)).toEqual([PLAYER, OTHER_PLAYER]);
    });

    it('passes a vehicle by while sneaking, and finds no seat in a full one', () => {
        const fixture = fixtureOf();
        const cart = spawned(fixture, 'minecraft:minecart');

        expect(fixture.runtime.boardByClick(cart.id, PLAYER, true)).toBe(false);
        expect(fixture.runtime.boardByClick(cart.id, PLAYER, false)).toBe(true);
        expect(fixture.runtime.boardByClick(cart.id, OTHER_PLAYER, false)).toBe(false);
        expect(ridersOf(fixture, cart)).toEqual([PLAYER]);
    });

    it('boards nothing whose rideable offers no interaction or seats only other families', () => {
        const fixture = fixtureOf();
        const pig = spawned(fixture, 'jsprismarine:unsaddled');
        const walker = spawned(fixture, 'jsprismarine:walker');

        expect(fixture.runtime.boardByClick(pig.id, PLAYER, false)).toBe(false);
        expect(fixture.runtime.boardByClick(walker.id, PLAYER, false)).toBe(false);
    });

    it('moves a player from one vehicle to the next, emptying the first', () => {
        const fixture = fixtureOf();
        const boat = spawned(fixture, 'minecraft:boat');
        const cart = spawned(fixture, 'minecraft:minecart');

        fixture.runtime.boardByClick(boat.id, PLAYER, false);
        fixture.runtime.boardByClick(cart.id, PLAYER, false);
        expect(ridersOf(fixture, boat)).toEqual([]);
        expect(ridersOf(fixture, cart)).toEqual([PLAYER]);
    });
});

describe('boarding', () => {
    it('never seats a vehicle on its own rider', () => {
        const fixture = fixtureOf();
        const boat = spawned(fixture, 'minecraft:boat');
        const mount = spawned(fixture, 'jsprismarine:counted_mount');

        expect(fixture.runtime.board(mount.id, boat.id)).toBe(true);
        expect(fixture.runtime.board(boat.id, mount.id, true)).toBe(false);
        expect(fixture.runtime.board(boat.id, boat.id, true)).toBe(false);
    });

    it('forces a rider past the families and the seat count, as /ride does', () => {
        const fixture = fixtureOf();
        const pig = spawned(fixture, 'jsprismarine:unsaddled');
        const walker = spawned(fixture, 'jsprismarine:walker');

        expect(fixture.runtime.board(walker.id, pig.id)).toBe(false);
        expect(fixture.runtime.board(walker.id, pig.id, true)).toBe(true);
        expect(fixture.runtime.board(PLAYER, pig.id, true)).toBe(true);
        expect(ridersOf(fixture, pig)).toEqual([walker.id, PLAYER]);
    });

    it('forces a rider onto an entity with no rideable, on top of its box, and keeps it there', () => {
        const fixture = fixtureOf();
        const vehicle = spawned(fixture, 'jsprismarine:walker');
        const rider = spawned(fixture, 'jsprismarine:walker');
        const player = fixture.runtime.spawnPlayer(9004, GROUND);
        if (player === undefined) throw new Error('the fixture could not hold a player');

        expect(fixture.runtime.board(rider.id, vehicle.id)).toBe(false);
        expect(fixture.runtime.board(rider.id, vehicle.id, true)).toBe(true);
        expect(fixture.runtime.board(player.id, vehicle.id, true)).toBe(true);
        // Java's passenger point of a type that names none is the top of its box, and a player
        // sits 0.6 below it, shown at its eyes as on every seat.
        const { height } = vehicle.facts.box;
        expect(rider.body.seat?.offset).toEqual({ x: 0, y: height, z: 0 });
        expect(player.body.seat?.offset.y).toBeCloseTo(height - 0.6 + 1.22001);

        fixture.runtime.tick(0);
        fixture.runtime.tick(1);
        expect(ridersOf(fixture, vehicle)).toEqual([rider.id, player.id]);
    });

    it('forces no rider onto a player, which Java cannot save as a vehicle', () => {
        const fixture = fixtureOf();
        const rider = spawned(fixture, 'jsprismarine:walker');
        const player = fixture.runtime.spawnPlayer(9004, GROUND);
        if (player === undefined) throw new Error('the fixture could not hold a player');

        expect(fixture.runtime.board(rider.id, player.id, true)).toBe(false);
    });

    it('raises the enter and exit events of the rideable on the vehicle', () => {
        const fixture = fixtureOf();
        const mount = spawned(fixture, 'jsprismarine:counted_mount');

        expect(fixture.runtime.boardByClick(mount.id, PLAYER, false)).toBe(true);
        // The events land on the vehicle's next tick.
        fixture.runtime.tick(0);
        expect(mount.instance.activeComponentGroups()).toContain('jsprismarine:ridden');
        fixture.runtime.leaveVehicle(PLAYER);
        fixture.runtime.tick(1);
        expect(mount.instance.activeComponentGroups()).not.toContain('jsprismarine:ridden');
    });
});

describe('a vehicle carrying riders', () => {
    it('seats a lone rider in the first seat and two riders fore and aft, a player above its seat', () => {
        const fixture = fixtureOf();
        const boat = spawned(fixture, 'minecraft:boat');
        const front = spawned(fixture, 'jsprismarine:walker');
        const back = spawned(fixture, 'jsprismarine:walker');

        fixture.runtime.board(front.id, boat.id);
        expect(front.body.seat?.offset).toEqual({ x: 0, y: -0.2, z: 0 });
        fixture.runtime.board(back.id, boat.id);
        expect(front.body.seat?.offset).toEqual({ x: 0.2, y: -0.2, z: 0 });
        expect(back.body.seat?.offset).toEqual({ x: -0.6, y: -0.2, z: 0 });

        // A seat stays as it was once its rider gets off, as a Bedrock client keeps it.
        fixture.runtime.leaveVehicle(back.id);
        expect(back.body.seat?.offset).toEqual({ x: -0.6, y: -0.2, z: 0 });
        expect(front.body.seat?.offset).toEqual({ x: 0, y: -0.2, z: 0 });
    });

    it('throws its riders off once it loses its seats', () => {
        const fixture = fixtureOf();
        const mount = spawned(fixture, 'jsprismarine:saddled');
        const walker = spawned(fixture, 'jsprismarine:walker');
        expect(fixture.runtime.board(walker.id, mount.id)).toBe(true);

        mount.instance.raise('jsprismarine:unsaddle', 'self', 'test');
        fixture.runtime.tick(0);
        expect(fixture.runtime.vehicleIdOf(walker.id)).toBeUndefined();
    });
});

describe('leaving a vehicle', () => {
    it('sets a rider down beside a boat on the side it faces', () => {
        const fixture = fixtureOf();
        const boat = spawned(fixture, 'minecraft:boat');
        const walker = spawned(fixture, 'jsprismarine:walker');
        fixture.runtime.board(walker.id, boat.id);
        walker.body.yaw = 90;

        expect(fixture.runtime.leaveVehicle(walker.id)).toBe(true);
        const escape = escapeVector(boat.facts.box.width * Math.fround(Math.SQRT2), walker.facts.box.width, 90);
        expect(walker.position.x).toBeCloseTo(boat.position.x + escape.x);
        expect(walker.position.z).toBeCloseTo(boat.position.z + escape.z);
        expect(walker.position.y).toBeCloseTo(GROUND.y);
        expect(fixture.runtime.leaveVehicle(walker.id)).toBe(false);
    });

    it('takes every rider off a vehicle that is removed', () => {
        const fixture = fixtureOf();
        const boat = spawned(fixture, 'minecraft:boat');
        fixture.runtime.boardByClick(boat.id, PLAYER, false);

        fixture.runtime.remove(boat.id, 'killed');
        expect(fixture.runtime.vehicleIdOf(PLAYER)).toBeUndefined();
    });
});

describe('escapeVector', () => {
    it('reaches past both half widths toward the facing, stretched onto the square', () => {
        const straight = escapeVector(2, 1, 0);
        expect(straight.x).toBeCloseTo(0);
        expect(straight.z).toBeCloseTo(1.500005);
        const diagonal = escapeVector(2, 1, 45);
        expect(Math.abs(diagonal.x)).toBeCloseTo(1.500005);
        expect(Math.abs(diagonal.z)).toBeCloseTo(1.500005);
    });
});

describe('a vehicle a player steers', () => {
    it('is steered by a player in the front seat of a boat, and by nobody in a minecart', () => {
        const fixture = fixtureOf();
        const boat = spawned(fixture, 'minecraft:boat');
        const cart = spawned(fixture, 'minecraft:minecart');
        fixture.runtime.boardByClick(boat.id, PLAYER, false);
        fixture.runtime.boardByClick(boat.id, OTHER_PLAYER, false);
        fixture.runtime.boardByClick(cart.id, 9003, false);

        expect(fixture.runtime.controllingPlayerOf(boat)).toBe(PLAYER);
        expect(fixture.runtime.controllingPlayerOf(cart)).toBeUndefined();
    });

    it('goes where its client moves it, logs who steers it, and is put back after a jump of over ten blocks', () => {
        const fixture = fixtureOf();
        const boat = spawned(fixture, 'minecraft:boat');
        fixture.runtime.boardByClick(boat.id, PLAYER, false);
        fixture.runtime.tick(0);
        expect(boat.body.steeredBy).toBe(PLAYER);

        const ahead = { x: GROUND.x + 3, y: GROUND.y, z: GROUND.z };
        expect(
            fixture.runtime.moveControlledVehicle(PLAYER, { position: ahead, yaw: 45, pitch: 0, onGround: true })
        ).toBe('moved');
        expect(boat.position).toEqual(ahead);
        expect(boat.body.yaw).toBe(45);

        const far = { x: GROUND.x + 30, y: GROUND.y, z: GROUND.z };
        expect(fixture.runtime.moveControlledVehicle(PLAYER, { position: far, yaw: 0, pitch: 0, onGround: true })).toBe(
            'refused'
        );
        expect(boat.position).toEqual(ahead);
        expect(
            fixture.runtime.moveControlledVehicle(OTHER_PLAYER, { position: ahead, yaw: 0, pitch: 0, onGround: true })
        ).toBe('none');
    });

    it('rows with the paddles its steering player holds', () => {
        const fixture = fixtureOf();
        const boat = spawned(fixture, 'minecraft:boat');
        fixture.runtime.boardByClick(boat.id, PLAYER, false);
        fixture.runtime.boardByClick(boat.id, OTHER_PLAYER, false);

        expect(fixture.runtime.paddle(PLAYER, true, false)).toBe(true);
        expect(boat.body.paddles).toBe(1);
        expect(fixture.runtime.paddle(OTHER_PLAYER, false, true)).toBe(false);
        expect(boat.body.paddles).toBe(1);
    });
});

describe('what riding tells the host', () => {
    it('reports a player getting on, and no other rider', () => {
        const fixture = fixtureOf();
        const started: number[] = [];
        Object.assign(fixture.runtime.host, { playerStartedRiding: (id: number) => started.push(id) });
        const walker = spawned(fixture, 'jsprismarine:walker');
        const mount = spawned(fixture, 'jsprismarine:counted_mount');
        const rider = fixture.runtime.spawn('minecraft:player', GROUND, {});
        if (rider === undefined) throw new Error('the fixture spawns no player');

        fixture.runtime.board(walker.id, mount.id, true);
        expect(started).toEqual([]);
        fixture.runtime.leaveVehicle(walker.id);
        expect(fixture.runtime.boardByClick(mount.id, rider.id, false)).toBe(true);
        expect(started).toEqual([rider.id]);
    });
});

describe('a mount a player rides', () => {
    it('plays the jump of a saddled mount its player steers, and of no other', () => {
        const fixture = fixtureOf();
        const horse = spawned(fixture, 'jsprismarine:horse');
        horse.instance.raise('jsprismarine:tame', 'self', 'test');
        fixture.runtime.tick(0);
        fixture.runtime.boardByClick(horse.id, PLAYER, false);
        const jumps = () => fixture.world.entitySounds.filter(({ id }) => id === horse.id).length;

        expect(fixture.runtime.startRidingJump(PLAYER, 80)).toBe(false);
        fixture.runtime.writeInventorySlot(horse, 0, new Item({ name: 'minecraft:saddle', count: 1 }));
        fixture.runtime.tick(0);
        expect(fixture.runtime.startRidingJump(PLAYER, 0)).toBe(false);
        expect(fixture.runtime.startRidingJump(OTHER_PLAYER, 80)).toBe(false);
        expect(jumps()).toBe(0);
        expect(fixture.runtime.startRidingJump(PLAYER, 80)).toBe(true);
        expect(jumps()).toBe(1);
    });

    it("opens the screen of a tamed mount's rider, and of no untamed mount or other vehicle", () => {
        const fixture = fixtureOf();
        const horse = spawned(fixture, 'jsprismarine:horse');
        const boat = spawned(fixture, 'minecraft:boat');
        horse.instance.raise('jsprismarine:tame', 'self', 'test');
        fixture.runtime.tick(0);
        fixture.runtime.boardByClick(horse.id, PLAYER, false);
        fixture.runtime.boardByClick(boat.id, OTHER_PLAYER, false);

        expect(fixture.runtime.mountWithInventoryOf(PLAYER)).toBe(horse);
        expect(fixture.runtime.mountWithInventoryOf(OTHER_PLAYER)).toBeUndefined();
        expect(fixture.runtime.mountWithInventoryOf(9003)).toBeUndefined();
    });

    it("raises the saddle slot's on_equip as a saddle goes on and its on_unequip as it comes off", () => {
        const fixture = fixtureOf();
        const horse = spawned(fixture, 'jsprismarine:horse');
        horse.instance.raise('jsprismarine:tame', 'self', 'test');
        fixture.runtime.tick(0);

        fixture.runtime.writeInventorySlot(horse, 0, new Item({ name: 'minecraft:saddle', count: 1 }));
        fixture.runtime.tick(0);
        expect(horse.instance.hasComponent('minecraft:is_saddled')).toBe(true);

        fixture.runtime.writeInventorySlot(horse, 0, null);
        fixture.runtime.tick(0);
        expect(horse.instance.hasComponent('minecraft:is_saddled')).toBe(false);
    });
});
