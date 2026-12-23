import { vanillaItemDefinitions } from '@jsprismarine/items';
import { describe, expect, it } from 'vitest';

import type { ContentEntity } from '../../content/world/adapter';
import { DamageCause } from '../DamageCause';
import { LAVA_BURN_TICKS } from '../Environment';
import type { DataEntity } from './DataEntity';
import type { ItemStart } from './droppedItems';
import { itemViewOf } from './droppedItems';
import type { EntityFixture, TestWorldOptions } from './testing';
import { entityFixture, FLOOR_Y, TestEntityWorld } from './testing';

/** The top of the fixture's stone floor, where a stack comes to rest. */
const SURFACE = FLOOR_Y + 1;

/** How far above where it lies an item reports itself, which the built-in definition declares. */
const OFFSET = 0.125;

/** Half the width and the height of the built-in definition's collision box. */
const HALF_WIDTH = 0.125;
const BOX_HEIGHT = 0.25;

const fixtureOf = (options: TestWorldOptions = {}): EntityFixture => entityFixture(new TestEntityWorld(options));

const cobblestone = (count = 1): ItemStart['stack'] => ({ name: 'minecraft:cobblestone', count });

/** Drops a stack lying at a point, with whatever else the test says it starts with. */
const drop = (fixture: EntityFixture, x: number, y: number, z: number, start: Partial<ItemStart> = {}): DataEntity => {
    const entity = fixture.runtime.droppedItems.spawn({ x, y, z }, { stack: cobblestone(), ...start });
    if (entity === undefined) throw new Error('the fixture declares no dropped item');
    return entity;
};

/** Fills one column of cells with a liquid, from `fromY` through `toY`. */
const fillColumn = (
    fixture: EntityFixture,
    x: number,
    z: number,
    fromY: number,
    toY: number,
    identifier: string
): void => {
    for (let y = fromY; y <= toY; y += 1) fixture.world.setBlock({ x, y, z }, identifier);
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

const player = (id: number, x: number, z: number, y = SURFACE): ContentEntity => ({
    id,
    identifier: 'minecraft:player',
    position: { x, y, z }
});

const spectator = (id: number, x: number, z: number): ContentEntity => ({ ...player(id, x, z), spectator: true });

const countOf = (entity: DataEntity): number | undefined => itemViewOf(entity)?.stack.count;

describe('dropped items in the store', () => {
    it('are store entities of the built-in type, reported above where they lie', () => {
        const fixture = fixtureOf();
        const item = drop(fixture, 0.5, SURFACE, 0.5);

        expect(fixture.runtime.byId(item.id)).toBe(item);
        expect(item.identifier).toBe('minecraft:item');
        expect(item.position.y).toBe(SURFACE + OFFSET);
        expect(fixture.runtime.index.itemsWithin(0.5, 0.5, 1)).toEqual([item]);
        // A mob's neighbor search never reads a stack.
        expect(fixture.runtime.near(item.position, 4)).toEqual([]);
    });

    it('refuse an empty stack, and a summon that names no stack', () => {
        const fixture = fixtureOf();

        expect(fixture.runtime.droppedItems.spawn({ x: 0, y: SURFACE, z: 0 }, { stack: cobblestone(0) })).toBe(
            undefined
        );
        expect(fixture.runtime.spawn('minecraft:item', { x: 0, y: SURFACE, z: 0 })).toBe(undefined);
        expect(fixture.runtime.entities().toArray()).toEqual([]);
    });

    describe('movement', () => {
        it('falls the distances BDS made an item fall, tick by tick', () => {
            const fixture = fixtureOf();
            const item = drop(fixture, 0.5, 90, 0.5);
            const steps: number[] = [];

            for (let tick = 0; tick < 4; tick += 1) {
                const before = item.position.y;
                step(fixture);
                steps.push(before - item.position.y);
            }

            [0.04, 0.0792, 0.117616, 0.15526368].forEach((expected, tick) =>
                expect(steps[tick]).toBeCloseTo(expected, 6)
            );
        });

        it('comes to rest on the surface, however far it fell', () => {
            const fixture = fixtureOf();
            const item = drop(fixture, 0.5, 200, 0.5);

            step(fixture, 200);

            expect(item.position.y).toBe(SURFACE + OFFSET);
            expect(item.body.velocity).toEqual({ x: 0, y: 0, z: 0 });
        });

        it('rises first when it leaves with upward speed', () => {
            const fixture = fixtureOf();
            const item = drop(fixture, 0.5, 70, 0.5, { motion: { x: 0, y: 0.2, z: 0 } });

            step(fixture);

            expect(item.position.y).toBeCloseTo(70.125 + 0.16, 6);
        });

        it('slows sideways by 0.98 a tick in the air and 0.588 on the ground', () => {
            const fixture = fixtureOf();
            const flying = drop(fixture, 0.5, 80, 0.5, { motion: { x: 0.1, y: 0, z: 0 } });
            const lying = drop(fixture, 0.5, SURFACE, 4.5, { motion: { x: 0.1, y: 0, z: 0 } });

            step(fixture);

            expect(flying.body.velocity.x).toBeCloseTo(0.098, 6);
            expect(lying.body.velocity.x).toBeCloseTo(0.0588, 6);
            expect(lying.position.x).toBeCloseTo(0.6, 6);
        });

        it('lands on a one-block platform it would cross in a single step', () => {
            const fixture = fixtureOf();
            fixture.world.setBlock({ x: 0, y: SURFACE + 6, z: 0 }, 'minecraft:stone');
            // Feet at 7.5 above the floor, falling two blocks this step, would end below the
            // platform at 6.
            const item = drop(fixture, 0.5, SURFACE + 7.5, 0.5, { motion: { x: 0, y: -1.96, z: 0 } });

            step(fixture);

            expect(item.position.y).toBe(SURFACE + 7 + OFFSET);
            expect(item.body.velocity.y).toBe(0);
        });

        it('stops with its box against a block in its way', () => {
            const fixture = fixtureOf();
            fixture.world.setBlock({ x: 1, y: SURFACE, z: 0 }, 'minecraft:stone');
            const item = drop(fixture, 0.5, SURFACE, 0.5, { motion: { x: 0.6, y: 0, z: 0 } });

            step(fixture);

            expect(item.position.x).toBe(1 - HALF_WIDTH);
            expect(item.body.velocity.x).toBe(0);
        });

        it('keeps its box out of a wall its middle has not reached', () => {
            const fixture = fixtureOf();
            fixture.world.setBlock({ x: 0, y: SURFACE, z: 1 }, 'minecraft:stone');
            // The middle ends at 0.9, short of the wall at 1, but the box's edge would be inside it.
            const item = drop(fixture, 0.5, SURFACE, 0.8, { motion: { x: 0, y: 0, z: 0.1 } });

            step(fixture);

            expect(item.position.z).toBe(1 - HALF_WIDTH);
            expect(item.body.velocity.z).toBe(0);
        });

        it('stops under a ceiling rather than passing up through it', () => {
            const fixture = fixtureOf();
            fixture.world.setBlock({ x: 0, y: SURFACE + 2, z: 0 }, 'minecraft:stone');
            const item = drop(fixture, 0.5, SURFACE + 1.5, 0.5, { motion: { x: 0, y: 0.5, z: 0 } });

            step(fixture);

            expect(item.position.y).toBe(SURFACE + 2 - BOX_HEIGHT + OFFSET);
            expect(item.body.velocity.y).toBe(0);

            step(fixture, 40);

            expect(item.position.y).toBe(SURFACE + OFFSET);
        });

        it('rests on a block under the edge of its box', () => {
            const fixture = fixtureOf();
            fixture.world.setBlock({ x: 0, y: FLOOR_Y, z: 0 }, 'minecraft:air');
            // The middle hangs over the hole; the box's edge reaches the floor at x = 1.
            const item = drop(fixture, 0.95, SURFACE, 0.5);

            step(fixture, 5);

            expect(item.position).toEqual({ x: 0.95, y: SURFACE + OFFSET, z: 0.5 });
        });

        it('floats a stack that is stuck in a waterlogged block instead of pulling it down', () => {
            const fixture = fixtureOf();
            fixture.world.setBlock({ x: 0, y: SURFACE, z: 0 }, 'minecraft:stone');
            fixture.world.setLiquid({ x: 0, y: SURFACE, z: 0 }, { identifier: 'minecraft:water', states: {} });
            const item = drop(fixture, 0.9, SURFACE + 0.3, 0.5);

            step(fixture);

            expect(item.body.velocity.y).toBeGreaterThan(0);
        });

        it('is pushed out of a block it lies in through the nearest open face', () => {
            const fixture = fixtureOf();
            fixture.world.setBlock({ x: 0, y: SURFACE, z: 0 }, 'minecraft:stone');
            const item = drop(fixture, 0.9, SURFACE + 0.3, 0.5);

            step(fixture);

            expect(item.position.x).toBeCloseTo(1.1, 6);
            expect(item.position.z).toBe(0.5);

            step(fixture, 40);

            expect(item.position.x - HALF_WIDTH).toBeGreaterThanOrEqual(1);
            expect(item.position.y).toBe(SURFACE + OFFSET);
        });

        it('waits in the block it lies in when the push would carry it into a chunk that is not loaded', () => {
            const fixture = fixtureOf({ unloadedFromX: 2 });
            fixture.world.setBlock({ x: 0, y: SURFACE, z: 0 }, 'minecraft:stone');
            // Pushed out along z, but carried along x by the speed it keeps, into x = 2.
            const item = drop(fixture, 0.5, SURFACE + 0.3, 0.1, { motion: { x: 2, y: 0, z: 0 } });
            const at = item.position;

            step(fixture);

            expect(item.position).toEqual(at);
            expect(item.body.velocity).toEqual({ x: 2, y: 0, z: 0 });
        });

        it('waits where it is over a chunk that is not loaded, and loads nothing', () => {
            const fixture = fixtureOf({ unloadedFromX: 1 });
            const item = drop(fixture, 0.5, SURFACE + 2, 0.5, { motion: { x: 0.6, y: 0.1, z: 0 } });
            const at = item.position;

            step(fixture, 3);

            expect(item.position).toEqual(at);
            expect(item.body.velocity).toEqual({ x: 0.6, y: 0.1, z: 0 });
        });

        it('falls on past the lowest block, which no chunk holds', () => {
            const fixture = fixtureOf();
            const { minY } = fixture.world.world.level;
            fixture.world.setBlock({ x: 0, y: minY, z: 0 }, 'minecraft:air');
            const item = drop(fixture, 0.5, minY + 0.5, 0.5);

            step(fixture, 10);

            expect(item.position.y).toBeLessThan(minY);
            expect(item.removed).toBe(undefined);
        });

        it('rises through water instead of sinking to the floor', () => {
            const fixture = fixtureOf();
            fillColumn(fixture, 0, 0, SURFACE, SURFACE + 4, 'minecraft:water');
            const item = drop(fixture, 0.5, SURFACE + 0.5, 0.5, { stack: { name: 'minecraft:kelp', count: 1 } });
            const start = item.position.y;

            step(fixture, 240);

            expect(item.position.y).toBeGreaterThan(start);
            expect(item.position.y).toBeGreaterThan(SURFACE + 3);
            expect(item.removed).toBe(undefined);
        });

        it('lifts a stack that has already settled on the floor of a pool', () => {
            const fixture = fixtureOf();
            const item = drop(fixture, 0.5, SURFACE, 0.5);
            step(fixture, 5);
            expect(item.position.y).toBe(SURFACE + OFFSET);
            expect(item.body.velocity).toEqual({ x: 0, y: 0, z: 0 });

            fillColumn(fixture, 0, 0, SURFACE, SURFACE + 3, 'minecraft:water');
            const settled = item.position.y;
            step(fixture, 240);

            expect(item.position.y).toBeGreaterThan(settled);
        });

        it('takes one Java water tick from rest: rise 0.0005, then keep 0.98 of that speed', () => {
            const fixture = fixtureOf();
            fillColumn(fixture, 0, 0, SURFACE, SURFACE + 4, 'minecraft:water');
            const item = drop(fixture, 0.5, SURFACE + 0.5, 0.5);
            const start = item.position.y;

            step(fixture);

            expect(item.position.y).toBeCloseTo(start + Math.fround(0.0005), 9);
            expect(item.body.velocity.y).toBeCloseTo(Math.fround(0.0005) * 0.98, 9);
        });

        it('keeps 0.99 of sideways speed in water and 0.95 in lava before the 0.98 air drag', () => {
            const fixture = entityFixture(new TestEntityWorld(), { itemDefinitions: vanillaItemDefinitions() });
            fillColumn(fixture, 0, 0, SURFACE, SURFACE + 4, 'minecraft:water');
            fillColumn(fixture, 4, 0, SURFACE, SURFACE + 4, 'minecraft:lava');
            const water = drop(fixture, 0.5, SURFACE + 0.5, 0.5, { motion: { x: 0.1, y: 0, z: 0 } });
            const lava = drop(fixture, 4.5, SURFACE + 0.5, 0.5, {
                stack: { name: 'minecraft:netherite_ingot', count: 1 },
                motion: { x: 0.1, y: 0, z: 0 }
            });

            step(fixture);

            expect(water.body.velocity.x).toBeCloseTo(0.1 * Math.fround(0.99) * 0.98, 9);
            expect(lava.body.velocity.x).toBeCloseTo(0.1 * Math.fround(0.95) * 0.98, 9);
        });

        it('adds the water lift only while upward speed is below 0.06', () => {
            const fixture = fixtureOf();
            fillColumn(fixture, 0, 0, SURFACE, SURFACE + 4, 'minecraft:water');
            fillColumn(fixture, 4, 0, SURFACE, SURFACE + 4, 'minecraft:water');
            const slow = drop(fixture, 0.5, SURFACE + 0.5, 0.5, { motion: { x: 0, y: 0.05, z: 0 } });
            const capped = drop(fixture, 4.5, SURFACE + 0.5, 0.5, { motion: { x: 0, y: Math.fround(0.06), z: 0 } });

            step(fixture);

            expect(slow.body.velocity.y).toBeCloseTo((0.05 + Math.fround(0.0005)) * 0.98, 9);
            expect(capped.body.velocity.y).toBeCloseTo(Math.fround(0.06) * 0.98, 9);
        });

        it('falls when water covers no more than the float height of 0.1', () => {
            const fixture = fixtureOf();
            fixture.world.setBlock({ x: 0, y: SURFACE, z: 0 }, 'minecraft:water');
            // Source water with air above is 8/9 tall. Feet 0.05 under that surface leave a
            // fluid height of 0.05, which Java's FLOAT_HEIGHT check does not float.
            const shallow = drop(fixture, 0.5, SURFACE + 8 / 9 - 0.05, 0.5);
            fillColumn(fixture, 4, 0, SURFACE, SURFACE + 4, 'minecraft:water');
            // 0.15 is above FLOAT_HEIGHT 0.1 and below the item's eye height 0.2125.
            const between = drop(fixture, 4.5, SURFACE + 8 / 9 - 0.15, 0.5);
            const deep = drop(fixture, 8.5, SURFACE + 0.5, 0.5);
            fillColumn(fixture, 8, 0, SURFACE, SURFACE + 4, 'minecraft:water');

            step(fixture);

            expect(shallow.body.velocity.y).toBeLessThan(0);
            expect(between.body.velocity.y).toBeGreaterThan(0);
            expect(deep.body.velocity.y).toBeGreaterThan(0);
        });

        it('does not treat source water above flowing water as a full cell', () => {
            const fixture = fixtureOf();
            // Flowing water of amount 1 is 1/9 tall. Source water above is a different Java fluid
            // type, so the cell below stays 1/9. Feet 0.05 into that film leave height 0.061.
            fixture.world.setBlock({ x: 0, y: SURFACE, z: 0 }, 'minecraft:flowing_water', { liquid_depth: 7 });
            fixture.world.setBlock({ x: 0, y: SURFACE + 1, z: 0 }, 'minecraft:water');
            const item = drop(fixture, 0.5, SURFACE + 1 / 9 - 0.05, 0.5);

            step(fixture);

            expect(item.body.velocity.y).toBeLessThan(0);
        });

        it('still falls through air, and a fire-resistant stack rises in lava', () => {
            const fixture = entityFixture(new TestEntityWorld(), { itemDefinitions: vanillaItemDefinitions() });
            const falling = drop(fixture, 0.5, 90, 0.5);
            fillColumn(fixture, 4, 0, SURFACE, SURFACE + 4, 'minecraft:lava');
            const netherite = drop(fixture, 4.5, SURFACE + 0.5, 0.5, {
                stack: { name: 'minecraft:netherite_ingot', count: 1 }
            });
            const lavaStart = netherite.position.y;

            const airStart = falling.position.y;
            step(fixture);

            expect(falling.position.y).toBeLessThan(airStart);

            step(fixture, 239);

            expect(netherite.removed).toBe(undefined);
            expect(netherite.position.y).toBeGreaterThan(lavaStart);
        });

        it('writes nothing about where it is once it has settled', () => {
            const fixture = fixtureOf();
            const item = drop(fixture, 0.5, SURFACE + 0.5, 0.5);
            step(fixture, 30);

            fixture.runtime.store.beginTick();
            fixture.runtime.tick(31);
            const sealed = fixture.runtime.store.sealTick();

            const fields = (sealed?.entries ?? []).flatMap((entry) =>
                entry.kind === 'field' && entry.field === 'entity' && entry.address.entity === BigInt(item.id)
                    ? [entry.address.field]
                    : []
            );
            expect(fields).toEqual(['component:jsprismarine:item']);
        });
    });

    describe('merging', () => {
        it('draws a neighboring stack of the same thing into the older one', () => {
            const fixture = fixtureOf();
            const first = drop(fixture, 0.5, SURFACE, 0.5);
            const second = drop(fixture, 0.6, SURFACE, 0.5);

            step(fixture);

            expect(countOf(first)).toBe(2);
            expect(second.removed).toBe('merged');
            expect(fixture.world.stackChanges).toEqual([{ itemId: first.id, count: 2 }]);
        });

        it('never sees again a stack it drew in earlier in the same tick', () => {
            const fixture = fixtureOf();
            const first = drop(fixture, 0.5, SURFACE, 0.5);
            const second = drop(fixture, 0.6, SURFACE, 0.5);
            const third = drop(fixture, 0.7, SURFACE, 0.5);

            step(fixture);

            expect(countOf(first)).toBe(3);
            expect([second.removed, third.removed]).toEqual(['merged', 'merged']);
            expect(fixture.runtime.index.itemsWithin(0.5, 0.5, 1)).toEqual([first]);
        });

        it('draws in a stack that slid next to it earlier in the same tick', () => {
            const fixture = fixtureOf();
            const first = drop(fixture, 0.5, SURFACE, 0.5);
            const second = drop(fixture, 5.5, SURFACE, 0.5);
            second.position = { x: 0.7, y: SURFACE + OFFSET, z: 0.5 };

            step(fixture);

            expect(countOf(first)).toBe(2);
            expect(second.removed).toBe('merged');
        });

        it('leaves a stack with other data, such as a name, beside a plain one', () => {
            const fixture = fixtureOf();
            const plain = drop(fixture, 0.5, SURFACE, 0.5);
            const named = drop(fixture, 0.6, SURFACE, 0.5, { stack: { ...cobblestone(), customName: 'Keep' } });

            step(fixture);

            expect([plain.removed, named.removed]).toEqual([undefined, undefined]);
            expect(itemViewOf(named)?.stack.customName).toBe('Keep');
        });

        it('keeps the longer pickup delay and the younger age of the two it merges', () => {
            const fixture = fixtureOf({ players: [player(7, 0.5, 0.5)] });
            const old = drop(fixture, 0.5, SURFACE, 0.5, { pickupDelay: 0, age: 5000 });
            drop(fixture, 0.6, SURFACE, 0.5, { pickupDelay: 40 });

            step(fixture);

            expect(itemViewOf(old)).toMatchObject({ pickupDelay: 40, age: 0 });
            expect(fixture.world.given).toEqual([]);
        });

        it("draws in a stack whose box meets its own grown by the merge range sideways, as Java's does", () => {
            const fixture = fixtureOf();
            // 0.7 apart along both x and z: a box width and the range is 0.75 along each.
            const first = drop(fixture, 0.5, SURFACE, 0.5);
            const corner = drop(fixture, 1.2, SURFACE, 1.2);

            step(fixture);

            expect(countOf(first)).toBe(2);
            expect(corner.removed).toBe('merged');
        });

        it('leaves a stack a box width and the range away along x or z', () => {
            const fixture = fixtureOf();
            const reach = HALF_WIDTH * 2 + 0.5;
            const first = drop(fixture, 0.5, SURFACE, 0.5);
            const east = drop(fixture, 0.5 + reach, SURFACE, 0.5);
            const south = drop(fixture, 0.5, SURFACE, 0.5 + reach);

            step(fixture);

            expect([first, east, south].map((entity) => entity.removed)).toEqual([undefined, undefined, undefined]);
        });

        it('leaves a different item, a stack beyond the merge box, and two that will not both fit', () => {
            const fixture = fixtureOf();
            const stone = drop(fixture, 0.5, SURFACE, 0.5);
            const dirt = drop(fixture, 0.55, SURFACE, 0.5, { stack: { name: 'minecraft:dirt', count: 1 } });
            const far = drop(fixture, 1.5, SURFACE, 0.5);
            const big = drop(fixture, 0.5, SURFACE, 8.5, { stack: cobblestone(60) });
            const rest = drop(fixture, 0.55, SURFACE, 8.5, { stack: cobblestone(10) });

            step(fixture);

            expect([stone, dirt, far, big, rest].map((entity) => entity.removed)).toEqual([
                undefined,
                undefined,
                undefined,
                undefined,
                undefined
            ]);
            expect([countOf(big), countOf(rest)]).toEqual([60, 10]);
        });
    });

    describe('pickup', () => {
        it('leaves a stack where it lies while only a spectator is in reach', () => {
            const fixture = fixtureOf({ players: [spectator(7, 0.5, 0.5)] });
            const item = drop(fixture, 0.5, SURFACE, 0.5);

            step(fixture, 20);

            expect(fixture.world.given).toEqual([]);
            expect(item.removed).toBeUndefined();
        });

        it('passes over a spectator for the next player in reach', () => {
            const fixture = fixtureOf({ players: [spectator(7, 0.5, 0.5), player(8, 0.5, 0.5)] });
            const item = drop(fixture, 0.5, SURFACE, 0.5);

            step(fixture, 20);

            expect(fixture.world.given).toEqual([
                { playerId: 8, itemId: item.id, item: { identifier: 'minecraft:cobblestone', count: 1 } }
            ]);
            expect(item.removed).toBe('picked_up');
        });

        it('waits out the pickup delay, then goes to a player standing on it and leaves the world', () => {
            const fixture = fixtureOf({ players: [player(7, 0.5, 0.5)] });
            const item = drop(fixture, 0.5, SURFACE, 0.5);

            step(fixture, 9);
            expect(fixture.world.given).toEqual([]);
            expect(itemViewOf(item)?.pickupDelay).toBe(1);

            step(fixture);
            expect(fixture.world.given).toEqual([
                { playerId: 7, itemId: item.id, item: { identifier: 'minecraft:cobblestone', count: 1 } }
            ]);
            expect(item.removed).toBe('picked_up');
        });

        it('waits forty ticks for a stack a player threw', () => {
            const fixture = fixtureOf({ players: [player(7, 0.5, 0.5)] });
            drop(fixture, 0.5, SURFACE, 0.5, { pickupDelay: 40 });

            step(fixture, 39);
            expect(fixture.world.given).toHaveLength(0);
            step(fixture);
            expect(fixture.world.given).toHaveLength(1);
        });

        it('is taken once, however many ticks run afterwards', () => {
            const fixture = fixtureOf({ players: [player(7, 0.5, 0.5)] });
            drop(fixture, 0.5, SURFACE, 0.5);

            step(fixture, 60);

            expect(fixture.world.given).toHaveLength(1);
        });

        it('stays put when everyone is out of reach, measured to the body', () => {
            const fixture = fixtureOf({ players: [player(7, 4, 4), player(8, 0.5, 0.5, SURFACE + 3.4)] });
            const item = drop(fixture, 0.5, SURFACE, 0.5);

            step(fixture, 40);

            expect(fixture.world.given).toEqual([]);
            expect(item.removed).toBe(undefined);
        });

        it('takes a stack merged this tick together with what it absorbed', () => {
            const fixture = fixtureOf({ players: [player(7, 1, 0.5)] });
            const older = drop(fixture, 0.9, SURFACE, 0.5, { pickupDelay: 0 });
            const higher = drop(fixture, 1.1, SURFACE, 0.5, { pickupDelay: 0 });

            step(fixture);

            expect(higher.removed).toBe('merged');
            expect(older.removed).toBe('picked_up');
            expect(fixture.world.given.map((given) => given.item.count)).toEqual([2]);
        });

        it('leaves a stack where it is for a full inventory, and what did not fit for a partial one', () => {
            const fixture = fixtureOf({ players: [player(7, 0.5, 0.5)] });
            fixture.world.room.set(7, 0);
            const item = drop(fixture, 0.5, SURFACE, 0.5, { stack: cobblestone(5), pickupDelay: 0 });

            step(fixture);
            expect(countOf(item)).toBe(5);

            fixture.world.room.set(7, 2);
            step(fixture);
            expect(countOf(item)).toBe(3);
            expect(fixture.world.stackChanges).toEqual([{ itemId: item.id, count: 3 }]);
        });

        it('goes to the next player in reach when the first has no room', () => {
            const fixture = fixtureOf({ players: [player(7, 0.5, 0.5), player(8, 0.5, 0.5)] });
            fixture.world.room.set(7, 0);
            const item = drop(fixture, 0.5, SURFACE, 0.5, { pickupDelay: 0 });

            step(fixture);

            expect(fixture.world.given.map((given) => given.playerId)).toEqual([8]);
            expect(item.removed).toBe('picked_up');
        });

        it('gives a mob what it takes and leaves the rest lying there', () => {
            const fixture = fixtureOf();
            const item = drop(fixture, 0.5, SURFACE, 0.5, { stack: cobblestone(5) });

            expect(fixture.runtime.droppedItems.take(item.id, 2)).toEqual(cobblestone(2));
            expect(countOf(item)).toBe(3);
            expect(fixture.runtime.droppedItems.take(item.id)).toEqual(cobblestone(3));
            expect(item.removed).toBe('picked_up');
            expect(fixture.runtime.droppedItems.take(item.id)).toBe(undefined);
        });
    });

    describe('leaving the world', () => {
        it('despawns after five minutes on the ground', () => {
            const fixture = fixtureOf();
            const item = drop(fixture, 0.5, SURFACE, 0.5, { age: 5998 });

            step(fixture);
            expect(item.removed).toBe(undefined);
            step(fixture);
            expect(item.removed).toBe('despawn');
        });

        it('is discarded once it falls past the void', () => {
            const fixture = fixtureOf();
            for (let y = -140; y <= FLOOR_Y; y += 1) fixture.world.setBlock({ x: 0, y, z: 0 }, 'minecraft:air');
            const item = drop(fixture, 0.5, -127.5, 0.5);

            step(fixture, 20);

            expect(item.removed).toBe('fell_out_of_world');
        });

        it('burns away in lava and survives it as netherite', () => {
            // Every vanilla item, so netherite's `minecraft:fire_resistant` is there to read.
            const fixture = entityFixture(new TestEntityWorld(), { itemDefinitions: vanillaItemDefinitions() });
            fixture.world.setBlock({ x: 0, y: SURFACE, z: 0 }, 'minecraft:lava');
            const stone = drop(fixture, 0.5, SURFACE, 0.5);
            fixture.world.setBlock({ x: 4, y: SURFACE, z: 0 }, 'minecraft:lava');
            const netherite = drop(fixture, 4.5, SURFACE, 0.5, {
                stack: { name: 'minecraft:netherite_ingot', count: 1 }
            });

            step(fixture, 30);

            expect(stone.removed).toBe('death');
            expect(netherite.removed).toBe(undefined);
            // One hiss, as the lava takes the stone, and none for the netherite it cannot burn.
            expect(fixture.world.burnedAway).toEqual([stone.id]);
        });

        it('catches fire in lava, which clients draw on it, unless it resists fire', () => {
            const fixture = entityFixture(new TestEntityWorld(), { itemDefinitions: vanillaItemDefinitions() });
            fixture.world.setBlock({ x: 0, y: SURFACE, z: 0 }, 'minecraft:lava');
            const stone = drop(fixture, 0.5, SURFACE, 0.5);
            fixture.world.setBlock({ x: 4, y: SURFACE, z: 0 }, 'minecraft:lava');
            const netherite = drop(fixture, 4.5, SURFACE, 0.5, {
                stack: { name: 'minecraft:netherite_ingot', count: 1 }
            });

            step(fixture);

            expect(stone.body.fireTicks).toBe(LAVA_BURN_TICKS);
            expect(netherite.body.fireTicks).toBe(0);
        });

        it('keeps burning out of the fire until water puts it out', () => {
            const fixture = fixtureOf();
            const item = drop(fixture, 0.5, SURFACE, 0.5);
            item.body.fireTicks = 40;

            step(fixture, 5);
            expect(item.body.fireTicks).toBe(35);

            fixture.world.setBlock({ x: 0, y: SURFACE, z: 0 }, 'minecraft:water');
            step(fixture);
            expect(item.body.fireTicks).toBe(0);
        });

        it('burns away in fire without a hiss', () => {
            const fixture = fixtureOf();
            fixture.world.setBlock({ x: 0, y: SURFACE, z: 0 }, 'minecraft:fire');
            const item = drop(fixture, 0.5, SURFACE, 0.5);

            step(fixture, 200);

            expect(item.removed).toBe('death');
            expect(fixture.world.burnedAway).toEqual([]);
        });

        it('is pricked to nothing against a cactus', () => {
            const fixture = fixtureOf();
            fixture.world.setBlock({ x: 1, y: SURFACE, z: 0 }, 'minecraft:cactus');
            const item = drop(fixture, 0.874, SURFACE, 0.5);

            step(fixture, 60);

            expect(item.removed).toBe('death');
        });

        it('is destroyed by a blast, except a nether star', () => {
            const fixture = entityFixture(new TestEntityWorld(), { itemDefinitions: vanillaItemDefinitions() });
            const stone = drop(fixture, 0.5, SURFACE, 0.5);
            const star = drop(fixture, 4.5, SURFACE, 0.5, { stack: { name: 'minecraft:nether_star', count: 1 } });

            expect(fixture.runtime.droppedItems.hurt(stone, 6, DamageCause.Explosion)).toBe(true);
            expect(fixture.runtime.droppedItems.hurt(star, 6, DamageCause.Explosion)).toBe(false);
            expect([stone.removed, star.removed]).toEqual(['death', undefined]);
        });

        it("takes its damage through the store's pipeline, which turns a runtime blast aside from a nether star", () => {
            const fixture = entityFixture(new TestEntityWorld(), { itemDefinitions: vanillaItemDefinitions() });
            const stone = drop(fixture, 0.5, SURFACE, 0.5);
            const star = drop(fixture, 4.5, SURFACE, 0.5, { stack: { name: 'minecraft:nether_star', count: 1 } });
            const blast = (target: number) =>
                fixture.runtime.damage({
                    target,
                    cause: 'entity_explosion',
                    amount: 6,
                    source: { route: 'explosion', feedback: false }
                });

            fixture.runtime.droppedItems.hurt(stone, 1, DamageCause.Fire);
            const vetoed = blast(star.id);

            expect(fixture.runtime.damagePipeline.runsByRoute().get('item')).toBe(1);
            expect(vetoed).toMatchObject({ committed: false, rejectedBy: 'damage_resistant' });
            expect(star.removed).toBe(undefined);
            expect(blast(stone.id)).toMatchObject({ committed: true, died: true });
            expect(stone.removed).toBe('death');
        });
    });

    it('undoes an update that throws and skips the stack for the rest of the tick', () => {
        const fixture = fixtureOf({ players: [player(7, 0.5, 0.5)] });
        const item = drop(fixture, 0.5, SURFACE + 2, 0.5, { pickupDelay: 0 });
        drop(fixture, 0.6, SURFACE + 2, 0.5, { pickupDelay: 0 });
        fixture.world.onGive = () => {
            throw new Error('the inventory is gone');
        };

        step(fixture);

        // Moved, merged and then threw in its pickup: the whole update is undone.
        expect(item.position.y).toBe(SURFACE + 2 + OFFSET);
        expect(countOf(item)).toBe(1);
        expect(itemViewOf(item)?.age).toBe(0);
        expect(fixture.runtime.entities().toArray()).toHaveLength(2);
        expect(fixture.runtime.store.counts().reverted).toBe(1);
        expect(fixture.reports.some((report) => report.includes('the inventory is gone'))).toBe(true);
    });
});
