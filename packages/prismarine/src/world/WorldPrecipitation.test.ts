import { describe, expect, it, vi } from 'vitest';

import { definitionOf } from '../content/ContentOptions';
import type PlayerSession from '../player/PlayerSession';
import type Server from '../Server';
import { inertEntityRuntime, testContent, testEntityServer } from '../testing/entityServer';
import { testWorld } from '../testing/level';
import { stub } from '../testing/stub.test.helper';
import Chunk from './chunk/Chunk';
import { ChunkBiomes } from './chunk/ChunkBiomes';
import { Dimensions } from './DimensionType';
import { Position } from './Position';
import type { World } from './World';
import { LIGHT_CHUNKS_PER_TICK } from './WorldSystems';

/** A world with one player among 25 lit chunks, each of which the player simulates. */
const litWorld = (server: Server = testEntityServer()): World => {
    const world = testWorld({ server });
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

    it('looks at the columns of a chunk while one of its biomes can freeze, and of every chunk in the rain', () => {
        const looks = new Set<string>();
        let weather = 'clear';
        const entityRuntime = inertEntityRuntime();
        const facts = entityRuntime.runtime.world;
        Object.assign(facts.level, { weather: () => weather });
        Object.assign(facts.random, { nextInt: () => 0 });
        Object.assign(facts.blocks, {
            motionBlockingY: (x: number, z: number) => {
                looks.add(`${x >> 4},${z >> 4}`);
                return 64;
            }
        });
        const content = testContent();
        const worldgen = new Map([
            ['biome/minecraft:plains', definitionOf('worldgen', 'minecraft:plains', { temperature: 0.8 })],
            ['biome/minecraft:snowy_plains', definitionOf('worldgen', 'minecraft:snowy_plains', { temperature: 0 })]
        ]);
        const world = litWorld(
            testEntityServer({
                entityRuntime,
                content: { ...content, definitions: { ...content.definitions, worldgen } }
            })
        );
        const looksInTick = (tick: number): string[] => {
            looks.clear();
            world.getLevel().setTicks(tick);
            world.getSystems().tick(tick);
            return [...looks];
        };
        const chunk = world.getLoadedChunk(1, 2);

        expect(looksInTick(1)).toEqual([]);
        // `minecraft:ice_plains` as the client numbers it, in one block high above the ground.
        chunk?.setBiome(19, 250, 37, 12);
        expect(looksInTick(2)).toEqual(['1,2']);
        chunk?.setBiomes(new ChunkBiomes(Dimensions.Overworld));
        expect(looksInTick(3)).toEqual([]);
        weather = 'rain';
        expect(looksInTick(4)).toHaveLength(25);
    });
});
