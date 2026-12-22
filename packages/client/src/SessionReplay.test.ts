// @module-tag integration

// The slow host patches asynchronous APIs, so it loads before any module that keeps one.
import { SlowHost, nextTurn } from './testing/slowHost.test.helper';
import { OfflineAuthProvider } from '@jsprismarine/auth';
import { Logger } from '@jsprismarine/logger';
import { Config } from '@jsprismarine/prismarine/config/Config';
import { Server } from '@jsprismarine/prismarine';
import type { InboundPacketRecord, InboundPacketTrace } from '@jsprismarine/prismarine/network/InboundPacketTrace';
import { InboundPacketTrace as PacketTrace } from '@jsprismarine/prismarine/network/InboundPacketTrace';
import type {
    OutboundPacketRecord,
    OutboundPacketRecorder
} from '@jsprismarine/prismarine/network/OutboundPacketTrace';
import type { ReplayInitialStateManifest } from '@jsprismarine/prismarine/network/ReplayManifest';
import { OutboundPacketTrace } from '@jsprismarine/prismarine/network/OutboundPacketTrace';
import { networkToken, userCacheToken } from '@jsprismarine/prismarine/modules/tokens';
import { entityViewOf } from '@jsprismarine/prismarine/entity/data/actorView';
import type { World } from '@jsprismarine/prismarine/world/World';
import type { ChunkAdmissionRecord } from '@jsprismarine/prismarine/world/ChunkAdmissions';
import LevelDB from '@jsprismarine/prismarine/world/providers/leveldb/LevelDB';
import MoveActorAbsolutePacket from '@jsprismarine/protocol/bedrock/packet/MoveActorAbsolutePacket';
import UpdateAttributesPacket from '@jsprismarine/protocol/bedrock/packet/UpdateAttributesPacket';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    deserializeReplayInitialStateManifest,
    restoreReplayInitialStateSnapshot,
    serializeReplayInitialStateManifest
} from '@jsprismarine/prismarine/network/ReplayManifest';

import { reportProgress } from '../../../.test/reportProgress';
import Client from './Client';
import { playerAuthInput } from './playerAuthInput';
import { LoopbackNetwork } from './testing/loopback.test.helper';

interface Position {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

interface CapturedSession {
    readonly moverStart: Position;
    readonly movement: readonly InboundPacketRecord[];
    /** The tick in which the server applied each movement packet. */
    readonly moveTicks: readonly number[];
    readonly replayRandomTickState: number;
    /** The server's random streams at the same boundary, which startup draws from as well. */
    readonly replayRandomState: unknown;
    readonly initialStateManifest: Buffer;
    readonly inboundPayloadBytes: number;
    readonly inboundSerializedBytes: number;
    /** Every chunk completion the capture admitted, in admission order. */
    readonly admissions: readonly ChunkAdmissionRecord[];
    /** The server tick at which each client had joined, mover first. */
    readonly joinTicks: readonly number[];
}

interface GatedPacketTrace {
    readonly trace: OutboundPacketTrace;
    readonly recorder: OutboundPacketRecorder;
    setEnabled(enabled: boolean): void;
}

interface LiveSession {
    readonly server: Server;
    readonly world: World;
    readonly inbound: InboundPacketTrace;
    readonly outbound: GatedPacketTrace;
    readonly mover: Client;
    readonly observer: Client;
    readonly initialStateManifest?: Buffer;
    /** Every chunk completion this server admitted, in admission order. */
    readonly admissions: readonly ChunkAdmissionRecord[];
    /** The server tick at which each client had joined, mover first. */
    readonly joinTicks: readonly number[];
    /** Waits until the server and both clients have handled everything already sent. */
    settle(): Promise<void>;
    /**
     * Settles, then runs ticks by hand until the server's next tick is `tick`.
     * @param beforeTick - Called before each tick runs, with that tick, to offer it its inputs.
     */
    stepTo(tick: number, beforeTick?: BeforeTick): Promise<void>;
    close(): Promise<void>;
}

/** Work a run does before a tick, with that tick; awaited before the run settles. */
type BeforeTick = (tick: number) => void | Promise<void>;

/** A sealed tick of a world's change log; the change log modules are internal to the server. */
type SealedTick = NonNullable<ReturnType<World['sealChangeTick']>>;
/** An entry that changes state, which a store writes forward. */
type StateEntry = Extract<SealedTick['entries'][number], { readonly kind: 'field' | 'membership' }>;

/** One tick of a replay as it sealed: its change log and the world's digest at that moment. */
interface LoggedTick {
    /** The server tick that sealed it. */
    readonly tick: number;
    readonly sealed: SealedTick;
    readonly digest: string;
}

const SESSION_SEED = '2847';
/**
 * The id of the captured world, which every replay restores. A level autosaves on a tick its id
 * decides, and a new world's id is random, so some runs would sync a save in the middle of the
 * session, which the harness does not wait for. This one saves long after the last tick here.
 */
const LEVEL_ID = '00000000-0000-4000-8000-000000000000';
const REPLAY_START_TICK = 160;
const SAMPLE_LEAD_TICKS = 2;
const SAMPLE_TRAIL_TICKS = 4;
const MOVEMENT_COUNT = 4;
/** Ticks between two movement packets of the capture. */
const MOVEMENT_INTERVAL_TICKS = 4;
/** More ticks than a join can need. A join that takes longer has failed, whatever the host. */
const MAX_JOIN_TICKS = 120;
/**
 * Only a safety net, never a wait: the replay path sets no timer, so a login that gets here has
 * stalled. It is long so that a loaded host fails on the tick bound above, not on this.
 */
const LOGIN_TIMEOUT_MS = 600_000;
/**
 * Chunk streaming leaves when the chunk scheduler's time budget says, which no tick decides,
 * and ADR 0006 keeps it out of the outbound digest.
 */
const CHUNK_STREAM_PACKETS = new Set(['LevelChunkPacket', 'SubChunkPacket', 'NetworkChunkPublisherUpdatePacket']);
/**
 * Chunks every run asks for from outside a tick, as a read-lane handler would, beyond the view
 * distance so none is loaded yet. They are ready together and enter at one input step.
 */
const BACKGROUND_CHUNKS = 6;
/** Ticks after the first movement at which every run places water and asks for those chunks. */
const WATER_TICK = 0;
const CHUNK_REQUEST_TICK = 1;

/** Sessions still open, so a case that fails or times out still releases its world and folder. */
const openSessions = new Set<LiveSession>();
/** World folders not yet removed, including one whose session failed before it was registered. */
const stateRoots = new Set<string>();
const MOVER_ID = '00000000-0000-4000-8000-000000284701';
const OBSERVER_ID = '00000000-0000-4000-8000-000000284702';

const gatedPacketTrace = (): GatedPacketTrace => {
    const trace = new OutboundPacketTrace();
    let enabled = false;
    const recorder: OutboundPacketRecorder = {
        record(packet: OutboundPacketRecord): void {
            if (enabled) trace.record(packet);
        }
    };

    return {
        trace,
        recorder,
        setEnabled(value: boolean): void {
            enabled = value;
        }
    };
};

const seededRandom = (seed: number) => {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
        return state / 0x1_0000_0000;
    };
};

const positionOf = (position: { x: number; y: number; z: number }): Position => ({
    x: position.x,
    y: position.y,
    z: position.z
});

/**
 * A replay's outbound packets: a digest of each tick's packets, and the players' moves apart.
 *
 * A player's moves go out on its own sync interval, counted from the tick it joined, as Java's
 * `ServerEntity.tickCount` counts from the tick tracking started. Two replays whose joins took a
 * different number of ticks send the same moves on ticks a constant shift apart, so the moves are
 * compared in order by {@link playerMovesDivergence} instead of on their exact ticks.
 */
interface ReplayPackets {
    readonly digests: ReadonlyMap<number, string>;
    /** Each player's move as `[tick, digest]`, in the order sent. */
    readonly playerMoves: readonly (readonly [number, string])[];
}

const replayPacketDigestsByTick = (
    trace: OutboundPacketTrace,
    stableRuntimeIds: ReadonlyMap<bigint, bigint>
): ReplayPackets => {
    const playerIds = new Set(stableRuntimeIds.values());
    const normalizedRuntimeIds = new Map(stableRuntimeIds);
    let nextStableRuntimeId = Math.max(...[...normalizedRuntimeIds.values()].map(Number)) + 1;
    const stableRuntimeIdFor = (runtimeId: bigint): bigint => {
        const known = normalizedRuntimeIds.get(runtimeId);
        if (known !== undefined) return known;
        // An actor can leave the world before the trace is hashed. First-seen packet order still
        // gives both fresh sessions the same comparison ID without retaining every actor object.
        const stableRuntimeId = BigInt(nextStableRuntimeId);
        nextStableRuntimeId += 1;
        normalizedRuntimeIds.set(runtimeId, stableRuntimeId);
        return stableRuntimeId;
    };
    const recordsByTick = new Map<number, OutboundPacketRecord[]>();
    const playerMoves: (readonly [number, string])[] = [];
    for (const record of trace.records()) {
        if (CHUNK_STREAM_PACKETS.has(record.packetName)) continue;
        const atTick = recordsByTick.get(record.tick) ?? [];
        atTick.push(record);
        recordsByTick.set(record.tick, atTick);
    }

    const digests = new Map<number, string>();
    for (const [tick, packets] of recordsByTick) {
        // Hashed in each connection's send order. A tick's packets are hashed without their
        // absolute sequence numbers, which a player's move sent on another tick would shift.
        const ordered = packets.sort((left, right) =>
            left.connectionId === right.connectionId
                ? left.sequence - right.sequence
                : left.connectionId - right.connectionId
        );
        const stablePackets: { connectionId: number; protocolVersion: number; packetName: string; payload: string }[] =
            [];
        for (const record of ordered) {
            let payload: Uint8Array = Buffer.from(record.payload);
            if (record.packetName === 'MoveActorAbsolutePacket') {
                // New servers in one process allocate different runtime ids. Keep the
                // packet bytes in the digest while mapping ids by the logged-in player.
                const packet = new MoveActorAbsolutePacket(Buffer.from(payload));
                packet.codecProtocol = record.protocolVersion;
                packet.decode();
                packet.runtimeEntityId = stableRuntimeIdFor(packet.runtimeEntityId);
                payload = packet.encodeTransient();
                if (playerIds.has(packet.runtimeEntityId)) {
                    const move = `${record.connectionId} ${Buffer.from(payload).toString('base64')}`;
                    playerMoves.push([tick, createHash('sha256').update(move).digest('hex')]);
                    continue;
                }
            } else if (record.packetName === 'UpdateAttributesPacket') {
                const packet = new UpdateAttributesPacket(Buffer.from(payload));
                packet.codecProtocol = record.protocolVersion;
                packet.decode();
                packet.runtimeEntityId = stableRuntimeIdFor(packet.runtimeEntityId);
                payload = packet.encodeTransient();
            }
            stablePackets.push({
                connectionId: record.connectionId,
                protocolVersion: record.protocolVersion,
                packetName: record.packetName,
                payload: Buffer.from(payload).toString('base64')
            });
        }
        if (stablePackets.length > 0) {
            digests.set(tick, createHash('sha256').update(JSON.stringify(stablePackets)).digest('hex'));
        }
    }
    return { digests, playerMoves };
};

/** Estimates serialized outbound trace size; OutboundPacketTrace does not define a storage format. */
const outboundJsonRecordBytes = (records: readonly OutboundPacketRecord[]): number =>
    Buffer.byteLength(
        JSON.stringify(
            records.map((record) => ({
                connectionId: record.connectionId,
                sequence: record.sequence,
                tick: record.tick,
                protocolVersion: record.protocolVersion,
                packetName: record.packetName,
                payload: Buffer.from(record.payload).toString('base64')
            }))
        )
    );

const openSession = async (
    moverAuth: OfflineAuthProvider,
    observerAuth: OfflineAuthProvider,
    options: {
        readonly serializableRandom?: boolean;
        readonly recordPackets?: boolean;
        readonly captureInitialState?: boolean;
        readonly initialState?: ReplayInitialStateManifest;
        /** The most chunk completions one input step admits while no trace decides. */
        readonly chunkAdmissionBudget?: number;
        /** A wall clock 3 ms later on every read while the clients join. */
        readonly jumpingJoinClock?: boolean;
    } = {}
): Promise<LiveSession> => {
    // A folder of its own for each run, so a run beside it in another worktree, or a case that
    // failed before it, never shares a LevelDB lock with it.
    const stateRoot = mkdtempSync(path.join(tmpdir(), 'jsprismarine-session-replay-'));
    stateRoots.add(stateRoot);
    vi.stubEnv('JSP_DIR', stateRoot);
    writeFileSync(
        path.join(stateRoot, 'config.json'),
        JSON.stringify({
            'online-mode': false,
            'java-enabled': false,
            'preload-radius': 0,
            'view-distance': 1,
            'max-players': 2,
            // The harness steps every tick by hand, and generation stays on this thread so a
            // chunk load is I/O the harness can wait for rather than another process's timing.
            'enable-ticking': false,
            'chunk-workers': 0,
            // Chunk streaming stops on a time budget, so a slow tick would start fewer deliveries
            // and a join would take more ticks on a loaded host. With no time limit the counts
            // decide alone: the delivery depth and what each player has queued.
            'chunk-send-budget-ms': Number.MAX_SAFE_INTEGER,
            'enable-query': false,
            worlds: { world: { preset: 'minecraft:flat', provider: 'LevelDB', seed: SESSION_SEED } }
        })
    );

    const network = new LoopbackNetwork();
    const inbound = new PacketTrace();
    const outbound = gatedPacketTrace();
    const server = new Server({
        logger: new Logger('error'),
        config: new Config(),
        headless: true,
        transport: network.transport,
        ...(options.chunkAdmissionBudget === undefined ? {} : { chunkAdmissionBudget: options.chunkAdmissionBudget }),
        ...(options.recordPackets === false
            ? {}
            : { inboundPacketRecorder: inbound, outboundPacketRecorder: outbound.recorder })
    });
    if (!options.serializableRandom) server.setRandom(seededRandom(Number(SESSION_SEED)));
    const admissions: ChunkAdmissionRecord[] = [];
    server.getChunkCompletionQueue().admissions.setRecorder({ record: (record) => void admissions.push(record) });

    const client = (auth: OfflineAuthProvider): Client =>
        new Client({
            host: '127.0.0.1',
            transport: network.client(),
            auth,
            logger: new Logger('error'),
            loginTimeoutMs: LOGIN_TIMEOUT_MS
        });
    const mover = client(moverAuth);
    const observer = client(observerAuth);
    const clients = [mover, observer];
    let world: World | undefined;

    const connections = () => network.connectionIds().flatMap((id) => server.getSessionManager().get(id) ?? []);
    const quiet = (): boolean =>
        server.getKernel().get(networkToken).isInboundSettled() &&
        clients.every((each) => each.getSession().isIdle()) &&
        connections().every((connection) => connection.isOutboundSettled()) &&
        server.getChunkScheduler().isIdle() &&
        (world?.getPendingChunkLoadCount() ?? 0) === 0;
    // A fixed point, not a delay: every frame each side sent has been handled, every packet the
    // server sent has been framed, and no chunk load is still reading or generating. Only then
    // may the next tick run, so a tick sees the same state on a fast host as on a loaded one.
    const settle = async (): Promise<void> => {
        for (;;) {
            await Promise.all(clients.map((each) => each.getSession().settled()));
            await server.getChunkScheduler().settled();
            await Promise.all(connections().map((connection) => connection.settleOutbound()));
            // A join writes the user cache in the background, and its file I/O is work a tick
            // would otherwise run ahead of.
            await server.getKernel().get(userCacheToken).flush();
            if (!quiet()) {
                // Whatever is left waits on I/O, so let the event loop turn rather than spin.
                await nextTurn();
                continue;
            }
            // The outbound flush runs from `setImmediate`, and I/O lands between turns of the
            // event loop, so the state is only quiet if it still is after one more turn.
            await nextTurn();
            if (quiet()) return;
        }
    };
    const stepTo = async (tick: number, beforeTick?: BeforeTick): Promise<void> => {
        await settle();
        while (server.getTick() < tick) {
            if (beforeTick !== undefined) {
                await beforeTick(server.getTick());
                // Decoded and held before the tick runs, so its input step finds them.
                await settle();
            }
            // On a slow host, anything still held is work this tick would run ahead of.
            const held = SlowHost.held();
            if (held.length > 0) {
                throw new Error(
                    `Tick ${server.getTick()} would run ahead of work the harness does not wait for: ${held
                        .map((work) => `${work.api} from ${work.origin}`)
                        .join('; ')}`
                );
            }
            await server.advanceTick();
            await settle();
        }
    };
    /** Steps ticks until the client has joined; a join needs chunks, and chunks are sent in ticks. */
    const join = async (each: Client): Promise<void> => {
        let joined = false;
        const seen: string[] = [];
        const onPacket = (packet: { name: string }): void => void seen.push(packet.name);
        each.getSession().on('packet', onPacket);
        const connecting = each.connect().finally(() => {
            joined = true;
        });
        // Read below, after the loop; this keeps an early failure from going unhandled meanwhile.
        connecting.catch(() => {});
        for (let ticks = 0; !joined; ticks++) {
            if (ticks > MAX_JOIN_TICKS)
                throw new Error(
                    `A client did not join within ${MAX_JOIN_TICKS} ticks; the last packets it got: ${seen.slice(-5).join(', ')}`
                );
            await settle();
            if (!joined) await stepTo(server.getTick() + 1);
        }
        each.getSession().off('packet', onPacket);
        await connecting;
    };

    let closed = false;
    const close = async (): Promise<void> => {
        if (closed) return;
        closed = true;
        openSessions.delete(live);
        try {
            mover.disconnect();
            observer.disconnect();
            await server.shutdown({ stayAlive: true });
        } finally {
            rmSync(stateRoot, { recursive: true, force: true });
            stateRoots.delete(stateRoot);
        }
    };
    const joinTicks: number[] = [];
    const live: LiveSession = {
        server,
        get world(): World {
            if (world === undefined) throw new Error('The default world did not load');
            return world;
        },
        inbound,
        outbound,
        admissions,
        joinTicks,
        mover,
        observer,
        settle,
        stepTo,
        close
    };
    openSessions.add(live);

    const provider = new LevelDB(path.join(stateRoot, 'worlds', 'world'), server);
    if (options.initialState === undefined) {
        provider.setLevel({ name: 'world', seed: BigInt(SESSION_SEED) });
        await provider.enable();
        await provider.writeWorldData({ levelId: LEVEL_ID });
        await provider.disable();
    } else await restoreReplayInitialStateSnapshot(provider, options.initialState);
    await server.bootstrap('127.0.0.1', 0);
    // On from here, as the ticker turns it on when its loop starts: a chunk that becomes ready
    // between two stepped ticks waits for the next one's input step. The bootstrap before it
    // has no tick to wait for.
    server.getChunkCompletionQueue().activate();
    if (options.serializableRandom) {
        const randomState = server.getReplayRandomState();
        server.restoreReplayRandomState({
            ...randomState,
            server: { ...randomState.server, state: Number(SESSION_SEED) }
        });
    }
    world = server.getWorldManager().getWorldByName('world') ?? undefined;
    if (world === undefined) throw new Error('The default world did not load');
    expect(world.getLevel().id).toBe(LEVEL_ID);
    // This flat fixture is a slime-spawn biome; disable natural spawning before clients join
    // so the digest compares the scripted session rather than unrelated mob spawn timing.
    world.getGameRuleManager().setGameRule('doMobSpawning', false, true);
    const initialStateManifest = options.captureInitialState
        ? serializeReplayInitialStateManifest(await world.getLevel().captureReplayInitialState())
        : undefined;
    if (options.initialState !== undefined) {
        const level = world.getLevel();
        level.setTicks(options.initialState.level.tick);
        level.getWeather().restore(options.initialState.level.weather);
        level.restoreReplayRandomState(options.initialState);
    }
    let now = Date.now();
    const clock = options.jumpingJoinClock ? vi.spyOn(Date, 'now').mockImplementation(() => (now += 3)) : undefined;
    try {
        for (const each of [mover, observer]) {
            await join(each);
            joinTicks.push(server.getTick());
        }
    } finally {
        clock?.mockRestore();
    }

    return initialStateManifest === undefined ? live : { ...live, initialStateManifest };
};

/**
 * What every run does around the captured inputs, at the same ticks after the first movement:
 * water placed in the air near the mover, which flows through block updates and scheduled
 * fluid ticks, and chunks asked for from outside a tick, which enter through the input step.
 *
 * @param firstInputTick - The tick that applies the first movement in this run.
 * @returns The work to run before each tick, and the chunk requests it started.
 */
const scriptedWork = (
    live: LiveSession,
    start: Position,
    firstInputTick: number
): { readonly beforeTick: BeforeTick; readonly requests: Promise<unknown>[] } => {
    const requests: Promise<unknown>[] = [];
    const beforeTick = async (tick: number): Promise<void> => {
        if (tick === firstInputTick + WATER_TICK) {
            await live.world.setBlockByName(
                Math.floor(start.x) + 2,
                Math.floor(start.y) + 1,
                Math.floor(start.z) + 2,
                'minecraft:water'
            );
        }
        if (tick === firstInputTick + CHUNK_REQUEST_TICK) {
            const chunkX = Math.floor(start.x) >> 4;
            const chunkZ = Math.floor(start.z) >> 4;
            for (let index = 0; index < BACKGROUND_CHUNKS; index += 1) {
                requests.push(live.world.getChunk(chunkX + 8 + index, chunkZ, { urgency: 'idle' }));
            }
        }
    };
    return { beforeTick, requests };
};

const captureSession = async (
    moverAuth: OfflineAuthProvider,
    observerAuth: OfflineAuthProvider
): Promise<CapturedSession> => {
    const live = await openSession(moverAuth, observerAuth, {
        captureInitialState: true,
        serializableRandom: true
    });
    const randomTickStateByTick = new Map<number, number>();
    const randomStateByTick = new Map<number, unknown>();
    const recordRandomTickState = (event: { getTick(): number }): void => {
        randomTickStateByTick.set(event.getTick(), live.world.getSystems().getRandomTickState());
        randomStateByTick.set(event.getTick(), live.server.getReplayRandomState());
    };
    const moveTicks: number[] = [];
    const recordMoveTick = (): void => void moveTicks.push(live.server.getTick());
    try {
        const initialStateManifest = live.initialStateManifest;
        if (initialStateManifest === undefined) throw new Error('Replay initial-state manifest was not captured');
        const startGame = live.mover.getStartGame();
        if (startGame === null) throw new Error('Mover did not receive StartGame');
        const moverStart = positionOf(startGame.position);
        const firstSendTick = live.server.getTick() + 4;
        // The first movement is sent before tick `firstSendTick` and applied in its input step.
        const scripted = scriptedWork(live, moverStart, firstSendTick);
        live.server.on('tick', recordRandomTickState);
        live.server.on('playerMove', recordMoveTick);
        for (let index = 0; index < MOVEMENT_COUNT; index += 1) {
            await live.stepTo(firstSendTick + index * MOVEMENT_INTERVAL_TICKS, scripted.beforeTick);
            await live.mover.getSession().send(
                playerAuthInput(
                    {
                        position: { x: moverStart.x + (index + 1) * 0.25, y: moverStart.y, z: moverStart.z },
                        pitch: 0,
                        yaw: 0,
                        headYaw: 0
                    },
                    { tick: BigInt(index + 1) }
                )
            );
            await live.settle();
        }
        // The last packet is held for the next tick's input step, and the replay samples the
        // ticks after it, so run through the whole sample.
        await live.stepTo(live.server.getTick() + SAMPLE_TRAIL_TICKS + 1, scripted.beforeTick);
        await Promise.all(scripted.requests);

        const movement = live.inbound.records().filter((record) => record.packetName === 'PlayerAuthInputPacket');
        if (movement.length !== MOVEMENT_COUNT) {
            throw new Error(`Captured ${movement.length} movement packets, expected ${MOVEMENT_COUNT}`);
        }
        const firstMovement = movement[0];
        if (firstMovement === undefined) throw new Error('The captured movement segment is empty');
        const replayRandomTickState = randomTickStateByTick.get(firstMovement.tick - SAMPLE_LEAD_TICKS);
        const replayRandomState = randomStateByTick.get(firstMovement.tick - SAMPLE_LEAD_TICKS);
        if (replayRandomTickState === undefined || replayRandomState === undefined) {
            throw new Error(`No random tick state was recorded at tick ${firstMovement.tick - SAMPLE_LEAD_TICKS}`);
        }

        return {
            moverStart,
            movement,
            moveTicks,
            replayRandomTickState,
            replayRandomState,
            initialStateManifest,
            inboundPayloadBytes: live.inbound.getPayloadBytes(),
            inboundSerializedBytes: live.inbound.serialize().byteLength,
            admissions: [...live.admissions],
            joinTicks: live.joinTicks
        };
    } finally {
        live.server.removeListener('tick', recordRandomTickState);
        live.server.removeListener('playerMove', recordMoveTick);
        await live.close();
    }
};

const replaySession = async (
    moverAuth: OfflineAuthProvider,
    observerAuth: OfflineAuthProvider,
    captured: CapturedSession,
    options: {
        readonly measureCosts?: boolean;
        readonly instrumented?: boolean;
        readonly serializableRandom?: boolean;
        /** The replay's own admission budget, which its trace overrides from the sample on. */
        readonly chunkAdmissionBudget?: number;
        /** A clock a second slower on every read, from the first sampled tick on. */
        readonly jumpingClock?: boolean;
        /** A wall clock 3 ms later on every read while the clients join. */
        readonly jumpingJoinClock?: boolean;
        /** Runs on a {@link SlowHost}, where every asynchronous completion lands late. */
        readonly slowHost?: boolean;
    } = {}
) => {
    const measureCosts = options.measureCosts ?? false;
    const instrumented = options.instrumented ?? true;
    const initialState = deserializeReplayInitialStateManifest(captured.initialStateManifest);
    const heldBefore = SlowHost.heldCount;
    if (options.slowHost) SlowHost.start();
    try {
        return await replayOn(
            await openSession(moverAuth, observerAuth, {
                serializableRandom: options.serializableRandom,
                recordPackets: !measureCosts || instrumented,
                initialState,
                jumpingJoinClock: options.jumpingJoinClock,
                ...(options.chunkAdmissionBudget === undefined
                    ? {}
                    : { chunkAdmissionBudget: options.chunkAdmissionBudget })
            }),
            captured,
            { ...options, measureCosts, instrumented },
            heldBefore
        );
    } finally {
        SlowHost.stop();
    }
};

const replayOn = async (
    live: LiveSession,
    captured: CapturedSession,
    options: Parameters<typeof replaySession>[3] & { readonly measureCosts: boolean; readonly instrumented: boolean },
    heldBefore: number
) => {
    const { measureCosts, instrumented } = options;
    try {
        const startGame = live.mover.getStartGame();
        if (startGame === null) throw new Error('Replay mover did not receive StartGame');
        expect(positionOf(startGame.position)).toEqual(captured.moverStart);
        const observerStartGame = live.observer.getStartGame();
        if (observerStartGame === null) throw new Error('Replay observer did not receive StartGame');
        const stableRuntimeIds = new Map<bigint, bigint>([
            [startGame.runtimeEntityId, 1n],
            [observerStartGame.runtimeEntityId, 2n]
        ]);

        // The baseline installs no recorder. The mover still gets the source id because it logs in
        // first and the dispatcher assigns connection ids in admission order.
        const moverConnectionId = instrumented
            ? live.inbound.records().find((record) => record.sequence === 0)?.connectionId
            : captured.movement[0]?.connectionId;
        if (moverConnectionId === undefined) throw new Error('Replay session has no mover connection id');
        const mover = live.world.getViewers().find((session) => session.getName() === 'ReplayMover');
        if (mover === undefined) throw new Error('Replay mover is missing from the world');
        let moveEvents = 0;
        const moveTicks: number[] = [];
        const onMove = (): void => {
            moveEvents += 1;
            moveTicks.push(live.server.getTick());
        };
        live.server.on('playerMove', onMove);

        // The trace starts at the first movement, so replay logs in normally before feeding the
        // captured play-phase segment. Re-number it because replay counters begin at the live session.
        // An input names no runtime id, so its recorded payload replays as it was captured.
        const records = captured.movement.map((record, index) => ({
            ...record,
            connectionId: moverConnectionId,
            order: index,
            sequence: index
        }));
        const firstRecord = records[0];
        if (firstRecord === undefined) throw new Error('The captured movement segment is empty');
        const tickOffset = REPLAY_START_TICK - firstRecord.tick;
        const recordsByTick = new Map<number, InboundPacketRecord[]>();
        for (const record of records) {
            const tick = record.tick + tickOffset;
            const atTick = recordsByTick.get(tick) ?? [];
            atTick.push(record);
            recordsByTick.set(tick, atTick);
        }

        const lastReplayTick = Math.max(...recordsByTick.keys());
        const sampleStart = REPLAY_START_TICK - SAMPLE_LEAD_TICKS;
        const sampleEnd = lastReplayTick + SAMPLE_TRAIL_TICKS;
        // From the sample on, the capture's trace decides which chunks each input step admits,
        // whatever this run's own budget or clock would choose.
        const admissionQueue = live.server.getChunkCompletionQueue().admissions;
        admissionQueue.replay({ records: captured.admissions, tickOffset, fromTick: sampleStart });
        const scripted = scriptedWork(live, captured.moverStart, REPLAY_START_TICK);
        const worldDigests = new Map<number, string>();
        const replayErrors: string[] = [];
        let measurementStart: { readonly wallMs: number; readonly cpu: NodeJS.CpuUsage } | undefined;
        let measurementEnd: { readonly wallMs: number; readonly cpu: NodeJS.CpuUsage } | undefined;
        let worldDigestWallMs = 0;
        let worldDigestCpuMs = 0;
        let checkpoint:
            | {
                  readonly wallMs: number;
                  readonly cpuMs: number;
                  readonly serializedBytes: number;
              }
            | undefined;
        if (measureCosts && instrumented) {
            // Capture and serialization measure the provider snapshot copy alongside the loaded-state digests.
            const level = live.world.getLevel();
            const wallStarted = performance.now();
            const cpuStarted = process.cpuUsage();
            const manifest = await level.captureReplayInitialState();
            const serializedManifest = serializeReplayInitialStateManifest(manifest);
            level.restoreReplayRandomState(deserializeReplayInitialStateManifest(serializedManifest));
            const cpu = process.cpuUsage(cpuStarted);
            checkpoint = {
                wallMs: performance.now() - wallStarted,
                cpuMs: (cpu.user + cpu.system) / 1000,
                serializedBytes: serializedManifest.byteLength
            };
        }
        const networking = live.server.getKernel().get(networkToken);
        if (networking.replayInboundRecord === undefined) {
            throw new Error('The server networking module cannot replay packets');
        }
        // The service method reads its dispatcher through `this`, so retain the receiver.
        const replayInboundRecord = networking.replayInboundRecord.bind(networking);

        // As each sampled tick seals, after the entity replica has read it (the world's sink
        // listens first): every entity's view folded from the log must equal its live one.
        const replicator = live.server.getWorldReplicators().for(live.world);
        const entityViewDivergences: string[] = [];
        let entityViewsCompared = 0;
        const compareEntityViews = (tick: number): void => {
            const { runtime } = live.world.dataEntities();
            for (const entity of runtime.store.values()) {
                entityViewsCompared += 1;
                const folded = replicator.entityView(BigInt(entity.id));
                const shown = entityViewOf(entity, runtime.leashHolderIdOf(entity.id));
                if (isDeepStrictEqual(folded, shown)) continue;
                const parts = Object.keys(shown).filter(
                    (key) =>
                        folded === undefined || !isDeepStrictEqual(Reflect.get(folded, key), Reflect.get(shown, key))
                );
                entityViewDivergences.push(
                    `tick ${tick - REPLAY_START_TICK}: ${entity.identifier} ${entity.id} ${parts.join(', ')} ${JSON.stringify(parts.map((key) => [folded === undefined ? undefined : Reflect.get(folded, key), Reflect.get(shown, key)]))}`
                );
            }
        };

        const onTick = async (event: { getTick(): number }): Promise<void> => {
            const tick = event.getTick();
            if (tick === sampleStart && instrumented) live.outbound.setEnabled(true);
            // Tick events run before world updates, so stop here to exclude the tick after the sample.
            if (measureCosts && instrumented && tick === sampleEnd + 1) live.outbound.setEnabled(false);
            if (measureCosts && tick === sampleStart) {
                measurementStart = { wallMs: performance.now(), cpu: process.cpuUsage() };
            }
            if (tick === sampleStart) {
                // Login and chunk startup are outside the recorded play-phase trace. Restore the
                // captured counter at the segment boundary so their draw counts cannot shift every
                // later Java random-tick position. An unrecorded baseline needs it as much as an
                // instrumented run, or the two would not compare the same simulation. The server's
                // random streams go back too: each chunk's precipitation rolls on the level's
                // random once its light is ready, and a slow host readies the startup chunks later.
                live.world.getSystems().restoreRandomTickState(captured.replayRandomTickState);
                live.server.restoreReplayRandomState(captured.replayRandomState);
            }
            if (tick >= sampleStart && tick <= sampleEnd && instrumented) {
                if (measureCosts) {
                    const digestWallStarted = performance.now();
                    const digestCpuStarted = process.cpuUsage();
                    worldDigests.set(tick - REPLAY_START_TICK, live.world.replayStateDigest());
                    const digestCpu = process.cpuUsage(digestCpuStarted);
                    worldDigestWallMs += performance.now() - digestWallStarted;
                    worldDigestCpuMs += (digestCpu.user + digestCpu.system) / 1000;
                } else {
                    worldDigests.set(tick - REPLAY_START_TICK, live.world.replayStateDigest());
                }
            }

            if (measureCosts && tick === sampleEnd + 1) {
                if (measurementStart === undefined) throw new Error('Replay cost sample did not start');
                measurementEnd = {
                    wallMs: performance.now(),
                    cpu: process.cpuUsage(measurementStart.cpu)
                };
            }
        };

        expect(live.server.getTick()).toBeLessThan(sampleStart);
        if (live.server.getChunkScheduler().pending > 0) {
            throw new Error('Chunks were still streaming when the sample began; the join needs more ticks');
        }
        // Each record is offered before its tick runs, as a live packet arrives before the tick
        // that applies it: a read-lane record runs at once, and an input-lane one in that tick's
        // input step. Not awaited here, because an input settles only once its tick has run.
        const replayed: Promise<void>[] = [];
        let clock: { mockRestore(): void } | undefined;
        const offerInputs = async (tick: number): Promise<void> => {
            if (options.jumpingClock && tick === sampleStart) {
                let now = performance.now();
                clock = vi.spyOn(performance, 'now').mockImplementation(() => (now += 1000));
            }
            for (const record of recordsByTick.get(tick) ?? []) {
                replayed.push(
                    replayInboundRecord(record, tickOffset).catch((error: unknown) => {
                        replayErrors.push(error instanceof Error ? error.message : String(error));
                    })
                );
            }
            await scripted.beforeTick(tick);
        };
        // The world's change log, counted per sampled tick as each tick seals (ADR 0012).
        const changeLogCosts: [number, Parameters<Parameters<World['onChangeTickCost']>[0]>[0]][] = [];
        const stopCounting = live.world.onChangeTickCost((cost) => {
            const tick = live.server.getTick();
            if (tick >= sampleStart && tick <= sampleEnd) changeLogCosts.push([tick - REPLAY_START_TICK, cost]);
        });
        // Each sampled tick as it sealed, from the tick before the sample, with the digest the
        // world had then, for a replay of the log onto a snapshot to reach.
        const loggedTicks: LoggedTick[] = [];
        const stopComparing = live.world.getEntityStore().onSealed((sealed) => {
            const tick = live.server.getTick();
            if (instrumented && tick >= sampleStart && tick <= sampleEnd) compareEntityViews(tick);
            if (instrumented && tick >= sampleStart - 1 && tick <= sampleEnd)
                loggedTicks.push({ tick, sealed, digest: live.world.replayStateDigest() });
        });
        live.server.on('tick', onTick);
        try {
            // Through the last sampled tick, and for a cost run through the tick after it, whose
            // start ends the measurement.
            await live.stepTo(measureCosts ? sampleEnd + 2 : sampleEnd + 1, offerInputs);
            await Promise.all(replayed);
            await Promise.all(scripted.requests);
        } finally {
            stopCounting();
            stopComparing();
            clock?.mockRestore();
            live.server.removeListener('tick', onTick);
            live.server.removeListener('playerMove', onMove);
            live.outbound.setEnabled(false);
        }
        const admissionDivergences = admissionQueue.snapshot().divergences;
        const sampledAdmissions = admissionsIn(live.admissions, sampleStart, sampleEnd, -REPLAY_START_TICK);
        const tickElapsedMs = live.server
            .getTickRecorder()
            .between(sampleStart, sampleEnd + 1)
            .map((sample) => sample.elapsedMs);
        if (replayErrors.length > 0) throw new Error(`Replay rejected packets: ${replayErrors.join('; ')}`);

        const worldSeries = instrumented
            ? Array.from({ length: sampleEnd - sampleStart + 1 }, (_unused, index) => {
                  const tick = sampleStart + index;
                  const digest = worldDigests.get(tick - REPLAY_START_TICK);
                  if (digest === undefined) throw new Error(`No world digest was captured at tick ${tick}`);
                  return [tick - REPLAY_START_TICK, digest] as const;
              })
            : [];
        let outboundDigestWallMs = 0;
        let outboundDigestCpuMs = 0;
        let outbound: ReplayPackets = { digests: new Map(), playerMoves: [] };
        if (instrumented && measureCosts) {
            const outboundDigestWallStarted = performance.now();
            const outboundDigestCpuStarted = process.cpuUsage();
            outbound = replayPacketDigestsByTick(live.outbound.trace, stableRuntimeIds);
            const outboundDigestCpu = process.cpuUsage(outboundDigestCpuStarted);
            outboundDigestWallMs = performance.now() - outboundDigestWallStarted;
            outboundDigestCpuMs = (outboundDigestCpu.user + outboundDigestCpu.system) / 1000;
        } else if (instrumented) {
            outbound = replayPacketDigestsByTick(live.outbound.trace, stableRuntimeIds);
        }
        const packetSeries = instrumented
            ? Array.from({ length: sampleEnd - sampleStart + 1 }, (_unused, index) => {
                  const tick = sampleStart + index;
                  return [tick - REPLAY_START_TICK, outbound.digests.get(tick) ?? null] as const;
              })
            : [];
        const sampled = (tick: number): boolean => tick >= sampleStart && tick <= sampleEnd;
        const playerMoves = outbound.playerMoves
            .filter(([tick]) => sampled(tick))
            .map(([tick, digest]) => [tick - REPLAY_START_TICK, digest] as const);
        const finalPosition = mover.getPosition();
        const finalWorldDigest = measureCosts ? live.world.replayStateDigest() : undefined;
        const outboundRecords = live.outbound.trace.records();
        const outboundJsonBytes = measureCosts ? outboundJsonRecordBytes(outboundRecords) : 0;
        if (measureCosts && measurementStart === undefined) throw new Error('Replay cost sample did not start');
        if (measureCosts && measurementEnd === undefined) throw new Error('Replay cost sample did not end');
        const sampleTicks = sampleEnd + 1 - sampleStart;
        const tickCpuMs =
            measurementEnd?.cpu === undefined ? 0 : (measurementEnd.cpu.user + measurementEnd.cpu.system) / 1000;
        const tickWallMs =
            measurementStart === undefined || measurementEnd === undefined
                ? 0
                : measurementEnd.wallMs - measurementStart.wallMs;

        return {
            worldSeries,
            packetSeries,
            playerMoves,
            changeLogCosts,
            // What replication keeps of the world's block entities, read from the log (ADR 0016).
            blockReplica: live.server.getWorldReplicators().for(live.world).blockReplicaCounts(),
            entityReplica: live.server.getWorldReplicators().for(live.world).entityReplicaCounts(),
            entityReplication: live.server.getWorldReplicators().for(live.world).entityReplicationCounts(),
            entityViewDivergences,
            entityViewsCompared,
            loggedTicks,
            sampleStart,
            runtimeIds: { mover: startGame.runtimeEntityId, observer: observerStartGame.runtimeEntityId },
            sampledAdmissions,
            admissionDivergences,
            capturedAdmissions: admissionsIn(
                captured.admissions,
                sampleStart - tickOffset,
                sampleEnd - tickOffset,
                tickOffset - REPLAY_START_TICK
            ),
            tickElapsedMs,
            joinTicks: live.joinTicks,
            heldCompletions: SlowHost.heldCount - heldBefore,
            moveEvents,
            moveTickOffsets: moveTicks.map((tick) => tick - REPLAY_START_TICK),
            finalWorldDigest,
            finalMoverPosition: {
                x: finalPosition.getX(),
                y: finalPosition.getY(),
                z: finalPosition.getZ()
            },
            ...(measureCosts
                ? {
                      measurements: {
                          sampleTicks,
                          tickCpuMs,
                          tickWallMs,
                          worldDigestCalls: worldSeries.length,
                          worldDigestWallMs,
                          worldDigestCpuMs,
                          outboundDigestTicks: outbound.digests.size,
                          outboundDigestWallMs,
                          outboundDigestCpuMs,
                          checkpoint,
                          storage: {
                              inputTracePayloadBytes: captured.inboundPayloadBytes,
                              inputTraceSerializedBytes: captured.inboundSerializedBytes,
                              replayTracePayloadBytes: live.inbound.getPayloadBytes(),
                              replayTraceSerializedBytes: live.inbound.serialize().byteLength,
                              outboundPayloadBytes: live.outbound.trace.getPayloadBytes(),
                              outboundJsonRecordBytes: outboundJsonBytes,
                              manifestBytes: captured.initialStateManifest.byteLength,
                              estimatedArtifactBytes:
                                  captured.inboundSerializedBytes +
                                  outboundJsonBytes +
                                  captured.initialStateManifest.byteLength
                          }
                      }
                  }
                : {})
        };
    } finally {
        await live.close();
    }
};

/**
 * Builds a world at the tick before the sample, as a replay reaches it, and then runs no tick:
 * it writes each sampled tick of `logged` onto that snapshot and compares the digest after each
 * with the one the replay had as the tick sealed (ADR 0012). The digest is taken with the sealed
 * tick's header, which holds what no entry carries.
 *
 * A chunk entry names a chunk without its content, which arrived as an input, so the snapshot
 * takes the same input: it asks for the chunk and admits it when the entry comes. A chunk that
 * left needs nothing but its position.
 */
const replayLogOnSnapshot = async (
    moverAuth: OfflineAuthProvider,
    observerAuth: OfflineAuthProvider,
    captured: CapturedSession,
    logged: {
        readonly loggedTicks: readonly LoggedTick[];
        readonly sampleStart: number;
        readonly runtimeIds: { readonly mover: bigint; readonly observer: bigint };
    }
) => {
    const live = await openSession(moverAuth, observerAuth, {
        initialState: deserializeReplayInitialStateManifest(captured.initialStateManifest)
    });
    try {
        const mover = live.mover.getStartGame();
        const observer = live.observer.getStartGame();
        if (mover === null || observer === null) throw new Error('A snapshot client did not receive StartGame');
        // Runtime ids are process-local, so an entry names the replay's entity and the snapshot
        // holds the same one under its own id.
        const ids = new Map([
            [logged.runtimeIds.mover, mover.runtimeEntityId],
            [logged.runtimeIds.observer, observer.runtimeEntityId]
        ]);
        const idOf = (entity: bigint): bigint => {
            const id = ids.get(entity);
            if (id === undefined) throw new Error(`The snapshot holds no entity for runtime id ${entity}`);
            return id;
        };
        const remapped = (entry: StateEntry): StateEntry => {
            if (entry.kind === 'membership') return { ...entry, entity: idOf(entry.entity) };
            if (entry.field === 'entity')
                return { ...entry, address: { ...entry.address, entity: idOf(entry.address.entity) } };
            if (entry.field === 'inventory-slot')
                return { ...entry, address: { ...entry.address, entity: idOf(entry.address.entity) } };
            return entry;
        };

        await live.stepTo(logged.sampleStart);
        const [boundary, ...after] = logged.loggedTicks;
        if (boundary?.tick !== logged.sampleStart - 1) throw new Error('The log does not start at the snapshot');
        const divergences: string[] = [];
        const compare = ({ tick, sealed, digest }: LoggedTick): void => {
            if (sealed.header === undefined) throw new Error(`Tick ${tick} sealed without a header`);
            if (live.world.replayStateDigest(sealed.header) !== digest)
                divergences.push(`tick ${tick - REPLAY_START_TICK}`);
        };
        compare(boundary);

        const store = live.world.getEntityStore();
        const queue = live.server.getChunkCompletionQueue();
        const kinds = new Set<string>();
        let chunksEntered = 0;
        let chunksLeft = 0;
        for (const each of after) {
            let pending: StateEntry[] = [];
            for (const entry of each.sealed.entries) {
                if (entry.kind === 'chunk') {
                    store.replay(pending);
                    pending = [];
                    if (entry.change === 'leave') {
                        if (!live.world.replayChunkLeave(entry.x, entry.z))
                            throw new Error(`Chunk ${entry.x},${entry.z} left the replay but not the snapshot`);
                        chunksLeft += 1;
                        continue;
                    }
                    const chunk = live.world.getChunk(entry.x, entry.z, { urgency: 'idle' });
                    for (let turns = 0; queue.admissions.pending === 0; turns += 1) {
                        if (turns > 1000) throw new Error(`Chunk ${entry.x},${entry.z} never became ready`);
                        queue.drain(Number.MAX_SAFE_INTEGER);
                        await nextTurn();
                    }
                    // The input step that takes the chunk in, as the replay's entry did.
                    queue.admissions.admit(live.server.getTick());
                    await chunk;
                    chunksEntered += 1;
                } else if (entry.kind === 'field' || entry.kind === 'membership') {
                    kinds.add(entry.kind === 'field' ? entry.field : entry.kind);
                    pending.push(remapped(entry));
                }
            }
            store.replay(pending);
            compare(each);
        }

        return { divergences, compared: logged.loggedTicks.length, kinds, chunksEntered, chunksLeft };
    } finally {
        await live.close();
    }
};

/**
 * The admissions of a tick range, keyed by tick offset so a capture and its replays compare,
 * with everything that names the chunk and its content.
 */
const admissionsIn = (
    records: readonly ChunkAdmissionRecord[],
    firstTick: number,
    lastTick: number,
    offset: number
): readonly string[] =>
    records
        .filter((record) => record.tick >= firstTick && record.tick <= lastTick)
        .map(
            ({ tick, world, change, x, z, step, digest }) =>
                `${tick + offset} ${step} ${change} ${world} ${x},${z} ${digest ?? '-'}`
        );

/** One replay's per-tick digests, keyed by the tick's offset from the replay's first input. */
interface ReplaySeries {
    readonly worldSeries: readonly (readonly [number, string])[];
    readonly packetSeries: readonly (readonly [number, string | null])[];
    /** The players' moves as `[tick, digest]`, in the order sent; see {@link ReplayPackets}. */
    readonly playerMoves: readonly (readonly [number, string])[];
}

/**
 * Where two replays' player moves disagree; undefined when they agree.
 *
 * Each player's moves go out on its sync interval counted from its join, so a replay that took
 * longer to join sends them a constant number of ticks later or earlier. They agree when they are
 * the same moves in the same order, every one shifted by the same number of ticks, and that shift
 * is smaller than the gap between two of a player's syncs, which is never less than the interval:
 * a move one sync late is a divergence, not a phase.
 */
const playerMovesDivergence = (
    first: ReplaySeries['playerMoves'],
    second: ReplaySeries['playerMoves']
): string | undefined => {
    if (first.length !== second.length) return `player moves: ${first.length} then ${second.length}`;
    const shift = first.length === 0 ? 0 : second[0]![0] - first[0]![0];
    const gaps = [first, second].flatMap((moves) =>
        moves
            .slice(1)
            .map(([tick], index) => tick - moves[index]![0])
            .filter((gap) => gap > 0)
    );
    const smallestGap = Math.min(...gaps);
    if (Math.abs(shift) >= smallestGap) return `player moves shifted ${shift} ticks, a whole sync or more`;
    for (const [index, [tick, digest]] of first.entries()) {
        const [otherTick, otherDigest] = second[index]!;
        if (digest !== otherDigest) return `player move ${index} at tick ${tick}: ${digest} then ${otherDigest}`;
        if (otherTick - tick !== shift)
            return `player move ${index}: tick ${tick} then ${otherTick}, not shifted ${shift}`;
    }
    return undefined;
};

/**
 * The first tick at which two replays disagree, and on what; undefined when they agree on
 * every tick. Ticks are compared in order, so the report names where the runs split.
 */
const firstDivergence = (first: ReplaySeries, second: ReplaySeries): string | undefined => {
    const ticks = [...new Set([...first.worldSeries, ...second.worldSeries].map(([tick]) => tick))].sort(
        (left, right) => left - right
    );
    const at = <T>(series: readonly (readonly [number, T])[], tick: number): T | undefined =>
        series.find(([each]) => each === tick)?.[1];
    for (const tick of ticks) {
        const world = [at(first.worldSeries, tick), at(second.worldSeries, tick)];
        if (world[0] !== world[1]) return `tick ${tick}: world digest ${world[0]} then ${world[1]}`;
        const packets = [at(first.packetSeries, tick), at(second.packetSeries, tick)];
        if (packets[0] !== packets[1]) return `tick ${tick}: outbound digest ${packets[0]} then ${packets[1]}`;
    }
    return playerMovesDivergence(first.playerMoves, second.playerMoves);
};

afterEach(async () => {
    // A case that failed or timed out left its sessions open; close them so the next case
    // starts with no server running and no world folder left behind.
    await Promise.allSettled([...openSessions].map((session) => session.close()));
    for (const stateRoot of stateRoots) rmSync(stateRoot, { recursive: true, force: true });
    stateRoots.clear();
    vi.unstubAllEnvs();
});

describe('live session replay', () => {
    it(
        'replays one captured play session into two fresh seeded worlds and compares each tick, whatever the clock',
        { tags: ['real-data'], timeout: 90_000 },
        async () => {
            const random = vi.spyOn(Math, 'random').mockReturnValue(0.5);
            const moverAuth = new OfflineAuthProvider({ displayName: 'ReplayMover', identity: MOVER_ID });
            const observerAuth = new OfflineAuthProvider({ displayName: 'ReplayObserver', identity: OBSERVER_ID });

            try {
                const captured = await captureSession(moverAuth, observerAuth);
                expect(captured.movement).toHaveLength(MOVEMENT_COUNT);

                const first = await replaySession(moverAuth, observerAuth, captured);
                // A host that admits one chunk a step and reads a clock a second slower on every
                // read: its ticks run far behind the clock, and it still replays the same ticks.
                // The clients join on a wall clock 3 ms later on every read, and every asynchronous
                // completion lands late: a stepped tick that ran ahead of any of it fails here.
                const second = await replaySession(moverAuth, observerAuth, captured, {
                    chunkAdmissionBudget: 1,
                    jumpingClock: true,
                    jumpingJoinClock: true,
                    slowHost: true
                });
                expect(second.heldCompletions).toBeGreaterThan(0);
                // Counts alone decide how long a join takes, so the capture and a replay on the
                // same budget join in the same ticks, and the slow host joins in no more ticks
                // than its budget needs.
                expect(first.joinTicks).toEqual(captured.joinTicks);

                expect(first.finalMoverPosition.x).toBeGreaterThan(captured.moverStart.x + 0.8);
                expect(first.moveEvents).toBe(MOVEMENT_COUNT);
                expect(second.moveEvents).toBe(MOVEMENT_COUNT);
                // Capture stamps each input with the tick that applied it, and a replay applies
                // it in that same tick.
                const firstStamp = captured.movement[0]!.tick;
                expect(captured.moveTicks).toEqual(captured.movement.map((record) => record.tick));
                const stamped = captured.movement.map((record) => record.tick - firstStamp);
                expect(first.moveTickOffsets).toEqual(stamped);
                expect(second.moveTickOffsets).toEqual(stamped);
                expect(second.finalMoverPosition).toEqual(first.finalMoverPosition);
                // Every sampled tick has a world digest, and the movement made the server send
                // something, so the comparison below cannot pass by comparing nothing.
                expect(first.worldSeries).toHaveLength(
                    SAMPLE_LEAD_TICKS + (MOVEMENT_COUNT - 1) * MOVEMENT_INTERVAL_TICKS + SAMPLE_TRAIL_TICKS + 1
                );
                expect(first.packetSeries.filter(([, digest]) => digest !== null).length).toBeGreaterThan(0);
                expect(first.playerMoves.length).toBeGreaterThan(0);
                // The water flows: block updates and scheduled fluid ticks change the world on
                // most sampled ticks after it lands.
                const afterWater = first.worldSeries.filter(([tick]) => tick >= WATER_TICK).map(([, digest]) => digest);
                expect(new Set(afterWater).size).toBeGreaterThan(afterWater.length / 2);

                // Both replays admit exactly the chunks the capture admitted, at the same ticks,
                // with the same content, and the background chunks entered at one input step.
                const inputsPerTick = (admissions: readonly string[]): number[] => {
                    const counts = new Map<string, number>();
                    for (const admission of admissions) {
                        const [tick, step] = admission.split(' ');
                        if (step === 'input') counts.set(tick!, (counts.get(tick!) ?? 0) + 1);
                    }
                    return [...counts.values()];
                };
                expect(Math.max(0, ...inputsPerTick(first.capturedAdmissions))).toBeGreaterThanOrEqual(
                    BACKGROUND_CHUNKS
                );
                expect(first.sampledAdmissions).toEqual(first.capturedAdmissions);
                expect(second.sampledAdmissions).toEqual(first.capturedAdmissions);
                expect(first.admissionDivergences).toEqual([]);
                expect(second.admissionDivergences).toEqual([]);
                // The second replay's own budget would have admitted one chunk a step.
                expect(Math.max(0, ...inputsPerTick(second.sampledAdmissions))).toBeGreaterThan(1);
                // Every sampled tick of the second replay took at least a second by its clock.
                expect(second.tickElapsedMs.length).toBe(first.worldSeries.length);
                expect(second.tickElapsedMs.every((elapsedMs) => elapsedMs >= 1000)).toBe(true);
                expect(firstDivergence(first, second)).toBeUndefined();
                // The change log is part of the simulation's output, so both replays log the same
                // entries and bytes in every tick. The figures themselves are reported, not gated.
                expect(second.changeLogCosts).toEqual(first.changeLogCosts);
                const entries = first.changeLogCosts.map(([, cost]) => cost.entries);
                const bytes = first.changeLogCosts.map(([, cost]) => cost.bytes);
                const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
                const blockEntries = first.changeLogCosts.map(([, cost]) => cost.blockEntries);
                const blockBytes = first.changeLogCosts.map(([, cost]) => cost.blockBytes);
                reportProgress(
                    `change log over ${entries.length} replayed ticks: ${sum(entries)} entries and ${sum(bytes)} bytes, ` +
                        `at most ${Math.max(0, ...entries)} entries and ${Math.max(0, ...bytes)} bytes in one tick; ` +
                        `blocks and block entities ${sum(blockEntries)} entries and ${sum(blockBytes)} bytes, ` +
                        `at most ${Math.max(0, ...blockEntries)} entries and ${Math.max(0, ...blockBytes)} bytes in one tick`,
                    'Change log cost'
                );
                // The entity replica folded from the log shows every entity as its live state does.
                expect(first.entityViewDivergences).toEqual([]);
                expect(first.entityViewsCompared).toBeGreaterThan(0);
                const entityReplica = first.entityReplica;
                reportProgress(
                    `entity replica after the replay: ${entityReplica.entities} entities in ${entityReplica.bytes} bytes; ` +
                        `${entityReplica.entriesRead} entity entries read; ${first.entityViewsCompared} views compared tick by tick`,
                    'Replica cost'
                );
                const replication = first.entityReplication;
                reportProgress(
                    `replication over the replay: ${first.blockReplica.entriesRead + entityReplica.entriesRead} entries read ` +
                        `(${first.blockReplica.entriesRead} block, ${entityReplica.entriesRead} entity); ` +
                        `${replication.visited} entities visited; ${replication.firstSightEncodes} first-sight encodes ` +
                        `for ${replication.firstSights} first sights`,
                    'Replication cost'
                );
                const replica = first.blockReplica;
                reportProgress(
                    `block replica after the replay: ${replica.blockEntities} block entities in ${replica.bytes} bytes; ` +
                        `${replica.entriesRead} block entries read and ${replica.folded} compounds folded`,
                    'Replica cost'
                );
            } finally {
                random.mockRestore();
                vi.unstubAllEnvs();
            }
        }
    );

    it(
        "reaches each sampled tick's digest from a snapshot of the tick before the sample and the log after it",
        { tags: ['real-data'], timeout: 120_000 },
        async () => {
            const random = vi.spyOn(Math, 'random').mockReturnValue(0.5);
            const moverAuth = new OfflineAuthProvider({ displayName: 'ReplayMover', identity: MOVER_ID });
            const observerAuth = new OfflineAuthProvider({ displayName: 'ReplayObserver', identity: OBSERVER_ID });

            try {
                const captured = await captureSession(moverAuth, observerAuth);
                const first = await replaySession(moverAuth, observerAuth, captured);
                const rebuilt = await replayLogOnSnapshot(moverAuth, observerAuth, captured, first);

                expect(rebuilt.divergences).toEqual([]);
                // Every sampled tick and the snapshot's own were compared, and the log they
                // replayed held the blocks, the block update queue, the players and the chunks the
                // sample changed. The session queues no scheduled tick: its water reacts through
                // block updates, so `WorldChangeTick.test.ts` covers that kind.
                expect(rebuilt.compared).toBe(first.worldSeries.length + 1);
                expect([...rebuilt.kinds]).toEqual(expect.arrayContaining(['block', 'block-update', 'entity']));
                expect(rebuilt.chunksEntered).toBeGreaterThanOrEqual(BACKGROUND_CHUNKS);
                expect(rebuilt.chunksLeft).toBeGreaterThan(0);
                const digests = first.loggedTicks.map(({ digest }) => digest);
                expect(new Set(digests).size).toBeGreaterThan(digests.length / 2);
            } finally {
                random.mockRestore();
                vi.unstubAllEnvs();
            }
        }
    );

    it(
        'reports replay instrumentation cost against an unrecorded baseline',
        { tags: ['real-data', 'performance'], timeout: 120_000 },
        async () => {
            const random = vi.spyOn(Math, 'random').mockReturnValue(0.5);
            const moverAuth = new OfflineAuthProvider({ displayName: 'ReplayMover', identity: MOVER_ID });
            const observerAuth = new OfflineAuthProvider({ displayName: 'ReplayObserver', identity: OBSERVER_ID });

            try {
                const captured = await captureSession(moverAuth, observerAuth);
                const baseline = await replaySession(moverAuth, observerAuth, captured, {
                    measureCosts: true,
                    instrumented: false,
                    serializableRandom: true
                });
                const instrumented = await replaySession(moverAuth, observerAuth, captured, {
                    measureCosts: true,
                    instrumented: true,
                    serializableRandom: true
                });
                if (baseline.measurements === undefined || instrumented.measurements === undefined) {
                    throw new Error('Replay cost measurements are missing');
                }
                if (baseline.finalWorldDigest !== instrumented.finalWorldDigest) {
                    throw new Error('Instrumented replay changed the fixed workload world digest');
                }
                expect(baseline.moveEvents).toBe(MOVEMENT_COUNT);
                expect(instrumented.moveEvents).toBe(MOVEMENT_COUNT);
                expect(baseline.finalMoverPosition).toEqual(instrumented.finalMoverPosition);
                expect(instrumented.packetSeries.some(([, digest]) => digest !== null)).toBe(true);
                expect(instrumented.measurements.worldDigestCalls).toBe(instrumented.measurements.sampleTicks);
                expect(instrumented.measurements.checkpoint?.serializedBytes).toBeGreaterThan(0);
                expect(instrumented.measurements.storage.inputTraceSerializedBytes).toBeGreaterThan(0);
                expect(instrumented.measurements.storage.outboundJsonRecordBytes).toBeGreaterThan(0);

                const baselineCpuUsPerTick =
                    (baseline.measurements.tickCpuMs * 1000) / baseline.measurements.sampleTicks;
                const instrumentedCpuUsPerTick =
                    (instrumented.measurements.tickCpuMs * 1000) / instrumented.measurements.sampleTicks;
                process.stdout.write(
                    `session-replay-costs ${JSON.stringify({
                        workload: { seed: SESSION_SEED, movementPackets: MOVEMENT_COUNT },
                        baseline: {
                            tickCpuUs: Number(baselineCpuUsPerTick.toFixed(2)),
                            tickWallMs: Number(baseline.measurements.tickWallMs.toFixed(3))
                        },
                        instrumented: {
                            tickCpuUs: Number(instrumentedCpuUsPerTick.toFixed(2)),
                            tickWallMs: Number(instrumented.measurements.tickWallMs.toFixed(3)),
                            worldDigestCpuUsPerTick: Number(
                                (
                                    (instrumented.measurements.worldDigestCpuMs * 1000) /
                                    instrumented.measurements.sampleTicks
                                ).toFixed(2)
                            ),
                            worldDigestWallUsPerTick: Number(
                                (
                                    (instrumented.measurements.worldDigestWallMs * 1000) /
                                    instrumented.measurements.sampleTicks
                                ).toFixed(2)
                            ),
                            outboundDigestCpuUsPerTick: Number(
                                (
                                    (instrumented.measurements.outboundDigestCpuMs * 1000) /
                                    instrumented.measurements.sampleTicks
                                ).toFixed(2)
                            ),
                            outboundDigestWallUsPerTick: Number(
                                (
                                    (instrumented.measurements.outboundDigestWallMs * 1000) /
                                    instrumented.measurements.sampleTicks
                                ).toFixed(2)
                            ),
                            checkpointCpuMs: Number((instrumented.measurements.checkpoint?.cpuMs ?? 0).toFixed(3)),
                            checkpointWallMs: Number((instrumented.measurements.checkpoint?.wallMs ?? 0).toFixed(3)),
                            storage: instrumented.measurements.storage
                        },
                        instrumentationTickCpuOverheadUsPerTick: Number(
                            (instrumentedCpuUsPerTick - baselineCpuUsPerTick).toFixed(2)
                        )
                    })}\n`
                );
            } finally {
                random.mockRestore();
                vi.unstubAllEnvs();
            }
        }
    );
});
