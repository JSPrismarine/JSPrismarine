import { BlockPalette, BlockStateModel } from '@jsprismarine/blocks';
import { describe, expect, it } from 'vitest';

import { definitionOf } from '../../content/ContentOptions';
import { ChunkedWorld } from './chunkedWorld.test-utils';
import type { DataEntity } from './DataEntity';
import type { ItemStart } from './droppedItems';
import { itemViewOf } from './droppedItems';
import { EntityRuntime } from './EntityRuntime';
import type { EntityWorldFacts } from './host';
import { entityFixture, entityFixturePalette, entityFixtureStack, FLOOR_Y } from './testing';

/** The top of the fixture's stone floor, where a stack comes to rest. */
const SURFACE = FLOOR_Y + 1;

/** How far above where it lies an item reports itself, which the built-in definition declares. */
const OFFSET = 0.125;

/** Blocks a stack lies in, on and against that the entity fixture leaves out, by collision box. */
const BLOCKS = {
    'minecraft:fire': false,
    'minecraft:cactus': { origin: [-7, 0, -7], size: [14, 15, 14] },
    'minecraft:smooth_stone_slab': { origin: [-8, 0, -8], size: [16, 8, 16] }
};

const load = () => {
    const base = entityFixtureStack();
    const blocks = Object.entries(BLOCKS).map(([identifier, box]) => {
        const components = { 'minecraft:collision_box': box };
        const file = { format_version: '1.26.20', 'minecraft:block': { description: { identifier }, components } };
        return [identifier, definitionOf('blocks', identifier, file)] as const;
    });
    return { definitions: { ...base, blocks: new Map([...base.blocks, ...blocks]) }, diagnostics: [] };
};

const blockPalette = new BlockPalette([
    ...entityFixturePalette().entries.map(({ identifier, model }) => [identifier, model] as const),
    ...Object.keys(BLOCKS).map((identifier) => [identifier, new BlockStateModel([])] as const)
]);

/** The same world, naming no chunks, in which every stack moves and looks around every tick. */
class UnnamedChunks extends ChunkedWorld {
    public override get world(): EntityWorldFacts {
        const { blocks, ...facts } = super.world;
        const { blockChunkAt: _, ...unnamed } = blocks;
        return { ...facts, blocks: unnamed };
    }
}

const fixtureOf = (world: ChunkedWorld) => ({ ...entityFixture(world, { load, blockPalette }), world });

type Fixture = ReturnType<typeof fixtureOf>;

const drop = ({ runtime }: Fixture, x: number, y: number, z: number, start: Partial<ItemStart> = {}): DataEntity => {
    const stack = { name: 'minecraft:cobblestone', count: 1 };
    const entity = runtime.droppedItems.spawn({ x, y, z }, { stack, ...start });
    if (entity === undefined) throw new Error('the fixture declares no dropped item');
    return entity;
};

/** Runs ticks the way the world does: each inside an open tick of the change log. */
const step = ({ runtime, world }: Fixture, ticks = 1): void => {
    for (let tick = 0; tick < ticks; tick += 1) {
        world.advance();
        runtime.store.beginTick();
        runtime.tick(world.world.level.gameTime());
        runtime.store.sealTick();
    }
};

/** Everything a tick can change of a stack. */
const stateOf = (item: DataEntity) => ({
    id: item.id,
    removed: item.removed,
    position: item.position,
    velocity: item.body.velocity,
    fireTicks: item.body.fireTicks,
    health: item.instance.attributes.get('health')?.current,
    view: itemViewOf(item)
});

describe('a dropped stack lying still', () => {
    it('reads no block while blocks change in other chunks, and still grows older', () => {
        const fixture = fixtureOf(new ChunkedWorld());
        const item = drop(fixture, 4.5, SURFACE, 4.5);
        step(fixture, 3);

        fixture.world.reads = 0;
        for (let tick = 0; tick < 20; tick += 1) {
            fixture.world.setBlock({ x: 40, y: SURFACE + tick, z: 40 }, 'minecraft:stone');
            step(fixture);
        }

        expect(fixture.world.reads).toBe(0);
        expect(itemViewOf(item)).toMatchObject({ age: 23, pickupDelay: 0 });
        expect(item.position).toEqual({ x: 4.5, y: SURFACE + OFFSET, z: 4.5 });
    });

    it('keeps one stack record while only its age changes', () => {
        const fixture = fixtureOf(new ChunkedWorld());
        const item = drop(fixture, 4.5, SURFACE, 4.5, {
            stack: { name: 'minecraft:cobblestone', count: 3, lore: ['old'], enchantments: { 'minecraft:mending': 1 } }
        });
        const { stack } = itemViewOf(item) ?? {};
        step(fixture, 5);
        expect(itemViewOf(item)?.stack).toBe(stack);

        // A stack nothing here wrote down loses what an item on the ground does not keep, once.
        const foreign = { name: 'minecraft:cobblestone', count: 2, keepOnDeath: true };
        item.instance.componentState.write('jsprismarine:item', { stack: foreign, age: 0, pickupDelay: 0 });
        step(fixture);
        expect(itemViewOf(item)).toEqual({
            stack: { name: 'minecraft:cobblestone', count: 2 },
            age: 1,
            pickupDelay: 0
        });
    });

    it('falls on the tick the block under it goes, and rests on what is put there', () => {
        const fixture = fixtureOf(new ChunkedWorld());
        const item = drop(fixture, 4.5, SURFACE, 4.5);
        step(fixture, 3);

        fixture.world.setBlock({ x: 4, y: FLOOR_Y, z: 4 }, 'minecraft:smooth_stone_slab');
        step(fixture);
        expect(item.position.y).toBeLessThan(SURFACE + OFFSET);
        step(fixture, 20);
        expect(item.position.y).toBe(SURFACE - 0.5 + OFFSET);
    });

    it('rises on the tick water reaches it, whether it fills the cell or a block in it', () => {
        const water = { identifier: 'minecraft:water', states: {} };
        const flood = [
            ({ world }: Fixture) => world.setBlock({ x: 4, y: SURFACE, z: 4 }, 'minecraft:water'),
            ({ world }: Fixture) => world.setLiquid({ x: 4, y: SURFACE, z: 4 }, water)
        ];
        for (const fill of flood) {
            const fixture = fixtureOf(new ChunkedWorld());
            const item = drop(fixture, 4.5, SURFACE, 4.5);
            step(fixture, 3);

            fill(fixture);
            step(fixture);
            expect(item.position.y).toBeGreaterThan(SURFACE + OFFSET);

            // Under water it looks around every tick, and floats on until the water goes.
            step(fixture, 3);
            fixture.world.reads = 0;
            step(fixture);
            expect(fixture.world.reads).toBeGreaterThan(0);
        }
    });

    it('moves again when it is pushed or put elsewhere', () => {
        const fixture = fixtureOf(new ChunkedWorld());
        const item = drop(fixture, 4.5, SURFACE, 4.5);
        step(fixture, 3);

        item.body.velocity = { x: 0.1, y: 0, z: 0 };
        step(fixture);
        expect(item.position.x).toBeCloseTo(4.6, 9);

        step(fixture, 20);
        item.position = { x: 4.5, y: SURFACE + 2, z: 4.5 };
        step(fixture);
        expect(item.position.y).toBeLessThan(SURFACE + 2);
    });

    it('looks again when its chunk leaves and comes back, whose writes count from nothing again', () => {
        const fixture = fixtureOf(new ChunkedWorld());
        const at = { x: 4.5, z: 4.5 };
        const item = drop(fixture, at.x, SURFACE, at.z);
        step(fixture, 3);

        fixture.world.setLoaded(at, false);
        step(fixture);
        fixture.world.setBlock({ x: 4, y: FLOOR_Y, z: 4 }, 'minecraft:air');
        step(fixture);
        expect(item.position.y).toBe(SURFACE + OFFSET);

        fixture.world.setLoaded(at, true);
        step(fixture);
        expect(item.position.y).toBeLessThan(SURFACE + OFFSET);
    });

    it('looks again under another content build', () => {
        const world = new ChunkedWorld();
        const { content } = fixtureOf(world);
        let build = content;
        const runtime = new EntityRuntime({ content: () => build, world: world.world, host: world.host });
        const stack = { name: 'minecraft:cobblestone', count: 1 };
        const spawned = runtime.droppedItems.spawn({ x: 4.5, y: SURFACE, z: 4.5 }, { stack });
        expect(spawned).toBeDefined();
        for (let tick = 1; tick <= 3; tick += 1) runtime.tick(tick);
        runtime.invalidateBlockCaches();
        world.reads = 0;
        runtime.tick(4);
        expect(world.reads).toBe(0);

        build = { ...content };
        runtime.tick(5);
        expect(world.reads).toBeGreaterThan(0);
    });

    it('does what a stack that moves and looks around every tick does, whatever happens around it', () => {
        for (const seed of [1, 2, 3]) {
            let state = seed;
            const roll = (bound: number): number => {
                state = (Math.imul(state, 1103515245) + 12345) >>> 0;
                return Math.floor((state / 2 ** 32) * bound);
            };
            const kinds = [
                'minecraft:air',
                'minecraft:stone',
                'minecraft:water',
                'minecraft:lava',
                ...Object.keys(BLOCKS)
            ];
            const fixtures = [new ChunkedWorld(), new UnnamedChunks()].map(fixtureOf);
            const items = fixtures.map((): DataEntity[] => []);
            /** A block within three of the corner four chunks share, which most boxes there cross. */
            const cell = () => ({ x: 13 + roll(6), y: FLOOR_Y + roll(3), z: 13 + roll(6) });
            const place = () => ({ x: 13 + roll(60) / 10, y: SURFACE + roll(30) / 10, z: 13 + roll(60) / 10 });
            const each = (act: (fixture: Fixture, dropped: DataEntity[]) => void) =>
                fixtures.forEach((fixture, index) => act(fixture, items[index]!));

            for (let tick = 0; tick < 600; tick += 1) {
                const [at, to, kind, index] = [cell(), place(), kinds[roll(kinds.length)]!, roll(20)];
                const motion = { x: roll(5) / 20 - 0.1, y: roll(5) / 20 - 0.1, z: roll(5) / 20 - 0.1 };
                const lying = roll(2) === 0;
                switch (roll(40)) {
                    case 0:
                    case 1:
                    case 2:
                        each(({ world }) => world.setBlock(at, kind));
                        break;
                    case 3:
                    case 4:
                        each((fixture, dropped) => {
                            const name = lying ? 'minecraft:cobblestone' : 'minecraft:dirt';
                            const start = { stack: { name, count: 1 + index }, ...(lying ? {} : { motion }) };
                            dropped.push(drop(fixture, to.x, to.y, to.z, start));
                        });
                        break;
                    case 5:
                        each((_, dropped) => {
                            const item = dropped[index];
                            if (item?.removed === undefined && item !== undefined) item.body.velocity = motion;
                        });
                        break;
                    case 6:
                        each((_, dropped) => {
                            const item = dropped[index];
                            if (item?.removed === undefined && item !== undefined) item.position = to;
                        });
                        break;
                    case 7:
                        each((fixture, dropped) => {
                            const item = dropped[index];
                            if (item !== undefined) fixture.runtime.droppedItems.take(item.id, 1);
                        });
                        break;
                    case 8:
                        each(({ world }) => world.setLoaded(at, lying));
                        break;
                    case 9:
                        each(({ world }) =>
                            world.setLiquid(at, lying ? { identifier: 'minecraft:water', states: {} } : undefined)
                        );
                        break;
                    case 10:
                        each(({ world }) => {
                            world.players = lying ? [{ id: 9000, identifier: 'minecraft:player', position: to }] : [];
                        });
                        break;
                    default:
                }
                each((fixture) => step(fixture));

                const [named, unnamed] = items.map((dropped) => dropped.map(stateOf));
                expect(named).toEqual(unnamed);
            }

            const [named, unnamed] = fixtures.map(({ world }) => world);
            expect(named!.given).toEqual(unnamed!.given);
            expect(named!.stackChanges).toEqual(unnamed!.stackChanges);
            expect(named!.burnedAway).toEqual(unnamed!.burnedAway);
            const ends = new Set(items[0]!.map((item) => item.removed));
            for (const end of ['merged', 'picked_up', 'death', undefined]) expect(ends).toContain(end);
        }
    });
});
