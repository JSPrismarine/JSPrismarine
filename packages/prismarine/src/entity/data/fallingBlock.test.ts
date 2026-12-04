import { describe, expect, it } from 'vitest';

import { FLOOR_Y, TestEntityWorld, entityFixture } from './testing';

const FALLING = 'minecraft:falling_block';
const HEAVY = 'test:heavy_block';

/** A falling block whose stone hurts what it lands in, as the overlay writes an anvil's. */
const heavyBlock = {
    components: {
        'minecraft:collision_box': { width: 0.98, height: 0.98 },
        'jsprismarine:falling_block': {
            gravity: 0.04,
            drag: 0.02,
            hurts_entities: { 'minecraft:stone': { per_block: 2, max: 40 } }
        }
    }
};

const fixture = () => entityFixture(new TestEntityWorld(), {}, { [HEAVY]: heavyBlock });

describe('a falling block', () => {
    it("falls by Java's gravity before its drag, 0.04 in the first tick and 0.0792 in the second", () => {
        const { runtime } = fixture();
        const start = FLOOR_Y + 11;
        const block = runtime.spawn(FALLING, { x: 0.5, y: start, z: 0.5 }, { data: { block: 'minecraft:stone' } });
        if (block === undefined) throw new Error('the fixture spawned no falling block');

        runtime.tick(1);
        expect(start - block.position.y).toBeCloseTo(0.04, 12);
        runtime.tick(2);
        expect(start - block.position.y).toBeCloseTo(0.04 + 0.04 * 0.98 + 0.04, 12);
    });

    it('breaks into its item on a torch, which it cannot replace, and leaves the torch', () => {
        const { runtime, world } = fixture();
        const torch = { x: 0, y: FLOOR_Y + 1, z: 0 };
        world.setBlock(torch, 'minecraft:torch');
        runtime.spawn(FALLING, { x: 0.5, y: FLOOR_Y + 4, z: 0.5 }, { data: { block: 'minecraft:stone' } });
        for (let tick = 1; tick <= 40; tick += 1) runtime.tick(tick);

        expect(world.world.blocks.get(torch)?.identifier).toBe('minecraft:torch');
        expect(world.drops.map((drop) => drop.item.identifier)).toEqual(['minecraft:stone']);
    });

    it('hurts what it lands in by 2 for each block fallen past the first', () => {
        const { runtime, world } = fixture();
        const cow = runtime.spawn('minecraft:cow', { x: 0.5, y: FLOOR_Y + 1, z: 0.5 });
        runtime.spawn(HEAVY, { x: 0.5, y: FLOOR_Y + 6, z: 0.5 }, { data: { block: 'minecraft:stone' } });
        for (let tick = 1; tick <= 40; tick += 1) {
            if (cow !== undefined) cow.body.position = { x: 0.5, y: FLOOR_Y + 1, z: 0.5 };
            runtime.tick(tick);
        }

        const blows = world.commits.filter((commit) => commit.target.id === cow?.id);
        expect(blows.map((blow) => [blow.intent.cause, blow.intent.amount])).toEqual([['anvil', 8]]);
    });

    it('lands in the state its spawn data gives it', () => {
        const { runtime, world } = fixture();
        const landing = { x: 0, y: FLOOR_Y + 1, z: 0 };
        runtime.spawn(
            FALLING,
            { x: 0.5, y: FLOOR_Y + 4, z: 0.5 },
            { data: { block: 'minecraft:stone', states: { stone_type: 'granite' } } }
        );
        for (let tick = 1; tick <= 40; tick += 1) runtime.tick(tick);

        expect(world.world.blocks.get(landing)).toMatchObject({
            identifier: 'minecraft:stone',
            states: { stone_type: 'granite' }
        });
    });

    it('tells the host where it came to rest, and not when it breaks into its item', () => {
        const { runtime, world } = fixture();
        const block = runtime.spawn(
            FALLING,
            { x: 0.5, y: FLOOR_Y + 4, z: 0.5 },
            { data: { block: 'minecraft:stone' } }
        );
        world.setBlock({ x: 3, y: FLOOR_Y + 1, z: 0 }, 'minecraft:torch');
        runtime.spawn(FALLING, { x: 3.5, y: FLOOR_Y + 4, z: 0.5 }, { data: { block: 'minecraft:stone' } });
        for (let tick = 1; tick <= 40; tick += 1) runtime.tick(tick);

        expect(world.landings).toEqual([{ id: block?.id, at: { x: 0, y: FLOOR_Y + 1, z: 0 } }]);
    });

    it('breaks into its item where it lands when its spawn data says it cannot stand there', () => {
        const { runtime, world } = fixture();
        const landing = { x: 0, y: FLOOR_Y + 1, z: 0 };
        runtime.spawn(
            FALLING,
            { x: 0.5, y: FLOOR_Y + 4, z: 0.5 },
            { data: { block: 'minecraft:stone', breaks_on_landing: true } }
        );
        for (let tick = 1; tick <= 40; tick += 1) runtime.tick(tick);

        expect(world.world.blocks.get(landing)?.identifier).not.toBe('minecraft:stone');
        expect(world.drops.map((drop) => drop.item.identifier)).toEqual(['minecraft:stone']);
    });

    it('hurts by the damage its spawn data gives it, under the cause it names', () => {
        const { runtime, world } = fixture();
        const cow = runtime.spawn('minecraft:cow', { x: 0.5, y: FLOOR_Y + 1, z: 0.5 });
        runtime.spawn(
            FALLING,
            { x: 0.5, y: FLOOR_Y + 6, z: 0.5 },
            {
                data: {
                    block: 'minecraft:stone',
                    breaks_on_landing: true,
                    hurts: { per_block: 6, max: 40, cause: 'stalactite' }
                }
            }
        );
        for (let tick = 1; tick <= 40; tick += 1) {
            if (cow !== undefined) cow.body.position = { x: 0.5, y: FLOOR_Y + 1, z: 0.5 };
            runtime.tick(tick);
        }

        const blows = world.commits.filter((commit) => commit.target.id === cow?.id);
        expect(blows.map((blow) => [blow.intent.cause, blow.intent.amount])).toEqual([['stalactite', 24]]);
    });
});
