import { beforeEach, describe, expect, it } from 'vitest';

import BinaryStream from '@jsprismarine/binaryutils';

import type { Logger } from '@jsprismarine/logger';
import type { SessionPlayer } from './sessionPlayers';
import type Server from '../Server';
import type { Config } from '../config/Config';
import { stub } from '../testing/stub.test.helper';
import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import type { NetworkPacket } from '@jsprismarine/protocol';
import ClientCacheBlobStatusPacket from '@jsprismarine/protocol/bedrock/packet/ClientCacheBlobStatusPacket';
import ClientCacheMissResponsePacket from '@jsprismarine/protocol/bedrock/packet/ClientCacheMissResponsePacket';
import LevelChunkPacket from '@jsprismarine/protocol/bedrock/packet/LevelChunkPacket';
import SubChunkPacket, { SubChunkRequestResult } from '@jsprismarine/protocol/bedrock/packet/SubChunkPacket';
import SubChunkRequestPacket from '@jsprismarine/protocol/bedrock/packet/SubChunkRequestPacket';
import { Dimensions } from '../world/DimensionType';
import Chunk from '../world/chunk/Chunk';
import type { Generator } from '../world/Generator';
import type { World } from '../world/World';
import type { ChunkScheduler } from '../world/ChunkScheduler';
import { Position } from '../world/Position';
import type ClientConnection from '../network/ClientConnection';
import type PlayerSession from './PlayerSession';
import { sessionFor } from '../testing/playerSession.test.helper';
import Codec2193 from '../network/codec/Codec2193';
import Codec2225 from '../network/codec/Codec2225';
import { xxHash64 } from '../network/xxHash64';
import type { SessionPresenter } from './presenter/SessionPresenter';
import { bedrockChunksOf } from '../editions/bedrock/bedrockChunksOf';

/**
 * The chunk queue's lifecycle, which is the part of `PlayerSession` a moving player exercises
 * hardest: what gets queued, and - the half that was missing - what gets taken back out.
 *
 * `loadingChunks` and the `ChunkSender` queue are two views of the same thing. Whenever they
 * disagree the scheduler works on chunks nobody wants, or a chunk nobody will ever ask for
 * again leaves a hole in the world.
 */
describe('network', () => {
    describe('PlayerSession chunk queue', () => {
        /**
         * A player at a block position, which is all `needNewChunks` reads.
         *
         * `position` is a plain field a test walks the player by assigning to; `getPosition`,
         * which is what the session actually calls, reads it on every call.
         */
        const playerAt = (x: number, z: number) => {
            const walkable: { position: { x: number; z: number }; player: SessionPlayer } = {
                position: { x, z },
                player: stub<SessionPlayer>({
                    getPosition: () =>
                        stub<Position>({
                            getX: () => walkable.position.x,
                            getZ: () => walkable.position.z
                        })
                })
            };

            return walkable;
        };

        const server = stub<Server>({
            getLogger: () => stub<Logger>({ warn: () => {}, debug: () => {} }),
            getChunkScheduler: () => stub<ChunkScheduler>({ add: () => {}, remove: () => {} }),
            // Read once in the constructor, to build the session's entity tracker.
            getConfig: () =>
                stub<Config>({
                    getProximityBroadcast: () => true,
                    getEntityTrackingHysteresis: () => 2,
                    getEntityTrackingInterval: () => 4,
                    getPacketCompressionLevel: () => 7
                })
        });

        let player: ReturnType<typeof playerAt>;
        let session: PlayerSession;

        beforeEach(() => {
            player = playerAt(0, 0);
            session = sessionFor(server, stub<ClientConnection>(), player.player);
            // The radius the client asked for, which is the session's own.
            session['viewDistance'] = 2;
        });

        it('queues the chunks around the player', async () => {
            await session.needNewChunks();

            expect(session.sender.size).toBeGreaterThan(0);
            expect(session.sender.has(0, 0)).toBe(true);
        });

        it('forgets chunks the player walked away from', async () => {
            // Queued but never drained - the scheduler has a budget, so this is the ordinary
            // case, not a corner one. Walking off used to drop only the bookkeeping, leaving
            // the coordinates in the queue: the scheduler then generated and sent a region
            // the player had already left, ahead of the one in front of them.
            await session.needNewChunks();
            expect(session.sender.has(0, 0)).toBe(true);
            const queuedNear = session.sender.size;

            player.position = { x: 16 * 400, z: 16 * 400 };
            await session.needNewChunks();

            expect(session.sender.has(0, 0)).toBe(false);
            expect(session.sender.has(400, 400)).toBe(true);
            // The old region is gone rather than added to: the queue is the new one's size,
            // not both. Pacing back and forth used to grow it without bound.
            expect(session.sender.size).toBe(queuedNear);
        });

        it('forgets a chunk in the corner of the view, which the client has dropped, and sends it again', async () => {
            // Chunk 1, 1 is inside a radius of two around 0, 0. From -1, -1 it is two chunks off
            // on each axis: still inside a square of that size, outside the circle the client
            // keeps. Counting it as held left a hole when the player walked back.
            await session.needNewChunks();
            expect(session.sender.has(1, 1)).toBe(true);

            player.position = { x: -16, z: -16 };
            await session.needNewChunks();
            expect(session.sender.has(1, 1)).toBe(false);

            player.position = { x: 0, z: 0 };
            await session.needNewChunks();
            expect(session.sender.has(1, 1)).toBe(true);
        });

        it('sends a chunk again that went out beyond the published view', async () => {
            // The client drops a chunk outside the radius of the last publisher update. One sent
            // there anyway, such as when the update names a stale position, used to be counted as
            // held: once the player reached it the session never sent it again, and it stayed a hole.
            const near = new Chunk(0, 0, new Map(), Dimensions.Overworld);
            const far = new Chunk(10, 0, new Map(), Dimensions.Overworld);
            const world = stub<World>({
                getLoadedChunk: (x, z) => (z !== 0 ? null : x === 0 ? near : x === 10 ? far : null)
            });
            const sentChunks: Array<[number, number]> = [];
            const connection = stub<ClientConnection>({
                codec: Codec2193,
                sendDataPacket: async () => {},
                sendSharedCompressedBatchAsync: async (_content, packets) => {
                    for (const packet of packets) {
                        if (packet instanceof LevelChunkPacket) {
                            const data = packet.getPacketData();
                            if (data) sentChunks.push([data.chunkX, data.chunkZ]);
                        }
                    }
                }
            });
            let blockX = 0;
            const walking = stub<SessionPlayer>({ getPosition: () => new Position(blockX, 64, 0, world) });
            const walker = sessionFor(server, connection, walking, { world, joined: true });
            walker['viewDistance'] = 2;

            walker.tryDeliverLoaded(0, 0);
            walker.tryDeliverLoaded(10, 0);
            await walker.flush();
            expect(sentChunks).toEqual([
                [0, 0],
                [10, 0]
            ]);

            blockX = 16 * 10;
            await walker.needNewChunks();
            expect(walker.sender.has(10, 0)).toBe(true);
        });

        it('sends the chunks of an edition with its own wire through it, and settles what the client kept', async () => {
            const near = new Chunk(0, 0, new Map(), Dimensions.Overworld);
            const far = new Chunk(10, 0, new Map(), Dimensions.Overworld);
            const world = stub<World>({
                getLoadedChunk: (x, z) => (z !== 0 ? null : x === 0 ? near : x === 10 ? far : null)
            });
            const wired: string[] = [];
            const presenter = stub<SessionPresenter>({
                edition: 'java',
                chunkWire: {
                    prepare: (chunk) => ({ chunk, memoryBytes: 1 }),
                    center: async ({ x, z }) => void wired.push(`center ${x},${z}`),
                    send: async (chunks, _session, progress) => {
                        for (const index of chunks.keys()) progress.sending(index);
                        wired.push(`send ${chunks.map(({ chunk }) => `${chunk.getX()},${chunk.getZ()}`).join(' ')}`);
                        for (const index of chunks.keys()) progress.sent(index);
                    },
                    forget: async (chunks) =>
                        void wired.push(`forget ${chunks.map(({ x, z }) => `${x},${z}`).join(' ')}`),
                    radius: async (distance) => void wired.push(`radius ${distance}`)
                }
            });
            const bedrock: unknown[] = [];
            const connection = stub<ClientConnection>({
                codec: Codec2193,
                sendDataPacket: async (packet) => void bedrock.push(packet),
                sendSharedCompressedBatchAsync: async (_content, packets) => void bedrock.push(...packets)
            });
            const standing = stub<SessionPlayer>({ getPosition: () => new Position(0, 64, 0, world) });
            const java = sessionFor(server, connection, standing, { world, joined: true, presenter });
            java['viewDistance'] = 2;

            java.tryDeliverLoaded(0, 0);
            java.tryDeliverLoaded(10, 0);
            await java.flush();

            expect(wired).toEqual(['center 0,0', 'send 0,0 10,0']);
            // Not a Bedrock packet among them: the wire wrote the chunks and the center.
            expect(bedrock).toEqual([]);
            // The chunk inside the view the client was centered on is held; the one beyond it is not.
            expect(java['chunks'].holds(0, 0)).toBe(true);
            expect(java['chunks'].holds(10, 0)).toBe(false);
        });

        it('sends a chunk again that went out beyond its view, though a later update covers it', async () => {
            // The client drops a chunk outside the view in effect when it arrives, and a later
            // update that covers it brings nothing back. Checking only the last view counted
            // such a chunk as held when `needNewChunks` published while the flush was sending.
            const near = new Chunk(0, 0, new Map(), Dimensions.Overworld);
            const far = new Chunk(10, 0, new Map(), Dimensions.Overworld);
            const world = stub<World>({
                getLoadedChunk: (x, z) => (z !== 0 ? null : x === 0 ? near : x === 10 ? far : null)
            });
            let blockX = 0;
            let walker: PlayerSession | undefined;
            const connection = stub<ClientConnection>({
                codec: Codec2193,
                sendDataPacket: async () => {},
                sendSharedCompressedBatchAsync: async (_content, packets) => {
                    const sentFar = packets.some(
                        (packet) => packet instanceof LevelChunkPacket && packet.getPacketData()?.chunkX === 10
                    );
                    // The player walks to the far chunk while it is on its way, and an update
                    // centered there goes out before this flush has finished.
                    if (sentFar && walker !== undefined) {
                        blockX = 16 * 10;
                        await walker.publishChunkView(2);
                    }
                }
            });
            const walking = stub<SessionPlayer>({ getPosition: () => new Position(blockX, 64, 0, world) });
            walker = sessionFor(server, connection, walking, { world, joined: true });
            walker['viewDistance'] = 2;

            walker.tryDeliverLoaded(0, 0);
            walker.tryDeliverLoaded(10, 0);
            await walker.flush();

            await walker.needNewChunks();
            expect(walker.sender.has(10, 0)).toBe(true);
        });

        it('asks again for a dropped chunk that a request skipped while it was on its way', async () => {
            // The player walks away before the flush publishes its view, so the client drops the
            // chunk, and walks back while it is still sending. That `needNewChunks` skips it as
            // loading, and a player who then stands still makes no further request.
            const chunk = new Chunk(0, 0, new Map(), Dimensions.Overworld);
            const world = stub<World>({ getLoadedChunk: (x, z) => (x === 0 && z === 0 ? chunk : null) });
            let blockX = 0;
            let walker: PlayerSession | undefined;
            const connection = stub<ClientConnection>({
                codec: Codec2193,
                sendDataPacket: async () => {},
                sendSharedCompressedBatchAsync: async () => {
                    blockX = 0;
                    await walker?.needNewChunks();
                }
            });
            const walking = stub<SessionPlayer>({ getPosition: () => new Position(blockX, 64, 0, world) });
            walker = sessionFor(server, connection, walking, { world, joined: true });
            walker['viewDistance'] = 2;

            await walker.needNewChunks();
            // The scheduler took it out of the queue to deliver it.
            walker.sender.forget(0, 0);
            walker.tryDeliverLoaded(0, 0);
            blockX = 16 * 10;
            await walker.flush();

            expect(walker.sender.has(0, 0)).toBe(true);
        });

        /**
         * A session at the origin whose chunk sends fail while `failing.sends` is above zero, once
         * `failing.after` sends have gone through. Chunks 0 to 3 along x are loaded.
         */
        const failingSender = () => {
            const chunks = [0, 1, 2, 3].map((x) => new Chunk(x, 0, new Map(), Dimensions.Overworld));
            const chunkAt = (x: number, z: number) => (z === 0 ? (chunks[x] ?? null) : null);
            const world = stub<World>({
                getLoadedChunk: chunkAt,
                getChunk: async (x, z) => chunkAt(x, z) ?? new Chunk(x, z, new Map(), Dimensions.Overworld)
            });
            const failing = { sends: 0, after: 0 };
            const connection = stub<ClientConnection>({
                codec: Codec2193,
                sendDataPacket: async () => {},
                sendSharedCompressedBatchAsync: async () => {
                    if (failing.after > 0) {
                        failing.after -= 1;
                        return;
                    }
                    if (failing.sends === 0) return;
                    failing.sends -= 1;
                    throw new Error('send failed');
                }
            });
            const at = { x: 0 };
            const standing = stub<SessionPlayer>({ getPosition: () => new Position(at.x, 64, 0, world) });
            const sender = sessionFor(server, connection, standing, { world, joined: true });
            sender['viewDistance'] = 2;

            /** Takes the chunk off the queue, as the scheduler does, and flushes it. */
            const deliver = async () => {
                sender.sender.forget(0, 0);
                sender.tryDeliverLoaded(0, 0);
                await sender.flush().catch(() => {});
            };
            return { sender, failing, deliver, at };
        };

        it('queues a chunk again after its batch fails, for a player standing still', async () => {
            // Forgetting it alone waited for the player to cross into another chunk. Arriving in
            // another dimension, the client sat on its loading screen until the timeout.
            const { sender, failing, deliver } = failingSender();
            await sender.needNewChunks();
            failing.sends = 1;

            await deliver();
            expect(sender.sender.has(0, 0)).toBe(true);

            await deliver();
            expect(sender.sender.has(0, 0)).toBe(false);
            // Sent and held: a fresh request for the area does not ask for it again.
            await sender.needNewChunks();
            expect(sender.sender.has(0, 0)).toBe(false);
        });

        it('sends no chunk again whose send completed before its batch failed', async () => {
            // In sub chunk request mode a second `LevelChunk` resets the column the client holds,
            // and a player standing on it falls through.
            const { sender, failing } = failingSender();
            await sender.needNewChunks();
            sender.sender.forget(0, 0);
            sender.sender.forget(1, 0);
            sender.tryDeliverLoaded(0, 0);
            sender.tryDeliverLoaded(1, 0);
            failing.after = 1;
            failing.sends = 1;

            await expect(sender.flush()).rejects.toThrow('send failed');

            expect(sender.sender.has(0, 0)).toBe(false);
            expect(sender.sender.has(1, 0)).toBe(true);
            await sender.needNewChunks();
            expect(sender.sender.has(0, 0)).toBe(false);
        });

        it('forgets a retry its delivery queued once the player walks away', async () => {
            // The failed flush inside `deliver` queues the chunk again; `deliver` dropping its
            // loading entry afterwards left the retry where walking away could not reach it.
            const { sender, failing, at } = failingSender();
            await sender.needNewChunks();
            for (const x of [0, 1, 2, 3]) sender.sender.forget(x, 0);
            for (const x of [1, 2, 3]) sender.tryDeliverLoaded(x, 0);
            failing.sends = 1;

            await expect(sender.deliver(0, 0)).rejects.toThrow('send failed');
            expect(sender.sender.has(0, 0)).toBe(true);

            at.x = 16 * 400;
            await sender.needNewChunks();
            expect(sender.sender.has(0, 0)).toBe(false);
        });

        it('stops queuing a chunk again whose batch keeps failing', async () => {
            const { sender, failing, deliver } = failingSender();
            await sender.needNewChunks();
            failing.sends = Number.POSITIVE_INFINITY;

            let attempts = 0;
            while (sender.sender.has(0, 0) && attempts < 10) {
                attempts += 1;
                await deliver();
            }

            // The first send and three retries.
            expect(attempts).toBe(4);
            // A later request for the view still asks for it.
            await sender.needNewChunks();
            expect(sender.sender.has(0, 0)).toBe(true);
        });

        it('asks for no chunks for a radius answered after the player left', async () => {
            // A removal applied in the same input step as the request, such as a replacing login,
            // takes the player off while the answer is on its way.
            let leaving: PlayerSession | undefined;
            const connection = stub<ClientConnection>({
                sendDataPacket: async () => leaving?.disable()
            });
            leaving = sessionFor(server, connection, player.player, { joined: true });

            await expect(leaving.setViewDistance(2)).resolves.toBeUndefined();

            expect(leaving.sender.isEmpty()).toBe(true);
        });

        // A chunk the scheduler was producing when the player left reached the flush afterwards,
        // which read the forgotten player for the publisher update and threw PlayerHasLeft.
        it('sends nothing queued before the player left', async () => {
            const chunk = new Chunk(0, 0, new Map(), Dimensions.Overworld);
            const world = stub<World>({ getLoadedChunk: () => chunk });
            const placed = stub<SessionPlayer>({ getPosition: () => new Position(0, 64, 0, world) });
            const sent: NetworkPacket<unknown>[] = [];
            const connection = stub<ClientConnection>({
                codec: Codec2193,
                sendDataPacket: async (packet) => void sent.push(packet),
                sendSharedCompressedBatchAsync: async (_content, packets) => void sent.push(...packets)
            });
            const leaving = sessionFor(server, connection, placed, { world, joined: true });
            leaving.tryDeliverLoaded(0, 0);

            leaving.disable();

            await expect(leaving.flush()).resolves.toBeUndefined();
            expect(sent).toEqual([]);
            expect(leaving.sender.isEmpty()).toBe(true);
        });

        it('does not requeue a chunk it is already sending', async () => {
            await session.needNewChunks();
            const size = session.sender.size;

            await session.needNewChunks();

            expect(session.sender.size).toBe(size);
        });

        it('drops everything in flight when the chunks are cleared', async () => {
            // A dimension or world change. What is queued belongs to the world being left.
            await session.needNewChunks();
            expect(session.sender.isEmpty()).toBe(false);

            session.clearChunks();

            expect(session.sender.isEmpty()).toBe(true);
            expect(session.sender.has(0, 0)).toBe(false);
        });

        it('queues afresh for the new world after a clear', async () => {
            await session.needNewChunks();
            session.clearChunks();

            player.position = { x: 16 * 50, z: 16 * 50 };
            await session.needNewChunks();

            expect(session.sender.has(50, 50)).toBe(true);
            expect(session.sender.has(0, 0)).toBe(false);
        });

        it('says whether a chunk it has not loaded comes from a generator that builds it inline', () => {
            const playerWithWorld = stub<SessionPlayer>({
                getPosition: () => stub<Position>({ getX: () => 0, getZ: () => 0 })
            });
            const answerFor = (generatesInline: boolean | undefined) =>
                sessionFor(server, stub<ClientConnection>({ codec: Codec2225 }), playerWithWorld, {
                    world: stub<World>({
                        getLoadedChunk: () => null,
                        getGenerator: () => stub<Generator>(generatesInline === undefined ? {} : { generatesInline })
                    }),
                    joined: true
                }).tryDeliverLoaded(1, 2);

            expect(answerFor(true)).toEqual({ kind: 'not-loaded', inline: true });
            expect(answerFor(undefined)).toEqual({ kind: 'not-loaded', inline: false });
        });

        it('limits resident chunk payload bytes for one connection', () => {
            const chunk = new Chunk(1, 2, new Map(), Dimensions.Overworld);
            const secondChunk = new Chunk(2, 2, new Map(), Dimensions.Overworld);
            const world = stub<World>({
                getLoadedChunk: (x, z) => (x === 1 && z === 2 ? chunk : x === 2 && z === 2 ? secondChunk : null)
            });
            const playerWithWorld = stub<SessionPlayer>({
                getPosition: () => stub<Position>({ getX: () => 0, getZ: () => 0 })
            });
            const residentSession = sessionFor(server, stub<ClientConnection>({ codec: Codec2225 }), playerWithWorld, {
                world,
                joined: true
            });
            const payloadBytes = chunk.networkSerialize().byteLength;

            expect(residentSession.tryDeliverLoaded(1, 2)).toEqual({ kind: 'queued', queuedBytes: payloadBytes });
            expect(Reflect.get(residentSession, 'queuedChunkBytes')).toBe(payloadBytes);

            const byteLimit = Reflect.get(residentSession, 'queuedChunkBytesLimit');
            if (typeof byteLimit !== 'number') throw new Error('Player session chunk byte limit is unavailable');
            Reflect.set(residentSession, 'queuedChunkBytes', byteLimit);

            expect(residentSession.tryDeliverLoaded(2, 2)).toEqual({ kind: 'backpressure' });
            expect(Reflect.get(residentSession, 'chunkSendQueue')).toHaveLength(1);
        });

        it('queues request-mode skeleton bytes regardless of cache status', () => {
            const chunk = new Chunk(1, 2, new Map(), Dimensions.Overworld);
            chunk.setBlockRuntimeId(1, 70, 2, BlockRuntimeIds.getByName('minecraft:stone'));
            const world = stub<World>({ getLoadedChunk: () => chunk });
            const cachePlayer = stub<SessionPlayer>({
                getPosition: () => stub<Position>({ getX: () => 0, getZ: () => 0 })
            });
            const cacheSession = sessionFor(server, stub<ClientConnection>({ codec: Codec2225 }), cachePlayer, {
                world
            });
            const payload = chunk.networkSerializeRequestSkeleton();
            bedrockChunksOf(cacheSession).setClientCacheEnabled(true);

            const delivered = cacheSession.tryDeliverLoaded(1, 2);
            const queued = Reflect.get(cacheSession, 'chunkSendQueue');

            expect(delivered).toEqual({ kind: 'queued', queuedBytes: payload.byteLength });
            // The wire keeps the skeleton itself; the queue counts its bytes.
            expect(queued).toMatchObject([{ chunk, memoryBytes: payload.byteLength }]);
            expect(Reflect.get(cacheSession, 'queuedChunkBytes')).toBe(payload.byteLength);

            bedrockChunksOf(cacheSession).setClientCacheEnabled(false);

            expect(queued).toMatchObject([{ chunk, memoryBytes: payload.byteLength }]);
            expect(Reflect.get(cacheSession, 'queuedChunkBytes')).toBe(payload.byteLength);
        });

        // A 2225 client is sent a skeleton and fetches the sub chunks itself, told how many it may
        // request. A 2193 client is sent whole chunks: asked to fetch them it never finishes
        // joining a world with more than one sub chunk.
        it.each([
            ['2193', Codec2193, false],
            ['2225', Codec2225, true]
        ] as const)(
            'sends a %s client its chunk the way that protocol is verified',
            async (_protocol, codec, requests) => {
                const chunk = new Chunk(1, 2, new Map(), Dimensions.Overworld);
                chunk.setBlockRuntimeId(1, 70, 2, BlockRuntimeIds.getByName('minecraft:stone'));
                const world = stub<World>({ getLoadedChunk: () => chunk });
                const playerWithWorld = stub<SessionPlayer>({
                    getPosition: () => new Position(0, 64, 0, world)
                });
                const sentBatches: NetworkPacket<unknown>[][] = [];
                const connection = stub<ClientConnection>({
                    codec,
                    sendDataPacket: async () => {},
                    sendSharedCompressedBatchAsync: async (_content, packets) => void sentBatches.push([...packets])
                });
                const cacheSession = sessionFor(server, connection, playerWithWorld, { world, joined: true });
                bedrockChunksOf(cacheSession).setClientCacheEnabled(true);
                const skeleton = chunk.networkSerializeRequestSkeleton();
                cacheSession.tryDeliverLoaded(1, 2);

                await cacheSession.flush();

                const chunkPacket = sentBatches
                    .flat()
                    .find((packet): packet is LevelChunkPacket => packet instanceof LevelChunkPacket);
                const chunkData = chunkPacket?.getPacketData();
                if (chunkData === null || chunkData === undefined)
                    throw new Error('LevelChunk packet data is unavailable');
                if (!requests) {
                    expect(chunkData).toMatchObject({
                        cached: false,
                        clientSubChunkRequestsEnabled: false,
                        subChunkCount: chunk.getNetworkSubChunkCount(),
                        payload: chunk.networkSerialize()
                    });
                    expect(chunkData.blobHashes).toBeUndefined();
                    return;
                }
                // As Bedrock Dedicated Server 1.26.60 announces a chunk to a client with its blob
                // cache on: the biomes by hash, and a payload of the border block count alone.
                const biomes = skeleton.subarray(0, -1);
                expect(chunkData).toMatchObject({
                    cached: true,
                    clientSubChunkRequestsEnabled: true,
                    subChunkCount: chunk.getNetworkSubChunkRequestLimit(),
                    blobHashes: [xxHash64(biomes)],
                    payload: Buffer.from([0])
                });

                // The client asks for the biomes it lacks like any other blob.
                const missing = new ClientCacheBlobStatusPacket();
                missing.missingIds = [xxHash64(biomes)];
                const sent: NetworkPacket<unknown>[] = [];
                connection.sendPacketsAsync = async (packets) => void sent.push(...packets);
                await bedrockChunksOf(cacheSession).answerBlobStatus(missing);
                const response = sent.at(-1);
                if (!(response instanceof ClientCacheMissResponsePacket)) throw new Error('No miss response was sent');
                expect(response.blobs).toEqual([{ blobId: xxHash64(biomes), blobData: biomes }]);
            }
        );

        // A column queued for a 2193 client and then built higher before its batch went out, as a
        // held arrival's columns can be while the client opens its loading screen, was declared
        // with the newer sub chunk count. Translating its palettes then read past the queued
        // payload, the flush threw "No bytes left in buffer", and the client waited on its loading
        // screen for a column that never came.
        it('declares the sub chunks its queued payload holds when the column grows before the flush', async () => {
            const chunk = new Chunk(1, 2, new Map(), Dimensions.Nether);
            chunk.setBlockRuntimeId(1, 40, 2, BlockRuntimeIds.getByName('minecraft:stone'));
            const world = stub<World>({ getLoadedChunk: () => chunk });
            const playerWithWorld = stub<SessionPlayer>({
                getPosition: () => new Position(0, 64, 0, world)
            });
            const sentBatches: NetworkPacket<unknown>[][] = [];
            const connection = stub<ClientConnection>({
                codec: Codec2193,
                sendDataPacket: async () => {},
                sendSharedCompressedBatchAsync: async (_content, packets) => void sentBatches.push([...packets])
            });
            const grownSession = sessionFor(server, connection, playerWithWorld, { world, joined: true });
            const queuedCount = chunk.getNetworkSubChunkCount();
            grownSession.tryDeliverLoaded(1, 2);

            chunk.setBlockRuntimeId(1, 88, 2, BlockRuntimeIds.getByName('minecraft:stone'));
            expect(chunk.getNetworkSubChunkCount()).toBeGreaterThan(queuedCount);

            await grownSession.flush();

            const chunkData = sentBatches
                .flat()
                .find((packet): packet is LevelChunkPacket => packet instanceof LevelChunkPacket)
                ?.getPacketData();
            expect(chunkData).toMatchObject({ subChunkCount: queuedCount });
            const decoded = Chunk.networkDeserialize(
                new BinaryStream(chunkData?.payload ?? Buffer.alloc(0)),
                1,
                2,
                chunkData?.subChunkCount,
                Dimensions.Nether
            );
            expect(decoded.getNetworkSubChunkCount()).toBe(queuedCount);
        });

        it('answers missing, invalid, and repeated requests with request-mode results', async () => {
            const chunk = new Chunk(1, 2, new Map(), Dimensions.Overworld);
            chunk.setBlockRuntimeId(1, -64, 2, BlockRuntimeIds.getByName('minecraft:stone'));
            const world = stub<World>({
                getDimension: () => Dimensions.Overworld,
                getLoadedChunk: (x, z) => (x === 1 && z === 2 ? chunk : null)
            });
            const playerWithWorld = stub<SessionPlayer>({});
            const sentPackets: NetworkPacket<unknown>[] = [];
            const sessionWithResponses = sessionFor(
                server,
                // Sub chunk requests come from a request-mode client, 2225 or newer.
                stub<ClientConnection>({
                    codec: Codec2225,
                    sendDataPacket: async (packet) => void sentPackets.push(packet),
                    // Sub chunk answers deflate off the main thread through this one.
                    sendPacketsAsync: async (packets) => void sentPackets.push(...packets)
                }),
                playerWithWorld,
                { world, joined: true }
            );
            const request = new SubChunkRequestPacket();
            request.dimensionType = 0;
            request.centerPos = { x: 1, y: -4, z: 2 };
            request.offsets = [
                { x: 0, y: 0, z: 0 },
                { x: 1, y: 0, z: 0 },
                { x: 0, y: 300, z: 0 }
            ];

            expect(await bedrockChunksOf(sessionWithResponses).answerSubChunkRequest(request)).toBe(3);
            const first = sentPackets.at(-1);
            expect(first).toBeInstanceOf(SubChunkPacket);
            if (!(first instanceof SubChunkPacket)) throw new Error('SubChunkPacket response was not sent');
            const firstData = first.getPacketData();
            if (firstData === null) throw new Error('First SubChunkPacket data is unavailable');
            const firstEntries = firstData.entries;
            expect(firstEntries.map(({ result }) => result)).toEqual([
                SubChunkRequestResult.SUCCESS,
                SubChunkRequestResult.LEVEL_CHUNK_DOESNT_EXIST,
                SubChunkRequestResult.INDEX_OUT_OF_BOUNDS
            ]);
            expect(firstEntries[0]?.serializedSubChunk).toEqual(chunk.networkSerializeRequestSubChunk(-4));

            request.offsets = [{ x: 0, y: 0, z: 0 }];
            await bedrockChunksOf(sessionWithResponses).answerSubChunkRequest(request);
            const repeated = sentPackets.at(-1);
            if (!(repeated instanceof SubChunkPacket)) throw new Error('Repeated SubChunkPacket response was not sent');
            const repeatedData = repeated.getPacketData();
            if (repeatedData === null) throw new Error('Repeated SubChunkPacket data is unavailable');
            expect(repeatedData.entries[0]?.serializedSubChunk).toEqual(firstEntries[0]?.serializedSubChunk);

            request.dimensionType = 1;
            await bedrockChunksOf(sessionWithResponses).answerSubChunkRequest(request);
            const wrongDimension = sentPackets.at(-1);
            if (!(wrongDimension instanceof SubChunkPacket)) throw new Error('Wrong-dimension response was not sent');
            const wrongDimensionData = wrongDimension.getPacketData();
            if (wrongDimensionData === null) throw new Error('Wrong-dimension response data is unavailable');
            expect(wrongDimensionData.entries[0]?.result).toBe(SubChunkRequestResult.WRONG_DIMENSION);
        });

        it('reads back a chunk the client was told about when the world evicted it before the request', async () => {
            // The client asks for a column's sub chunks once, and "doesn't exist" is final for
            // that column, so a chunk unloaded between the LevelChunk and the request would stay
            // a hole in the client's view for good.
            const chunk = new Chunk(1, 2, new Map(), Dimensions.Overworld);
            chunk.setBlockRuntimeId(1, -64, 2, BlockRuntimeIds.getByName('minecraft:stone'));
            let resident: Chunk | null = chunk;
            const reads: string[] = [];
            const world = stub<World>({
                getDimension: () => Dimensions.Overworld,
                getLoadedChunk: () => resident,
                getChunk: async (x, z) => {
                    reads.push(`${x},${z}`);
                    resident = chunk;
                    return chunk;
                }
            });
            const playerWithWorld = stub<SessionPlayer>({
                getPosition: () => new Position(0, 64, 0, world)
            });
            const sent: NetworkPacket<unknown>[] = [];
            const connection = stub<ClientConnection>({
                codec: Codec2225,
                sendDataPacket: async (packet) => void sent.push(packet),
                // Sub chunk answers deflate off the main thread through this one.
                sendPacketsAsync: async (packets) => void sent.push(...packets),
                sendSharedCompressedBatchAsync: async () => {}
            });
            const announced = sessionFor(server, connection, playerWithWorld, { world, joined: true });
            announced.tryDeliverLoaded(1, 2);
            await announced.flush();
            resident = null;

            const request = new SubChunkRequestPacket();
            request.dimensionType = 0;
            request.centerPos = { x: 1, y: -4, z: 2 };
            request.offsets = [
                { x: 0, y: 0, z: 0 },
                { x: 5, y: 0, z: 0 }
            ];
            await bedrockChunksOf(announced).answerSubChunkRequest(request);

            const response = sent.at(-1);
            if (!(response instanceof SubChunkPacket)) throw new Error('SubChunkPacket response was not sent');
            const entries = response.getPacketData()?.entries ?? [];
            // The announced column is served; one nobody announced is not loaded on request.
            expect(entries.map(({ result }) => result)).toEqual([
                SubChunkRequestResult.SUCCESS,
                SubChunkRequestResult.LEVEL_CHUNK_DOESNT_EXIST
            ]);
            expect(reads).toEqual(['1,2']);
        });

        it('answers an all-air sub chunk without the cache by its result alone', async () => {
            // A Nintendo Switch, which turns the blob cache off, left with ClientDisconnection-90
            // after the first answer that gave an all-air section a payload.
            const chunk = new Chunk(1, 2, new Map(), Dimensions.Overworld);
            const world = stub<World>({
                getDimension: () => Dimensions.Overworld,
                getLoadedChunk: () => chunk
            });
            const sent: NetworkPacket<unknown>[] = [];
            const session = sessionFor(
                server,
                stub<ClientConnection>({
                    codec: Codec2225,
                    sendDataPacket: async (packet) => void sent.push(packet),
                    sendPacketsAsync: async (packets) => void sent.push(...packets)
                }),
                stub<SessionPlayer>({}),
                { world, joined: true }
            );
            const request = new SubChunkRequestPacket();
            request.dimensionType = 0;
            request.centerPos = { x: 1, y: 8, z: 2 };
            request.offsets = [{ x: 0, y: 0, z: 0 }];
            await bedrockChunksOf(session).answerSubChunkRequest(request);

            const response = sent.at(-1);
            if (!(response instanceof SubChunkPacket)) throw new Error('SubChunkPacket response was not sent');
            const air = response.getPacketData()?.entries[0];
            expect(air?.result).toBe(SubChunkRequestResult.SUCCESS_ALL_AIR);
            expect(air?.serializedSubChunk).toBeUndefined();
            expect(air?.blobId).toBeUndefined();
        });

        it('answers a cached sub chunk with its hash and block entity payload, and its terrain on a miss', async () => {
            const chunk = new Chunk(1, 2, new Map(), Dimensions.Overworld);
            const world = stub<World>({
                getDimension: () => Dimensions.Overworld,
                getLoadedChunk: () => chunk
            });
            const playerWithWorld = stub<SessionPlayer>({});
            const sentPackets: NetworkPacket<unknown>[] = [];
            const cacheSession = sessionFor(
                server,
                // Sub chunk requests come from a request-mode client, 2225 or newer.
                stub<ClientConnection>({
                    codec: Codec2225,
                    sendDataPacket: async (packet) => void sentPackets.push(packet),
                    // Sub chunk answers deflate off the main thread through this one.
                    sendPacketsAsync: async (packets) => void sentPackets.push(...packets)
                }),
                playerWithWorld,
                { world, joined: true }
            );
            bedrockChunksOf(cacheSession).setClientCacheEnabled(true);
            const request = new SubChunkRequestPacket();
            request.dimensionType = 0;
            request.centerPos = { x: 1, y: -3, z: 2 };
            request.offsets = [{ x: 0, y: 0, z: 0 }];
            const entryOf = async () => {
                await bedrockChunksOf(cacheSession).answerSubChunkRequest(request);
                const response = sentPackets.at(-1);
                if (!(response instanceof SubChunkPacket)) throw new Error('SubChunkPacket response was not sent');
                const entry = response.getPacketData()?.entries[0];
                if (entry === undefined) throw new Error('SubChunkPacket carried no entry');
                return entry;
            };

            // An all-air section is its result alone, as a vanilla server answers: a client
            // caches nothing for it and reads no payload.
            const air = await entryOf();
            expect(air.result).toBe(SubChunkRequestResult.SUCCESS_ALL_AIR);
            expect(air.serializedSubChunk).toBeUndefined();
            expect(air.blobId).toBeUndefined();

            chunk.setBlockRuntimeId(1, -64, 2, BlockRuntimeIds.getByName('minecraft:stone'));
            request.centerPos = { x: 1, y: -4, z: 2 };
            const terrain = await entryOf();
            const { terrain: terrainBytes, blockEntities } = chunk.networkSerializeRequestSubChunkParts(-4);
            expect(terrain.result).toBe(SubChunkRequestResult.SUCCESS);
            // The payload is present and holds the block entities, none here; the terrain is not in it.
            expect(terrain.serializedSubChunk).toEqual(blockEntities);
            expect(terrain.serializedSubChunk).toHaveLength(0);
            const blobId = terrain.blobId;
            if (blobId === undefined) throw new Error('Cached terrain response did not include a blob id');

            const missing = new ClientCacheBlobStatusPacket();
            missing.missingIds = [blobId];
            expect(await bedrockChunksOf(cacheSession).answerBlobStatus(missing)).toBe(1);
            const missResponse = sentPackets.at(-1);
            if (!(missResponse instanceof ClientCacheMissResponsePacket)) {
                throw new Error('ClientCacheMissResponsePacket was not sent');
            }
            expect(missResponse.blobs).toEqual([{ blobId, blobData: terrainBytes }]);

            // A client that confirmed the blob is answered the same way: the payload stays.
            // A status that misses nothing is still answered, with no blobs: the answer is what
            // closes the client's cache transaction.
            const found = new ClientCacheBlobStatusPacket();
            found.foundIds = [blobId];
            expect(await bedrockChunksOf(cacheSession).answerBlobStatus(found)).toBe(0);
            const empty = sentPackets.at(-1);
            if (!(empty instanceof ClientCacheMissResponsePacket)) throw new Error('No empty miss response was sent');
            expect(empty.blobs).toEqual([]);
            const repeated = await entryOf();
            expect(repeated.blobId).toBe(blobId);
            expect(repeated.serializedSubChunk).toHaveLength(0);
        });
    });
});
