import { block_definitions } from '@jsprismarine/bedrock-data';
import { bedrockDimensionOverlay } from '@jsprismarine/mapping';
import type { Vector3 } from '@jsprismarine/math';
import { Gametype, Generator, getGametypeId } from '@jsprismarine/minecraft';
import {
    EditorLevelMigrationVersion,
    EMPTY_COMPOUND,
    GameRuleType
} from '@jsprismarine/protocol/bedrock/packet/StartGamePacket';
import { EditorWorldType, ServerEditorConnectionPolicy } from '@jsprismarine/protocol';
import { writeNetworkNbt } from '@jsprismarine/protocol/bedrock/payload';
import { OVERWORLD_STEM_ID } from '@jsprismarine/worldgen';

import type { BlockProperty, GameRule, StartGame } from '@jsprismarine/protocol/bedrock/packet/StartGamePacket';
import { BlockStateSchemas } from '../../block/state/BlockStateSchema';
import type { Config } from '../../config/Config';
import { eyePositionAt } from '../../entity/playerEyes';
import type { ShownPlayer } from '../../world/ShownPlayer';
import type { PlayerSpawn } from '../../world/SpawnPlacement';
import type { World } from '../../world/World';
import { experimentToggles } from '../../world/WorldExperiments';
import { isJavaOnlyGameRule } from '../../world/GameRuleManager';
import { isFlatGenerator } from '../../world/WorldPersistence';

/** What the join state reads of the joining player, which `PlayerSession.getPlayer` answers with. */
export interface JoiningPlayer extends Pick<
    ShownPlayer,
    'getRuntimeId' | 'getPosition' | 'gamemode' | 'pitch' | 'yaw'
> {
    /** Where the join placed the player, or null before the join has placed them. */
    getJoinSpawn(): Pick<PlayerSpawn, 'requested'> | null;
}

/** The server-owned state needed to produce a Protocol `StartGame` payload. */
export interface StartGameDataOptions {
    /** The server's game settings that `StartGame` reports. */
    readonly config: Pick<
        Config,
        | 'getGamemode'
        | 'getDifficulty'
        | 'getServerAuthoritativeBlockBreaking'
        | 'getXboxAchievements'
        | 'getEducationFeatures'
        | 'getEnableEditor'
    >;
    /** The server tick the join runs in. */
    readonly tick: number;
    /** The joining player. */
    readonly player: JoiningPlayer;
    /** The world the player is joining. */
    readonly world: World;
    /** Spawn position returned by the world. */
    readonly worldSpawnPosition: Vector3;
    /** Newest Minecraft version reported by the negotiated protocol codec. */
    readonly serverVersion: string;
    /** Content-built declarations; omitted when the captured manager data is used. */
    readonly blockProperties?: readonly BlockProperty[];
    /** Whether the joining client is a Bedrock Editor session. */
    readonly editorMode?: boolean;
}

/**
 * Builds the server's join state as the protocol package's `StartGame` data shape.
 *
 * The server supplies player, world, settings, and block definitions. Protocol owns the
 * packet class and writes this data using the negotiated connection context.
 */
export const createStartGameData = ({
    config,
    tick,
    player,
    world,
    worldSpawnPosition,
    serverVersion,
    blockProperties,
    editorMode = false
}: StartGameDataOptions): StartGame => {
    const joinSpawn = player.getJoinSpawn();
    const position = joinSpawn ? eyePositionAt(joinSpawn.requested) : player.getPosition();
    const gameRules: GameRule[] = [...world.getGameRuleManager().getGameRules()]
        .filter(([name]) => !isJavaOnlyGameRule(name))
        .map(([name, [value, editable]]) => {
            if (typeof value === 'boolean') return { name, editable, type: GameRuleType.BOOL, value };
            if (Number.isInteger(value)) return { name, editable, type: GameRuleType.INT, value };
            return { name, editable, type: GameRuleType.FLOAT, value };
        });

    // A Bedrock Dedicated Server with `allow-cheats=false` sends achievements on and commands off
    // together, and a client awards no achievement in a world it was told has cheats on.
    const achievements = config.getXboxAchievements();

    return {
        entityId: player.getRuntimeId(),
        runtimeEntityId: player.getRuntimeId(),
        // BDS reports DEFAULT for editor sessions.
        gamemode: editorMode ? Gametype.DEFAULT : player.gamemode,
        position: { x: position.getX(), y: position.getY(), z: position.getZ() },
        pitch: player.pitch,
        yaw: player.yaw,
        seed: BigInt.asUintN(64, world.getSeed()),
        spawnBiomeType: 0,
        userDefinedBiomeName: 'minecraft:plains',
        dimension: world.getDimension().bedrockId,
        generator: startGameGenerator(world),
        worldGamemode: getGametypeId(config.getGamemode()),
        hardcore: world.getLevel().isHardcore(),
        difficulty: config.getDifficulty(),
        spawnPosition: {
            x: worldSpawnPosition.getX(),
            y: worldSpawnPosition.getY(),
            z: worldSpawnPosition.getZ()
        },
        achievementsDisabled: !achievements,
        editorWorldType: editorMode ? EditorWorldType.EDITOR_PROJECT : EditorWorldType.NON_EDITOR,
        createdInEditor: false,
        exportedFromEditor: false,
        editorLevelMigrationVersion: EditorLevelMigrationVersion.Legacy,
        dayCycleStopTime: world.getDayTime(),
        educationEditionOffer: 0,
        educationFeaturesEnabled: config.getEducationFeatures(),
        educationProductId: '',
        rainLevel: 0,
        lightningLevel: 0,
        confirmedPlatformLockedContent: false,
        multiplayerGame: true,
        lanBroadcast: true,
        xboxLiveBroadcastSetting: 4,
        platformBroadcastSetting: 4,
        commandsEnabled: editorMode ? true : !achievements,
        texturePacksRequired: false,
        gameRules,
        experiments: experimentToggles(world.getLevel().getExperiments()),
        experimentsEverToggled: world.getLevel().getExperiments().length > 0,
        bonusChestEnabled: false,
        startWithMapEnabled: false,
        playerPermissions: 1,
        serverChunkTickRange: 4,
        hasLockedBehaviorPack: false,
        hasLockedResourcePack: false,
        isFromLockedTemplate: false,
        useMsaGamertagsOnly: false,
        isFromWorldTemplate: false,
        isWorldTemplateOptionLocked: false,
        onlySpawnV1Villagers: false,
        personaDisabled: false,
        customSkinsDisabled: false,
        emoteChatMuted: false,
        baseGameVersion: '*',
        limitedWorldWidth: 16,
        limitedWorldDepth: 16,
        newNether: false,
        eduSharedUriResource: { buttonName: '', linkUri: '' },
        chatRestrictionLevel: 0,
        disablePlayerInteractions: false,
        serverEditorConnectionPolicy: ServerEditorConnectionPolicy.MATCH_WORLD_TYPE,
        allowAnonymousBlockDropsInEditorWorlds: false,
        levelId: world.getUUID(),
        levelName: world.getName(),
        templateContentIdentity: '00000000-0000-0000-0000-000000000000',
        isTrial: false,
        rewindHistorySize: 0,
        serverAuthoritativeBlockBreaking: config.getServerAuthoritativeBlockBreaking(),
        currentTick: BigInt(tick),
        enchantmentSeed: 0,
        blockProperties: [...(blockProperties ?? managerBlockProperties())],
        multiplayerCorrelationId: '',
        enableItemStackNetManager: true,
        serverVersion,
        playerPropertyData: EMPTY_COMPOUND,
        blockRegistryChecksum: 0n,
        worldTemplateId: { mostSignificantBits: 0n, leastSignificantBits: 0n },
        clientSideGeneration: false,
        blockNetworkIdsAreHashes: true,
        serverAuthoritativeSound: false,
        serverJoinInformation: {},
        serverId: 'JSPrismarine',
        scenarioId: 'JSPrismarine',
        worldId: world.getName(),
        ownerId: ''
    };
};

/**
 * The `Generator` value `StartGame` carries, read from the level's Overworld stem.
 *
 * The field describes the world type, not the dimension the player joins in: a player joining
 * in the Nether is sent the Overworld stem's value, and `dimension` carries the join dimension.
 * The rule is the one the client tells apart: a `minecraft:flat` stem is `FLAT`, and every
 * other generator kind is the stem type's overlay value, `OVERWORLD` for the vanilla type. A
 * level with no Overworld stem reads its join world's stem the same way.
 */
export const startGameGenerator = (world: World): Generator => {
    const stem = world.getLevel().getStems().get(OVERWORLD_STEM_ID) ?? world.getStem();
    if (isFlatGenerator(stem.generator)) return Generator.FLAT;
    return bedrockDimensionOverlay(stem.type)?.generatorType ?? Generator.OVERWORLD;
};

/** Captured vanilla definitions and registered plugin schemas for the no-content fallback. */
const managerBlockProperties = (): BlockProperty[] => [
    ...block_definitions,
    ...BlockStateSchemas.getCustomSchemas().map((schema) => ({
        name: schema.name,
        definition: writeNetworkNbt(schema.getDefaultState().toNBT(schema.getPropertyTypes()))
    }))
];
