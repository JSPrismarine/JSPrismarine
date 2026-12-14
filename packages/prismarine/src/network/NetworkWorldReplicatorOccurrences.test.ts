import type { Logger } from '@jsprismarine/logger';
import { Vector3 } from '@jsprismarine/math';
import { ActorEvent, LevelEvent, LevelSoundEvent, PacketCompressionAlgorithm } from '@jsprismarine/minecraft';
import type { ProtocolCodec } from '@jsprismarine/protocol';
import { BatchCodec } from '@jsprismarine/protocol';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import ActorEventPacket from '@jsprismarine/protocol/bedrock/packet/ActorEventPacket';
import EmotePacket, { EmoteFlags } from '@jsprismarine/protocol/bedrock/packet/EmotePacket';
import BlockEventPacket from '@jsprismarine/protocol/bedrock/packet/BlockEventPacket';
import LevelEventPacket from '@jsprismarine/protocol/bedrock/packet/LevelEventPacket';
import LevelSoundEventPacket from '@jsprismarine/protocol/bedrock/packet/LevelSoundEventPacket';
import PlaySoundPacket from '@jsprismarine/protocol/bedrock/packet/PlaySoundPacket';
import SpawnParticleEffectPacket from '@jsprismarine/protocol/bedrock/packet/SpawnParticleEffectPacket';
import { describe, expect, it } from 'vitest';

import type Server from '../Server';
import type { Config } from '../config/Config';
import { inputContext } from '../testing/handlerContext.test.helper';
import { sealOccurrences } from '../testing/occurrences.test.helper';
import type { OccurrenceEntry } from '../world/changelog/ChangeEntry';
import { stubPlayerPort } from '../testing/playerPort.test.helper';
import { identityNamed } from '../testing/sessionIdentity.test.helper';
import { stub } from '../testing/stub.test.helper';
import { Dimensions } from '../world/DimensionType';
import { Position } from '../world/Position';
import type { World } from '../world/World';
import type { StoreActor } from '../entity/data/storeActors';
import type ClientConnection from './ClientConnection';
import Codec2193 from './codec/Codec2193';
import Codec2225 from './codec/Codec2225';
import PlaySoundHandler from '../input/handlers/PlaySoundHandler';
import { viewOf } from '../editions/bedrock/decoder/DecodeView';
import LevelSoundEventDecoder from '../editions/bedrock/decoder/LevelSoundEventDecoder';
import { NetworkWorldReplicator } from './NetworkWorldReplicator';
import type PlayerSession from '../player/PlayerSession';
import type { SessionPresenter, ShownSound } from '../player/presenter/SessionPresenter';

/**
 * The occurrences of a sealed tick, sent after it: who receives each, and how many times it is
 * encoded for them.
 */

/** A codec that counts the packets it prepares, which is one for each packet of each encode. */
const counting = (codec: ProtocolCodec) => {
    const counter = { encodes: 0 };
    const counted: ProtocolCodec = {
        ...codec,
        prepareOutbound: (packet) => {
            counter.encodes++;
            return codec.prepareOutbound(packet);
        }
    };
    return { codec: counted, counter };
};

/** A viewer at the origin, recording the packets sent to it alone and the shared frames. */
const viewer = (
    runtimeId: bigint,
    {
        codec = Codec2193,
        compressionAlgorithm = PacketCompressionAlgorithm.ZLIB,
        compressionThreshold = 256,
        tracked = []
    }: {
        codec?: ProtocolCodec;
        compressionAlgorithm?: PacketCompressionAlgorithm;
        compressionThreshold?: number;
        tracked?: bigint[];
    } = {}
) => {
    const sent: NetworkPacket[] = [];
    const frames: Buffer[] = [];
    const motions: Vector3[] = [];
    const session = stub<PlayerSession>({
        presenter: stub<SessionPresenter>({ edition: 'bedrock' }),
        sendMotion: async (motion: Vector3) => void motions.push(motion),
        runtimeId,
        isConnected: () => true,
        getViewPosition: () => new Position(0, 64, 0, stub<World>()),
        getViewDistance: () => 10,
        getConnection: () =>
            stub<ClientConnection>({
                codec,
                compressionAlgorithm,
                compressionThreshold,
                sendSharedBatch: async (content) => void frames.push(content),
                sendSharedBatchAsync: async (batch) => void frames.push((await batch).content)
            }),
        send: async (packet: NetworkPacket) => void sent.push(packet),
        tracks: (id: bigint) => tracked.includes(id)
    });
    return { session, sent, frames, motions };
};

const replicatorOver = (viewers: PlayerSession[], actors: ReadonlyMap<bigint, StoreActor> = new Map()) => {
    const world = stub<World>({
        getActor: (runtimeId) => actors.get(runtimeId) ?? null,
        getName: () => 'test',
        getDimension: () => Dimensions.Nether,
        getViewers: () => viewers,
        viewerOf: (runtimeId) => viewers.find((session) => session.runtimeId === runtimeId)
    });
    const server = stub<Server>({
        getConfig: () =>
            stub<Config>({
                getProximityBroadcast: () => true,
                getPacketCompressionLevel: () => 1
            }),
        getLogger: () => stub<Logger>({ verbose: () => {}, error: () => {} })
    });
    return new NetworkWorldReplicator(world, server);
};

describe('network', () => {
    describe('NetworkWorldReplicator occurrences', () => {
        /** One broadcast occurrence of each kind, all near the viewers and about an entity they all track. */
        const broadcasts: readonly OccurrenceEntry[] = [
            {
                kind: 'occurrence',
                occurrence: 'world-effect',
                data: { position: { x: 1, y: 64, z: 1 }, effect: LevelEvent.PARTICLES_CRIT, data: 0 }
            },
            {
                kind: 'occurrence',
                occurrence: 'block-sound',
                data: { x: 1, y: 64, z: 1, sound: LevelSoundEvent.HIT, block: 1, except: null, madeBy: null }
            },
            {
                kind: 'occurrence',
                occurrence: 'named-sound',
                data: { x: 1, y: 64, z: 1, name: 'random.chestopen', volume: 1, pitch: 1, madeBy: null }
            },
            {
                kind: 'occurrence',
                occurrence: 'named-particle',
                data: { x: 1, y: 64, z: 1, name: 'minecraft:crop_growth_emitter' }
            },
            {
                kind: 'occurrence',
                occurrence: 'actor-sound',
                data: { entity: 99n, x: 1, y: 64, z: 1, sound: LevelSoundEvent.AMBIENT, type: 'minecraft:cow' }
            },
            {
                kind: 'occurrence',
                occurrence: 'relayed-sound',
                data: {
                    sender: 99n,
                    x: 1,
                    y: 64,
                    z: 1,
                    sound: LevelSoundEvent.STEP,
                    data: -1,
                    type: 'minecraft:player',
                    baby: false,
                    global: false,
                    actor: 99n,
                    firedAt: null
                }
            },
            {
                kind: 'occurrence',
                occurrence: 'actor-event',
                data: { entity: 99n, event: ActorEvent.HURT_ANIMATION, data: 0 }
            },
            {
                kind: 'occurrence',
                occurrence: 'animate',
                data: { entity: 99n, action: 1, data: 0, swingSource: null }
            },
            {
                kind: 'occurrence',
                occurrence: 'emote',
                data: {
                    entity: 99n,
                    emote: '4c8ae710-df2e-47cd-814d-cc7bf21a3d67',
                    lengthTicks: 40,
                    xuid: '',
                    platformId: '',
                    flags: EmoteFlags.ServerSide
                }
            },
            {
                kind: 'occurrence',
                occurrence: 'status-effect',
                data: {
                    entity: 99n,
                    change: 'add',
                    effect: {
                        id: 'minecraft:speed',
                        amplifier: 0,
                        durationTicks: 100,
                        ambient: false,
                        showParticles: true,
                        showIcon: true
                    }
                }
            }
        ];

        it.each(broadcasts.map((entry) => [entry.occurrence, entry] as const))(
            'encodes one %s once for each codec and compression group of its audience',
            async (_kind, entry) => {
                // Six viewers in three groups: two protocol versions, and one viewer on the first
                // version that negotiated another compression.
                const older = counting(Codec2193);
                const newer = counting(Codec2225);
                const tracked = [99n];
                const viewers = [
                    viewer(1n, { codec: older.codec, tracked }),
                    viewer(2n, { codec: older.codec, tracked }),
                    viewer(3n, { codec: older.codec, tracked }),
                    viewer(4n, { codec: newer.codec, tracked }),
                    viewer(5n, { codec: newer.codec, tracked }),
                    viewer(6n, { codec: older.codec, compressionAlgorithm: PacketCompressionAlgorithm.NONE, tracked })
                ];
                const replicator = replicatorOver(viewers.map(({ session }) => session));

                sealOccurrences(replicator, entry);
                await replicator.flushOccurrences();

                expect(older.counter.encodes + newer.counter.encodes).toBe(3);
                expect(older.counter.encodes).toBe(2);
                for (const { frames, sent } of viewers) {
                    expect(frames).toHaveLength(1);
                    expect(sent).toHaveLength(0);
                }
                expect(viewers[1]!.frames).toStrictEqual(viewers[0]!.frames);
                expect(viewers[3]!.frames).toStrictEqual(viewers[4]!.frames);
            }
        );

        it.each([
            ['minecraft:item.bottle.fill', 'bottle.fill'],
            ['item.honeycomb.wax_on', 'copper.wax.on'],
            ['random.chestopen', 'random.chestopen']
        ])('plays the named sound %s as the Bedrock sound %s', async (name, bedrock) => {
            const one = viewer(1n);
            const replicator = replicatorOver([one.session]);

            sealOccurrences(replicator, {
                kind: 'occurrence',
                occurrence: 'named-sound',
                data: { x: 1, y: 64, z: 1, name, volume: 1, pitch: 1, madeBy: null }
            });
            await replicator.flushOccurrences();

            expect(one.sent).toHaveLength(1);
            const packet = one.sent[0];
            if (!(packet instanceof PlaySoundPacket)) throw new Error('expected a sound');
            expect(packet.name).toBe(bedrock);
            // Played once: a loop count of -1 repeats it until the client leaves, which a chest's
            // opening sound did.
            expect(packet.loopCount).toBe(0);
        });

        it('sends nothing until the flush, and each occurrence once', async () => {
            const one = viewer(1n);
            const replicator = replicatorOver([one.session]);

            sealOccurrences(replicator, {
                kind: 'occurrence',
                occurrence: 'world-effect',
                data: { position: null, effect: LevelEvent.START_RAINING, data: 100 }
            });
            expect(one.sent).toHaveLength(0);

            await replicator.flushOccurrences();
            await replicator.flushOccurrences();

            expect(one.sent).toHaveLength(1);
            const packet = one.sent[0];
            if (!(packet instanceof LevelEventPacket)) throw new Error('expected a level event');
            expect(packet.getPacketData()?.position).toBeNull();
        });

        describe('world-effect', () => {
            it('reaches the players near it, and every player for the whole world', async () => {
                const near = viewer(1n);
                const replicator = replicatorOver([near.session]);

                sealOccurrences(
                    replicator,
                    {
                        kind: 'occurrence',
                        occurrence: 'world-effect',
                        data: { position: { x: 4000, y: 64, z: 0 }, effect: LevelEvent.PARTICLES_CRIT, data: 0 }
                    },
                    {
                        kind: 'occurrence',
                        occurrence: 'world-effect',
                        data: { position: null, effect: LevelEvent.STOP_RAINING, data: 0 }
                    }
                );
                await replicator.flushOccurrences();

                expect(
                    near.sent.map((packet) => packet instanceof LevelEventPacket && packet.getPacketData()?.eventId)
                ).toStrictEqual([LevelEvent.STOP_RAINING]);
            });
        });

        describe('block-event', () => {
            it('reaches the players near the block with its type and value', async () => {
                const near = viewer(1n);
                const replicator = replicatorOver([near.session]);

                sealOccurrences(
                    replicator,
                    { kind: 'occurrence', occurrence: 'block-event', data: { x: 0, y: 64, z: 2, type: 1, value: 2 } },
                    { kind: 'occurrence', occurrence: 'block-event', data: { x: 4000, y: 64, z: 0, type: 1, value: 1 } }
                );
                await replicator.flushOccurrences();

                expect(near.sent).toHaveLength(1);
                const packet = near.sent[0];
                if (!(packet instanceof BlockEventPacket)) throw new Error('expected a block event');
                const data = packet.getPacketData();
                expect([data?.blockPosition.x, data?.blockPosition.y, data?.blockPosition.z]).toEqual([0, 64, 2]);
                expect([data?.eventType, data?.eventValue]).toEqual([1, 2]);
            });
        });

        describe('named-particle', () => {
            it("names the world's dimension and the point it appears at", async () => {
                const near = viewer(1n);
                const replicator = replicatorOver([near.session]);

                sealOccurrences(replicator, {
                    kind: 'occurrence',
                    occurrence: 'named-particle',
                    data: { x: 1.5, y: 64.5, z: 2.5, name: 'minecraft:crop_growth_emitter' }
                });
                await replicator.flushOccurrences();

                const packet = near.sent[0];
                if (!(packet instanceof SpawnParticleEffectPacket)) throw new Error('expected a particle');
                expect(packet.dimensionId).toBe(Dimensions.Nether.bedrockId);
                expect(packet.effectName).toBe('minecraft:crop_growth_emitter');
                expect(packet.position.getX()).toBe(1.5);
            });
        });

        describe('actor-event', () => {
            it("reaches the players tracking the entity and the entity's own client, and nobody else", async () => {
                const own = viewer(1n);
                const tracking = viewer(2n, { tracked: [1n] });
                const elsewhere = viewer(3n);
                const replicator = replicatorOver([own.session, tracking.session, elsewhere.session]);

                sealOccurrences(replicator, {
                    kind: 'occurrence',
                    occurrence: 'actor-event',
                    data: { entity: 1n, event: ActorEvent.FEED, data: 7 }
                });
                await replicator.flushOccurrences();

                // The trackers share one encode; the entity's own client is sent its own packet.
                const packet = own.sent[0];
                if (!(packet instanceof ActorEventPacket)) throw new Error('expected an actor event');
                expect([packet.runtimeEntityId, packet.event, packet.data]).toStrictEqual([1n, ActorEvent.FEED, 7]);
                expect(tracking.frames).toHaveLength(1);
                expect(elsewhere.frames).toHaveLength(0);
                expect(elsewhere.sent).toHaveLength(0);
            });

            it("sends an event's item as its runtime id in the viewer's protocol", async () => {
                const own = viewer(1n);
                const replicator = replicatorOver([own.session]);

                sealOccurrences(replicator, {
                    kind: 'occurrence',
                    occurrence: 'actor-event',
                    data: { entity: 1n, event: ActorEvent.FEED, data: 0, item: 'minecraft:iron_pickaxe' }
                });
                await replicator.flushOccurrences();

                const packet = own.sent[0];
                if (!(packet instanceof ActorEventPacket)) throw new Error('expected an actor event');
                expect(packet.data).toBe(Codec2193.itemData.table['minecraft:iron_pickaxe']?.runtime_id);
                expect(packet.data).not.toBe(0);
            });
        });

        describe('death', () => {
            /** A viewer of another edition, recording what its presenter is asked to show and the entities it drops and considers. */
            const javaViewer = (runtimeId: bigint, tracked: bigint[] = []) => {
                const shown: string[] = [];
                const session = stub<PlayerSession>({
                    presenter: stub<SessionPresenter>({
                        edition: 'java',
                        showEntityDying: async (id) => void shown.push(`dying ${id}`),
                        showEntityGone: async (id) => void shown.push(`gone ${id}`)
                    }),
                    runtimeId,
                    tracks: (id: bigint) => tracked.includes(id),
                    dropEntity: async (entity) => void shown.push(`drop ${entity.getRuntimeId()}`),
                    considerEntity: async (entity) => void shown.push(`consider ${entity.getRuntimeId()}`)
                });
                return { session, shown };
            };
            const death = (stage: 'dying' | 'gone' | 'revived'): OccurrenceEntry => ({
                kind: 'occurrence',
                occurrence: 'death',
                data: { entity: 1n, stage }
            });

            it("plays the dying to every client that tracks the entity in its own edition, and to the entity's own client", async () => {
                const ownShown: bigint[] = [];
                const own = viewer(1n);
                const ownSession = stub<PlayerSession>({
                    ...own.session,
                    runtimeId: 1n,
                    // Untracked, so only the path to the entity's own client can reach it.
                    tracks: () => false,
                    presenter: stub<SessionPresenter>({
                        edition: 'bedrock',
                        showEntityDying: async (id) => void ownShown.push(id)
                    })
                });
                const bedrock = viewer(2n, { tracked: [1n] });
                const java = javaViewer(3n, [1n]);
                const elsewhere = javaViewer(4n);
                const replicator = replicatorOver([ownSession, bedrock.session, java.session, elsewhere.session]);

                sealOccurrences(replicator, death('dying'));
                await replicator.flushOccurrences();

                expect(ownShown).toEqual([1n]);
                expect(bedrock.frames).toHaveLength(1);
                expect(java.shown).toEqual(['dying 1']);
                expect(elsewhere.shown).toEqual([]);
            });

            it('shows the body gone to the trackers that are not the Bedrock clients, which end the animation themselves', async () => {
                const bedrock = viewer(2n, { tracked: [1n] });
                const java = javaViewer(3n, [1n]);
                const replicator = replicatorOver([bedrock.session, java.session]);

                sealOccurrences(replicator, death('gone'));
                await replicator.flushOccurrences();

                expect(bedrock.frames).toHaveLength(0);
                expect(bedrock.sent).toHaveLength(0);
                expect(java.shown).toEqual(['gone 1']);
            });
        });

        describe('animate', () => {
            it('reaches the players tracking the animated player once each, and not the player', async () => {
                const own = viewer(1n, { tracked: [1n] });
                const tracking = viewer(2n, { tracked: [1n] });
                const elsewhere = viewer(3n);
                const replicator = replicatorOver([own.session, tracking.session, elsewhere.session]);

                sealOccurrences(replicator, {
                    kind: 'occurrence',
                    occurrence: 'animate',
                    data: { entity: 1n, action: 1, data: 2.5, swingSource: 'attack' }
                });
                await replicator.flushOccurrences();

                expect(tracking.frames).toHaveLength(1);
                expect(own.frames).toHaveLength(0);
                expect(own.sent).toHaveLength(0);
                expect(elsewhere.frames).toHaveLength(0);
            });
        });

        describe('impulse', () => {
            it("asks the client that owns the body's movement to take it, and nobody else", async () => {
                const owner = viewer(1n, { tracked: [1n] });
                const tracking = viewer(2n, { tracked: [1n] });
                const replicator = replicatorOver([owner.session, tracking.session]);

                sealOccurrences(replicator, {
                    kind: 'occurrence',
                    occurrence: 'impulse',
                    data: { entity: 1n, x: 0.4, y: 0.36, z: -0.2 }
                });
                expect(owner.motions).toHaveLength(0);
                await replicator.flushOccurrences();

                expect(owner.motions).toStrictEqual([new Vector3(0.4, 0.36, -0.2)]);
                expect(tracking.motions).toHaveLength(0);
                expect(tracking.frames).toHaveLength(0);
            });
        });

        describe('relayed-sound', () => {
            it("plays a client's sound to the players near it but the sender, with the bytes the client sent", async () => {
                // A step with a Fire At Position, from the client's own bytes, through the handler
                // and the log to the wire.
                const bytes = Buffer.concat([
                    Buffer.from([0x7b, 0x04]),
                    Buffer.from('step'),
                    Buffer.from([0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x80, 0x42, 0x00, 0x00, 0x00, 0x00]), // 0, 64, 0
                    Buffer.from([0x01]), // Data -1
                    Buffer.from([0x10]),
                    Buffer.from('minecraft:player'),
                    Buffer.from([0x00, 0x00]), // Is Baby, Is Global
                    Buffer.from([0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]), // Actor Unique Id, the sender
                    Buffer.from([0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]) // Fire At Position
                ]);
                const incoming = new LevelSoundEventPacket(bytes);
                incoming.decode();
                const sender = viewer(7n);
                const near = viewer(8n);
                const replicator = replicatorOver([sender.session, near.session]);
                const world = stub<World>({
                    relaySound: (sound) =>
                        sealOccurrences(replicator, { kind: 'occurrence', occurrence: 'relayed-sound', data: sound })
                });
                const session = stub<PlayerSession>({
                    presenter: stub<SessionPresenter>({ edition: 'bedrock' }),
                    runtimeId: 7n,
                    identity: identityNamed('tester'),
                    getPlayer: () => stubPlayerPort({ getPosition: () => new Position(0, 64, 0, world) }),
                    getWorld: () => world
                });
                const { context } = inputContext(session, { log: stub<Logger>({ verbose: () => {} }) });

                // Through the decoder and the intent handler, as the dispatcher runs them.
                for (const intent of new LevelSoundEventDecoder().decode(incoming, viewOf(context))) {
                    new PlaySoundHandler().handle(intent, context);
                }
                await replicator.flushOccurrences();

                expect(sender.sent).toHaveLength(0);
                const relayed = near.sent[0];
                if (!(relayed instanceof LevelSoundEventPacket)) throw new Error('expected a sound');
                relayed.encode();
                expect(relayed.getBuffer()).toEqual(bytes);
            });
        });

        describe('emote', () => {
            it('reaches the players tracking the player as a packet encoded from its own fields', async () => {
                // Not the bytes the client sent: the account and the flag are the server's.
                const tracking = viewer(2n, { tracked: [1n] });
                const elsewhere = viewer(3n);
                const replicator = replicatorOver([tracking.session, elsewhere.session]);
                const data = {
                    entity: 1n,
                    emote: '4c8ae710-df2e-47cd-814d-cc7bf21a3d67',
                    lengthTicks: 40,
                    xuid: 'steve-xuid',
                    platformId: 'p',
                    // The client's flags; the encoder adds the server's own.
                    flags: EmoteFlags.MuteChat
                };

                sealOccurrences(replicator, { kind: 'occurrence', occurrence: 'emote', data });
                await replicator.flushOccurrences();

                const expected = Object.assign(new EmotePacket(), {
                    actorRuntimeId: 1n,
                    emoteId: data.emote,
                    emoteLengthTicks: 40,
                    xuid: 'steve-xuid',
                    platformId: 'p',
                    flags: EmoteFlags.MuteChat | EmoteFlags.ServerSide
                });
                const decoder = BatchCodec.compressed({ algorithm: PacketCompressionAlgorithm.ZLIB, threshold: 256 });
                const [frame] = tracking.frames;
                if (frame === undefined) throw new Error('nothing relayed');
                expect(decoder.decode(frame)).toStrictEqual([expected.encodeTransient()]);
                expect(elsewhere.frames).toHaveLength(0);
            });
        });

        describe('actor-sound', () => {
            it('attributes a mob sound to the mob that made it, and a player sound to no type', async () => {
                // A player's client plays its own player sounds, and naming the player type
                // plays them twice.
                const near = viewer(1n);
                const replicator = replicatorOver([near.session]);

                sealOccurrences(
                    replicator,
                    {
                        kind: 'occurrence',
                        occurrence: 'actor-sound',
                        data: {
                            entity: 2n,
                            x: 1,
                            y: 64,
                            z: 1,
                            sound: LevelSoundEvent.AMBIENT,
                            type: 'minecraft:zombie'
                        }
                    },
                    {
                        kind: 'occurrence',
                        occurrence: 'actor-sound',
                        data: {
                            entity: 1n,
                            x: 1,
                            y: 64,
                            z: 1,
                            sound: LevelSoundEvent.ATTACK_STRONG,
                            type: 'minecraft:player'
                        }
                    }
                );
                await replicator.flushOccurrences();

                const sounds = near.sent.filter((packet) => packet instanceof LevelSoundEventPacket);
                expect(sounds.map((packet) => [packet.entityType, packet.entityUniqueId])).toStrictEqual([
                    ['minecraft:zombie', 2n],
                    ['', 1n]
                ]);
            });
        });

        describe('sounds for another edition', () => {
            /** A Java viewer at `x` along the axis, recording the sounds its presenter is asked to play. */
            const javaListener = (runtimeId: bigint, x = 0) => {
                const played: ShownSound[] = [];
                const session = stub<PlayerSession>({
                    presenter: stub<SessionPresenter>({
                        edition: 'java',
                        playSound: async (sound) => void played.push(sound),
                        showEntityDying: async () => {}
                    }),
                    runtimeId,
                    tracks: () => false,
                    isConnected: () => true,
                    getViewPosition: () => new Position(x, 64, 0, stub<World>()),
                    getViewDistance: () => 10,
                    getConnection: () => stub<ClientConnection>({ codec: Codec2193 }),
                    send: async () => {}
                });
                return { session, played };
            };
            const sounds: readonly OccurrenceEntry[] = [
                {
                    kind: 'occurrence',
                    occurrence: 'actor-sound',
                    data: { entity: 99n, x: 1, y: 64, z: 1, sound: LevelSoundEvent.HURT, type: 'minecraft:zombie' }
                },
                {
                    kind: 'occurrence',
                    occurrence: 'block-sound',
                    data: { x: 3, y: 64, z: 4, sound: LevelSoundEvent.PLACE, block: 42, except: null, madeBy: null }
                },
                {
                    kind: 'occurrence',
                    occurrence: 'named-sound',
                    data: { x: 1, y: 64, z: 1, name: 'random.chestopen', volume: 0.5, pitch: 2, madeBy: null }
                }
            ];

            it('hands each sound once to every Java client near it, and the Bedrock clients their packets', async () => {
                const bedrock = viewer(1n);
                const java = javaListener(2n);
                const far = javaListener(3n, 10_000);
                const replicator = replicatorOver([bedrock.session, java.session, far.session]);

                sealOccurrences(replicator, ...sounds);
                await replicator.flushOccurrences();

                // Every client plays the hurt sound with the hurt it is shown, and is sent none.
                expect(bedrock.frames).toHaveLength(sounds.length - 1);
                expect(java.played).toEqual([
                    { kind: 'block', event: LevelSoundEvent.PLACE, block: 42, x: 3.5, y: 64.5, z: 4.5 },
                    { kind: 'named', name: 'random.chestopen', volume: 0.5, pitch: 2, x: 1, y: 64, z: 1 }
                ]);
                expect(far.played).toEqual([]);
            });

            it('plays a dying entity its death sound to the Java clients near it, and to no Bedrock client', async () => {
                const bedrock = viewer(1n, { tracked: [5n] });
                const java = javaListener(2n);
                const zombie = stub<StoreActor>({
                    getType: () => 'minecraft:zombie',
                    getPosition: () => new Position(1, 64, 2, stub<World>())
                });
                const replicator = replicatorOver([bedrock.session, java.session], new Map([[5n, zombie]]));

                sealOccurrences(replicator, {
                    kind: 'occurrence',
                    occurrence: 'death',
                    data: { entity: 5n, stage: 'dying' }
                });
                await replicator.flushOccurrences();

                expect(java.played).toEqual([
                    { kind: 'entity', event: LevelSoundEvent.DEATH, entityType: 'minecraft:zombie', x: 1, y: 64, z: 2 }
                ]);
                expect(bedrock.sent.filter((packet) => packet instanceof LevelSoundEventPacket)).toEqual([]);
            });

            it("plays a step to the Java clients near the walker but the walker's own, and to no Bedrock client", async () => {
                const bedrock = viewer(1n);
                const walker = javaListener(2n);
                const java = javaListener(3n);
                const far = javaListener(4n, 10_000);
                const replicator = replicatorOver([bedrock.session, walker.session, java.session, far.session]);
                const carpet = { kind: 'block', block: 7, muffled: false } as const;
                const under = { kind: 'block', block: 42, muffled: true } as const;

                sealOccurrences(replicator, {
                    kind: 'occurrence',
                    occurrence: 'step',
                    data: { entity: 2n, x: 1, y: 64, z: 1, type: 'minecraft:player', sounds: [carpet, under] }
                });
                await replicator.flushOccurrences();

                expect(java.played).toEqual([
                    { kind: 'step', entityType: 'minecraft:player', sound: carpet, x: 1, y: 64, z: 1 },
                    { kind: 'step', entityType: 'minecraft:player', sound: under, x: 1, y: 64, z: 1 }
                ]);
                expect(walker.played).toEqual([]);
                expect(far.played).toEqual([]);
                expect(bedrock.frames).toHaveLength(0);
            });

            it("relays a Bedrock client's step to the Bedrock clients only, since a Java client is sent the server's", async () => {
                const sender = viewer(1n);
                const bedrock = viewer(2n);
                const java = javaListener(3n);
                const replicator = replicatorOver([sender.session, bedrock.session, java.session]);

                sealOccurrences(replicator, {
                    kind: 'occurrence',
                    occurrence: 'relayed-sound',
                    data: {
                        sender: 1n,
                        x: 0,
                        y: 64,
                        z: 0,
                        sound: LevelSoundEvent.STEP,
                        data: 42,
                        type: 'minecraft:player',
                        baby: false,
                        global: false,
                        actor: 1n,
                        firedAt: null
                    }
                });
                await replicator.flushOccurrences();

                expect(bedrock.frames).toHaveLength(1);
                expect(java.played).toEqual([]);
            });

            it('tells a Java client who made a block sound, so its presenter can leave out its own', async () => {
                const placer = javaListener(1n);
                const replicator = replicatorOver([placer.session]);

                sealOccurrences(replicator, {
                    kind: 'occurrence',
                    occurrence: 'block-sound',
                    data: { x: 0, y: 64, z: 0, sound: LevelSoundEvent.PLACE, block: 42, except: null, madeBy: 1n }
                });
                await replicator.flushOccurrences();

                expect(placer.played).toEqual([
                    { kind: 'block', event: LevelSoundEvent.PLACE, block: 42, x: 0.5, y: 64.5, z: 0.5, madeBy: 1n }
                ]);
            });

            it("leaves out the player whose own client plays a block's sound or made a relayed one", async () => {
                const placer = javaListener(1n);
                const other = javaListener(2n);
                const replicator = replicatorOver([placer.session, other.session]);

                sealOccurrences(
                    replicator,
                    {
                        kind: 'occurrence',
                        occurrence: 'block-sound',
                        data: { x: 0, y: 64, z: 0, sound: LevelSoundEvent.PLACE, block: 42, except: 1n, madeBy: null }
                    },
                    {
                        kind: 'occurrence',
                        occurrence: 'relayed-sound',
                        data: {
                            sender: 1n,
                            x: 0,
                            y: 64,
                            z: 0,
                            sound: LevelSoundEvent.BREAK,
                            data: 42,
                            type: 'minecraft:player',
                            baby: false,
                            global: false,
                            actor: 1n,
                            firedAt: null
                        }
                    }
                );
                await replicator.flushOccurrences();

                expect(placer.played).toEqual([]);
                expect(other.played).toEqual([
                    { kind: 'block', event: LevelSoundEvent.PLACE, block: 42, x: 0.5, y: 64.5, z: 0.5 },
                    {
                        kind: 'entity',
                        event: LevelSoundEvent.BREAK,
                        entityType: 'minecraft:player',
                        block: 42,
                        x: 0,
                        y: 64,
                        z: 0
                    }
                ]);
            });
        });

        describe('block-sound', () => {
            it('plays at the center of the block to everyone near but the player it names', async () => {
                // The one striking a block, whose client plays its own hits.
                const striker = viewer(1n);
                const neighbor = viewer(2n);
                const replicator = replicatorOver([striker.session, neighbor.session]);

                sealOccurrences(replicator, {
                    kind: 'occurrence',
                    occurrence: 'block-sound',
                    data: { x: 3, y: 64, z: 4, sound: LevelSoundEvent.HIT, block: 42, except: 1n, madeBy: 1n }
                });
                await replicator.flushOccurrences();

                expect(striker.sent).toHaveLength(0);
                const packet = neighbor.sent[0];
                if (!(packet instanceof LevelSoundEventPacket)) throw new Error('expected a sound');
                expect([packet.positionX, packet.positionY, packet.positionZ]).toStrictEqual([3.5, 64.5, 4.5]);
                expect(packet.extraData).toBe(42);
            });
        });
    });
});
