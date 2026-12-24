import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { behaviorFor, vanillaBlockPalette } from '@jsprismarine/blocks';
import { Vector3 } from '@jsprismarine/math';
import type { Logger } from '@jsprismarine/logger';
import { Difficulty, Gametype } from '@jsprismarine/minecraft';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import type { RandomTickSectionOrigin } from './WorldSystems';
import { Block } from '../block/Block';
import { BlockState } from '../block/state/BlockState';
import { definitionOf } from '../content/ContentOptions';
import { buildServerContent } from '../content/ServerContent';
import type { ServerContent } from '../content/ServerContent';
import { fixtureContentOptions, fixtureDefinitions } from '../content/testing';
import { serverWorldSource } from '../content/world/serverSource';
import type { Config } from '../config/Config';
import type ClientConnection from '../network/ClientConnection';
import type PlayerSession from '../player/PlayerSession';
import type Server from '../Server';
import { stub, stubOf } from '../testing/stub.test.helper';
import Chunk from './chunk/Chunk';
import { worldBlockEntities } from './contentAdapter';
import { createEngineWorld } from './EngineWorld';
import type { Generator } from './Generator';
import BaseProvider from './providers/BaseProvider';
import { World } from './World';
import { Position } from './Position';
import { DimensionTravel } from './portal/DimensionTravel';
import type { SystemBlock } from './WorldSystems';
import { contentBlockTickHandlers } from './blockTicks';
import { inertEntityRuntime, testContent } from '../testing/entityServer';
import { TEST_OVERWORLD_STEM, fakeLevel } from '../testing/level';

/**
 * The engine systems, driven by a real world tick.
 *
 * Everything here goes through {@link World.update}: the scheduled tick lists, the engine
 * that drains them, and the chunks it writes into. The parts of the server a world needs
 * before it will exist at all - the config, the logger, the block registry and the chunk
 * provider - are stood in for, and nothing else is.
 */

/** The top of the stone floor every circuit in this file stands on. */
const GROUND = 63;

const idOf = (block: SystemBlock): number => {
    const runtimeId = BlockRuntimeIds.tryGetByState(block.name, block.states);
    if (runtimeId === null) throw new Error(`no such block state ${block.name}`);
    return runtimeId;
};

const named = (name: string, states: SystemBlock['states'] = {}): SystemBlock => ({ name, states });

const STONE = named('minecraft:stone');
const WATER = named('minecraft:water', { liquid_depth: 0 });
/** A chunk of stone up to {@link GROUND} and air above it. */
const flatChunk = (x: number, z: number): Chunk => {
    const chunk = new Chunk(x, z);
    for (let bx = 0; bx < 16; bx++) {
        for (let bz = 0; bz < 16; bz++) chunk.fillColumn(bx, bz, -64, GROUND, idOf(STONE));
    }
    return chunk;
};

const testServer = (content: ServerContent = testContent(), random: () => number = Math.random): Server => {
    const server: Server = stub<Server>({
        getRandom: () => random,
        getLogger: () =>
            stub<Logger>({
                info: () => {},
                warn: () => {},
                error: () => {},
                debug: () => {},
                verbose: () => {}
            }),
        getConfig: () =>
            stub<Config>({
                getDifficulty: () => Difficulty.NORMAL,
                getEntityTrackingInterval: () => 20
            }),
        // The fixture has no world behavior for water unless the fluid test asks for it.
        getContent: () => content,
        getEntityRuntime: () => inertEntityRuntime(),
        // The tick asks every world for its portal contacts; nothing here stands in one.
        getDimensionTravel: () => new DimensionTravel(server)
    });
    return server;
};

/** Builds the liquid behavior definitions against the world this test creates. */
const fluidContentFor = (world: () => World | undefined): ServerContent => {
    let built: ServerContent | undefined;
    const fixture = fixtureDefinitions();
    const definitions = { ...fixture, blocks: new Map(fixture.blocks) };

    for (const identifier of ['minecraft:water', 'minecraft:flowing_water']) {
        definitions.blocks.set(
            identifier,
            definitionOf('blocks', identifier, {
                format_version: '1.26.20',
                'minecraft:block': {
                    description: { identifier },
                    components: { 'jsprismarine:behavior': behaviorFor(identifier) }
                }
            })
        );
    }

    built = buildServerContent(
        fixtureContentOptions({
            load: () => ({ definitions, diagnostics: [] }),
            blockPalette: vanillaBlockPalette(),
            world: serverWorldSource({
                worldFor: () => world(),
                content: () => {
                    if (built === undefined) throw new Error('fluid content was read before it finished building');
                    return built;
                },
                seed: 0n,
                difficulty: () => Difficulty.NORMAL
            })
        })
    );

    return built;
};

/** The numbers a chunk stores for the biomes {@link biomeContent} describes. */
const BIOME_IDS = { plains: 1, desert: 2, snowyPlains: 12 } as const;

/**
 * Content whose worldgen registry holds a plains, a desert and a snowy plains: the weather each
 * declares, and nothing else, which is all `isRainingAt` reads of a biome.
 */
const biomeContent = (): ServerContent => {
    const biome = (temperature: number, hasPrecipitation: boolean) => ({
        temperature,
        has_precipitation: hasPrecipitation
    });
    const fixture = fixtureDefinitions();
    return buildServerContent(
        fixtureContentOptions({
            load: () => ({
                definitions: {
                    ...fixture,
                    worldgen: new Map([
                        ['biome/minecraft:plains', definitionOf('worldgen', 'minecraft:plains', biome(0.8, true))],
                        ['biome/minecraft:desert', definitionOf('worldgen', 'minecraft:desert', biome(2, false))],
                        [
                            'biome/minecraft:snowy_plains',
                            definitionOf('worldgen', 'minecraft:snowy_plains', biome(0, true))
                        ]
                    ])
                },
                diagnostics: []
            })
        })
    );
};

/** Sets the random tick speed on the level behind a world. */
const setRandomTickSpeed = (world: World, blocksPerSubChunk: number): void => {
    world.getGameRuleManager().setGameRule('randomTickSpeed', blocksPerSubChunk, true);
};

/** A world with nine flat chunks around the origin already in memory. */
const flatWorld = async (
    randomTickHandlers?: Record<string, (at: { x: number; y: number; z: number }) => void>,
    buildContent?: (world: () => World | undefined) => ServerContent,
    random: () => number = Math.random
) => {
    let world: World | undefined;
    const content = buildContent?.(() => world) ?? testContent();

    const server = testServer(content, random);
    world = new World({
        name: 'engine-systems-test',
        path: path.join(os.tmpdir(), 'engine-systems-test'),
        server,
        level: fakeLevel({
            server,
            provider: stubOf(BaseProvider, { readChunk: async (_dimension, x, z) => flatChunk(x, z) })
        }),
        stem: TEST_OVERWORLD_STEM,
        generator: stub<Generator>({}),
        randomTickHandlers,
        blockTickHandlers:
            buildContent === undefined
                ? undefined
                : contentBlockTickHandlers({
                      content,
                      world: () => world,
                      report: (_identifier, error) => {
                          throw error;
                      }
                  })
    });

    for (let x = -1; x <= 1; x++) {
        for (let z = -1; z <= 1; z++) await world.loadChunk(x, z);
    }

    return world;
};

/** Puts a block into the chunk without announcing it: circuit building, not a change. */
const place = (world: World, x: number, y: number, z: number, block: SystemBlock): void => {
    world.getLoadedChunk(x >> 4, z >> 4)!.setBlockRuntimeId(x & 0xf, y, z & 0xf, idOf(block));
};

const nameAt = (world: World, x: number, y: number, z: number): string =>
    world.loadedBlockAt(x, y, z)?.name ?? 'nothing loaded';

const stateAt = (world: World, x: number, y: number, z: number, state: string) =>
    world.loadedBlockAt(x, y, z)?.states[state];

/** Advances the level's clock and ticks the world, as `Level.update` does for each of its worlds. */
const runTicks = async (world: World, ticks: number): Promise<void> => {
    const level = world.getLevel();
    for (let tick = 0; tick < ticks; tick++) {
        level.setTicks(level.getTicks() + 1);
        await world.update(level.getTicks());
    }
};

/**
 * Puts somebody in the world, at the origin.
 *
 * Java simulates a chunk only while a player ticket holds it, so a world with nobody in it
 * random-ticks nothing at all. Written straight into the world's own map rather than through
 * `addEntity`, which wants a whole live player with a network session behind it; the ticket rule
 * reads a position and nothing else.
 */
const standInPlayer = (world: World): void => {
    const connection = stub<ClientConnection>({
        // This fixture checks random ticks, so a world tick has no outbound session queue to drain.
        flushOutboundPackets: async () => {}
    });
    const player = stub<PlayerSession>({
        isConnected: () => true,
        getViewPosition: () => new Position(0, GROUND + 1, 0, world),
        getConnection: () => connection,
        getViewDistance: () => 8,
        // The raid host reads each viewer's game mode and its actor's status effects every tick.
        getPlayer: () => stub<ReturnType<PlayerSession['getPlayer']>>({ gamemode: Gametype.SURVIVAL }),
        getActor: () => undefined,
        runtimeId: 1n
    });
    world['players'].set(1, player);
};

describe('world', () => {
    describe('engine systems', () => {
        // The world's constructor makes its own folder under the server directory.
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'jsprismarine-engine-'));
        const previousDirectory = process.env['JSP_DIR'];

        beforeAll(() => {
            process.env['JSP_DIR'] = directory;
        });

        afterAll(() => {
            if (previousDirectory === undefined) delete process.env['JSP_DIR'];
            else process.env['JSP_DIR'] = previousDirectory;
            fs.rmSync(directory, { recursive: true, force: true });
        });

        it('uses the server random source for engine draws and spawn relocation', async () => {
            const values = [0.25, 0.75, 0.1, 0.9];
            let draws = 0;
            const world = await flatWorld(undefined, undefined, () => values[draws++]!);
            const engine = createEngineWorld(world);

            expect(engine.randomFloat()).toBe(0.25);
            expect(engine.randomInt(4)).toBe(3);
            world.getBlock = async () => new Block({ name: 'minecraft:air' });
            world.getBlockState = async () => new BlockState('minecraft:birch_leaves');
            world.setSpawnPosition(new Vector3(0, 63, 0));

            const spawn = await world.placePlayerSpawn();

            expect(spawn.relocated).toBe(true);
            expect(spawn.position).toEqual(new Vector3(-11.5, 65, 12.5));
            expect(draws).toBe(4);
        });

        it('answers random tick draws for blocks a section gains after its first draws', async () => {
            const world = await flatWorld();
            const engine = createEngineWorld(world);
            const origin = { x: 0, y: 48, z: 0 };
            const wheat = named('minecraft:wheat', { growth: 3 });
            place(world, 1, GROUND, 1, wheat);

            const first = engine.sectionRandomTickIds!(origin)!;
            expect(first(1, GROUND, 1)).toBe(idOf(wheat));
            expect(first(2, GROUND, 2)).toBeUndefined();

            // New palette entries, appended after the section's answers were first kept.
            place(world, 2, GROUND, 2, wheat);
            place(world, 3, GROUND, 3, named('minecraft:oak_sapling'));
            place(world, 4, GROUND, 4, named('minecraft:glass'));
            const again = engine.sectionRandomTickIds!(origin)!;
            for (const [x, z] of [
                [1, 1],
                [2, 2],
                [3, 3],
                [4, 4],
                [5, 5]
            ] as const) {
                const runtimeId = world.loadedBlockRuntimeIdAt(x, GROUND, z)!;
                expect(again(x, GROUND, z)).toBe(engine.isRandomlyTickingRuntimeId!(runtimeId) ? runtimeId : undefined);
            }
            expect(again(3, GROUND, 3)).toBe(idOf(named('minecraft:oak_sapling')));
        });

        it("reads a section's palette once however many draws land in it", async () => {
            const world = await flatWorld();
            const engine = createEngineWorld(world);
            const wheat = named('minecraft:wheat', { growth: 3 });
            place(world, 1, GROUND, 1, wheat);
            const section = world.getLoadedChunk(0, 0)!.getSubChunk(GROUND >> 4);
            const storage = section?.getBlockStorage(0);
            if (section === null || storage === undefined) throw new Error('the flat world has no ground section');
            const origin: RandomTickSectionOrigin = { x: 0, y: (GROUND >> 4) * 16, z: 0, section };
            // Warm: each palette slot is asked about once, which reads the palette.
            const warm = engine.sectionRandomTickIds!(origin)!;
            for (let x = 0; x < 16; x++) warm(x, GROUND, x);
            const palette = vi.spyOn(storage, 'getPalette');
            const slots = vi.spyOn(storage, 'getPaletteIndexAt');

            const read = engine.sectionRandomTickIds!(origin)!;
            for (let draw = 0; draw < 100; draw++) read(draw & 15, GROUND, (draw >> 4) & 15);

            // One palette read for the section, and one slot read for each draw.
            expect(palette).toHaveBeenCalledTimes(1);
            expect(slots).toHaveBeenCalledTimes(100);
            expect(read(1, GROUND, 1)).toBe(idOf(wheat));
        });

        it('checks the content build once a tick, however many sections it draws from', async () => {
            const world = await flatWorld();
            const engine = createEngineWorld(world);
            const origin = { x: 0, y: 48, z: 0 };
            const wheat = named('minecraft:wheat', { growth: 3 });
            place(world, 1, GROUND, 1, wheat);
            const reads = vi.spyOn(world.getServer(), 'getContent');

            world.setTicks(world.getTicks() + 1);
            for (let section = 0; section < 10; section++) {
                expect(engine.sectionRandomTickIds!(origin)!(1, GROUND, 1)).toBe(idOf(wheat));
            }
            expect(reads).toHaveBeenCalledTimes(1);

            // The next tick looks again, so a reload between ticks is seen by its first draw.
            world.setTicks(world.getTicks() + 1);
            expect(engine.sectionRandomTickIds!(origin)!(1, GROUND, 1)).toBe(idOf(wheat));
            expect(reads).toHaveBeenCalledTimes(2);
        });

        it('draws from the section a random tick hands over, without looking its chunk up again', async () => {
            const world = await flatWorld();
            const engine = createEngineWorld(world);
            const wheat = named('minecraft:wheat', { growth: 3 });
            place(world, 1, GROUND, 1, wheat);
            const section = world.getLoadedChunk(0, 0)!.getSubChunk(GROUND >> 4);
            const lookups = vi.spyOn(world, 'getLoadedChunk');

            const origin: RandomTickSectionOrigin = { x: 0, y: (GROUND >> 4) * 16, z: 0, section };

            const read = engine.sectionRandomTickIds!(origin)!;

            expect(read(1, GROUND, 1)).toBe(idOf(wheat));
            expect(lookups).not.toHaveBeenCalled();
            lookups.mockRestore();
        });

        it('reads a kept section only until a write or a chunk leaving could change it', async () => {
            const world = await flatWorld();
            const blockAt = (x: number, y: number, z: number): number | undefined => {
                const storage = world.loadedBlockStorageAt(x, y, z);
                if (storage === undefined) return undefined;
                if (storage === null) return BlockRuntimeIds.getByName('minecraft:air');
                return storage.getPalette()[storage.getPaletteIndexAt(x & 15, y & 15, z & 15)];
            };

            expect(blockAt(1, GROUND, 1)).toBe(idOf(STONE));
            // A section above the ground holds nothing yet, then gains a block layer.
            expect(world.loadedBlockStorageAt(1, 200, 1)).toBeNull();
            place(world, 1, 200, 1, STONE);
            expect(blockAt(1, 200, 1)).toBe(idOf(STONE));

            place(world, 1, GROUND, 1, WATER);
            expect(blockAt(1, GROUND, 1)).toBe(idOf(WATER));

            // The liquid layer comes from the same kept section, and appears with its first write.
            expect(world.loadedBlockStorageAt(1, GROUND, 1, 1)).toBeNull();
            world.setLoadedLiquidRuntimeId(1, GROUND, 1, idOf(WATER), false);
            expect(world.loadedBlockStorageAt(1, GROUND, 1, 1)?.getRuntimeId(1, GROUND, 1)).toBe(idOf(WATER));

            world.replayChunkLeave(0, 0);
            expect(world.loadedBlockStorageAt(1, GROUND, 1)).toBeUndefined();
            expect(world.loadedBlockStorageAt(1, GROUND, 1, 1)).toBeUndefined();
            expect(blockAt(-1, GROUND, -1)).toBe(world.loadedBlockRuntimeIdAt(-1, GROUND, -1));
        });

        /**
         * The container fill level a comparator reads.
         *
         * The value comes from the chunk's own block entity, so a second world view reads the
         * same stored contents.
         */
        describe('what the engine keeps in a block entity', () => {
            it('reads a chest fill level back as a comparator input', async () => {
                const world = await flatWorld();
                const store = worldBlockEntities(() => world);
                const chest = { x: 0, y: GROUND + 1, z: 0 };

                place(world, chest.x, chest.y, chest.z, named('minecraft:chest'));
                store.put(chest, { capacity: 27, items: [{ identifier: 'minecraft:stone', count: 64 }] });

                // Java's `AbstractContainerMenu.getRedstoneSignalFromContainer`: one full
                // stack of twenty-seven slots is floor(1/27 * 14) + 1, which is one.
                expect(createEngineWorld(world).getBlockEntityData(chest)?.analogOutput).toBe(1);
            });

            it('answers nothing for a position holding no block entity at all', async () => {
                const world = await flatWorld();

                expect(createEngineWorld(world).getBlockEntityData({ x: 3, y: GROUND + 1, z: 3 })).toBeUndefined();
            });
        });

        describe('weather', () => {
            it('starts clear, and `/weather` is what changes it', async () => {
                const world = await flatWorld();

                expect(world.getWeather()).toBe('clear');

                world.setWeather('thunder', 1000);

                expect(world.getWeather()).toBe('thunder');
            });

            it("rains on open sky and not under a roof, which is Java's `isRainingAt`", async () => {
                const world = await flatWorld();

                expect(world.isRainingAt(0, GROUND + 1, 0)).toBe(false);

                world.setWeather('rain', 1000);
                // A roof over one column only, which is the case a chunk-wide height would
                // get wrong: it would shelter all 256 columns from one block.
                world.setLoadedBlockState(2, GROUND + 4, 2, STONE, true);
                await runTicks(world, 1);

                expect(world.isRainingAt(0, GROUND + 1, 0)).toBe(true);
                expect(world.isRainingAt(1, GROUND + 1, 1)).toBe(true);
                expect(world.isRainingAt(2, GROUND + 1, 2)).toBe(false);
                // Java agrees with the light engine about the roof block itself: `canSeeSky`
                // compares the heightmap against the position, and a solid block raises the
                // heightmap past its own y. The rain lands on the block above it.
                expect(world.isRainingAt(2, GROUND + 4, 2)).toBe(false);
                expect(world.isRainingAt(2, GROUND + 5, 2)).toBe(true);
            });

            it("rains only where the biome's precipitation is rain, which is Java's `isRainingAt`", async () => {
                const world = await flatWorld(undefined, biomeContent);
                // One 16 by 16 chunk each, under a sky with nothing in the way.
                world.getLoadedChunk(0, 0)!.fillBiomeColumn(1, 1, BIOME_IDS.plains);
                world.getLoadedChunk(1, 0)!.fillBiomeColumn(17, 1, BIOME_IDS.snowyPlains);
                world.getLoadedChunk(-1, 0)!.fillBiomeColumn(-15, 1, BIOME_IDS.desert);
                world.setWeather('rain', 1000);
                await runTicks(world, 1);

                expect(world.isRainingAt(1, GROUND + 1, 1)).toBe(true);
                expect(world.isRainingAt(17, GROUND + 1, 1)).toBe(false);
                expect(world.isRainingAt(-15, GROUND + 1, 1)).toBe(false);
            });

            it('answers no for a position in a chunk nobody has loaded', async () => {
                const world = await flatWorld();
                world.setWeather('rain', 1000);

                expect(world.isRainingAt(4096, GROUND + 1, 4096)).toBe(false);
            });
        });

        describe('fluids', () => {
            it('spreads a placed water source across the floor over the ticks that follow', async () => {
                const world = await flatWorld(undefined, fluidContentFor);

                const content = world.getServer().getContent();
                if (content === undefined) throw new Error('the fluid fixture built no content');
                content.world.blockWorld
                    .at(world.getDimension().name)
                    .setBlock({ x: 0, y: GROUND + 1, z: 0 }, WATER.name, WATER.states);
                expect(nameAt(world, 1, GROUND + 1, 0)).toBe('minecraft:air');

                await runTicks(world, 20);

                expect(nameAt(world, 1, GROUND + 1, 0)).toBe('minecraft:flowing_water');
                expect(stateAt(world, 1, GROUND + 1, 0, 'liquid_depth')).toBe(1);
                expect(nameAt(world, 2, GROUND + 1, 0)).toBe('minecraft:flowing_water');
                expect(stateAt(world, 2, GROUND + 1, 0, 'liquid_depth')).toBe(2);
            });
        });

        describe('random ticks', () => {
            it('filters pitcher crops by their Bedrock lower-half state', async () => {
                let ticked = 0;
                const world = await flatWorld({ 'minecraft:pitcher_crop': () => (ticked += 1) });

                for (let x = 0; x < 16; x++) {
                    for (let z = 0; z < 16; z++)
                        place(
                            world,
                            x,
                            GROUND + 1,
                            z,
                            named('minecraft:pitcher_crop', { growth: 0, upper_block_bit: 0 })
                        );
                }

                setRandomTickSpeed(world, 50);
                standInPlayer(world);
                await runTicks(world, 3);

                expect(ticked).toBeGreaterThan(0);
            });

            it('grows the crop a random tick landed on', async () => {
                const grown: string[] = [];
                const world = await flatWorld({
                    'minecraft:wheat': (at) => {
                        const growth = Number(stateAt(world, at.x, at.y, at.z, 'growth') ?? 0);
                        if (growth >= 7) return;

                        grown.push(`${at.x},${at.y},${at.z}`);
                        world.setLoadedBlockState(
                            at.x,
                            at.y,
                            at.z,
                            named('minecraft:wheat', { growth: growth + 1 }),
                            false
                        );
                    }
                });

                // A field of crops on the ground, which is where they can stand: the rest of
                // the world is stone and air, and neither takes a random tick at all.
                for (let x = 0; x < 16; x++) {
                    for (let z = 0; z < 16; z++)
                        place(world, x, GROUND + 1, z, named('minecraft:wheat', { growth: 0 }));
                }

                // Far above Java's three, so a handful of ticks is certain to land on the one
                // layer of the chunk that holds a crop.
                setRandomTickSpeed(world, 50);
                standInPlayer(world);

                await runTicks(world, 3);

                expect(grown.length).toBeGreaterThan(0);
                for (const position of grown) {
                    const [x, y, z] = position.split(',').map(Number);
                    expect(stateAt(world, x!, y!, z!, 'growth')).toBeGreaterThan(0);
                }
            });

            it('draws nothing at all with nobody in the world', async () => {
                const ticked: string[] = [];
                const world = await flatWorld({ 'minecraft:wheat': (at) => ticked.push(`${at.x},${at.y},${at.z}`) });
                setRandomTickSpeed(world, 50);

                for (let x = 0; x < 16; x++) {
                    for (let z = 0; z < 16; z++)
                        place(world, x, GROUND + 1, z, named('minecraft:wheat', { growth: 0 }));
                }

                // Java's player ticket: a chunk nobody is near is loaded and still, which is why
                // crops do not grow while their farmer is logged off.
                await runTicks(world, 5);

                expect(ticked).toEqual([]);
            });

            it('draws nothing when the random tick speed game rule is zero', async () => {
                const ticked: string[] = [];
                const world = await flatWorld({ 'minecraft:wheat': (at) => ticked.push(`${at.x},${at.y},${at.z}`) });
                setRandomTickSpeed(world, 0);
                standInPlayer(world);

                for (let x = 0; x < 16; x++) {
                    for (let z = 0; z < 16; z++)
                        place(world, x, GROUND + 1, z, named('minecraft:wheat', { growth: 0 }));
                }

                await runTicks(world, 5);

                expect(ticked).toEqual([]);
            });
        });
    });
});
