import { testKernel } from '../../testing/kernel.test.helper';
import { randomUUID } from 'node:crypto';
import fs, { readFileSync } from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';

import { BlockPalette, vanillaBlockPalette } from '@jsprismarine/blocks';
import { dragonPhaseState } from '@jsprismarine/entity-goals/goals/dragonPhases';
import { endSpikesForSeed } from '@jsprismarine/features';
import { Vector3 } from '@jsprismarine/math';
import { vanillaItemDefinitions } from '@jsprismarine/items';
import { OVERWORLD_STEM_ID } from '@jsprismarine/worldgen';
import BossEventPacket, {
    BossBarColor,
    BossEventUpdateType
} from '@jsprismarine/protocol/bedrock/packet/BossEventPacket';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { definitionOf, definitionsOf } from '../../content/ContentOptions';
import { entityOverlayPackPath, overlayPackPath } from '../../content/packStack';
import { buildServerContent } from '../../content/ServerContent';
import type { ServerContent } from '../../content/ServerContent';
import { serverWorldSource } from '../../content/world/serverSource';
import type { ServerWorldHandle } from '../../content/world/serverSource';
import type { DataEntity } from '../../entity/data/DataEntity';
import { orbViewOf } from '../../entity/data/experienceOrbs';
import { EntityRuntimes } from '../../entity/data/live';
import type { LiveEntityRuntime } from '../../entity/data/live';
import type PlayerSession from '../../player/PlayerSession';
import type Server from '../../Server';
import type { Config } from '../../config/Config';
import { Difficulty } from '@jsprismarine/minecraft';
import { testEntityServer } from '../../testing/entityServer';
import { fakePlayer } from '../../testing/fakePlayer.test.helper';
import { TEST_GENERATOR_KIND, TEST_OVERWORLD_STEM, fakeLevel, testWorld } from '../../testing/level';
import { stub, stubOf } from '../../testing/stub.test.helper';
import { GeneratorFactories } from '../GeneratorFactories';
import { Level } from '../Level';
import type { DimensionTravel } from '../portal/DimensionTravel';
import LevelDB from '../providers/leveldb/LevelDB';
import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import Chunk from '../chunk/Chunk';
import { Dimensions } from '../DimensionType';
import { AttributeIds } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import { portalRuleOf } from '../portal/rules';
import type { Generator } from '../Generator';
import type { World } from '../World';
import type WorldManager from '../WorldManager';
import { parseWorldPersistenceData } from '../WorldPersistence';
import type { DragonFightState } from '../WorldPersistence';
import BaseProvider from '../providers/BaseProvider';
import type { ChunkAdmissionRecord } from '../ChunkAdmissions';
import { ChunkCompletionQueue } from '../ChunkCompletionQueue';
import { ServerTicker } from '../../modules/ticker';
import { chunksOfBlockBox } from '../ChunkTickets';
import { DragonFight } from './DragonFight';

/** Java's 100 ticks before the pillars move, and the 40 each pillar takes. */
const RESPAWN_PREPARE_TICKS = 100;
const RESPAWN_PILLAR_TICKS = 40;

/**
 * The fight over a live End world: real chunks, a `World` built by its own constructor, the real
 * content build with the dragon and crystal trimmed to what the fight reads, and fake players
 * whose connections capture packets. Modeled on `entity/data/live.test.ts`.
 */

const END = Dimensions.TheEnd;

/** The y the end stone floor's top sits at. The podium search steps down to it from above. */
const FLOOR_Y = 64;

/** How far out, in chunks, the fixture loads ground. */
const LOADED_RADIUS = 2;

/**
 * The chunks under the two gateways the death tests pin: index 8, the last of seed 1234's
 * shuffle, lands at (-78, 75, 56), and index 9, the last of the saved fixture list, at
 * (-92, 75, 29). The gateway ring sits 96 blocks out, beyond the square above.
 */
const GATEWAY_CHUNKS = [
    [-5, 3],
    [-6, 1]
] as const;

const BLOCKS = [
    'minecraft:air',
    'minecraft:end_stone',
    'minecraft:bedrock',
    'minecraft:obsidian',
    'minecraft:iron_bars',
    'minecraft:fire',
    'minecraft:torch',
    'minecraft:end_portal'
] as const;

/** One block definition, read from the overlay the server itself loads. */
const overlayBlock = (identifier: string) => {
    const file = join(overlayPackPath(), 'blocks', `${identifier.slice('minecraft:'.length)}.block.json`);
    return definitionOf('blocks', identifier, JSON.parse(readFileSync(file, 'utf8')));
};

/** A palette of exactly the fixture's blocks, with each one's real Bedrock states. */
const fixturePalette = (): BlockPalette =>
    new BlockPalette(BLOCKS.map((identifier) => [identifier, vanillaBlockPalette().entry(identifier)!.model]));

/** One entity file, in the shape a behavior pack writes. */
const entityFile = (identifier: string, body: Record<string, unknown>) =>
    definitionOf('entities', identifier, {
        format_version: '1.21.0',
        'minecraft:entity': {
            description: { identifier, is_spawnable: true, is_summonable: true },
            ...body
        }
    });

/** The dragon and the crystal, trimmed to the components the fight reads. */
const ENTITIES = new Map([
    [
        'minecraft:ender_dragon',
        entityFile('minecraft:ender_dragon', {
            components: {
                'minecraft:health': { value: 200, max: 200 },
                'minecraft:collision_box': { width: 13, height: 4 },
                'minecraft:physics': { has_gravity: false, has_collision: false },
                'minecraft:type_family': { family: ['dragon', 'monster', 'mob'] }
            }
        })
    ],
    [
        'minecraft:ender_crystal',
        entityFile('minecraft:ender_crystal', {
            components: {
                'minecraft:health': { value: 1, max: 1 },
                'minecraft:collision_box': { width: 2, height: 2 },
                'minecraft:physics': {}
            }
        })
    ],
    [
        'minecraft:xp_orb',
        definitionOf(
            'entities',
            'minecraft:xp_orb',
            JSON.parse(readFileSync(join(entityOverlayPackPath(), 'entities', 'xp_orb.json'), 'utf8'))
        )
    ]
]);

const idOf = (identifier: string): number => {
    const runtimeId = BlockRuntimeIds.tryGetByState(identifier, {});
    if (runtimeId === null) throw new Error(`no ${identifier} in this server's catalog`);
    return runtimeId;
};

/** One End chunk of flat end stone, with its top at {@link FLOOR_Y}. */
const endChunk = (x: number, z: number): Chunk => {
    const chunk = new Chunk(x, z, new Map(), END);
    const endStone = idOf('minecraft:end_stone');
    for (let bx = 0; bx < 16; bx += 1)
        for (let bz = 0; bz < 16; bz += 1) chunk.fillColumn(bx, bz, 60, FLOOR_Y, endStone);
    return chunk;
};

/** What a test changes about {@link liveEndWorld}. */
interface LiveEndWorldOptions {
    /** Chunks left out of the loaded set, so the fight has to load them. */
    readonly unloaded?: readonly (readonly [number, number])[];
    /** How the provider reads a chunk that is not loaded. Left out, the world has no provider. */
    readonly readChunk?: BaseProvider['readChunk'];
    /** The admission queue chunks wait in, as the ticker runs one. */
    readonly completionQueue?: ChunkCompletionQueue;
}

/** A `World` reduced to what the fight touches, built by its own constructor over real chunks. */
const liveEndWorld = ({ unloaded = [], readChunk, completionQueue }: LiveEndWorldOptions = {}): {
    world: World;
    players: Map<bigint, PlayerSession>;
    runtimes: EntityRuntimes;
    hold(content: ServerContent): void;
} => {
    let content: ServerContent | undefined;
    const chunks = new Map<number, Chunk>();
    for (let x = -LOADED_RADIUS; x <= LOADED_RADIUS; x += 1)
        for (let z = -LOADED_RADIUS; z <= LOADED_RADIUS; z += 1) chunks.set(Chunk.packXZ(x, z), endChunk(x, z));
    for (const [x, z] of GATEWAY_CHUNKS) chunks.set(Chunk.packXZ(x, z), endChunk(x, z));
    for (const spike of endSpikesForSeed(1234n)) {
        for (let chunkX = (spike.centerX - 10) >> 4; chunkX <= (spike.centerX + 10) >> 4; chunkX += 1) {
            for (let chunkZ = (spike.centerZ - 10) >> 4; chunkZ <= (spike.centerZ + 10) >> 4; chunkZ += 1) {
                chunks.set(Chunk.packXZ(chunkX, chunkZ), endChunk(chunkX, chunkZ));
            }
        }
    }
    for (const [x, z] of unloaded) chunks.delete(Chunk.packXZ(x, z));

    const players = new Map<bigint, PlayerSession>();
    const runtimes = new EntityRuntimes();
    const server: Server = Object.assign(
        stub<Server>({
            getKernel: () => testKernel(),
            getTick: () => 0,
            getRandom: () => () => 0.5,
            getLogger: () =>
                stub<ReturnType<Server['getLogger']>>({
                    debug: () => {},
                    info: () => {},
                    warn: () => {},
                    error: () => {},
                    verbose: () => {}
                })
        }),
        {
            getConfig: () =>
                stub<Config>({
                    getDifficulty: () => Difficulty.NORMAL,
                    getEntityTrackingInterval: () => 20,
                    getXboxAchievements: () => true
                }),
            getEntityRuntime: (dimension: string) => runtimes.at(dimension),
            getWorldManager: () =>
                stub<WorldManager>({
                    getEntryWorld: () => world,
                    getWorldByDimension: (dimension) => (dimension === END.id ? world : undefined)
                }),
            getContent: () => content
        }
    );

    const world: World = Object.assign(
        testWorld({
            server,
            level: fakeLevel({
                server,
                seed: 1234n,
                spawn: new Vector3(0, FLOOR_Y + 1, 0),
                ...(readChunk === undefined ? {} : { provider: stubOf(BaseProvider, { readChunk }) })
            }),
            dimension: END,
            generator: stub<Generator>({ generateChunk: async (x, z) => endChunk(x, z) })
        }),
        { chunks, completionQueue, players }
    );

    return {
        world,
        players,
        runtimes,
        hold: (built) => {
            content = built;
        }
    };
};

/** Builds the content over the live world, the way `Server.enableContent` does. */
const buildOver = (world: World, runtimes: EntityRuntimes): { source: ServerWorldHandle; content: ServerContent } => {
    let built: ServerContent | undefined;
    const worldSource = serverWorldSource({
        worldFor: () => world,
        content: () => built!,
        seed: 1234n,
        difficulty: () => Difficulty.NORMAL,
        entityRuntimes: runtimes
    });
    built = buildServerContent({
        load: () => ({
            definitions: definitionsOf({
                blocks: new Map(BLOCKS.map((id) => [id, overlayBlock(id)])),
                entities: ENTITIES
            }),
            diagnostics: []
        }),
        blockPalette: fixturePalette(),
        itemDefinitions: vanillaItemDefinitions().filter((definition) =>
            ['minecraft:stick'].includes(definition.identifier)
        ),
        seed: 1234n,
        world: worldSource
    });
    return { source: worldSource, content: built };
};

/** A connected player standing in the End world, with its captured packets. */
const enterArena = (players: Map<bigint, PlayerSession>, x: number, y: number, z: number) => {
    const fixture = fakePlayer();
    // Its eyes there, as a client reports them.
    fixture.player.placeAt({ x, y, z, yaw: 0, pitch: 0, headYaw: 0 });
    players.set(fixture.player.getRuntimeId(), fixture.session);
    return fixture;
};

const bossEvents = (sent: unknown[]): BossEventPacket[] =>
    sent.filter((packet): packet is BossEventPacket => packet instanceof BossEventPacket);

const blockNameAt = (world: World, x: number, y: number, z: number): string | undefined =>
    world.loadedBlockAt(x, y, z)?.name;

describe('the dragon fight over a live End world', () => {
    let world: World;
    let players: Map<bigint, PlayerSession>;
    let live: LiveEntityRuntime;

    /** Builds the fixture, and the content over it, as each test starts. */
    const open = (options?: LiveEndWorldOptions): void => {
        const built = liveEndWorld(options);
        world = built.world;
        players = built.players;
        const { source, content } = buildOver(world, built.runtimes);
        built.hold(content);
        source.at(END.name);
        const opened = built.runtimes.at(END.name);
        if (opened === undefined) throw new Error('the content world opened no End entity runtime');
        live = opened;
    };

    beforeEach(() => open());

    const freshFight = (state?: DragonFightState): DragonFight => new DragonFight(world, state, world.getSeed());

    const run = async (fight: DragonFight, ticks: number): Promise<void> => {
        for (let tick = 0; tick < ticks; tick += 1) await fight.tick();
    };

    const dragons = (): DataEntity[] =>
        live.runtime
            .entities()
            .toArray()
            .filter((entity) => entity.identifier === 'minecraft:ender_dragon');

    /** A state no save has seen yet, as the fight starts one. */
    const freshFightState = (): DragonFightState => ({
        dragonKilled: false,
        previouslyKilled: false,
        needsStateScanning: true,
        gateways: [],
        respawnTime: 0,
        respawnCrystalIds: []
    });

    /** A state the way a save after a first kill holds it. */
    const killedState = (): DragonFightState => ({
        dragonKilled: true,
        previouslyKilled: true,
        needsStateScanning: false,
        exitPortalLocation: { x: 0, y: FLOOR_Y, z: 0 },
        gateways: [4, 2, 9],
        respawnTime: 0,
        respawnCrystalIds: []
    });

    describe('scanning', () => {
        it('scans once on the first populated tick: the inactive podium appears and is recorded', async () => {
            enterArena(players, 0, 70, 0);
            const fight = freshFight();

            await run(fight, 1);

            // The four-high bedrock pillar, Java's `EndPodiumFeature` above the origin.
            for (let dy = 0; dy < 4; dy += 1) expect(blockNameAt(world, 0, FLOOR_Y + dy, 0)).toBe('minecraft:bedrock');
            // The rim's cardinal cells, and an inactive (air, not portal) ring inside them.
            for (const [x, z] of [
                [3, 0],
                [-3, 0],
                [0, 3],
                [0, -3]
            ] as const) {
                expect(blockNameAt(world, x, FLOOR_Y, z)).toBe('minecraft:bedrock');
            }
            expect(blockNameAt(world, 1, FLOOR_Y, 0)).toBe('minecraft:air');
            // The four wall torches on the pillar, Bedrock's one torch block.
            expect(blockNameAt(world, 1, FLOOR_Y + 2, 0)).toBe('minecraft:torch');
            expect(blockNameAt(world, -1, FLOOR_Y + 2, 0)).toBe('minecraft:torch');

            expect(fight.state().exitPortalLocation).toEqual({ x: 0, y: FLOOR_Y, z: 0 });
            expect(fight.state().needsStateScanning).toBe(false);
            expect(fight.state().previouslyKilled).toBe(false);
        });

        it('adopts an existing podium instead of placing one, reading its activity', async () => {
            enterArena(players, 0, 70, 0);
            const first = freshFight();
            await run(first, 1);
            // Activate the ring by hand, as a dragon death will in a later slice, and let go
            // of the dragon the first fight spawned, as a restart with unloaded chunks does.
            world.setLoadedBlockRuntimeId(1, FLOOR_Y, 0, idOf('minecraft:end_portal'));
            live.runtime.remove(dragons()[0]!.id, 'chunk unload');

            const rescanned = freshFight();
            await run(rescanned, 1);

            expect(rescanned.state().exitPortalLocation).toEqual({ x: 0, y: FLOOR_Y, z: 0 });
            expect(rescanned.state().previouslyKilled).toBe(true);
            expect(rescanned.state().dragonKilled).toBe(true);
            expect(dragons()).toHaveLength(0);
        });

        it('does not rescan a saved state', async () => {
            enterArena(players, 0, 70, 0);
            const fight = freshFight({ ...killedState(), dragonKilled: true });

            await run(fight, 25);

            expect(blockNameAt(world, 0, FLOOR_Y, 0)).toBe('minecraft:end_stone');
        });

        it('waits for a player: an empty arena is never scanned', async () => {
            const fight = freshFight();

            await run(fight, 40);

            expect(fight.state().needsStateScanning).toBe(true);
            expect(blockNameAt(world, 0, FLOOR_Y, 0)).toBe('minecraft:end_stone');
        });
    });

    describe('the dragon', () => {
        it('spawns one dragon at (0, 128, 0) on a fresh fight and keeps its reference', async () => {
            enterArena(players, 0, 70, 0);
            const fight = freshFight();

            await run(fight, 40);

            const spawned = dragons();
            expect(spawned).toHaveLength(1);
            expect(spawned[0]!.position).toMatchObject({ x: 0, y: 128, z: 0 });
            expect(fight.state().dragonUniqueId).toBe(spawned[0]!.persistentIdentity);
            expect(fight.state().dragonKilled).toBe(false);
        });

        it('does not respawn the dragon of a killed-and-saved fight', async () => {
            enterArena(players, 0, 70, 0);
            const fight = freshFight(killedState());

            await run(fight, 40);

            expect(dragons()).toHaveLength(0);
        });

        it('learns of the dragon dying through the removal hook and goes killed', async () => {
            const { sent } = enterArena(players, 0, 70, 0);
            const fight = freshFight();
            await run(fight, 1);
            const dragon = dragons()[0]!;

            live.runtime.remove(dragon.id, 'death');
            await run(fight, 40);

            expect(fight.state().dragonKilled).toBe(true);
            expect(fight.state().previouslyKilled).toBe(true);
            expect(fight.state().dragonUniqueId).toBeUndefined();
            expect(dragons()).toHaveLength(0);
            const events = bossEvents(sent).map((event) => event.eventType);
            expect(events.at(-1)).toBe(BossEventUpdateType.Remove);
        });

        it('takes back a death whose unit was undone, and keeps fighting the dragon it added back', async () => {
            enterArena(players, 0, 70, 0);
            const fight = freshFight();
            await run(fight, 1);
            const dragon = dragons()[0]!;

            world.beginChangeTick();
            const outcome = live.runtime.store.unit(() => {
                live.runtime.remove(dragon.id, 'death');
                throw new Error('planned');
            });
            world.sealChangeTick();
            expect(outcome.failed).toBe(true);
            await run(fight, 40);

            expect(dragons().map((entity) => entity.persistentIdentity)).toEqual([dragon.persistentIdentity]);
            expect(fight.state().dragonKilled).toBe(false);
            expect(fight.state().previouslyKilled).toBe(false);
            expect(fight.state().dragonUniqueId).toBe(dragon.persistentIdentity);
            expect(fight.state().gateways).toHaveLength(20);
        });

        it('keeps a death that a save took before the death ran, and runs it after the load', async () => {
            enterArena(players, 0, 70, 0);
            const fight = freshFight();
            await run(fight, 1);
            const dragon = dragons()[0]!;

            live.runtime.remove(dragon.id, 'death');
            const saved = parseWorldPersistenceData(JSON.stringify({ dragonFight: fight.state() })).dragonFight;
            expect(saved?.dragonDeathPosition).toEqual(dragon.position);
            expect(saved?.dragonKilled).toBe(false);

            const loaded = freshFight(saved);
            await run(loaded, 1);
            expect(loaded.state().dragonKilled).toBe(true);
            expect(loaded.state().dragonDeathPosition).toBeUndefined();
            expect(loaded.state().gateways).toHaveLength(19);
            expect(blockNameAt(world, 0, FLOOR_Y + 4, 0)).toBe('minecraft:dragon_egg');
        });

        it('keeps a death whose consequences throw, and takes it whole once they work', async () => {
            // As on a running server, where the world logs its block writes, so a unit that
            // throws takes its blocks back. The fixture's server has no entity runtime to say so.
            Object.assign(world.getServer(), { hasEntityRuntime: () => true });
            enterArena(players, 0, 70, 0);
            const fight = freshFight();
            await run(fight, 1);
            const dragon = dragons()[0];
            if (dragon === undefined) throw new Error('no dragon stands in the arena');
            live.runtime.remove(dragon.id, 'death');

            // The orbs are the last consequence, after the portal, the gateway and the egg.
            const spawn = live.runtime.spawn.bind(live.runtime);
            let failing = true;
            Object.assign(live.runtime, {
                spawn: (...spawned: Parameters<typeof spawn>) => {
                    if (failing && spawned[0] === 'minecraft:xp_orb') throw new Error('the orbs failed');
                    return spawn(...spawned);
                }
            });
            const tick = async (): Promise<void> => {
                world.beginChangeTick();
                await run(fight, 1);
                world.sealChangeTick();
            };

            await tick();

            // The death still waits, here and in a save, and nothing of the attempt is left.
            expect(fight.state().dragonKilled).toBe(false);
            expect(fight.state().dragonDeathPosition).toEqual(dragon.position);
            expect(fight.state().dragonUniqueId).toBe(dragon.persistentIdentity);
            expect(fight.state().gateways).toHaveLength(20);
            expect(blockNameAt(world, 0, FLOOR_Y + 4, 0)).not.toBe('minecraft:dragon_egg');
            expect(blockNameAt(world, -78, 75, 56)).not.toBe('minecraft:end_gateway');
            expect(dragons()).toHaveLength(0);

            failing = false;
            await tick();

            expect(fight.state().dragonKilled).toBe(true);
            expect(fight.state().dragonDeathPosition).toBeUndefined();
            expect(fight.state().gateways).toHaveLength(19);
            expect(blockNameAt(world, 0, FLOOR_Y + 4, 0)).toBe('minecraft:dragon_egg');
            expect(blockNameAt(world, -78, 75, 56)).toBe('minecraft:end_gateway');
        });

        it('heals one point per ten ticks while a crystal is within 32 blocks', async () => {
            enterArena(players, 0, 70, 0);
            const fight = freshFight();
            await run(fight, 1);
            const dragon = dragons()[0]!;
            dragon.instance.attributes.set('health', 100);
            live.runtime.spawn('minecraft:ender_crystal', { x: 0.5, y: 129, z: 0.5 });

            await run(fight, 20);

            expect(dragon.instance.attributes.get('health')?.current).toBe(102);
        });

        it('takes ten points to the head when the crystal healing it is destroyed', async () => {
            const { player } = enterArena(players, 0, 70, 0);
            const fight = freshFight();
            await run(fight, 1);
            const dragon = dragons()[0]!;
            dragon.instance.attributes.set('health', 100);
            const crystal = live.runtime.spawn('minecraft:ender_crystal', { x: 0.5, y: 129, z: 0.5 });
            if (crystal === undefined) throw new Error('the fixture must declare the end crystal');
            await run(fight, 10);
            expect(dragon.instance.attributes.get('health')?.current).toBe(101);

            live.runtime.hurt(crystal, Number(player.getRuntimeId()), 'entity_attack', 1);

            expect(crystal.removed).toBeDefined();
            expect(dragon.instance.attributes.get('health')?.current).toBe(91);
            await run(fight, 10);
            expect(dragon.instance.attributes.get('health')?.current).toBe(91);
        });

        it('spares a new dragon the hit of a crystal that healed the dragon before it', async () => {
            const { player } = enterArena(players, 0, 70, 0);
            const fight = freshFight();
            await run(fight, 1);
            const old = dragons()[0]!;
            old.instance.attributes.set('health', 100);
            const crystal = live.runtime.spawn('minecraft:ender_crystal', { x: 0.5, y: 129, z: 0.5 });
            if (crystal === undefined) throw new Error('the fixture must declare the end crystal');
            await run(fight, 10);
            expect(old.instance.attributes.get('health')?.current).toBe(101);

            // Gone without dying, so the next tick spawns and adopts a new dragon.
            live.runtime.remove(old.id, 'despawn');
            await run(fight, 1);
            const next = dragons()[0]!;
            expect(next.persistentIdentity).not.toBe(old.persistentIdentity);

            live.runtime.hurt(crystal, Number(player.getRuntimeId()), 'entity_attack', 1);

            expect(crystal.removed).toBeDefined();
            expect(next.instance.attributes.get('health')?.current).toBe(200);
        });

        it('takes nothing when a crystal that was not healing it is destroyed', async () => {
            enterArena(players, 0, 70, 0);
            const fight = freshFight();
            await run(fight, 1);
            const dragon = dragons()[0]!;
            dragon.instance.attributes.set('health', 100);
            const crystal = live.runtime.spawn('minecraft:ender_crystal', { x: 0.5, y: 129, z: 0.5 });
            if (crystal === undefined) throw new Error('the fixture must declare the end crystal');

            live.runtime.remove(crystal.id, 'death');

            expect(dragon.instance.attributes.get('health')?.current).toBe(100);
        });

        it('turns a circling dragon on the player nearest a crystal that was destroyed', async () => {
            const breaker = enterArena(players, 10, 70, 0);
            const fight = freshFight();
            await run(fight, 1);
            const dragon = dragons()[0]!;
            const crystal = live.runtime.spawn('minecraft:ender_crystal', { x: 12.5, y: 70, z: 0.5 });
            if (crystal === undefined) throw new Error('the fixture must declare the end crystal');

            live.runtime.remove(crystal.id, 'death');

            expect(dragon.instance.componentState.get(dragonPhaseState)?.phase).toBe('strafe_player');
            expect(dragon.body.target).toBe(Number(breaker.player.getRuntimeId()));
        });

        it('does not heal from a crystal further than 32 blocks away', async () => {
            enterArena(players, 0, 70, 0);
            const fight = freshFight();
            await run(fight, 1);
            const dragon = dragons()[0]!;
            dragon.instance.attributes.set('health', 100);
            live.runtime.spawn('minecraft:ender_crystal', { x: 30.5, y: 70, z: 20.5 });

            await run(fight, 20);

            expect(dragon.instance.attributes.get('health')?.current).toBe(100);
        });
    });

    describe('the boss bar', () => {
        it('shows a pink dragon bar to a player in the arena and its percent follows the health', async () => {
            const near = enterArena(players, 0, 70, 0);
            const fight = freshFight();

            await run(fight, 1);

            const added = bossEvents(near.sent);
            expect(added.map((event) => event.eventType)).toContain(BossEventUpdateType.Add);
            const add = added.find((event) => event.eventType === BossEventUpdateType.Add)!;
            expect(add.name).toBe('entity.minecraft.ender_dragon');
            expect(add.color).toBe(BossBarColor.Pink);

            const dragon = dragons()[0]!;
            dragon.instance.attributes.set('health', 50);
            near.sent.length = 0;
            await run(fight, 1);

            const update = bossEvents(near.sent).find((event) => event.eventType === BossEventUpdateType.UpdatePercent);
            expect(update?.healthPercent).toBe(0.25);
        });

        it('never shows the bar to a player outside the 192 radius', async () => {
            const near = enterArena(players, 0, 70, 0);
            const far = enterArena(players, 400, 70, 0);
            const fight = freshFight();

            await run(fight, 25);

            expect(bossEvents(near.sent).some((event) => event.eventType === BossEventUpdateType.Add)).toBe(true);
            expect(bossEvents(far.sent)).toHaveLength(0);
        });

        it('adds a player entering the End mid-fight and removes one leaving it', async () => {
            enterArena(players, 0, 70, 0);
            const fight = freshFight();
            await run(fight, 5);

            const arriving = enterArena(players, 10, 70, 10);
            await run(fight, 20);
            expect(bossEvents(arriving.sent).map((event) => event.eventType)).toContain(BossEventUpdateType.Add);

            // Leaving the End: the travel path takes the player out of this world's roster.
            players.delete(arriving.player.getRuntimeId());
            arriving.sent.length = 0;
            await run(fight, 20);
            expect(bossEvents(arriving.sent).map((event) => event.eventType)).toContain(BossEventUpdateType.Remove);
        });

        it('shows no bar while the fight is saved as killed', async () => {
            const near = enterArena(players, 0, 70, 0);
            const fight = freshFight(killedState());

            await run(fight, 25);

            expect(bossEvents(near.sent)).toHaveLength(0);
        });
    });

    describe('gateways', () => {
        it('shuffles the twenty gateway indices once, stable for a pinned seed', () => {
            const first = freshFight().state().gateways;

            // One of each index: the list is a permutation of 0..19.
            expect([...first].sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, index) => index));
            // Pinned once from this shuffle at seed 1234: Java's `Util.shuffle` swap order over
            // the 48-bit LCG, the same derivation `endSpikesForSeed` pins in its own test.
            expect(first).toEqual([1, 6, 11, 14, 4, 18, 12, 2, 17, 0, 16, 15, 7, 9, 3, 13, 10, 5, 19, 8]);
        });

        it('keeps a saved gateway list instead of reshuffling it', () => {
            const fight = freshFight(killedState());

            expect(fight.state().gateways).toEqual([4, 2, 9]);
        });
    });

    describe('the dragon dying', () => {
        /**
         * The twenty cells of the active podium's ring: inside the rim's 2.5-block radius,
         * around the bedrock pillar. The research note's section 2 counts them at twenty.
         */
        const ringCells = (): [number, number][] => {
            const cells: [number, number][] = [];
            for (let x = -2; x <= 2; x += 1) {
                for (let z = -2; z <= 2; z += 1) {
                    if ((x !== 0 || z !== 0) && x * x + z * z < 2.5 * 2.5) cells.push([x, z]);
                }
            }
            return cells;
        };

        /** Kills the fight's live dragon through the real hurt path and lets the fight settle. */
        const killDragon = async (fight: DragonFight, killerId?: number): Promise<void> => {
            const dragon = dragons()[0];
            if (dragon === undefined) throw new Error('no dragon stands in the arena');
            dragon.instance.attributes.set('health', 1);
            live.runtime.hurt(dragon, killerId, 'entity_attack', 8);
            await run(fight, 2);
        };

        /** The points of every experience orb lying in the world, as value times count. */
        const orbPoints = (): number =>
            live.runtime
                .entities()
                .toArray()
                .map(orbViewOf)
                .reduce((sum, orb) => sum + (orb === undefined ? 0 : orb.value * orb.count), 0);

        /**
         * The orbs Java's `ExperienceOrb.award` drops for one kill, as the ten `floor(xp * 0.08)`
         * awards and the one `floor(xp * 0.2)`, each split by `getExperienceValue`, smallest first.
         */
        const javaOrbs = (eighth: readonly number[], fifth: readonly number[]): number[] =>
            [...Array.from({ length: 10 }, () => eighth).flat(), ...fifth].sort((left, right) => left - right);

        /** The values of every experience orb lying in the world, smallest first. */
        const orbValues = (): number[] =>
            live.runtime
                .entities()
                .toArray()
                .flatMap((entity) => {
                    const orb = orbViewOf(entity);
                    return orb === undefined ? [] : Array.from({ length: orb.count }, () => orb.value);
                })
                .sort((left, right) => left - right);

        it('opens the portal, drops the egg and spends a gateway on the first kill', async () => {
            const { player } = enterArena(players, 0, 70, 0);
            const fight = freshFight();
            await run(fight, 1);

            await killDragon(fight, Number(player.getRuntimeId()));

            const cells = ringCells();
            expect(cells).toHaveLength(20);
            for (const [x, z] of cells) expect(blockNameAt(world, x, FLOOR_Y, z)).toBe('minecraft:end_portal');
            // The egg sits at the MOTION_BLOCKING heightmap position above (0, 0): the pillar top.
            expect(blockNameAt(world, 0, FLOOR_Y + 4, 0)).toBe('minecraft:dragon_egg');
            // Index 8, popped from seed 1234's shuffle, lands at Java's ring position (-78, 75, 56).
            expect(blockNameAt(world, -78, 75, 56)).toBe('minecraft:end_gateway');
            expect(blockNameAt(world, -78, 77, 56)).toBe('minecraft:bedrock');
            expect(blockNameAt(world, -78, 73, 56)).toBe('minecraft:bedrock');
            expect(blockNameAt(world, -77, 75, 56)).toBe('minecraft:air');
            expect(fight.state().gateways).toHaveLength(19);
            expect(fight.state().gateways).not.toContain(8);
            expect(fight.state().dragonKilled).toBe(true);
            expect(fight.state().previouslyKilled).toBe(true);
        });

        it('fills the ring with the block the travel rules carry a player out with', async () => {
            const { player } = enterArena(players, 0, 70, 0);
            const fight = freshFight();
            await run(fight, 1);

            await killDragon(fight, Number(player.getRuntimeId()));

            const ring = blockNameAt(world, 1, FLOOR_Y, 0);
            const rule = ring === undefined ? undefined : portalRuleOf(ring);
            expect(rule?.kind).toBe('end');
            expect(rule?.links[END.id]).toBe(Dimensions.Overworld.id);
        });

        it('pays the first kill 12000 points as orbs, and nothing directly to the killer', async () => {
            const { player } = enterArena(players, 0, 70, 0);
            const fight = freshFight();
            await run(fight, 1);

            await killDragon(fight, Number(player.getRuntimeId()));

            // Java's split: ten awards of floor(12000 * 0.08) over the death hold, floor(12000 * 0.2)
            // at its end, each in Java's orb sizes.
            // 960 is 617 + 307 + 17 + 17 + 1 + 1, and 2400 is 1237 + 617 + 307 + 149 + 73 + 17.
            expect(orbValues()).toEqual(javaOrbs([617, 307, 17, 17, 1, 1], [1237, 617, 307, 149, 73, 17]));
            expect(orbPoints()).toBe(12000);
            expect(player.attributes.getValue(AttributeIds.PlayerLevel)).toBe(0);
        });

        it('pays 500, spends the next gateway and places no egg on a repeat kill', async () => {
            const { player } = enterArena(players, 0, 70, 0);
            const fight = freshFight({ ...killedState(), dragonKilled: false });
            await run(fight, 1);

            await killDragon(fight, Number(player.getRuntimeId()));

            for (const [x, z] of ringCells()) expect(blockNameAt(world, x, FLOOR_Y, z)).toBe('minecraft:end_portal');
            expect(blockNameAt(world, 0, FLOOR_Y + 4, 0)).toBe('minecraft:air');
            // Index 9, the last of the saved list, lands at (-92, 75, 29); the list keeps the rest.
            expect(blockNameAt(world, -92, 75, 29)).toBe('minecraft:end_gateway');
            expect(fight.state().gateways).toEqual([4, 2]);
            // 40 is 37 + 3, and 100 is 73 + 17 + 7 + 3.
            expect(orbValues()).toEqual(javaOrbs([37, 3], [73, 17, 7, 3]));
            expect(orbPoints()).toBe(500);
        });

        it('pays the orbs but no direct award when no player dealt the killing blow', async () => {
            const { player } = enterArena(players, 0, 70, 0);
            const fight = freshFight();
            await run(fight, 1);
            const dragon = dragons()[0]!;

            live.runtime.remove(dragon.id, 'death_behavior');
            await run(fight, 2);

            expect(orbPoints()).toBe(12000);
            expect(player.attributes.getValue(AttributeIds.PlayerLevel)).toBe(0);
        });
    });

    describe('respawning the dragon', () => {
        /** A crystal on the podium's bedrock rim, where a player places it: on the rim's top face. */
        const addRespawnCrystal = (x: number, z: number): DataEntity | undefined => {
            world.setLoadedBlockRuntimeId(x, FLOOR_Y, z, idOf('minecraft:bedrock'));
            return live.runtime.spawn('minecraft:ender_crystal', {
                x: x + 0.5,
                y: FLOOR_Y + 1,
                z: z + 0.5
            });
        };

        const addFourRespawnCrystals = (): DataEntity[] => {
            const crystals = [
                addRespawnCrystal(3, 0),
                addRespawnCrystal(-3, 0),
                addRespawnCrystal(0, 3),
                addRespawnCrystal(0, -3)
            ];
            return crystals.filter((crystal) => crystal !== undefined);
        };

        it('requires four edge crystals and runs the complete saved stage timeline', async () => {
            enterArena(players, 0, 70, 0);
            const fight = freshFight(killedState());
            const firstThree = [addRespawnCrystal(3, 0), addRespawnCrystal(-3, 0), addRespawnCrystal(0, 3)].filter(
                (crystal) => crystal !== undefined
            );
            expect(firstThree).toHaveLength(3);
            expect(fight.tryRespawn()).toBe(false);
            const last = addRespawnCrystal(0, -3);
            if (last === undefined) throw new Error('the fourth respawn crystal did not spawn');
            const crystals = [...firstThree, last];

            expect(crystals).toHaveLength(4);
            expect(fight.tryRespawn()).toBe(true);
            expect(fight.state().respawnStage).toBe('start');
            expect(fight.state().respawnCrystalIds).toEqual(crystals.map((crystal) => crystal.persistentIdentity));
            expect(fight.tryRespawn()).toBe(false);

            await run(fight, 1);
            expect(fight.state().respawnStage).toBe('preparing_to_summon_pillars');
            expect(crystals[0]?.body.beamTarget).toEqual({ x: 0, y: 128, z: 0 });
            await run(fight, 99);
            expect(fight.state().respawnTime).toBe(99);
            await run(fight, 1);
            expect(fight.state().respawnStage).toBe('summoning_pillars');

            await run(fight, 40);
            expect(fight.state().respawnTime).toBe(40);
            const firstSpike = endSpikesForSeed(world.getSeed())[0];
            if (firstSpike === undefined) throw new Error('the End spike list was empty');
            const firstPillarCrystal = live.runtime
                .entities()
                .toArray()
                .find(
                    (entity) =>
                        entity.identifier === 'minecraft:ender_crystal' &&
                        Math.floor(entity.position.x) === firstSpike.centerX &&
                        Math.floor(entity.position.z) === firstSpike.centerZ
                );
            expect(firstPillarCrystal?.body.invulnerable).toBe(true);
            expect(firstPillarCrystal?.body.beamTarget).toEqual({ x: 0, y: 128, z: 0 });

            await run(fight, 360);
            expect(fight.state().respawnStage).toBe('summoning_dragon');
            expect(fight.state().dragonKilled).toBe(true);
            await run(fight, 99);
            expect(dragons()).toHaveLength(0);
            await run(fight, 1);

            expect(fight.state().respawnStage).toBeUndefined();
            expect(fight.state().respawnTime).toBe(0);
            expect(fight.state().respawnCrystalIds).toEqual([]);
            expect(fight.state().dragonKilled).toBe(false);
            expect(dragons()).toHaveLength(1);
            expect(crystals.every((crystal) => crystal.removed === 'respawn complete')).toBe(true);
            expect(
                live.runtime
                    .entities()
                    .toArray()
                    .filter((entity) => entity.identifier === 'minecraft:ender_crystal')
                    .every((crystal) => !crystal.body.invulnerable && crystal.body.beamTarget === undefined)
            ).toBe(true);
        });

        it('holds the pillar clock while the pillar it resets is not loaded', async () => {
            const spike = endSpikesForSeed(1234n)[0];
            if (spike === undefined) throw new Error('the End spike list was empty');
            const spikeChunks = chunksOfBlockBox(
                spike.centerX - 10,
                spike.centerZ - 10,
                spike.centerX + 10,
                spike.centerZ + 10
            );
            const reads: (() => void)[] = [];
            open({
                unloaded: spikeChunks.map(({ x, z }) => [x, z] as const),
                readChunk: async (_dimension, x, z) => {
                    await new Promise<void>((resolve) => reads.push(resolve));
                    return endChunk(x, z);
                }
            });
            enterArena(players, 0, 70, 0);
            const fight = freshFight(killedState());
            addFourRespawnCrystals();
            expect(fight.tryRespawn()).toBe(true);

            // Start, the 100 prepare ticks, then the first pillar up to its reset.
            await run(fight, 1 + RESPAWN_PREPARE_TICKS + RESPAWN_PILLAR_TICKS - 1);
            expect(fight.state().respawnStage).toBe('summoning_pillars');
            expect(fight.state().respawnTime).toBe(RESPAWN_PILLAR_TICKS - 1);
            // The pillar's chunks were asked for when its beam started, once each.
            expect(world.chunkTickets().loadsStarted).toBe(spikeChunks.length);

            await run(fight, 5);
            expect(fight.state().respawnTime).toBe(RESPAWN_PILLAR_TICKS - 1);
            expect(world.chunkTickets().loadsStarted).toBe(spikeChunks.length);

            for (const read of reads) read();
            await new Promise<void>((resolve) => setImmediate(resolve));
            await run(fight, 1);
            expect(fight.state().respawnTime).toBe(RESPAWN_PILLAR_TICKS);
            expect(world.chunkTickets().holds(spikeChunks[0]!.x, spikeChunks[0]!.z)).toBe(false);
            const pillarCrystal = live.runtime
                .entities()
                .toArray()
                .find(
                    (entity) =>
                        entity.identifier === 'minecraft:ender_crystal' &&
                        Math.floor(entity.position.x) === spike.centerX &&
                        Math.floor(entity.position.z) === spike.centerZ
                );
            expect(pillarCrystal?.body.invulnerable).toBe(true);
        });

        it('rebuilds a pillar without clearing the island around it', async () => {
            const spike = endSpikesForSeed(1234n)[0];
            if (spike === undefined) throw new Error('the End spike list was empty');
            const spikeChunks = chunksOfBlockBox(
                spike.centerX - 10,
                spike.centerZ - 10,
                spike.centerX + 10,
                spike.centerZ + 10
            );
            open({
                unloaded: spikeChunks.map(({ x, z }) => [x, z] as const),
                readChunk: async (_dimension, x, z) => endChunk(x, z)
            });
            enterArena(players, 0, 70, 0);
            const fight = freshFight(killedState());
            addFourRespawnCrystals();
            expect(fight.tryRespawn()).toBe(true);

            await run(fight, 1 + RESPAWN_PREPARE_TICKS + RESPAWN_PILLAR_TICKS - 1);
            await new Promise<void>((resolve) => setImmediate(resolve));
            await run(fight, 1);
            expect(fight.state().respawnTime).toBe(RESPAWN_PILLAR_TICKS);

            // The floor beside the pillar stands, and the pillar reaches down into it.
            expect(blockNameAt(world, spike.centerX + 10, FLOOR_Y, spike.centerZ + 10)).toBe('minecraft:end_stone');
            expect(blockNameAt(world, spike.centerX - 10, FLOOR_Y - 4, spike.centerZ)).toBe('minecraft:end_stone');
            expect(blockNameAt(world, spike.centerX, FLOOR_Y, spike.centerZ)).toBe('minecraft:obsidian');
        });

        it('growls on the ticks Java growls on while it prepares and summons', async () => {
            enterArena(players, 0, 70, 0);
            const fight = freshFight(killedState());
            addFourRespawnCrystals();
            expect(fight.tryRespawn()).toBe(true);
            const sounds = vi.spyOn(world, 'playNamedSoundAt');
            const growls = (): number =>
                sounds.mock.calls.filter(([, name]) => name === 'minecraft:entity.ender_dragon.growl').length;

            await run(fight, 1);
            expect(growls()).toBe(0);
            // Ticks 0, 50, 51, 52 and 95 to 99 of the preparation.
            await run(fight, RESPAWN_PREPARE_TICKS);
            expect(growls()).toBe(9);
            await run(fight, 10 * RESPAWN_PILLAR_TICKS);
            expect(fight.state().respawnStage).toBe('summoning_dragon');
            expect(growls()).toBe(9);
            // Ticks 1 to 4 and 80 to 99 of the summoning.
            await run(fight, 100);
            expect(fight.state().respawnStage).toBeUndefined();
            expect(growls()).toBe(9 + 4 + 20);
        });

        it('aborts when one of the four driving crystals dies and restores the active podium', async () => {
            enterArena(players, 0, 70, 0);
            const fight = freshFight(killedState());
            const crystals = addFourRespawnCrystals();
            expect(fight.tryRespawn()).toBe(true);
            await run(fight, 1);

            const destroyed = crystals[0];
            if (destroyed === undefined) throw new Error('no respawn crystals were created');
            live.runtime.remove(destroyed.id, 'death');

            expect(fight.state().respawnStage).toBeUndefined();
            expect(fight.state().respawnCrystalIds).toEqual([]);
            expect(blockNameAt(world, 1, FLOOR_Y, 0)).toBe('minecraft:end_portal');
            expect(crystals.slice(1).every((crystal) => crystal.body.beamTarget === undefined)).toBe(true);
        });

        it('aborts a saved sequence when a driving crystal is missing after reload', async () => {
            enterArena(players, 0, 70, 0);
            const fight = freshFight(killedState());
            const crystals = addFourRespawnCrystals();
            expect(fight.tryRespawn()).toBe(true);
            await run(fight, 2);
            const saved = { ...fight.state(), respawnCrystalIds: [...fight.state().respawnCrystalIds] };
            const missing = crystals[0];
            if (missing === undefined) throw new Error('no respawn crystals were created');
            live.runtime.remove(missing.id, 'chunk unload');

            const reloaded = freshFight(saved);
            await run(reloaded, 1);

            expect(reloaded.state().respawnStage).toBeUndefined();
            expect(reloaded.state().respawnCrystalIds).toEqual([]);
            expect(blockNameAt(world, 1, FLOOR_Y, 0)).toBe('minecraft:end_portal');
        });
    });

    describe('waiting for chunks, under the ticker', () => {
        /** The chunk under seed 1234's first gateway, (-78, 75, 56), which nothing else loads. */
        const GATEWAY_CHUNK = GATEWAY_CHUNKS[0];

        /** Gateway index 0 stands at (96, 75, 0), and its feature spans these four chunks. */
        const SPLIT_GATEWAY_CHUNKS = [
            [5, -1],
            [5, 0],
            [6, -1],
            [6, 0]
        ] as const;

        /** Releases a chunk's read, by its packed position, once the read has started. */
        let gates: Map<number, () => void>;
        let queue: ChunkCompletionQueue;
        let ticker: ServerTicker;
        let fight: DragonFight;
        const records: ChunkAdmissionRecord[] = [];

        const setUp = (state?: DragonFightState): void => {
            gates = new Map();
            records.length = 0;
            queue = new ChunkCompletionQueue(undefined, { tick: () => ticker.getTick() });
            queue.admissions.setRecorder({ record: (record) => void records.push(record) });
            queue.activate();
            open({
                unloaded: [GATEWAY_CHUNK],
                // Each read finishes when the test releases it.
                readChunk: async (_dimension, x, z) => {
                    await new Promise<void>((resolve) => gates.set(Chunk.packXZ(x, z), resolve));
                    return endChunk(x, z);
                },
                completionQueue: queue
            });
            fight = freshFight(state);
            ticker = new ServerTicker({
                events: { post: () => 0 },
                admitInputs: () => queue.admissions.admit(ticker.getTick()),
                pollNetwork: () => 0,
                getWorlds: () => [{ getName: () => 'the_end', update: () => void fight.tick() }],
                tickFunctions: () => 0,
                getChunkScheduler: () => ({ setBudget: () => {}, tick: async () => {} }),
                getChunkCompletionQueue: () => queue,
                getChunkSendBudgetMs: () => 10,
                isTickingEnabled: () => false,
                isProcessTitleEnabled: () => false,
                isHeadless: () => true,
                isStopping: () => false,
                getProfileOwner: () => ({}),
                getLogger: () => ({ warn: () => {}, verbose: () => {}, error: () => {} })
            });
        };

        /** Whether `work` settles within a few turns of the event loop. */
        const settles = async (work: Promise<unknown>): Promise<boolean> => {
            let settled = false;
            void work.finally(() => {
                settled = true;
            });
            for (let turn = 0; turn < 20 && !settled; turn += 1) {
                await new Promise<void>((resolve) => setImmediate(resolve));
            }
            return settled;
        };

        /** Finishes the read of one chunk, which then waits for the next input step. */
        const finishRead = async (x: number, z: number): Promise<void> => {
            const gate = gates.get(Chunk.packXZ(x, z));
            if (gate === undefined) throw new Error(`nothing is reading chunk ${x},${z}`);
            gate();
            await settles(Promise.resolve());
        };

        /** Spawns the dragon on a first tick and kills it between ticks, as a console `/kill` does. */
        const killBetweenTicks = async (): Promise<void> => {
            enterArena(players, 0, 70, 0);
            ticker.advance();
            const dragon = dragons()[0];
            if (dragon === undefined) throw new Error('the first tick spawned no dragon');
            live.runtime.remove(dragon.id, 'death');
        };

        it('asks for a missing chunk without waiting, and runs the death in the tick that admits it', async () => {
            setUp();
            await killBetweenTicks();

            // Each tick asks again and returns: nothing waits for the read, and nothing is written.
            for (let tick = 0; tick < 3; tick += 1) {
                ticker.advance();
                expect(fight.state().dragonKilled).toBe(false);
                expect(blockNameAt(world, 1, FLOOR_Y, 0)).not.toBe('minecraft:end_portal');
            }
            // One load, however many ticks asked.
            expect(world.chunkTickets().loadsStarted).toBe(1);

            // The read finishes between ticks, and the chunk waits for the next input step.
            await finishRead(GATEWAY_CHUNK[0], GATEWAY_CHUNK[1]);
            expect(queue.admissions.pending).toBe(1);
            expect(world.getLoadedChunk(GATEWAY_CHUNK[0], GATEWAY_CHUNK[1])).toBeNull();
            expect(fight.state().dragonKilled).toBe(false);

            // The ticker numbers a tick before it runs it.
            const admittingTick = ticker.getTick();
            ticker.advance();
            expect(fight.state().dragonKilled).toBe(true);
            expect(blockNameAt(world, 1, FLOOR_Y, 0)).toBe('minecraft:end_portal');
            expect(blockNameAt(world, -78, 75, 56)).toBe('minecraft:end_gateway');
            expect(records).toEqual([
                expect.objectContaining({
                    x: GATEWAY_CHUNK[0],
                    z: GATEWAY_CHUNK[1],
                    change: 'enter',
                    step: 'input',
                    tick: admittingTick
                })
            ]);
            // The ticket went with the wait, so the chunk may unload again.
            expect(world.chunkTickets().holds(GATEWAY_CHUNK[0], GATEWAY_CHUNK[1])).toBe(false);
        });

        it('advances the same way whatever order the chunks of a death arrive in', async () => {
            /** The fight as each tick leaves it, while the four chunks arrive one a tick in `order`. */
            const trace = async (order: readonly (readonly [number, number])[]) => {
                setUp({ ...freshFightState(), gateways: [0] });
                await killBetweenTicks();
                const ticks: { tick: number; killed: boolean; portal: string | undefined; gateway: boolean }[] = [];
                for (const [x, z] of order) {
                    ticker.advance();
                    await finishRead(x, z);
                    ticks.push({
                        tick: ticker.getTick(),
                        killed: fight.state().dragonKilled,
                        portal: blockNameAt(world, 1, FLOOR_Y, 0),
                        gateway: blockNameAt(world, 96, 75, 0) === 'minecraft:end_gateway'
                    });
                }
                ticker.advance();
                ticks.push({
                    tick: ticker.getTick(),
                    killed: fight.state().dragonKilled,
                    portal: blockNameAt(world, 1, FLOOR_Y, 0),
                    gateway: blockNameAt(world, 96, 75, 0) === 'minecraft:end_gateway'
                });
                expect(world.chunkTickets().loadsStarted).toBe(SPLIT_GATEWAY_CHUNKS.length);
                expect(records.every((record) => record.step === 'input')).toBe(true);
                return ticks;
            };

            const forward = await trace(SPLIT_GATEWAY_CHUNKS);
            const backward = await trace([...SPLIT_GATEWAY_CHUNKS].reverse());

            expect(backward).toEqual(forward);
            // Nothing happens until the tick that admits the last of the four.
            expect(forward.slice(0, -1).every((tick) => tick.killed === false)).toBe(true);
            expect(forward.at(-1)).toMatchObject({
                killed: true,
                portal: 'minecraft:end_portal',
                gateway: true
            });
        });
    });
});

describe('fight persistence through a real level over LevelDB', () => {
    let scratch: string;

    beforeEach(() => {
        scratch = fs.mkdtempSync(join(os.tmpdir(), 'jsp-dragon-fight-'));
    });

    afterEach(() => {
        fs.rmSync(scratch, { recursive: true, force: true });
    });

    const testServer = (): Server =>
        Object.assign(testEntityServer(), {
            getConfig: () =>
                stub<Config>({
                    getPreloadRadius: () => 0,
                    getDifficulty: () => Difficulty.NORMAL,
                    getEntityTrackingInterval: () => 20,
                    getXboxAchievements: () => true
                }),
            getDimensionTravel: () => stub<DimensionTravel>({ touch: async () => {} })
        });

    /** A provider with a stub world behind it, for reading and seeding the record directly. */
    const rawProvider = (): LevelDB => {
        const server = testServer();
        const provider = new LevelDB(scratch, server);
        provider.setWorld(
            stub<World>({
                getName: () => 'fight',
                getSeed: () => 1234n,
                getDimension: () => Dimensions.Overworld,
                getActors: () => [],
                getServer: () => server
            })
        );
        return provider;
    };

    const makeLevel = (server: Server): Level =>
        new Level({
            id: randomUUID(),
            name: 'fight',
            path: scratch,
            server,
            provider: new LevelDB(scratch, server),
            seed: 1234n,
            stems: new Map([
                [OVERWORLD_STEM_ID, TEST_OVERWORLD_STEM],
                [END.id, { type: END.id, generator: { type: TEST_GENERATOR_KIND, settings: undefined } }]
            ]),
            dimensionTypes: new Map([
                [Dimensions.Overworld.id, Dimensions.Overworld.java],
                [END.id, END.java]
            ]),
            factories: new GeneratorFactories([
                { kind: TEST_GENERATOR_KIND, build: () => ({ generateChunk: async (x, z) => endChunk(x, z) }) }
            ]),
            worldgen: () => {
                throw new Error('this level never reads the Java registries');
            }
        });

    const savedFight = (): DragonFightState => ({
        dragonKilled: true,
        previouslyKilled: true,
        needsStateScanning: false,
        dragonUniqueId: '9f4a1c2e-3b5d-4e6f-8a7b-0c1d2e3f4a5b',
        exitPortalLocation: { x: 0, y: FLOOR_Y, z: 0 },
        gateways: [17, 3, 0],
        respawnTime: 0,
        respawnCrystalIds: []
    });

    it('restores the saved fight into the End world and writes it back on save', async () => {
        const seeded = rawProvider();
        await seeded.enable();
        await seeded.writeWorldData({ dragonFight: savedFight() });
        await seeded.disable();

        const level = makeLevel(testServer());
        level.setSpawn(new Vector3(0, FLOOR_Y + 1, 0));
        await level.enable();
        try {
            const world = await level.world(END.id);

            // The world's own tick creates and drives the fight; nothing asked for it yet.
            expect(world.dragonFightSaveState()).toBeUndefined();
            await level.update(1);
            expect(world.dragonFightSaveState()).toEqual(savedFight());
            expect(world.getDragonFight()?.state()).toEqual(savedFight());

            await level.saveLevelData();
        } finally {
            await level.disable();
        }

        const reopened = rawProvider();
        await reopened.enable();
        expect((await reopened.readWorldData())?.dragonFight).toEqual(savedFight());
        await reopened.disable();
    });

    it('creates no fight for a dimension without one and keeps the stored record on save', async () => {
        const seeded = rawProvider();
        await seeded.enable();
        await seeded.writeWorldData({ dragonFight: savedFight() });
        await seeded.disable();

        const level = makeLevel(testServer());
        level.setSpawn(new Vector3(0, FLOOR_Y + 1, 0));
        await level.enable();
        try {
            const overworld = await level.world(Dimensions.Overworld.id);
            expect(overworld.getDragonFight()).toBeUndefined();

            await level.saveLevelData();
        } finally {
            await level.disable();
        }

        const reopened = rawProvider();
        await reopened.enable();
        expect((await reopened.readWorldData())?.dragonFight).toEqual(savedFight());
        await reopened.disable();
    });
});
