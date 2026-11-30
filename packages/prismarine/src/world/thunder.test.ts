import { describe, expect, it } from 'vitest';

import type { ContentPosition } from '../content/world/adapter';
import { THUNDER_ODDS, tickThunder } from './thunder';
import type { ThunderWorld } from './thunder';

/** A storm over flat ground at y 64, with the draws a test scripts and what it struck. */
const storm = (draws: number[], overrides: Partial<ThunderWorld> = {}) => {
    const struck: { at: ContentPosition; visualOnly: boolean }[] = [];
    const traps: ContentPosition[] = [];
    const queue = [...draws];
    const world: ThunderWorld = {
        random: {
            nextInt: (bound) => Math.min(bound - 1, Math.floor((queue.shift() ?? 0.5) * bound)),
            nextFloat: () => queue.shift() ?? 0.5
        },
        thundering: () => true,
        minY: () => -64,
        maxY: () => 320,
        motionBlockingY: () => 64,
        lightningRodNear: () => undefined,
        livingUnderSky: () => [],
        isRainingAt: () => true,
        regionalDifficulty: () => 1.5,
        spawnsMobs: () => true,
        isLightningRod: () => false,
        spawnSkeletonTrap: (at) => traps.push(at),
        spawnLightning: (at, visualOnly) => struck.push({ at, visualOnly }),
        ...overrides
    };
    return { world, struck, traps };
};

describe("a storm's lightning", () => {
    it('strikes one tick in 100000, on the top of a random column of the chunk', () => {
        // The strike roll, the column, then the trap roll that misses.
        const { world, struck } = storm([0, 0.25, 0.5, 0.99]);

        expect(tickThunder(world, 2, -1)).toBe(true);
        expect(struck).toEqual([{ at: { x: 36, y: 64, z: -8 }, visualOnly: false }]);

        const missed = storm([1 / THUNDER_ODDS]);
        expect(tickThunder(missed.world, 0, 0)).toBe(false);
        expect(missed.struck).toEqual([]);
    });

    it('strikes nowhere without thunder, or where the rain does not fall', () => {
        const calm = storm([0, 0, 0], { thundering: () => false });
        expect(tickThunder(calm.world, 0, 0)).toBe(false);

        const sheltered = storm([0, 0, 0], { isRainingAt: () => false });
        expect(tickThunder(sheltered.world, 0, 0)).toBe(false);
        expect(sheltered.struck).toEqual([]);
    });

    it('draws the bolt to a living entity under the sky within three blocks of the column', () => {
        const cow = { x: 2, y: 70, z: 1 };
        const boxes: (readonly [ContentPosition, ContentPosition])[] = [];
        const { world, struck } = storm([0, 0, 0, 0, 0.99], {
            livingUnderSky: (min, max) => {
                boxes.push([min, max]);
                return [cow];
            }
        });

        tickThunder(world, 0, 0);

        expect(boxes).toEqual([
            [
                { x: -3, y: 61, z: -3 },
                { x: 4, y: 324, z: 4 }
            ]
        ]);
        expect(struck[0]?.at).toEqual(cow);
    });

    it('draws the bolt to the top of the closest lightning rod in reach, ahead of any entity', () => {
        const rod = { x: 40, y: 80, z: -20 };
        const { world, struck } = storm([0, 0, 0, 0.99], {
            lightningRodNear: () => rod,
            livingUnderSky: () => [{ x: 1, y: 64, z: 1 }]
        });

        tickThunder(world, 0, 0);

        expect(struck[0]?.at).toEqual({ x: 40, y: 81, z: -20 });
    });

    it('makes the strike a skeleton horse trap one roll in a hundred per point of regional difficulty', () => {
        // A trap roll under 1.5 in a hundred.
        const { world, struck, traps } = storm([0, 0, 0, 0.01]);

        tickThunder(world, 0, 0);

        expect(traps).toEqual([{ x: 0, y: 64, z: 0 }]);
        expect(struck).toEqual([{ at: { x: 0, y: 64, z: 0 }, visualOnly: true }]);
    });

    it('springs no trap over a lightning rod, or when mobs do not spawn', () => {
        const rod = storm([0, 0, 0, 0.01], { isLightningRod: (at) => at.y === 63 });
        tickThunder(rod.world, 0, 0);
        expect(rod.traps).toEqual([]);
        expect(rod.struck[0]?.visualOnly).toBe(false);

        const noMobs = storm([0, 0, 0, 0.01], { spawnsMobs: () => false });
        tickThunder(noMobs.world, 0, 0);
        expect(noMobs.traps).toEqual([]);
    });
});

describe('a storm over the entity runtime', () => {
    it("strikes a bolt on the floor's middle, which a living entity under the sky draws", async () => {
        const { entityFixture, FLOOR_Y, TestEntityWorld } = await import('../entity/data/testing');
        // The strike, the column, the pick of the one cow, and a trap roll that misses.
        const world = new TestEntityWorld({ skyLight: true, random: [0, 0, 0, 0, 0.99] });
        world.weather = 'thunder';
        const { runtime } = entityFixture(world, {}, { 'minecraft:lightning_bolt': { components: {} } });
        const cow = runtime.spawn('minecraft:cow', { x: 1.5, y: FLOOR_Y + 1, z: 1.5 });
        if (cow === undefined) throw new Error('the fixture declares no cow');

        expect(runtime.tickThunder(0, 0)).toBe(true);

        const bolt = runtime
            .entities()
            .toArray()
            .find((entity) => entity.identifier === 'minecraft:lightning_bolt');
        expect(bolt?.position).toEqual({ x: 1.5, y: FLOOR_Y + 1, z: 1.5 });
    });
});

describe("a lightning bolt's first tick", () => {
    it('asks the host to set fire on normal near a player, and only to power a rod on easy', async () => {
        const { entityFixture, FLOOR_Y, TestEntityWorld } = await import('../entity/data/testing');
        const bolt = { 'minecraft:lightning_bolt': { components: {} } };
        const at = { x: 0.5, y: FLOOR_Y + 1, z: 0.5 };
        const player = { id: 900, identifier: 'minecraft:player', position: at } as const;

        const normal = new TestEntityWorld({ players: [player] });
        const first = entityFixture(normal, {}, bolt);
        first.runtime.spawn('minecraft:lightning_bolt', at);
        first.runtime.tick(1);
        expect(normal.strikes).toContainEqual({ at: { x: 0, y: FLOOR_Y + 1, z: 0 }, fire: true });

        const easy = new TestEntityWorld({ players: [player], difficulty: 'easy' });
        const calm = entityFixture(easy, {}, bolt);
        calm.runtime.spawn('minecraft:lightning_bolt', at);
        calm.runtime.tick(1);
        expect(easy.strikes).toEqual([{ at: { x: 0, y: FLOOR_Y + 1, z: 0 }, fire: false }]);
    });
});
