/**
 * The data-driven generator against Mojang's real data.
 *
 * Gated, because it reads the Java vanilla datapack and the data generator reports, neither of
 * which is published with this server:
 *
 * ```sh
 * pnpm --filter @jsprismarine/bedrock-data run fetch:sources
 * pnpm --filter @jsprismarine/bedrock-data run datagen:java
 * pnpm --filter @jsprismarine/prismarine exec vitest run src/world/generators
 * ```
 */
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GenerationPool } from '@jsprismarine/chunkgen';
import { parseWorldPreset } from '@jsprismarine/worldgen';
import { MultiNoiseBiomeSource } from '@jsprismarine/worldgen/biome/BiomeSource';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { BlockRuntimeIds } from '../../../block/state/BlockRuntimeIds';
import type Chunk from '../../chunk/Chunk';
import { PLAINS_BIOME } from '../../chunk/ChunkBiomes';
import { dimensionByName, Dimensions } from '../../DimensionType';
import { GenerationStopped } from '../../Generator';
import type { ChunkPipelineSetup } from './chunkPipeline';
import { createGenerationPipeline } from './chunkPipeline';
import { DataDrivenGenerator, defaultChunkPipeline, pipelineDimensionOf } from './DataDrivenGenerator';
import type { TerrainTaskInput } from './DataDrivenGenerator';
import { isRecord } from '../../../utils/isRecord';
import { bedrockBiomeIdOf } from './javaTranslation';
import { findJavaWorldgenSources } from './javaWorldgenSources';
import { loadJavaWorldgenRegistries } from './javaWorldgenData';
import type { JavaWorldgenRegistries } from './javaWorldgenData';
import { shareRegistryBundle } from './registryBundle';
import { terrainCacheCount, terrainProtoCacheKey } from './TerrainProtoCache';
import { ChunkCompletionQueue } from '../../ChunkCompletionQueue';
import type { WorldSystemsView } from '../../WorldSystems';
import { WorldSystems } from '../../WorldSystems';
import { createTestWorld } from '@jsprismarine/engine-systems';

const sources = findJavaWorldgenSources();
const enabled = sources !== undefined;

const SEED = 1234n;

/** How long one chunk may take. Terrain alone is about 0.6 seconds, decoration adds to it. */
const CHUNK_TIMEOUT = 180_000;

describe.skipIf(!enabled)('the data-driven overworld', { tags: ['real-data'] }, () => {
    let terrainOnly: DataDrivenGenerator;
    let registries: JavaWorldgenRegistries;

    beforeAll(() => {
        registries = loadJavaWorldgenRegistries(sources!);
        terrainOnly = new DataDrivenGenerator({ registries, decorate: false, carve: false });
    }, CHUNK_TIMEOUT);

    const columnOf = (chunk: Chunk, x: number, z: number): string[] => {
        const column: string[] = [];
        for (let y = chunk.getMinY(); y <= chunk.getMaxY(); y++) column.push(chunk.getBlock(x, y, z).name);
        return column;
    };

    describe('terrain tile cache', () => {
        const root = mkdtempSync(join(tmpdir(), 'jsp-terrain-cache-'));
        afterAll(() => rmSync(root, { recursive: true, force: true }));

        /** Generates one chunk and reports what the cache did, then stops the generator. */
        const generateWith = async (
            codeVersion: string
        ): Promise<{ events: string[]; first: number; chunk: Chunk }> => {
            const events: string[] = [];
            const generator = new DataDrivenGenerator({
                registries,
                decorate: false,
                carve: false,
                persistentProtoCache: {
                    directory: root,
                    maxBytes: 64 * 1024 * 1024,
                    codeVersion,
                    onEvent: ({ type }) => events.push(type)
                }
            });
            const chunk = await generator.generateChunk(3, -2, SEED);
            generator.stopGenerating();
            return { events, first: chunk.getBlockRuntimeId(1, 0, 1), chunk };
        };

        it(
            'rebuilds a tile for a different code version and reuses it for the same one',
            async () => {
                const written = await generateWith('1.0.0');
                expect(written.events).toContain('miss');
                expect(written.events).toContain('write');

                const reused = await generateWith('1.0.0');
                expect(reused.events).toContain('hit');
                expect(reused.events).not.toContain('write');
                expect(reused.first).toBe(written.first);

                const upgraded = await generateWith('2.0.0');
                expect(upgraded.events).not.toContain('hit');
                expect(upgraded.events).toContain('write');
            },
            CHUNK_TIMEOUT
        );

        describe('records on a stage worker', () => {
            type Generated = { events: string[]; built: string[]; column: ReturnType<typeof columnOf> };
            let written: Generated;
            let read: Generated;
            let here: Generated;
            let recorded = false;

            // Three chunk generations, two of them on a worker that loads the registries and lights
            // its chunk, are the slow part; the test only compares what each saw.
            beforeAll(async () => {
                const directory = mkdtempSync(join(root, 'workers-'));
                /** Generates one chunk, with a stage worker or without, and reports what this thread saw. */
                const generate = async (workers: boolean): Promise<Generated> => {
                    const events: string[] = [];
                    const built: string[] = [];
                    const generator = new DataDrivenGenerator({
                        registries,
                        decorate: false,
                        carve: false,
                        ...(workers ? { stages: { pipeline: defaultChunkPipeline(), workers: 1 } } : {}),
                        onTerrainTileBuild: (_dimension, _seed, cx, cz) => built.push(`${cx},${cz}`),
                        persistentProtoCache: {
                            directory,
                            maxBytes: 64 * 1024 * 1024,
                            onEvent: ({ type }) => events.push(type)
                        }
                    });
                    try {
                        const chunk = await generator.generateChunk(5, 7, SEED);
                        return { events, built, column: columnOf(chunk, 4, 4) };
                    } finally {
                        generator.stopGenerating();
                    }
                };

                written = await generate(true);
                recorded = existsSync(directory) && readdirSync(directory).some((name) => name.endsWith('.bin'));
                // The worker reads the record it wrote, so nothing is built.
                read = await generate(true);
                // And this thread reads the same record when it has no worker.
                here = await generate(false);
            }, 3 * CHUNK_TIMEOUT);

            it('leaves a worker to read and write the records, and keeps their tiles off this thread', () => {
                expect(written.events).toEqual([]);
                expect(written.built).toEqual(['5,7']);
                expect(recorded).toBe(true);

                expect(read.events).toEqual([]);
                expect(read.built).toEqual([]);
                expect(read.column).toEqual(written.column);

                expect(here.events).toContain('hit');
                expect(here.built).toEqual([]);
                expect(here.column).toEqual(written.column);
            });
        });

        it("adds what each of a pool's workers writes to one count of the directory", async () => {
            const directory = mkdtempSync(join(root, 'counted-'));
            const terrainCacheHeld = terrainCacheCount();
            const setup = {
                registryBundle: shareRegistryBundle(registries),
                javaTemplates: false,
                terrainCacheHeld
            } satisfies ChunkPipelineSetup;

            for (const chunkX of [0, 1]) {
                const worker = createGenerationPipeline(setup);
                await worker.run({
                    status: 'terrain',
                    chunkX,
                    chunkZ: 0,
                    dimension: 0,
                    input: {
                        seed: String(SEED),
                        noiseSettings: 'minecraft:overworld',
                        biomeSource: { type: 'minecraft:multi_noise', preset: 'minecraft:overworld' },
                        dimension: pipelineDimensionOf(Dimensions.Overworld),
                        beard: [],
                        junctions: [],
                        persistentCache: { directory, maxBytes: 64 * 1024 * 1024, key: terrainProtoCacheKey(chunkX) }
                    } satisfies TerrainTaskInput
                });
            }

            const records = readdirSync(directory).map((name) => statSync(join(directory, name)).size);
            expect(records).toHaveLength(2);
            expect(new BigInt64Array(terrainCacheHeld)[0]).toBe(BigInt(records[0]! + records[1]!));
        });

        it("caches a tile in every dimension of Java's normal preset", async () => {
            // The cache key hashes each dimension's settings, so a settings field the hash
            // refuses fails that dimension's chunks while the Overworld's still load.
            const preset = parseWorldPreset(registries.worldPresets.get('minecraft:normal'));
            const events: string[] = [];
            const generator = new DataDrivenGenerator({
                registries,
                decorate: false,
                carve: false,
                persistentProtoCache: {
                    directory: mkdtempSync(join(root, 'dimensions-')),
                    maxBytes: 64 * 1024 * 1024,
                    onEvent: ({ type }) => events.push(type)
                }
            });

            try {
                for (const [id, stem] of preset.dimensions) {
                    const dimension = dimensionByName(stem.type);
                    const { generator: definition } = stem;
                    expect(dimension, id).toBeDefined();
                    expect(definition.type, id).toBe('minecraft:noise');
                    if (dimension === undefined || !('biomeSource' in definition)) continue;
                    expect(typeof definition.settings, id).toBe('string');
                    if (typeof definition.settings !== 'string') continue;

                    events.length = 0;
                    const chunk = await generator
                        .forStem({
                            noiseSettings: definition.settings,
                            biomeSource: definition.biomeSource,
                            dimension
                        })
                        .generateChunk(0, 0, SEED);
                    expect(chunk.getDimension(), id).toBe(dimension);
                    expect(events, id).toContain('write');
                }
            } finally {
                generator.stopGenerating();
            }
        });
    });

    it(
        'builds terrain with a stone floor, a surface and air above it',
        async () => {
            const chunk = await terrainOnly.generateChunk(0, 0, SEED);
            const column = columnOf(chunk, 0, 0);

            expect(chunk.getBlockRuntimeId(0, -64, 0)).toBe(BlockRuntimeIds.getByName('minecraft:bedrock'));
            expect(column.filter((name) => name !== 'minecraft:air').length).toBeGreaterThan(60);
            expect(chunk.getHighestBlockAt(0, 0)).not.toBeNull();
        },
        CHUNK_TIMEOUT
    );

    it(
        'gives the same chunk for the same seed',
        async () => {
            const first = await terrainOnly.generateChunk(1, -2, SEED);
            const second = await terrainOnly.generateChunk(1, -2, SEED);

            expect(columnOf(second, 7, 9)).toEqual(columnOf(first, 7, 9));
            expect(second).toBe(first);
            expect(second.networkSerialize().equals(first.networkSerialize())).toBe(true);

            const position = { x: 0, y: first.getMinY(), z: 0 };
            const original = first.getBlockRuntimeId(position.x, position.y, position.z);
            const air = BlockRuntimeIds.getByName('minecraft:air');
            first.setBlockRuntimeId(position.x, position.y, position.z, air);
            try {
                const repeated = await terrainOnly.generateChunk(1, -2, SEED);

                expect(repeated).toBe(first);
                expect(repeated.getBlockRuntimeId(position.x, position.y, position.z)).toBe(air);
            } finally {
                first.setBlockRuntimeId(position.x, position.y, position.z, original);
            }
        },
        CHUNK_TIMEOUT
    );

    it('gives each seed its own chunk while the same position waits for completion under both', async () => {
        const otherSeed = SEED + 1n;
        const expected = await terrainOnly.generateChunk(6, -3, otherSeed);
        const completionQueue = new ChunkCompletionQueue();
        completionQueue.activate();
        const queued = new DataDrivenGenerator({ registries, decorate: false, carve: false, completionQueue });
        const requested = [SEED, otherSeed].map((seed) =>
            queued.generateChunk(6, -3, seed, undefined, { urgency: 'idle' }).then(
                (chunk) => ({ chunk }),
                (error: unknown) => ({ error })
            )
        );

        try {
            for (let turn = 0; completionQueue.pending < requested.length && turn < 2000; turn++) {
                await new Promise<void>((resolve) => setImmediate(resolve));
            }
            // Both completions wait at once; before, the second seed shared the first's.
            expect(completionQueue.pending).toBe(requested.length);
            completionQueue.drain(Number.POSITIVE_INFINITY);
            const [first, second] = await Promise.all(requested);
            if (first === undefined || 'error' in first) throw first?.error;
            if (second === undefined || 'error' in second) throw second?.error;
            expect(second.chunk).not.toBe(first.chunk);
            expect(second.chunk.networkSerialize().equals(expected.networkSerialize())).toBe(true);
        } finally {
            completionQueue.deactivate();
            queued.stopGenerating();
        }
    });

    it('starts the next chunk while a finished one waits for its tick slice', async () => {
        const completionQueue = new ChunkCompletionQueue();
        completionQueue.activate();
        // One admission slot: before, a chunk held it until its completion ran, so the next chunk's
        // generation could not start while the server thread had not got to the first.
        const queued = new DataDrivenGenerator({
            registries,
            decorate: false,
            carve: false,
            concurrency: 1,
            completionQueue
        });
        const requested = [
            [4, -3],
            [5, -3]
        ].map(([x, z]) =>
            queued.generateChunk(x!, z!, SEED, undefined, { urgency: 'idle' }).then(
                (chunk) => ({ chunk }),
                (error: unknown) => ({ error })
            )
        );

        try {
            for (let turn = 0; completionQueue.pending < requested.length && turn < 2000; turn++) {
                await new Promise<void>((resolve) => setImmediate(resolve));
            }
            // Both chunks finished generating with neither completed.
            expect(completionQueue.pending).toBe(requested.length);
            expect(completionQueue.drain(Number.POSITIVE_INFINITY)).toBe(requested.length);
            for (const result of await Promise.all(requested)) {
                if ('error' in result) throw result.error;
            }
        } finally {
            completionQueue.deactivate();
            queued.stopGenerating();
        }
    });

    it(
        'keeps the generated bytes unchanged when a background result waits for its tick slice',
        async () => {
            const expected = await terrainOnly.generateChunk(2, -3, SEED);
            const completionQueue = new ChunkCompletionQueue();
            completionQueue.activate();
            const queued = new DataDrivenGenerator({
                registries,
                decorate: false,
                carve: false,
                completionQueue
            });
            const generated = queued.generateChunk(2, -3, SEED, undefined, { urgency: 'idle' }).then(
                (chunk) => ({ chunk }),
                (error: unknown) => ({ error })
            );

            try {
                for (let turn = 0; completionQueue.pending === 0 && turn < 1000; turn++) {
                    await new Promise<void>((resolve) => setImmediate(resolve));
                }
                expect(completionQueue.pending).toBe(1);
                expect(completionQueue.drain(2)).toBe(1);

                const result = await generated;
                if ('error' in result) throw result.error;
                expect(result.chunk.networkSerialize().equals(expected.networkSerialize())).toBe(true);
                expect(completionQueue.snapshot().byLabel['worker-result']?.completed).toBe(1);
            } finally {
                completionQueue.deactivate();
                queued.stopGenerating();
            }
        },
        CHUNK_TIMEOUT
    );

    it(
        'serves another dimension through forStem without touching its own',
        async () => {
            const end = terrainOnly.forStem({
                noiseSettings: 'minecraft:end',
                biomeSource: { type: 'minecraft:the_end' },
                dimension: Dimensions.TheEnd
            });

            const [endChunk, overworld] = await Promise.all([
                end.generateChunk(0, 0, SEED),
                terrainOnly.generateChunk(0, 0, SEED)
            ]);

            expect(endChunk.getDimension()).toBe(Dimensions.TheEnd);
            expect(endChunk.getMinY()).toBe(0);
            expect(endChunk.getBiome(8, 64, 8)).toBe(bedrockBiomeIdOf('minecraft:the_end'));
            expect(columnOf(endChunk, 8, 8)).toContain('minecraft:end_stone');
            expect(columnOf(endChunk, 8, 8)).not.toContain('minecraft:bedrock');

            expect(overworld.getDimension()).toBe(Dimensions.Overworld);
            expect(overworld.getBlockRuntimeId(0, -64, 0)).toBe(BlockRuntimeIds.getByName('minecraft:bedrock'));
            expect(columnOf(overworld, 8, 8)).not.toContain('minecraft:end_stone');
        },
        CHUNK_TIMEOUT
    );

    describe("a decorated chunk's first light", () => {
        /** A world of the one chunk, which takes its first light from `takeFirstLight` when given. */
        const worldOf = (chunk: Chunk | undefined, takeFirstLight?: WorldSystemsView['takeFirstLight']) =>
            new WorldSystems({
                view: {
                    dimension: Dimensions.Overworld,
                    blockAt: (x, y, z) => {
                        if (chunk === undefined || x >> 4 !== 0 || z >> 4 !== 0) return undefined;
                        const block = chunk.getBlock(x & 15, y, z & 15);
                        return { name: block.name, states: block.properties };
                    },
                    loadedChunks: () => [{ x: 0, z: 0 }],
                    ...(takeFirstLight === undefined ? {} : { takeFirstLight })
                },
                world: createTestWorld()
            });

        describe('from a stage worker', () => {
            let stageChunk: Chunk | undefined;
            const stageLight = worldOf(undefined);

            beforeAll(async () => {
                const generator = new DataDrivenGenerator({
                    registries,
                    stages: { pipeline: defaultChunkPipeline(), workers: 1 }
                });
                // A world holds the per-stem view, so the light hook has to reach the generator
                // through it, as `useStoredChunks` does.
                const overworld = generator.forStem({
                    noiseSettings: 'minecraft:overworld',
                    biomeSource: { type: 'minecraft:multi_noise', preset: 'minecraft:overworld' },
                    dimension: Dimensions.Overworld
                });
                overworld.useLightProperties?.(Dimensions.Overworld.id, {
                    hasSkyLight: true,
                    lightOf: (runtimeId) => stageLight.lightPropertiesOfRuntimeId(runtimeId)
                });
                try {
                    stageChunk = await overworld.generateChunk(0, 0, SEED);
                } finally {
                    generator.stopGenerating();
                }
            }, CHUNK_TIMEOUT);

            it('arrives through forStem with the light a scan of the chunk gives', () => {
                const scanned = worldOf(stageChunk);
                const adopted = worldOf(stageChunk, () => stageChunk?.takeFirstLight());
                scanned.onChunkLoaded(0, 0);
                adopted.onChunkLoaded(0, 0);
                scanned.lighting.flush();
                adopted.lighting.flush();

                expect(adopted.firstLightCounts).toEqual({ adopted: 1, scanned: 0 });
                expect(adopted.lighting.exportChunk(0, 0)).toEqual(scanned.lighting.exportChunk(0, 0));
            });
        });

        describe('from an inline completion', () => {
            let inlineChunk: Chunk | undefined;
            const inlineLight = worldOf(undefined);

            beforeAll(async () => {
                const generator = new DataDrivenGenerator({ registries });
                const overworld = generator.forStem({
                    noiseSettings: 'minecraft:overworld',
                    biomeSource: { type: 'minecraft:multi_noise', preset: 'minecraft:overworld' },
                    dimension: Dimensions.Overworld
                });
                overworld.useLightProperties?.(Dimensions.Overworld.id, {
                    hasSkyLight: true,
                    lightOf: (runtimeId) => inlineLight.lightPropertiesOfRuntimeId(runtimeId)
                });
                try {
                    inlineChunk = await overworld.generateChunk(0, 0, SEED);
                } finally {
                    generator.stopGenerating();
                }
            }, CHUNK_TIMEOUT);

            it('arrives through forStem with the light an inline completion computed', () => {
                const scanned = worldOf(inlineChunk);
                const adopted = worldOf(inlineChunk, () => inlineChunk?.takeFirstLight());
                scanned.onChunkLoaded(0, 0);
                adopted.onChunkLoaded(0, 0);
                scanned.lighting.flush();
                adopted.lighting.flush();

                expect(adopted.firstLightCounts).toEqual({ adopted: 1, scanned: 0 });
                expect(adopted.lighting.exportChunk(0, 0)).toEqual(scanned.lighting.exportChunk(0, 0));
            });
        });

        describe('from a whole-chunk worker', () => {
            let workerChunk: Chunk | undefined;
            const workerLight = worldOf(undefined);

            beforeAll(async () => {
                const generator = new DataDrivenGenerator({
                    registries,
                    chunks: {
                        pipeline: defaultChunkPipeline(),
                        workers: 1,
                        onUnavailable: (reason) => {
                            throw new Error(reason);
                        }
                    }
                });
                const overworld = generator.forStem({
                    noiseSettings: 'minecraft:overworld',
                    biomeSource: { type: 'minecraft:multi_noise', preset: 'minecraft:overworld' },
                    dimension: Dimensions.Overworld
                });
                overworld.useLightProperties?.(Dimensions.Overworld.id, {
                    hasSkyLight: true,
                    lightOf: (runtimeId) => workerLight.lightPropertiesOfRuntimeId(runtimeId)
                });

                try {
                    workerChunk = await overworld.generateChunk(0, 0, SEED);
                } finally {
                    generator.stopGenerating();
                }
            }, CHUNK_TIMEOUT);

            it('arrives through forStem with the light a whole-chunk worker computed', () => {
                const scanned = worldOf(workerChunk);
                const adopted = worldOf(workerChunk, () => workerChunk?.takeFirstLight());
                scanned.onChunkLoaded(0, 0);
                adopted.onChunkLoaded(0, 0);
                scanned.lighting.flush();
                adopted.lighting.flush();

                expect(adopted.firstLightCounts).toEqual({ adopted: 1, scanned: 0 });
                expect(adopted.lighting.exportChunk(0, 0)).toEqual(scanned.lighting.exportChunk(0, 0));
            });
        });
    });

    it("answers an explorer map's biome and structure lookups through forStem as itself", () => {
        // A world holds the per-stem view rather than the generator, so a lookup the view does not
        // forward is one the world never has: maps came out blank before it forwarded these.
        const overworld = terrainOnly.forStem({
            noiseSettings: 'minecraft:overworld',
            biomeSource: { type: 'minecraft:multi_noise', preset: 'minecraft:overworld' },
            dimension: Dimensions.Overworld
        });

        for (const [x, z] of [
            [0, 0],
            [-448, -192],
            [1000, 37]
        ] as const) {
            expect(overworld.biomeAt?.(x, 63, z, SEED)).toBe(terrainOnly.biomeAt(x, 63, z, SEED));
        }
        expect(overworld.structureStartsContaining?.({ x: 0, y: 64, z: 0 }, SEED)).toEqual(
            terrainOnly.structureStartsContaining({ x: 0, y: 64, z: 0 }, SEED)
        );
    });

    it(
        'reuses terrain scratch across seeds and chunks without changing fresh-generator results',
        async () => {
            const registries = loadJavaWorldgenRegistries(sources!);
            const fresh = new DataDrivenGenerator({ registries, decorate: false, carve: false });

            const mine = await terrainOnly.generateChunk(1, -2, SEED);
            const reused = await terrainOnly.generateChunk(-6, 7, SEED + 1n);
            const freshResult = await fresh.generateChunk(-6, 7, SEED + 1n);

            expect(columnOf(reused, 7, 9)).not.toEqual(columnOf(mine, 7, 9));
            expect(reused.networkSerialize().equals(freshResult.networkSerialize())).toBe(true);
        },
        CHUNK_TIMEOUT
    );

    it(
        'names a real biome in every section rather than the plains constant',
        async () => {
            const chunk = await terrainOnly.generateChunk(0, 0, SEED);
            const ids = new Set<number>();
            for (let y = chunk.getMinY(); y <= chunk.getMaxY(); y += 4) ids.add(chunk.getBiome(0, y, 0));

            expect(ids.size).toBeGreaterThan(0);
            expect([...ids].every((id) => Number.isInteger(id) && id >= 0)).toBe(true);
            // A chunk whose every biome is plains would mean the source was never consulted.
            expect([...ids]).not.toEqual([PLAINS_BIOME]);
        },
        CHUNK_TIMEOUT
    );

    it(
        'places every Java state the terrain produced',
        async () => {
            await terrainOnly.generateChunk(0, 0, SEED);

            expect(terrainOnly.unmappedStates(SEED)).toEqual([]);
        },
        CHUNK_TIMEOUT
    );

    it(
        'hands a chunk the fluid Java ticks after generating it, all of it on fluid in that chunk',
        async () => {
            // Aquifer water the caves cut through: the fill and the carvers mark some of it.
            const carved = new DataDrivenGenerator({ registries, decorate: false });
            const seed = 2934897987023934859n;

            let ticks = 0;
            for (const [cx, cz] of [
                [100, -60],
                [101, -60],
                [100, -59],
                [101, -59]
            ] as const) {
                const chunk = await carved.generateChunk(cx, cz, seed);
                for (const tick of chunk.getPendingFluidTicks()) {
                    expect([tick.x >> 4, tick.z >> 4]).toEqual([cx, cz]);
                    expect(tick.delay).toBe(0);
                    expect(chunk.getBlock(tick.x & 15, tick.y, tick.z & 15).name).toMatch(/water|lava/);
                    ticks++;
                }
                // With no features, every tick is a fill or carver mark for post-processing, which
                // also asks for the block's shape update.
                expect(chunk.getPendingShapeUpdates()).toEqual(
                    chunk.getPendingFluidTicks().map(({ x, y, z }) => ({ x, y, z }))
                );
            }
            expect(ticks).toBeGreaterThan(0);
        },
        CHUNK_TIMEOUT
    );

    it(
        'carves caves into the terrain',
        async () => {
            const registries = loadJavaWorldgenRegistries(sources!);
            const carved = new DataDrivenGenerator({ registries, decorate: false });

            const plain = await terrainOnly.generateChunk(4, 4, SEED);
            const withCaves = await carved.generateChunk(4, 4, SEED);

            let opened = 0;
            for (let x = 0; x < 16; x++) {
                for (let z = 0; z < 16; z++) {
                    for (let y = -60; y < 60; y++) {
                        if (
                            plain.getBlock(x, y, z).name !== 'minecraft:air' &&
                            withCaves.getBlock(x, y, z).name === 'minecraft:air'
                        ) {
                            opened++;
                        }
                    }
                }
            }

            expect(opened).toBeGreaterThan(0);
        },
        CHUNK_TIMEOUT
    );

    it(
        'runs the surface rule again under a cave mouth that took a grass block',
        async () => {
            const registries = loadJavaWorldgenRegistries(sources!);
            const carved = new DataDrivenGenerator({ registries, decorate: false });

            // Chunk 205,200 of this seed is plains with 36 grass blocks under a cave mouth.
            const plain = await terrainOnly.generateChunk(205, 200, SEED);
            const withCaves = await carved.generateChunk(205, 200, SEED);

            const exposed: string[] = [];
            for (let x = 0; x < 16; x++) {
                for (let z = 0; z < 16; z++) {
                    for (let y = plain.getMinY() + 1; y <= plain.getMaxY(); y++) {
                        if (plain.getBlock(x, y, z).name !== 'minecraft:grass_block') continue;
                        if (withCaves.getBlock(x, y, z).name === 'minecraft:grass_block') continue;
                        if (plain.getBlock(x, y - 1, z).name !== 'minecraft:dirt') continue;

                        // The carve may have taken the block below as well, which leaves the
                        // opening and nothing to re-surface.
                        const below = withCaves.getBlock(x, y - 1, z).name;
                        if (below === 'minecraft:air' || below === 'minecraft:water') continue;
                        exposed.push(below);
                    }
                }
            }

            expect(exposed.length).toBeGreaterThan(0);
            expect([...new Set(exposed)]).toEqual(['minecraft:grass_block']);
        },
        CHUNK_TIMEOUT
    );

    it(
        'decorates a chunk',
        async () => {
            const registries = loadJavaWorldgenRegistries(sources!);
            const decorated = new DataDrivenGenerator({ registries, carve: false });

            const plain = await terrainOnly.generateChunk(8, -8, SEED);
            const full = await decorated.generateChunk(8, -8, SEED);

            let changed = 0;
            for (let x = 0; x < 16; x++) {
                for (let z = 0; z < 16; z++) {
                    for (let y = -64; y < 200; y++) {
                        if (plain.getBlock(x, y, z).name !== full.getBlock(x, y, z).name) changed++;
                    }
                }
            }

            expect(changed).toBeGreaterThan(0);
        },
        CHUNK_TIMEOUT
    );

    /** Every block of the chunk whose name contains a fragment, counted by name. */
    const census = (chunk: Chunk, fragment: string): Map<string, number> => {
        const counts = new Map<string, number>();
        for (let x = 0; x < 16; x++) {
            for (let z = 0; z < 16; z++) {
                for (let y = chunk.getMinY(); y <= chunk.getMaxY(); y++) {
                    const name = chunk.getBlock(x, y, z).name;
                    if (name.includes(fragment)) counts.set(name, (counts.get(name) ?? 0) + 1);
                }
            }
        }
        return counts;
    };

    // These two chunks sit far enough inside their biome that all nine chunks of the decoration
    // neighborhood are the same biome, so nothing a neighbor lists can reach them either.
    const ICE_SPIKES_CHUNK = [-228, 64] as const;
    const TAIGA_CHUNK = [-516, -434] as const;

    it(
        'grows no tree on an ice spikes chunk',
        async () => {
            const registries = loadJavaWorldgenRegistries(sources!);
            const decorated = new DataDrivenGenerator({ registries, structures: false });
            const chunk = await decorated.generateChunk(...ICE_SPIKES_CHUNK, SEED);

            expect(chunk.getBiome(8, 70, 8)).toBe(bedrockBiomeIdOf('minecraft:ice_spikes'));
            expect([...census(chunk, '_log').keys()]).toEqual([]);
            expect([...census(chunk, 'leaves').keys()]).toEqual([]);
        },
        CHUNK_TIMEOUT
    );

    it(
        'grows one species of tree on a taiga chunk',
        async () => {
            const registries = loadJavaWorldgenRegistries(sources!);
            const decorated = new DataDrivenGenerator({ registries, structures: false });
            const chunk = await decorated.generateChunk(...TAIGA_CHUNK, SEED);
            const logs = census(chunk, '_log');

            expect(chunk.getBiome(8, 70, 8)).toBe(bedrockBiomeIdOf('minecraft:taiga'));
            // A vanilla chunk holds one or two species. Seven is what running every biome's
            // features in every chunk looked like.
            expect(logs.size).toBeGreaterThan(0);
            expect(logs.size).toBeLessThanOrEqual(2);
            expect([...logs.keys()]).toContain('minecraft:spruce_log');
        },
        CHUNK_TIMEOUT
    );

    it(
        'finishes the chunk it had started and refuses the ones queued behind it',
        async () => {
            const registries = loadJavaWorldgenRegistries(sources!);
            const stopping = new DataDrivenGenerator({
                registries,
                decorate: false,
                carve: false,
                concurrency: 1
            });

            // Asked for in one turn, the way the start region asks for a batch: at `idle`, because
            // `immediate` requests may use a reserve past the depth.
            const inFlight = stopping.generateChunk(0, 0, SEED, undefined, { urgency: 'idle' });
            // Settled up front, because a shutdown refuses the queue the moment it is called
            // and a rejection nobody is waiting on yet is an unhandled one.
            const queued = Promise.allSettled([
                stopping.generateChunk(1, 0, SEED, undefined, { urgency: 'idle' }),
                stopping.generateChunk(2, 0, SEED, undefined, { urgency: 'idle' })
            ]);

            // One turn of the event loop, so the first request is past the front of the queue
            // and generating. That is the state a shutdown finds, and the one a half-built
            // chunk could come out of.
            await new Promise((resolve) => setImmediate(resolve));
            stopping.stopGenerating();

            expect((await inFlight).getHighestBlockAt(0, 0)).not.toBeNull();
            for (const result of await queued) {
                expect(result.status === 'rejected' && result.reason).toBeInstanceOf(GenerationStopped);
            }
        },
        CHUNK_TIMEOUT
    );

    it(
        'refuses everything past the depth it is building at, however large the batch',
        async () => {
            const registries = loadJavaWorldgenRegistries(sources!);
            const depth = 3;
            const stopping = new DataDrivenGenerator({
                registries,
                decorate: false,
                carve: false,
                concurrency: depth
            });

            // Thirty-two in one turn, which is what the start region asks for.
            const batch = Promise.allSettled(
                Array.from({ length: 32 }, (_entry, index) =>
                    stopping.generateChunk(index, 7, SEED, undefined, { urgency: 'idle' })
                )
            );
            await new Promise((resolve) => setImmediate(resolve));
            stopping.stopGenerating();

            const settled = await batch;
            const refused = settled.filter(
                (result) => result.status === 'rejected' && result.reason instanceof GenerationStopped
            );

            // Everything past the depth is dropped, which is what takes a cold preload's
            // shutdown from twenty-two seconds to under one.
            expect(refused).toHaveLength(settled.length - depth);
            expect(settled.filter((result) => result.status === 'fulfilled')).toHaveLength(depth);
        },
        CHUNK_TIMEOUT
    );

    it(
        'leaves no refusal for nobody to catch, the way the start region asks for a batch',
        async () => {
            // `World.preloadSpawnRegion` asks for thirty-two in one turn through `Promise.all`
            // over an async function that catches `GenerationStopped` itself. The server runs
            // with `--unhandled-rejections=strict`, so a refusal nothing is awaiting kills the
            // process, and refusing the whole queue the instant the stop arrives is exactly the
            // shape that produces one. This mirrors the real caller and fails the run if one
            // escapes, because Vitest reports an unhandled rejection as a run error.
            const registries = loadJavaWorldgenRegistries(sources!);
            const stopping = new DataDrivenGenerator({ registries, decorate: false, carve: false });

            const preloadChunk = async (x: number, z: number): Promise<boolean> => {
                try {
                    await stopping.generateChunk(x, z, SEED, undefined, { urgency: 'idle' });
                    return true;
                } catch (error: unknown) {
                    if (error instanceof GenerationStopped) return false;
                    throw error;
                }
            };

            const batch = Promise.all(Array.from({ length: 32 }, (_entry, index) => preloadChunk(index, -11)));
            await new Promise((resolve) => setImmediate(resolve));
            stopping.stopGenerating();

            const loaded = await batch;
            expect(loaded.filter((generated) => generated).length).toBeLessThan(loaded.length);

            // A few turns for anything still floating to be reported before the test ends.
            for (let turn = 0; turn < 4; turn++) await new Promise((resolve) => setImmediate(resolve));
        },
        CHUNK_TIMEOUT
    );

    it(
        'fills each terrain tile of a view once when the view is requested nearest first',
        async () => {
            // The order a player session drains its view in: nearest first, which jumps between
            // the four sides of each ring, so the tiles one chunk reads were built many requests ago.
            const radius = 5;
            const view: [number, number][] = [];
            for (let dx = -radius; dx <= radius; dx++) {
                for (let dz = -radius; dz <= radius; dz++)
                    if (dx * dx + dz * dz <= radius * radius) view.push([dx, dz]);
            }
            view.sort(([ax, az], [bx, bz]) => ax * ax + az * az - (bx * bx + bz * bz));

            const fills = new Map<string, number>();
            const generator = new DataDrivenGenerator({
                registries,
                carve: false,
                structures: false,
                onTerrainTileBuild: (_dimension, _seed, cx, cz) =>
                    fills.set(`${cx},${cz}`, (fills.get(`${cx},${cz}`) ?? 0) + 1)
            });
            for (const [x, z] of view) await generator.generateChunk(x, z, SEED);
            generator.stopGenerating();

            expect([...fills].filter(([, count]) => count > 1)).toEqual([]);
        },
        CHUNK_TIMEOUT * 4
    );

    /**
     * Has a generator build its pipeline for a tile, then watches the climate searches its biome
     * source makes from there on, for single cells and for whole columns.
     */
    const watchClimateSearches = async (generator: DataDrivenGenerator, tileX: number, tileZ: number) => {
        const bound = vi.spyOn(MultiNoiseBiomeSource.prototype, 'resolver');
        await generator.buildTerrainTile(tileX, tileZ, SEED, []);
        const source = bound.mock.contexts[0];
        bound.mockRestore();
        if (!(source instanceof MultiNoiseBiomeSource)) throw new Error('the overworld bound no climate source');
        return { cells: vi.spyOn(source.parameters, 'find'), columns: vi.spyOn(source.parameters, 'findColumn') };
    };

    it('reads the biomes of a feature pass from the cells its terrain tiles carry', async () => {
        const center = { x: 10, z: 4 };
        const builder = new DataDrivenGenerator({ registries });
        const tiles = [];
        for (const dx of [-1, 0, 1]) {
            for (const dz of [-1, 0, 1]) {
                tiles.push((await builder.buildTerrainTile(center.x + dx, center.z + dz, SEED, [])).payload);
            }
        }

        const generator = new DataDrivenGenerator({ registries });
        const searches = await watchClimateSearches(generator, center.x + 64, center.z);

        generator.buildFeatureTile(center.x, center.z, SEED, tiles);

        // The nine tiles carry every cell of their chunks, so no column is searched again. What is
        // left is a cell for each jittered lookup that reaches past the tiles or past their heights.
        expect(searches.columns).not.toHaveBeenCalled();
        expect(searches.cells.mock.calls.length).toBeLessThan(tiles.length * 16);
    });

    it("looks a source chunk's biome up for its carvers only where the biomes list different ones", async () => {
        const plains = registries.biomes.get('minecraft:plains');
        if (!isRecord(plains)) throw new Error('the datapack has no plains');
        const biomes = new Map(registries.biomes).set('minecraft:plains', { ...plains, carvers: [] });
        const searchedCells = async (generator: DataDrivenGenerator): Promise<number> => {
            const searches = await watchClimateSearches(generator, 200, 0);
            await generator.buildTerrainTile(3, 5, SEED, []);
            return searches.cells.mock.calls.length;
        };

        const alike = await searchedCells(new DataDrivenGenerator({ registries }));
        const different = await searchedCells(new DataDrivenGenerator({ registries: { ...registries, biomes } }));

        // A tile asks for the carvers of the 17 by 17 source chunks around it, by the cell at each one's
        // corner. The biome columns the tile reads anyway hold four of those corners.
        expect(different - alike).toBe(17 * 17 - 4);
    });

    describe('the biomes of a chunk generated on this thread', () => {
        const side = 3;
        /** The biome columns the terrain passes read: their own chunk's and the ring around it. */
        const readColumns = new Set<string>();
        let columnSearches = 0;
        let cellSearches = 0;

        // Generating the block is the slow part and the only thing the assertion waits on.
        beforeAll(
            async () => {
                const generator = new DataDrivenGenerator({
                    registries,
                    onTerrainTileBuild: (_dimension, _seed, cx, cz) => {
                        for (let quartX = cx * 4 - 1; quartX <= cx * 4 + 4; quartX++) {
                            for (let quartZ = cz * 4 - 1; quartZ <= cz * 4 + 4; quartZ++) {
                                readColumns.add(`${quartX},${quartZ}`);
                            }
                        }
                    }
                });
                const searches = await watchClimateSearches(generator, 200, 0);
                readColumns.clear();

                for (let x = 0; x < side; x++) {
                    for (let z = 0; z < side; z++) await generator.generateChunk(x, z, SEED);
                }
                generator.stopGenerating();
                columnSearches = searches.columns.mock.calls.length;
                cellSearches = searches.cells.mock.calls.length;
            },
            CHUNK_TIMEOUT * side * side
        );

        it('are packed from the cells the terrain pass sampled, without searching the climate again', () => {
            // A pass finds the columns its neighbors searched, and decoration and translation search none.
            expect(columnSearches).toBe(readColumns.size);
            // Single cells are for structure starts, which ask about chunks that have no terrain yet,
            // and for jittered lookups past the dimension's heights. All of the block's together are
            // fewer than the cells of one chunk.
            expect(cellSearches).toBeLessThan((Dimensions.Overworld.height / 4) * 16);
        });
    });

    describe('the holders kept around a generated block', () => {
        const side = 7;
        const builds = new Map<string, number>();
        let retained = 0;

        // Generating the block is the slow part and the only thing the assertions wait on.
        beforeAll(
            async () => {
                const generator = new DataDrivenGenerator({
                    registries,
                    carve: false,
                    structures: false,
                    onTerrainTileBuild: (_dimension, _seed, cx, cz) =>
                        builds.set(`${cx},${cz}`, (builds.get(`${cx},${cz}`) ?? 0) + 1)
                });
                for (let x = 0; x < side; x++) {
                    for (let z = 0; z < side; z++) await generator.generateChunk(x, z, SEED);
                }
                // The pipeline is private; its retained set is the count this test is about.
                const pipelines: unknown = Reflect.get(generator, 'pipelines');
                if (!(pipelines instanceof Map)) throw new Error('the generator keeps no pipelines');
                for (const pipeline of pipelines.values()) {
                    const held: unknown = Reflect.get(pipeline, 'retained');
                    if (held instanceof Map) retained += held.size;
                }
                generator.stopGenerating();
            },
            CHUNK_TIMEOUT * side * side
        );

        it('lets go of every holder whose readers have all finished, and builds no tile twice', () => {
            // A chunk reads the terrain of the chunks within two of it, so the block keeps holders
            // over an 11 by 11 square. Only the inner 3 by 3 have every reader inside the block.
            const acquired = (side + 4) * (side + 4);
            const settled = (side - 4) * (side - 4);
            expect(retained).toBe(acquired - settled);
            expect([...builds.values()].filter((count) => count > 1)).toEqual([]);
        });
    });

    describe('what a stage pool keeps for the chunks it builds', () => {
        const FAR = 40;
        /** The keys the pool was asked to keep a result under, by the chunk that asked. */
        const kept = new Map<string, number>();
        let forgotten: string[] = [];

        // Two decorated chunks on a worker are the slow part; the assertion reads what was asked of the pool.
        beforeAll(async () => {
            const run = vi.spyOn(GenerationPool.prototype, 'run');
            const forget = vi.spyOn(GenerationPool.prototype, 'forget');
            const generator = new DataDrivenGenerator({
                registries,
                carve: false,
                structures: false,
                // Room for the holders of one chunk, so the second one takes the place of the first.
                retainedHolders: { initial: 25, max: 25 },
                stages: { pipeline: defaultChunkPipeline(), workers: 1 }
            });
            try {
                await generator.generateChunk(0, 0, SEED);
                await generator.generateChunk(FAR, 0, SEED);
                for (const [{ chunkX, keepResult }] of run.mock.calls) {
                    if (keepResult !== undefined) kept.set(keepResult.key, chunkX);
                }
                forgotten = forget.mock.calls.flatMap(([keys]) => keys);
            } finally {
                generator.stopGenerating();
                run.mockRestore();
                forget.mockRestore();
            }
        }, 2 * CHUNK_TIMEOUT);

        it('is let go of when the last holder of its chunk goes, and not before', () => {
            const keysAround = (center: number) =>
                [...kept].filter(([, chunkX]) => Math.abs(chunkX - center) <= 2).map(([key]) => key);

            expect(keysAround(FAR).length).toBeGreaterThan(0);
            expect(forgotten.toSorted()).toEqual(keysAround(0).toSorted());
        });
    });

    describe('the holder retention limit of views apart', () => {
        /**
         * Generates two views of radius 2, 40 chunks apart, one chunk of each in turn, the way two
         * players' sessions drain their views at once, and counts each tile's terrain fills.
         */
        const generateViews = async (retainedHolders: { initial: number; max: number }) => {
            const fills = new Map<string, number>();
            const generator = new DataDrivenGenerator({
                registries,
                carve: false,
                structures: false,
                retainedHolders,
                onTerrainTileBuild: (_dimension, _seed, cx, cz) =>
                    fills.set(`${cx},${cz}`, (fills.get(`${cx},${cz}`) ?? 0) + 1)
            });
            const view: [number, number][] = [];
            for (let dx = -2; dx <= 2; dx++) {
                for (let dz = -2; dz <= 2; dz++) if (dx * dx + dz * dz <= 4) view.push([dx, dz]);
            }
            view.sort(([ax, az], [bx, bz]) => ax * ax + az * az - (bx * bx + bz * bz));
            for (const [x, z] of view) {
                await generator.generateChunk(x, z, SEED);
                await generator.generateChunk(x + 40, z, SEED);
            }
            let limit = 0;
            // The pipeline is private; its retention limit is what this test is about.
            const pipelines: unknown = Reflect.get(generator, 'pipelines');
            if (!(pipelines instanceof Map)) throw new Error('the generator keeps no pipelines');
            for (const pipeline of pipelines.values()) {
                const retention: unknown = Reflect.get(pipeline, 'retention');
                const value: unknown = retention instanceof Object ? Reflect.get(retention, 'limit') : undefined;
                if (typeof value === 'number') limit = value;
            }
            generator.stopGenerating();
            const refills = [...fills.values()].reduce((total, count) => total + count - 1, 0);
            return { refills, limit };
        };

        let fixed: { refills: number; limit: number };
        let growing: { refills: number; limit: number };
        beforeAll(async () => {
            fixed = await generateViews({ initial: 24, max: 24 });
            growing = await generateViews({ initial: 24, max: 512 });
        }, CHUNK_TIMEOUT * 52);

        it('grows when a holder it evicted is asked for again, and fills fewer tiles twice', () => {
            // Each view keeps more holders open than 24, so the fixed limit makes them evict one
            // another's frontier and fill those tiles again.
            expect(fixed.refills).toBeGreaterThan(0);
            expect(fixed.limit).toBe(24);
            expect(growing.limit).toBeGreaterThan(24);
            expect(growing.refills).toBeLessThan(fixed.refills);
            // One step of growth per holder asked for again, so it grows no further than it refilled.
            expect(growing.limit - 24).toBeLessThanOrEqual(growing.refills);
        });
    });

    it(
        'refuses a request made after the shutdown, for a world it had never been asked about',
        async () => {
            const registries = loadJavaWorldgenRegistries(sources!);
            const stopping = new DataDrivenGenerator({ registries, decorate: false, carve: false });
            stopping.stopGenerating();

            await expect(stopping.generateChunk(0, 0, SEED + 1n)).rejects.toBeInstanceOf(GenerationStopped);
        },
        CHUNK_TIMEOUT
    );
});
