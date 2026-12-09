import { describe, expect, it } from 'vitest';

import { definitionOf } from '../../content/ContentOptions';
import { Item } from '../../item/Item';
import { SINCE_BURNING_STOPS_FREEZING, SINCE_FREEZING_EFFECT, SINCE_FROST_SLOWDOWN_IN_AIR } from './EntityRuntime';
import { FLOOR_Y, TestEntityWorld, entityFixture, entityFixtureStack } from './testing';

const body = (extra: Record<string, unknown> = {}) => ({
    components: {
        'minecraft:health': { value: 20, max: 20 },
        'minecraft:collision_box': { width: 0.6, height: 1.8 },
        ...extra
    }
});

const AT = { x: 0.5, y: FLOOR_Y + 1, z: 0.5 };

interface FreezeOptions {
    /** The data version of the Java release the world runs. */
    readonly dataVersion?: number;
    /** Whether the body has the freezing effect from the start. */
    readonly effect?: boolean;
    /** Whether the body is set burning for longer than the run. */
    readonly burning?: boolean;
}

/** Stands one entity in powder snow for `ticks` and answers the freezing blows it took. */
const freeze = (identifier: string, ticks: number, snow = true, boots?: string, options: FreezeOptions = {}) => {
    const world = new TestEntityWorld();
    world.javaDataVersion = options.dataVersion;
    const extra = {
        'minecraft:pig': body(),
        'minecraft:strider': body({ 'minecraft:freezing_vulnerable': {} }),
        'minecraft:creeper': body({ 'minecraft:freezing_immune': {} })
    };
    // The fixture's own definitions, with Java's tag of what keeps the cold out added.
    const stack = entityFixtureStack(extra);
    const wearables = 'item/minecraft:freeze_immune_wearables';
    const tags = new Map([
        ...stack.tags,
        [wearables, definitionOf('tags', wearables, { values: ['minecraft:leather_boots'] })]
    ]);
    const fixture = entityFixture(world, { load: () => ({ definitions: { ...stack, tags }, diagnostics: [] }) }, extra);
    if (snow) for (const y of [0, 1]) world.setBlock({ x: 0, y: FLOOR_Y + 1 + y, z: 0 }, 'minecraft:powder_snow');
    const entity = fixture.runtime.spawn(identifier, AT);
    if (entity === undefined) throw new Error(`the fixture declares ${identifier}`);
    if (boots !== undefined) entity.body.inventory.setEquipment('feet', new Item({ name: boots }));
    if (options.effect === true)
        entity.body.statusEffects.set('minecraft:freezing', {
            id: 'minecraft:freezing',
            amplifier: 0,
            durationTicks: 1000,
            ambient: false,
            showParticles: true,
            showIcon: true
        });
    if (options.burning === true) entity.body.fireTicks = 1000;
    for (let tick = 1; tick <= ticks; tick += 1) {
        world.advance();
        fixture.runtime.tick(tick);
    }
    const blows = world.commits.filter(
        (commit) => commit.target.id === entity.id && commit.intent.cause === 'freezing' && commit.taken > 0
    );
    return { fixture, entity, blows };
};

describe('powder snow', () => {
    it("freezes a living body through in Java's 140 ticks and then hurts it 1 every 40", () => {
        const { blows, fixture, entity } = freeze('minecraft:pig', 240);

        expect(fixture.runtime.frozenTicksOf(entity.id)).toBe(140);
        // Fully frozen on tick 140, so the blows land on ticks 160, 200 and 240.
        expect(blows.map((blow) => blow.taken)).toEqual([1, 1, 1]);
    });

    it('hurts a type that declares freezing_vulnerable 5 a blow, as Java hurts its freeze_hurts_extra_types', () => {
        expect(freeze('minecraft:strider', 160).blows.map((blow) => blow.taken)).toEqual([5]);
    });

    it('leaves a type that declares freezing_immune warm', () => {
        const { blows, fixture, entity } = freeze('minecraft:creeper', 200);

        expect(blows).toEqual([]);
        expect(fixture.runtime.frozenTicksOf(entity.id)).toBe(0);
    });

    it("keeps a body in leather boots warm, as Java's freeze_immune_wearables do, and not one in iron", () => {
        const leather = freeze('minecraft:pig', 200, true, 'minecraft:leather_boots');
        expect(leather.blows).toEqual([]);
        expect(leather.fixture.runtime.frozenTicksOf(leather.entity.id)).toBe(0);

        const iron = freeze('minecraft:pig', 160, true, 'minecraft:iron_boots');
        expect(iron.blows.map((blow) => blow.taken)).toEqual([1]);
    });

    it('lets a body out of the snow warm by two a tick', () => {
        const { fixture, entity } = freeze('minecraft:pig', 1, false);
        fixture.runtime.setFrozenTicks(entity.id, 100);
        fixture.runtime.tick(2);

        expect(fixture.runtime.frozenTicksOf(entity.id)).toBe(98);
    });
});

describe('the freezing effect', () => {
    const asOf = (dataVersion: number | undefined) => ({ dataVersion, effect: true });

    it('does nothing to the cold in 26.3, which has no such effect', () => {
        const { blows, fixture, entity } = freeze('minecraft:pig', 240, false, undefined, asOf(undefined));

        expect(fixture.runtime.frozenTicksOf(entity.id)).toBe(0);
        expect(blows).toEqual([]);
    });

    it('freezes a body outside powder snow from 26.4 on, and hurts it 1.5 a blow', () => {
        const { blows, fixture, entity } = freeze('minecraft:pig', 240, false, undefined, asOf(SINCE_FREEZING_EFFECT));

        expect(fixture.runtime.frozenTicksOf(entity.id)).toBe(140);
        expect(blows.map((blow) => blow.taken)).toEqual([1.5, 1.5, 1.5]);
    });

    it("adds its cold to the snow's and takes five times the blow on a freezing_vulnerable type", () => {
        const in263 = freeze('minecraft:strider', 80, true, undefined, asOf(undefined));
        // Snow alone: 80 ticks of cold, not yet frozen through.
        expect(in263.fixture.runtime.frozenTicksOf(in263.entity.id)).toBe(80);
        expect(in263.blows).toEqual([]);

        const in264 = freeze('minecraft:strider', 80, true, undefined, asOf(SINCE_FREEZING_EFFECT));
        // Two ticks of cold a tick freeze it through on tick 70, so tick 80 hurts it.
        expect(in264.blows.map((blow) => blow.taken)).toEqual([7.5]);
    });

    it('leaves a type whose cold is turned aside warm', () => {
        const { blows, fixture, entity } = freeze(
            'minecraft:creeper',
            200,
            false,
            undefined,
            asOf(SINCE_FREEZING_EFFECT)
        );

        expect(blows).toEqual([]);
        expect(fixture.runtime.frozenTicksOf(entity.id)).toBe(0);
    });

    it('freezes a burning body until 26.4 Release Candidate 1, which keeps it warm', () => {
        const burning = (dataVersion: number) => ({ dataVersion, effect: true, burning: true });
        const before = freeze('minecraft:pig', 160, false, undefined, burning(SINCE_FREEZING_EFFECT));
        expect(before.fixture.runtime.frozenTicksOf(before.entity.id)).toBe(140);

        const after = freeze('minecraft:pig', 160, false, undefined, burning(SINCE_BURNING_STOPS_FREEZING));
        expect(after.fixture.runtime.frozenTicksOf(after.entity.id)).toBe(0);
        expect(after.blows).toEqual([]);
    });
});

describe("powder snow's slowdown", () => {
    /** A pig with `cold` ticks of cold, at `height` above the floor, after one tick out of the snow. */
    const chilled = (cold: number, height: number, dataVersion?: number) => {
        const world = new TestEntityWorld();
        world.javaDataVersion = dataVersion;
        const fixture = entityFixture(world, {}, { 'minecraft:pig': body({ 'minecraft:movement': { value: 0.25 } }) });
        const entity = fixture.runtime.spawn('minecraft:pig', { ...AT, y: FLOOR_Y + 1 + height });
        if (entity === undefined) throw new Error('the fixture declares minecraft:pig');
        const base = entity.body.movement;
        fixture.runtime.setFrozenTicks(entity.id, cold);
        world.advance();
        fixture.runtime.tick(1);
        return { fixture, entity, base };
    };

    it("takes 0.05 times the share of the way to frozen off a body's movement, as a float", () => {
        // Out of the snow the body warms by two first, so 72 ticks of cold leave 70, half of 140.
        const { entity, base } = chilled(72, 0);

        expect(entity.body.frost).toBe(Math.fround(Math.fround(-0.05) * 0.5));
        expect(base).toBe(0.25);
        expect(entity.body.movement).toBeCloseTo(0.25 + entity.body.frost);
    });

    it('takes it off once the body is warm', () => {
        const { entity, base } = chilled(2, 0);

        expect(entity.body.frost).toBe(0);
        expect(entity.body.movement).toBe(base);
    });

    it('slows a body in the air only from 26.4 on', () => {
        expect(chilled(72, 4).entity.body.frost).toBe(0);
        expect(chilled(72, 4, SINCE_FROST_SLOWDOWN_IN_AIR).entity.body.frost).toBe(
            Math.fround(Math.fround(-0.05) * 0.5)
        );
    });

    it('slows a body on a block in both releases', () => {
        const on = Math.fround(Math.fround(-0.05) * 0.5);
        expect(chilled(72, 0).entity.body.frost).toBe(on);
        expect(chilled(72, 0, SINCE_FROST_SLOWDOWN_IN_AIR).entity.body.frost).toBe(on);
    });
});
