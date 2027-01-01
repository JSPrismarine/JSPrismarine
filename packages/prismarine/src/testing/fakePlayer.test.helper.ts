import { testKernel } from './kernel.test.helper';
import { Item } from '../item/Item';
import { gameRuleSpellings } from '../content/world/gameRules';
import type { Logger } from '@jsprismarine/logger';
import { Vector3 } from '@jsprismarine/math';
import { InetAddress } from '@jsprismarine/raknet';
import UUID from '@jsprismarine/protocol/bedrock/wire/structures/UUID';
import { CommandPermissionLevel, PacketCompressionAlgorithm } from '@jsprismarine/minecraft';
import { vi } from 'vitest';

import type Server from '../Server';
import type { Block } from '../block/Block';
import { BlockState } from '../block/state/BlockState';
import { ChatManager } from '../chat/ChatManager';
import type { ConsoleSender } from '../command/ConsoleSender';
import type { Config } from '../config/Config';
import type ClientConnection from '../network/ClientConnection';
import Codec2193 from '../network/codec/Codec2193';
import { createConnectedPlayer } from '../player/createConnectedPlayer';
import { NetworkWorldReplicator } from '../network/NetworkWorldReplicator';
import type { PermissionManager } from '../permission/PermissionManager';
import type { BlockMining } from '../world/BlockMining';
import type { ChunkScheduler } from '../world/ChunkScheduler';
import type GameRuleManager from '../world/GameRuleManager';
import type { World } from '../world/World';
import type WorldManager from '../world/WorldManager';
import Chunk from '../world/chunk/Chunk';
import { Dimensions } from '../world/DimensionType';
import { RespawnRequests } from '../world/RespawnRequests';
import { DimensionTravel } from '../world/portal/DimensionTravel';
import { WorldBorder } from '../world/WorldBorder';
import { enterStore, leaveStore } from '../entity/data/storePlayers';
import { entityIds } from '../entity/entityIds';
import { EYE_HEIGHT } from '../entity/playerEyes';
import { StorePlayer } from '../entity/storePlayer';
import { identityNamed } from './sessionIdentity.test.helper';
import type PlayerSession from '../player/PlayerSession';
import { liveTestEntities } from './entityServer';
import { fakeLevel } from './level';
import { sessionsWith } from './playerSession.test.helper';
import { stub } from './stub.test.helper';
import type { JavaSend } from '../editions/java/JavaPresenter';
import { JavaPresenter } from '../editions/java/JavaPresenter';
import { replicateEntities } from './changeTicks.test.helper';
import type { DeathStage } from '../world/changelog/ChangeEntry';

/** What a test says about the player's surroundings. */
export interface FakePlayerOptions {
    /** Whether the world is entirely water rather than air. */
    readonly underwater?: boolean;
    /**
     * Other worlds of the same level, by their own dimension type, which the level answers
     * `world(id)` with. A world the test wants the player to reach needs `getLevel` of its own.
     */
    readonly worlds?: readonly World[];
    /**
     * The player's name, `Tester` by default. Per-player services are keyed by the name of a
     * player with no XUID, so two fake players that must not share state need two names.
     */
    readonly name?: string;
    /**
     * Game rule values by lowercase Bedrock name, such as `keepinventory`. A rule left out is
     * on, so the player keeps its inventory through a death unless a test turns it off.
     */
    readonly gameRules?: Readonly<Record<string, boolean | number>>;
    /** Gives the player a Java client, which is sent its packets through this, rather than a Bedrock one. */
    readonly java?: JavaSend;
    /** Called as the world saves the player, so a test can read what the record would hold. */
    readonly onSave?: () => void;
}

/**
 * A player's session with just enough of a server, world and connection around it to move, tick
 * and change world, and the store player it speaks for.
 *
 * The player is a store player whose entity is in a real entity runtime of the fixture content,
 * the world's `live`, as a spawned player's is: blows, moves, its meal and its death go through
 * the store. The world is either dry or entirely water, which is what the world's own block reads
 * answer; the runtime reads the fixture's empty world. Its chunks are empty Overworld chunks,
 * enough for the session's chunk batching to run. It is the Overworld of a level that also holds
 * `worlds`, and the server's default world.
 */
export const fakePlayer = ({
    underwater = false,
    worlds: others = [],
    name = 'Tester',
    gameRules = {},
    java,
    onSave
}: FakePlayerOptions = {}) => {
    const sent: any[] = [];
    /** Every stack the world was asked to drop, in order. */
    const dropped: Item[] = [];
    /** Every tick of crack animation the player asked the world for. */
    const cracked: BlockMining[] = [];
    /** Every block whose cracks the player asked the world to stop. */
    const stopped: Vector3[] = [];
    /** Whether the mined block is still the one being mined, as the world answers each tick. */
    const mined = { stays: true };
    const events: any[] = [];
    const actorEvents: number[] = [];
    const hurts: string[] = [];
    /** The steps of the player's deaths the world was asked to show, in order. */
    const deaths: DeathStage[] = [];
    const actorSounds: number[] = [];
    /** Every sound played by name rather than by level sound event. */
    const namedSounds: string[] = [];
    /** Every debug and warning line the server logged. */
    const logged: string[] = [];
    /** What the world was asked to do with the player, in order: `save`, `remove`, `add`. */
    const roster: string[] = [];
    const disconnects: Parameters<ClientConnection['disconnect']>[] = [];
    const isOp = vi.fn(() => false);
    // Read at call time: the content and the runtime are built around the world below.
    const entities = liveTestEntities(() => world);
    /** The world's tick, which the store's level clock reads; a test moves it. */
    const clock = { ticks: 0 };

    // No session is filed under an entity id, so a chat line, which `ChatManager` hands each joined
    // player directly, reaches no client.
    const sessions = sessionsWith({
        getPlayerList: () => new Map(),
        getAllPlayers: () => [],
        getSessions: () => [],
        sessionOf: () => null
    });
    const chat = new ChatManager({
        post: (name, ...args) => {
            events.push([name, args[0]]);
            return 0;
        }
    });
    // One bus for the life of the double, as a server has one, so a test can listen on it.
    const kernel = testKernel(undefined, undefined, undefined, chat);
    const server: Server = stub<Server>({
        on: () => server,
        getKernel: () => kernel,
        getTick: () => 0,
        getConsoleSender: () => stub<ConsoleSender>({ getFormattedUsername: () => 'Console' }),
        getLogger: () =>
            stub<Logger>({
                debug: (...message) => void logged.push(String(message[0] ?? '')),
                warn: (...message) => void logged.push(String(message[0] ?? '')),
                error: (...message) => void logged.push(String(message[0] ?? '')),
                verbose: () => {}
            }),
        // What leaving and a change of game mode tell everyone else.
        getSessionManager: () => sessions,
        broadcastPacket: async () => {},
        removeListener: () => server,
        getChatManager: () => chat,
        getRespawnRequests: () => respawnRequests,
        getDimensionTravel: () => travel,
        getChunkScheduler: () => stub<ChunkScheduler>({ add: () => {}, remove: () => {} }),
        getPermissionManager: () =>
            stub<PermissionManager>({
                nodesOf: () => [],
                has: () => false,
                isOp,
                commandLevelOf: () => CommandPermissionLevel.ANY
            }),
        getWorldManager: () => stub<WorldManager>({ getEntryWorld: () => world, recordTransfer: () => {} }),
        // No pack stack, so there are no advancements to raise and no
        // enchantment definitions to run.
        getContent: () => entities.content(),
        getEntityRuntime: (dimension) => entities.entityRuntime(dimension),
        getStorePlayers: () => entities.players,
        getConfig: () =>
            stub<Config>({
                getGamemode: () => 'survival',
                getProximityBroadcast: () => true,
                getEntityTrackingHysteresis: () => 2,
                getEntityTrackingInterval: () => 4,
                getPacketCompressionLevel: () => 0,
                getPacketCompressionThreshold: () => 256,
                getXboxAchievements: () => true
            })
    });
    // The searches a death files, which a test admits as the input step would.
    const respawnRequests = new RespawnRequests((error) => void logged.push(String(error)));
    // The world changes a session files as messages, which a test admits as the input step would.
    const travel = new DimensionTravel(server);

    const blockName = underwater ? 'minecraft:water' : 'minecraft:air';
    const border = new WorldBorder();
    const world: World = stub<World>({
        getName: () => 'test',
        getServer: () => server,
        getLevel: () => level,
        getPlayerData: async () => ({}),
        getDimension: () => Dimensions.Overworld,
        // Java's default border, which no test player stands outside.
        getWorldBorder: () => border,
        broadcastMove: async () => {},
        dataEntities: () => entities.entityRuntime(Dimensions.Overworld.name),
        getEntityStore: () => entities.entityRuntime(Dimensions.Overworld.name).runtime.store,
        getTicks: () => clock.ticks,
        getDayTime: () => clock.ticks,
        // What the phantom spawner reads of the sky and the water line on its first look.
        getWeather: () => 'clear',
        getSeaLevel: () => 63,
        // No chunk is loaded for the store, so its systems read no block.
        getLoadedChunk: () => null,
        loadedBlockRuntimeIdAt: () => undefined,
        loadedBlockStorageAt: () => undefined,
        getBlockWriteVersion: () => 0,
        getActor: (runtimeId) =>
            entities.entityRuntime(Dimensions.Overworld.name).actors.actorOf(Number(runtimeId)) ?? null,
        viewerOf: (runtimeId) => (runtimeId === player.getRuntimeId() ? session : undefined),
        getViewers: () => [session],
        storeEntityChunkChanged: () => {},
        // Out of the store, as a real world takes a leaving player's entity out of its store.
        removePlayer: async (leaving) => {
            roster.push('remove');
            leaveStore(entities.entityRuntime(Dimensions.Overworld.name).runtime, leaving.getPlayer(), 'left_world');
        },
        // Into the store, as a real world enters an arriving player's entity into its store.
        addPlayer: async (arriving) => {
            roster.push('add');
            enterStore(
                entities.entityRuntime(Dimensions.Overworld.name).runtime,
                entities.players,
                arriving.getPlayer()
            );
        },
        getSpawnPosition: async () => new Vector3(0, 64, 0),
        getKnownSpawnPosition: () => new Vector3(0, 64, 0),
        // Feet one block above the stored spawn, centered, as a Bedrock server places them.
        placePlayerSpawn: async () => ({
            requested: new Vector3(0.5, 65, 0.5),
            position: new Vector3(0.5, 65, 0.5),
            relocated: false
        }),
        getGameRuleManager: () => {
            // Under any of its spellings, as the content path asks by the 1.21.11 id.
            const rule = (ruleName: string): [boolean | number, boolean] => {
                const set = gameRuleSpellings(ruleName)
                    .map((spelling) => gameRules[spelling.toLowerCase()])
                    .find((value) => value !== undefined);
                return [set ?? true, true];
            };
            return stub<GameRuleManager>({ getGameRule: rule, findGameRule: rule });
        },
        dropContents: async (_position, contents) => {
            for (const item of contents) if (item instanceof Item) dropped.push(item);
        },
        getBlock: async () => stub<Block>({ getName: () => blockName, isSolid: () => false }),
        getBlockState: async () => new BlockState(blockName),
        loadedBlockAt: () => ({ name: blockName, states: {} }),
        loadedBlock: () => stub<Block>({ getName: () => blockName, isSolid: () => false }),
        getChunk: async (x, z) => new Chunk(x, z),
        sendActorEvent: async (_entity, event) => void actorEvents.push(event),
        showHurt: (_entity, hurt) => void hurts.push(hurt.damageType),
        showEntityDeath: (_entity, stage) => void deaths.push(stage),
        sendStatusEffect: async () => {},
        sendActorSound: async (_entity, sound) => void actorSounds.push(sound),
        playNamedSoundAt: (_position, sound) => void namedSounds.push(sound),
        savePlayerData: async () => {
            roster.push('save');
            onSave?.();
        },
        updateBlockCracking: async (mining) => {
            cracked.push(mining);
            return mined.stays;
        },
        stopBlockCracking: async (position) => void stopped.push(position)
    });

    const level = fakeLevel({
        server,
        // The spawn the Overworld found before anybody joined, as a real level has it.
        spawn: new Vector3(0, 64, 0),
        worlds: () => [world, ...others],
        stems: new Map(
            [world, ...others].map((each) => {
                const { id } = each.getDimension();
                return [id, { type: id, generator: { type: 'jsprismarine:test', settings: undefined } }];
            })
        )
    });

    const connection = stub<ClientConnection>({
        codec: Codec2193,
        compressionAlgorithm: PacketCompressionAlgorithm.ZLIB,
        compressionThreshold: 256,
        getAddress: () => new InetAddress('127.0.0.1', 19132),
        sendDataPacket: async (packet) => void sent.push(packet),
        sendPacketsAsync: async (packets) => void sent.push(...packets),
        sendSharedBatch: async (_content, packets) => void sent.push(...packets),
        sendSharedBatchAsync: async (batch) => void sent.push(...(await batch).packets),
        sendSharedCompressedBatchAsync: async (_content, packets) => void sent.push(...packets),
        // World ticks drain queued packets after all tick-driven sends; this double has no transport queue.
        flushOutboundPackets: async () => {},
        attachPlayerSession: () => {},
        closePlayerSession: async () => {},
        disconnect: async (...args) => void disconnects.push(args)
    });

    const identity = identityNamed(name, UUID.fromRandom().toString());
    const player = new StorePlayer(entityIds.next(), { ...identity, uuid: UUID.fromString(identity.uuid) });
    player.standAt({ x: 0, y: 64 - EYE_HEIGHT, z: 0 });

    const session: PlayerSession = createConnectedPlayer({
        server,
        connection,
        player,
        identity,
        world,
        ...(java === undefined ? {} : { presenter: new JavaPresenter(java, player.getRuntimeId()) })
    });

    // `update` does nothing for a player who never finished joining.
    session['joined'] = true;

    // Spawned, as `SetLocalPlayerAsInitialized` spawns a joined player, without the roster entry
    // `addPlayer` makes.
    const live = entities.entityRuntime(Dimensions.Overworld.name);
    enterStore(live.runtime, entities.players, player);

    // The world's replication, which reads each tick of the store's log as it seals.
    const replicator = new NetworkWorldReplicator(world, server);
    live.runtime.store.onSealed((sealed) => replicator.tickSealed(sealed));
    /**
     * One tick of the store's log around `work`, then what replication sends of it, as a world's
     * tick runs them.
     */
    const logTick = async (work: () => Promise<void>): Promise<void> => {
        live.runtime.store.beginTick();
        try {
            await work();
        } finally {
            live.runtime.store.sealTick();
        }
        await replicateEntities(replicator);
    };

    return {
        travel,
        replicator,
        logTick,
        session,
        player,
        server,
        world,
        live,
        clock,
        level,
        connection,
        sent,
        events,
        actorEvents,
        hurts,
        deaths,
        actorSounds,
        namedSounds,
        logged,
        roster,
        respawnRequests,
        disconnects,
        isOp,
        cracked,
        stopped,
        mined,
        dropped
    };
};
