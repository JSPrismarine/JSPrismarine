/**
 * One level, several dimensions, one save: what `Level` owns and what it hands to its worlds.
 *
 * Over a real LevelDB in a scratch folder, because the save-level state is the point: one
 * `level.dat` and one provider record for every dimension, and a second level over the same
 * folder reading back what the first wrote.
 */
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type { Logger } from '@jsprismarine/logger';
import { Vector3 } from '@jsprismarine/math';
import { Generator as GeneratorType } from '@jsprismarine/minecraft';
import type { DimensionTypeDefinition, LevelStem } from '@jsprismarine/worldgen';
import { OVERWORLD_STEM_ID } from '@jsprismarine/worldgen';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Config } from '../config/Config';
import type Server from '../Server';
import { inertEntityRuntime, testContent } from '../testing/entityServer';
import { testKernel } from '../testing/kernel.test.helper';
import { TEST_GENERATOR_KIND } from '../testing/level';
import { stub } from '../testing/stub.test.helper';
import Chunk from './chunk/Chunk';
import { Dimensions, FIRST_CUSTOM_DIMENSION_ID } from './DimensionType';
import type { DimensionType } from './DimensionType';
import { GameRules } from './GameRuleManager';
import type { Generator } from './Generator';
import { GeneratorFactories } from './GeneratorFactories';
import { Level } from './Level';
import { DimensionTravel } from './portal/DimensionTravel';
import type { LevelOptions } from './Level';
import { readLevelDat } from './providers/leveldb/LevelDat';
import LevelDB, { JAVA_DATA_VERSION_TAG } from './providers/leveldb/LevelDB';
import { DEFAULT_JAVA_DATA_TARGET } from '@jsprismarine/packs/javaDataTarget';
import type { JavaDataTarget } from '@jsprismarine/packs/javaDataTarget';
import { ChunkCompletionQueue } from './ChunkCompletionQueue';

const NETHER_STEM_ID = 'minecraft:the_nether';

/** A dimension the Bedrock overlay has no row for, so the level has to give it an id. */
const SKY_STEM_ID = 'mypack:sky';
const SKY_TYPE_ID = 'mypack:sky_type';

/** A second custom dimension, so the ids can be seen to count up in stem order. */
const CAVES_STEM_ID = 'mypack:caves';
const CAVES_TYPE_ID = 'mypack:caves_type';

const stemOf = (type: string): LevelStem => ({ type, generator: { type: TEST_GENERATOR_KIND, settings: undefined } });

/** The Overworld's type under another id, with the one attribute the announcement reads. */
const skyType: DimensionTypeDefinition = {
    ...Dimensions.Overworld.java,
    attributes: new Map([['minecraft:visual/cloud_height', 192.33]])
};

/** The Nether's type under another id, with no clouds and a ceiling. */
const cavesType: DimensionTypeDefinition = { ...Dimensions.Nether.java, attributes: new Map() };

const STEMS: ReadonlyMap<string, LevelStem> = new Map([
    [OVERWORLD_STEM_ID, stemOf(Dimensions.Overworld.id)],
    [NETHER_STEM_ID, stemOf(Dimensions.Nether.id)],
    [SKY_STEM_ID, stemOf(SKY_TYPE_ID)],
    [CAVES_STEM_ID, stemOf(CAVES_TYPE_ID)]
]);

const DIMENSION_TYPES: ReadonlyMap<string, DimensionTypeDefinition> = new Map([
    [Dimensions.Overworld.id, Dimensions.Overworld.java],
    [Dimensions.Nether.id, Dimensions.Nether.java],
    [SKY_TYPE_ID, skyType],
    [CAVES_TYPE_ID, cavesType]
]);

let scratch: string;

/**
 * @param preloadRadius - How far around spawn an enabling world generates. Zero, the default,
 *   keeps the start region out of every test but the one about it.
 */
const testServer = (preloadRadius = 0, random: () => number = Math.random): Server => {
    // A rule change posts on the server's bus, so the level needs one even with nobody listening.
    const kernel = testKernel();
    const server: Server = stub<Server>({
        getKernel: () => kernel,
        getLogger: () =>
            stub<Logger>({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {}, verbose: () => {} }),
        getConfig: () => stub<Config>({ getPreloadRadius: () => preloadRadius, getEntityTrackingInterval: () => 20 }),
        getChunkCompletionQueue: () => new ChunkCompletionQueue(),
        getContent: () => testContent(),
        getEntityRuntime: () => inertEntityRuntime(),
        getRandom: () => random,
        // The tick asks every world for its portal contacts; nothing here stands in one.
        getDimensionTravel: () => new DimensionTravel(server)
    });
    return server;
};

/**
 * Empty chunks in the dimension asked for, and dry land at every column so the spawn search
 * settles on its first candidate without generating anything.
 */
const emptyGenerator = (dimension: DimensionType): Generator => ({
    generateChunk: async (cx, cz) => new Chunk(cx, cz, new Map(), dimension),
    surfaceAt: () => ({ y: 64, name: 'minecraft:stone' })
});

/**
 * A level over a scratch folder whose factory counts what it built, by dimension type id.
 *
 * @param generatorFor - What the factory builds for each dimension. Defaults to empty chunks
 *   over dry land.
 */
const buildLevel = (
    name: string,
    options: Partial<LevelOptions> = {},
    generatorFor = emptyGenerator,
    server = testServer()
) => {
    const folder = path.join(scratch, name);
    const provider = new LevelDB(folder, server);
    const builds = new Map<string, number>();
    const factories = new GeneratorFactories([
        {
            kind: TEST_GENERATOR_KIND,
            build: (context) => {
                builds.set(context.dimension.id, (builds.get(context.dimension.id) ?? 0) + 1);
                return generatorFor(context.dimension);
            }
        }
    ]);

    const level = new Level({
        id: randomUUID(),
        name,
        path: folder,
        server,
        provider,
        seed: 1234n,
        stems: STEMS,
        dimensionTypes: DIMENSION_TYPES,
        factories,
        worldgen: () => {
            throw new Error('this level never reads the Java registries');
        },
        ...options
    });

    return { level, provider, builds, folder };
};

beforeEach(() => {
    scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'jsp-level-'));
});

afterEach(() => {
    fs.rmSync(scratch, { recursive: true, force: true });
});

describe('Level', () => {
    describe('its Java data version', () => {
        const newer: JavaDataTarget = {
            release: '26.4-snapshot-8',
            format: [127, 0],
            dataVersion: DEFAULT_JAVA_DATA_TARGET.dataVersion + 1
        };
        const storedVersion = (folder: string): number | undefined =>
            readLevelDat(folder)?.root.getNumber(JAVA_DATA_VERSION_TAG, -1);

        it('records the target data version in level.dat when it saves', async () => {
            const { level, folder } = buildLevel('java-record');
            await level.enable();
            await level.saveLevelData();
            await level.disable();

            expect(storedVersion(folder)).toBe(DEFAULT_JAVA_DATA_TARGET.dataVersion);
        });

        it('refuses to open a save recorded by a newer target, and opens it under that target or a newer one', async () => {
            const saved = buildLevel('java-downgrade', { javaTarget: newer });
            await saved.level.enable();
            await saved.level.saveLevelData();
            await saved.level.disable();
            expect(storedVersion(saved.folder)).toBe(newer.dataVersion);

            await expect(buildLevel('java-downgrade').level.enable()).rejects.toThrowError(
                `the world java-downgrade was saved with Java data version ${newer.dataVersion}, newer than Java ${DEFAULT_JAVA_DATA_TARGET.release} (${DEFAULT_JAVA_DATA_TARGET.dataVersion})`
            );

            const reopened = buildLevel('java-downgrade', { javaTarget: newer });
            await reopened.level.enable();
            await reopened.level.disable();
        });

        it('raises the recorded version when it opens, before any chunk of the newer target is durable', async () => {
            const older: JavaDataTarget = { ...DEFAULT_JAVA_DATA_TARGET, dataVersion: 4997 };
            const saved = buildLevel('java-bound', { javaTarget: older });
            await saved.level.enable();
            await saved.level.saveLevelData();
            await saved.level.disable();
            expect(storedVersion(saved.folder)).toBe(older.dataVersion);

            const upgraded = buildLevel('java-bound', { javaTarget: newer });
            await upgraded.level.enable();
            // No save has run: a crash from here on leaves a bound no older than the chunks.
            expect(storedVersion(upgraded.folder)).toBe(newer.dataVersion);
            await upgraded.level.disable();

            await expect(buildLevel('java-bound', { javaTarget: older }).level.enable()).rejects.toThrowError(
                'newer than Java'
            );
        });

        it('opens a save recorded by an older target and records the newer version on save', async () => {
            const older: JavaDataTarget = { ...DEFAULT_JAVA_DATA_TARGET, dataVersion: 4997 };
            const saved = buildLevel('java-upgrade', { javaTarget: older });
            await saved.level.enable();
            await saved.level.saveLevelData();
            await saved.level.disable();

            const upgraded = buildLevel('java-upgrade');
            await upgraded.level.enable();
            await upgraded.level.saveLevelData();
            await upgraded.level.disable();

            expect(storedVersion(upgraded.folder)).toBe(DEFAULT_JAVA_DATA_TARGET.dataVersion);
        });
    });

    describe('its dimensions', () => {
        it('needs an Overworld stem and a type for every stem', () => {
            expect(() =>
                buildLevel('no-overworld', { stems: new Map([[NETHER_STEM_ID, stemOf('minecraft:the_nether')]]) })
            ).toThrowError('has no minecraft:overworld stem');
            expect(() =>
                buildLevel('no-type', { stems: new Map([[OVERWORLD_STEM_ID, stemOf('mypack:missing')]]) })
            ).toThrowError('names the dimension type mypack:missing, which is not loaded');
        });

        it('refuses two stems that bind one dimension type, naming both', () => {
            expect(() =>
                buildLevel('shared-type', {
                    stems: new Map([
                        [OVERWORLD_STEM_ID, stemOf(Dimensions.Overworld.id)],
                        [NETHER_STEM_ID, stemOf(Dimensions.Nether.id)],
                        [SKY_STEM_ID, stemOf(Dimensions.Nether.id)]
                    ])
                })
            ).toThrowError(
                'The minecraft:the_nether and mypack:sky stems of level shared-type both bind the dimension type minecraft:the_nether; a type backs one dimension per level'
            );
        });

        it('builds a dimension once and answers the same world every time after', async () => {
            const { level, builds } = buildLevel('lazy');
            await level.enable();
            expect(level.loadedWorld(NETHER_STEM_ID)).toBeUndefined();

            // Two overlapping first requests share one build.
            const [first, second] = await Promise.all([level.world(NETHER_STEM_ID), level.world(NETHER_STEM_ID)]);
            const third = await level.world(NETHER_STEM_ID);

            expect(second).toBe(first);
            expect(third).toBe(first);
            expect(builds.get(Dimensions.Nether.id)).toBe(1);
            expect(level.loadedWorld(NETHER_STEM_ID)).toBe(first);
            expect([...level.worlds()]).toEqual([first]);

            // The world reaches the level and its stem, and took the dimension the stem names.
            expect(first.getLevel()).toBe(level);
            expect(first.getStem()).toBe(STEMS.get(NETHER_STEM_ID));
            expect(first.getDimension().id).toBe(Dimensions.Nether.id);
            expect(first.getSeed()).toBe(1234n);

            await level.disable();
        });

        it('tells an eachWorld listener of the worlds built so far and of each built later', async () => {
            const { level } = buildLevel('each-world', { load: new Map([[OVERWORLD_STEM_ID, 'eager']]) });
            await level.enable();
            const heard: string[] = [];
            const stop = level.eachWorld((world) => heard.push(world.getDimension().id));
            expect(heard).toEqual([Dimensions.Overworld.id]);

            // The Nether is built on its first visit, after the listener started.
            await level.world(NETHER_STEM_ID);
            expect(heard).toEqual([Dimensions.Overworld.id, Dimensions.Nether.id]);

            stop();
            await level.world(SKY_STEM_ID);
            expect(heard).toEqual([Dimensions.Overworld.id, Dimensions.Nether.id]);

            await level.disable();
        });

        it('builds an eager stem as it opens, before anything awaits', async () => {
            const { level, builds } = buildLevel('eager', { load: new Map([[OVERWORLD_STEM_ID, 'eager']]) });

            const enabling = level.enable();
            // Available at once, which is how `WorldManager` names the default world before the
            // start region has generated.
            const overworld = level.loadedWorld(OVERWORLD_STEM_ID);
            expect(overworld).toBeDefined();
            // Not yet among the worlds that tick, save and answer `getWorldByDimension`: those
            // are the ones whose enabling has finished.
            expect([...level.worlds()]).toEqual([]);
            expect(level.readyWorldOfType(Dimensions.Overworld.id)).toBeUndefined();
            // The content adapter does see it, since the mobs its start region generates read it.
            expect(level.builtWorldOfType(Dimensions.Overworld.id)).toBe(overworld);
            await enabling;

            expect([...level.worlds()]).toEqual([overworld]);
            expect(level.builtWorldOfType(Dimensions.Overworld.id)).toBe(overworld);
            expect(level.builtWorldOfType(Dimensions.Nether.id)).toBeUndefined();
            expect(builds).toEqual(new Map([[Dimensions.Overworld.id, 1]]));
            expect(await level.world(OVERWORLD_STEM_ID)).toBe(overworld);
            expect(level.loadedWorld(NETHER_STEM_ID)).toBeUndefined();

            await level.disable();
        });

        it('prepares the start region of an eager world and leaves a lazy one to its first visitor', async () => {
            // One chunk around spawn, so the preload is nine generated chunks per prepared world.
            const generated = new Map<string, number>();
            const searched = new Map<string, number>();
            const count = (counts: Map<string, number>, id: string) => counts.set(id, (counts.get(id) ?? 0) + 1);
            const { level } = buildLevel(
                'start-region',
                { load: new Map([[OVERWORLD_STEM_ID, 'eager']]) },
                (dimension) => ({
                    generateChunk: async (cx, cz) => {
                        count(generated, dimension.id);
                        return new Chunk(cx, cz, new Map(), dimension);
                    },
                    surfaceAt: () => {
                        count(searched, dimension.id);
                        return { y: 64, name: 'minecraft:stone' };
                    }
                }),
                testServer(1)
            );

            await level.enable();
            expect(searched.get(Dimensions.Overworld.id)).toBeGreaterThan(0);
            expect(generated.get(Dimensions.Overworld.id)).toBe(9);

            // Built on a first portal trip, inside a server tick: the arrival's chunks are the
            // travel path's to load, and a Nether spawn search would generate terrain nobody
            // is standing on.
            await level.world(NETHER_STEM_ID);
            expect(searched.get(Dimensions.Nether.id)).toBeUndefined();
            expect(generated.get(Dimensions.Nether.id)).toBeUndefined();

            await level.disable();
        });

        it('forgets a world whose enabling failed, so the next request builds it again', async () => {
            // Dry land everywhere except on the first look, so the Nether's spawn search fails
            // once while it is being enabled and succeeds when it is built again.
            let failures = 1;
            const { level, builds } = buildLevel(
                'retry',
                { load: new Map([[NETHER_STEM_ID, 'eager']]) },
                (dimension) => ({
                    ...emptyGenerator(dimension),
                    surfaceAt: () => {
                        if (dimension.id === Dimensions.Nether.id && failures-- > 0) throw new Error('no footing');
                        return { y: 64, name: 'minecraft:stone' };
                    }
                })
            );

            await expect(level.enable()).rejects.toThrowError('no footing');
            expect(level.loadedWorld(NETHER_STEM_ID)).toBeUndefined();
            expect([...level.worlds()]).toEqual([]);

            const nether = await level.world(NETHER_STEM_ID);
            expect(builds.get(Dimensions.Nether.id)).toBe(2);
            expect([...level.worlds()]).toEqual([nether]);

            await level.disable();
        });

        it('refuses a dimension no stem names, and a world before it is enabled', async () => {
            const { level } = buildLevel('refuses');

            await expect(level.world(OVERWORLD_STEM_ID)).rejects.toThrowError('is not enabled');

            await level.enable();
            await expect(level.world('minecraft:the_end')).rejects.toThrowError(
                'has no minecraft:the_end dimension. It has: minecraft:overworld, minecraft:the_nether, mypack:sky, mypack:caves'
            );
            await level.disable();
        });
    });

    describe('the clock', () => {
        it('advances once per tick however many worlds are loaded, and every world agrees', async () => {
            const { level } = buildLevel('clock');
            await level.enable();
            const overworld = await level.world(OVERWORLD_STEM_ID);
            const nether = await level.world(NETHER_STEM_ID);

            await level.update(1);
            await level.update(2);
            await level.update(3);

            expect(level.getTicks()).toBe(3);
            expect(overworld.getTicks()).toBe(3);
            expect(nether.getTicks()).toBe(3);

            // `/time set` through either world sets the one clock.
            nether.setDayTime(6000);
            expect(overworld.getDayTime()).toBe(6000);
            // The game clock keeps its count, since scheduled ticks are due by it.
            expect(overworld.getTicks()).toBe(3);

            await level.disable();
        });

        it('holds the time of day still while the day cycle rule is off, and the game clock runs on', async () => {
            const { level } = buildLevel('daylight');
            await level.enable();
            level.setDayTime(1000);

            level.getGameRuleManager().setGameRule(GameRules.DoDayLightCycle, false, true);
            await level.update(1);
            await level.update(2);
            expect(level.getDayTime()).toBe(1000);
            expect(level.getTicks()).toBe(2);

            level.getGameRuleManager().setGameRule(GameRules.DoDayLightCycle, true, true);
            await level.update(3);
            expect(level.getDayTime()).toBe(1001);
            expect(level.getTicks()).toBe(3);

            await level.disable();
        });

        it('holds the time of day still while a script paused the clock', async () => {
            const { level } = buildLevel('paused');
            await level.enable();
            level.setDayTime(500);

            level.setDayTimePaused(true);
            await level.update(1);
            expect(level.getDayTime()).toBe(500);

            level.setDayTimePaused(false);
            await level.update(2);
            expect(level.getDayTime()).toBe(501);
            expect(level.getTicks()).toBe(2);

            await level.disable();
        });
    });

    describe('the tick', () => {
        it('ticks every world in stem order and carries on past one that throws', async () => {
            const errors: unknown[] = [];
            const server = testServer();
            Object.assign(server, {
                getLogger: () =>
                    stub<Logger>({
                        info: () => {},
                        warn: () => {},
                        error: (message: unknown) => void errors.push(message),
                        debug: () => {},
                        verbose: () => {}
                    })
            });
            const { level } = buildLevel('isolation', {}, emptyGenerator, server);
            await level.enable();
            // Enabled out of stem order, so the order the tick walks is the stems' and not this one.
            const sky = await level.world(SKY_STEM_ID);
            const nether = await level.world(NETHER_STEM_ID);
            const overworld = await level.world(OVERWORLD_STEM_ID);

            // By dimension: every world of a level shares the level's name.
            const ticked: string[] = [];
            const failure = new Error('the overworld broke');
            vi.spyOn(overworld, 'update').mockImplementation(() => {
                ticked.push(overworld.getDimension().id);
                throw failure;
            });
            for (const world of [nether, sky]) {
                vi.spyOn(world, 'update').mockImplementation(() => void ticked.push(world.getDimension().id));
            }

            level.update(1);

            expect(ticked).toEqual([overworld, nether, sky].map((world) => world.getDimension().id));
            expect(new Set(ticked).size).toBe(3);
            expect(errors).toContain(failure);
            const named = errors.filter((message) => typeof message === 'string' && message.includes('failed tick'));
            expect(named).toEqual([expect.stringContaining(`/${overworld.getDimension().id}`)]);

            await level.disable();
        });
    });

    describe('the game rules and the weather', () => {
        it('uses the configured random source at Java weather booking points', async () => {
            const draws = [0, 0.5];
            const used: number[] = [];
            const server = testServer(0, () => {
                const next = draws[used.length];
                if (next === undefined) throw new Error('weather drew beyond the scripted values');
                used.push(next);
                return next;
            });
            const { level } = buildLevel('weather-random', {}, emptyGenerator, server);
            level.getWeather().set('clear', 0);
            level.getGameRuleManager().setGameRule(GameRules.DoWeatherCycle, true, true);

            level.getWeather().tick(1);

            expect(used).toEqual([0, 0.5]);
            expect(level.getWeather().saved()).toMatchObject({ thunderTime: 12_000, rainTime: 96_000 });

            // The next tick counts down the booked stretches. It does not draw again.
            level.getWeather().tick(2);
            expect(used).toHaveLength(2);
        });

        it('are one set for every world of the level', async () => {
            const { level } = buildLevel('shared');
            await level.enable();
            const overworld = await level.world(OVERWORLD_STEM_ID);
            const nether = await level.world(NETHER_STEM_ID);

            overworld.getGameRuleManager().setGameRule(GameRules.DoFireTick, false, true);
            expect(nether.getGameRuleManager().getGameRule(GameRules.DoFireTick)).toEqual([false, true]);

            overworld.setWeather('rain');
            expect(nether.getWeather()).toBe('rain');
            // The Nether has no sky, so no position in it is rained on.
            expect(nether.isRainingAt(0, 64, 0)).toBe(false);

            await level.disable();
        });
    });

    describe('the save', () => {
        it('writes one level.dat and one record for the whole level, and reads them back', async () => {
            const { level, provider, folder } = buildLevel('saved');
            await level.enable();
            const overworld = await level.world(OVERWORLD_STEM_ID);
            await level.world(NETHER_STEM_ID);

            overworld.setSpawnPosition(new Vector3(12, 70, -8));
            overworld.getGameRuleManager().setGameRule(GameRules.DoFireTick, false, true);
            level.setTicks(777);
            level.setDayTime(500);
            await level.save();

            // The Overworld's spawn is the level's, Bedrock's `SpawnX/Y/Z`.
            expect(level.getSpawn()).toEqual(new Vector3(12, 70, -8));

            const levelDat = readLevelDat(folder);
            expect(levelDat).not.toBeNull();
            expect(levelDat?.root.getNumber('SpawnX', Number.NaN)).toBe(12);
            expect(levelDat?.root.getNumber('SpawnY', Number.NaN)).toBe(70);
            expect(levelDat?.root.getNumber('SpawnZ', Number.NaN)).toBe(-8);
            expect(levelDat?.root.getLong('Time', -1n)).toBe(500n);
            expect(levelDat?.root.getLong('currentTick', -1n)).toBe(777n);
            expect(levelDat?.root.getNumber('Generator', -1)).toBe(GeneratorType.OVERWORLD);
            expect(levelDat?.root.getNumber('NetherScale', -1)).toBe(Dimensions.Nether.java.coordinateScale);

            const record = await provider.readWorldData();
            expect(record?.worldGenSettings?.seed).toBe('1234');
            expect(Object.keys(record?.worldGenSettings?.dimensions ?? {})).toEqual([...STEMS.keys()]);
            expect(fs.readdirSync(folder).filter((entry) => entry === 'level.dat')).toHaveLength(1);
            await level.disable();

            // A second level over the same folder, as a restart.
            const reopened = buildLevel('saved');
            await reopened.level.enable();
            expect(reopened.level.getSpawn()).toEqual(new Vector3(12, 70, -8));
            // The clocks carry on from `currentTick` and `Time` rather than starting the day over.
            expect(reopened.level.getTicks()).toBe(777);
            expect(reopened.level.getDayTime()).toBe(500);
            expect(reopened.level.getGameRuleManager().getGameRule(GameRules.DoFireTick)).toEqual([false, true]);
            // The spawn is known, so the Overworld opens without a search.
            const back = await reopened.level.world(OVERWORLD_STEM_ID);
            expect(back.getKnownSpawnPosition()).toEqual(new Vector3(12, 70, -8));
            await reopened.level.disable();
        });

        it('keeps its maps and the structures explorer maps point at across a restart', async () => {
            const { level } = buildLevel('maps');
            await level.enable();
            const overworld = await level.world(OVERWORLD_STEM_ID);
            const nether = await level.world(NETHER_STEM_ID);

            const treasure = {
                x: 300,
                z: -500,
                scale: 1,
                decorations: { '+': { type: 'minecraft:red_x', x: 300, z: -500, rotation: 180 } }
            };
            // One counter for the level, as Java's `idcounts` is, so two dimensions never share an id.
            expect([overworld.createMap(treasure), nether.createMap(treasure), overworld.createMap(treasure)]).toEqual([
                0, 1, 2
            ]);
            const saved = level.getMap(0);
            expect(saved?.dimension).toBe(overworld.getDimension().id);
            expect(level.getMap(1)?.dimension).toBe(nether.getDimension().id);
            const mansion = { dimension: 'minecraft:overworld', structure: 'minecraft:mansion', chunkX: 2, chunkZ: -3 };
            level.referenceStructure(mansion);
            await level.save();
            await level.disable();

            const reopened = buildLevel('maps');
            await reopened.level.enable();
            expect(reopened.level.getMap(0)).toEqual(saved);
            expect(reopened.level.nextMapId()).toBe(3);
            // The structures explorer maps point at stay taken, so a restart does not hand them out again.
            expect(reopened.level.isStructureReferenced(mansion)).toBe(true);
            expect(reopened.level.isStructureReferenced({ ...mansion, dimension: 'minecraft:the_nether' })).toBe(false);
            await reopened.level.disable();
        });

        it('keeps an experiment its config turned on in level.dat, so it stays on without the config', async () => {
            const { level } = buildLevel('experimental', { config: { experiments: ['gametest'] } });
            await level.enable();
            expect(level.getExperiments()).toEqual(['gametest']);
            await level.save();
            await level.disable();

            const reopened = buildLevel('experimental');
            await reopened.level.enable();
            expect(reopened.level.getExperiments()).toEqual(['gametest']);
            await reopened.level.disable();

            const plain = buildLevel('plain');
            await plain.level.enable();
            expect(plain.level.getExperiments()).toEqual([]);
            await plain.level.disable();
        });

        it('fails replay capture when the save pass cannot commit', async () => {
            const { level, provider } = buildLevel('capture-save-failure');
            await level.enable();

            const failure = new Error('provider write failed');
            const begin = provider.beginSavePass.bind(provider);
            const beginSavePass = vi.spyOn(provider, 'beginSavePass').mockImplementation(() => {
                const pass = begin();
                pass.commit = async () => {
                    throw failure;
                };
                return pass;
            });
            try {
                await expect(level.captureReplayInitialState()).rejects.toBe(failure);
            } finally {
                beginSavePass.mockRestore();
                await level.disable();
            }
        });

        it('fails replay capture when the provider cannot write level.dat', async () => {
            const { level, provider } = buildLevel('capture-level-dat-failure');
            await level.enable();

            const failure = new Error('level.dat write failed');
            const saveLevelData = vi.spyOn(provider, 'saveLevelData').mockImplementation(() => {
                throw failure;
            });
            try {
                await expect(level.captureReplayInitialState()).rejects.toBe(failure);
            } finally {
                saveLevelData.mockRestore();
                await level.disable();
            }
        });

        it('fails replay capture when a loaded chunk could not be saved', async () => {
            const { level, provider } = buildLevel('capture-chunk-save-failure');
            await level.enable();
            const world = await level.world(OVERWORLD_STEM_ID);
            const chunk = await world.getChunk(0, 0);
            chunk.markChanged();

            const failure = new Error('chunk write failed');
            const begin = provider.beginSavePass.bind(provider);
            const beginSavePass = vi.spyOn(provider, 'beginSavePass').mockImplementation(() => {
                const pass = begin();
                pass.cutChunk = () => {
                    throw failure;
                };
                return pass;
            });
            try {
                await expect(level.captureReplayInitialState()).rejects.toBe(failure);
            } finally {
                beginSavePass.mockRestore();
                await level.disable();
            }
        });

        it('answers null for a player record the save has no entry for', async () => {
            const { level } = buildLevel('players');
            await level.enable();

            expect(await level.getPlayerData('nobody')).toBeNull();

            await level.disable();
        });

        it('keeps a fallback player record inside the player data folder whatever the key holds', async () => {
            const { level, provider } = buildLevel('player-keys');
            // A provider without player storage, so records go to the fallback JSON files.
            Object.defineProperty(provider, 'writePlayerData', { value: undefined });
            Object.defineProperty(provider, 'readPlayerData', { value: undefined });
            await level.enable();
            const folder = path.join(scratch, 'player-keys');
            const record = { gamemode: 'survival', position: { x: 0, y: 64, z: 0, pitch: 0, yaw: 0, headYaw: 0 } };

            await level.savePlayerData('../../escaped', record);

            expect(fs.existsSync(path.join(scratch, 'escaped.json'))).toBe(false);
            expect(fs.readdirSync(path.join(folder, 'playerdata'))).toEqual(['..%2F..%2Fescaped.json']);
            expect(await level.getPlayerData('../../escaped')).toMatchObject({ gamemode: 'survival' });

            await level.disable();
        });

        it("keeps each key's record apart when one key's file name is another key", async () => {
            const { level, provider } = buildLevel('player-key-collision');
            Object.defineProperty(provider, 'writePlayerData', { value: undefined });
            Object.defineProperty(provider, 'readPlayerData', { value: undefined });
            await level.enable();
            const folder = path.join(scratch, 'player-key-collision', 'playerdata');
            const record = { gamemode: 'survival', position: { x: 0, y: 64, z: 0, pitch: 0, yaw: 0, headYaw: 0 } };

            // Key `100%` is stored as `100%25.json`, whose name without `.json` is key `100%25`.
            await level.savePlayerData('100%', { ...record, username: '100%' });

            expect(await level.getPlayerData('100%25')).toBeNull();
            await level.savePlayerData('100%25', { ...record, username: '100%25', gamemode: 'creative' });

            expect(fs.readdirSync(folder).sort()).toEqual(['100%2525.json', '100%25.json'].sort());
            expect(await level.getPlayerData('100%')).toMatchObject({ username: '100%', gamemode: 'survival' });
            expect(await level.getPlayerData('100%25')).toMatchObject({ username: '100%25', gamemode: 'creative' });

            await level.disable();
        });

        it('drops a field the last save left out of the fallback record', async () => {
            const { level, provider } = buildLevel('player-record-whole');
            Object.defineProperty(provider, 'writePlayerData', { value: undefined });
            Object.defineProperty(provider, 'readPlayerData', { value: undefined });
            await level.enable();
            const record = {
                username: 'Steve',
                gamemode: 'survival',
                position: { x: 0, y: 64, z: 0, pitch: 0, yaw: 0, headYaw: 0 }
            };

            await level.savePlayerData('Steve', {
                ...record,
                spawn: { x: 1, y: 64, z: 1, dimension: 'minecraft:overworld' }
            });
            await level.savePlayerData('Steve', record);

            const loaded = await level.getPlayerData('Steve');
            expect(loaded).toMatchObject(record);
            expect(loaded).not.toHaveProperty('spawn');

            await level.disable();
        });

        it('reads no record for a key holding NUL, rather than throwing', async () => {
            const { level, provider } = buildLevel('player-key-nul');
            Object.defineProperty(provider, 'readPlayerData', { value: undefined });
            await level.enable();

            expect(await level.getPlayerData('a\u0000b')).toBeNull();

            await level.disable();
        });

        it('declines to write a player record once it has closed', async () => {
            const { level } = buildLevel('closed');
            await level.enable();
            await level.disable();

            expect(level.isClosed()).toBe(true);
            // Nothing to write to, and nothing thrown: the shutdown's own save already ran.
            const record = { gamemode: 'survival', position: { x: 0, y: 64, z: 0, pitch: 0, yaw: 0, headYaw: 0 } };
            await expect(level.savePlayerData('late', record)).resolves.toBeUndefined();
        });
    });

    describe('custom dimensions', () => {
        it('gives a type without a Bedrock row an id from 1000, in stem order', () => {
            const { level } = buildLevel('custom');
            const types = level.getDimensionTypes();

            expect(types.get(Dimensions.Overworld.id)?.bedrockId).toBe(0);
            expect(types.get(Dimensions.Nether.id)?.bedrockId).toBe(1);
            expect(types.get(SKY_TYPE_ID)).toMatchObject({ bedrockId: FIRST_CUSTOM_DIMENSION_ID, custom: true });
            expect(types.get(CAVES_TYPE_ID)).toMatchObject({ bedrockId: FIRST_CUSTOM_DIMENSION_ID + 1, custom: true });
        });

        it('announces each custom type once, with the bounds and clouds the client needs', () => {
            const { level } = buildLevel('announced');

            expect(level.customDimensionDefinitions()).toEqual([
                {
                    minimumY: -64,
                    heightRange: 384,
                    generatorType: GeneratorType.VOID,
                    dimensionType: FIRST_CUSTOM_DIMENSION_ID,
                    packId: expect.objectContaining({ most: 0n, least: 0n }),
                    defaultBiome: 'minecraft:plains',
                    cloudHeight: 192,
                    renderClouds: true
                },
                {
                    minimumY: 0,
                    heightRange: 256,
                    generatorType: GeneratorType.VOID,
                    dimensionType: FIRST_CUSTOM_DIMENSION_ID + 1,
                    packId: expect.objectContaining({ most: 0n, least: 0n }),
                    defaultBiome: 'minecraft:plains',
                    cloudHeight: 0,
                    renderClouds: false
                }
            ]);
        });

        it('announces nothing for a vanilla level', () => {
            const { level } = buildLevel('vanilla', {
                stems: new Map([[OVERWORLD_STEM_ID, stemOf(Dimensions.Overworld.id)]])
            });

            expect(level.customDimensionDefinitions()).toEqual([]);
        });
    });
});
