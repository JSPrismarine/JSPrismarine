import { describe, expect, it } from 'vitest';

import { entityFixture, FLOOR_Y, TestEntityWorld } from './testing';

/** A body that stands where it is put: a collision box and nothing that moves it. */
const POST = 'jsprismarine:post';

const fixture = () => {
    const world = new TestEntityWorld();
    const built = entityFixture(
        world,
        {},
        {
            [POST]: { components: { 'minecraft:collision_box': { width: 0.6, height: 1.8 } } }
        }
    );
    const post = built.runtime.spawn(POST, { x: 0.5, y: FLOOR_Y + 1, z: 0.5 });
    if (post === undefined) throw new TypeError('the fixture declares no post');
    const tick = () => {
        world.advance(1);
        built.runtime.tick(world.world.level.gameTime());
    };
    return { ...built, world, post, tick };
};

describe("a body moving into a block, Java's Entity.checkInsideBlocks", () => {
    it('steps on each block its box moves into, once, and not again while it stays', () => {
        const { world, post, tick } = fixture();

        tick();
        expect(world.stepOns).toEqual([
            { at: { x: 0, y: FLOOR_Y + 1, z: 0 }, entity: post.id },
            { at: { x: 0, y: FLOOR_Y + 2, z: 0 }, entity: post.id }
        ]);

        tick();
        expect(world.stepOns).toHaveLength(2);

        // Straddling the next block east, it is in both columns, and only the new one is stepped on.
        post.body.position = { x: 1, y: FLOOR_Y + 1, z: 0.5 };
        tick();
        expect(world.stepOns.slice(2)).toEqual([
            { at: { x: 1, y: FLOOR_Y + 1, z: 0 }, entity: post.id },
            { at: { x: 1, y: FLOOR_Y + 2, z: 0 }, entity: post.id }
        ]);
    });
});

describe("a body standing on a block, Java's Entity.applyEffectsFromBlocks", () => {
    it('stands on the block under its feet, not carefully, and a block hurts it by a damage type', () => {
        const world = new TestEntityWorld();
        const { runtime } = entityFixture(
            world,
            {},
            {
                'jsprismarine:walker': {
                    components: {
                        'minecraft:health': { value: 20, max: 20 },
                        'minecraft:collision_box': { width: 0.6, height: 1.8 },
                        'minecraft:physics': {}
                    }
                }
            }
        );
        const walker = runtime.spawn('jsprismarine:walker', { x: 0.5, y: FLOOR_Y + 1, z: 0.5 });
        if (walker === undefined) throw new TypeError('the fixture declares no walker');
        for (let tick = 0; tick < 3; tick += 1) {
            world.advance(1);
            runtime.tick(world.world.level.gameTime());
        }

        expect(world.standOns.at(-1)).toEqual({ at: { x: 0, y: FLOOR_Y, z: 0 }, entity: walker.id, sneaking: false });

        expect(runtime.hurtByDamageType(walker.id, 1, 'minecraft:hot_floor')).toBe(true);
        expect(walker.instance.attributes.get('health')?.current).toBe(19);
        expect(runtime.hurtByDamageType(-1, 1, 'minecraft:hot_floor')).toBe(false);
    });

    it("spares a body its host calls immune, as Java's isImmuneToDamage spares Frost Walker's wearer", () => {
        const world = new TestEntityWorld();
        const { runtime } = entityFixture(
            world,
            {},
            {
                'jsprismarine:walker': {
                    components: {
                        'minecraft:health': { value: 20, max: 20 },
                        'minecraft:collision_box': { width: 0.6, height: 1.8 }
                    }
                }
            }
        );
        world.damageImmunity = (_target, intent) => intent.source.damageType === 'minecraft:hot_floor';
        const walker = runtime.spawn('jsprismarine:walker', { x: 0.5, y: FLOOR_Y + 1, z: 0.5 });
        if (walker === undefined) throw new TypeError('the fixture declares no walker');

        expect(runtime.hurtByDamageType(walker.id, 1, 'minecraft:hot_floor')).toBe(false);
        expect(walker.instance.attributes.get('health')?.current).toBe(20);
        expect(runtime.hurtByDamageType(walker.id, 1, 'minecraft:in_fire')).toBe(true);
    });
});
