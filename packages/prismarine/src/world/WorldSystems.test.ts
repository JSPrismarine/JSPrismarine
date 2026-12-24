import { createHash } from 'node:crypto';

import { describe, expect, it, vi } from 'vitest';

import type { BlockPosition } from '@jsprismarine/engine-systems';
import { createTestWorld } from '@jsprismarine/engine-systems';

import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import { randomTickChunksOf } from '../testing/randomTickChunks.test-utils';
import Chunk from './chunk/Chunk';
import { Dimensions } from './DimensionType';
import { maxY } from './Dimension';
import type { ChunkCoordinate } from './ChunkTickets';
import type {
    LightRingChange,
    SystemBlock,
    WorldSystemsAccess,
    WorldSystemsOptions,
    WorldSystemsView
} from './WorldSystems';
import {
    LIGHT_BUDGET_PER_TICK,
    LIGHT_CHUNKS_PER_TICK,
    SCHEDULED_TICK_BUDGET_PER_TICK,
    WorldSystems
} from './WorldSystems';

const AIR: SystemBlock = { name: 'minecraft:air', states: {}, runtimeId: BlockRuntimeIds.getByName('minecraft:air') };
const STONE: SystemBlock = {
    name: 'minecraft:stone',
    states: {},
    runtimeId: BlockRuntimeIds.getByName('minecraft:stone')
};
const GLOWSTONE: SystemBlock = {
    name: 'minecraft:glowstone',
    states: {},
    runtimeId: BlockRuntimeIds.getByName('minecraft:glowstone')
};
const WHEAT: SystemBlock = {
    name: 'minecraft:wheat',
    states: { growth: 0 },
    runtimeId: BlockRuntimeIds.getByName('minecraft:wheat')
};
const GLASS: SystemBlock = {
    name: 'minecraft:glass',
    states: {},
    runtimeId: BlockRuntimeIds.getByName('minecraft:glass')
};

const key = (x: number, y: number, z: number): string => `${x},${y},${z}`;

/** Whether two blocks are the same identifier carrying the same state values. */
const sameBlock = (a: SystemBlock | undefined, b: SystemBlock): boolean =>
    a !== undefined &&
    a.name === b.name &&
    Object.keys(b.states).length === Object.keys(a.states).length &&
    Object.entries(b.states).every(([state, value]) => a.states[state] === value);

/** Hashes both light layers at every block in one chunk, including all dimension heights. */
const lightDigest = (systems: WorldSystems, chunkX: number, chunkZ: number): string => {
    const digest = createHash('sha256');
    const values = Buffer.alloc(16 * 16 * Dimensions.Overworld.height * 2);
    let offset = 0;
    for (let x = chunkX * 16; x < chunkX * 16 + 16; x++) {
        for (let z = chunkZ * 16; z < chunkZ * 16 + 16; z++) {
            for (let y = Dimensions.Overworld.minY; y <= maxY(Dimensions.Overworld); y++) {
                values[offset++] = systems.lighting.getBlockLight(x, y, z);
                values[offset++] = systems.lighting.getSkyLight(x, y, z);
            }
        }
    }
    return digest.update(values).digest('hex');
};

/** Runs the lighting pass for as many ticks as it needs to take `chunkCount` chunks in. */
const takeIn = (systems: WorldSystems, chunkCount: number): void => {
    for (let tick = 0; tick < Math.ceil(chunkCount / LIGHT_CHUNKS_PER_TICK); tick++) systems.prepareLighting();
};

/** A light ring that covers the given chunks from the start and never moves, lit in the order they are listed. */
const fixedLightRing = (chunks: readonly ChunkCoordinate[]) => {
    let change: LightRingChange | undefined = { entered: chunks, left: [], inOrder: (waiting) => waiting };
    return (): LightRingChange | undefined => {
        const taken = change;
        change = undefined;
        return taken;
    };
};

/**
 * A square of loaded chunks around the origin that a light ring requires all of, listed nearest
 * first. Empty air under an open sky until a test places blocks.
 */
const ringOf = (radius: number) => {
    const chunks: { readonly x: number; readonly z: number }[] = [];
    for (let ring = 0; ring <= radius; ring++) {
        for (let x = -ring; x <= ring; x++) {
            for (let z = -ring; z <= ring; z++) {
                if (Math.max(Math.abs(x), Math.abs(z)) === ring) chunks.push({ x, z });
            }
        }
    }
    const loaded = new Set(chunks.map(({ x, z }) => `${x},${z}`));
    const blocks = new Map<string, SystemBlock>();
    const view: WorldSystemsView = {
        dimension: Dimensions.Overworld,
        blockAt: (x, y, z) => (loaded.has(`${x >> 4},${z >> 4}`) ? (blocks.get(key(x, y, z)) ?? AIR) : undefined),
        topOfColumn: () => 48,
        loadedChunks: () => chunks,
        takeLightRingChange: fixedLightRing(chunks),
        shouldInitializeLight: (x, z) => loaded.has(`${x},${z}`)
    };
    const systems = new WorldSystems({ view, world: createTestWorld() });
    const lit = () => chunks.filter(({ x, z }) => systems.lighting.hasChunk(x, z));

    return { chunks, blocks, systems, lit };
};

/**
 * A world reduced to a block map and a chunk list.
 *
 * The map is the light pass's and the random draw's view of the world; the voxel world from
 * `@jsprismarine/engine-systems` is the engine's, and the two read the same blocks so a
 * circuit the engine writes is a circuit the light engine sees.
 */
const worldOf = (loaded: ReadonlyArray<{ x: number; z: number }> = [{ x: 0, z: 0 }]) => {
    const blocks = new Map<string, SystemBlock>();

    const view: WorldSystemsView = {
        dimension: Dimensions.Overworld,
        blockAt: (x, y, z) => {
            if (!loaded.some((chunk) => chunk.x === x >> 4 && chunk.z === z >> 4)) return undefined;
            return blocks.get(key(x, y, z)) ?? AIR;
        },
        loadedChunks: () => loaded,
        randomTickSpeed: () => 3
    };

    /**
     * The engine's own world, over the same block map.
     *
     * A notifying write runs the updates it causes, exactly as {@link World} does with
     * {@link WorldSystems.updateAround}: that is the wiring under test, and without it a
     * fluid writes a block and nothing downstream ever hears about it.
     */
    let systems: WorldSystems | undefined;
    const written: string[] = [];
    const engineWorld = createTestWorld();
    const world: WorldSystemsAccess = {
        ...engineWorld,
        getBlock: (at) => ({ ...(blocks.get(key(at.x, at.y, at.z)) ?? AIR) }),
        setBlock: (at, to, notifyNeighbors) => {
            // Idempotent, as the real write is: an engine that rewrites the block already
            // there would announce a change nothing made.
            if (sameBlock(blocks.get(key(at.x, at.y, at.z)), to)) return;

            written.push(to.name);
            blocks.set(key(at.x, at.y, at.z), { name: to.name, states: to.states });
            if (notifyNeighbors) systems?.updateAround(at, { name: to.name, states: to.states });
        }
    };

    const systemsOf = (options: Partial<WorldSystemsOptions> = {}): WorldSystems => {
        systems = new WorldSystems({ view, world, ...options });
        return systems;
    };

    return { blocks, view, world, written, engineWorld, systemsOf };
};

describe('world', () => {
    describe('WorldSystems', () => {
        it('exposes the shared random tick state without changing its draw sequence', () => {
            const systems = new WorldSystems({
                view: {
                    dimension: Dimensions.Overworld,
                    blockAt: () => AIR,
                    loadedChunks: () => [],
                    shouldInitializeLight: () => false,
                    randomTickSpeed: () => 1,
                    randomTickChunks: () => randomTickChunksOf([0, 0, 0])
                },
                world: createTestWorld()
            });

            expect(systems.getRandomTickState()).toBe(0);
            systems.tick(1);
            expect(systems.getRandomTickState()).toBe(1013904223);
        });

        it('does no light work for a loaded chunk no player is near, and some for one a player is', () => {
            // Counted, not timed: how many blocks the light engine reads while a chunk loads.
            let reads = 0;
            const systemsFor = (near: boolean) =>
                new WorldSystems({
                    view: {
                        dimension: Dimensions.Overworld,
                        blockAt: () => {
                            reads++;
                            return AIR;
                        },
                        loadedChunks: () => [],
                        shouldInitializeLight: () => near
                    },
                    world: createTestWorld()
                });

            systemsFor(false).onChunkLoaded(4, 4);
            expect(reads).toBe(0);

            systemsFor(true).onChunkLoaded(4, 4);
            expect(reads).toBeGreaterThan(0);
        });

        it('restores the shared random tick state at a replay boundary', () => {
            const systems = new WorldSystems({
                view: { dimension: Dimensions.Overworld, blockAt: () => undefined, loadedChunks: () => [] },
                world: createTestWorld()
            });

            systems.restoreRandomTickState(1_013_904_223);

            expect(systems.getRandomTickState()).toBe(1_013_904_223);
        });

        describe('light', () => {
            it('lights the blocks around a torch once the chunk is known', () => {
                const { blocks, systemsOf } = worldOf();
                const systems = systemsOf();
                systems.onChunkLoaded(0, 0);

                // Far enough apart that no two floods meet, so together they outlast one budget.
                for (let y = -40; y <= 240; y += 40) {
                    blocks.set(key(8, y, 8), GLOWSTONE);
                    systems.onBlockChanged({ x: 8, y, z: 8 }, AIR, GLOWSTONE);
                }

                // One tick's budget does not finish the flood of that many glowstones; the rest
                // lands on the ticks after it, which is the whole point of a budget.
                expect(systems.tick(1).light.processed).toBe(LIGHT_BUDGET_PER_TICK);
                for (let tick = 2; tick < 100 && systems.lighting.pending.queued > 0; tick++) systems.tick(tick);

                expect(systems.lighting.pending.queued).toBe(0);
                expect(systems.lighting.getBlockLight(8, 40, 8)).toBe(15);
                expect(systems.lighting.getBlockLight(9, 40, 8)).toBe(14);
                expect(systems.lighting.getBlockLight(12, 40, 8)).toBe(11);
            });

            it("keeps the sky out under a pack's block, whose light the mapping table does not know", () => {
                // The Sift's stone: in no vanilla table, so only the content says it is opaque.
                const PACK_STONE: SystemBlock = { name: 'the_sift:sift_stone', states: {} };
                /** The sky light under a roof of pack stone over the chunk at y 80. */
                const underRoof = (options: Partial<WorldSystemsOptions>): number => {
                    const { blocks, systemsOf } = worldOf();
                    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) blocks.set(key(x, 80, z), PACK_STONE);
                    const systems = systemsOf(options);
                    systems.onChunkLoaded(0, 0);
                    systems.lighting.flush();
                    return systems.lighting.getSkyLight(8, 70, 8);
                };

                const opaque = { lightEmission: 0, lightDampening: 15 };
                expect(
                    underRoof({ packBlockLight: (block) => (block.name === PACK_STONE.name ? opaque : undefined) })
                ).toBe(0);
                // Without the content's answer the block is air to light, as it was.
                expect(underRoof({})).toBe(15);
            });

            it('takes the light away again when the source goes', () => {
                const { blocks, systemsOf } = worldOf();
                const systems = systemsOf();
                systems.onChunkLoaded(0, 0);

                blocks.set(key(8, 40, 8), GLOWSTONE);
                systems.onBlockChanged({ x: 8, y: 40, z: 8 }, AIR, GLOWSTONE);
                systems.tick(1);

                blocks.delete(key(8, 40, 8));
                systems.onBlockChanged({ x: 8, y: 40, z: 8 }, GLOWSTONE, AIR);
                systems.tick(2);

                expect(systems.lighting.getBlockLight(8, 40, 8)).toBe(0);
                expect(systems.lighting.getBlockLight(9, 40, 8)).toBe(0);
            });

            it('lights the same world through the runtime id and the column top as without them', () => {
                // Both shortcuts are optional, so the two paths have to agree block for block.
                // A floor with a glowstone on it, a pane of glass above and nothing higher.
                const scene = (view: WorldSystemsView, blocks: Map<string, SystemBlock>): WorldSystems => {
                    for (let x = 0; x < 16; x++) {
                        for (let z = 0; z < 16; z++) blocks.set(key(x, 40, z), STONE);
                    }
                    blocks.set(key(8, 41, 8), GLOWSTONE);
                    blocks.set(key(4, 44, 4), GLASS);

                    const systems = new WorldSystems({ view, world: createTestWorld() });
                    systems.onChunkLoaded(0, 0);
                    systems.lighting.flush();
                    return systems;
                };

                /** Every level of both layers over the chunk, so one block's difference shows. */
                const levels = (systems: WorldSystems): number[] => {
                    const out: number[] = [];
                    for (let x = 0; x < 16; x++) {
                        for (let z = 0; z < 16; z++) {
                            for (let y = 30; y <= 60; y++) {
                                out.push(systems.lighting.getBlockLight(x, y, z));
                                out.push(systems.lighting.getSkyLight(x, y, z));
                            }
                        }
                    }
                    return out;
                };

                const plain = worldOf();
                const shortcut = worldOf();
                const shortcutView: WorldSystemsView = {
                    ...shortcut.view,
                    blockRuntimeIdAt: (x, y, z) => {
                        const block = shortcut.view.blockAt(x, y, z);
                        return block === undefined
                            ? undefined
                            : (BlockRuntimeIds.tryGetByState(block.name, block.states) ?? undefined);
                    },
                    // One past the scene's highest block, rounded up to the sub chunk the real
                    // world answers with.
                    topOfColumn: () => 48
                };

                expect(levels(scene(shortcutView, shortcut.blocks))).toEqual(levels(scene(plain.view, plain.blocks)));
            });

            it('matches eager lighting in the simulation chunk and readies guard chunks on demand', () => {
                const coordinates = Array.from({ length: 25 }, (_unused, index) => ({
                    x: (index % 5) - 2,
                    z: Math.floor(index / 5) - 2
                }));
                const chunks = new Map(
                    coordinates.map(({ x, z }) => [
                        Chunk.packXZ(x, z),
                        new Chunk(x, z, new Map(), Dimensions.Overworld)
                    ])
                );
                const chunkAt = (x: number, z: number): Chunk => {
                    const chunk = chunks.get(Chunk.packXZ(x, z));
                    if (chunk === undefined) throw new Error(`Missing chunk ${x},${z}`);
                    return chunk;
                };
                const stone = BlockRuntimeIds.getByName('minecraft:stone');
                for (const chunk of chunks.values()) {
                    for (let x = 0; x < 16; x++) {
                        for (let z = 0; z < 16; z++) {
                            const height = 39 + ((chunk.getX() * 13 + chunk.getZ() * 7 + x + z) & 3);
                            chunk.fillColumn(x, z, 36, height, stone);
                        }
                    }
                }
                chunkAt(1, 0).setBlockRuntimeId(0, 42, 8, BlockRuntimeIds.getByName('minecraft:glowstone'));
                chunkAt(0, 0).setBlockRuntimeId(15, 43, 8, BlockRuntimeIds.getByName('minecraft:glass'));
                chunkAt(0, 0).setBlockRuntimeId(15, 42, 9, BlockRuntimeIds.getByName('minecraft:water'));
                const makeSystems = (deferred: boolean) => {
                    let centerX = 0;
                    const covers = (x: number, z: number): boolean => Math.abs(x - centerX) <= 1 && Math.abs(z) <= 1;
                    const view: WorldSystemsView = {
                        dimension: Dimensions.Overworld,
                        blockAt: (x, y, z) => {
                            const chunk = chunks.get(Chunk.packXZ(x >> 4, z >> 4));
                            if (chunk === undefined) return undefined;
                            const block = chunk.getBlock(x & 0xf, y, z & 0xf);
                            return { name: block.name, states: block.properties };
                        },
                        topOfColumn: (x, z) =>
                            (chunks.get(Chunk.packXZ(x >> 4, z >> 4))?.getHighestBlockAt(x & 0xf, z & 0xf) ??
                                maxY(Dimensions.Overworld)) + 1,
                        loadedChunks: () => coordinates,
                        ...(deferred && {
                            shouldInitializeLight: covers,
                            takeLightRingChange: () => ({
                                entered: coordinates.filter(({ x, z }) => covers(x, z)),
                                left: coordinates.filter(({ x, z }) => !covers(x, z)),
                                inOrder: (chunks) => chunks
                            })
                        })
                    };
                    const systems = new WorldSystems({ view, world: createTestWorld() });
                    for (const { x, z } of coordinates) systems.onChunkLoaded(x, z);
                    if (deferred) takeIn(systems, coordinates.length);
                    systems.lighting.flush();
                    return { systems, moveCenter: (x: number) => (centerX = x) };
                };

                const eager = makeSystems(false).systems;
                const deferred = makeSystems(true);
                expect(deferred.systems.lighting.hasChunk(2, 2)).toBe(false);
                expect(lightDigest(deferred.systems, 0, 0)).toBe(lightDigest(eager, 0, 0));

                deferred.moveCenter(1);
                takeIn(deferred.systems, coordinates.length);
                deferred.systems.lighting.flush();
                expect(deferred.systems.lighting.hasChunk(-1, 0)).toBe(false);
                expect(deferred.systems.lighting.hasChunk(2, 0)).toBe(true);
                expect(lightDigest(deferred.systems, 1, 0)).toBe(lightDigest(eager, 1, 0));

                deferred.systems.getSkyLight(32, 40, 32);
                expect(deferred.systems.lighting.hasChunk(2, 2)).toBe(true);
            });

            it('matches full light digests with revision-cached palette hints', () => {
                const chunk = new Chunk(0, 0, new Map(), Dimensions.Overworld);
                const stone = BlockRuntimeIds.getByName('minecraft:stone');
                for (let x = 0; x < 16; x++) {
                    for (let z = 0; z < 16; z++) chunk.fillColumn(x, z, 36, 40, stone);
                }
                chunk.setBlockRuntimeId(8, 41, 8, BlockRuntimeIds.getByName('minecraft:glowstone'));
                chunk.setBlockRuntimeId(4, 44, 4, BlockRuntimeIds.getByName('minecraft:glass'));
                chunk.setBlockRuntimeId(8, 42, 8, BlockRuntimeIds.getByName('minecraft:water'));

                const build = (hints: boolean) => {
                    let paletteScans = 0;
                    const view: WorldSystemsView = {
                        dimension: Dimensions.Overworld,
                        blockAt: (x, y, z) => {
                            const block = chunk.getBlock(x & 0xf, y, z & 0xf);
                            return { name: block.name, states: block.properties };
                        },
                        topOfColumn: (x, z) =>
                            (chunk.getHighestBlockAt(x & 0xf, z & 0xf) ?? maxY(Dimensions.Overworld)) + 1,
                        loadedChunks: () => [{ x: 0, z: 0 }],
                        ...(hints && {
                            lightSectionAt: (_chunkX: number, sectionY: number, _chunkZ: number) => {
                                const subChunk = chunk.getSubChunk(sectionY);
                                const storage = subChunk?.getStorages()[0];
                                return {
                                    revision: subChunk?.getRevision() ?? -1,
                                    runtimeIds: (function* () {
                                        paletteScans++;
                                        yield* storage?.getPalette() ?? [];
                                    })()
                                };
                            }
                        })
                    };
                    return {
                        systems: new WorldSystems({ view, world: createTestWorld() }),
                        paletteScans: () => paletteScans
                    };
                };

                const plain = build(false).systems;
                const hinted = build(true);
                plain.onChunkLoaded(0, 0);
                hinted.systems.onChunkLoaded(0, 0);
                plain.lighting.flush();
                hinted.systems.lighting.flush();
                expect(lightDigest(hinted.systems, 0, 0)).toBe(lightDigest(plain, 0, 0));

                const scansBeforeRefresh = hinted.paletteScans();
                hinted.systems.onChunkLoaded(0, 0);
                hinted.systems.lighting.flush();
                expect(hinted.paletteScans()).toBe(scansBeforeRefresh);

                const torch = BlockRuntimeIds.getByName('minecraft:torch');
                chunk.setBlockRuntimeId(10, 45, 10, torch);
                plain.onChunkLoaded(0, 0);
                hinted.systems.onChunkLoaded(0, 0);
                plain.lighting.flush();
                hinted.systems.lighting.flush();
                expect(hinted.paletteScans()).toBeGreaterThan(scansBeforeRefresh);
                expect(lightDigest(hinted.systems, 0, 0)).toBe(lightDigest(plain, 0, 0));
            });

            it('does not reuse section palette hints after a chunk unload', () => {
                let runtimeId: number | undefined;
                let blockReads = 0;
                const systems = new WorldSystems({
                    view: {
                        dimension: Dimensions.Overworld,
                        blockAt: (_x, y, _z) => {
                            if (y < 32 || y >= 48) return AIR;
                            blockReads++;
                            return STONE;
                        },
                        lightSectionAt: () => ({
                            revision: 0,
                            runtimeIds: runtimeId === undefined ? [] : [runtimeId]
                        }),
                        topOfColumn: () => 48,
                        loadedChunks: () => [{ x: 0, z: 0 }]
                    },
                    world: createTestWorld()
                });

                systems.onChunkLoaded(0, 0);
                expect(blockReads).toBe(0);

                systems.onChunkUnloaded(0, 0);
                runtimeId = BlockRuntimeIds.getByName('minecraft:stone');
                systems.onChunkLoaded(0, 0);

                expect(blockReads).toBeGreaterThan(0);
            });

            it('draws random ticks on the first tick, before the light flood settles', () => {
                const { blocks, view, world } = worldOf();
                for (let x = 0; x < 16; x++) {
                    for (let z = 0; z < 16; z++) blocks.set(key(x, 40, z), STONE);
                }
                let randomTickReads = 0;
                const systems = new WorldSystems({
                    view: {
                        ...view,
                        takeLightRingChange: fixedLightRing([{ x: 0, z: 0 }]),
                        shouldInitializeLight: () => true,
                        randomTickSpeed: () => 1,
                        randomTickChunks: () => {
                            randomTickReads++;
                            return randomTickChunksOf();
                        }
                    },
                    world
                });

                // Simulation does not wait for light: a join floods more nodes than the per-tick
                // budget spends in minutes, and a frozen world is worse than briefly stale light.
                systems.tick(1);
                expect(randomTickReads).toBe(1);
            });

            it('settles a queued flood before answering a light read', () => {
                const { blocks, systemsOf } = worldOf();
                const systems = systemsOf();

                blocks.set(key(8, 40, 8), GLOWSTONE);
                systems.onChunkLoaded(0, 0);

                // No tick has spent the light budget, so the flood is still queued. A reader that
                // saw it half done would refuse a spawn the settled world allows.
                expect(systems.lighting.pending.queued).toBeGreaterThan(0);
                expect(systems.getBlockLight(10, 40, 8)).toBeGreaterThan(0);
                expect(systems.lighting.pending.queued).toBe(0);
            });

            it('answers a read in settled light without running a flood queued elsewhere', () => {
                const { blocks, systemsOf } = worldOf();
                const systems = systemsOf();

                systems.onChunkLoaded(0, 0);
                systems.lighting.flush();
                blocks.set(key(8 + 16 * 4, 40, 8), GLOWSTONE);
                systems.onChunkLoaded(4, 0);
                const queued = systems.lighting.pending.queued;
                expect(queued).toBeGreaterThan(0);

                // Chunk 4 is far beyond the reach of chunk 0's light, so the read waits on none of it.
                systems.getSkyLight(8, 40, 8);
                expect(systems.lighting.pending.queued).toBe(queued);
            });

            it('reads a section of an unlit chunk as reading each of its blocks does', () => {
                const sceneOf = () => {
                    const { blocks, systemsOf } = worldOf();
                    for (let x = 0; x < 12; x++) for (let z = 0; z < 12; z++) blocks.set(key(x, 44, z), STONE);
                    blocks.set(key(5, 38, 6), GLOWSTONE);
                    return systemsOf();
                };
                // Section 2 holds y 32 to 47: the roof, the glowstone and the light under them.
                const blockByBlock = sceneOf();
                const expected = (layer: 'sky' | 'block') =>
                    Array.from({ length: 4096 }, (_, i) => {
                        const [x, y, z] = [i & 15, 32 + (i >> 8), (i >> 4) & 15];
                        return layer === 'sky'
                            ? blockByBlock.getSkyLight(x, y, z)
                            : blockByBlock.getBlockLight(x, y, z);
                    });
                const sections = sceneOf();

                for (const layer of ['sky', 'block'] as const) {
                    expect(Array.from(sections.getSectionLight(layer, 0, 2, 0) ?? [])).toEqual(expected(layer));
                }
            });

            it('settles the chunk once for a section read, as for one block, not once for each of its 4096', () => {
                /** How many times the light engine is asked whether it holds a chunk during a read. */
                const lookupsOf = (read: (systems: WorldSystems) => void): number => {
                    const systems = worldOf().systemsOf();
                    const lookups = vi.spyOn(systems.lighting, 'hasChunk');
                    read(systems);
                    const count = lookups.mock.calls.length;
                    lookups.mockRestore();
                    return count;
                };

                expect(lookupsOf((systems) => systems.getSectionLight('sky', 0, 2, 0))).toBe(
                    lookupsOf((systems) => systems.getSkyLight(0, 32, 0))
                );
            });

            it('takes the same few chunks into the light model each tick, whatever the size of the ring', () => {
                const small = ringOf(2);
                const large = ringOf(5);

                small.systems.tick(1);
                large.systems.tick(1);
                expect(small.lit()).toEqual(small.chunks.slice(0, LIGHT_CHUNKS_PER_TICK));
                expect(large.lit()).toEqual(large.chunks.slice(0, LIGHT_CHUNKS_PER_TICK));

                small.systems.tick(2);
                expect(small.lit()).toEqual(small.chunks.slice(0, 2 * LIGHT_CHUNKS_PER_TICK));
            });

            it('lights every chunk of the ring once enough ticks have passed', () => {
                const { chunks, systems, lit } = ringOf(2);

                for (let tick = 1; tick <= Math.ceil(chunks.length / LIGHT_CHUNKS_PER_TICK); tick++) systems.tick(tick);

                expect(lit()).toEqual(chunks);
            });

            it('answers a read with settled light before the ring has been taken in', () => {
                const { blocks, systems, lit } = ringOf(3);
                // A source just across the border of the chunk the read lands in.
                blocks.set(key(16, 41, 8), GLOWSTONE);
                const flush = vi.spyOn(systems.lighting, 'flush');

                expect(systems.getBlockLight(15, 41, 8)).toBe(14);

                // The read took in the nine chunks that can reach it, and ran no other chunk's light.
                expect(lit()).toHaveLength(9);
                expect(lit().every(({ x, z }) => Math.abs(x) <= 1 && Math.abs(z) <= 1)).toBe(true);
                expect(flush).not.toHaveBeenCalled();
            });

            it('leaves light queued beyond the reach of a read for the tick budget', () => {
                const { chunks, blocks, systems } = ringOf(3);
                blocks.set(key(8, 41, 8), GLOWSTONE);
                blocks.set(key(8 + 16 * 3, 41, 8), GLOWSTONE);
                takeIn(systems, chunks.length);

                expect(systems.getBlockLight(9, 41, 8)).toBe(14);

                expect(systems.lighting.isSettledAround(0, 0)).toBe(true);
                expect(systems.lighting.isSettledAround(3, 0)).toBe(false);
                expect(systems.lighting.pending.queued).toBeGreaterThan(0);
            });

            it('finishes the first light of the ring nearest first, on one budget a tick', () => {
                const { chunks, blocks, systems } = ringOf(3);
                // Ground of uneven height under a roof, so every chunk has a flood to run.
                for (let x = -48; x < 64; x++) {
                    for (let z = -48; z < 64; z++) {
                        blocks.set(key(x, 40 + ((x * 7 + z * 13) & 3), z), STONE);
                        if ((x & 7) < 4) blocks.set(key(x, 46, z), STONE);
                    }
                }
                const far = chunks[chunks.length - 1]!;
                const readyAt = new Map<string, number>();

                for (let tick = 1; tick <= 400 && !systems.isLightReady(far.x, far.z); tick++) {
                    expect(systems.tick(tick).light.processed).toBeLessThanOrEqual(LIGHT_BUDGET_PER_TICK);
                    for (const { x, z } of chunks) {
                        if (!readyAt.has(`${x},${z}`) && systems.isLightReady(x, z)) readyAt.set(`${x},${z}`, tick);
                    }
                }

                expect(readyAt.size).toBe(chunks.length);
                // The flood outlasts one budget, and the chunk a player stands in does not wait for
                // the far side of the ring.
                expect(readyAt.get('0,0')).toBeLessThan(readyAt.get(`${far.x},${far.z}`)!);
                expect(systems.lighting.pending.queued).toBe(0);
            });

            it('keeps a chunk ready while light a later block change queued floods', () => {
                const { chunks, blocks, systems } = ringOf(1);
                for (let tick = 1; tick <= Math.ceil(chunks.length / LIGHT_CHUNKS_PER_TICK); tick++) systems.tick(tick);
                expect(systems.isLightReady(0, 0)).toBe(true);

                blocks.set(key(8, 41, 8), GLOWSTONE);
                systems.onBlockChanged({ x: 8, y: 41, z: 8 }, AIR, GLOWSTONE);

                expect(systems.lighting.isFloodingAround(0, 0)).toBe(true);
                expect(systems.isLightReady(0, 0)).toBe(true);
            });

            it('holds a ready chunk back while a neighbor that just loaded has its first light to run', () => {
                const { chunks, systems } = ringOf(1);
                for (let tick = 1; tick <= Math.ceil(chunks.length / LIGHT_CHUNKS_PER_TICK); tick++) systems.tick(tick);
                expect(systems.isLightReady(1, 0)).toBe(true);

                // The chunk came back from disk: the world dropped its light and announces it again.
                systems.onChunkUnloaded(1, 1);
                systems.onChunkLoaded(1, 1);
                expect(systems.isLightReady(1, 0)).toBe(false);

                systems.tick(10);
                expect(systems.isLightReady(1, 0)).toBe(true);
            });

            it('holds a ready chunk back while a neighbor replaced where it stands runs its light again', () => {
                const { chunks, blocks, systems } = ringOf(1);
                for (let tick = 1; tick <= Math.ceil(chunks.length / LIGHT_CHUNKS_PER_TICK); tick++) systems.tick(tick);
                expect(systems.isLightReady(1, 0)).toBe(true);

                // The world announces a chunk again without dropping it first, with a source in it.
                blocks.set(key(24, 41, 24), GLOWSTONE);
                systems.onChunkLoaded(1, 1);
                expect(systems.lighting.isFloodingAround(1, 1)).toBe(true);
                expect(systems.isLightReady(1, 0)).toBe(false);

                systems.tick(10);
                expect(systems.isLightReady(1, 0)).toBe(true);
                expect(systems.isLightReady(1, 1)).toBe(true);
            });

            it('moves the readiness revision whenever a ready chunk stops being ready', () => {
                const { chunks, blocks, systems } = ringOf(1);
                const ready = () => chunks.filter(({ x, z }) => systems.isLightReady(x, z)).length;
                const finish = (): void => {
                    for (let tick = 1; ready() < chunks.length; tick++) systems.tick(tick);
                };
                const changes: readonly [string, () => void][] = [
                    ['a chunk left', () => systems.onChunkUnloaded(1, 1)],
                    ['it came back', () => systems.onChunkLoaded(1, 1)],
                    [
                        'one with a source in it replaced it where it stands',
                        () => {
                            blocks.set(key(24, 41, 24), GLOWSTONE);
                            systems.onChunkLoaded(1, 1);
                        }
                    ]
                ];

                for (const [what, change] of changes) {
                    // A chunk that left has nothing to finish until it is back.
                    if (what !== 'it came back') finish();
                    const before = systems.getLightReadyRevision();
                    change();
                    expect({ what, ready: ready() }).not.toEqual({ what, ready: chunks.length });
                    expect({ what, told: systems.getLightReadyRevision() !== before }).toEqual({ what, told: true });
                }
            });

            it('leaves the readiness revision alone while light comes in and while a block changes', () => {
                const { chunks, blocks, systems } = ringOf(1);
                // The first pass finds the ring, which is a change of its own.
                systems.tick(1);
                const before = systems.getLightReadyRevision();
                for (let tick = 2; tick < 20; tick++) systems.tick(tick);
                for (const { x, z } of chunks) expect(systems.isLightReady(x, z)).toBe(true);

                blocks.set(key(8, 41, 8), GLOWSTONE);
                systems.onBlockChanged({ x: 8, y: 41, z: 8 }, AIR, GLOWSTONE);
                systems.tick(20);

                expect(systems.getLightReadyRevision()).toBe(before);
                for (const { x, z } of chunks) expect(systems.isLightReady(x, z)).toBe(true);
            });

            it('is not ready in a chunk while a neighbor the ring requires waits to be taken in', () => {
                const { chunks, systems } = ringOf(1);
                expect(chunks.length).toBeGreaterThan(LIGHT_CHUNKS_PER_TICK);

                systems.tick(1);
                expect(systems.lighting.hasChunk(0, 0)).toBe(true);
                expect(systems.lighting.isSettledAround(0, 0)).toBe(true);
                expect(systems.isLightReady(0, 0)).toBe(false);

                systems.tick(2);
                expect(systems.isLightReady(0, 0)).toBe(true);
            });

            it('stops the flood at an opaque block', () => {
                const { blocks, systemsOf } = worldOf();
                const systems = systemsOf();

                blocks.set(key(9, 40, 8), STONE);
                systems.onChunkLoaded(0, 0);

                blocks.set(key(8, 40, 8), GLOWSTONE);
                systems.onBlockChanged({ x: 8, y: 40, z: 8 }, AIR, GLOWSTONE);
                systems.tick(1);

                expect(systems.lighting.getBlockLight(9, 40, 8)).toBe(0);
            });
        });

        describe('redstone cache', () => {
            it('invalidates a changed block and its unloaded chunk through the world lifecycle', () => {
                const forgottenPositions: BlockPosition[] = [];
                const forgottenChunks: { readonly x: number; readonly z: number }[] = [];
                const { systemsOf } = worldOf();
                const systems = systemsOf({
                    redstoneUpdateHandlers: {
                        dispatch: () => {},
                        forgetPosition: (at) => forgottenPositions.push(at),
                        forgetChunk: (x, z) => forgottenChunks.push({ x, z })
                    }
                });
                const at = { x: -1, y: 64, z: -1 };

                systems.onBlockChanged(
                    at,
                    { name: 'minecraft:stone', states: {} },
                    { name: 'minecraft:dirt', states: {} }
                );
                systems.onChunkUnloaded(-1, -1);

                expect(forgottenPositions).toEqual([at]);
                expect(forgottenChunks).toEqual([{ x: -1, z: -1 }]);
            });
        });

        describe('content block ticks', () => {
            /** Clocks a host might report: none at all, and one that loses a second on every read. */
            const clocks: ReadonlyArray<readonly [string, () => number]> = [
                [
                    'a clock that throws',
                    () => {
                        throw new Error('the world systems phase read the clock');
                    }
                ],
                [
                    'a clock a second slower on every read',
                    (() => {
                        let now = 0;
                        return () => (now += 1000);
                    })()
                ]
            ];

            it.each(clocks)('runs the count budget and carries the rest under %s', (_name, clock) => {
                const { systemsOf } = worldOf();
                const handled: number[] = [];
                const systems = systemsOf({
                    blockTickHandlers: { 'minecraft:oak_leaves': (at) => void handled.push(at.x) }
                });
                const overflow = 3;
                for (let x = 0; x < SCHEDULED_TICK_BUDGET_PER_TICK + overflow; x++) {
                    systems.ticks.list('block').schedule({ x, y: 1, z: 0 }, 'minecraft:oak_leaves', 1);
                }

                const read = vi.spyOn(performance, 'now').mockImplementation(clock);
                try {
                    expect(systems.tick(1).scheduled).toBe(SCHEDULED_TICK_BUDGET_PER_TICK);
                    expect(systems.tick(2).scheduled).toBe(overflow);
                } finally {
                    read.mockRestore();
                }

                // The ones the budget left run first on the next tick, in the order they had.
                expect(handled.slice(-overflow)).toEqual([0, 1, 2].map((i) => SCHEDULED_TICK_BUDGET_PER_TICK + i));
                expect(systems.ticks.list('block').count()).toBe(0);
            });

            it('holds a fluid tick in a chunk that may not tick, and runs it once the chunk may (#3101)', () => {
                const { view, systemsOf } = worldOf();
                let ticking = false;
                const handled: string[] = [];
                const systems = systemsOf({
                    view: { ...view, canTickFluids: () => ticking },
                    blockTickHandlers: { 'minecraft:water': () => void handled.push('water') }
                });
                systems.ticks.list('fluid').schedule({ x: 15, y: 1, z: 0 }, 'minecraft:water', 1);
                systems.ticks.list('block').schedule({ x: 0, y: 1, z: 0 }, 'minecraft:water', 1);

                systems.tick(1);
                // A block tick runs wherever its chunk is held; only the fluid one waits.
                expect(handled).toEqual(['water']);
                systems.tick(2);
                expect(handled).toEqual(['water']);
                ticking = true;
                systems.tick(3);

                expect(handled).toEqual(['water', 'water']);
                expect(systems.ticks.list('fluid').count()).toBe(0);
            });

            it('asks a view that names a revision once a revision about a chunk that may not tick', () => {
                const { view, systemsOf } = worldOf();
                let revision = 0;
                let asked = 0;
                const canTickFluids = () => {
                    asked++;
                    return revision === 2;
                };
                const systems = systemsOf({
                    view: { ...view, canTickFluids, canTickFluidsRevision: () => revision }
                });
                for (let x = 0; x < 16; x++)
                    systems.ticks.list('fluid').schedule({ x, y: 1, z: 0 }, 'minecraft:water', 1 + (x % 4));

                for (let tick = 1; tick <= 10; tick++) expect(systems.tick(tick).scheduled).toBe(0);
                expect(asked).toBe(1);
                revision = 1;
                expect(systems.tick(11).scheduled).toBe(0);
                revision = 2;
                expect(systems.tick(12).scheduled).toBe(16);
                expect(asked).toBe(3);
            });

            it('does not run a duplicate fluid tick after the block list advances the same liquid', () => {
                const at = { x: 0, y: 1, z: 0 };
                const { systemsOf } = worldOf();
                let systems: WorldSystems | undefined;
                let handled = 0;
                systems = systemsOf({
                    blockTickHandlers: {
                        'minecraft:water': (position) => {
                            handled++;
                            systems?.ticks.list('block').schedule(position, 'minecraft:water', 2);
                        }
                    }
                });
                systems.ticks.list('block').schedule(at, 'minecraft:water', 1);
                systems.ticks.list('fluid').schedule(at, 'minecraft:water', 1);

                systems.tick(1);

                expect(handled).toBe(1);
            });
        });

        describe('random ticks', () => {
            it('runs the handler for the block the draw landed on', () => {
                const { blocks, systemsOf } = worldOf();
                const ticked: BlockPosition[] = [];

                // Fill the chunk, so every draw lands on a crop whatever the sequence says.
                for (let y = -64; y < 320; y++) {
                    for (let x = 0; x < 16; x++) {
                        for (let z = 0; z < 16; z++) blocks.set(key(x, y, z), WHEAT);
                    }
                }

                const systems = systemsOf({
                    randomTickHandlers: {
                        // One growth step, which is what `CropBlock.randomTick` does.
                        'minecraft:wheat': (at) => {
                            ticked.push(at);
                            blocks.set(key(at.x, at.y, at.z), { name: 'minecraft:wheat', states: { growth: 1 } });
                        }
                    }
                });

                const report = systems.tick(1);

                expect(report.randomTicked).toBeGreaterThan(0);
                expect(ticked).toHaveLength(report.randomTicked);
                for (const at of ticked) expect(blocks.get(key(at.x, at.y, at.z))?.states['growth']).toBe(1);
            });

            it('hands the handler the block it already read, rather than making it read again', () => {
                const { blocks, systemsOf } = worldOf();
                for (let y = -64; y < 320; y++) {
                    for (let x = 0; x < 16; x++) {
                        for (let z = 0; z < 16; z++) blocks.set(key(x, y, z), WHEAT);
                    }
                }

                const seen: SystemBlock[] = [];
                systemsOf({ randomTickHandlers: { 'minecraft:wheat': (_at, block) => void seen.push(block) } }).tick(1);

                expect(seen.length).toBeGreaterThan(0);
                for (const block of seen) expect(block).toEqual(WHEAT);
            });

            it('visits only the chunks and sections the world says to', () => {
                const { blocks, view, world } = worldOf([
                    { x: 0, z: 0 },
                    { x: 1, z: 0 }
                ]);
                for (let y = -64; y < 320; y++) {
                    for (let x = 0; x < 32; x++) {
                        for (let z = 0; z < 16; z++) blocks.set(key(x, y, z), WHEAT);
                    }
                }

                // Java's two halves: one chunk is held by a player ticket, and one section of it
                // holds anything. The other chunk is loaded and still.
                const systems = new WorldSystems({
                    view: {
                        ...view,
                        randomTickChunks: () => randomTickChunksOf([0, 0, 64])
                    },
                    world,
                    randomTickHandlers: { 'minecraft:wheat': () => {} }
                });

                // Three draws in one section rather than three in each of 24 sections of two
                // chunks, and all of them inside the section the world named.
                expect(systems.tick(1).randomTicked).toBe(3);
            });

            it("rolls each chunk's precipitation ahead of its block ticks, from the counter they share, a chunk with no ticking section too", () => {
                const { view, world } = worldOf([
                    { x: 0, z: 0 },
                    { x: 1, z: 0 }
                ]);
                const order: string[] = [];
                const systems = new WorldSystems({
                    view: {
                        ...view,
                        randomTickSpeed: () => 1,
                        randomTickChunks: () => randomTickChunksOf([0, 0, 64], [1, 0]),
                        tickPrecipitation: (chunkX, chunkZ, speed, nextPosition) => {
                            order.push(`precipitation ${chunkX},${chunkZ} x${speed}`);
                            const at = nextPosition(chunkX * 16, 0, chunkZ * 16);
                            order.push(`column ${at.x >> 4},${at.z >> 4}`);
                        }
                    },
                    world: {
                        ...world,
                        isRandomlyTicking: (at) => {
                            order.push(`draw ${at.x >> 4},${at.y >> 4}`);
                            return false;
                        }
                    }
                });

                systems.tick(1);

                expect(order).toEqual([
                    'precipitation 0,0 x1',
                    'column 0,0',
                    'draw 0,4',
                    'precipitation 1,0 x1',
                    'column 1,0'
                ]);
            });

            it('draws nothing at all when the world names no chunks, which is an empty server', () => {
                const { blocks, view, world } = worldOf();
                for (let y = -64; y < 320; y++) {
                    for (let x = 0; x < 16; x++) {
                        for (let z = 0; z < 16; z++) blocks.set(key(x, y, z), WHEAT);
                    }
                }

                const systems = new WorldSystems({
                    view: { ...view, randomTickChunks: () => randomTickChunksOf() },
                    world
                });

                expect(systems.tick(1).randomTicked).toBe(0);
            });

            it('leaves a block no handler names alone', () => {
                const { blocks, systemsOf } = worldOf();
                for (let y = -64; y < 320; y++) {
                    for (let x = 0; x < 16; x++) {
                        for (let z = 0; z < 16; z++) blocks.set(key(x, y, z), WHEAT);
                    }
                }

                // Still counted as ticked: the position was drawn and the block takes random
                // ticks. Nothing answered it, which is the state of every family until the
                // content world adapter lands.
                expect(systemsOf().tick(1).randomTicked).toBeGreaterThan(0);
                expect(blocks.get(key(0, 0, 0))?.states['growth']).toBe(0);
            });

            it('ticks only the blocks that take random ticks', () => {
                const { systemsOf } = worldOf();

                // Stone takes no random tick, and an empty chunk is all air.
                expect(systemsOf().tick(1).randomTicked).toBe(0);
            });

            it('draws nothing when the game rule is zero', () => {
                const { view, world } = worldOf();
                const systems = new WorldSystems({ view: { ...view, randomTickSpeed: () => 0 }, world });

                expect(systems.tick(1).randomTicked).toBe(0);
            });

            it('draws the same positions for the same sequence of ticks', () => {
                const draws = () => {
                    const { blocks, systemsOf } = worldOf();
                    for (let y = -64; y < 320; y++) {
                        for (let x = 0; x < 16; x++) {
                            for (let z = 0; z < 16; z++) blocks.set(key(x, y, z), WHEAT);
                        }
                    }

                    const seen: string[] = [];
                    const systems = systemsOf({
                        randomTickHandlers: {
                            'minecraft:wheat': (at) => seen.push(key(at.x, at.y, at.z))
                        }
                    });
                    systems.tick(1);
                    systems.tick(2);
                    return seen;
                };

                expect(draws()).toEqual(draws());
            });
        });
    });
});
