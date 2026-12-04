import { describe, expect, it, vi } from 'vitest';

import type PlayerSession from '../player/PlayerSession';
import { testEntityServer } from '../testing/entityServer';
import { testWorld } from '../testing/level';
import { stub } from '../testing/stub.test.helper';
import Chunk from './chunk/Chunk';
import { Position } from './Position';
import type { World } from './World';
import { LIGHT_CHUNKS_PER_TICK } from './WorldSystems';

/** A world with one player among 25 lit chunks, each of which the player simulates. */
const litWorld = (): World => {
    const world = testWorld({ server: testEntityServer() });
    const chunks = new Map<number, Chunk>();
    for (let x = -2; x <= 2; x++) {
        for (let z = -2; z <= 2; z++) chunks.set(Chunk.packXZ(x, z), new Chunk(x, z));
    }
    const player = stub<PlayerSession>({
        getViewPosition: () => new Position(8, 64, 8, world),
        getViewDistance: () => 1
    });
    Object.assign(world, { chunks, players: new Map([[1n, player]]) });
    // The light pass takes the chunks into the light model a few a pass, nearest first.
    for (let pass = 0; pass * LIGHT_CHUNKS_PER_TICK < chunks.size; pass++) world.getSystems().prepareLighting();
    world.getSystems().lighting.flush();
    return world;
};

describe('world precipitation', () => {
    it('asks for the entity runtime once a tick, not once for each chunk that rolls', () => {
        const world = litWorld();
        // Every simulated chunk rolls for its precipitation each tick.
        expect(world.randomTickChunks()).toHaveLength(25);
        const runtimeReads = vi.spyOn(world, 'dataEntities');

        world.getLevel().setTicks(1);
        world.getSystems().tick(1);
        expect(runtimeReads).toHaveBeenCalledTimes(1);

        // The fixture's rolls never come up, so no precipitation fires and nothing else asks.
        world.getSystems().tick(1);
        expect(runtimeReads).toHaveBeenCalledTimes(1);

        world.getLevel().setTicks(2);
        world.getSystems().tick(2);
        expect(runtimeReads).toHaveBeenCalledTimes(2);
    });
});
