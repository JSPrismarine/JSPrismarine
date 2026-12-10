import { testKernel } from '../testing/kernel.test.helper';
import { KernelEventBus } from '@jsprismarine/kernel';
import type { ServerEvents } from '../events/ServerEvents';
/**
 * A player setting their own spawn point and coming back at it, through a real world.
 *
 * Nothing modeled a per-player spawn before this: the respawn point answered with the
 * world spawn for everybody, a bed set nothing, and `/spawnpoint` was one of the commands the
 * registry left out because there was nothing behind it.
 *
 * So the three paths that set one are driven here against a real `World` and a real LevelDB: the
 * click on the bed goes through `useItemOnBlock`, the command goes through the server's own
 * `WorldCommandHost`, and the record goes out through `savePlayerData` and back in through
 * `PlayerSession.join`.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { BlockPalette, BlockStateModel } from '@jsprismarine/blocks';
import type { BlockStateDefinition } from '@jsprismarine/blocks';
import type { Logger } from '@jsprismarine/logger';
import { vanillaItemDefinitions } from '@jsprismarine/items';
import { Vector3 } from '@jsprismarine/math';
import { InetAddress } from '@jsprismarine/raknet';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { entityRefOf } from '../command/host/support';
import { worldCommandHost } from '../command/host/world';
import type { Config } from '../config/Config';
import type Console from '../Console';
import { definitionOf, definitionsOf } from '../content/ContentOptions';
import { buildServerContent } from '../content/ServerContent';
import type { ServerContent } from '../content/ServerContent';
import type { ServerWorldHandle } from '../content/world/serverSource';
import { serverWorldSource } from '../content/world/serverSource';
import { EntityRuntimes } from '../entity/data/live';
import { useItemOnBlock } from '../item/interaction';
import type ClientConnection from '../network/ClientConnection';
import { inDispatch } from '../testing/commandDispatch.test-utils';
import { connectedSession, sessionsWith } from '../testing/playerSession.test.helper';
import type { PermissionManager } from '../permission/PermissionManager';
import type PlayerSession from '../player/PlayerSession';
import type { RespawnDestination } from '../player/PlayerSession';
import type Server from '../Server';
import { stub } from '../testing/stub.test.helper';
import UUID from '@jsprismarine/protocol/bedrock/wire/structures/UUID';
import type { ChunkScheduler } from './ChunkScheduler';
import Chunk from './chunk/Chunk';
import { Dimensions } from './DimensionType';
import type { Generator } from './Generator';
import LevelDB from './providers/leveldb/LevelDB';
import type { World } from './World';
import type WorldManager from './WorldManager';
import { inertEntityRuntime } from '../testing/entityServer';
import { OVERWORLD_STEM_ID } from '@jsprismarine/worldgen';
import { testLevel } from '../testing/level';
import type { Level } from './Level';
import { ChunkCompletionQueue } from './ChunkCompletionQueue';
import { RespawnRequests } from './RespawnRequests';
import { ChatManager } from '../chat/ChatManager';
import { respawnPointOf } from '../testing/respawnPoint.test.helper';

/** Where the bed stands, with the ground under it and nothing above. */
const BED = { x: 10, y: 64, z: 10 };

/** Where the world spawn is, which is where a lost spawn point sends a player. */
const WORLD_SPAWN = new Vector3(0, 70, 0);

/** The blocks this file places, which the fixture content has to declare. */
const BLOCKS = ['minecraft:air', 'minecraft:bed', 'minecraft:stone'] as const;

/** The real catalog gives a bed two states, so the fixture has to as well. */
const STATES_OF: Readonly<Record<string, readonly BlockStateDefinition[]>> = {
    'minecraft:bed': [
        { name: 'direction', type: 'int', values: [0, 1, 2, 3], defaultValue: 0 },
        { name: 'head_piece_bit', type: 'bool', values: [false, true], defaultValue: false },
        { name: 'occupied_bit', type: 'bool', values: [false, true], defaultValue: false }
    ]
};

/**
 * One block file in the shape the `jsprismarine_vanilla` overlay writes.
 *
 * Air gets an empty collision box, because a block with no `minecraft:collision_box` component
 * is solid and a solid air block means a player can never stand anywhere.
 */
const blockFile = (identifier: string): unknown => ({
    format_version: '1.26.20',
    'minecraft:block': {
        description: { identifier },
        components: {
            ...(identifier === 'minecraft:air'
                ? { 'minecraft:collision_box': false, 'minecraft:light_dampening': 0 }
                : {}),
            'minecraft:destructible_by_mining': { seconds_to_destroy: 0.2 },
            'minecraft:destructible_by_explosion': { explosion_resistance: 1 },
            'minecraft:light_emission': 0,
            'minecraft:light_dampening': 15,
            'minecraft:friction': 0.6,
            'jsprismarine:block_properties': {
                friction: 0.6,
                random_tick: false,
                requires_correct_tool: false,
                push_reaction: 'push_pull',
                source: 'java'
            }
        }
    }
});

let scratch: string;
let previousDirectory: string | undefined;

const generator = (): Generator => ({
    generateChunk: async (cx: number, cz: number) => new Chunk(cx, cz, new Map(), Dimensions.Overworld)
});

/** A server with one world, its content built over it, and the two managers a break reads. */
const buildScene = async (name: string) => {
    const folder = path.join(scratch, 'worlds', name);
    let world: World | undefined;
    let level: Level | undefined;
    let content: ServerContent | undefined;

    // `/setworldspawn` shows the new spawn to every online player; this scene has none online.
    const sessions = sessionsWith({ getSessions: () => [] });
    const entityRuntimes = new EntityRuntimes();
    const respawnRequests = new RespawnRequests((error) => {
        throw error;
    });

    const server: Server = stub<Server>({
        getSessionManager: () => sessions,
        getChatManager: () => chat,
        on: () => server,
        getKernel: () => testKernel(),
        getTick: () => 0,
        getRandom: () => () => 0.5,
        getConsole: () => stub<Console>({ getFormattedUsername: () => 'Console' }),
        getLogger: () =>
            stub<Logger>({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {}, verbose: () => {} }),
        getChunkScheduler: () => stub<ChunkScheduler>({ add: () => {}, remove: () => {} }),
        getPermissionManager: () => stub<PermissionManager>({ nodesOf: () => [] }),
        getChunkCompletionQueue: () => new ChunkCompletionQueue(),
        getRespawnRequests: () => respawnRequests,
        getContent: () => {
            if (content === undefined) throw new Error('the content was read before it was built');
            return content;
        },
        // The runtimes the content build opens, which hold the players `addPlayer` enters.
        // A bed click lays the player down through the runtime, and sets the spawn on the way.
        hasEntityRuntime: () => true,
        getEntityRuntime: (dimension: string) => entityRuntimes.at(dimension) ?? inertEntityRuntime(),
        getStorePlayers: () => entityRuntimes.players,
        getWorldManager: () =>
            stub<WorldManager>({
                getLevels: () => (level === undefined ? [] : [level]),
                getWorldByDimension: (dimension) => (dimension === Dimensions.Overworld.id ? world : undefined),
                startWorld: (dimension) => (dimension === Dimensions.Overworld.id ? world : undefined),
                getEntryWorld: () => world!,
                getEntryLevel: () => world!.getLevel()
            }),
        broadcastPacket: async () => {},
        getConfig: () =>
            stub<Config>({
                getGamemode: () => 'survival',
                getPreloadRadius: () => 0,
                getProximityBroadcast: () => false,
                getEntityTrackingHysteresis: () => 2,
                getEntityTrackingInterval: () => 4,
                getDifficulty: () => 2
            })
    });
    const chat = new ChatManager(new KernelEventBus<ServerEvents>());

    // The spawn is known before the world opens, so enabling it searches for nothing.
    level = testLevel({
        name,
        path: folder,
        server,
        provider: new LevelDB(folder, server),
        generator: generator(),
        spawn: WORLD_SPAWN
    });
    await level.enable();
    world = await level.world(OVERWORLD_STEM_ID);

    const contentWorld: ServerWorldHandle = serverWorldSource({
        worldFor: () => world,
        content: () => {
            if (content === undefined) throw new Error('the content world was read before the content was built');
            return content;
        },
        seed: 1234n,
        difficulty: () => 2,
        entityRuntimes
    });

    content = buildServerContent({
        world: contentWorld,
        load: () => ({
            definitions: definitionsOf({
                blocks: new Map(BLOCKS.map((id) => [id, definitionOf('blocks', id, blockFile(id))]))
            }),
            diagnostics: []
        }),
        blockPalette: new BlockPalette(BLOCKS.map((id) => [id, new BlockStateModel(STATES_OF[id] ?? [])])),
        itemDefinitions: vanillaItemDefinitions().filter((definition) =>
            (BLOCKS as readonly string[]).includes(definition.identifier)
        )
    });

    await world.getChunk(0, 0);

    return {
        server,
        world,
        level,
        respawnRequests,
        content,
        contentWorld,
        blocks: content.world.blockWorld.at('minecraft:overworld')
    };
};

/** A player standing beside the bed, wired to a session that sends nowhere. */
const buildPlayer = (world: World, server: Server, uuid: UUID): PlayerSession => {
    const connection = stub<ClientConnection>({
        getAddress: () => new InetAddress('127.0.0.1', 19132),
        sendDataPacket: async () => {},
        attachPlayerSession: () => {},
        closePlayerSession: async () => {},
        disconnect: async () => {}
    });
    return connectedSession({
        server,
        connection,
        world,
        eyes: new Vector3(BED.x + 0.5, BED.y, BED.z + 2.5),
        name: 'Sleeper',
        uuid,
        joined: false
    });
};

/**
 * A whole bed with its head at {@link BED}: a click needs both halves. Direction 0 faces south, so
 * the foot lies north of the head and leaves the column south of it, the first one a respawn
 * tries, free.
 */
const placeBed = (scene: Awaited<ReturnType<typeof buildScene>>) => {
    const bed = (head: boolean) => ({ direction: 0, head_piece_bit: head, occupied_bit: false });
    scene.blocks.setBlock({ ...BED, z: BED.z - 1 }, 'minecraft:bed', bed(false), false);
    scene.blocks.setBlock(BED, 'minecraft:bed', bed(true), false);
};

/** One right click on the top of a block, through the real interaction path. */
const clickOn = (scene: Awaited<ReturnType<typeof buildScene>>, player: PlayerSession, at: typeof BED) =>
    useItemOnBlock({
        content: scene.content,
        actors: scene.contentWorld.actorsAt('minecraft:overworld'),
        player,
        position: at,
        // Face 1 is the top, which is where a player clicks a bed from.
        face: 1,
        faceLocation: { x: 0.5, y: 1, z: 0.5 }
    });

describe('a player with a spawn point of their own', () => {
    beforeAll(() => {
        previousDirectory = process.env.JSP_DIR;
        scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'jsp-spawn-'));
        process.env.JSP_DIR = scratch;
    });

    afterAll(() => {
        if (previousDirectory === undefined) delete process.env.JSP_DIR;
        else process.env.JSP_DIR = previousDirectory;

        fs.rmSync(scratch, { recursive: true, force: true });
    });

    it('comes back beside the bed it was set from, and at the world spawn once the bed is gone', async () => {
        const scene = await buildScene('bed');
        const player = buildPlayer(scene.world, scene.server, UUID.fromRandom());
        await scene.world.addPlayer(player);

        placeBed(scene);
        expect(clickOn(scene, player, BED)).toBe('handled');
        expect(player.getSpawnPoint()).toEqual({ ...BED, dimension: 'minecraft:overworld' });

        // Beside the bed, in the first free column around it, rather than in the bed itself.
        const beside = await respawnPointOf(player);
        expect([beside.block.getX(), beside.block.getY(), beside.block.getZ()]).toEqual([BED.x, BED.y, BED.z + 1]);

        // Java's "your home bed was missing or obstructed": the point stops being used and the
        // player goes back to the world spawn.
        scene.blocks.setBlock(BED, 'minecraft:stone');
        const fallback = await respawnPointOf(player);
        expect([fallback.block.getX(), fallback.block.getY(), fallback.block.getZ()]).toEqual([0, 70, 0]);
        expect(player.getSpawnPoint()).toBeUndefined();

        await scene.level.disable();
    }, 120_000);

    it("keeps no lost bed's standing spot from a living player's trip out of the End", async () => {
        const scene = await buildScene('standing');
        const player = buildPlayer(scene.world, scene.server, UUID.fromRandom());
        await scene.world.addPlayer(player);
        const standing = { x: BED.x, y: BED.y, z: BED.z + 1 };
        const lostBed = () => {
            placeBed(scene);
            player.getPlayer().setSpawnPoint({ ...BED, dimension: 'minecraft:overworld', slept: true, standing });
            scene.blocks.setBlock(BED, 'minecraft:stone');
        };

        // A living player leaving the End finds the bed gone and keeps nothing of it, for this
        // search or a later one, which has no spawn point left to try.
        lostBed();
        expect((await respawnPointOf(player)).lost).toBeUndefined();
        expect((await respawnPointOf(player)).lost).toBeUndefined();

        await scene.level.disable();
    });

    it('keeps a point set while the search for a lost one waited', async () => {
        const scene = await buildScene('reset');
        const player = buildPlayer(scene.world, scene.server, UUID.fromRandom());
        await scene.world.addPlayer(player);
        placeBed(scene);
        expect(clickOn(scene, player, BED)).toBe('handled');
        scene.blocks.setBlock(BED, 'minecraft:stone');

        // The request carries the bed, which is gone; the player sets another point before the
        // input step answers it.
        const answered: RespawnDestination[] = [];
        player.requestRespawnPoint((destination) => void answered.push(destination));
        const reset = { x: 32, y: 65, z: -17, dimension: 'minecraft:overworld', forced: true };
        player.getPlayer().setSpawnPoint(reset);
        for (let step = 0; step < 100 && answered.length === 0; step += 1) {
            scene.respawnRequests.admit();
            await new Promise<void>((resolve) => setImmediate(resolve));
        }

        expect(answered).toHaveLength(1);
        expect(player.getSpawnPoint()).toEqual(reset);

        await scene.level.disable();
    }, 120_000);

    it('honors a point /spawnpoint set whatever is standing there', async () => {
        const scene = await buildScene('command');
        const player = buildPlayer(scene.world, scene.server, UUID.fromRandom());
        await scene.world.addPlayer(player);

        const host = worldCommandHost(scene.server);
        const set = await inDispatch(() =>
            host.setSpawnPoint(entityRefOf(player), 'minecraft:overworld', { x: 32, y: 65, z: -17 }, 0)
        );

        expect(set).toBe(true);
        expect(player.getSpawnPoint()).toEqual({
            x: 32,
            y: 65,
            z: -17,
            dimension: 'minecraft:overworld',
            forced: true
        });

        // Nothing stands at (32, 65, -17) and the point is used anyway, which is what Java's
        // forced spawn means.
        const point = await respawnPointOf(player);
        expect([point.block.getX(), point.block.getY(), point.block.getZ()]).toEqual([32, 65, -17]);

        await scene.level.disable();
    }, 120_000);

    it('moves the world spawn through /setworldspawn, which is where a player with no point goes', async () => {
        const scene = await buildScene('worldspawn');
        const player = buildPlayer(scene.world, scene.server, UUID.fromRandom());

        const host = worldCommandHost(scene.server);
        expect(await inDispatch(() => host.setWorldSpawn('minecraft:overworld', { x: -8, y: 72, z: 44 }, 0))).toBe(
            true
        );
        expect(await scene.world.getSpawnPosition()).toEqual(new Vector3(-8, 72, 44));

        // A player with no point of their own comes back at it.
        expect(player.getSpawnPoint()).toBeUndefined();
        const point = await respawnPointOf(player);
        expect([point.block.getX(), point.block.getY(), point.block.getZ()]).toEqual([-8, 72, 44]);

        await scene.level.disable();
    }, 120_000);

    it('keeps the point across a logout, through the player record', async () => {
        const uuid = UUID.fromRandom();

        const leaving = await buildScene('persist');
        const player = buildPlayer(leaving.world, leaving.server, uuid);
        await leaving.world.addPlayer(player);
        placeBed(leaving);
        clickOn(leaving, player, BED);

        await leaving.world.savePlayerData(player.getPlayer());
        await leaving.world.save();
        await leaving.level.disable();

        const returning = await buildScene('persist');
        const back = buildPlayer(returning.world, returning.server, uuid);
        await back.join();

        expect(back.getSpawnPoint()).toEqual({ ...BED, dimension: 'minecraft:overworld' });

        const point = await respawnPointOf(back);
        expect([point.block.getX(), point.block.getY(), point.block.getZ()]).toEqual([BED.x, BED.y, BED.z + 1]);

        await returning.level.disable();
    }, 120_000);
});
