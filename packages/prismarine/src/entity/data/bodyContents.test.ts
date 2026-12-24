import { describe, expect, it } from 'vitest';

import type { ContentBlock, ContentPosition } from '../../content/world/adapter';
import { EntityRuntime } from './EntityRuntime';
import type { EntityWorldFacts } from './host';
import { FLOOR_Y, TestEntityWorld, entityFixture } from './testing';

/** A test world that counts the block reads the runtime makes of it. */
class CountingWorld extends TestEntityWorld {
    public reads = 0;

    public override get world(): EntityWorldFacts {
        const facts = super.world;
        return {
            ...facts,
            blocks: {
                ...facts.blocks,
                get: (at) => {
                    this.reads += 1;
                    return facts.blocks.get(at);
                }
            }
        };
    }
}

/**
 * A counting world whose blocks come in chunks, each with its own block revision, as a live world's
 * do. A chunk that left answers no block.
 */
class ChunkedWorld extends CountingWorld {
    private readonly chunks = new Map<string, { revision: number; getBlockRevision(): number }>();
    private readonly gone = new Set<string>();

    /** Takes the chunk holding a block out of the world, or brings it back as a new object. */
    public setLoaded(at: { readonly x: number; readonly z: number }, loaded: boolean): void {
        const key = this.chunkKey(at);
        this.chunks.delete(key);
        if (loaded) this.gone.delete(key);
        else this.gone.add(key);
        this.setBlock({ x: 900, y: FLOOR_Y, z: 900 }, 'minecraft:stone');
    }

    public override setBlock(at: ContentPosition, identifier: string, states?: ContentBlock['states']): void {
        super.setBlock(at, identifier, states);
        const chunk = this.chunkAt(at);
        if (chunk !== undefined) chunk.revision += 1;
    }

    public override get world(): EntityWorldFacts {
        const facts = super.world;
        return {
            ...facts,
            blocks: {
                ...facts.blocks,
                get: (at) => (this.chunkAt(at) === undefined ? undefined : facts.blocks.get(at)),
                blockChunkAt: (at) => this.chunkAt(at)
            }
        };
    }

    private chunkKey(at: { readonly x: number; readonly z: number }): string {
        return `${at.x >> 4},${at.z >> 4}`;
    }

    private chunkAt(at: { readonly x: number; readonly z: number }) {
        const key = this.chunkKey(at);
        if (this.gone.has(key)) return undefined;
        let chunk = this.chunks.get(key);
        if (chunk === undefined) {
            chunk = { revision: 0, getBlockRevision: () => chunk?.revision ?? 0 };
            this.chunks.set(key, chunk);
        }
        return chunk;
    }
}

/** A pig the size of a horse, whose box overlaps eight cells: two columns each way, two high. */
const PIG = {
    components: {
        'minecraft:health': { value: 10, max: 10 },
        'minecraft:collision_box': { width: 1.4, height: 1.6 },
        'minecraft:physics': {}
    }
};

/** Pigs standing on the floor, which have Java stats and so feel the cold, and nothing to do. */
const standingPigs = <W extends TestEntityWorld>(count: number, world: W, first = { x: 0.5, z: 0.5 }) => {
    const fixture = entityFixture(world, {}, { 'minecraft:pig': PIG });
    const pigs = Array.from({ length: count }, (_, index) => {
        const pig = fixture.runtime.spawn('minecraft:pig', { x: index * 4 + first.x, y: FLOOR_Y + 1, z: first.z });
        if (pig === undefined) throw new Error('the fixture declares minecraft:pig');
        return pig;
    });
    let tick = 0;
    const run = (ticks: number): void => {
        for (let step = 0; step < ticks; step += 1) {
            tick += 1;
            world.advance();
            fixture.runtime.tick(tick);
        }
    };
    return { world, fixture, pigs, run };
};

describe('what a body stands in', () => {
    it('reads no block of its box for the medium, the cold or the cobweb of a body standing still', () => {
        const pigCount = 10;
        const ticks = 20;
        const { world, pigs, run } = standingPigs(pigCount, new CountingWorld());
        run(5);
        const before = pigs.map((pig) => pig.position);

        world.reads = 0;
        run(ticks);

        expect(pigs.map((pig) => pig.position)).toEqual(before);
        expect(world.reads).toBe(0);
    });

    it('starts the cold on the tick powder snow is placed around a body standing still', () => {
        const { world, fixture, pigs, run } = standingPigs(1, new CountingWorld());
        const [pig] = pigs;
        if (pig === undefined) throw new Error('no pig');
        run(5);
        expect(fixture.runtime.frozenTicksOf(pig.id)).toBe(0);

        world.setBlock({ x: 0, y: FLOOR_Y + 1, z: 0 }, 'minecraft:powder_snow');
        run(3);

        expect(fixture.runtime.frozenTicksOf(pig.id)).toBe(3);

        world.setBlock({ x: 0, y: FLOOR_Y + 1, z: 0 }, 'minecraft:air');
        run(1);

        expect(fixture.runtime.frozenTicksOf(pig.id)).toBe(1);
    });

    it('sets in_water on the tick water is placed around a body standing still', () => {
        const { world, pigs, run } = standingPigs(1, new CountingWorld());
        const [pig] = pigs;
        if (pig === undefined) throw new Error('no pig');
        run(5);
        expect(pig.body.conditions.has('in_water')).toBe(false);

        world.setBlock({ x: 0, y: FLOOR_Y + 1, z: 0 }, 'minecraft:water');
        run(1);

        expect(pig.body.conditions.has('in_water')).toBe(true);
    });
});

describe('what a body stands in, in a world whose chunks count their writes', () => {
    const IN_CHUNK = { x: 4.5, z: 4.5 };

    it('keeps its answers while blocks change in other chunks', () => {
        const { world, pigs, run } = standingPigs(2, new ChunkedWorld(), IN_CHUNK);
        run(5);
        const before = pigs.map((pig) => pig.position);

        world.reads = 0;
        for (let tick = 0; tick < 10; tick += 1) {
            world.setBlock({ x: 40, y: FLOOR_Y + 1 + tick, z: 40 }, 'minecraft:stone');
            run(1);
        }

        expect(world.reads).toBe(0);
        expect(pigs.map((pig) => pig.position)).toEqual(before);
    });

    it('feels each block written in its own chunk on the next tick', () => {
        const { world, pigs, run } = standingPigs(1, new ChunkedWorld(), IN_CHUNK);
        const pig = pigs[0]!;
        run(5);

        world.setBlock({ x: 4, y: FLOOR_Y + 1, z: 4 }, 'minecraft:water');
        run(1);
        expect(pig.body.conditions.has('in_water')).toBe(true);
        world.setBlock({ x: 4, y: FLOOR_Y + 1, z: 4 }, 'minecraft:air');
        run(1);
        expect(pig.body.conditions.has('in_water')).toBe(false);

        // The floor goes from under it, one block at a time; the last one lets it fall.
        const under = [3, 4, 5].flatMap((x) => [3, 4, 5].map((z) => ({ x, y: FLOOR_Y, z })));
        for (const at of under) {
            expect(pig.position.y).toBe(FLOOR_Y + 1);
            expect(pig.body.conditions.has('on_ground')).toBe(true);
            world.setBlock(at, 'minecraft:air');
            run(1);
        }
        expect(pig.body.conditions.has('on_ground')).toBe(false);
        run(1);
        expect(pig.position.y).toBeLessThan(FLOOR_Y + 1);
    });

    it('feels a block written on either side of the chunk edge its box is over', () => {
        for (const x of [15, 16]) {
            const { world, pigs, run } = standingPigs(1, new ChunkedWorld(), { x: 16, z: 4.5 });
            run(5);
            world.setBlock({ x, y: FLOOR_Y + 1, z: 4 }, 'minecraft:water');
            run(1);
            expect(pigs[0]!.body.conditions.has('in_water')).toBe(true);
        }
    });

    it('reads a chunk that left and came back, whose writes count from nothing again', () => {
        const { world, pigs, run } = standingPigs(1, new ChunkedWorld(), IN_CHUNK);
        const pig = pigs[0]!;
        run(5);
        world.setLoaded(IN_CHUNK, false);
        run(1);
        world.setBlock({ x: 4, y: FLOOR_Y + 1, z: 4 }, 'minecraft:water');
        run(1);
        expect(pig.body.conditions.has('in_water')).toBe(false);

        world.setLoaded(IN_CHUNK, true);
        run(1);
        expect(pig.body.conditions.has('in_water')).toBe(true);
    });

    it('sets the medium again after the update that set it failed and was undone', () => {
        const world = new ChunkedWorld();
        const { content } = entityFixture(world, {}, { 'minecraft:pig': PIG });
        const reports: string[] = [];
        let fails = false;
        const standOn = (): void => {
            if (fails) throw new Error('the block a body stands on failed');
        };
        const runtime = new EntityRuntime({
            content: () => content,
            world: world.world,
            host: { ...world.host, standOn },
            report: (message) => reports.push(message)
        });
        const pig = runtime.spawn('minecraft:pig', { ...IN_CHUNK, y: FLOOR_Y + 1 });
        if (pig === undefined) throw new Error('the fixture declares minecraft:pig');
        const run = (ticks: number): void => {
            for (let step = 0; step < ticks; step += 1) {
                // Only an update inside a tick of the store is undone when it throws.
                runtime.store.beginTick();
                runtime.tick(runtime.store.tick);
                runtime.store.sealTick();
            }
        };
        run(5);

        world.setBlock({ x: 4, y: FLOOR_Y + 1, z: 4 }, 'minecraft:water');
        fails = true;
        run(1);
        expect(reports).toHaveLength(1);
        expect(pig.body.conditions.has('in_water')).toBe(false);

        fails = false;
        run(1);
        expect(pig.body.conditions.has('in_water')).toBe(true);
    });

    it('asks again whether powder snow holds a body up once the body gains or loses the component for it', () => {
        const world = new ChunkedWorld();
        world.setBlock({ x: 4, y: FLOOR_Y + 1, z: 4 }, 'minecraft:powder_snow');
        const { runtime } = entityFixture(
            world,
            {},
            {
                'minecraft:rabbit': {
                    components: { ...PIG.components, 'minecraft:collision_box': { width: 0.4, height: 0.5 } },
                    component_groups: { light: { 'minecraft:can_stand_on_powder_snow': {} } },
                    events: {
                        gain: { add: { component_groups: ['light'] } },
                        lose: { remove: { component_groups: ['light'] } }
                    }
                }
            }
        );
        const rabbit = runtime.spawn('minecraft:rabbit', { ...IN_CHUNK, y: FLOOR_Y + 2 });
        if (rabbit === undefined) throw new Error('the fixture declares minecraft:rabbit');
        let tick = 0;
        const restsAfter = (event: string): boolean => {
            rabbit.instance.fire(event);
            tick += 1;
            world.advance();
            runtime.tick(tick);
            return rabbit.body.conditions.has('on_ground');
        };

        expect(['gain', 'lose', 'gain'].map(restsAfter)).toEqual([true, false, true]);
    });

    it('reads the blocks again under another content build', () => {
        const world = new ChunkedWorld();
        const { content } = entityFixture(world, {}, { 'minecraft:pig': PIG });
        let build = content;
        const runtime = new EntityRuntime({ content: () => build, world: world.world, host: world.host });
        runtime.spawn('minecraft:pig', { ...IN_CHUNK, y: FLOOR_Y + 1 });
        for (let tick = 1; tick <= 5; tick += 1) runtime.tick(tick);
        runtime.invalidateBlockCaches();
        world.reads = 0;
        runtime.tick(6);
        expect(world.reads).toBe(0);

        build = { ...content };
        runtime.tick(7);
        expect(world.reads).toBeGreaterThan(0);
    });
});
