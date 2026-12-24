import { BlockPalette, BlockStateModel } from '@jsprismarine/blocks';
import { describe, expect, it } from 'vitest';

import { definitionOf } from '../../content/ContentOptions';
import { FIXTURE_BLOCKS, FLOOR_Y, TestEntityWorld, entityFixture, entityFixtureStack } from './testing';

/** A camel as Mojang's pack writes its fall: a sensor that takes four off the blow. */
const camel = {
    components: {
        'minecraft:health': { value: 32, max: 32 },
        'minecraft:collision_box': { width: 1.7, height: 2.375 },
        'minecraft:physics': {},
        'minecraft:damage_sensor': { triggers: [{ cause: 'fall', deals_damage: 'yes', damage_modifier: -4 }] }
    }
};

/** A pig, which Java gives the default three-block safe fall. */
const pig = {
    components: {
        'minecraft:health': { value: 10, max: 10 },
        'minecraft:collision_box': { width: 0.9, height: 0.9 },
        'minecraft:physics': {}
    }
};

/** Drops one entity from `blocks` above the floor and runs the world until it has long landed. */
const drop = (identifier: string, blocks: number, rules: Record<string, boolean> = {}, floor?: string) => {
    const world = new TestEntityWorld({ gameRules: rules });
    if (floor !== undefined) world.setBlock({ x: 0, y: FLOOR_Y, z: 0 }, floor);
    const fixture = entityFixture(world, {}, { 'minecraft:camel': camel, 'minecraft:pig': pig });
    const entity = fixture.runtime.spawn(identifier, { x: 0.5, y: FLOOR_Y + 1 + blocks, z: 0.5 });
    if (entity === undefined) throw new Error(`the fixture declares ${identifier}`);
    for (let tick = 1; tick <= 60; tick += 1) {
        world.advance();
        fixture.runtime.tick(tick);
    }
    const falls = world.commits.filter((commit) => commit.target.id === entity.id && commit.intent.cause === 'fall');
    return { entity, falls };
};

describe("a living body's fall", () => {
    it("costs Java's damage past the default three-block safe fall on landing", () => {
        const { entity, falls } = drop('minecraft:pig', 5);

        expect(falls.map((commit) => commit.taken)).toEqual([2]);
        expect(entity.instance.attributes.get('health')?.current).toBe(8);
    });

    it('costs nothing within the safe fall', () => {
        expect(drop('minecraft:pig', 3).falls).toEqual([]);
    });

    it("measures a camel's fall by Java's six-block safe fall and half multiplier, not the pack's -4", () => {
        const { falls } = drop('minecraft:camel', 20);

        // Java's `calculateFallDamage`: floor((20 - 6) * 0.5).
        expect(falls.map((commit) => commit.taken)).toEqual([7]);
    });

    it("takes half the fall off on a bed, Java's fall distance reduction, though the bed bounces it", () => {
        // floor(20 * 0.5 - 3), paid on the landing the bounce starts from.
        expect(drop('minecraft:pig', 20, {}, 'minecraft:bed').falls.map((commit) => commit.taken)).toEqual([7]);
    });

    it('deals a fifth of the damage on hay, as HayBlock.fallOn does', () => {
        // floor((20 - 3) * 0.2).
        expect(drop('minecraft:pig', 20, {}, 'minecraft:hay_block').falls.map((commit) => commit.taken)).toEqual([3]);
    });

    it('costs nothing on slime, which bounces the body back up', () => {
        expect(drop('minecraft:pig', 20, {}, 'minecraft:slime').falls).toEqual([]);
    });

    it('hurts on landing in glow lichen or hanging roots, just like a player', () => {
        for (const block of ['minecraft:glow_lichen', 'minecraft:hanging_roots']) {
            const world = new TestEntityWorld();
            world.setBlock({ x: 0, y: FLOOR_Y + 1, z: 0 }, block);
            const stack = entityFixtureStack({ 'minecraft:pig': pig });
            const palette = new BlockPalette(
                [...FIXTURE_BLOCKS, block].map((id) => [id, new BlockStateModel([])] as const)
            );
            const blocks = new Map(stack.blocks);
            blocks.set(
                block,
                definitionOf('blocks', block, {
                    format_version: '1.26.20',
                    'minecraft:block': {
                        description: { identifier: block },
                        components: {
                            'minecraft:collision_box': false,
                            'minecraft:light_dampening': 0,
                            'jsprismarine:block_properties': {
                                friction: 0.6,
                                random_tick: false,
                                requires_correct_tool: false,
                                push_reaction: 'destroy',
                                source: 'java'
                            }
                        }
                    }
                })
            );
            const fixture = entityFixture(
                world,
                {
                    load: () => ({ definitions: { ...stack, blocks }, diagnostics: [] }),
                    blockPalette: palette
                },
                { 'minecraft:pig': pig }
            );
            const entity = fixture.runtime.spawn('minecraft:pig', { x: 0.5, y: FLOOR_Y + 11, z: 0.5 });
            if (entity === undefined) throw new Error('the fixture declares minecraft:pig');
            for (let tick = 1; tick <= 60; tick += 1) {
                world.advance();
                fixture.runtime.tick(tick);
            }
            const falls = world.commits.filter(
                (commit) => commit.target.id === entity.id && commit.intent.cause === 'fall'
            );
            expect(
                falls.map((commit) => commit.taken),
                block
            ).toEqual([7]);
        }
    });

    it('ends in water on a tick the body does not drop in', () => {
        const world = new TestEntityWorld();
        const { runtime } = entityFixture(world, {}, { 'minecraft:pig': pig });
        const entity = runtime.spawn('minecraft:pig', { x: 0.5, y: FLOOR_Y + 15, z: 0.5 });
        if (entity === undefined) throw new Error('the fixture declares minecraft:pig');
        let tick = 0;
        /** Runs the world and returns the highest the body got. */
        const run = (ticks: number): number => {
            let highest = -Infinity;
            for (let step = 0; step < ticks; step += 1) {
                tick += 1;
                world.advance();
                runtime.tick(tick);
                highest = Math.max(highest, entity.position.y);
            }
            return highest;
        };
        run(8);

        // Thrown back up through water that is there for one tick.
        const met = entity.position.y;
        const water = [0, 1].map((up) => ({ x: 0, y: Math.floor(met) + up, z: 0 }));
        entity.body.velocity = { x: 0, y: 0.5, z: 0 };
        for (const cell of water) world.setBlock(cell, 'minecraft:water');
        run(1);
        expect(entity.position.y).toBeGreaterThan(met);
        expect(entity.body.conditions.has('in_water')).toBe(true);
        for (const cell of water) world.setBlock(cell, 'minecraft:air');
        const highest = run(40);

        // Only the drop after the water counts, less the three blocks a body falls for free.
        const falls = world.commits.filter(
            (commit) => commit.target.id === entity.id && commit.intent.cause === 'fall'
        );
        expect(falls.map((commit) => commit.taken)).toEqual([Math.floor(highest - (FLOOR_Y + 1) - 3)]);
    });

    it('costs nothing when the fallDamage game rule is off', () => {
        expect(drop('minecraft:pig', 10, { fallDamage: false }).falls).toEqual([]);
    });
});
