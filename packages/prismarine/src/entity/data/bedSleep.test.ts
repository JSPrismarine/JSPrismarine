import { FULL_CUBE_SHAPE } from '@jsprismarine/blocks/geometry';
import { describe, expect, it } from 'vitest';

import type { ContentBlock, ContentPosition } from '../../content/world/adapter';
import { VANILLA_DIMENSION_TYPES } from '../../world/vanillaDimensionTypes';
import type { BedSleepWorld } from './bedSleep';
import { isDarkOutside, standUpPosition, startSleeping, stopSleeping } from './bedSleep';
import type { DataEntity } from './DataEntity';
import { TestEntityWorld, entityFixture } from './testing';

const key = ({ x, y, z }: ContentPosition) => `${x},${y},${z}`;

/** A world of blocks by position, in the Overworld unless told otherwise. */
const worldOf = (
    blocks: Map<string, ContentBlock>,
    attributes = VANILLA_DIMENSION_TYPES['minecraft:overworld'].attributes
) => {
    const destroyed: ContentPosition[] = [];
    const world: BedSleepWorld = {
        blocks: {
            get: (at) => blocks.get(key(at)),
            set: (at, block) => void blocks.set(key(at), block),
            destroy: (at) => {
                destroyed.push(at);
                return blocks.delete(key(at));
            }
        },
        level: { hasFixedTime: false, dayTime: () => 18_000, weather: () => 'clear', attributes }
    };
    return { world, destroyed };
};

/** Collision that fills the cells named. */
const solid = (cells: readonly ContentPosition[]) => ({
    collisionAt: (at: ContentPosition) => (cells.some((cell) => key(cell) === key(at)) ? FULL_CUBE_SHAPE : [])
});

/** An entity to lie down, standing beside where the bed goes. */
const sleeper = (): DataEntity => {
    const fixture = entityFixture(new TestEntityWorld(), {}, { 'test:sleeper': { components: {} } });
    const entity = fixture.runtime.spawn('test:sleeper', { x: 0.5, y: 64, z: 0.5 });
    if (entity === undefined) throw new Error('the fixture declares the sleeper');
    return entity;
};

const HEAD = { x: 0, y: 64, z: 2 };
const bedAt = () =>
    new Map<string, ContentBlock>([
        [
            key(HEAD),
            { identifier: 'minecraft:bed', states: { head_piece_bit: true, occupied_bit: false, direction: 0 } }
        ]
    ]);

describe('isDarkOutside', () => {
    it('is dark at night and in a thunderstorm, and never under a fixed clock', () => {
        const level = (dayTime: number, weather: 'clear' | 'thunder', hasFixedTime = false) => ({
            hasFixedTime,
            dayTime: () => dayTime,
            weather: () => weather
        });
        expect(isDarkOutside(level(6000, 'clear'))).toBe(false);
        expect(isDarkOutside(level(18_000, 'clear'))).toBe(true);
        expect(isDarkOutside(level(6000, 'thunder'))).toBe(true);
        expect(isDarkOutside(level(18_000, 'clear', true))).toBe(false);
    });
});

describe('a body in a bed', () => {
    it('lies on the mattress of the bed it is given, marks it occupied, and keeps it as where it sleeps', () => {
        const blocks = bedAt();
        const { world } = worldOf(blocks);
        const body = sleeper();

        expect(startSleeping(world, body, HEAD)).toBe(true);
        expect(body.body.sleepingPos).toEqual(HEAD);
        expect(body.body.position).toEqual({ x: 0.5, y: 64.6875, z: 2.5 });
        expect(blocks.get(key(HEAD))?.states['occupied_bit']).toBe(true);
        expect(startSleeping(world, sleeper(), { x: 5, y: 64, z: 5 })).toBe(false);
    });

    it('stands up beside the bed facing it, frees the bed, and stands on top of a walled-in bed', () => {
        const blocks = bedAt();
        const { world } = worldOf(blocks);
        const body = sleeper();
        startSleeping(world, body, HEAD);

        expect(stopSleeping(world, solid([]), body)).toEqual({ x: 1.5, y: 64, z: 2.5 });
        expect(body.body.sleepingPos).toBeUndefined();
        expect(body.body.yaw).toBe(90);
        expect(blocks.get(key(HEAD))?.states['occupied_bit']).toBe(false);

        const around = [-1, 0, 1].flatMap((dx) =>
            [-1, 0, 1].map((dz) => ({ x: HEAD.x + dx, y: HEAD.y, z: HEAD.z + dz }))
        );
        expect(standUpPosition(solid(around.filter((cell) => key(cell) !== key(HEAD))), HEAD)).toEqual({
            x: 0.5,
            y: 65.1,
            z: 2.5
        });
    });

    it("breaks a straw bed when its sleeper leaves, as the Overworld's straw bed rule says", () => {
        const blocks = new Map<string, ContentBlock>([
            [key(HEAD), { identifier: 'minecraft:straw_bed', states: { head_piece_bit: true, occupied_bit: false } }]
        ]);
        const { world, destroyed } = worldOf(blocks);
        const body = sleeper();
        startSleeping(world, body, HEAD);

        stopSleeping(world, solid([]), body);
        expect(destroyed).toEqual([HEAD]);
    });
});
