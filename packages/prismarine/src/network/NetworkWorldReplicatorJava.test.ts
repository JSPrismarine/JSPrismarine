import type { LightSectionChanges } from '@jsprismarine/lighting';
import type { Logger } from '@jsprismarine/logger';
import { ActorEvent, LevelEvent } from '@jsprismarine/minecraft';
import { AnimateAction } from '@jsprismarine/protocol/bedrock/wire/definitions/animate';
import { describe, expect, it } from 'vitest';

import type Server from '../Server';
import type { Config } from '../config/Config';
import type PlayerSession from '../player/PlayerSession';
import type { SessionPresenter } from '../player/presenter/SessionPresenter';
import { sealOccurrences } from '../testing/occurrences.test.helper';
import { stub } from '../testing/stub.test.helper';
import type Chunk from '../world/chunk/Chunk';
import { Dimensions } from '../world/DimensionType';
import { Position } from '../world/Position';
import type { World } from '../world/World';
import type { WorldSystems } from '../world/WorldSystems';
import type ClientConnection from './ClientConnection';
import Codec2193 from './codec/Codec2193';
import { NetworkWorldReplicator } from './NetworkWorldReplicator';

/** The presenter calls a Java client was handed, by method, with their arguments. */
type Shown = Array<{ readonly method: string; readonly args: readonly unknown[] }>;

/** A Java client standing at `x` along the x axis, recording what its presenter is asked to show. */
const javaClient = (
    runtimeId: bigint,
    {
        x = 0,
        tracked = [],
        held = [],
        sending = [],
        written = []
    }: { x?: number; tracked?: bigint[]; held?: string[]; sending?: string[]; written?: string[] } = {}
) => {
    const shown: Shown = [];
    const resent: string[] = [];
    const recorder =
        (method: string) =>
        async (...args: unknown[]): Promise<void> =>
            void shown.push({ method, args });
    const session = stub<PlayerSession>({
        presenter: stub<SessionPresenter>({
            edition: 'java',
            showHurt: recorder('showHurt'),
            showAnimation: recorder('showAnimation'),
            showEntityEvent: recorder('showEntityEvent'),
            showBlockEvent: recorder('showBlockEvent'),
            showLevelEvent: recorder('showLevelEvent'),
            showExplosion: recorder('showExplosion'),
            showLight: recorder('showLight'),
            showBiomes: recorder('showBiomes'),
            showTransientBlock: recorder('showTransientBlock'),
            playSound: recorder('playSound')
        }),
        runtimeId,
        isConnected: () => true,
        getViewPosition: () => new Position(x, 64, 0, stub<World>()),
        getViewDistance: () => 10,
        getConnection: () => stub<ClientConnection>({ codec: Codec2193 }),
        send: async () => {},
        tracks: (id: bigint) => id === runtimeId || tracked.includes(id),
        holdsChunk: (chunkX: number, chunkZ: number) => held.includes(`${chunkX},${chunkZ}`),
        reachesChunk: (chunkX: number, chunkZ: number) => [...held, ...written].includes(`${chunkX},${chunkZ}`),
        sendingChunk: (chunkX: number, chunkZ: number) => sending.includes(`${chunkX},${chunkZ}`),
        resendChunk: (chunkX: number, chunkZ: number) => void resent.push(`${chunkX},${chunkZ}`)
    });
    return { session, shown, resent, methods: () => shown.map(({ method }) => method) };
};

/** A replicator over a world with the given viewers, one chest at 1, 64, 2, and the given light changes. */
const replicatorOver = (viewers: PlayerSession[], lightChanges: LightSectionChanges[] = []) => {
    const chest = 4242;
    const world = stub<World>({
        getName: () => 'test',
        getDimension: () => Dimensions.Overworld,
        getViewers: () => viewers,
        viewerOf: (runtimeId) => viewers.find((session) => session.runtimeId === runtimeId),
        getLoadedChunk: () => stub<Chunk>({ getBlockRuntimeId: () => chest }),
        getSystems: () =>
            stub<WorldSystems>({
                takeLightChanges: () => lightChanges.splice(0),
                getSectionLight: (layer) => (layer === 'sky' ? new Uint8Array(4096).fill(15) : undefined)
            })
    });
    const server = stub<Server>({
        getConfig: () =>
            stub<Config>({
                getProximityBroadcast: () => true,
                getPacketCompressionLevel: () => 1
            }),
        getLogger: () => stub<Logger>({ verbose: () => {}, error: () => {} })
    });
    return { replicator: new NetworkWorldReplicator(world, server), chest };
};

describe('NetworkWorldReplicator for a Java client', () => {
    it("shows a hurt to the clients tracking the entity and to the hurt player's own", async () => {
        const watcher = javaClient(1n, { tracked: [5n] });
        const hurt = javaClient(5n);
        const stranger = javaClient(2n);
        const { replicator } = replicatorOver([watcher.session, hurt.session, stranger.session]);

        sealOccurrences(replicator, {
            kind: 'occurrence',
            occurrence: 'hurt',
            data: { entity: 5n, damageType: 'minecraft:mob_attack', cause: 9n, direct: 9n, yaw: 30 }
        });
        await replicator.flushOccurrences();

        const expected = { runtimeId: 5n, damageType: 'minecraft:mob_attack', cause: 9n, direct: 9n, yaw: 30 };
        expect(watcher.shown).toEqual([{ method: 'showHurt', args: [expected] }]);
        expect(hurt.shown).toEqual([{ method: 'showHurt', args: [expected] }]);
        expect(stranger.shown).toEqual([]);
    });

    it("shows a critical hit's stars on the target to the attacker and the clients tracking it", async () => {
        const attacker = javaClient(5n);
        const watcher = javaClient(1n, { tracked: [5n] });
        const { replicator } = replicatorOver([attacker.session, watcher.session]);

        sealOccurrences(replicator, {
            kind: 'occurrence',
            occurrence: 'critical',
            data: { attacker: 5n, target: 9n, x: 1, y: 64, z: 1, critical: true, magic: true }
        });
        await replicator.flushOccurrences();

        for (const client of [attacker, watcher])
            expect(client.shown).toEqual([
                { method: 'showAnimation', args: [9n, 'critical'] },
                { method: 'showAnimation', args: [9n, 'magic-critical'] }
            ]);
    });

    it("shows another player's arm swing to the clients tracking it, and not to its own", async () => {
        const swinger = javaClient(5n);
        const watcher = javaClient(1n, { tracked: [5n] });
        const { replicator } = replicatorOver([swinger.session, watcher.session]);

        sealOccurrences(replicator, {
            kind: 'occurrence',
            occurrence: 'animate',
            data: { entity: 5n, action: AnimateAction.Swing, data: 0, swingSource: null }
        });
        await replicator.flushOccurrences();

        expect(watcher.shown).toEqual([{ method: 'showAnimation', args: [5n, 'swing'] }]);
        expect(swinger.shown).toEqual([]);
    });

    it('plays a sound from an entity as following it to a client that holds the entity, and at a point to one that does not', async () => {
        const holding = javaClient(1n, { tracked: [9n] });
        const other = javaClient(2n);
        const { replicator } = replicatorOver([holding.session, other.session]);

        sealOccurrences(replicator, {
            kind: 'occurrence',
            occurrence: 'named-sound',
            data: {
                x: 1,
                y: 64,
                z: 1,
                name: 'minecraft:item.goat_horn.sound.0',
                volume: 16,
                pitch: 1,
                madeBy: null,
                follows: 9n
            }
        });
        await replicator.flushOccurrences();

        expect(holding.shown).toEqual([{ method: 'playSound', args: [expect.objectContaining({ entity: 9n })] }]);
        expect(other.shown).toEqual([{ method: 'playSound', args: [expect.not.objectContaining({ entity: 9n })] }]);
    });

    it('shows the block a falling block became to the clients tracking the falling block', async () => {
        const watcher = javaClient(1n, { tracked: [9n] });
        const stranger = javaClient(2n);
        const { replicator, chest } = replicatorOver([watcher.session, stranger.session]);

        sealOccurrences(replicator, {
            kind: 'occurrence',
            occurrence: 'transient-block',
            data: { entity: 9n, x: 1, y: 64, z: 2 }
        });
        await replicator.flushOccurrences();

        expect(watcher.shown).toEqual([
            {
                method: 'showTransientBlock',
                args: [{ x: 1, y: 64, z: 2, runtimeId: chest, waterlogged: false }]
            }
        ]);
        expect(stranger.shown).toEqual([]);
    });

    it('shows an animal in love to the clients tracking it', async () => {
        const watcher = javaClient(1n, { tracked: [9n] });
        const { replicator } = replicatorOver([watcher.session]);

        sealOccurrences(replicator, {
            kind: 'occurrence',
            occurrence: 'actor-event',
            data: { entity: 9n, event: ActorEvent.LOVE_HEARTS, data: 0 }
        });
        await replicator.flushOccurrences();

        expect(watcher.shown).toEqual([{ method: 'showEntityEvent', args: [9n, 'love-hearts'] }]);
    });

    it('shows an explosion as far as Java sends one, past the reach of the other world events', async () => {
        const near = javaClient(1n, { x: 48 });
        const far = javaClient(2n, { x: 100 });
        const { replicator } = replicatorOver([near.session, far.session]);

        sealOccurrences(replicator, {
            kind: 'occurrence',
            occurrence: 'explosion',
            data: { x: 0, y: 64, z: 0, radius: 4, blockCount: 3, large: true }
        });
        await replicator.flushOccurrences();

        expect(near.methods()).toEqual(['showExplosion']);
        expect(far.methods()).toEqual([]);
    });

    it('names the block a block event happened to', async () => {
        const near = javaClient(1n);
        const { replicator, chest } = replicatorOver([near.session]);

        sealOccurrences(replicator, {
            kind: 'occurrence',
            occurrence: 'block-event',
            data: { x: 1, y: 64, z: 2, type: 1, value: 1 }
        });
        await replicator.flushOccurrences();

        expect(near.shown).toEqual([
            { method: 'showBlockEvent', args: [{ x: 1, y: 64, z: 2, type: 1, value: 1, block: chest }] }
        ]);
    });

    it('shows a broken block with the player who broke it, and a zombie at a door', async () => {
        const near = javaClient(1n);
        const { replicator } = replicatorOver([near.session]);

        sealOccurrences(
            replicator,
            {
                kind: 'occurrence',
                occurrence: 'world-effect',
                data: {
                    position: { x: 1.5, y: 64.5, z: 1.5 },
                    effect: LevelEvent.PARTICLES_DESTROY_BLOCK,
                    data: 7,
                    madeBy: 5n
                }
            },
            {
                kind: 'occurrence',
                occurrence: 'world-effect',
                data: { position: { x: 4, y: 64, z: 4 }, effect: LevelEvent.SOUND_ZOMBIE_WOODEN_DOOR, data: 0 }
            }
        );
        await replicator.flushOccurrences();

        expect(near.shown).toEqual([
            {
                method: 'showLevelEvent',
                args: [{ kind: 'block-broken', x: 1.5, y: 64.5, z: 1.5, block: 7, madeBy: 5n }]
            },
            { method: 'showLevelEvent', args: [{ kind: 'door-knocked', x: 4, y: 64, z: 4 }] }
        ]);
    });

    it('sends the light that changed to a client holding the chunk, and none to one without it', async () => {
        const holding = javaClient(1n, { held: ['0,0'] });
        const elsewhere = javaClient(2n);
        const { replicator } = replicatorOver(
            [holding.session, elsewhere.session],
            [{ chunkX: 0, chunkZ: 0, sky: new Set([4]), block: new Set([4]) }]
        );

        replicator.flushLight();

        expect(holding.shown).toEqual([
            {
                method: 'showLight',
                args: [
                    {
                        chunkX: 0,
                        chunkZ: 0,
                        dimension: Dimensions.Overworld,
                        sky: new Map([[4, new Uint8Array(4096).fill(15)]]),
                        block: new Map([[4, undefined]])
                    }
                ]
            }
        ]);
        expect(elsewhere.shown).toEqual([]);
    });

    it('sends the light that changed behind a chunk already written, and not ahead of one still produced', () => {
        const written = javaClient(1n, { sending: ['0,0'], written: ['0,0'] });
        const produced = javaClient(2n, { sending: ['0,0'] });
        const { replicator } = replicatorOver(
            [written.session, produced.session],
            [{ chunkX: 0, chunkZ: 0, sky: new Set([4]), block: new Set() }]
        );

        replicator.flushLight();

        expect([written.methods(), produced.methods()]).toEqual([['showLight'], []]);
    });

    it('shows each client the chunks it holds of those whose biomes changed, in one call', () => {
        const both = javaClient(1n, { held: ['0,0', '1,0'] });
        const one = javaClient(2n, { held: ['1,0'] });
        const neither = javaClient(3n);
        const { replicator } = replicatorOver([both.session, one.session, neither.session]);
        const west = stub<Chunk>({ getX: () => 0, getZ: () => 0 });
        const east = stub<Chunk>({ getX: () => 1, getZ: () => 0 });

        replicator.showBiomes([west, east]);

        expect(both.shown).toEqual([{ method: 'showBiomes', args: [[west, east]] }]);
        expect(one.shown).toEqual([{ method: 'showBiomes', args: [[east]] }]);
        expect(neither.shown).toEqual([]);
    });

    it('sends a changed chunk on its way again once it lands, rather than showing biomes the client would drop', () => {
        const receiving = javaClient(1n, { held: ['1,0'], sending: ['0,0'] });
        const { replicator } = replicatorOver([receiving.session]);
        const landing = stub<Chunk>({ getX: () => 0, getZ: () => 0 });
        const held = stub<Chunk>({ getX: () => 1, getZ: () => 0 });

        replicator.showBiomes([landing, held]);

        expect(receiving.shown).toEqual([{ method: 'showBiomes', args: [[held]] }]);
        expect(receiving.resent).toEqual(['0,0']);
    });
});
