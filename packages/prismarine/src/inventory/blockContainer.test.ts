import { builtInIntents } from '../testing/handlerContext.test.helper';
import { testKernel } from '../testing/kernel.test.helper';
import { KernelEventBus } from '@jsprismarine/kernel';
import type { ServerEvents } from '../events/ServerEvents';
/**
 * A player filling and emptying a chest, through the real handler and a real world.
 *
 * The screens were already opening before this file: a chest showed its contents and a furnace
 * drew its three slots. Nothing could move a stack through any of them, because
 * `ItemStackRequestHandler` owned the player's own containers and the two slots the enchanting
 * table keeps, and a chest's 27 were neither.
 *
 * So the whole chain is driven here rather than mocked: the content build places the block
 * through its own family, `ItemStackRequestHandler.handle` applies the `ItemStackRequest` a
 * client sends for a drag, and the result is read back out of the chunk's own block entity. The
 * provider is a real LevelDB, because what has to survive a logout is the NBT and not a
 * JavaScript object.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { BlockPalette, BlockStateModel } from '@jsprismarine/blocks';
import type { BlockStateDefinition } from '@jsprismarine/blocks';
import type { Logger } from '@jsprismarine/logger';
import { Vector3 } from '@jsprismarine/math';
import { ContainerUiId, WindowTypes } from '@jsprismarine/minecraft';
import { InetAddress } from '@jsprismarine/raknet';
import { vanillaItemDefinitions } from '@jsprismarine/items';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Config } from '../config/Config';
import type Console from '../Console';
import { definitionOf, definitionsOf } from '../content/ContentOptions';
import { buildServerContent } from '../content/ServerContent';
import type { ServerContent } from '../content/ServerContent';
import { serverWorldSource } from '../content/world/serverSource';
import { builtInEntityDefinitions } from '../content/testing';
import { EntityRuntimes } from '../entity/data/live';
import { orbViewOf } from '../entity/data/experienceOrbs';
import { advancementsOf } from '../advancement/progress';
import { Item } from '../item/Item';
import { ItemActor as ItemEntity } from '../entity/data/itemActor';
import type ClientConnection from '../network/ClientConnection';
import Codec2193 from '../network/codec/Codec2193';
import { createConnectedPlayer } from '../player/createConnectedPlayer';
import { sessionsWith } from '../testing/playerSession.test.helper';
import type ContainerSetDataPacket from '@jsprismarine/protocol/bedrock/packet/ContainerSetDataPacket';
import type InventorySlotPacket from '@jsprismarine/protocol/bedrock/packet/InventorySlotPacket';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import { FURNACE_DATA_BURN_DURATION, FURNACE_DATA_BURN_REMAINING, FURNACE_DATA_COOK_TICKS } from '../world/cooking';
import ItemStackRequestHandler from '../editions/bedrock/handler/ItemStackRequestHandler';
import { HandlerContexts } from '../player/context/handlerContexts';
import ItemStackRequestPacket from '@jsprismarine/protocol/bedrock/packet/ItemStackRequestPacket';
import type { ItemStackRequest } from '@jsprismarine/protocol';
import { ItemStackRequestActionType } from '@jsprismarine/protocol';
import type { PermissionManager } from '../permission/PermissionManager';
import type PlayerSession from '../player/PlayerSession';
import { entityIds } from '../entity/entityIds';
import { EYE_HEIGHT } from '../entity/playerEyes';
import { StorePlayer } from '../entity/storePlayer';
import { identityNamed } from '../testing/sessionIdentity.test.helper';
import type Server from '../Server';
import { stub } from '../testing/stub.test.helper';
import UUID from '@jsprismarine/protocol/bedrock/wire/structures/UUID';
import type { ChunkScheduler } from '../world/ChunkScheduler';
import Chunk from '../world/chunk/Chunk';
import type { DimensionTravel } from '../world/portal/DimensionTravel';
import { Dimensions } from '../world/DimensionType';
import type { Generator } from '../world/Generator';
import LevelDB from '../world/providers/leveldb/LevelDB';
import type { World } from '../world/World';
import { openContainerContents } from './containerStore';
import { recordPackItemIds } from '../item/packItemIds';
import { inertEntityRuntime } from '../testing/entityServer';
import { OVERWORLD_STEM_ID } from '@jsprismarine/worldgen';
import { testLevel } from '../testing/level';
import { ChunkCompletionQueue } from '../world/ChunkCompletionQueue';
import { ChatManager } from '../chat/ChatManager';

/** Where the chest stands, and the slot of the player's inventory the diamonds start in. */
const CHEST = { x: 4, y: 64, z: 4 };
const CHEST_PARTNER = { x: 5, y: 64, z: 4 };
const FURNACE = { x: 8, y: 64, z: 8 };
const HELD_SLOT = 0;

/** The blocks this file places, which the fixture content has to declare. */
const BLOCKS = [
    // The air a spawn search reads, which is what a player joining the fixture world needs.
    'minecraft:air',
    'minecraft:chest',
    'minecraft:furnace',
    'minecraft:lit_furnace',
    'minecraft:black_shulker_box',
    'minecraft:stone',
    // A block a pack adds, whose item the content holds only as the block's type.
    'pack:display'
] as const;

/** An item a pack adds, which no captured item table numbers. */
const PACK_ITEM = 'pack:gun';
const PACK_BLOCK = 'pack:display';

/** The items it moves between them. */
const ITEMS = [
    'minecraft:diamond',
    'minecraft:coal',
    'minecraft:iron_ore',
    'minecraft:iron_ingot',
    'minecraft:chest',
    'minecraft:black_shulker_box',
    'minecraft:stone',
    'minecraft:diamond_pickaxe',
    'minecraft:diamond_sword'
] as const;

/**
 * An advancement in the shape of Java's `recipes/` ones, earned by an iron ingot reaching the
 * inventory, which is how a recipe is unlocked from its ingredient.
 */
const INGOT_ADVANCEMENT = 'minecraft:recipes/misc/iron_nugget';

/** Behavior families whose place hooks initialize fixture block entities. */
const BLOCK_BEHAVIORS: ReadonlyMap<string, string> = new Map([
    ['minecraft:chest', 'jsprismarine:container'],
    ['minecraft:furnace', 'jsprismarine:furnace'],
    ['minecraft:lit_furnace', 'jsprismarine:furnace'],
    ['minecraft:black_shulker_box', 'jsprismarine:container']
]);

/**
 * The states each block carries, which have to match the server's own catalog.
 *
 * `blockFromContent` encodes the state a chunk holds against the content's model, and this
 * server writes a chest with the `minecraft:cardinal_direction` its real palette gives one, so a
 * fixture that declared the chest stateless made every read of a placed chest throw.
 */
const STATES_OF: Readonly<Record<string, readonly BlockStateDefinition[]>> = {
    'minecraft:chest': [
        {
            name: 'minecraft:cardinal_direction',
            type: 'string',
            values: ['north', 'south', 'east', 'west'],
            defaultValue: 'north'
        }
    ],
    'minecraft:furnace': [
        {
            name: 'minecraft:cardinal_direction',
            type: 'string',
            values: ['north', 'south', 'east', 'west'],
            defaultValue: 'north'
        }
    ],
    'minecraft:lit_furnace': [
        {
            name: 'minecraft:cardinal_direction',
            type: 'string',
            values: ['north', 'south', 'east', 'west'],
            defaultValue: 'north'
        }
    ]
};

/** One block file in the shape the `jsprismarine_vanilla` overlay writes. */
const blockFile = (identifier: string): unknown => {
    const behavior = BLOCK_BEHAVIORS.get(identifier);

    return {
        format_version: '1.26.20',
        'minecraft:block': {
            description: { identifier },
            components: {
                ...(behavior === undefined ? {} : { 'jsprismarine:behavior': behavior }),
                'minecraft:destructible_by_mining': { seconds_to_destroy: 2.5 },
                'minecraft:destructible_by_explosion': { explosion_resistance: 2.5 },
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
    };
};

let scratch: string;
let previousDirectory: string | undefined;

/** Empty chunks: every block this file reads is one it wrote. */
const generator = (): Generator => ({
    generateChunk: async (cx: number, cz: number) => new Chunk(cx, cz, new Map(), Dimensions.Overworld)
});

/** A server whose content is built over the live world, which is what the container path needs. */
const buildScene = async (name: string) => {
    const intents = builtInIntents();
    const folder = path.join(scratch, 'worlds', name);
    let world: World | undefined;
    let content: ServerContent | undefined;
    const entityRuntimes = new EntityRuntimes();
    const sessions = sessionsWith();
    const server: Server = stub<Server>({
        getSessionManager: () => sessions,
        getChatManager: () => chat,
        // The built-in intent handlers, which the stack request handler hands its moves to.
        getPacketHandlerRegistry: () =>
            stub<ReturnType<Server['getPacketHandlerRegistry']>>({ getIntentHandlers: () => intents }),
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
        getContent: () => {
            if (content === undefined) throw new Error('the content was read before it was built');
            return content;
        },
        // The dimension's runtime the content build opened, where a drop becomes a store stack.
        getEntityRuntime: (dimension: string) => entityRuntimes.at(dimension) ?? inertEntityRuntime(),
        hasEntityRuntime: () => true,
        getStorePlayers: () => entityRuntimes.players,
        getDimensionTravel: () => stub<DimensionTravel>({ touch: async () => {} }),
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
    const level = testLevel({
        name,
        path: folder,
        server,
        provider: new LevelDB(folder, server),
        generator: generator(),
        spawn: new Vector3(0, 64, 0)
    });
    await level.enable();
    world = await level.world(OVERWORLD_STEM_ID);

    const contentWorld = serverWorldSource({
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
                blocks: new Map(BLOCKS.map((id) => [id, definitionOf('blocks', id, blockFile(id))])),
                items: new Map([
                    [
                        PACK_ITEM,
                        definitionOf('items', PACK_ITEM, {
                            format_version: '1.21.50',
                            'minecraft:item': {
                                description: { identifier: PACK_ITEM },
                                components: { 'minecraft:max_stack_size': { value: 1 } }
                            }
                        })
                    ]
                ]),
                entities: new Map(builtInEntityDefinitions()),
                advancements: new Map([
                    [
                        INGOT_ADVANCEMENT,
                        definitionOf('advancements', INGOT_ADVANCEMENT, {
                            criteria: {
                                has_iron_ingot: {
                                    conditions: { items: [{ items: 'minecraft:iron_ingot' }] },
                                    trigger: 'minecraft:inventory_changed'
                                }
                            },
                            requirements: [['has_iron_ingot']]
                        })
                    ]
                ]),
                recipesJava: new Map([
                    [
                        'minecraft:iron_ingot_from_smelting',
                        definitionOf('recipesJava', 'minecraft:iron_ingot_from_smelting', {
                            type: 'minecraft:smelting',
                            ingredient: 'minecraft:iron_ore',
                            result: { id: 'minecraft:iron_ingot' },
                            experience: 0.7,
                            cookingtime: 200
                        })
                    ]
                ])
            }),
            diagnostics: []
        }),
        blockPalette: new BlockPalette(BLOCKS.map((id) => [id, new BlockStateModel(STATES_OF[id] ?? [])])),
        itemDefinitions: vanillaItemDefinitions().filter((definition) =>
            (ITEMS as readonly string[]).includes(definition.identifier)
        )
    });

    // Loaded before anything writes into them: both the block storage and the block entity
    // store drop a write whose chunk is not in memory.
    await world.getChunk(0, 0);

    return { server, world, level, content, blocks: content.world.blockWorld.at('minecraft:overworld') };
};

/** A player standing beside the chest, wired to a session that sends nowhere. */
/** Every packet a built player's session was handed, so a test can read what went out. */
const sentPackets: { name: string; packet: unknown }[] = [];

/** The container properties sent since the list was last cleared, in order. */
const containerDataSent = (): ContainerSetDataPacket[] =>
    sentPackets
        .filter(({ name }) => name === 'ContainerSetDataPacket')
        .map(({ packet }) => packet as ContainerSetDataPacket);

const buildPlayer = (world: World, server: Server, name: string): PlayerSession => {
    const identity = identityNamed(name, UUID.fromRandom().toString());
    const player = new StorePlayer(entityIds.next(), { ...identity, uuid: UUID.fromString(identity.uuid) });
    player.standAt({ x: CHEST.x + 0.5, y: CHEST.y - EYE_HEIGHT, z: CHEST.z + 2.5 });

    const connection = stub<ClientConnection>({
        codec: Codec2193,
        getAddress: () => new InetAddress('127.0.0.1', 19132),
        sendDataPacket: async (packet: NetworkPacket<unknown>) => {
            sentPackets.push({ name: packet.getName(), packet });
        },
        // World ticks drain the connection queue after sending cooking progress; this fixture records packets immediately.
        flushOutboundPackets: async () => {},
        attachPlayerSession: () => {},
        closePlayerSession: async () => {},
        disconnect: async () => {}
    });

    return createConnectedPlayer({
        server,
        connection,
        player,
        identity,
        world
    });
};

/** One slot, as an `ItemStackRequest` names one. */
const at = (containerId: number, slotId: number) => ({
    container: { containerId, dynamicId: null },
    slotId,
    stackNetId: 0
});

/** One request moving a stack between two slots, which is what a drag sends. */
const move = (
    from: ReturnType<typeof at>,
    to: ReturnType<typeof at>,
    count: number,
    type = ItemStackRequestActionType.PLACE
): ItemStackRequest => ({
    requestId: -1,
    actions: [{ type, count, source: from, destination: to }],
    filterStrings: [],
    filterStringCause: 0
});

/** Runs requests through the real handler and answers with the result of the first one. */
const apply = async (server: Server, player: PlayerSession, requests: ItemStackRequest[]) => {
    await HandlerContexts.of(server).runInput(
        new ItemStackRequestHandler(),
        Object.assign(new ItemStackRequestPacket(), { requests }),
        player,
        (error) => {
            throw error;
        }
    );
};

/** What the chunk's own block entity says is in a container, by slot. */
const storedItems = (blocks: ReturnType<ServerContent['world']['blockWorld']['at']>, position: typeof CHEST) =>
    blocks.getBlockData(position)?.items ?? [];

describe('a block container a player can put things in', () => {
    beforeAll(() => {
        previousDirectory = process.env.JSP_DIR;
        scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'jsp-container-'));
        process.env.JSP_DIR = scratch;
    });

    afterAll(() => {
        if (previousDirectory === undefined) delete process.env.JSP_DIR;
        else process.env.JSP_DIR = previousDirectory;

        fs.rmSync(scratch, { recursive: true, force: true });
    });

    it('takes a stack into a chest, gives it back, and keeps it across a reopen', async () => {
        const scene = await buildScene('round-trip');
        const { server, world, level, blocks } = scene;
        const player = buildPlayer(world, server, 'Filler');

        blocks.setBlock(CHEST, 'minecraft:chest');
        expect(blocks.getBlockData(CHEST)?.capacity).toBe(27);

        player
            .getInventory()
            .container('inventory')
            .set(HELD_SLOT, new Item({ name: 'minecraft:diamond', count: 12 }));

        const opened = await player.openBlockContainer(
            new Vector3(CHEST.x, CHEST.y, CHEST.z),
            'minecraft:chest',
            openContainerContents(player, CHEST, 'minecraft:chest')
        );
        expect(opened?.screen).toBe(WindowTypes.CONTAINER);

        await apply(server, player, [
            move(
                at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, HELD_SLOT),
                at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 5),
                12
            )
        ]);

        expect(storedItems(blocks, CHEST)[5]).toEqual({ identifier: 'minecraft:diamond', count: 12 });
        expect(player.getInventory().container('inventory').get(HELD_SLOT)).toBeNull();

        // Out again, into a different inventory slot, which is the other half of the gesture.
        await apply(server, player, [
            move(at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 5), at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, 9), 12)
        ]);

        expect(storedItems(blocks, CHEST)[5]).toBeUndefined();
        expect(player.getInventory().container('inventory').get(9)?.getName()).toBe('minecraft:diamond');
        expect(player.getInventory().container('inventory').get(9)?.getAmount()).toBe(12);

        // Back in, then through a save and a fresh world over the same database: what a chest
        // holds has to be in the chunk's NBT and not in anything this process is keeping.
        await apply(server, player, [
            move(at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, 9), at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 5), 12)
        ]);
        await world.save();
        await level.disable();

        const reopened = await buildScene('round-trip');
        expect(storedItems(reopened.blocks, CHEST)[5]).toEqual({ identifier: 'minecraft:diamond', count: 12 });
        await reopened.level.disable();
    }, 120_000);

    it('keeps a pack item and a pack block in a chest, numbered as the client knows them', async () => {
        const scene = await buildScene('pack-items');
        const { server, world, content, blocks } = scene;
        // The numbers the join payloads give the two, which this fixture's palette cannot build;
        // `contentPayloads.test.ts` checks that a build records them.
        const gun = 3001;
        const display = -1501;
        recordPackItemIds(content, Codec2193.protocolVersion, [
            { name: PACK_ITEM, runtimeId: gun },
            { name: PACK_BLOCK, runtimeId: display }
        ]);
        const wireIdOf = (item: Item | null | undefined): number | undefined => item?.toStackDescriptor(Codec2193).id;

        const player = buildPlayer(world, server, 'Gunner');
        blocks.setBlock(CHEST, 'minecraft:chest');
        const inventory = player.getInventory().container('inventory');
        // As the creative menu hands them over: the number the client picked them by.
        inventory.set(0, new Item({ runtimeId: gun, name: PACK_ITEM, count: 1, content }));
        inventory.set(1, new Item({ runtimeId: display, name: PACK_BLOCK, count: 4, content }));

        await player.openBlockContainer(
            new Vector3(CHEST.x, CHEST.y, CHEST.z),
            'minecraft:chest',
            openContainerContents(player, CHEST, 'minecraft:chest')
        );
        await apply(server, player, [
            move(at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, 0), at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 5), 1),
            move(at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, 1), at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 6), 4)
        ]);

        expect(storedItems(blocks, CHEST)[5]).toEqual({ identifier: PACK_ITEM, count: 1 });
        expect(storedItems(blocks, CHEST)[6]).toEqual({ identifier: PACK_BLOCK, count: 4 });

        // What a reopen sends: both stacks, under the numbers the client's item registry gave them.
        const reopened = openContainerContents(player, CHEST, 'minecraft:chest');
        expect(reopened[5]?.getName()).toBe(PACK_ITEM);
        expect(wireIdOf(reopened[5])).toBe(gun);
        expect(reopened[6]?.getName()).toBe(PACK_BLOCK);
        expect(wireIdOf(reopened[6])).toBe(display);

        // And back out, which reads the chest's slot rather than the stack that went in.
        await apply(server, player, [
            move(at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 6), at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, 9), 4)
        ]);
        expect(storedItems(blocks, CHEST)[6]).toBeUndefined();
        expect(inventory.get(9)?.getName()).toBe(PACK_BLOCK);
        expect(inventory.get(9)?.getAmount()).toBe(4);
        expect(wireIdOf(inventory.get(9))).toBe(display);
        await scene.level.disable();
    });

    // @bdsSee furnace-fuel-slot
    it('takes a stack out of a furnace output, and back in as the pinned servers do', async () => {
        const scene = await buildScene('furnace');
        const { server, world, level, blocks } = scene;
        const player = buildPlayer(world, server, 'Smelter');

        blocks.setBlock(FURNACE, 'minecraft:furnace');
        blocks.setBlockData(FURNACE, {
            items: [undefined, undefined, { identifier: 'minecraft:stone', count: 1 }],
            capacity: 3
        });

        // With the content, which is where the coal reads that it burns.
        player
            .getInventory()
            .container('inventory')
            .set(HELD_SLOT, new Item({ name: 'minecraft:coal', count: 8, content: server.getContent() }));

        await player.openBlockContainer(
            new Vector3(FURNACE.x, FURNACE.y, FURNACE.z),
            'minecraft:furnace',
            openContainerContents(player, FURNACE, 'minecraft:furnace')
        );

        // The fuel slot takes it, because that is what a player puts coal in.
        await apply(server, player, [
            move(
                at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, HELD_SLOT),
                at(ContainerUiId.FURNACE_FUEL_CONTAINER, 1),
                8
            )
        ]);
        expect(storedItems(blocks, FURNACE)[1]).toEqual({ identifier: 'minecraft:coal', count: 8 });

        // The output comes out, which is the only way to empty a furnace.
        await apply(server, player, [
            move(at(ContainerUiId.FURNACE_RESULT_CONTAINER, 2), at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, 3), 1)
        ]);
        expect(player.getInventory().container('inventory').get(3)?.getName()).toBe('minecraft:stone');
        expect(storedItems(blocks, FURNACE)[2]).toBeFalsy();

        // A Java click puts nothing in the output, but a Bedrock client may, as the pinned servers take it.
        await apply(server, player, [
            move(at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, 3), at(ContainerUiId.FURNACE_RESULT_CONTAINER, 2), 1)
        ]);
        expect(storedItems(blocks, FURNACE)[2]).toEqual({ identifier: 'minecraft:stone', count: 1 });

        await level.disable();
    }, 120_000);

    /**
     * Java's `FurnaceResultSlot` pays everything a furnace cooked to whoever takes from its
     * result, and the furnace owes nothing after. Ten iron ingots at 0.7 is exactly 7 points in
     * float, so no draw decides the payout.
     */
    it('pays the experience a furnace stored to the player who takes its result', async () => {
        const scene = await buildScene('furnace-experience');
        const { server, world, level, blocks } = scene;
        const player = buildPlayer(world, server, 'Smelter');
        await world.addPlayer(player);

        blocks.setBlock(FURNACE, 'minecraft:furnace');
        blocks.setBlockData(FURNACE, {
            items: [undefined, undefined, { identifier: 'minecraft:iron_ingot', count: 10 }],
            capacity: 3,
            recipesUsed: { 'minecraft:iron_ingot_from_smelting': 10 }
        });
        await player.openBlockContainer(
            new Vector3(FURNACE.x, FURNACE.y, FURNACE.z),
            'minecraft:furnace',
            openContainerContents(player, FURNACE, 'minecraft:furnace')
        );

        const orbPoints = (): number[] =>
            world
                .dataEntities()
                .runtime.entities()
                .toArray()
                .flatMap((entity) => {
                    const orb = entity.removed === undefined ? orbViewOf(entity) : undefined;
                    return orb === undefined ? [] : [orb.value * orb.count];
                });

        // One ingot out of ten pays for all ten.
        await apply(server, player, [
            move(at(ContainerUiId.FURNACE_RESULT_CONTAINER, 2), at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, 3), 1)
        ]);
        expect(player.getInventory().container('inventory').get(3)?.getName()).toBe('minecraft:iron_ingot');
        expect(orbPoints()).toEqual([7]);
        expect(blocks.getBlockData(FURNACE)?.['recipesUsed']).toBeUndefined();

        // The rest of the stack pays nothing more.
        await apply(server, player, [
            move(at(ContainerUiId.FURNACE_RESULT_CONTAINER, 2), at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, 4), 9)
        ]);
        expect(orbPoints()).toEqual([7]);

        await level.disable();
    });

    /**
     * Java raises `inventory_changed` for every slot of the player's inventory that changes, and
     * the `recipes/` advancements that unlock a recipe from its ingredient listen for it. Only a
     * pickup, a craft and `/give` raised it, so an ingot taken out of a furnace or a chest
     * unlocked nothing.
     */
    it('earns an inventory_changed advancement from a stack taken out of a furnace or a chest', async () => {
        const scene = await buildScene('furnace-advancement');
        const { server, world, level, blocks } = scene;
        const advancement = scene.content.advancements.get(INGOT_ADVANCEMENT);
        if (advancement === undefined) throw new Error('the fixture advancement did not load');

        const smelter = buildPlayer(world, server, 'Ingots');
        await world.addPlayer(smelter);
        blocks.setBlock(FURNACE, 'minecraft:furnace');
        blocks.setBlockData(FURNACE, {
            items: [undefined, undefined, { identifier: 'minecraft:iron_ingot', count: 2 }],
            capacity: 3
        });
        await smelter.openBlockContainer(
            new Vector3(FURNACE.x, FURNACE.y, FURNACE.z),
            'minecraft:furnace',
            openContainerContents(smelter, FURNACE, 'minecraft:furnace')
        );
        expect(advancementsOf(smelter.keyed()).isDone(advancement)).toBe(false);
        await apply(server, smelter, [
            move(at(ContainerUiId.FURNACE_RESULT_CONTAINER, 2), at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, 3), 2)
        ]);
        expect(advancementsOf(smelter.keyed()).isDone(advancement)).toBe(true);

        const looter = buildPlayer(world, server, 'Looter');
        await world.addPlayer(looter);
        blocks.setBlock(CHEST, 'minecraft:chest');
        blocks.setBlockData(CHEST, { items: [{ identifier: 'minecraft:iron_ingot', count: 1 }], capacity: 27 });
        await looter.openBlockContainer(
            new Vector3(CHEST.x, CHEST.y, CHEST.z),
            'minecraft:chest',
            openContainerContents(looter, CHEST, 'minecraft:chest')
        );
        expect(advancementsOf(looter.keyed()).isDone(advancement)).toBe(false);
        await apply(server, looter, [
            move(at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 0), at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, 5), 1)
        ]);
        expect(looter.getInventory().container('inventory').get(5)?.getName()).toBe('minecraft:iron_ingot');
        expect(advancementsOf(looter.keyed()).isDone(advancement)).toBe(true);

        await level.disable();
    });

    // The lit furnace is its own block, and a slot count that fell back to a chest's 27 put a
    // 27-slot backing behind the three-slot furnace screen, which the client drew as empty.
    it('shows a burning furnace holding what it is cooking', async () => {
        const scene = await buildScene('lit-contents');
        const { server, world, level, blocks } = scene;
        const player = buildPlayer(world, server, 'Smelter');

        blocks.setBlock(FURNACE, 'minecraft:lit_furnace');
        blocks.setBlockData(FURNACE, {
            items: [
                { identifier: 'minecraft:iron_ore', count: 4 },
                { identifier: 'minecraft:coal', count: 2 },
                { identifier: 'minecraft:iron_ingot', count: 1 }
            ],
            capacity: 3
        });

        const contents = openContainerContents(player, FURNACE, 'minecraft:lit_furnace');

        expect(contents).toHaveLength(3);
        expect(contents.map((entry) => entry?.getName())).toEqual([
            'minecraft:iron_ore',
            'minecraft:coal',
            'minecraft:iron_ingot'
        ]);

        await level.disable();
    }, 120_000);

    /**
     * The progress arrow and the flame are `ContainerSetDataPacket` properties and nothing
     * else: the client draws them from property 0 against a fixed cook total, and from
     * properties 1 and 2 as the fraction of the current fuel left. A server that only wrote
     * the block entity left both at zero, so a furnace cooked with a dead screen in front of
     * it.
     */
    it('reports cook and burn progress to a player watching the furnace', async () => {
        const scene = await buildScene('progress');
        const { server, world, level, blocks } = scene;
        const player = buildPlayer(world, server, 'Smelter');
        await world.addPlayer(player);
        // The progress goes to the world's online players, which is what a joined player is.
        await player.join();

        blocks.setBlock(FURNACE, 'minecraft:furnace');
        blocks.setBlockData(FURNACE, {
            items: [
                { identifier: 'minecraft:iron_ore', count: 4 },
                { identifier: 'minecraft:coal', count: 4 },
                undefined
            ],
            capacity: 3
        });

        await player.openBlockContainer(
            new Vector3(FURNACE.x, FURNACE.y, FURNACE.z),
            'minecraft:furnace',
            openContainerContents(player, FURNACE, 'minecraft:furnace')
        );

        sentPackets.length = 0;
        for (let tick = 1; tick <= 40; tick++) {
            level.setTicks(tick);
            await world.update(tick);
        }

        const data = containerDataSent();
        const windowId = player.getOpenBlockContainer()?.windowId;
        expect(data.every((packet) => packet.containerId === windowId)).toBe(true);

        // Property 0 is the cook ticks the arrow is drawn from, and it has to move.
        const cook = data.filter(({ id }) => id === FURNACE_DATA_COOK_TICKS).map(({ value }) => value);
        expect(cook.length).toBeGreaterThan(1);
        expect(cook.at(-1)).toBeGreaterThan(cook[0]!);

        // One is the fuel left and two is what it started with, which is the flame's fraction.
        const remaining = data.filter(({ id }) => id === FURNACE_DATA_BURN_REMAINING).map(({ value }) => value);
        const duration = data.filter(({ id }) => id === FURNACE_DATA_BURN_DURATION).map(({ value }) => value);
        expect(duration.at(-1)).toBeGreaterThan(0);
        expect(remaining.at(-1)).toBeLessThan(duration.at(-1)!);
        expect(remaining.at(-1)).toBeGreaterThan(0);

        await level.disable();
    }, 120_000);

    it('primes a screen once and then sends only what changes', async () => {
        const scene = await buildScene('progress-quiet');
        const { server, world, level, blocks } = scene;
        const player = buildPlayer(world, server, 'Smelter');
        await world.addPlayer(player);
        await player.join();

        // Nothing to cook, so no counter moves and the screen needs no packet at all.
        blocks.setBlock(FURNACE, 'minecraft:furnace');
        blocks.setBlockData(FURNACE, { items: [undefined, undefined, undefined], capacity: 3 });

        // The open primes the screen with the state the block entity holds, whatever that state is.
        sentPackets.length = 0;
        await player.openBlockContainer(
            new Vector3(FURNACE.x, FURNACE.y, FURNACE.z),
            'minecraft:furnace',
            openContainerContents(player, FURNACE, 'minecraft:furnace')
        );
        expect(containerDataSent().map(({ id, value }) => [id, value])).toEqual([
            [FURNACE_DATA_COOK_TICKS, 0],
            [FURNACE_DATA_BURN_REMAINING, 0],
            [FURNACE_DATA_BURN_DURATION, 0]
        ]);

        // Nothing is cooking, so no counter moves and the screen is told nothing more.
        sentPackets.length = 0;
        for (let tick = 1; tick <= 20; tick++) {
            level.setTicks(tick);
            await world.update(tick);
        }

        expect(containerDataSent()).toEqual([]);

        await level.disable();
    }, 120_000);

    it('smelts an input in a lit furnace over world ticks', async () => {
        const scene = await buildScene('smelting');
        const { server, world, level, blocks } = scene;
        await world.addPlayer(buildPlayer(world, server, 'Smelter'));

        blocks.setBlock(FURNACE, 'minecraft:furnace');
        blocks.setBlockData(FURNACE, {
            items: [
                { identifier: 'minecraft:iron_ore', count: 1 },
                { identifier: 'minecraft:coal', count: 1 },
                undefined
            ],
            capacity: 3
        });

        for (let tick = 1; tick < 200; tick++) {
            level.setTicks(tick);
            await world.update(tick);
        }

        expect(storedItems(blocks, FURNACE)[2]).toBeUndefined();

        level.setTicks(200);
        await world.update(200);

        expect(blocks.getBlock(FURNACE)?.identifier).toBe('minecraft:lit_furnace');
        expect(storedItems(blocks, FURNACE)[0]).toBeUndefined();
        expect(storedItems(blocks, FURNACE)[2]).toEqual({ identifier: 'minecraft:iron_ingot', count: 1 });

        await level.disable();
    }, 120_000);

    /**
     * The tick takes the ore and puts the ingot in the output itself, so no `ItemStackResponse`
     * tells the screen. The output slot stayed empty until the player closed the furnace and
     * opened it again (#3748).
     */
    it('shows a player watching the furnace the item it finishes, without a reopen', async () => {
        const scene = await buildScene('smelting-watched');
        const { server, world, level, blocks } = scene;
        const player = buildPlayer(world, server, 'Smelter');
        await world.addPlayer(player);
        await player.join();

        blocks.setBlock(FURNACE, 'minecraft:furnace');
        blocks.setBlockData(FURNACE, {
            items: [
                { identifier: 'minecraft:iron_ore', count: 2 },
                { identifier: 'minecraft:coal', count: 2 },
                undefined
            ],
            capacity: 3
        });

        await player.openBlockContainer(
            new Vector3(FURNACE.x, FURNACE.y, FURNACE.z),
            'minecraft:furnace',
            openContainerContents(player, FURNACE, 'minecraft:furnace')
        );
        const windowId = player.getOpenBlockContainer()?.windowId;

        const slotsSent = (): InventorySlotPacket[] =>
            sentPackets
                .filter(({ name }) => name === 'InventorySlotPacket')
                .map(({ packet }) => packet as InventorySlotPacket)
                .filter((packet) => packet.windowId === windowId);
        const shown = (packet: InventorySlotPacket | undefined) =>
            packet?.item === null || packet === undefined
                ? undefined
                : Item.fromStackDescriptor({ protocolVersion: 2193 }, packet.item);

        // The first tick burns a coal, which the fuel slot has to show.
        sentPackets.length = 0;
        level.setTicks(1);
        await world.update(1);
        // The furnace screen's own container names, as the client numbers its three slots.
        expect(slotsSent().map(({ containerId, inventorySlot }) => [containerId, inventorySlot])).toEqual([
            [ContainerUiId.FURNACE_FUEL_CONTAINER, 1]
        ]);
        expect(slotsSent()[0]?.item?.stackSize).toBe(1);

        sentPackets.length = 0;
        for (let tick = 2; tick <= 200; tick++) {
            level.setTicks(tick);
            await world.update(tick);
        }

        const finished = slotsSent();
        expect(finished.map(({ containerId, inventorySlot }) => [containerId, inventorySlot])).toEqual([
            [ContainerUiId.FURNACE_INGREDIENT_CONTAINER, 0],
            [ContainerUiId.FURNACE_RESULT_CONTAINER, 2]
        ]);
        expect(finished[0]?.item?.stackSize).toBe(1);
        const ingot = shown(finished[1]);
        expect(ingot?.getName()).toBe('minecraft:iron_ingot');
        // Under an id, so the client can take the ingot out without reopening the screen.
        expect(finished[1]?.item?.stackNetId).toBeGreaterThan(0);

        await level.disable();
    });

    it('addresses both halves of a double chest as one run of 54 slots', async () => {
        const scene = await buildScene('double');
        const { server, world, level, blocks } = scene;
        const player = buildPlayer(world, server, 'Hoarder');

        blocks.setBlock(CHEST, 'minecraft:chest');
        blocks.setBlock(CHEST_PARTNER, 'minecraft:chest');
        expect(blocks.getBlockData(CHEST_PARTNER)?.['pairedWith']).toEqual(CHEST);

        player
            .getInventory()
            .container('inventory')
            .set(HELD_SLOT, new Item({ name: 'minecraft:diamond', count: 3 }));

        const contents = openContainerContents(player, CHEST_PARTNER, 'minecraft:chest');
        expect(contents).toHaveLength(54);

        await player.openBlockContainer(
            new Vector3(CHEST_PARTNER.x, CHEST_PARTNER.y, CHEST_PARTNER.z),
            'minecraft:chest',
            contents
        );

        // Slot 30 is the seventh slot of the second half, which is the chest with the higher x.
        await apply(server, player, [
            move(
                at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, HELD_SLOT),
                at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 30),
                3
            )
        ]);

        expect(storedItems(blocks, CHEST)[3]).toBeUndefined();
        expect(storedItems(blocks, CHEST_PARTNER)[3]).toEqual({ identifier: 'minecraft:diamond', count: 3 });

        await level.disable();
    }, 120_000);

    it('spills what a chest holds when the chest is broken', async () => {
        const scene = await buildScene('break');
        const { server, world, level, blocks } = scene;
        const player = buildPlayer(world, server, 'Breaker');

        blocks.setBlock(CHEST, 'minecraft:chest');
        player
            .getInventory()
            .container('inventory')
            .set(HELD_SLOT, new Item({ name: 'minecraft:diamond', count: 7 }));

        await player.openBlockContainer(
            new Vector3(CHEST.x, CHEST.y, CHEST.z),
            'minecraft:chest',
            openContainerContents(player, CHEST, 'minecraft:chest')
        );
        await apply(server, player, [
            move(
                at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, HELD_SLOT),
                at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 0),
                7
            )
        ]);
        expect(storedItems(blocks, CHEST)[0]).toEqual({ identifier: 'minecraft:diamond', count: 7 });

        await world.breakBlock(new Vector3(CHEST.x, CHEST.y, CHEST.z));

        // The diamonds among what fell, which is the half of the break the block entity owns:
        // the chest itself comes from the loot roll and the family's stand-in for it.
        const dropped = world
            .getActors()
            .filter((entity): entity is ItemEntity => entity instanceof ItemEntity)
            .map((entity) => entity.getItem());

        expect(dropped.map((item) => item?.getName())).toContain('minecraft:diamond');
        expect(dropped.find((item) => item?.getName() === 'minecraft:diamond')?.getAmount()).toBe(7);
        expect(blocks.getBlock(CHEST)?.identifier).toBe('minecraft:air');

        await level.disable();
    }, 120_000);

    // Java's `AbstractFurnaceBlockEntity.preRemoveSideEffects` pays a broken furnace's stored
    // experience at the block's center, so none of it is lost with the block.
    it('pays the experience a broken furnace stored at its center', async () => {
        const scene = await buildScene('furnace-break');
        const { world, level, blocks } = scene;

        blocks.setBlock(FURNACE, 'minecraft:furnace');
        blocks.setBlockData(FURNACE, {
            items: [undefined, undefined, { identifier: 'minecraft:iron_ingot', count: 10 }],
            capacity: 3,
            recipesUsed: { 'minecraft:iron_ingot_from_smelting': 10 }
        });

        await world.breakBlock(new Vector3(FURNACE.x, FURNACE.y, FURNACE.z));

        const orbs = world
            .dataEntities()
            .runtime.entities()
            .toArray()
            .flatMap((entity) => {
                const orb = entity.removed === undefined ? orbViewOf(entity) : undefined;
                return orb === undefined ? [] : [{ points: orb.value * orb.count, at: entity.position }];
            });
        expect(orbs.map(({ points }) => points)).toEqual([7]);
        expect(orbs[0]?.at.x).toBeCloseTo(FURNACE.x + 0.5);
        expect(orbs[0]?.at.z).toBeCloseTo(FURNACE.z + 0.5);
        expect(blocks.getBlock(FURNACE)?.identifier).toBe('minecraft:air');

        await level.disable();
    });

    it('gives each player their own ender chest from the same block', async () => {
        const scene = await buildScene('ender');
        const { server, world, level, blocks } = scene;
        blocks.setBlock(CHEST, 'minecraft:ender_chest');
        const first = buildPlayer(world, server, 'First');
        const second = buildPlayer(world, server, 'Second');

        first
            .getInventory()
            .container('inventory')
            .set(HELD_SLOT, new Item({ name: 'minecraft:diamond', count: 5 }));

        for (const player of [first, second]) {
            await player.openBlockContainer(
                new Vector3(CHEST.x, CHEST.y, CHEST.z),
                'minecraft:ender_chest',
                openContainerContents(player, CHEST, 'minecraft:ender_chest')
            );
        }

        await apply(server, first, [
            move(
                at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, HELD_SLOT),
                at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 2),
                5
            )
        ]);

        // The first player's own 27 slots, and nothing of the second player's: an ender chest
        // is the one container the block does not hold.
        expect(first.getInventory().container('ender_chest').get(2)?.getName()).toBe('minecraft:diamond');
        expect(second.getInventory().container('ender_chest').get(2)).toBeNull();

        await level.disable();
    }, 120_000);

    it('lets a broken shulker box leave with what is in it, enchantments and all', async () => {
        const scene = await buildScene('shulker');
        const { server, world, blocks, content } = scene;
        const player = buildPlayer(world, server, 'Packer');

        blocks.setBlock(CHEST, 'minecraft:black_shulker_box');

        const pickaxe = new Item({ name: 'minecraft:diamond_pickaxe', count: 1, content }).withEnchantments({
            'minecraft:fortune': 3
        });
        player.getInventory().container('inventory').set(HELD_SLOT, pickaxe);

        await player.openBlockContainer(
            new Vector3(CHEST.x, CHEST.y, CHEST.z),
            'minecraft:black_shulker_box',
            openContainerContents(player, CHEST, 'minecraft:black_shulker_box')
        );
        await apply(server, player, [
            move(
                at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, HELD_SLOT),
                at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 0),
                1
            )
        ]);
        expect(storedItems(blocks, CHEST)[0]?.enchantments).toEqual({ 'minecraft:fortune': 3 });

        await world.breakBlock(new Vector3(CHEST.x, CHEST.y, CHEST.z));

        const dropped = world
            .getActors()
            .filter((entity): entity is ItemEntity => entity instanceof ItemEntity)
            .map((entity) => entity.getItem());

        // Nothing spilled, and the box on the ground is carrying the enchanted pickaxe.
        expect(dropped.map((item) => item?.getName())).not.toContain('minecraft:diamond_pickaxe');

        const box = dropped.find((item) => item?.getName() === 'minecraft:black_shulker_box');
        const held = box?.getContents()[0];
        expect(held?.getName()).toBe('minecraft:diamond_pickaxe');
        expect(held?.getEnchantmentLevel('minecraft:fortune')).toBe(3);
    }, 120_000);

    it('gives back the enchantments, durability, name and lore a stack went in with', async () => {
        const scene = await buildScene('metadata');
        const { server, world, level, blocks, content } = scene;
        const player = buildPlayer(world, server, 'Enchanter');

        blocks.setBlock(CHEST, 'minecraft:chest');

        const pickaxe = new Item({ name: 'minecraft:diamond_pickaxe', count: 1, content })
            .withEnchantments({ 'minecraft:fortune': 3, 'minecraft:unbreaking': 2 })
            .withDisplay('Rockbreaker', ['Mined a million blocks']);
        pickaxe.durability = pickaxe.getMaxDurability() - 57;
        player.getInventory().container('inventory').set(HELD_SLOT, pickaxe);

        await player.openBlockContainer(
            new Vector3(CHEST.x, CHEST.y, CHEST.z),
            'minecraft:chest',
            openContainerContents(player, CHEST, 'minecraft:chest')
        );
        await apply(server, player, [
            move(
                at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, HELD_SLOT),
                at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 5),
                1
            )
        ]);

        expect(storedItems(blocks, CHEST)[5]).toEqual({
            identifier: 'minecraft:diamond_pickaxe',
            count: 1,
            damage: 57,
            customName: 'Rockbreaker',
            lore: ['Mined a million blocks'],
            enchantments: { 'minecraft:fortune': 3, 'minecraft:unbreaking': 2 }
        });

        // Bedrock's own compound, so a vanilla tool reading this chest sees an item and not a
        // blob of this server's JSON: the name, the count and the slot at the top level, and
        // the client's own `ench` numbers under `tag`.
        const chunk = await world.getChunk(0, 0);
        const stored = chunk.getBlockEntity(CHEST.x, CHEST.y, CHEST.z)?.toNBT();
        const entries = [...(stored?.getList('Items', false) ?? [])];
        expect(entries).toHaveLength(1);
        expect(entries[0].getString('Name', '')).toBe('minecraft:diamond_pickaxe');
        expect(entries[0].getByte('Count', 0)).toBe(1);
        expect(entries[0].getByte('Slot', -1)).toBe(5);
        expect([...entries[0].getCompound('tag', false)!.getList('ench', false)!]).toHaveLength(2);

        await world.save();
        await level.disable();

        // Out of a fresh world over the same database, and back into a player's hand, which is
        // the only reading of the record that proves nothing was lost on the way.
        const reopened = await buildScene('metadata');
        const second = buildPlayer(reopened.world, reopened.server, 'Enchanter');
        await second.openBlockContainer(
            new Vector3(CHEST.x, CHEST.y, CHEST.z),
            'minecraft:chest',
            openContainerContents(second, CHEST, 'minecraft:chest')
        );
        await apply(reopened.server, second, [
            move(at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 5), at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, 2), 1)
        ]);

        const back = second.getInventory().container('inventory').get(2);
        expect(back?.getName()).toBe('minecraft:diamond_pickaxe');
        expect(back?.getEnchantmentLevel('minecraft:fortune')).toBe(3);
        expect(back?.getEnchantmentLevel('minecraft:unbreaking')).toBe(2);
        expect(back!.getMaxDurability() - back!.getDurability()).toBe(57);
        expect(back?.getCustomName()).toBe('Rockbreaker');
        expect(back?.getLore()).toEqual(['Mined a million blocks']);

        await reopened.level.disable();
    }, 120_000);

    it('keeps an enchantment no Bedrock number names, such as sweeping edge', async () => {
        const scene = await buildScene('sweeping');
        const { server, world, level, blocks, content } = scene;
        const player = buildPlayer(world, server, 'Swordsman');

        blocks.setBlock(CHEST, 'minecraft:chest');

        const sword = new Item({ name: 'minecraft:diamond_sword', count: 1, content }).withEnchantments({
            'minecraft:sweeping_edge': 3
        });
        player.getInventory().container('inventory').set(HELD_SLOT, sword);

        await player.openBlockContainer(
            new Vector3(CHEST.x, CHEST.y, CHEST.z),
            'minecraft:chest',
            openContainerContents(player, CHEST, 'minecraft:chest')
        );
        await apply(server, player, [
            move(
                at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, HELD_SLOT),
                at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 0),
                1
            )
        ]);

        // `ench` cannot carry it - the client has no number for sweeping edge - so the Java id
        // beside it is the whole of the round trip.
        const chunk = await world.getChunk(0, 0);
        const entry = [...(chunk.getBlockEntity(CHEST.x, CHEST.y, CHEST.z)?.toNBT().getList('Items', false) ?? [])][0];
        expect(entry.getCompound('tag', false)?.getList('ench', false)).toBeNull();

        await world.save();
        await level.disable();

        const reopened = await buildScene('sweeping');
        expect(storedItems(reopened.blocks, CHEST)[0]?.enchantments).toEqual({ 'minecraft:sweeping_edge': 3 });
        await reopened.level.disable();
    }, 120_000);

    it('keeps two players at one chest looking at the same slots', async () => {
        const scene = await buildScene('viewers');
        const { server, world, level, blocks } = scene;
        const first = buildPlayer(world, server, 'First');
        const second = buildPlayer(world, server, 'Second');
        await world.addPlayer(first);
        await world.addPlayer(second);

        blocks.setBlock(CHEST, 'minecraft:chest');
        first
            .getInventory()
            .container('inventory')
            .set(HELD_SLOT, new Item({ name: 'minecraft:diamond', count: 2 }));

        for (const player of [first, second]) {
            await player.openBlockContainer(
                new Vector3(CHEST.x, CHEST.y, CHEST.z),
                'minecraft:chest',
                openContainerContents(player, CHEST, 'minecraft:chest')
            );
        }

        await apply(server, first, [
            move(
                at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, HELD_SLOT),
                at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 1),
                2
            )
        ]);

        // The second player's own request reads the block rather than anything their window
        // kept, so what the first player put in is there to be taken.
        await apply(server, second, [
            move(at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 1), at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, 4), 2)
        ]);

        expect(second.getInventory().container('inventory').get(4)?.getName()).toBe('minecraft:diamond');
        expect(storedItems(blocks, CHEST)[1]).toBeUndefined();

        await level.disable();
    }, 120_000);

    describe('in the change log', () => {
        /** The block and block entity entries of the world's last sealed tick. */
        const blockEntries = (world: World) =>
            (world.lastChangeTick()?.entries ?? []).flatMap((entry) =>
                entry.kind === 'field' && (entry.field === 'block' || entry.field === 'block-entity') ? [entry] : []
            );

        it("logs a stack put in a chest as one field of the chest's block entity", async () => {
            const { server, world, level, blocks } = await buildScene('logged-chest');
            const player = buildPlayer(world, server, 'Logged');
            blocks.setBlock(CHEST, 'minecraft:chest');
            player
                .getInventory()
                .container('inventory')
                .set(HELD_SLOT, new Item({ name: 'minecraft:diamond', count: 3 }));
            await player.openBlockContainer(
                new Vector3(CHEST.x, CHEST.y, CHEST.z),
                'minecraft:chest',
                openContainerContents(player, CHEST, 'minecraft:chest')
            );
            // An empty tick, which logs the chest's placement between ticks before the tick under test.
            world.beginChangeTick();
            world.sealChangeTick();

            world.beginChangeTick();
            await apply(server, player, [
                move(
                    at(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, HELD_SLOT),
                    at(ContainerUiId.LEVEL_ENTITY_CONTAINER, 5),
                    3
                )
            ]);
            world.sealChangeTick();

            expect(blockEntries(world)).toEqual([
                expect.objectContaining({ address: { ...CHEST, field: 'items.5' }, before: null })
            ]);
            await level.disable();
        }, 120_000);

        it('logs a lit furnace as at most one data entry a tick while it cooks', async () => {
            const { server, world, level, blocks } = await buildScene('logged-furnace');
            await world.addPlayer(buildPlayer(world, server, 'Smelter'));
            blocks.setBlock(FURNACE, 'minecraft:furnace');
            blocks.setBlockData(FURNACE, {
                items: [
                    { identifier: 'minecraft:iron_ore', count: 1 },
                    { identifier: 'minecraft:coal', count: 1 }
                ],
                capacity: 3
            });

            const dataEntries: number[] = [];
            for (let tick = 1; tick <= 20; tick++) {
                level.setTicks(tick);
                await world.update(tick);
                const furnace = blockEntries(world).filter(
                    (entry) => entry.field === 'block-entity' && entry.address.field === 'data'
                );
                dataEntries.push(furnace.length);
            }

            // Lit on the first tick, so every tick after it advances the arrow and the flame.
            expect(dataEntries.slice(1).every((count) => count === 1)).toBe(true);
            await level.disable();
        }, 120_000);

        it('appends no block entries while nothing happens', async () => {
            const { server, world, level, blocks } = await buildScene('logged-idle');
            await world.addPlayer(buildPlayer(world, server, 'Idle'));
            blocks.setBlock(CHEST, 'minecraft:chest');
            blocks.setBlock(FURNACE, 'minecraft:furnace');
            // Settle what the placements queued.
            for (let tick = 1; tick <= 5; tick++) {
                level.setTicks(tick);
                await world.update(tick);
            }

            const appended: number[] = [];
            for (let tick = 6; tick <= 25; tick++) {
                level.setTicks(tick);
                await world.update(tick);
                appended.push(blockEntries(world).length);
            }

            expect(appended).toEqual(Array.from({ length: 20 }, () => 0));
            await level.disable();
        }, 120_000);
    });
});
