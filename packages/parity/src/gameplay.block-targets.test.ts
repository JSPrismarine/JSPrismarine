import { BlockRuntimeIds } from '@jsprismarine/prismarine/block/state/BlockRuntimeIds';
import type { Config } from '@jsprismarine/prismarine/config/Config';
import { blockTargetRejection } from '@jsprismarine/prismarine/input/handlers/BlockTarget';
import { blockScreenStillValid } from '@jsprismarine/prismarine/inventory/containerStore';
import DamageAnvilHandler from '@jsprismarine/prismarine/input/handlers/DamageAnvilHandler';
import type { SessionContext } from '@jsprismarine/prismarine/player/context/HandlerContext';
import UseLabTableHandler from '@jsprismarine/prismarine/input/handlers/UseLabTableHandler';
import TurnLecternPageHandler from '@jsprismarine/prismarine/input/handlers/TurnLecternPageHandler';
import EditStructureBlockHandler from '@jsprismarine/prismarine/input/handlers/EditStructureBlockHandler';
import UseStructureBlockHandler from '@jsprismarine/prismarine/input/handlers/UseStructureBlockHandler';
import type PlayerSession from '@jsprismarine/prismarine/player/PlayerSession';
import type { Server } from '@jsprismarine/prismarine';
import { inertEntityRuntime } from '@jsprismarine/prismarine/testing/entityServer';
import { sessionContext } from '@jsprismarine/prismarine/testing/handlerContext.test.helper';
import { TEST_OVERWORLD_STEM, fakeLevel } from '@jsprismarine/prismarine/testing/level';
import { STEVE } from '@jsprismarine/prismarine/testing/sessionIdentity.test.helper';
import { stub, stubOf } from '@jsprismarine/prismarine/testing/stub.test.helper';
import Chunk from '@jsprismarine/prismarine/world/chunk/Chunk';
import { Dimensions } from '@jsprismarine/prismarine/world/DimensionType';
import type { Generator } from '@jsprismarine/prismarine/world/Generator';
import BaseProvider from '@jsprismarine/prismarine/world/providers/BaseProvider';
import BlockPosition from '@jsprismarine/prismarine/world/BlockPosition';
import { Position } from '@jsprismarine/prismarine/world/Position';
import { World } from '@jsprismarine/prismarine/world/World';
import { Gametype } from '@jsprismarine/minecraft';
import { expect, it } from 'vitest';

import { FAMILIES } from './families.ts';
import { numericConstants, pinnedJavaClass } from './javaClassFile.ts';
import type { JavaMethod } from './javaClassFile.ts';
import { describeFamily } from './measure.ts';
import { REFERENCES } from './references.ts';
import { serverContent } from './serverStack.ts';
import { reportParityCases } from './trackerCases.ts';

/**
 * The `gameplay.block-targets` row: what the server does with a block position a client's packet
 * names, against what Java's packet listener does with one.
 *
 * Java 26.3's `ServerGamePacketListenerImpl.handlePickItemFromBlock` checks that the position is
 * within the player's reach, then that its chunk is loaded (`ServerLevel.isLoaded`), and only
 * then reads the block; it returns without a word at the first check that fails, so a packet
 * never loads a chunk. `updateSignText` checks `hasChunkAt` before it reads the block entity.
 * The row reads those calls out of the pinned jar, so a Java version that drops or reorders a
 * check fails it.
 *
 * On the server's side `blockTargetRejection` is where the rule lives, and the five read-lane
 * handlers that name a block go through it, as does the crafter's slot toggle, which writes and so
 * runs in the input lane. The row runs it and each handler against a real
 * `World` with one chunk in memory: a position in reach in a chunk that is not loaded is dropped
 * and no chunk is read from the provider, a position out of reach is dropped before the world is
 * asked, and the same packet aimed at the block in the loaded chunk goes ahead.
 *
 * The reach bound itself is not compared. Java measures from the eyes to the block's box with
 * the player's interaction range, and the server bounds nonsense with the creative reach.
 */

/** Java's packet listener, whose handlers make the checks. */
const LISTENER = 'net/minecraft/server/network/ServerGamePacketListenerImpl';

/** A check a block target goes through, in the names both sides share. */
type Step = 'reach' | 'loaded' | 'read';

/** Which of Java's calls make each check. Every other call is not a block target check. */
const JAVA_STEPS: ReadonlyMap<string, Step> = new Map([
    ['ServerPlayer.isWithinBlockInteractionRange', 'reach'],
    ['ServerLevel.isLoaded', 'loaded'],
    ['ServerLevel.hasChunkAt', 'loaded'],
    ['ServerLevel.getBlockState', 'read'],
    ['ServerLevel.getBlockEntity', 'read']
]);

/** The checks a Java method makes, each at its first call, in order. */
const javaSteps = (methods: readonly JavaMethod[], name: string): Step[] => {
    const method = methods.find((candidate) => candidate.name === name);
    if (method === undefined) throw new Error(`${LISTENER} has no ${name}`);
    const steps: Step[] = [];
    for (const call of method.calls) {
        const step = JAVA_STEPS.get(call);
        if (step !== undefined && !steps.includes(step)) steps.push(step);
    }
    return steps;
};

/** Where the player's eyes are: in the loaded chunk at the origin, a block and a half from its west edge. */
const EYES = Position.fromObject({ x: 1.5, y: 65.62, z: 0.5 });

/** In reach, one block over the border into the chunk west of the loaded one. */
const UNLOADED_IN_REACH = new BlockPosition(-1, 64, 0);

/** Out of reach, in a chunk that is not loaded either. */
const UNLOADED_OUT_OF_REACH = new BlockPosition(70, 64, 0);

/** A position as an intent carries it. */
const plain = (position: BlockPosition) => ({ x: position.getX(), y: position.getY(), z: position.getZ() });

/** Each read-lane handler that names a block, the block it expects and where that block stands. */
const HANDLERS: readonly {
    readonly packet: string;
    readonly block: string;
    readonly at: BlockPosition;
    readonly handle: (position: BlockPosition, context: SessionContext) => void;
}[] = [
    {
        packet: 'AnvilDamagePacket',
        block: 'minecraft:anvil',
        at: new BlockPosition(2, 64, 0),
        handle: (position, context) =>
            new DamageAnvilHandler().handle({ kind: 'damageAnvil', position: plain(position) }, context)
    },
    {
        packet: 'LabTablePacket',
        block: 'minecraft:lab_table',
        at: new BlockPosition(2, 64, 1),
        handle: (position, context) =>
            new UseLabTableHandler().handle(
                { kind: 'useLabTable', position: plain(position), action: 'StartCombine' },
                context
            )
    },
    {
        packet: 'LecternUpdatePacket',
        block: 'minecraft:lectern',
        at: new BlockPosition(2, 64, 2),
        handle: (position, context) =>
            new TurnLecternPageHandler().handle(
                {
                    kind: 'turnLecternPage',
                    position: plain(position),
                    page: 1,
                    totalPages: 3
                },
                context
            )
    },
    {
        packet: 'StructureBlockUpdatePacket',
        block: 'minecraft:structure_block',
        at: new BlockPosition(3, 64, 0),
        handle: (position, context) =>
            new EditStructureBlockHandler().handle(
                { kind: 'editStructureBlock', position: plain(position), structure: 'house' },
                context
            )
    },
    {
        packet: 'StructureTemplateDataRequestPacket',
        block: 'minecraft:structure_block',
        at: new BlockPosition(3, 64, 0),
        handle: (position, context) =>
            new UseStructureBlockHandler().handle(
                {
                    kind: 'useStructureBlock',
                    position: plain(position),
                    structure: 'house',
                    operation: 'QuerySavedStructure'
                },
                context
            )
    }
];

/** What a log recorded, by level. */
interface Logged {
    readonly debug: string[];
    readonly verbose: string[];
}

/** A logger that keeps each line said at debug and verbose level. */
const recordingLogger = (logged: Logged = { debug: [], verbose: [] }) =>
    stub<ReturnType<Server['getLogger']>>({
        info: () => {},
        warn: () => {},
        error: () => {},
        debug: (...message) => void logged.debug.push(message[0] ?? ''),
        verbose: (...message) => void logged.verbose.push(message[0] ?? '')
    });

/**
 * A real world whose provider answers every chunk with an empty Overworld chunk, the one at the
 * origin holding each handler's block, and counts what it was asked for.
 */
const worldWithOneChunk = async () => {
    const reads: string[] = [];
    const server = stub<Server>({
        getLogger: () => recordingLogger(),
        getConfig: () => stub<Config>({ getEntityTrackingInterval: () => 20 }),
        getContent: () => serverContent(),
        getEntityRuntime: () => inertEntityRuntime()
    });
    const provider = stubOf(BaseProvider, {
        readChunk: async (_dimension, x, z) => {
            reads.push(`${x},${z}`);
            const chunk = new Chunk(x, z, new Map(), Dimensions.Overworld);
            if (x !== 0 || z !== 0) return chunk;
            for (const { block, at } of HANDLERS) {
                chunk.setBlockRuntimeId(at.getX(), at.getY(), at.getZ(), BlockRuntimeIds.getByName(block));
            }
            return chunk;
        }
    });
    const world = new World({
        name: 'block-targets',
        path: 'block-targets',
        server,
        level: fakeLevel({ server, provider }),
        stem: TEST_OVERWORLD_STEM,
        generator: stub<Generator>({})
    });
    await world.loadChunk(0, 0);
    reads.length = 0;
    return { world, reads };
};

/**
 * Steve's session in `world`, which records each check `blockTargetRejection` makes: reading the
 * eyes is the reach check, asking for the loaded chunk the chunk check, and reading the block
 * there the read.
 */
const recordingSession = (world: World, steps: Step[] = []) => {
    const recordingWorld = stub<World>({
        getLoadedChunk: (cx, cz) => {
            steps.push('loaded');
            const chunk = world.getLoadedChunk(cx, cz);
            if (chunk === null) return null;
            return stub<Chunk>({
                getBlock: (x, y, z) => {
                    steps.push('read');
                    return chunk.getBlock(x, y, z);
                }
            });
        }
    });
    const session = stub<PlayerSession>({
        identity: STEVE,
        getViewPosition: () => {
            steps.push('reach');
            return EYES;
        },
        getWorld: () => recordingWorld
    });
    return { session, steps };
};

describeFamily(
    FAMILIES.gameplayBlockTargets,
    [REFERENCES.javaServerJar, REFERENCES.bedrockBehaviorPack],
    () => {
        it("checks reach, then that the chunk is loaded, then the block, as Java's packet listener does", async () => {
            const java = pinnedJavaClass(LISTENER);
            const pickBlock = javaSteps(java, 'handlePickItemFromBlock');
            const signUpdate = javaSteps(java, 'updateSignText');

            const { world, reads } = await worldWithOneChunk();
            const target = HANDLERS.find(({ block }) => block === 'minecraft:lectern');
            if (target === undefined) throw new Error('no handler names a lectern');
            const blocks = new Set([target.block]);
            const accepted = recordingSession(world);
            const unloaded = recordingSession(world);
            const outOfReach = recordingSession(world);

            const acceptedRejection = blockTargetRejection(accepted.session, target.at, blocks);
            const unloadedRejection = blockTargetRejection(unloaded.session, UNLOADED_IN_REACH, blocks);
            const outOfReachRejection = blockTargetRejection(outOfReach.session, UNLOADED_OUT_OF_REACH, blocks);

            const orderMatches = accepted.steps.join() === pickBlock.join();
            reportParityCases(FAMILIES.gameplayBlockTargets, import.meta.filename, [
                {
                    id: 'block-target/check-order',
                    title: 'The order of the checks on a block position',
                    context: `Java: ${pickBlock.join(', ')}; server: ${accepted.steps.join(', ')}`,
                    status: orderMatches ? 'passed' : 'failed'
                },
                {
                    id: 'block-target/unloaded-chunk',
                    title: 'A block position in a chunk that is not loaded',
                    context: 'Dropped before the block is read, and the chunk is not loaded',
                    status:
                        unloadedRejection === 'its chunk is not loaded' &&
                        !unloaded.steps.includes('read') &&
                        reads.length === 0
                            ? 'passed'
                            : 'failed'
                }
            ]);

            expect(pickBlock).toEqual(['reach', 'loaded', 'read']);
            expect(signUpdate).toEqual(['loaded', 'read']);

            expect(acceptedRejection).toBeNull();
            expect(accepted.steps).toEqual(pickBlock);
            expect(unloadedRejection).toBe('its chunk is not loaded');
            expect(unloaded.steps).toEqual(['reach', 'loaded']);
            expect(outOfReachRejection).toMatch(/blocks away$/);
            expect(outOfReach.steps).toEqual(['reach']);

            expect(reads).toEqual([]);
            expect(world.getLoadedChunkCount()).toBe(1);
        });

        it('drops each read-lane block packet aimed into an unloaded chunk, and loads nothing', async () => {
            const { world, reads } = await worldWithOneChunk();

            const outcomes = HANDLERS.map(({ packet, at, handle }) => {
                const run = (position: BlockPosition): Logged => {
                    const logged: Logged = { debug: [], verbose: [] };
                    const { session } = recordingSession(world);
                    handle(position, sessionContext(session, { log: recordingLogger(logged) }));
                    return logged;
                };
                return { packet, unloaded: run(UNLOADED_IN_REACH), loaded: run(at) };
            });

            reportParityCases(
                FAMILIES.gameplayBlockTargets,
                import.meta.filename,
                outcomes.map(({ packet, unloaded, loaded }) => ({
                    id: `${packet}/unloaded-chunk`,
                    title: packet,
                    context: 'Dropped when it names a block in a chunk that is not loaded, accepted in a loaded one',
                    status:
                        unloaded.debug.length === 0 &&
                        unloaded.verbose.length === 1 &&
                        unloaded.verbose[0]?.endsWith(': its chunk is not loaded') === true &&
                        loaded.debug.length === 1 &&
                        loaded.verbose.length === 0
                            ? 'passed'
                            : 'failed'
                }))
            );

            for (const { packet, unloaded, loaded } of outcomes) {
                expect({ packet, debug: unloaded.debug, verbose: unloaded.verbose.length }).toEqual({
                    packet,
                    debug: [],
                    verbose: 1
                });
                expect(unloaded.verbose[0]).toMatch(/: its chunk is not loaded$/);
                expect({ packet, debug: loaded.debug.length, verbose: loaded.verbose }).toEqual({
                    packet,
                    debug: 1,
                    verbose: []
                });
            }
            expect(reads).toEqual([]);
            expect(world.getLoadedChunkCount()).toBe(1);
        });
    },
    { tags: ['real-data'] }
);

/** The block a screen is open on in the still-valid rows: a chest whose box runs from x = 0 to 1. */
const SCREEN_BLOCK = new BlockPosition(0, 64, 0);

/** Whether a survival player whose eyes are `distance` blocks east of the chest's box still has its screen. */
const screenStillValidAt = (distance: number): boolean =>
    blockScreenStillValid(
        {
            getPosition: () => Position.fromObject({ x: 1 + distance, y: 64.5, z: 0.5 }),
            getPlayer: () => ({ gamemode: Gametype.SURVIVAL }),
            getWorld: () => ({ loadedBlockAt: () => ({ name: 'minecraft:chest' }) })
        },
        { position: SCREEN_BLOCK, identifier: 'minecraft:chest' }
    );

describeFamily(
    FAMILIES.gameplayBlockTargets,
    [REFERENCES.javaServerJar],
    () => {
        it("keeps a block's screen while the eyes are nearer its box than the interaction range plus Java's buffer", () => {
            const stillValid = pinnedJavaClass('net/minecraft/world/Container').find(
                (method) =>
                    method.name === 'stillValidBlockEntity' &&
                    method.descriptor ===
                        '(Lnet/minecraft/world/level/block/entity/BlockEntity;Lnet/minecraft/world/entity/player/Player;)Z'
            );
            const inRange = pinnedJavaClass('net/minecraft/world/entity/player/Player').find(
                (method) => method.name === 'isWithinBlockInteractionRange'
            );
            // The two-argument form passes its buffer to the three-argument one, which measures
            // from the eyes to the block's box.
            const [buffer] = numericConstants(stillValid);
            const reach = 4.5 + (buffer ?? Number.NaN);
            const java = { inside: true, edge: false };
            const server = { inside: screenStillValidAt(reach - 0.01), edge: screenStillValidAt(reach) };
            const measuresEyesToBox =
                inRange?.calls.includes('Player.getEyePosition') === true &&
                inRange.calls.includes('AABB.distanceToSqr');

            reportParityCases(FAMILIES.gameplayBlockTargets, import.meta.filename, [
                {
                    id: 'container-screen/still-valid-reach',
                    title: 'How far a player may be from a block and keep its screen',
                    context: `Java: eyes to box under the range plus ${String(buffer)}; server: inside ${String(server.inside)}, at the edge ${String(server.edge)}`,
                    status: measuresEyesToBox && JSON.stringify(server) === JSON.stringify(java) ? 'passed' : 'failed'
                }
            ]);

            expect(measuresEyesToBox).toBe(true);
            expect(server).toEqual(java);
        });
    },
    { tags: ['real-data'] }
);
