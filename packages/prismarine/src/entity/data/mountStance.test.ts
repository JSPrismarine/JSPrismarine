import { LevelSoundEvent } from '@jsprismarine/minecraft';
import { describe, expect, it } from 'vitest';

import type { DataEntity } from './DataEntity';
import { STAND_TICKS } from './mountStance';
import type { EntityFixture } from './testing';
import { entityFixture, FLOOR_Y, TestEntityWorld } from './testing';

const GROUND = { x: 0.5, y: FLOOR_Y + 1, z: 0.5 };
const RIDER = 9101;

/** A horse that rears, a llama that does not, and a camel that dashes, each saddled by an event. */
const DEFINITIONS = {
    'jsprismarine:horse': {
        components: {
            'minecraft:health': { value: 20, max: 20 },
            'minecraft:horse.jump_strength': { value: 0.7 },
            'minecraft:rideable': { seat_count: 1, family_types: ['player'], seats: { position: [0, 1, 0] } },
            'minecraft:input_ground_controlled': {},
            'minecraft:can_power_jump': {}
        },
        component_groups: { 'jsprismarine:saddled': { 'minecraft:is_saddled': {} } },
        events: { 'jsprismarine:saddle': { add: { component_groups: ['jsprismarine:saddled'] } } }
    },
    'jsprismarine:llama': {
        components: { 'minecraft:health': { value: 20, max: 20 } }
    },
    'jsprismarine:camel': {
        components: {
            'minecraft:health': { value: 32, max: 32 },
            'minecraft:rideable': { seat_count: 2, family_types: ['player'], seats: { position: [0, 1.9, 0] } },
            'minecraft:input_ground_controlled': {},
            'minecraft:dash_action': { cooldown_time: 2.75, horizontal_momentum: 20, vertical_momentum: 0.6 }
        },
        component_groups: { 'jsprismarine:saddled': { 'minecraft:is_saddled': {} } },
        events: { 'jsprismarine:saddle': { add: { component_groups: ['jsprismarine:saddled'] } } }
    }
};

/**
 * A fixture whose random source answers each bound the test names with the draw it gives, Java's
 * one-in-three roll on a hurt horse with 1 unless told, and every other draw with half its range.
 */
const fixtureOf = (draws: Readonly<Record<number, number>> = {}): EntityFixture =>
    entityFixture(
        new TestEntityWorld({
            random: {
                nextFloat: () => 0.5,
                nextInt: (bound) => ({ 3: 1, ...draws })[bound] ?? Math.floor(0.5 * bound)
            }
        }),
        {},
        DEFINITIONS
    );

const spawned = (fixture: EntityFixture, identifier: string): DataEntity => {
    const entity = fixture.runtime.spawn(identifier, GROUND, {});
    if (entity === undefined) throw new Error(`the fixture declares no ${identifier}`);
    return entity;
};

/** Puts a player on a saddled mount, steering it. */
const ridden = (fixture: EntityFixture, identifier: string): DataEntity => {
    const mount = spawned(fixture, identifier);
    mount.instance.raise('jsprismarine:saddle', 'self', 'test');
    const player = fixture.runtime.spawnPlayer(RIDER, GROUND);
    if (player === undefined) throw new Error('the fixture could not seat a player');
    fixture.runtime.tick(0);
    if (!fixture.runtime.board(RIDER, mount.id)) throw new Error('the player could not get on');
    return mount;
};

const soundsOf = (fixture: EntityFixture, entity: DataEntity): readonly LevelSoundEvent[] =>
    fixture.world.entitySounds.filter(({ id }) => id === entity.id).map(({ event }) => event);

describe('a horse rearing', () => {
    it('stands for 20 ticks when its rider jumps it', () => {
        const fixture = fixtureOf();
        const horse = ridden(fixture, 'jsprismarine:horse');

        expect(fixture.runtime.startRidingJump(RIDER, 80)).toBe(true);
        expect(horse.body.standTicks).toBe(STAND_TICKS);
        for (let tick = 1; tick < STAND_TICKS; tick += 1) fixture.runtime.tick(tick);
        expect(horse.body.standTicks).toBeGreaterThan(0);
        fixture.runtime.tick(STAND_TICKS);
        expect(horse.body.standTicks).toBe(0);
    });

    it('rears on a blow when the one-in-three roll comes up, and not otherwise', () => {
        const rolled = fixtureOf({ 3: 0 });
        const struck = spawned(rolled, 'jsprismarine:horse');
        rolled.runtime.hurt(struck, undefined, 'entity_attack', 2);
        expect(struck.body.standTicks).toBe(STAND_TICKS);

        const missed = fixtureOf({ 3: 1 });
        const spared = spawned(missed, 'jsprismarine:horse');
        missed.runtime.hurt(spared, undefined, 'entity_attack', 2);
        expect(spared.body.standTicks).toBe(0);
    });

    it('rears and sounds angry when it gets mad, where a llama only sounds angry', () => {
        const fixture = fixtureOf();
        const horse = spawned(fixture, 'jsprismarine:horse');
        const llama = spawned(fixture, 'jsprismarine:llama');

        fixture.runtime.makeMad(horse.body);
        fixture.runtime.makeMad(llama.body);
        expect(horse.body.standTicks).toBe(STAND_TICKS);
        expect(llama.body.standTicks).toBe(0);
        expect(soundsOf(fixture, horse)).toEqual([LevelSoundEvent.MAD]);
        expect(soundsOf(fixture, llama)).toEqual([LevelSoundEvent.MAD]);

        // Already standing, it is left as it is.
        fixture.runtime.tick(1);
        fixture.runtime.makeMad(horse.body);
        expect(horse.body.standTicks).toBe(STAND_TICKS - 1);
        expect(soundsOf(fixture, horse)).toEqual([LevelSoundEvent.MAD]);
    });

    it('stands now and then while idle, once its goal has waited out the ambient interval', () => {
        // The roll of a thousand and the roll of ten both come up 0.
        const fixture = fixtureOf({ 1000: 0, 10: 0 });
        const horse = spawned(fixture, 'jsprismarine:horse');
        let stoodAt: number | undefined;
        for (let tick = 0; tick < 1_000 && stoodAt === undefined; tick += 1) {
            fixture.world.advance();
            fixture.runtime.tick(tick);
            if (horse.body.standTicks > 0) stoodAt = tick;
        }

        // Asked every other tick, the goal's count passes zero after 800 ticks.
        expect(stoodAt).toBeGreaterThanOrEqual(799);
        expect(stoodAt).toBeLessThan(803);
        expect(soundsOf(fixture, horse)).toContain(LevelSoundEvent.AMBIENT);
    });
});

describe('a camel dashing', () => {
    it("dashes on its saddled rider's jump and waits out its cooldown before the next", () => {
        const fixture = fixtureOf();
        const camel = ridden(fixture, 'jsprismarine:camel');
        camel.body.conditions.add('on_ground');

        expect(fixture.runtime.startRidingJump(RIDER, 80)).toBe(true);
        expect(camel.body.dashing).toBe(true);
        expect(camel.body.dashCooldown).toBe(55);
        expect(camel.body.standTicks).toBe(0);
        expect(fixture.runtime.startRidingJump(RIDER, 80)).toBe(false);

        // The first five ticks of a dash last even on the ground.
        for (let tick = 1; tick <= 6; tick += 1) fixture.runtime.tick(tick);
        expect(camel.body.dashing).toBe(true);
        fixture.runtime.tick(7);
        expect(camel.body.dashing).toBe(false);
        expect(fixture.runtime.startRidingJump(RIDER, 80)).toBe(false);

        for (let tick = 8; tick <= 55; tick += 1) fixture.runtime.tick(tick);
        expect(camel.body.dashCooldown).toBe(0);
        expect(soundsOf(fixture, camel)).toContain(LevelSoundEvent.DASH_READY);
        expect(fixture.runtime.startRidingJump(RIDER, 80)).toBe(true);
    });

    it('refuses to dash without a saddle', () => {
        const fixture = fixtureOf();
        const camel = spawned(fixture, 'jsprismarine:camel');
        fixture.runtime.spawnPlayer(RIDER, GROUND);
        fixture.runtime.board(RIDER, camel.id);

        expect(fixture.runtime.startRidingJump(RIDER, 80)).toBe(false);
        expect(camel.body.dashing).toBe(false);
    });
});
