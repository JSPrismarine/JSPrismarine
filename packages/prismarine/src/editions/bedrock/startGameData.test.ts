import { Vector3 } from '@jsprismarine/math';
import { Gametype, Generator } from '@jsprismarine/minecraft';
import type { LevelStem } from '@jsprismarine/worldgen';
import { OVERWORLD_STEM_ID } from '@jsprismarine/worldgen';
import { describe, expect, it } from 'vitest';

import type PlayerSession from '../../player/PlayerSession';
import { fakeLevel, TEST_GENERATOR_KIND } from '../../testing/level';
import { stub } from '../../testing/stub.test.helper';
import { Dimensions } from '../../world/DimensionType';
import type { DimensionType } from '../../world/DimensionType';
import { Position } from '../../world/Position';
import type { World } from '../../world/World';
import type { WorldExperiment } from '../../world/WorldExperiments';
import { createStartGameData, startGameGenerator } from './startGameData';

/** The vanilla Nether stem's key, which `@jsprismarine/worldgen` names only for the Overworld. */
const NETHER_STEM_ID = 'minecraft:the_nether';

const FLAT: LevelStem = {
    type: Dimensions.Overworld.id,
    generator: {
        type: 'minecraft:flat',
        settings: {
            layers: [{ block: 'minecraft:stone', height: 1 }],
            biome: 'minecraft:plains',
            lakes: false,
            features: false
        }
    }
};

const NOISE: LevelStem = {
    type: Dimensions.Overworld.id,
    generator: {
        type: 'minecraft:noise',
        settings: 'minecraft:overworld',
        biomeSource: { type: 'minecraft:fixed', biome: 'minecraft:plains' }
    }
};

const NETHER: LevelStem = {
    type: Dimensions.Nether.id,
    generator: { type: TEST_GENERATOR_KIND, settings: undefined }
};

/** A world of one dimension in a level with the given stems. */
const worldOf = (
    dimension: DimensionType,
    stem: LevelStem,
    stems: ReadonlyMap<string, LevelStem>,
    experiments: readonly WorldExperiment[] = []
): World => {
    const level = fakeLevel({ stems, experiments });
    const world = stub<World>({
        getLevel: () => level,
        getStem: () => stem,
        getDimension: () => dimension,
        getTicks: () => 0,
        getDayTime: () => 0,
        getName: () => 'test',
        getUUID: () => 'uuid',
        getSeed: () => 1n,
        getGameRuleManager: () => level.getGameRuleManager()
    });
    return world;
};

const startGameFor = (world: World, xboxAchievements = true, educationFeatures = false) =>
    createStartGameData({
        config: {
            getGamemode: () => 'survival',
            getDifficulty: () => 1,
            getServerAuthoritativeBlockBreaking: () => true,
            getXboxAchievements: () => xboxAchievements,
            getEducationFeatures: () => educationFeatures,
            getEnableEditor: () => true
        },
        tick: 0,
        player: stub<PlayerSession>({
            getRuntimeId: () => 1n,
            getJoinSpawn: () => null,
            getPosition: () => new Position(0, 64, 0, world),
            gamemode: Gametype.SURVIVAL,
            pitch: 0,
            yaw: 0
        }),
        world,
        worldSpawnPosition: new Vector3(0, 64, 0),
        serverVersion: '1.26.51',
        blockProperties: []
    });

describe('startGameData', () => {
    describe('Xbox achievements', () => {
        const world = () => worldOf(Dimensions.Overworld, FLAT, new Map([[OVERWORLD_STEM_ID, FLAT]]));

        it('announces achievements on and cheats off, as BDS does with allow-cheats=false', () => {
            const data = startGameFor(world(), true);

            expect(data.achievementsDisabled).toBe(false);
            expect(data.commandsEnabled).toBe(false);
        });

        it('announces cheats on and achievements disabled when the setting is off', () => {
            const data = startGameFor(world(), false);

            expect(data.achievementsDisabled).toBe(true);
            expect(data.commandsEnabled).toBe(true);
        });
    });

    describe('experiments', () => {
        const stems = new Map([[OVERWORLD_STEM_ID, FLAT]]);

        it("sends each experiment the level has on, and that the world's experiments were toggled", () => {
            const data = startGameFor(worldOf(Dimensions.Overworld, FLAT, stems, ['gametest']));

            expect(data.experiments).toEqual([{ name: 'gametest', enabled: true }]);
            expect(data.experimentsEverToggled).toBe(true);
        });

        it('sends none for a level without experiments', () => {
            const data = startGameFor(worldOf(Dimensions.Overworld, FLAT, stems));

            expect(data.experiments).toEqual([]);
            expect(data.experimentsEverToggled).toBe(false);
        });
    });

    describe('generator', () => {
        it('is Flat for a flat Overworld stem', () => {
            const world = worldOf(Dimensions.Overworld, FLAT, new Map([[OVERWORLD_STEM_ID, FLAT]]));

            expect(startGameFor(world).generator).toBe(Generator.FLAT);
        });

        it('is Overworld for a noise Overworld stem', () => {
            const world = worldOf(Dimensions.Overworld, NOISE, new Map([[OVERWORLD_STEM_ID, NOISE]]));

            expect(startGameFor(world).generator).toBe(Generator.OVERWORLD);
        });

        it('describes the Overworld stem when the player joins in the Nether', () => {
            // The field is the world type, not the join dimension: a Nether join in a flat
            // level still says Flat.
            const stems = new Map([
                [OVERWORLD_STEM_ID, FLAT],
                [NETHER_STEM_ID, NETHER]
            ]);

            expect(startGameGenerator(worldOf(Dimensions.Nether, NETHER, stems))).toBe(Generator.FLAT);
        });

        it('reads the join world when the level has no Overworld stem', () => {
            const world = worldOf(Dimensions.Nether, NETHER, new Map([[NETHER_STEM_ID, NETHER]]));

            expect(startGameGenerator(world)).toBe(Generator.NETHER);
        });
    });

    describe('education features', () => {
        const stems = new Map([[OVERWORLD_STEM_ID, FLAT]]);

        it('follows the education-features setting', () => {
            const world = worldOf(Dimensions.Overworld, FLAT, stems);

            expect(startGameFor(world).educationFeaturesEnabled).toBe(false);
            expect(startGameFor(world, true, true).educationFeaturesEnabled).toBe(true);
        });
    });

    describe('dimension', () => {
        it('is the join world dimension', () => {
            const stems = new Map([
                [OVERWORLD_STEM_ID, NOISE],
                [NETHER_STEM_ID, NETHER]
            ]);

            expect(startGameFor(worldOf(Dimensions.Nether, NETHER, stems)).dimension).toBe(1);
            expect(startGameFor(worldOf(Dimensions.Overworld, NOISE, stems)).dimension).toBe(0);
        });
    });
});
