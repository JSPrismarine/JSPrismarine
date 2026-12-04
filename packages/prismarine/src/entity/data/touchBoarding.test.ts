import { describe, expect, it } from 'vitest';

import type { DataEntity } from './DataEntity';
import type { EntityFixture } from './testing';
import { entityFixture, FLOOR_Y, TestEntityWorld } from './testing';
import { BOARDING_COOLDOWN_TICKS } from './touchBoarding';

const GROUND = { x: 0.5, y: FLOOR_Y + 1, z: 0.5 };
const PLAYER = 9001;

/** A boat and a minecart that pull in what they touch, a narrow mob and a mob wider than the boat. */
const fixtureOf = (): EntityFixture =>
    entityFixture(
        new TestEntityWorld({
            players: [{ id: PLAYER, identifier: 'minecraft:player', position: { ...GROUND, x: GROUND.x + 3 } }]
        }),
        {},
        {
            'minecraft:boat': {
                components: {
                    'minecraft:type_family': { family: ['boat', 'inanimate'] },
                    'minecraft:collision_box': { width: 1.375, height: 0.5625 },
                    'minecraft:rideable': {
                        interact_text: 'action.interact.ride.boat',
                        pull_in_entities: true,
                        seat_count: 2,
                        seats: [
                            { min_rider_count: 0, max_rider_count: 1, position: [0, -0.2, 0] },
                            { min_rider_count: 2, max_rider_count: 2, position: [0.2, -0.2, 0] },
                            { min_rider_count: 2, max_rider_count: 2, position: [-0.6, -0.2, 0] }
                        ]
                    }
                }
            },
            'minecraft:minecart': {
                components: {
                    'minecraft:type_family': { family: ['minecart', 'inanimate'] },
                    'minecraft:collision_box': { width: 0.98, height: 0.7 },
                    'minecraft:rideable': {
                        interact_text: 'action.interact.ride.minecart',
                        pull_in_entities: true,
                        seat_count: 1,
                        seats: { position: [0, -0.2, 0] }
                    }
                }
            },
            'jsprismarine:walker': {
                components: {
                    'minecraft:health': { value: 10, max: 10 },
                    'minecraft:collision_box': { width: 0.6, height: 0.9 }
                }
            },
            'jsprismarine:wide': {
                components: {
                    'minecraft:health': { value: 10, max: 10 },
                    'minecraft:collision_box': { width: 2, height: 0.9 }
                }
            }
        }
    );

const spawned = (fixture: EntityFixture, identifier: string, x = GROUND.x): DataEntity => {
    const entity = fixture.runtime.spawn(identifier, { ...GROUND, x }, {});
    if (entity === undefined) throw new Error(`the fixture declares no ${identifier}`);
    return entity;
};

/** Runs the runtime's tick `ticks` times, advancing the game clock with it. */
const tick = (fixture: EntityFixture, ticks = 1): void => {
    for (let at = 0; at < ticks; at += 1) {
        fixture.world.advance();
        fixture.runtime.tick(fixture.world.world.level.gameTime());
    }
};

describe('a boat touching a mob', () => {
    it('seats a living body narrower than the boat, and pushes a wider one', () => {
        const fixture = fixtureOf();
        const boat = spawned(fixture, 'minecraft:boat');
        const walker = spawned(fixture, 'jsprismarine:walker', GROUND.x + 0.8);
        const wide = spawned(fixture, 'jsprismarine:wide', GROUND.x - 1);

        tick(fixture);

        expect(fixture.runtime.vehicleIdOf(walker.id)).toBe(boat.id);
        expect(fixture.runtime.vehicleIdOf(wide.id)).toBeUndefined();
    });

    it('seats nobody while a player steers it', () => {
        const fixture = fixtureOf();
        const boat = spawned(fixture, 'minecraft:boat');
        expect(fixture.runtime.boardByClick(boat.id, PLAYER, false)).toBe(true);
        const walker = spawned(fixture, 'jsprismarine:walker', GROUND.x + 0.8);

        tick(fixture);

        expect(fixture.runtime.vehicleIdOf(walker.id)).toBeUndefined();
    });

    it('waits out the boarding cooldown of a body that just got off', () => {
        const fixture = fixtureOf();
        const boat = spawned(fixture, 'minecraft:boat');
        const walker = spawned(fixture, 'jsprismarine:walker', GROUND.x + 0.8);
        tick(fixture);
        expect(fixture.runtime.vehicleIdOf(walker.id)).toBe(boat.id);
        expect(fixture.runtime.leaveVehicle(walker.id)).toBe(true);

        let boarded: number | undefined;
        for (let at = 1; at <= BOARDING_COOLDOWN_TICKS + 2 && boarded === undefined; at += 1) {
            // Both held where they touch, so only the cooldown keeps the body off.
            boat.position = { ...GROUND };
            walker.position = { ...GROUND, x: GROUND.x + 0.8 };
            tick(fixture);
            if (fixture.runtime.vehicleIdOf(walker.id) === boat.id) boarded = at;
        }

        expect(boarded).toBeGreaterThanOrEqual(BOARDING_COOLDOWN_TICKS - 1);
    });
});

describe('a minecart touching a mob', () => {
    it('seats nothing at rest, and a body it runs into while moving', () => {
        const fixture = fixtureOf();
        const cart = spawned(fixture, 'minecraft:minecart');
        const walker = spawned(fixture, 'jsprismarine:walker', GROUND.x + 0.7);

        tick(fixture);
        expect(fixture.runtime.vehicleIdOf(walker.id)).toBeUndefined();

        cart.body.velocity = { x: 0.6, y: 0, z: 0 };
        tick(fixture);
        expect(fixture.runtime.vehicleIdOf(walker.id)).toBe(cart.id);
    });
});
