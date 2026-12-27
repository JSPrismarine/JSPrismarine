import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { BlockPalette, vanillaBlockPalette } from '@jsprismarine/blocks';
import { bedrockBlockStates, javaBlockStates } from '@jsprismarine/mapping';
import { Vector3 } from '@jsprismarine/math';
import type { Logger } from '@jsprismarine/logger';
import { Difficulty, Gametype, LevelSoundEventName } from '@jsprismarine/minecraft';
import { constantRandom } from '@jsprismarine/predicates';
import { vanillaItemDefinitions } from '@jsprismarine/items';
import { beforeEach, describe, expect, it } from 'vitest';

import { advancementsOf } from '../advancement/progress';
import { Attributes } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import HumanInventory from '../inventory/HumanInventory';
import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import { inertEntityRuntime } from '../testing/entityServer';
import { definitionOf, definitionsOf } from '../content/ContentOptions';
import { overlayPackPath } from '../content/packStack';
import { buildServerContent } from '../content/ServerContent';
import type { ServerContent } from '../content/ServerContent';
import type { ContentPosition } from '../content/world/adapter';
import { serverWorldSource } from '../content/world/serverSource';
import type { ServerWorldHandle } from '../content/world/serverSource';
import { Item } from './Item';
import { consumeHeldItem, useItemInAir, useItemOnBlock } from './interaction';
import { createBlockEntity } from '../world/generators/datadriven/javaGeneratedContent';
import Chunk from '../world/chunk/Chunk';
import { Dimensions } from '../world/DimensionType';
import { createEngineWorld } from '../world/EngineWorld';
import type { World } from '../world/World';
import { WorldSystems } from '../world/WorldSystems';
import { NULL_WORLD_CHANGE_SINK } from '../world/WorldChangeSink';
import { contentBlockTickHandlers } from '../world/blockTicks';
import { contentRedstoneUpdateHandlers } from '../world/redstoneUpdates';
import type PlayerSession from '../player/PlayerSession';
import { Position } from '../world/Position';
import { fakeLevel, testWorld } from '../testing/level';
import { stub } from '../testing/stub.test.helper';
import type Server from '../Server';
import type { Config } from '../config/Config';
import { sessionOnPrototype } from '../testing/storePlayer.test.helper';
import { testKernel } from '../testing/kernel.test.helper';

/** One call to the session's container opener, as the harness records it. */
interface OpenedContainer {
    readonly identifier: string;
    readonly at: Vector3;
    readonly contents: readonly (Item | null)[];
}

/** The part of a session's open-window state the block interaction reads. */
interface OpenWindow {
    readonly identifier: string;
    readonly position: Vector3;
}

/** The blocks the fixture declares, which are also the whole of its palette. */
const BLOCKS = [
    'minecraft:air',
    'minecraft:stone',
    'minecraft:dirt',
    'minecraft:farmland',
    'minecraft:water',
    'minecraft:lava',
    'minecraft:oak_planks',
    'minecraft:fire',
    'minecraft:wheat',
    'minecraft:wooden_door',
    'minecraft:chest',
    'minecraft:black_shulker_box',
    'minecraft:end_portal',
    'minecraft:end_portal_frame',
    'minecraft:oak_stairs',
    'minecraft:crafting_table',
    'minecraft:leaf_litter',
    'minecraft:snow_layer',
    'minecraft:piston',
    'minecraft:redstone_wire',
    'minecraft:torch',
    'minecraft:redstone_torch',
    'minecraft:redstone_lamp',
    'minecraft:lit_redstone_lamp',
    'minecraft:unpowered_repeater',
    'minecraft:unpowered_comparator',
    'minecraft:short_grass',
    'minecraft:trapdoor',
    'minecraft:lantern',
    'minecraft:cauldron',
    'minecraft:oak_slab',
    'minecraft:oak_double_slab'
] as const;

/** The items the fixture declares, which is one of each family the tests reach. */
const ITEMS = [
    'minecraft:bucket',
    'minecraft:glass_bottle',
    'minecraft:water_bucket',
    'minecraft:lava_bucket',
    'minecraft:milk_bucket',
    'minecraft:potion',
    'minecraft:bone_meal',
    'minecraft:wheat_seeds',
    'minecraft:bread',
    'minecraft:chest',
    'minecraft:stick',
    'minecraft:black_shulker_box',
    'minecraft:diamond_pickaxe',
    'minecraft:diamond_hoe',
    'minecraft:end_portal_frame',
    'minecraft:ender_eye',
    'minecraft:oak_stairs',
    'minecraft:oak_slab',
    'minecraft:crafting_table',
    'minecraft:piston',
    'minecraft:redstone',
    'minecraft:torch',
    'minecraft:redstone_torch',
    'minecraft:repeater',
    'minecraft:comparator',
    'minecraft:flint_and_steel',
    'minecraft:ender_eye',
    'minecraft:empty_map',
    'minecraft:snowball',
    'minecraft:trapdoor',
    'minecraft:lantern'
];

const DIMENSION = 'minecraft:overworld';

/**
 * Four advancements, one per block trigger the click path raises.
 *
 * Trigger only and no conditions: `location_check` resolves the block out of the live world
 * through the level rather than out of the event, and what is under test here is that the call
 * site raises the trigger at all.
 */
const blockUseAdvancements = () =>
    new Map([
        [
            'test:any_use',
            definitionOf('advancements', 'test:any_use', {
                criteria: { used: { trigger: 'minecraft:any_block_use' } },
                requirements: [['used']]
            })
        ],
        [
            'test:default_use',
            definitionOf('advancements', 'test:default_use', {
                criteria: { used: { trigger: 'minecraft:default_block_use' } },
                requirements: [['used']]
            })
        ],
        [
            'test:item_used',
            definitionOf('advancements', 'test:item_used', {
                criteria: { used: { trigger: 'minecraft:item_used_on_block' } },
                requirements: [['used']]
            })
        ],
        [
            'test:placed',
            definitionOf('advancements', 'test:placed', {
                criteria: { placed: { trigger: 'minecraft:placed_block' } },
                requirements: [['placed']]
            })
        ]
    ]);

/**
 * Java's `#minecraft:replaceable`, cut down to what the fixture holds. Java names the snow layer
 * `snow`, which is what the block's own answer has to translate `minecraft:snow_layer` to.
 */
const replaceableTag = () =>
    new Map([
        [
            'block/minecraft:replaceable',
            definitionOf('tags', 'block/minecraft:replaceable', {
                values: ['minecraft:air', 'minecraft:leaf_litter', 'minecraft:snow', 'minecraft:short_grass']
            })
        ]
    ]);

/** Java's hoe transformer, cut to the rule the tests reach: dirt tills into dry farmland. */
const hoeTransformer = () =>
    new Map([
        [
            'minecraft:hoe',
            definitionOf('blockTransformers', 'minecraft:hoe', [
                {
                    block_state_provider: {
                        type: 'minecraft:rule_based',
                        rules: [
                            {
                                if_true: { type: 'minecraft:matching_blocks', blocks: 'minecraft:dirt' },
                                then: { id: 'minecraft:farmland', properties: { moisture: '0' } }
                            }
                        ]
                    },
                    disallowed_faces: ['down'],
                    item_damage_per_use: 1,
                    sound: 'minecraft:item.hoe.till'
                }
            ])
        ]
    ]);

/** One block definition, read from the overlay the server itself loads. */
const overlayBlock = (identifier: string) => {
    const file = join(overlayPackPath(), 'blocks', `${identifier.slice('minecraft:'.length)}.block.json`);
    return definitionOf('blocks', identifier, JSON.parse(readFileSync(file, 'utf8')));
};

/** The sessions each {@link liveWorld} answers `viewerOf` with. */
const viewersOf = new WeakMap<World, Map<bigint, PlayerSession>>();

/** A `World` holding one chunk, for the interaction path to act on, with real systems. */
const liveWorld = (
    content: () => ServerContent
): {
    world: World;
    chunk: Chunk;
    sounds: () => string[];
    changed: () => string[];
    redstoneUpdates: { position: ContentPosition; identifier: string; power: number }[];
} => {
    const chunk = new Chunk(0, 0);
    const heard: string[] = [];
    const shown: string[] = [];
    // A real store, so the block writes are logged and reach the sink as a sealed tick does.
    const runtime = inertEntityRuntime();
    const store = runtime.runtime.store;
    const redstoneUpdates: { position: ContentPosition; identifier: string; power: number }[] = [];

    const kernel = testKernel();
    const viewers = new Map<bigint, PlayerSession>();
    const world: World = Object.assign(
        testWorld({
            level: fakeLevel({ spawn: new Vector3(8, 64, 8) }),
            server: stub<Server>({
                getConfig: () => stub<Config>({ getDifficulty: () => Difficulty.NORMAL }),
                // The advancement engine, so the triggers `useItemOnBlock` raises have somewhere
                // to land. Read late, because the content is built over this world.
                getContent: () => content(),
                getLogger: () => stub<Logger>({ debug: () => {}, error: () => {}, verbose: () => {}, warn: () => {} }),
                // Rolled for the pitch of an eye of ender's launch.
                getRandom: () => () => 0.5,
                getEntityRuntime: () => runtime,
                hasEntityRuntime: () => true,
                // Where an item use raises its guard and after events.
                getKernel: () => kernel
            })
        }),
        {
            chunks: new Map([[Chunk.packXZ(0, 0), chunk]]),
            // The players {@link playerHolding} built, which is how the actor port finds a
            // source's session and reads whether it is creative.
            viewerOf: (runtimeId: bigint) => viewers.get(runtimeId)
        }
    );

    viewersOf.set(world, viewers);

    world.attachChangeSink({
        ...NULL_WORLD_CHANGE_SINK,
        tickSealed: ({ entries }) => {
            for (const entry of entries) {
                if (entry.kind === 'occurrence' && entry.occurrence === 'named-sound') heard.push(entry.data.name);
                // A block's own sound by its event and block, and the player who made it, such as
                // `place minecraft:stone by 1`.
                if (entry.kind === 'occurrence' && entry.occurrence === 'block-sound') {
                    const block = BlockRuntimeIds.getState(entry.data.block)?.name;
                    const by = entry.data.madeBy === null ? '' : ` by ${entry.data.madeBy}`;
                    heard.push(`${LevelSoundEventName[entry.data.sound]} ${block}${by}`);
                }
                const block =
                    entry.kind === 'field' && entry.field === 'block'
                        ? { ...entry.address, block: entry.after }
                        : entry.kind === 'occurrence' && entry.occurrence === 'block-shown'
                          ? entry.data
                          : undefined;
                if (block === undefined) continue;
                shown.push(`${block.x},${block.y},${block.z} ${BlockRuntimeIds.getState(block.block)?.name}`);
            }
        }
    });
    store.beginTick();
    /** The blocks clients were told about so far, which seals the open tick and opens the next. */
    const changed = (): string[] => {
        store.sealTick();
        store.beginTick();
        return shown;
    };
    /** The sounds clients were told about so far, which seals the open tick and opens the next. */
    const sounds = (): string[] => {
        store.sealTick();
        store.beginTick();
        return heard;
    };
    return { world, chunk, sounds, changed, redstoneUpdates };
};

/** Connects content redstone hooks the way {@link WorldManager} does in the running server. */
const installWorldSystems = (
    world: World,
    content: ServerContent,
    redstoneUpdates: { position: ContentPosition; identifier: string; power: number }[]
): void => {
    const handlers = contentRedstoneUpdateHandlers({
        content,
        world: () => world,
        report: (identifier, error) => {
            throw new Error(`${identifier} redstone update failed: ${String(error)}`);
        }
    });
    Object.assign(world, {
        systems: new WorldSystems({
            view: {
                dimension: Dimensions.Overworld,
                blockAt: (x: number, y: number, z: number) => world.loadedBlockAt(x, y, z),
                loadedChunks: () => [{ x: 0, z: 0 }]
            },
            world: createEngineWorld(world),
            blockTickHandlers: contentBlockTickHandlers({
                content,
                world: () => world,
                report: (identifier, error) => {
                    throw new Error(`${identifier} block tick failed: ${String(error)}`);
                }
            }),
            redstoneUpdateHandlers: {
                ...handlers,
                dispatch: (at, block, power) => {
                    redstoneUpdates.push({ position: at, identifier: block.name, power });
                    handlers.dispatch(at, block, power);
                }
            }
        })
    });
};

/**
 * A player reduced to what {@link useItemOnBlock} and {@link useItemInAir} read off one.
 *
 * Built as the members the path calls over the real prototype rather than constructed, because
 * a `PlayerSession` is a network session and this is a test about what a click does to the world. The
 * session answers `getPlayer`, which is how the actor port finds the player and reads its game
 * mode. The inventory is a real one with the stack in hotbar slot 0, because a placement takes
 * from it.
 */
/**
 * Each player's runtime id. Distinct from each other and from real entities' ids, because
 * advancement progress is kept by it.
 */
let nextPlayerRuntimeId = 1n << 40n;

const playerHolding = (
    world: World,
    holding: string | Item,
    sneaking = false,
    gamemode: Gametype = Gametype.SURVIVAL,
    rotation: { pitch: number; yaw: number } = { pitch: 0, yaw: 0 }
): PlayerSession => {
    const item = typeof holding === 'string' ? new Item({ runtimeId: 1, name: holding, meta: 0, count: 1 }) : holding;
    const inventory = new HumanInventory();
    inventory.container('inventory').set(0, item);
    inventory.setHandSlot(0);
    let openWindow: OpenWindow | undefined;
    const session = {
        opened: [] as { identifier: string; at: Vector3; contents: readonly (Item | null)[] }[],
        inventoriesSent: 0,
        sendInventory: async () => void session.inventoriesSent++,
        getOpenBlockContainer: () => openWindow,
        openBlockContainer: async (at: Vector3, blockIdentifier: string, contents: readonly (Item | null)[] = []) => {
            const current = openWindow;
            if (
                current?.identifier === blockIdentifier &&
                current.position.getX() === at.getX() &&
                current.position.getY() === at.getY() &&
                current.position.getZ() === at.getZ()
            ) {
                return current;
            }

            const opened: OpenWindow = { identifier: blockIdentifier, position: at };
            session.opened.push({ identifier: blockIdentifier, at, contents });
            openWindow = opened;
            return openWindow;
        },
        send: async () => {}
    };

    const runtimeId = nextPlayerRuntimeId++;
    // What entity code reads of the player and of its actor, which a click hands it as the source.
    const entity = {
        getWorld: () => world,
        getServer: () => world.getServer(),
        getPosition: () => new Vector3(1.5, 65, 1.5),
        getFeetY: () => 65 - 1.62,
        getBox: () => ({ width: 0.6, height: 1.8 }),
        getStatusEffects: () => [],
        getEquipment: () => ({})
    };
    const player: PlayerSession = Object.assign(
        sessionOnPrototype(
            {
                getInventory: () => inventory,
                // Its own name, because per-player services are keyed by the name of a player with no XUID.
                getName: () => `tester-${runtimeId}`,
                isFlying: () => false,
                getSaturation: () => 5,
                getFallDistance: () => 0,
                getFood: () => 20,
                isOnGround: () => true,
                isSneaking: () => sneaking,
                isSprinting: () => false,
                isOp: () => false,
                gamemode,
                pitch: rotation.pitch,
                yaw: rotation.yaw,
                attributes: new Attributes(Attributes.getPlayerDefaults()),
                getWorld: entity.getWorld,
                getPosition: () => Position.fromVector3(entity.getPosition(), world),
                getServer: entity.getServer,
                getFeetY: entity.getFeetY,
                getBox: entity.getBox,
                getStatusEffects: entity.getStatusEffects,
                getEquipment: entity.getEquipment
            },
            { runtimeId, actor: entity }
        ),
        // The session double counts what it is sent, which a real session does not.
        {
            sendInventory: session.sendInventory,
            getOpenBlockContainer: session.getOpenBlockContainer,
            openBlockContainer: session.openBlockContainer,
            send: session.send
        }
    );
    sends.set(player, session);
    viewersOf.get(world)?.set(runtimeId, player);
    return player;
};

/** What each {@link playerHolding} session was sent, which the double alone counts. */
const sends = new WeakMap<PlayerSession, { inventoriesSent: number; opened: OpenedContainer[] }>();

/** The inventory sends {@link playerHolding}'s session counted. */
const sessionOf = (player: PlayerSession) => {
    const counted = sends.get(player);
    if (counted === undefined) throw new Error('not a playerHolding session');
    return counted;
};

/** Writes a block straight into the chunk, which is the ground the click then acts on. */
const place = (chunk: Chunk, at: ContentPosition, identifier: string, states: Record<string, unknown> = {}): void => {
    const runtimeId = BlockRuntimeIds.tryGetByState(identifier, states as Record<string, string | number | boolean>);
    if (runtimeId === null) throw new Error(`no ${identifier} in state ${JSON.stringify(states)}`);
    chunk.setBlockRuntimeId(at.x & 0xf, at.y, at.z & 0xf, runtimeId);
};

/** The table a generated chest names, and the three bread it rolls. */
const IGLOO_TABLE = 'minecraft:chests/igloo_chest';
const IGLOO_LOOT = {
    type: 'minecraft:chest',
    pools: [
        {
            rolls: 1,
            entries: [
                {
                    type: 'minecraft:item',
                    name: 'minecraft:bread',
                    modifier: [{ type: 'minecraft:set_count', count: 3 }]
                }
            ]
        }
    ]
};

describe('useItemOnBlock', () => {
    let world: World;
    let chunk: Chunk;
    let sounds: () => string[];
    let changed: () => string[];
    let redstoneUpdates: { position: ContentPosition; identifier: string; power: number }[];
    let content: ServerContent;
    let handle: ServerWorldHandle;

    beforeEach(() => {
        let built: ServerContent | undefined;
        ({ world, chunk, sounds, changed, redstoneUpdates } = liveWorld(() => built!));

        handle = serverWorldSource({
            worldFor: () => world,
            content: () => built!,
            seed: 1234n,
            difficulty: () => Difficulty.NORMAL,
            // Every chance comes up, so a growth step is a fact about the rule.
            random: constantRandom(0)
        });

        content = buildServerContent({
            load: () => ({
                definitions: definitionsOf({
                    blocks: new Map(BLOCKS.map((id) => [id, overlayBlock(id)])),
                    advancements: blockUseAdvancements(),
                    tags: replaceableTag(),
                    blockTransformers: hoeTransformer(),
                    lootTablesJava: new Map([[IGLOO_TABLE, definitionOf('lootTablesJava', IGLOO_TABLE, IGLOO_LOOT)]])
                }),
                diagnostics: []
            }),
            blockPalette: new BlockPalette(
                BLOCKS.map((identifier) => [identifier, vanillaBlockPalette().entry(identifier)!.model])
            ),
            itemDefinitions: vanillaItemDefinitions().filter((definition) => ITEMS.includes(definition.identifier)),
            seed: 1234n,
            world: handle
        });
        built = content;
        installWorldSystems(world, content, redstoneUpdates);
    });

    /** The click, as the path takes it. */
    const click = (
        player: PlayerSession,
        at: ContentPosition,
        face = 1,
        rotation?: { pitch: number; yaw: number },
        faceLocation = { x: 0.5, y: 1, z: 0.5 }
    ) =>
        useItemOnBlock({
            content,
            actors: handle.actorsAt(DIMENSION),
            player,
            position: at,
            face,
            faceLocation,
            ...(rotation === undefined ? {} : { rotation })
        });

    describe.each([Gametype.SURVIVAL, Gametype.CREATIVE])('liquid containers in mode %s', (gamemode) => {
        it.each([
            ['minecraft:water', 'minecraft:bucket'],
            ['minecraft:lava', 'minecraft:bucket'],
            ['minecraft:water', 'minecraft:glass_bottle']
        ])('charges one container when using %s with %s', (liquid, container) => {
            const at = { x: 3, y: 64, z: 3 };
            place(chunk, at, liquid, { liquid_depth: 0 });
            const player = playerHolding(world, new Item({ name: container, count: 2, content }), false, gamemode);

            expect(click(player, at)).toBe('handled');

            expect(player.getInventory().container('inventory').get(0)?.getAmount()).toBe(
                gamemode === Gametype.CREATIVE ? 2 : 1
            );
            expect(sessionOf(player).inventoriesSent).toBe(1);
            expect(world.loadedBlockAt(at.x, at.y, at.z)?.name).toBe(
                container === 'minecraft:bucket' ? 'minecraft:air' : liquid
            );
        });
    });

    // A bucket that fills or empties becomes a different item, which the hand has to take in
    // place of the one it held, or the click picked up or poured out the liquid for free.
    it.each([
        ['minecraft:water', 'minecraft:water_bucket'],
        ['minecraft:lava', 'minecraft:lava_bucket']
    ])('turns the one bucket held into a bucket of %s', (liquid, filled) => {
        const at = { x: 3, y: 64, z: 3 };
        place(chunk, at, liquid, { liquid_depth: 0 });
        const player = playerHolding(world, new Item({ name: 'minecraft:bucket', count: 1, content }));

        expect(click(player, at)).toBe('handled');

        const inventory = player.getInventory().container('inventory');
        expect(inventory.get(0)?.getName()).toBe(filled);
        expect(inventory.get(0)?.getAmount()).toBe(1);
        expect(inventory.stacks().filter((stack) => stack.getName() !== 'minecraft:air')).toHaveLength(1);
        expect(sessionOf(player).inventoriesSent).toBe(1);
        expect(world.loadedBlockAt(at.x, at.y, at.z)?.name).toBe('minecraft:air');
    });

    it.each([
        ['minecraft:water_bucket', 'minecraft:water'],
        ['minecraft:lava_bucket', 'minecraft:lava']
    ])('empties %s into an empty bucket', (filled, liquid) => {
        const below = { x: 4, y: 63, z: 4 };
        place(chunk, below, 'minecraft:stone');
        const player = playerHolding(world, new Item({ name: filled, count: 1, content }));

        expect(click(player, below)).toBe('handled');

        const inventory = player.getInventory().container('inventory');
        expect(inventory.get(0)?.getName()).toBe('minecraft:bucket');
        expect(inventory.get(0)?.getAmount()).toBe(1);
        expect(sessionOf(player).inventoriesSent).toBe(1);
        expect(world.loadedBlockAt(4, 64, 4)?.name).toBe(liquid);
    });

    it('keeps the filled bucket a creative player pours out', () => {
        const below = { x: 4, y: 63, z: 4 };
        place(chunk, below, 'minecraft:stone');
        const player = playerHolding(
            world,
            new Item({ name: 'minecraft:water_bucket', count: 1, content }),
            false,
            Gametype.CREATIVE
        );

        expect(click(player, below)).toBe('handled');

        expect(player.getInventory().container('inventory').get(0)?.getName()).toBe('minecraft:water_bucket');
        expect(world.loadedBlockAt(4, 64, 4)?.name).toBe('minecraft:water');
    });

    it('runs the block family, so a door opens for a player, who made its sound', () => {
        place(chunk, { x: 2, y: 63, z: 2 }, 'minecraft:stone');
        place(chunk, { x: 2, y: 64, z: 2 }, 'minecraft:wooden_door', { upper_block_bit: false, open_bit: false });
        place(chunk, { x: 2, y: 65, z: 2 }, 'minecraft:wooden_door', { upper_block_bit: true, open_bit: false });

        const player = playerHolding(world, 'minecraft:stick');
        expect(click(player, { x: 2, y: 64, z: 2 })).toBe('handled');

        expect(world.loadedBlockAt(2, 64, 2)?.states['open_bit']).toBe(1);
        expect(world.loadedBlockAt(2, 65, 2)?.states['open_bit']).toBe(1);
        expect(sounds()).toContain(`door.open minecraft:wooden_door by ${player.getRuntimeId()}`);
    });

    // Java links the seed to its crop in code, in `Items`, so the click path's own table has
    // to know it: a click that resolved `wheat_seeds` to no block planted nothing at all.
    it('plants wheat on the farmland the seeds are used on', () => {
        place(chunk, { x: 9, y: 63, z: 6 }, 'minecraft:farmland', { moisturized_amount: 7 });
        world.getSystems().onChunkLoaded(0, 0);
        world.getSystems().lighting.flush();

        expect(click(playerHolding(world, 'minecraft:wheat_seeds'), { x: 9, y: 63, z: 6 })).toBe('handled');

        expect(world.loadedBlockAt(9, 64, 6)?.name).toBe('minecraft:wheat');
        expect(world.loadedBlockAt(9, 64, 6)?.states['growth']).toBe(0);
    });

    it('runs the item family, so bone meal grows the crop it is used on', () => {
        place(chunk, { x: 6, y: 63, z: 6 }, 'minecraft:farmland', { moisturized_amount: 7 });
        place(chunk, { x: 6, y: 64, z: 6 }, 'minecraft:wheat', { growth: 0 });
        world.getSystems().onChunkLoaded(0, 0);
        world.getSystems().lighting.flush();

        expect(click(playerHolding(world, 'minecraft:bone_meal'), { x: 6, y: 64, z: 6 })).toBe('handled');

        // Java's `CropBlock.performBonemeal`: two to five stages at once, whatever the world's roll.
        const growth = Number(world.loadedBlockAt(6, 64, 6)?.states['growth']);
        expect(growth).toBeGreaterThanOrEqual(2);
        expect(growth).toBeLessThanOrEqual(5);
    });

    it("stacks a slab onto the top face of a bottom slab into the double block, as Java's SlabBlock does", () => {
        place(chunk, { x: 6, y: 64, z: 6 }, 'minecraft:oak_slab', { 'minecraft:vertical_half': 'bottom' });
        world.getSystems().onChunkLoaded(0, 0);

        expect(click(playerHolding(world, 'minecraft:oak_slab'), { x: 6, y: 64, z: 6 })).toBe('handled');

        expect(world.loadedBlockAt(6, 64, 6)?.name).toBe('minecraft:oak_double_slab');
        expect(world.loadedBlockAt(6, 65, 6)?.name).toBe('minecraft:air');
    });

    it('puts a slab clicked against the lower half of a bottom slab beside it rather than into it', () => {
        place(chunk, { x: 6, y: 64, z: 6 }, 'minecraft:oak_slab', { 'minecraft:vertical_half': 'bottom' });
        world.getSystems().onChunkLoaded(0, 0);

        // Face 2 is north; the click lands below the side's middle.
        click(playerHolding(world, 'minecraft:oak_slab'), { x: 6, y: 64, z: 6 }, 2, undefined, {
            x: 0.5,
            y: 0.25,
            z: 0
        });

        expect(world.loadedBlockAt(6, 64, 6)?.name).toBe('minecraft:oak_slab');
        expect(world.loadedBlockAt(6, 64, 5)?.name).toBe('minecraft:oak_slab');
    });

    it('refuses a door under a ceiling and keeps it in the hand, as Java does', () => {
        place(chunk, { x: 6, y: 63, z: 6 }, 'minecraft:stone');
        place(chunk, { x: 6, y: 65, z: 6 }, 'minecraft:stone');
        world.getSystems().onChunkLoaded(0, 0);

        const door = new Item({ name: 'minecraft:wooden_door', count: 1, content });
        const player = playerHolding(world, door);
        click(player, { x: 6, y: 63, z: 6 });

        expect(world.loadedBlockAt(6, 64, 6)?.name).toBe('minecraft:air');
        expect(world.loadedBlockAt(6, 65, 6)?.name).toBe('minecraft:stone');
        expect(player.getInventory().equipment('mainhand')?.getAmount()).toBe(1);
    });

    it('refuses a torch with nothing to stand or hang on', () => {
        place(chunk, { x: 6, y: 65, z: 6 }, 'minecraft:stone');
        world.getSystems().onChunkLoaded(0, 0);

        // Face 0 is the underside: the torch would go below the stone, with air everywhere else.
        click(playerHolding(world, 'minecraft:torch'), { x: 6, y: 65, z: 6 }, 0, { pitch: -90, yaw: 0 });

        expect(world.loadedBlockAt(6, 64, 6)?.name).toBe('minecraft:air');
    });

    it('leaves bone meal in the hand on a block that is no bone meal target', () => {
        place(chunk, { x: 6, y: 64, z: 6 }, 'minecraft:stone');

        const meal = new Item({ name: 'minecraft:bone_meal', count: 2, content });
        const player = playerHolding(world, meal);
        click(player, { x: 6, y: 64, z: 6 });

        expect(player.getInventory().equipment('mainhand')?.getAmount()).toBe(2);
    });

    it('tills dirt with a hoe and plays the farmland sound to everyone near, the tiller too', () => {
        // Bedrock has no `item.hoe.till`: BDS sends the `item.use.on` level sound event with the farmland's runtime
        // id, and the client plays the farmland's material. The tiller's client plays nothing
        // of its own, so nobody is left out.
        place(chunk, { x: 5, y: 63, z: 5 }, 'minecraft:dirt');

        expect(click(playerHolding(world, 'minecraft:diamond_hoe'), { x: 5, y: 63, z: 5 })).toBe('handled');

        expect(world.loadedBlockAt(5, 63, 5)?.name).toBe('minecraft:farmland');
        expect(sounds()).toEqual(['item.use.on minecraft:farmland']);
    });

    it('takes the bone meal a survival use spends out of the hand', () => {
        // `vanilla:bone_meal` answers `onUseOn` with the stack one shorter; the dispatch has
        // to put that answer back in the slot the way `useItemOnEntity` already does, or no
        // use-on-block interaction can ever cost an item.
        place(chunk, { x: 6, y: 63, z: 6 }, 'minecraft:farmland', { moisturized_amount: 7 });
        place(chunk, { x: 6, y: 64, z: 6 }, 'minecraft:wheat', { growth: 0 });
        world.getSystems().onChunkLoaded(0, 0);
        world.getSystems().lighting.flush();

        const meal = new Item({ name: 'minecraft:bone_meal', count: 2, content });
        const player = playerHolding(world, meal);

        expect(click(player, { x: 6, y: 64, z: 6 })).toBe('handled');

        expect(player.getInventory().container('inventory').get(0)?.getAmount()).toBe(1);
        expect(player.getInventory().equipment('mainhand')?.getAmount()).toBe(1);
    });

    it('ignites the air beside the clicked east face and reports that block change', () => {
        place(chunk, { x: 7, y: 64, z: 7 }, 'minecraft:oak_planks');
        const player = playerHolding(world, 'minecraft:flint_and_steel');

        expect(click(player, { x: 7, y: 64, z: 7 }, 5)).toBe('handled');

        expect(world.loadedBlockAt(8, 64, 7)?.name).toBe('minecraft:fire');
        expect(changed()).toContain('8,64,7 minecraft:fire');
    });

    it('places a chest through the content, so it gets its block entity', () => {
        place(chunk, { x: 4, y: 63, z: 4 }, 'minecraft:stone');

        expect(click(playerHolding(world, 'minecraft:chest'), { x: 4, y: 63, z: 4 })).toBe('handled');

        expect(world.loadedBlockAt(4, 64, 4)?.name).toBe('minecraft:chest');
        expect(content.world.blockWorld.at(DIMENSION).getBlockData({ x: 4, y: 64, z: 4 })?.capacity).toBe(27);
    });

    it('puts a shulker box back down holding what it was carrying', () => {
        place(chunk, { x: 8, y: 63, z: 8 }, 'minecraft:stone');

        const pickaxe = new Item({ name: 'minecraft:diamond_pickaxe', count: 1, content }).withEnchantments({
            'minecraft:fortune': 3
        });
        const box = new Item({ name: 'minecraft:black_shulker_box', count: 1, content }).withContents([pickaxe]);

        expect(click(playerHolding(world, box), { x: 8, y: 63, z: 8 })).toBe('handled');

        const data = content.world.blockWorld.at(DIMENSION).getBlockData({ x: 8, y: 64, z: 8 });
        expect(data?.capacity).toBe(27);
        expect(data?.items?.[0]).toEqual({
            identifier: 'minecraft:diamond_pickaxe',
            count: 1,
            enchantments: { 'minecraft:fortune': 3 }
        });
    });

    it('puts a block back down carrying the block entity data it was picked with', () => {
        place(chunk, { x: 8, y: 63, z: 8 }, 'minecraft:stone');

        const sign = {
            waxed: true,
            front: { text: 'hello', color: 'black', glowing: false },
            back: { text: '', color: 'black', glowing: false }
        };
        const chest = new Item({ name: 'minecraft:chest', count: 1, content }).withComponents({
            'minecraft:block_entity_data': { sign }
        });

        expect(click(playerHolding(world, chest), { x: 8, y: 63, z: 8 })).toBe('handled');

        const data = content.world.blockWorld.at(DIMENSION).getBlockData({ x: 8, y: 64, z: 8 });
        expect(data?.capacity).toBe(27);
        expect(data?.sign).toEqual(sign);
    });

    it('does not restore command block data for a player who may not edit command blocks', () => {
        place(chunk, { x: 8, y: 63, z: 8 }, 'minecraft:stone');

        const chest = new Item({ name: 'minecraft:chest', count: 1, content }).withComponents({
            'minecraft:block_entity_data': {
                sign: {
                    waxed: false,
                    front: { text: 'hi', color: 'black', glowing: false },
                    back: { text: '', color: 'black', glowing: false }
                },
                commandBlock: { command: 'say pwned', successCount: 1 }
            }
        });

        expect(click(playerHolding(world, chest, false, Gametype.CREATIVE), { x: 8, y: 63, z: 8 })).toBe('handled');

        const data = content.world.blockWorld.at(DIMENSION).getBlockData({ x: 8, y: 64, z: 8 });
        expect(data?.sign).toEqual({
            waxed: false,
            front: { text: 'hi', color: 'black', glowing: false },
            back: { text: '', color: 'black', glowing: false }
        });
        expect(data?.commandBlock).toBeUndefined();
    });

    it('opens a chest, with what the chest is holding', async () => {
        place(chunk, { x: 4, y: 63, z: 4 }, 'minecraft:stone');
        click(playerHolding(world, 'minecraft:chest'), { x: 4, y: 63, z: 4 });
        content.world.blockWorld
            .at(DIMENSION)
            .setBlockData(
                { x: 4, y: 64, z: 4 },
                { capacity: 27, items: [{ identifier: 'minecraft:stick', count: 5 }] }
            );

        const player = playerHolding(world, 'minecraft:stick');
        expect(click(player, { x: 4, y: 64, z: 4 })).toBe('handled');

        // The open is sent rather than awaited, so the click can be answered now.
        await Promise.resolve();

        const session = sessionOf(player);
        expect(session.opened).toHaveLength(1);
        expect(session.opened[0]!.identifier).toBe('minecraft:chest');
        expect(session.opened[0]!.at).toEqual(new Vector3(4, 64, 4));
        expect(session.opened[0]!.contents).toHaveLength(27);
        expect(session.opened[0]!.contents[0]?.getName()).toBe('minecraft:stick');
        expect(session.opened[0]!.contents[0]?.getAmount()).toBe(5);
        expect(session.opened[0]!.contents[1]).toBeNull();
        expect(sounds()).toContain('random.chestopen');
    });

    it('rolls a generated chest on the open that first shows it', async () => {
        // The block entity is the one `javaGeneratedContent` writes for a structure's chest:
        // a loot table, a seed, and nothing in it. Before the open hook, the player saw the
        // 27 empty slots that tag stands for.
        place(chunk, { x: 6, y: 64, z: 6 }, 'minecraft:chest', { 'minecraft:cardinal_direction': 'north' });
        chunk.setBlockEntity(
            createBlockEntity({ request: { id: 'minecraft:chest', lootTable: IGLOO_TABLE }, x: 6, y: 64, z: 6 }, 1234n)!
        );

        const player = playerHolding(world, 'minecraft:stick');
        expect(click(player, { x: 6, y: 64, z: 6 })).toBe('handled');
        await Promise.resolve();

        const session = sessionOf(player);
        const shown = session.opened[0]!.contents.filter((entry) => entry !== null);
        // Three bread, over as many slots as Java's own split put them in: a chest with 27
        // free slots and one stack of more than one gets the stack spread rather than piled.
        expect(shown.every((entry) => entry.getName() === 'minecraft:bread')).toBe(true);
        expect(shown.reduce((total, entry) => total + entry.getAmount(), 0)).toBe(3);

        // And the chest keeps it: the tag is gone and the items are in the block entity, so
        // the next player to open it is shown the same chest rather than a fresh roll.
        const stored = content.world.blockWorld.at(DIMENSION).getBlockData({ x: 6, y: 64, z: 6 });
        expect(stored?.items?.filter((item) => item !== undefined)).toEqual(
            shown.map((entry) => ({ identifier: 'minecraft:bread', count: entry.getAmount() }))
        );
        expect(chunk.getBlockEntity(6, 64, 6)!.toNBT().has('LootTable')).toBe(false);
    });

    /** Whether a player earned one of the fixture's advancements. */
    const earned = (player: PlayerSession, id: string): boolean => {
        const advancement = content.advancements.get(id);
        return advancement !== undefined && advancementsOf(player.keyed()).isDone(advancement);
    };

    it('raises the block-use triggers when the block took the click', () => {
        place(chunk, { x: 2, y: 63, z: 2 }, 'minecraft:stone');
        place(chunk, { x: 2, y: 64, z: 2 }, 'minecraft:wooden_door', { upper_block_bit: false, open_bit: false });
        place(chunk, { x: 2, y: 65, z: 2 }, 'minecraft:wooden_door', { upper_block_bit: true, open_bit: false });

        const player = playerHolding(world, 'minecraft:stick');
        click(player, { x: 2, y: 64, z: 2 });

        expect(earned(player, 'test:any_use')).toBe(true);
        expect(earned(player, 'test:default_use')).toBe(true);
        expect(earned(player, 'test:item_used')).toBe(false);
    });

    it('raises item_used_on_block when the item took the click', () => {
        place(chunk, { x: 6, y: 63, z: 6 }, 'minecraft:farmland', { moisturized_amount: 7 });
        place(chunk, { x: 6, y: 64, z: 6 }, 'minecraft:wheat', { growth: 0 });
        world.getSystems().onChunkLoaded(0, 0);
        world.getSystems().lighting.flush();

        const player = playerHolding(world, 'minecraft:bone_meal');
        click(player, { x: 6, y: 64, z: 6 });

        expect(earned(player, 'test:item_used')).toBe(true);
        expect(earned(player, 'test:any_use')).toBe(true);
        expect(earned(player, 'test:default_use')).toBe(false);
    });

    it('opens nothing for a block that has no screen', async () => {
        place(chunk, { x: 8, y: 64, z: 8 }, 'minecraft:stone');

        const player = playerHolding(world, 'minecraft:stick');
        click(player, { x: 8, y: 64, z: 8 });
        await Promise.resolve();

        expect(sessionOf(player).opened).toHaveLength(0);
    });

    it('does nothing with a click the playerInteractBlock guard cancels, and reports one that went on', () => {
        place(chunk, { x: 2, y: 63, z: 2 }, 'minecraft:stone');
        place(chunk, { x: 2, y: 64, z: 2 }, 'minecraft:wooden_door', { upper_block_bit: false, open_bit: false });
        place(chunk, { x: 2, y: 65, z: 2 }, 'minecraft:wooden_door', { upper_block_bit: true, open_bit: false });
        const { events } = world.getServer().getKernel();
        let cancel = true;
        const stopGuard = events.on('playerInteractBlock', (event) => {
            if (cancel) event.preventDefault();
            cancel = false;
        });
        const after: string[] = [];
        const stopAfter = events.on('playerBlockInteracted', (event) =>
            after.push(`${event.getBlock().name} ${event.getFace()} ${event.getItemAfter()?.getName()}`)
        );
        const player = playerHolding(world, 'minecraft:stick');

        expect(click(player, { x: 2, y: 64, z: 2 })).toBe('handled');
        expect(world.loadedBlockAt(2, 64, 2)?.states['open_bit']).toBe(0);
        expect(after).toEqual([]);
        expect(click(player, { x: 2, y: 64, z: 2 })).toBe('handled');
        expect(world.loadedBlockAt(2, 64, 2)?.states['open_bit']).toBe(1);
        expect(after).toEqual(['minecraft:wooden_door up minecraft:stick']);
        stopGuard();
        stopAfter();
    });

    it('declines a click nothing wants with an item that places no block, and sends nothing', () => {
        place(chunk, { x: 8, y: 64, z: 8 }, 'minecraft:stone');
        const player = playerHolding(world, 'minecraft:stick');

        expect(click(player, { x: 8, y: 64, z: 8 })).toBe('declined');
        expect(world.loadedBlockAt(8, 65, 8)?.name).toBe('minecraft:air');
        expect(changed()).toEqual([]);
        expect(sessionOf(player).inventoriesSent).toBe(0);
    });

    it('does not open a door for a sneaking player holding a block', () => {
        place(chunk, { x: 2, y: 63, z: 2 }, 'minecraft:stone');
        place(chunk, { x: 2, y: 64, z: 2 }, 'minecraft:wooden_door', { upper_block_bit: false, open_bit: false });
        place(chunk, { x: 2, y: 65, z: 2 }, 'minecraft:wooden_door', { upper_block_bit: true, open_bit: false });

        // Vanilla's rule, which is what lets a player build against a block that would
        // otherwise take the click. The upper half is where the chest would go and it is
        // occupied, so nothing is placed either, and the client is told so.
        expect(click(playerHolding(world, 'minecraft:chest', true), { x: 2, y: 64, z: 2 })).toBe('handled');
        expect(world.loadedBlockAt(2, 64, 2)?.states['open_bit']).toBe(0);
        expect(world.loadedBlockAt(2, 65, 2)?.name).toBe('minecraft:wooden_door');
    });

    it('does not open a chest for a sneaking player holding an item that places nothing', async () => {
        place(chunk, { x: 4, y: 63, z: 4 }, 'minecraft:stone');
        click(playerHolding(world, 'minecraft:chest'), { x: 4, y: 63, z: 4 });

        const sneaking = playerHolding(world, 'minecraft:stick', true);
        click(sneaking, { x: 4, y: 64, z: 4 });
        await Promise.resolve();
        expect(sessionOf(sneaking).opened).toEqual([]);

        const emptyHanded = playerHolding(world, 'minecraft:air', true);
        click(emptyHanded, { x: 4, y: 64, z: 4 });
        await Promise.resolve();
        expect(sessionOf(emptyHanded).opened).toHaveLength(1);
    });

    it('opens a door for a sneaking player with empty hands', () => {
        place(chunk, { x: 2, y: 63, z: 2 }, 'minecraft:stone');
        place(chunk, { x: 2, y: 64, z: 2 }, 'minecraft:wooden_door', { upper_block_bit: false, open_bit: false });
        place(chunk, { x: 2, y: 65, z: 2 }, 'minecraft:wooden_door', { upper_block_bit: true, open_bit: false });

        expect(click(playerHolding(world, 'minecraft:air', true), { x: 2, y: 64, z: 2 })).toBe('handled');
        expect(world.loadedBlockAt(2, 64, 2)?.states['open_bit']).toBe(1);
    });

    describe('cauldrons', () => {
        const at = { x: 5, y: 64, z: 5 };
        const filled = (level: number) =>
            place(chunk, at, 'minecraft:cauldron', { fill_level: level, cauldron_liquid: 'water' });
        const items = (player: PlayerSession) =>
            player
                .getInventory()
                .container('inventory')
                .stacks()
                .filter((stack) => stack.getName() !== 'minecraft:air')
                .map((stack) => `${stack.getAmount()} ${stack.getName()}`);

        // Java's `ItemUtils.createFilledResult`: the container swaps in the hand. The cauldron
        // used to drop it on the ground and leave the held one, a free bucket every pour.
        it('turns the water bucket poured into a cauldron into an empty bucket', () => {
            filled(0);
            const player = playerHolding(world, new Item({ name: 'minecraft:water_bucket', count: 1, content }));

            expect(click(player, at)).toBe('handled');

            expect(items(player)).toEqual(['1 minecraft:bucket']);
            expect(world.loadedBlockAt(at.x, at.y, at.z)?.states['fill_level']).toBe(6);
            expect(sessionOf(player).inventoriesSent).toBe(1);
        });

        it('fills one bucket of a stack and puts it in the inventory', () => {
            filled(6);
            const player = playerHolding(world, new Item({ name: 'minecraft:bucket', count: 2, content }));

            expect(click(player, at)).toBe('handled');

            expect(items(player)).toEqual(['1 minecraft:bucket', '1 minecraft:water_bucket']);
            expect(world.loadedBlockAt(at.x, at.y, at.z)?.states['fill_level']).toBe(0);
        });

        it('keeps the bucket a creative player fills, and hands over one water bucket', () => {
            filled(6);
            const player = playerHolding(
                world,
                new Item({ name: 'minecraft:bucket', count: 1, content }),
                false,
                Gametype.CREATIVE
            );

            expect(click(player, at)).toBe('handled');
            filled(6);
            expect(click(player, at)).toBe('handled');

            expect(items(player)).toEqual(['1 minecraft:bucket', '1 minecraft:water_bucket']);
        });
    });

    it('leaves the bucket that milk was drunk from in the hand', () => {
        const player = playerHolding(world, new Item({ name: 'minecraft:milk_bucket', count: 1, content }));

        expect(consumeHeldItem({ content, actors: handle.actorsAt(DIMENSION), player })).toBe(true);

        expect(player.getInventory().equipment('mainhand')?.getName()).toBe('minecraft:bucket');
    });

    describe('useItemInAir', () => {
        /** Where the world says the stronghold is, or nothing, which stands in for the generator. */
        const strongholdAt = (found: { x: number; y: number; z: number } | undefined) =>
            Object.assign(world, { locateStructure: () => found && { structure: 'minecraft:stronghold', ...found } });

        /** Every eye the store was asked to throw: where from, and toward what. */
        let launched: { from: ContentPosition; target: ContentPosition }[];

        /**
         * A player holding eyes, in the numeric-keyed entity index where the throw finds its
         * thrower, in a world whose store records the eyes it is asked to throw.
         */
        const eyes = (count: number, gamemode: Gametype = Gametype.SURVIVAL) => {
            const player = playerHolding(
                world,
                new Item({ name: 'minecraft:ender_eye', count, content }),
                false,
                gamemode
            );
            launched = [];
            const launch = (from: ContentPosition, target: ContentPosition) => {
                launched.push({ from, target });
                return { id: launched.length };
            };
            Object.assign(world, {
                // The thrower's actor, which the port reads the eyes of.
                getActor: (runtimeId: bigint) =>
                    runtimeId === player.getRuntimeId() ? (player.getActor() ?? null) : null,
                players: new Map([[Number(player.getRuntimeId()), player]]),
                dataEntities: () => ({ runtime: { eyesOfEnder: { launch } } })
            });
            return player;
        };

        it('throws an eye of ender toward the stronghold and spends one', () => {
            strongholdAt({ x: 400, y: 0, z: -96 });
            const player = eyes(2);

            expect(useItemInAir({ content, actors: handle.actorsAt(DIMENSION), player })).toBe('handled');

            const [eye] = launched;
            expect(eye?.from.y).toBeCloseTo(65 - 1.62 + 0.9);
            expect(eye?.target).toEqual({ x: 400, y: 0, z: -96 });
            expect(player.getInventory().equipment('mainhand')?.getAmount()).toBe(1);
            expect(sessionOf(player).inventoriesSent).toBe(1);
        });

        it('runs no behavior for a use a playerUseItem listener cancels, and reports a use that went on', () => {
            strongholdAt({ x: 400, y: 0, z: -96 });
            const player = eyes(2);
            const heard: string[] = [];
            const { events } = world.getServer().getKernel();
            const stopGuard = events.on('playerUseItem', (event) => {
                heard.push(`before ${event.getItem().getName()}`);
                event.preventDefault();
            });
            const stopUsed = events.on('playerItemUsed', (event) => heard.push(`after ${event.getItem().getName()}`));
            try {
                expect(useItemInAir({ content, actors: handle.actorsAt(DIMENSION), player })).toBe('handled');
                expect(launched).toEqual([]);
                stopGuard();
                expect(useItemInAir({ content, actors: handle.actorsAt(DIMENSION), player })).toBe('handled');
                expect(launched).toHaveLength(1);
                expect(heard).toEqual(['before minecraft:ender_eye', 'after minecraft:ender_eye']);
            } finally {
                stopGuard();
                stopUsed();
            }
        });

        it('keeps the eye in a creative hand', () => {
            strongholdAt({ x: 400, y: 0, z: -96 });
            const player = eyes(2, Gametype.CREATIVE);

            expect(useItemInAir({ content, actors: handle.actorsAt(DIMENSION), player })).toBe('handled');

            expect(launched).toHaveLength(1);
            expect(player.getInventory().equipment('mainhand')?.getAmount()).toBe(2);
        });

        it('throws nothing and spends nothing when no stronghold is in range, and tells the client', () => {
            strongholdAt(undefined);
            const player = eyes(2);

            expect(useItemInAir({ content, actors: handle.actorsAt(DIMENSION), player })).toBe('handled');

            expect(launched).toHaveLength(0);
            expect(player.getInventory().equipment('mainhand')?.getAmount()).toBe(2);
            // The client took one out of its own hand the moment it clicked.
            expect(sessionOf(player).inventoriesSent).toBe(1);
        });

        /** A player holding empty maps, in the entity index where the port finds whoever used one. */
        const emptyMaps = (count: number, gamemode: Gametype = Gametype.SURVIVAL) => {
            const player = playerHolding(
                world,
                new Item({ name: 'minecraft:empty_map', count, content }),
                false,
                gamemode
            );
            Object.assign(world, {
                getActor: (runtimeId: bigint) =>
                    runtimeId === player.getRuntimeId() ? (player.getActor() ?? null) : null,
                players: new Map([[Number(player.getRuntimeId()), player]])
            });
            return player;
        };

        /** Every filled map the player carries, with the saved map its id names. */
        const filledMaps = (player: PlayerSession) =>
            player
                .getInventory()
                .container('inventory')
                .stacks()
                .filter((stack) => stack.getName() === 'minecraft:filled_map')
                .map((stack) => ({ stack, map: world.getLevel().getMap(stack.getMapId() ?? -1) }));

        it('turns the last empty map in the hand into a blank map of the area the player stands in', () => {
            const player = emptyMaps(1);

            expect(useItemInAir({ content, actors: handle.actorsAt(DIMENSION), player })).toBe('handled');

            const held = player.getInventory().equipment('mainhand');
            expect(held?.getName()).toBe('minecraft:filled_map');
            const map = world.getLevel().getMap(held?.getMapId() ?? -1);
            // The player stands at (1.5, 1.5), in the zoom 0 grid cell centered on the origin.
            expect(map).toMatchObject({ dimension: DIMENSION, centerX: 0, centerZ: 0, scale: 0, locked: false });
            expect(map?.colors?.every((color) => color === 0)).toBe(true);
            expect(sounds()).toContain('ui.cartography_table.take_result');
            expect(sessionOf(player).inventoriesSent).toBe(1);
        });

        it('spends one of several empty maps and puts the map in the inventory', () => {
            const player = emptyMaps(3);

            expect(useItemInAir({ content, actors: handle.actorsAt(DIMENSION), player })).toBe('handled');

            expect(player.getInventory().equipment('mainhand')).toMatchObject({ name: 'minecraft:empty_map' });
            expect(player.getInventory().equipment('mainhand')?.getAmount()).toBe(2);
            const made = filledMaps(player);
            expect(made).toHaveLength(1);
            expect(made[0]?.map).toBeDefined();
        });

        it('makes a new map each use, and spends no empty map in a creative hand', () => {
            const player = emptyMaps(1, Gametype.CREATIVE);

            useItemInAir({ content, actors: handle.actorsAt(DIMENSION), player });
            useItemInAir({ content, actors: handle.actorsAt(DIMENSION), player });

            expect(player.getInventory().equipment('mainhand')?.getAmount()).toBe(1);
            const ids = filledMaps(player).map(({ stack }) => stack.getMapId());
            expect(new Set(ids).size).toBe(2);
        });

        it('keeps a snowball while no projectile runtime is attached, and tells the client', () => {
            const player = playerHolding(world, new Item({ name: 'minecraft:snowball', count: 16, content }));

            expect(useItemInAir({ content, actors: handle.actorsAt(DIMENSION), player })).toBe('handled');

            expect(player.getInventory().equipment('mainhand')?.getAmount()).toBe(16);
            expect(sessionOf(player).inventoriesSent).toBe(1);
        });

        it('declines for an item no behavior wants in the air', () => {
            const player = playerHolding(world, 'minecraft:stick');

            expect(useItemInAir({ content, actors: handle.actorsAt(DIMENSION), player })).toBe('declined');
            expect(sessionOf(player).inventoriesSent).toBe(0);
        });
    });

    describe('placing', () => {
        /** A survival player holding `count` crafting tables, the stack the client knows as id 1. */
        const holdingTables = (count: number, gamemode: Gametype = Gametype.SURVIVAL) => {
            const tables = new Item({ name: 'minecraft:crafting_table', count, content });
            tables.stackNetworkId = 1;
            return playerHolding(world, tables, false, gamemode);
        };

        it('refuses a block placement that overlaps the player', () => {
            place(chunk, { x: 1, y: 63, z: 1 }, 'minecraft:stone');
            const player = playerHolding(world, 'minecraft:dirt');

            expect(click(player, { x: 1, y: 63, z: 1 })).toBe('handled');

            expect(world.loadedBlockAt(1, 64, 1)?.name).toBe('minecraft:air');
            expect(changed()).toContain('1,64,1 minecraft:air');
            expect(changed()).not.toContain('1,64,1 minecraft:dirt');
            expect(player.getInventory().container('inventory').get(0)?.getAmount()).toBe(1);
            expect(sessionOf(player).inventoriesSent).toBe(1);
        });

        it('allows a non-colliding block to overlap the player', () => {
            place(chunk, { x: 1, y: 63, z: 1 }, 'minecraft:stone');

            expect(click(playerHolding(world, 'minecraft:torch'), { x: 1, y: 63, z: 1 })).toBe('handled');

            expect(world.loadedBlockAt(1, 64, 1)?.name).toBe('minecraft:torch');
        });

        it('puts the block against the clicked face of one that cannot be built over', () => {
            place(chunk, { x: 4, y: 63, z: 4 }, 'minecraft:stone');

            const player = holdingTables(3);
            expect(click(player, { x: 4, y: 63, z: 4 })).toBe('handled');

            expect(world.loadedBlockAt(4, 63, 4)?.name).toBe('minecraft:stone');
            expect(world.loadedBlockAt(4, 64, 4)?.name).toBe('minecraft:crafting_table');
            // The placer made it, whose Java client plays it itself.
            expect(sounds()).toEqual([`place minecraft:crafting_table by ${player.getRuntimeId()}`]);
        });

        it('orients stairs from the interaction rotation and click face', () => {
            place(chunk, { x: 4, y: 63, z: 4 }, 'minecraft:stone');
            const player = playerHolding(world, 'minecraft:oak_stairs', false, Gametype.SURVIVAL, {
                pitch: 0,
                yaw: 0
            });

            click(player, { x: 4, y: 63, z: 4 }, 1, { pitch: 0, yaw: 90 });

            expect(world.loadedBlockAt(4, 64, 4)?.states['weirdo_direction']).toBe(1);
            expect(world.loadedBlockAt(4, 64, 4)?.states['upside_down_bit']).toBe(0);
        });

        it("faces a piston opposite the player's nearest look direction", () => {
            place(chunk, { x: 4, y: 63, z: 4 }, 'minecraft:stone');
            const player = playerHolding(world, 'minecraft:piston', false, Gametype.SURVIVAL, {
                pitch: 0,
                yaw: 90
            });

            click(player, { x: 4, y: 63, z: 4 });

            expect(world.loadedBlockAt(4, 64, 4)?.name).toBe('minecraft:piston');
            expect(world.loadedBlockAt(4, 64, 4)?.states['facing_direction']).toBe(
                bedrockBlockStates('minecraft:piston', { facing_direction: 'east' }).facing_direction
            );
            expect(javaBlockStates('minecraft:piston', world.loadedBlockAt(4, 64, 4)!.states)).toMatchObject({
                facing_direction: 'east'
            });
        });

        it('faces a piston up when the player looks down', () => {
            place(chunk, { x: 4, y: 63, z: 4 }, 'minecraft:stone');
            const player = playerHolding(world, 'minecraft:piston', false, Gametype.SURVIVAL, {
                pitch: 90,
                yaw: 0
            });

            click(player, { x: 4, y: 63, z: 4 });

            const piston = world.loadedBlockAt(4, 64, 4)!;
            expect(javaBlockStates('minecraft:piston', piston.states)).toMatchObject({ facing_direction: 'up' });
        });

        it('places a redstone torch on the clicked wall face without losing it under an overhead block', () => {
            place(chunk, { x: 6, y: 63, z: 6 }, 'minecraft:stone');
            place(chunk, { x: 7, y: 64, z: 6 }, 'minecraft:stone');
            expect(click(playerHolding(world, 'minecraft:redstone_torch'), { x: 6, y: 63, z: 6 }, 5)).toBe('handled');

            const torch = world.loadedBlockAt(7, 63, 6);
            expect(torch?.name).toBe('minecraft:redstone_torch');
            expect(torch?.states['torch_facing_direction']).toBe(
                bedrockBlockStates('minecraft:redstone_torch', { torch_facing_direction: 'east' })
                    .torch_facing_direction
            );
        });

        it('places a regular torch on the clicked wall face under an overhead block', () => {
            place(chunk, { x: 6, y: 63, z: 6 }, 'minecraft:stone');
            place(chunk, { x: 7, y: 64, z: 6 }, 'minecraft:stone');

            expect(click(playerHolding(world, 'minecraft:torch'), { x: 6, y: 63, z: 6 }, 5)).toBe('handled');

            const torch = world.loadedBlockAt(7, 63, 6);
            expect(torch?.name).toBe('minecraft:torch');
            expect(torch?.states['torch_facing_direction']).toBe(
                bedrockBlockStates('minecraft:torch', { torch_facing_direction: 'east' }).torch_facing_direction
            );
        });

        it('places redstone dust as redstone wire', () => {
            place(chunk, { x: 6, y: 63, z: 6 }, 'minecraft:stone');
            const player = playerHolding(world, 'minecraft:redstone');

            expect(click(player, { x: 6, y: 63, z: 6 })).toBe('handled');

            expect(world.loadedBlockAt(6, 64, 6)?.name).toBe('minecraft:redstone_wire');
            expect(player.getInventory().equipment('mainhand')).toBeNull();
        });

        it.each([
            ['minecraft:repeater', 'minecraft:unpowered_repeater'],
            ['minecraft:comparator', 'minecraft:unpowered_comparator']
        ])('places the %s item as %s', (item, block) => {
            place(chunk, { x: 6, y: 63, z: 6 }, 'minecraft:stone');

            expect(click(playerHolding(world, item), { x: 6, y: 63, z: 6 })).toBe('handled');

            expect(world.loadedBlockAt(6, 64, 6)?.name).toBe(block);
        });

        it('powers existing redstone wire when a torch is placed beside it', () => {
            place(chunk, { x: 6, y: 63, z: 6 }, 'minecraft:stone');
            place(chunk, { x: 6, y: 63, z: 7 }, 'minecraft:stone');
            click(playerHolding(world, 'minecraft:redstone'), { x: 6, y: 63, z: 7 });

            expect(click(playerHolding(world, 'minecraft:redstone_torch'), { x: 6, y: 63, z: 6 })).toBe('handled');

            expect(world.loadedBlockAt(6, 64, 6)?.name).toBe('minecraft:redstone_torch');
            expect(world.loadedBlockAt(6, 64, 7)?.states['redstone_signal']).toBe(15);
        });

        it('fades a run of dust one level a block and turns it off with its source', () => {
            for (let x = 6; x <= 10; x += 1) place(chunk, { x, y: 63, z: 6 }, 'minecraft:stone');
            for (let x = 7; x <= 10; x += 1) click(playerHolding(world, 'minecraft:redstone'), { x, y: 63, z: 6 });
            click(playerHolding(world, 'minecraft:redstone_torch'), { x: 6, y: 63, z: 6 });

            const signals = () => [7, 8, 9, 10].map((x) => world.loadedBlockAt(x, 64, 6)?.states['redstone_signal']);
            expect(signals()).toEqual([15, 14, 13, 12]);

            world.setLoadedBlockState(6, 64, 6, { name: 'minecraft:air', states: {} }, true);
            expect(signals()).toEqual([0, 0, 0, 0]);
        });

        it('draws dust toward what it connects to, and as a cross when it connects to nothing', () => {
            for (let x = 6; x <= 8; x += 1) place(chunk, { x, y: 63, z: 6 }, 'minecraft:stone');
            const shape = (x: number) => {
                const states = world.loadedBlockAt(x, 64, 6)?.states ?? {};
                return ['north', 'south', 'west', 'east'].map((side) => states[`redstone_${side}`]);
            };

            click(playerHolding(world, 'minecraft:redstone'), { x: 6, y: 63, z: 6 });
            expect(shape(6)).toEqual(['side', 'side', 'side', 'side']);

            click(playerHolding(world, 'minecraft:redstone'), { x: 7, y: 63, z: 6 });
            click(playerHolding(world, 'minecraft:redstone'), { x: 8, y: 63, z: 6 });
            expect([shape(6), shape(7), shape(8)]).toEqual([
                ['none', 'none', 'side', 'side'],
                ['none', 'none', 'side', 'side'],
                ['none', 'none', 'side', 'side']
            ]);
        });

        it('carries a signal up and down a step of dust', () => {
            place(chunk, { x: 6, y: 63, z: 6 }, 'minecraft:stone');
            place(chunk, { x: 7, y: 63, z: 6 }, 'minecraft:stone');
            place(chunk, { x: 8, y: 63, z: 6 }, 'minecraft:stone');
            place(chunk, { x: 8, y: 64, z: 6 }, 'minecraft:stone');
            place(chunk, { x: 9, y: 63, z: 6 }, 'minecraft:stone');
            click(playerHolding(world, 'minecraft:redstone'), { x: 7, y: 63, z: 6 });
            click(playerHolding(world, 'minecraft:redstone'), { x: 8, y: 64, z: 6 });
            click(playerHolding(world, 'minecraft:redstone'), { x: 9, y: 63, z: 6 });

            click(playerHolding(world, 'minecraft:redstone_torch'), { x: 6, y: 63, z: 6 });

            const signals = () =>
                [world.loadedBlockAt(7, 64, 6), world.loadedBlockAt(8, 65, 6), world.loadedBlockAt(9, 64, 6)].map(
                    (block) => block?.states['redstone_signal']
                );
            expect(signals()).toEqual([15, 14, 13]);
            // Each wire below the step climbs the stone's face to the wire on top of it.
            expect(world.loadedBlockAt(7, 64, 6)?.states).toMatchObject({ redstone_east: 'up', redstone_west: 'side' });
            expect(world.loadedBlockAt(9, 64, 6)?.states).toMatchObject({ redstone_west: 'up' });

            world.setLoadedBlockState(6, 64, 6, { name: 'minecraft:air', states: {} }, true);
            expect(signals()).toEqual([0, 0, 0]);
        });

        it('lights the lamp a run of dust points into and not the one beside it', () => {
            for (let x = 6; x <= 8; x += 1) place(chunk, { x, y: 63, z: 6 }, 'minecraft:stone');
            place(chunk, { x: 9, y: 64, z: 6 }, 'minecraft:redstone_lamp');
            place(chunk, { x: 7, y: 64, z: 7 }, 'minecraft:redstone_lamp');
            click(playerHolding(world, 'minecraft:redstone'), { x: 7, y: 63, z: 6 });
            click(playerHolding(world, 'minecraft:redstone'), { x: 8, y: 63, z: 6 });

            click(playerHolding(world, 'minecraft:redstone_torch'), { x: 6, y: 63, z: 6 });

            expect(world.loadedBlockAt(9, 64, 6)?.name).toBe('minecraft:lit_redstone_lamp');
            expect(world.loadedBlockAt(7, 64, 7)?.name).toBe('minecraft:redstone_lamp');

            world.setLoadedBlockState(6, 64, 6, { name: 'minecraft:air', states: {} }, true);
            // Java keeps a lamp lit for four ticks after its power goes.
            for (let tick = 1; tick <= 5; tick += 1) {
                world.setTicks(tick);
                world.getSystems().tick(tick);
            }
            expect(world.loadedBlockAt(9, 64, 6)?.name).toBe('minecraft:redstone_lamp');
        });

        it('extends toward the Java-mapped facing when a torch is placed', () => {
            place(chunk, { x: 6, y: 63, z: 6 }, 'minecraft:stone');
            place(chunk, { x: 6, y: 63, z: 7 }, 'minecraft:stone');
            click(playerHolding(world, 'minecraft:piston', false, Gametype.SURVIVAL, { pitch: 0, yaw: 90 }), {
                x: 6,
                y: 63,
                z: 7
            });
            place(chunk, { x: 7, y: 64, z: 7 }, 'minecraft:stone');

            expect(click(playerHolding(world, 'minecraft:redstone_torch'), { x: 6, y: 63, z: 6 })).toBe('handled');

            expect(world.loadedBlockAt(6, 64, 6)?.name).toBe('minecraft:redstone_torch');
            expect(content.world.blockWorld.at(DIMENSION).redstonePower({ x: 6, y: 64, z: 7 })).toBe(15);
            expect(redstoneUpdates).toContainEqual({
                position: { x: 6, y: 64, z: 7 },
                identifier: 'minecraft:piston',
                power: 15
            });
            expect(world.loadedBlockAt(6, 64, 7)?.name).toBe('minecraft:piston');
            expect(world.loadedBlockAt(6, 64, 7)?.states['facing_direction']).toBe(4);
            expect(javaBlockStates('minecraft:piston', { facing_direction: 4 }).facing_direction).toBe('east');
            expect(sounds()).toContain('minecraft:block.piston.extend');
            expect(world.loadedBlockAt(7, 64, 7)?.name).toBe('minecraft:piston_arm_collision');
            expect(
                javaBlockStates('minecraft:piston_arm_collision', world.loadedBlockAt(7, 64, 7)!.states)
            ).toMatchObject({
                facing_direction: 'east'
            });
            expect(world.loadedBlockAt(8, 64, 7)?.name).toBe('minecraft:stone');
        });

        it('replaces leaf litter rather than building on top of it', () => {
            // A Bedrock Dedicated Server 1.26.52 put a crafting table clicked onto leaf litter
            // where the litter was, which is also where the client drew it.
            place(chunk, { x: 5, y: 62, z: 5 }, 'minecraft:stone');
            place(chunk, { x: 5, y: 63, z: 5 }, 'minecraft:leaf_litter');

            expect(click(holdingTables(3), { x: 5, y: 63, z: 5 })).toBe('handled');

            expect(world.loadedBlockAt(5, 63, 5)?.name).toBe('minecraft:crafting_table');
            expect(world.loadedBlockAt(5, 64, 5)?.name).toBe('minecraft:air');
        });

        describe('into short grass, which the placement replaces', () => {
            // Stone above and below the grass, as Java's placement vectors lay it out (#3787).
            const grassBetweenStone = () => {
                place(chunk, { x: 7, y: 63, z: 7 }, 'minecraft:stone');
                place(chunk, { x: 7, y: 64, z: 7 }, 'minecraft:short_grass');
                place(chunk, { x: 7, y: 65, z: 7 }, 'minecraft:stone');
            };

            it("faces a trapdoor away from the placer in the top half, whatever the grass's face", () => {
                grassBetweenStone();
                const player = playerHolding(world, 'minecraft:trapdoor');

                // The east face, low down, looking south.
                click(player, { x: 7, y: 64, z: 7 }, 5, { pitch: 0, yaw: 0 }, { x: 1, y: 0.25, z: 0.5 });

                expect(world.loadedBlockAt(7, 64, 7)?.name).toBe('minecraft:trapdoor');
                expect(javaBlockStates('minecraft:trapdoor', world.loadedBlockAt(7, 64, 7)!.states)).toMatchObject({
                    direction: 'north',
                    upside_down_bit: 'top'
                });
            });

            it('stands a lantern on the block below for a level look at the underside', () => {
                grassBetweenStone();
                const player = playerHolding(world, 'minecraft:lantern');

                click(player, { x: 7, y: 64, z: 7 }, 0, { pitch: 0, yaw: 0 }, { x: 0.5, y: 0, z: 0.5 });

                expect(world.loadedBlockAt(7, 64, 7)?.name).toBe('minecraft:lantern');
                expect(world.loadedBlockAt(7, 64, 7)?.states['hanging']).toBe(0);
            });
        });

        it('replaces a snow layer, which Java names snow', () => {
            place(chunk, { x: 6, y: 62, z: 6 }, 'minecraft:stone');
            place(chunk, { x: 6, y: 63, z: 6 }, 'minecraft:snow_layer');

            click(holdingTables(3), { x: 6, y: 63, z: 6 });

            expect(world.loadedBlockAt(6, 63, 6)?.name).toBe('minecraft:crafting_table');
        });

        it('takes the block from a survival hand, keeping the stack id, and resends the inventory', () => {
            place(chunk, { x: 4, y: 63, z: 4 }, 'minecraft:stone');
            const player = holdingTables(3);

            click(player, { x: 4, y: 63, z: 4 });

            const held = player.getInventory().container('inventory').get(0);
            expect(held?.getAmount()).toBe(2);
            expect(held?.getAmount()).toBe(2);
            expect(held?.stackNetworkId).toBe(1);
            expect(sessionOf(player).inventoriesSent).toBe(1);
        });

        it('empties the hand with the last block', () => {
            place(chunk, { x: 4, y: 63, z: 4 }, 'minecraft:stone');
            const player = holdingTables(1);

            click(player, { x: 4, y: 63, z: 4 });

            expect(player.getInventory().equipment('mainhand')).toBeNull();
        });

        it('leaves a creative hand as it was, and still resends the inventory', () => {
            place(chunk, { x: 4, y: 63, z: 4 }, 'minecraft:stone');
            const player = holdingTables(3, Gametype.CREATIVE);

            click(player, { x: 4, y: 63, z: 4 });

            expect(player.getInventory().container('inventory').get(0)?.getAmount()).toBe(3);
            expect(sessionOf(player).inventoriesSent).toBe(1);
        });

        it('raises placed_block for the block that went down', () => {
            place(chunk, { x: 4, y: 63, z: 4 }, 'minecraft:stone');
            const player = holdingTables(3);

            click(player, { x: 4, y: 63, z: 4 });

            expect(earned(player, 'test:placed')).toBe(true);
        });

        it('refuses a face that is taken, and sends back what is really there', () => {
            // Stone on the face: nothing is overwritten, and the client is told the blocks and
            // the stack it really has, rather than keeping the table it predicted.
            place(chunk, { x: 7, y: 63, z: 7 }, 'minecraft:stone');
            place(chunk, { x: 7, y: 64, z: 7 }, 'minecraft:stone');
            const player = holdingTables(3);

            expect(click(player, { x: 7, y: 63, z: 7 })).toBe('handled');

            expect(world.loadedBlockAt(7, 64, 7)?.name).toBe('minecraft:stone');
            expect(changed()).toEqual(['7,63,7 minecraft:stone', '7,64,7 minecraft:stone']);
            expect(player.getInventory().container('inventory').get(0)?.getAmount()).toBe(3);
            expect(sessionOf(player).inventoriesSent).toBe(1);
            expect(earned(player, 'test:placed')).toBe(false);
        });

        it('builds an end portal: frames placed facing inward activate when the eyes go in', () => {
            // Vanilla's ring: the player stands inside the 3 by 3 and looks outward at each
            // placement, and the frame faces opposite the look direction, toward the center.
            // Before the portal family set the facing, every frame kept the default `south`
            // and the ring could never complete.
            const center = { x: 7, y: 64, z: 7 };
            const ring: { at: ContentPosition; yaw: number }[] = [];
            for (let k = -1; k <= 1; k += 1) {
                ring.push({ at: { x: center.x + k, y: center.y, z: center.z - 2 }, yaw: 180 }); // looking north
                ring.push({ at: { x: center.x + k, y: center.y, z: center.z + 2 }, yaw: 0 }); // looking south
                ring.push({ at: { x: center.x - 2, y: center.y, z: center.z + k }, yaw: 90 }); // looking west
                ring.push({ at: { x: center.x + 2, y: center.y, z: center.z + k }, yaw: 270 }); // looking east
            }
            for (const frame of ring) place(chunk, { ...frame.at, y: 63 }, 'minecraft:stone');

            const builder = playerHolding(world, 'minecraft:end_portal_frame', false, Gametype.CREATIVE);
            for (const frame of ring) {
                expect(click(builder, { ...frame.at, y: 63 }, 1, { pitch: 0, yaw: frame.yaw })).toBe('handled');
                expect(world.loadedBlockAt(frame.at.x, frame.at.y, frame.at.z)?.name).toBe(
                    'minecraft:end_portal_frame'
                );
            }

            // One facing per side, each toward the center.
            expect(world.loadedBlockAt(7, 64, 5)?.states['minecraft:cardinal_direction']).toBe('south');
            expect(world.loadedBlockAt(7, 64, 9)?.states['minecraft:cardinal_direction']).toBe('north');
            expect(world.loadedBlockAt(5, 64, 7)?.states['minecraft:cardinal_direction']).toBe('east');
            expect(world.loadedBlockAt(9, 64, 7)?.states['minecraft:cardinal_direction']).toBe('west');

            // One held eye of ender per click, which is what lets the frame take it; the
            // portal family refuses a bare hand. Survival, so each fill costs its one eye.
            for (const frame of ring) {
                const filler = playerHolding(world, new Item({ name: 'minecraft:ender_eye', count: 1, content }));
                expect(click(filler, frame.at)).toBe('handled');
                expect(world.loadedBlockAt(frame.at.x, frame.at.y, frame.at.z)?.states['end_portal_eye_bit']).toBe(1);
                expect(filler.getInventory().equipment('mainhand')).toBeNull();
            }

            for (let dx = -1; dx <= 1; dx += 1) {
                for (let dz = -1; dz <= 1; dz += 1) {
                    expect(world.loadedBlockAt(center.x + dx, 64, center.z + dz)?.name).toBe('minecraft:end_portal');
                }
            }
            expect(sounds()).toContain('block.end_portal.spawn');
        });

        it('spends one eye of ender on the frame it fills, in survival', () => {
            // Java's `EnderEyeItem.useOn` shrinks the stack by one after writing the eye. The
            // portal family reports that cost with its answer, and the dispatch charges it
            // here, where the inventory lives.
            place(chunk, { x: 3, y: 64, z: 3 }, 'minecraft:end_portal_frame', {
                end_portal_eye_bit: false,
                'minecraft:cardinal_direction': 'south'
            });

            const player = playerHolding(world, new Item({ name: 'minecraft:ender_eye', count: 2, content }));
            expect(click(player, { x: 3, y: 64, z: 3 })).toBe('handled');

            expect(world.loadedBlockAt(3, 64, 3)?.states['end_portal_eye_bit']).toBe(1);
            expect(player.getInventory().container('inventory').get(0)?.getAmount()).toBe(1);
            expect(sessionOf(player).inventoriesSent).toBe(1);
        });

        it('fills the frame without costing a creative player the eye', () => {
            place(chunk, { x: 3, y: 64, z: 3 }, 'minecraft:end_portal_frame', {
                end_portal_eye_bit: false,
                'minecraft:cardinal_direction': 'south'
            });

            const eyes = new Item({ name: 'minecraft:ender_eye', count: 2, content });
            const player = playerHolding(world, eyes, false, Gametype.CREATIVE);
            expect(click(player, { x: 3, y: 64, z: 3 })).toBe('handled');

            expect(world.loadedBlockAt(3, 64, 3)?.states['end_portal_eye_bit']).toBe(1);
            expect(player.getInventory().container('inventory').get(0)?.getAmount()).toBe(2);
        });

        it('leaves an end portal frame empty for a bare-hand click', () => {
            // Vanilla fills a frame only from a held eye of ender. The hand here holds air,
            // which the content has no item stack for, so the block hook sees a bare hand.
            place(chunk, { x: 3, y: 64, z: 3 }, 'minecraft:end_portal_frame', {
                end_portal_eye_bit: false,
                'minecraft:cardinal_direction': 'south'
            });

            const bare = playerHolding(world, 'minecraft:air');
            expect(click(bare, { x: 3, y: 64, z: 3 })).toBe('declined');
            expect(world.loadedBlockAt(3, 64, 3)?.states['end_portal_eye_bit']).toBe(0);
        });

        it('refuses a placement above the top of the world', () => {
            const top = Dimensions.Overworld.minY + Dimensions.Overworld.height - 1;
            place(chunk, { x: 9, y: top, z: 9 }, 'minecraft:stone');
            const player = holdingTables(3);

            expect(click(player, { x: 9, y: top, z: 9 })).toBe('handled');

            expect(changed()).toEqual([`9,${top},9 minecraft:stone`]);
            expect(player.getInventory().container('inventory').get(0)?.getAmount()).toBe(3);
        });
    });
});
