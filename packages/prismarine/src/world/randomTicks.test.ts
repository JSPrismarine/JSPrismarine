import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { BlockPalette, vanillaBlockPalette } from '@jsprismarine/blocks';
import { vanillaItemDefinitions } from '@jsprismarine/items';
import { Vector3 } from '@jsprismarine/math';
import { Difficulty } from '@jsprismarine/minecraft';
import { constantRandom } from '@jsprismarine/predicates';
import { BlockRandomPositions, runRandomTicks } from '@jsprismarine/engine-systems';
import type { BlockPosition } from '@jsprismarine/engine-systems';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import { definitionOf, definitionsOf } from '../content/ContentOptions';
import { overlayPackPath } from '../content/packStack';
import { buildServerContent } from '../content/ServerContent';
import type { ServerContent } from '../content/ServerContent';
import { serverWorldSource } from '../content/world/serverSource';
import Chunk from './chunk/Chunk';
import { Dimensions } from './DimensionType';
import { createEngineWorld } from './EngineWorld';
import { contentRandomTickHandlers } from './randomTicks';
import { contentBlockTickHandlers } from './blockTicks';
import { contentRedstoneUpdateHandlers } from './redstoneUpdates';
import type { World } from './World';
import { WorldSystems } from './WorldSystems';
import { fakeLevel, testWorld } from '../testing/level';

/**
 * A field in a loaded chunk, and the proof that a random tick reaches it.
 *
 * The engine drew and discarded every random tick until the handlers arrived, so the thing worth
 * testing is not that a crop's hook grows it - `content/world/serverSource.test.ts` pins that -
 * but that a world tick with nothing else driving it ends with the crop one step taller.
 */

/** The fixture's blocks, which are also the whole of its palette. */
const BLOCKS = [
    'minecraft:air',
    'minecraft:big_dripleaf',
    'minecraft:cocoa',
    'minecraft:dirt',
    'minecraft:farmland',
    'minecraft:lit_redstone_lamp',
    'minecraft:melon_stem',
    'minecraft:observer',
    'minecraft:pitcher_crop',
    'minecraft:redstone_block',
    'minecraft:redstone_lamp',
    'minecraft:redstone_torch',
    'minecraft:unlit_redstone_torch',
    'minecraft:wheat'
] as const;

/** Blocks whose Java tick states use different words from Bedrock's palette. */
const MAPPED_STATE_BLOCKS = ['minecraft:bamboo', 'minecraft:pointed_dripstone'] as const;

/** The y the farmland sits at; the crop stands on top of it with the sky above. */
const SOIL_Y = 63;

/** One block definition, read from the overlay the server itself loads. */
const overlayBlock = (identifier: string) => {
    const file = join(overlayPackPath(), 'blocks', `${identifier.slice('minecraft:'.length)}.block.json`);
    return definitionOf('blocks', identifier, JSON.parse(readFileSync(file, 'utf8')));
};

const fixturePalette = (): BlockPalette =>
    new BlockPalette(BLOCKS.map((identifier) => [identifier, vanillaBlockPalette().entry(identifier)!.model]));

/** Writes a block straight into the chunk, which is the ground the behaviors then act on. */
const place = (chunk: Chunk, x: number, y: number, z: number, identifier: string, states = {}): void => {
    const runtimeId = BlockRuntimeIds.tryGetByState(identifier, states);
    if (runtimeId === null) throw new Error(`no ${identifier} in state ${JSON.stringify(states)}`);
    chunk.setBlockRuntimeId(x & 0xf, y, z & 0xf, runtimeId);
};

/** The section that holds the soil, as a random tick is handed it. */
const soilSection = (chunk: Chunk) => ({
    x: 0,
    y: (SOIL_Y >> 4) * 16,
    z: 0,
    ticking: chunk.getSubChunk(SOIL_Y >> 4)?.getRandomTickMask()
});

/** How many of the field's crops have grown past the state they were planted in. */
const grown = (world: World): number => {
    let count = 0;
    for (let x = 0; x < 16; x++) {
        for (let z = 0; z < 16; z++) {
            if (Number(world.loadedBlockAt(x, SOIL_Y + 1, z)?.states['growth'] ?? 0) > 0) count++;
        }
    }
    return count;
};

describe('contentRandomTickHandlers', () => {
    let world: World;
    let chunk: Chunk;
    let content: ServerContent;

    beforeEach(() => {
        chunk = new Chunk(0, 0);

        world = Object.assign(testWorld({ level: fakeLevel({ spawn: new Vector3(8, 64, 8) }) }), {
            chunks: new Map([[Chunk.packXZ(0, 0), chunk]]),
            server: {
                getConfig: () => ({ getDifficulty: () => Difficulty.NORMAL }),
                getContent: () => content,
                getLogger: () => ({ debug: () => {}, error: () => {}, verbose: () => {}, warn: () => {} })
            }
        });

        let built: ServerContent | undefined;
        content = buildServerContent({
            load: () => ({
                definitions: definitionsOf({ blocks: new Map(BLOCKS.map((id) => [id, overlayBlock(id)])) }),
                diagnostics: []
            }),
            blockPalette: fixturePalette(),
            itemDefinitions: vanillaItemDefinitions().filter(
                ({ identifier }) => identifier === 'minecraft:wheat_seeds'
            ),
            seed: 1234n,
            world: serverWorldSource({
                worldFor: () => world,
                content: () => built!,
                seed: 1234n,
                difficulty: () => Difficulty.NORMAL,
                // Every chance comes up, so a growth step is a fact about the wiring rather
                // than about the draw.
                random: constantRandom(0)
            })
        });
        built = content;

        Object.assign(world, {
            systems: new WorldSystems({
                view: {
                    dimension: Dimensions.Overworld,
                    blockAt: (x: number, y: number, z: number) => world.loadedBlockAt(x, y, z),
                    loadedChunks: () => [{ x: 0, z: 0 }]
                },
                world: createEngineWorld(world),
                randomTickHandlers: contentRandomTickHandlers({
                    content,
                    world: () => world,
                    report: (identifier, error) => {
                        throw new Error(`${identifier} threw: ${String(error)}`);
                    }
                }),
                blockTickHandlers: contentBlockTickHandlers({
                    content,
                    world: () => world,
                    report: (identifier, error) => {
                        throw new Error(`${identifier} threw: ${String(error)}`);
                    }
                }),
                redstoneUpdateHandlers: contentRedstoneUpdateHandlers({
                    content,
                    world: () => world,
                    report: (identifier, error) => {
                        throw new Error(`${identifier} redstone update threw: ${String(error)}`);
                    }
                })
            })
        });
    });

    /** Puts one player on the chunk, whose ticket keeps it ticking. */
    const joinPlayer = (): void => {
        Object.assign(world, {
            players: new Map([
                [
                    1n,
                    {
                        isConnected: () => true,
                        getViewPosition: () => new Vector3(8, 0, 8),
                        getViewDistance: () => 0
                    }
                ]
            ])
        });
    };

    it('simulates nothing on an empty server, however much of the world is loaded', () => {
        // Java's `ServerLevel.tickChunks` visits only the chunks a player ticket holds, which is
        // why nobody's crops grow while they are logged off - and why an idle server is free.
        place(chunk, 0, SOIL_Y, 0, 'minecraft:farmland', { moisturized_amount: 7 });

        expect(world.getViewers()).toEqual([]);
        expect(world.randomTickChunks()).toEqual([]);
    });

    it('draws only for the sections that hold anything', () => {
        place(chunk, 0, SOIL_Y, 0, 'minecraft:farmland', { moisturized_amount: 7 });
        // One player, standing on the chunk, so the ticket half of the rule is satisfied.
        joinPlayer();

        // The Overworld is twenty-four sections tall and this chunk has one block in it.
        expect(world.randomTickChunks()).toEqual([{ x: 0, z: 0, sections: [soilSection(chunk)] }]);
    });

    it('skips a chunk whose light is still flooding, as Java ticks a chunk only once it is lit', () => {
        place(chunk, 0, SOIL_Y, 0, 'minecraft:farmland', { moisturized_amount: 7 });
        joinPlayer();

        // Lit but not flushed: the sky flood is queued behind the per-tick budget.
        world.getSystems().onChunkLoaded(0, 0);
        expect(world.getSystems().lighting.pending.queued).toBeGreaterThan(0);
        expect(world.randomTickChunks()).toEqual([]);

        world.getSystems().lighting.flush();
        expect(world.randomTickChunks()).toEqual([{ x: 0, z: 0, sections: [soilSection(chunk)] }]);
    });

    it('names every block the content answers a random tick for, and nothing else', () => {
        const handlers = contentRandomTickHandlers({ content, world: () => world, report: () => {} });

        // The crop grows, the farmland dries out and the dirt spreads grass; air does nothing.
        expect(Object.keys(handlers).sort()).toEqual([
            'minecraft:cocoa',
            'minecraft:dirt',
            'minecraft:farmland',
            'minecraft:melon_stem',
            'minecraft:pitcher_crop',
            'minecraft:wheat'
        ]);
    });

    it('filters random ticks with Bedrock runtime-id facts before reading Java-spelled states', () => {
        const positions = new BlockRandomPositions();
        const pitcher = positions.next(0, 0, 0);
        const cocoa = positions.next(0, 0, 0);
        const stem = positions.next(0, 0, 0);
        // Bedrock's growth values 0, 1, 3, and 5 are Java pitcher ages 0 through 3.
        place(chunk, pitcher.x, pitcher.y, pitcher.z, 'minecraft:pitcher_crop', { growth: 0, upper_block_bit: 0 });
        place(chunk, cocoa.x, cocoa.y, cocoa.z, 'minecraft:cocoa', { age: 2, direction: 2 });
        place(chunk, stem.x, stem.y, stem.z, 'minecraft:melon_stem', { facing_direction: 2, growth: 7 });

        const engineWorld = createEngineWorld(world);
        // Once from the section's mask, and once from the world's own answer block by block.
        for (const sections of [chunk.getRandomTickSections(), [{ x: 0, y: 0, z: 0 }]]) {
            const ticked: string[] = [];
            expect(
                runRandomTicks(
                    engineWorld,
                    new BlockRandomPositions(),
                    sections,
                    (at) => ticked.push(`${at.x},${at.y},${at.z}`),
                    3
                )
            ).toBe(1);
            expect(ticked).toEqual([`${pitcher.x},${pitcher.y},${pitcher.z}`]);
        }
    });

    it('draws what a random tick wrote in the same tick, and the section it woke from the next one', () => {
        const positions = new BlockRandomPositions();
        const drawn = [0, 1, 2].map(() => positions.next(0, 0, 0));
        const [first, second, third] = [drawn[0]!, drawn[1]!, drawn[2]!];
        for (const at of [first, second]) place(chunk, at.x, at.y, at.z, 'minecraft:wheat');
        joinPlayer();

        const ticked: BlockPosition[] = [];
        const systems = new WorldSystems({
            view: {
                dimension: Dimensions.Overworld,
                blockAt: (x, y, z) => world.loadedBlockAt(x, y, z),
                loadedChunks: () => [{ x: 0, z: 0 }],
                randomTickSpeed: () => 3,
                randomTickChunks: () => world.randomTickChunks()
            },
            world: createEngineWorld(world),
            randomTickHandlers: {
                'minecraft:wheat': (at) => {
                    ticked.push(at);
                    if (ticked.length > 1) return;
                    place(chunk, second.x, second.y, second.z, 'minecraft:air');
                    place(chunk, third.x, third.y, third.z, 'minecraft:wheat');
                    for (let column = 0; column < 256; column++)
                        chunk.fillColumn(
                            column >> 4,
                            column & 15,
                            16,
                            31,
                            BlockRuntimeIds.getByName('minecraft:wheat')
                        );
                }
            }
        });

        systems.tick(1);
        expect(ticked).toEqual([first, third]);
        expect(systems.getRandomTickState()).toBe(positions.snapshot());

        ticked.length = 0;
        systems.tick(2);
        expect(ticked.filter(({ y }) => y >= 16)).toHaveLength(3);
    });

    it('runs a scheduled content hook through the world tick', () => {
        const at = { x: 2, y: SOIL_Y + 1, z: 2 };
        place(chunk, at.x, at.y, at.z, 'minecraft:big_dripleaf', { big_dripleaf_tilt: 'unstable' });
        world.getSystems().ticks.list('block').schedule(at, 'minecraft:big_dripleaf', 1);

        world.getSystems().tick(1);

        expect(world.loadedBlockAt(at.x, at.y, at.z)?.states['big_dripleaf_tilt']).toBe('partial_tilt');
        expect(world.getSystems().ticks.list('block').hasScheduledTick(at, 'minecraft:big_dripleaf')).toBe(true);
    });

    it('runs both halves of an observer pulse through the resolved block family', () => {
        const at = { x: 2, y: SOIL_Y + 1, z: 2 };
        place(chunk, at.x, at.y, at.z, 'minecraft:observer', {
            'minecraft:facing_direction': 'east',
            powered_bit: false
        });
        const handlers = contentBlockTickHandlers({ content, world: () => world, report: () => {} });
        expect(handlers['minecraft:observer']).toBeDefined();
        expect(handlers['minecraft:redstone_torch']).toBeDefined();
        expect(handlers['minecraft:unlit_redstone_torch']).toBeDefined();

        world.setTicks(1);
        world.getSystems().ticks.list('block').schedule(at, 'minecraft:observer', 1);
        world.getSystems().tick(1);

        expect(world.loadedBlockAt(at.x, at.y, at.z)?.states['powered_bit']).toBe(1);
        expect(world.getSystems().ticks.list('block').hasScheduledTick(at, 'minecraft:observer')).toBe(true);

        world.setTicks(3);
        world.getSystems().tick(3);

        expect(world.loadedBlockAt(at.x, at.y, at.z)?.states['powered_bit']).toBe(0);
    });

    it('dispatches changed redstone power through the resolved block family', () => {
        const lamp = { x: 2, y: SOIL_Y + 1, z: 2 };
        const source = { x: 3, y: SOIL_Y + 1, z: 2 };
        place(chunk, lamp.x, lamp.y, lamp.z, 'minecraft:redstone_lamp');
        const blocks = content.world.blockWorld.at(Dimensions.Overworld.name);

        blocks.setBlock(source, 'minecraft:redstone_block');

        expect(world.loadedBlockAt(lamp.x, lamp.y, lamp.z)?.name).toBe('minecraft:lit_redstone_lamp');

        blocks.setBlock(source, 'minecraft:air');

        // Java keeps a lamp lit for four ticks after its power goes.
        expect(world.loadedBlockAt(lamp.x, lamp.y, lamp.z)?.name).toBe('minecraft:lit_redstone_lamp');
        for (let tick = 1; tick <= 5; tick++) world.getSystems().tick(tick);

        expect(world.loadedBlockAt(lamp.x, lamp.y, lamp.z)?.name).toBe('minecraft:redstone_lamp');
    });

    it('dispatches random ticks for blocks whose Java state words differ from Bedrock', () => {
        let built: ServerContent | undefined;
        const mappedContent = buildServerContent({
            load: () => ({
                definitions: definitionsOf({
                    blocks: new Map(MAPPED_STATE_BLOCKS.map((identifier) => [identifier, overlayBlock(identifier)]))
                }),
                diagnostics: []
            }),
            blockPalette: new BlockPalette(
                MAPPED_STATE_BLOCKS.map((identifier) => [identifier, vanillaBlockPalette().entry(identifier)!.model])
            ),
            itemDefinitions: [],
            seed: 1234n,
            world: serverWorldSource({
                worldFor: () => world,
                content: () => built!,
                seed: 1234n,
                difficulty: () => Difficulty.NORMAL,
                random: constantRandom(0.99)
            })
        });
        built = mappedContent;

        const reported: string[] = [];
        const handlers = contentRandomTickHandlers({
            content: mappedContent,
            world: () => world,
            report: (identifier) => reported.push(identifier)
        });
        const bambooTick = handlers['minecraft:bamboo'];
        const dripstoneTick = handlers['minecraft:pointed_dripstone'];
        expect(bambooTick).toBeDefined();
        expect(dripstoneTick).toBeDefined();

        bambooTick?.(
            { x: 1, y: SOIL_Y + 1, z: 1 },
            {
                name: 'minecraft:bamboo',
                states: { age_bit: 0, bamboo_leaf_size: 'none', bamboo_stalk_thickness: 'thin' }
            }
        );
        dripstoneTick?.(
            { x: 2, y: SOIL_Y + 1, z: 2 },
            { name: 'minecraft:pointed_dripstone', states: { dripstone_thickness: 'tip_merge', hanging: 1 } }
        );

        expect(reported).toEqual([]);
    });

    it('resolves the hooks of a block state once, however often the state ticks', () => {
        const tick = contentRandomTickHandlers({
            content,
            world: () => world,
            report: (identifier, error) => {
                throw new Error(`${identifier} threw: ${String(error)}`);
            }
        })['minecraft:wheat']!;
        const engineWorld = createEngineWorld(world);
        const [young, older] = [0, 3].map((growth, x) => {
            place(chunk, x, SOIL_Y + 1, 0, 'minecraft:wheat', { growth });
            return engineWorld.getBlock({ x, y: SOIL_Y + 1, z: 0 });
        });
        const resolved = vi.spyOn(content.blocks.types.get('minecraft:wheat')!, 'state');

        // Off its farmland the crop does nothing, so what is counted is the dispatch.
        for (let repeat = 0; repeat < 3; repeat++) tick({ x: 0, y: SOIL_Y + 1, z: 0 }, young!);
        expect(resolved).toHaveBeenCalledTimes(1);
        for (let repeat = 0; repeat < 3; repeat++) tick({ x: 1, y: SOIL_Y + 1, z: 0 }, older!);
        expect(resolved).toHaveBeenCalledTimes(2);
        expect(resolved.mock.calls.map(([states]) => states?.['growth'])).toEqual([0, 3]);
    });

    it('answers a behavior the same block by its state alone, before and after a write', () => {
        const blocks = content.world.blockWorld.at(Dimensions.Overworld.name);
        const wheat = { x: 1, y: SOIL_Y + 1, z: 0 };
        place(chunk, 0, SOIL_Y, 0, 'minecraft:farmland', { moisturized_amount: 7 });
        place(chunk, 1, SOIL_Y, 0, 'minecraft:farmland', { moisturized_amount: 3 });
        place(chunk, wheat.x, wheat.y, wheat.z, 'minecraft:wheat', { growth: 2 });

        const expectAgreement = (): void => {
            // A column past the chunk's edge is not loaded, and the section above holds nothing yet.
            for (let x = 0; x <= 16; x++) {
                for (const y of [SOIL_Y, SOIL_Y + 1, SOIL_Y + 17]) {
                    const whole = blocks.getBlock({ x, y, z: 0 });
                    expect(blocks.blockStateAt?.(x, y, 0)).toEqual(
                        whole && { identifier: whole.identifier, states: whole.states }
                    );
                }
            }
        };
        expectAgreement();
        blocks.setBlock(wheat, 'minecraft:wheat', { growth: 6 });
        blocks.setBlock({ ...wheat, y: SOIL_Y + 17 }, 'minecraft:dirt');
        expect(blocks.blockStateAt?.(wheat.x, wheat.y, wheat.z)?.states['growth']).toBe(6);
        expectAgreement();
    });

    it('grows a planted crop over the world tick, with nothing else driving it', () => {
        for (let x = 0; x < 16; x++) {
            for (let z = 0; z < 16; z++) {
                place(chunk, x, SOIL_Y, z, 'minecraft:farmland', { moisturized_amount: 7 });
                place(chunk, x, SOIL_Y + 1, z, 'minecraft:wheat', { growth: 0 });
            }
        }

        // The crop needs light 9 above it, and the light the rule reads is the engine's own.
        world.getSystems().onChunkLoaded(0, 0);
        world.getSystems().lighting.flush();

        expect(grown(world)).toBe(0);

        let ticked = 0;
        for (let tick = 1; tick <= 200; tick++) ticked += world.getSystems().tick(tick).randomTicked;

        expect(ticked).toBeGreaterThan(0);
        expect(grown(world)).toBeGreaterThan(0);
    });

    it('leaves the field alone when no handler is wired, which is content off', () => {
        for (let x = 0; x < 16; x++) {
            for (let z = 0; z < 16; z++) {
                place(chunk, x, SOIL_Y, z, 'minecraft:farmland', { moisturized_amount: 7 });
                place(chunk, x, SOIL_Y + 1, z, 'minecraft:wheat', { growth: 0 });
            }
        }

        Object.assign(world, {
            systems: new WorldSystems({
                view: {
                    dimension: Dimensions.Overworld,
                    blockAt: (x: number, y: number, z: number) => world.loadedBlockAt(x, y, z),
                    loadedChunks: () => [{ x: 0, z: 0 }]
                },
                world: createEngineWorld(world)
            })
        });
        world.getSystems().onChunkLoaded(0, 0);
        world.getSystems().lighting.flush();

        // The positions are still drawn, so the sequence does not shift when the handlers land.
        let ticked = 0;
        for (let tick = 1; tick <= 200; tick++) ticked += world.getSystems().tick(tick).randomTicked;

        expect(ticked).toBeGreaterThan(0);
        expect(grown(world)).toBe(0);
    });
});
