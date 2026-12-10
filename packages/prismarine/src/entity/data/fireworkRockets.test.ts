import { ActorDataID } from '@jsprismarine/minecraft/ActorDataID';
import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import { describe, expect, it } from 'vitest';

import type { EntityPosition } from '@jsprismarine/entities';
import { Item } from '../../item/Item';
import { enteredStorePlayer, storePlayerFixture } from '../../testing/storePlayer.test.helper';
import { actorMetadataProjection } from './actorMetadata';
import type { DataEntity } from './DataEntity';
import type { RocketLaunch } from './fireworkRockets';
import { FIREWORKS_ROCKET, rocketAttachedTo, rocketState } from './fireworkRockets';
import { dataEntityRecordIn, dataEntityRecordOf, writeDataEntityRecord } from './persistence';
import type { EntityFixture } from './testing';
import { entityFixture, FLOOR_Y, TestEntityWorld } from './testing';

/** A store whose random always rolls one half: no drift, and three extra ticks from each bound. */
const fixtureOf = (): EntityFixture => entityFixture(new TestEntityWorld({ random: [0.5] }));

/** A rocket stack's `minecraft:fireworks` with `explosions` small balls. */
const fireworks = (flight: number, explosions = 0) => ({
    flight_duration: flight,
    explosions: Array.from({ length: explosions }, () => ({ shape: 'small_ball', colors: [0xb3312c] }))
});

/** Where a rocket starts: on the floor, in open air. */
const FLOOR: EntityPosition = { x: 0.5, y: FLOOR_Y + 1, z: 0.5 };

const launched = (fixture: EntityFixture, launch: RocketLaunch, at = FLOOR): DataEntity => {
    const rocket = fixture.runtime.fireworkRockets.launch(at, launch);
    if (rocket === undefined) throw new Error('the fixture declares no firework rocket');
    return rocket;
};

/** Runs ticks the way the world does: each inside an open tick of the change log. */
const step = (fixture: EntityFixture, ticks = 1): void => {
    for (let tick = 0; tick < ticks; tick += 1) {
        fixture.runtime.store.beginTick();
        fixture.runtime.tick(tick);
        fixture.runtime.store.sealTick();
        fixture.world.advance();
    }
};

/** How many ticks a rocket flies before it is gone. */
const ticksFlown = (fixture: EntityFixture, rocket: DataEntity, limit = 200): number => {
    let ticks = 0;
    while (rocket.removed === undefined && ticks < limit) {
        step(fixture);
        ticks += 1;
    }
    return ticks;
};

describe('a firework rocket in the store', () => {
    it("flies for 10 ticks a stage of flight and one more, plus Java's two draws", () => {
        // `10 * (1 + flight) + nextInt(6) + nextInt(7)`, each draw 3 at a roll of one half, and
        // the rocket goes on the tick its life passes that.
        for (const [flight, lifetime] of [
            [1, 26],
            [2, 36],
            [3, 46]
        ] as const) {
            const fixture = fixtureOf();
            const rocket = launched(fixture, { fireworks: fireworks(flight) });
            expect(rocket.instance.componentState.get(rocketState)?.lifetime).toBe(lifetime);
            expect(ticksFlown(fixture, rocket)).toBe(lifetime + 1);
        }
    });

    it('plays its launch on its first tick and shows its explosion as it goes', () => {
        const fixture = fixtureOf();
        const rocket = launched(fixture, { fireworks: fireworks(1) });
        step(fixture);
        expect(fixture.world.fireworks).toEqual([{ kind: 'launched', id: rocket.id, at: rocket.position }]);

        ticksFlown(fixture, rocket);
        expect(fixture.world.fireworks.map((event) => event.kind)).toEqual(['launched', 'exploded']);
        expect(fixture.runtime.byId(rocket.id)).toBeUndefined();
    });

    it('climbs faster every tick, as a free rocket gains 0.04 a tick', () => {
        const fixture = fixtureOf();
        const rocket = launched(fixture, { fireworks: fireworks(1) });
        expect(rocket.body.velocity.y).toBe(0.05);

        const heights: number[] = [];
        for (let tick = 0; tick < 3; tick += 1) {
            const before = rocket.position.y;
            step(fixture);
            heights.push(rocket.position.y - before);
        }
        expect(heights[0]).toBeCloseTo(0.09, 9);
        expect(heights[1]).toBeCloseTo(0.13, 9);
        expect(heights[2]).toBeCloseTo(0.17, 9);
    });

    it('flies straight when shot at an angle, as a crossbow fires it', () => {
        const fixture = fixtureOf();
        const velocity = { x: 1.6, y: 0, z: 0 };
        const rocket = launched(
            fixture,
            { fireworks: fireworks(1), shotAtAngle: true, velocity },
            {
                x: 0.5,
                y: FLOOR_Y + 3,
                z: 0.5
            }
        );
        step(fixture, 2);
        expect(rocket.body.velocity).toEqual(velocity);
        expect(rocket.position.y).toBe(FLOOR_Y + 3);
        expect(rocket.position.x).toBeCloseTo(3.7, 9);
    });

    it("is what a crossbow's launch of a rocket makes, shot at an angle from under the eyes", () => {
        const fixture = fixtureOf();
        const rocket = fixture.runtime.launchProjectile(
            'minecraft:firework_rocket',
            { x: 0.5, y: FLOOR_Y + 3, z: 0.5 },
            { x: 1, y: 0, z: 0 },
            1.6,
            0,
            42,
            { piercing: 0, slot: 0, 'minecraft:fireworks': fireworks(2, 1) }
        );
        expect(rocket?.identifier).toBe(FIREWORKS_ROCKET);
        expect(rocket?.position.y).toBeCloseTo(FLOOR_Y + 2.85, 9);
        expect(rocket?.body.owner).toBe(42);
        expect(rocket?.instance.componentState.get(rocketState)?.shotAtAngle).toBe(true);
        expect(rocket?.spawnData).toEqual({ 'minecraft:fireworks': fireworks(2, 1) });
        expect(Math.hypot(rocket?.body.velocity.x ?? 0, rocket?.body.velocity.y ?? 0)).toBeCloseTo(1.6, 6);
    });

    it('pops on its first tick when it was made without a launch, as /summon makes one', () => {
        // Java's `EntityType` constructor leaves the lifetime at 0.
        const fixture = fixtureOf();
        const rocket = fixture.runtime.spawn(FIREWORKS_ROCKET, FLOOR);
        if (rocket === undefined) throw new Error('the fixture declares no firework rocket');
        expect(ticksFlown(fixture, rocket)).toBe(1);
    });

    it('hurts what it can see within five blocks, less the farther away, when it carries explosions', () => {
        const fixture = fixtureOf();
        const cow = fixture.runtime.spawn('minecraft:cow', { x: 2.5, y: FLOOR_Y + 1, z: 0.5 });
        if (cow === undefined) throw new Error('the fixture declares no cow');
        const health = cow.instance.attributes.get('health')?.current ?? 0;

        // Two explosions: 5 + 2 * 2 damage, scaled by sqrt((5 - distance) / 5) from where the
        // rocket's one tick of climb left it, a little over two blocks away.
        const rocket = launched(fixture, { fireworks: fireworks(0, 2) });
        rocket.instance.componentState.set(rocketState, { life: 0, lifetime: 0, shotAtAngle: false });
        step(fixture);

        const distance = Math.fround(Math.hypot(2, rocket.position.y - cow.position.y));
        const expected = Math.fround(9 * Math.fround(Math.sqrt((5 - distance) / 5)));
        expect(health - (cow.instance.attributes.get('health')?.current ?? 0)).toBeCloseTo(expected, 5);
    });

    it('shows no burst when a blow of its blast throws and the update is undone', () => {
        const fixture = fixtureOf();
        const cow = fixture.runtime.spawn('minecraft:cow', { x: 2.5, y: FLOOR_Y + 1, z: 0.5 });
        if (cow === undefined) throw new Error('the fixture declares no cow');
        // What the damage pipeline tells the host of the blow, inside the blow, as a plugin hears it.
        fixture.world.onCommit = () => {
            throw new Error('a damage listener threw');
        };

        const rocket = launched(fixture, { fireworks: fireworks(0, 1) });
        rocket.instance.componentState.set(rocketState, { life: 0, lifetime: 0, shotAtAngle: false });
        step(fixture);

        expect(fixture.world.fireworks.filter((event) => event.kind === 'exploded')).toEqual([]);
    });

    it('hurts nobody when it carries no explosions', () => {
        const fixture = fixtureOf();
        const cow = fixture.runtime.spawn('minecraft:cow', { x: 1.5, y: FLOOR_Y + 1, z: 0.5 });
        if (cow === undefined) throw new Error('the fixture declares no cow');
        const health = cow.instance.attributes.get('health')?.current;

        const rocket = launched(fixture, { fireworks: fireworks(0) });
        rocket.instance.componentState.set(rocketState, { life: 0, lifetime: 0, shotAtAngle: false });
        step(fixture);

        expect(rocket.removed).toBeDefined();
        expect(cow.instance.attributes.get('health')?.current).toBe(health);
    });

    it('explodes on the mob it flies into', () => {
        const fixture = fixtureOf();
        const cow = fixture.runtime.spawn('minecraft:cow', { x: 3.5, y: FLOOR_Y + 1, z: 0.5 });
        if (cow === undefined) throw new Error('the fixture declares no cow');

        const rocket = launched(
            fixture,
            { fireworks: fireworks(3, 1), shotAtAngle: true, velocity: { x: 1, y: 0, z: 0 } },
            { x: 0.5, y: FLOOR_Y + 1.5, z: 0.5 }
        );
        expect(ticksFlown(fixture, rocket)).toBeLessThan(5);
        expect(fixture.world.fireworks.at(-1)).toEqual({ kind: 'exploded', id: rocket.id });
    });

    it('explodes on the ceiling it meets only when it carries explosions', () => {
        const ceiling = (fixture: EntityFixture): void => {
            for (let x = -2; x <= 2; x += 1)
                for (let z = -2; z <= 2; z += 1) fixture.world.setBlock({ x, y: FLOOR_Y + 3, z }, 'minecraft:stone');
        };

        const loaded = fixtureOf();
        ceiling(loaded);
        const bursting = launched(loaded, { fireworks: fireworks(3, 1) });
        expect(ticksFlown(loaded, bursting)).toBeLessThan(15);

        const empty = fixtureOf();
        ceiling(empty);
        const blank = launched(empty, { fireworks: fireworks(1) });
        expect(ticksFlown(empty, blank)).toBe(27);
    });

    it('keeps its flight and its explosions across a save, and not the glider it rode with', () => {
        const fixture = fixtureOf();
        const rocket = launched(fixture, { fireworks: fireworks(2, 1), attachedTo: 9999 });
        step(fixture, 4);

        const nbt = new NBTTagCompound('');
        nbt.addValue('UniqueID', new Types.LongVal(7n));
        writeDataEntityRecord(nbt, dataEntityRecordOf(rocket, undefined));
        const record = dataEntityRecordIn(nbt);
        if (record === undefined) throw new Error('the rocket record could not be read');
        const restored = fixture.runtime.restore(record, rocket.position);

        expect(restored?.instance.componentState.get(rocketState)).toEqual(
            rocket.instance.componentState.get(rocketState)
        );
        expect(restored?.spawnData).toEqual(rocket.spawnData);
        expect(restored === undefined ? undefined : rocketAttachedTo(restored)).toBeUndefined();
    });

    it('keeps flying the way it flew across a save', () => {
        const fixture = fixtureOf();
        const velocity = { x: 1.6, y: 0, z: 0 };
        const rocket = launched(
            fixture,
            { fireworks: fireworks(3), shotAtAngle: true, velocity },
            {
                x: 0.5,
                y: FLOOR_Y + 3,
                z: 0.5
            }
        );
        step(fixture, 2);

        const nbt = new NBTTagCompound('');
        nbt.addValue('UniqueID', new Types.LongVal(8n));
        writeDataEntityRecord(nbt, dataEntityRecordOf(rocket, undefined));
        const record = dataEntityRecordIn(nbt);
        if (record === undefined) throw new Error('the rocket record could not be read');
        fixture.runtime.remove(rocket.id, 'saved');
        const restored = fixture.runtime.restore(record, rocket.position);
        if (restored === undefined) throw new Error('the rocket did not restore');

        expect(restored.body.velocity).toEqual(velocity);
        const before = restored.position.x;
        step(fixture);
        expect(restored.position.x - before).toBeCloseTo(1.6, 9);
    });

    it('shows a client its item tag, where its model sits and what it rides with', () => {
        const fixture = fixtureOf();
        const rocket = launched(fixture, { fireworks: fireworks(2, 1) });
        const properties = actorMetadataProjection(rocket).properties;
        expect(properties).toContainEqual({
            kind: 'compound',
            id: ActorDataID.DISPLAY_TILE_RUNTIME_ID,
            value: { 'minecraft:fireworks': fireworks(2, 1) }
        });
        expect(properties).toContainEqual({
            kind: 'vector',
            id: ActorDataID.DISPLAY_OFFSET,
            value: { x: 0, y: 1, z: 0 }
        });
        expect(properties).toContainEqual({ kind: 'long', id: ActorDataID.CUSTOM_DISPLAY, value: -1n });
    });

    describe('set off by a villager celebrating a raid won', () => {
        /** A world whose host leaves the raid's effects to the runtime, as the server's does. */
        class RuntimeRaidWorld extends TestEntityWorld {
            public override get host() {
                const { villagerRaidEffect: _recorded, ...host } = super.host;
                return host;
            }
        }

        // A random that always draws 0: the cheer and the rocket both roll, and the dye is white.
        const celebrating = (roofed: boolean) => {
            const fixture = entityFixture(new RuntimeRaidWorld({ random: [0], skyLight: true }));
            const villager = fixture.runtime.spawn('minecraft:cow', FLOOR);
            if (villager === undefined) throw new Error('the fixture declares no cow');
            if (roofed) fixture.world.setBlock({ x: 0, y: FLOOR_Y + 4, z: 0 }, 'minecraft:stone');
            fixture.runtime.villagerRaidEffect(villager.body, 'celebrate_victory');
            const rockets = fixture.runtime
                .entities()
                .toArray()
                .filter((entity) => entity.identifier === FIREWORKS_ROCKET);
            return { fixture, villager, rockets };
        };

        it('cheers and sets off a rocket that bursts in one dye from its eyes', () => {
            const { fixture, villager, rockets } = celebrating(false);
            expect(fixture.world.sounds).toContain('minecraft:entity.villager.celebrate');
            expect(rockets).toHaveLength(1);
            expect(rockets[0]?.body.owner).toBe(villager.id);
            expect(rockets[0]?.position.y).toBeGreaterThan(villager.position.y + 1);
            expect(rockets[0]?.spawnData).toEqual({
                'minecraft:fireworks': { flight_duration: 0, explosions: [{ shape: 'burst', colors: [0xf0f0f0] }] }
            });
        });

        it('sets no rocket off under a roof', () => {
            expect(celebrating(true).rockets).toEqual([]);
        });
    });

    describe('set off by a gliding player', () => {
        const glider = () => {
            const fixture = storePlayerFixture(new TestEntityWorld({ random: [0.5] }));
            const { player, entity } = enteredStorePlayer(fixture);
            fixture.runtime.applyClientMovement(entity.id, {
                position: { x: 0.5, y: FLOOR_Y + 20, z: 0.5 },
                yaw: 0,
                pitch: 0,
                onGround: false
            });
            player.getInventory().setEquipment(
                'chest',
                new Item({ name: 'minecraft:elytra' }).withComponents({
                    'minecraft:glider': {},
                    'minecraft:equippable': { slot: 'chest' }
                })
            );
            fixture.runtime.setPlayerGliding(player, true);
            return { fixture, entity };
        };

        it("tells the glider's client how long the boost lasts, and rides along with it", () => {
            const { fixture, entity } = glider();
            const rocket = launched(
                fixture,
                { fireworks: fireworks(1), owner: entity.id, attachedTo: entity.id },
                entity.position
            );
            expect(fixture.world.fireworks).toEqual([{ kind: 'boost', id: entity.id, ticks: 26 }]);
            expect(actorMetadataProjection(rocket).properties).toContainEqual({
                kind: 'long',
                id: ActorDataID.CUSTOM_DISPLAY,
                value: BigInt(entity.id)
            });

            fixture.runtime.applyClientMovement(entity.id, {
                position: { x: 6.5, y: FLOOR_Y + 22, z: 0.5 },
                yaw: 0,
                pitch: 0,
                onGround: false
            });
            step(fixture);
            expect(rocket.position).toEqual(entity.position);
        });

        it('hurts its glider by the whole of a blast that carries explosions', () => {
            const { fixture, entity } = glider();
            const health = entity.instance.attributes.get('health')?.current ?? 0;
            const rocket = launched(
                fixture,
                { fireworks: fireworks(1, 1), owner: entity.id, attachedTo: entity.id },
                entity.position
            );
            ticksFlown(fixture, rocket);
            expect(health - (entity.instance.attributes.get('health')?.current ?? 0)).toBe(7);
        });
    });
});
