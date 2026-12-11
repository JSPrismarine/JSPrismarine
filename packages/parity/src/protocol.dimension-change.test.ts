import BinaryStream from '@jsprismarine/binaryutils';
import Codec2193 from '@jsprismarine/prismarine/network/codec/Codec2193';
import Codec2225 from '@jsprismarine/prismarine/network/codec/Codec2225';
import { registeredCodecs } from '@jsprismarine/prismarine/network/codec/CodecRegistry';
import type { Arrival } from '@jsprismarine/prismarine/player/PlayerSession';
import { fakePlayer } from '@jsprismarine/prismarine/testing/fakePlayer.test.helper';
import { stub } from '@jsprismarine/prismarine/testing/stub.test.helper';
import Chunk from '@jsprismarine/prismarine/world/chunk/Chunk';
import { dimensionTypeOf, Dimensions, FIRST_CUSTOM_DIMENSION_ID } from '@jsprismarine/prismarine/world/DimensionType';
import type { DimensionType } from '@jsprismarine/prismarine/world/DimensionType';
import { Position } from '@jsprismarine/prismarine/world/Position';
import type { ShownEntity } from '@jsprismarine/prismarine/world/ShownActor';
import type { Level } from '@jsprismarine/prismarine/world/Level';
import type { World } from '@jsprismarine/prismarine/world/World';
import type { NetworkPacket, ProtocolCodec } from '@jsprismarine/protocol';
import ChangeDimensionPacket from '@jsprismarine/protocol/bedrock/packet/ChangeDimensionPacket';
import LevelChunkPacket from '@jsprismarine/protocol/bedrock/packet/LevelChunkPacket';
import type { DimensionDefinitionFields } from '@jsprismarine/protocol/bedrock/wire/structures/DimensionDefinition';
import {
    readDimensionDefinition,
    writeDimensionDefinition
} from '@jsprismarine/protocol/bedrock/wire/structures/DimensionDefinition';
import UUID from '@jsprismarine/protocol/bedrock/structure/UUID';
import { beforeAll, describe, expect, it } from 'vitest';

import { FAMILIES } from './families.ts';
import { reportParityProgress } from './progress.ts';
import { parityCase, reportParityCases } from './trackerCases.ts';

/**
 * The portal note's `protocol.dimension-change` row: the packet sequence
 * `PlayerSession.changeWorld` sends a client, captured from a `fakePlayer()` run, encodes
 * through every registered codec and decodes back to the same data, and the
 * `DimensionDefinition` cloud fields travel at protocol 2225 only.
 *
 * `changeWorld` is the whole server side of a dimension change, so a packet it sends that one
 * codec cannot carry, or carries differently from how it reads, is a client of that version
 * stuck on the loading screen. The row asks each codec for the packet's wire id, encodes with
 * that codec's context, decodes the bytes through the same codec and re-encodes them, so a
 * layout that reads fewer bytes than it writes fails here rather than on a real client.
 */

/**
 * A destination world of one dimension, whose chunks are empty and carry that dimension, in the
 * level the player is in, as a portal's destination is. Its border is the one the player's world
 * has, Java's default.
 */
const worldOf = (dimension: DimensionType, level: Level, border: ReturnType<World['getWorldBorder']>): World =>
    stub<World>({
        getName: () => `${dimension.name} world`,
        getDimension: () => dimension,
        getLevel: () => level,
        getSeaLevel: () => 63,
        getWorldBorder: () => border,
        addPlayer: async () => {},
        broadcastMove: async () => {},
        getSpawnPosition: async () => new Position(8, 70, 8, target()),
        getChunk: async (x, z) => new Chunk(x, z, new Map(), dimension)
    });

let destination: World | undefined;
const target = (): World => {
    if (destination === undefined) throw new Error('the capture has not built its destination yet');
    return destination;
};

/**
 * Every packet `changeWorld` sends for an Overworld to a destination change, then the arrival
 * chunk the change queued, in the order the client receives them.
 */
const captureSequence = async (dimension: DimensionType = Dimensions.Nether): Promise<NetworkPacket<unknown>[]> => {
    destination = undefined;
    const { session, player, sent, level, world } = fakePlayer();
    destination = worldOf(dimension, level, world.getWorldBorder());
    // A tracked mob in the world being left, so the change has an actor to remove.
    await session.considerEntity(
        stub<ShownEntity>({
            getRuntimeId: () => player.getRuntimeId() + 1_000_000n,
            getPosition: () => new Position(4, 64, 4, session.getWorld()),
            getTrackingRange: () => 8,
            spawnTo: async () => {}
        })
    );
    // A plain `Vector3`, which is what the packet carries. A `Position` would drag its world into
    // the data comparison.
    const position = Position.fromObject({ x: 100.5, y: 70, z: -20.5 });
    const arrival: Arrival = { world: target(), position, yaw: 90, pitch: 10 };
    sent.length = 0;

    await session.changeWorld(arrival);
    await session.deliver(6, -2);
    // The session holds the arrival columns until the client reports the change's loading
    // screen opened, so the capture reports it the way the client would.
    const pending = session.pendingDimensionChange();
    if (pending === undefined) throw new Error('changeWorld left no pending dimension change');
    await session.releaseArrivalChunks(pending.loadingScreenId);

    // `sent` collects whatever the connection stub was handed; the session only hands it packets.
    const packets: NetworkPacket<unknown>[] = sent;
    return packets;
};

/** One codec's round trip of one packet: the bytes it wrote, the data it read back, and the bytes it wrote again. */
interface RoundTrip {
    readonly bytes: Buffer;
    readonly data: unknown;
    readonly reencoded: Buffer;
}

const roundTrip = (codec: ProtocolCodec, packet: NetworkPacket<unknown>): RoundTrip => {
    const name = packet.getName();
    const netId = codec.netIdOf(name);
    expect(netId, `protocol ${codec.protocolVersion} has no id for ${name}`).toBeDefined();

    const outbound = codec.prepareOutbound(packet);
    outbound.setNetId(netId!);
    outbound.encode(codec.context);
    const bytes = Buffer.from(outbound.getBuffer());

    const inbound = codec.createPacket(netId!, bytes);
    expect(inbound, `protocol ${codec.protocolVersion} builds no ${name}`).not.toBeNull();
    inbound!.decode(codec.context);
    expect(inbound!.feof(), `${name} left bytes unread at protocol ${codec.protocolVersion}`).toBe(true);

    inbound!.encode(codec.context);
    return { bytes, data: inbound!.getPacketData(), reencoded: Buffer.from(inbound!.getBuffer()) };
};

/**
 * The data a `ChangeDimension` carries once its position has been through the wire.
 *
 * The position is three float32s, so a coordinate such as the eye height 71.62 reads back as
 * the nearest float32, 71.62000274658203. The row asserts what the wire can carry, which is
 * `Math.fround` of each coordinate, and leaves every other field as the server set it.
 */
const withFloat32Position = (sent: object): object => {
    if (!('position' in sent) || typeof sent.position !== 'object' || sent.position === null) return sent;
    const position: Record<string, unknown> = {};
    for (const [axis, value] of Object.entries(sent.position)) {
        position[axis] = typeof value === 'number' ? Math.fround(value) : value;
    }
    return { ...sent, position };
};

const matchesPacketData = (actual: unknown, expected: object): boolean => {
    try {
        expect(actual).toMatchObject(expected);
        return true;
    } catch {
        return false;
    }
};

describe(FAMILIES.protocolDimensionChange, () => {
    const codecs = registeredCodecs;
    let sequence: NetworkPacket<unknown>[] = [];
    let customSequence: NetworkPacket<unknown>[] = [];
    let names: string[] = [];
    const customDimension = dimensionTypeOf(Dimensions.Overworld.java, 'client_e2e:custom', FIRST_CUSTOM_DIMENSION_ID);

    beforeAll(async () => {
        sequence = await captureSequence();
        customSequence = await captureSequence(customDimension);
        names = sequence.map((packet) => packet.getName());
    });

    it('captures the sequence the client expects, with the arrival chunk carrying the target dimension', () => {
        expect(names).toContain('RemoveActorPacket');
        expect(names.indexOf('ChangeDimensionPacket')).toBeGreaterThan(names.indexOf('RemoveActorPacket'));
        // As every pinned server's `change-dimension` exchange has it: the ack after the change,
        // and neither `StopSound` nor `PlayStatus`.
        expect(names.indexOf('PlayerActionPacket')).toBeGreaterThan(names.indexOf('ChangeDimensionPacket'));
        expect(names.indexOf('NetworkChunkPublisherUpdatePacket')).toBeGreaterThan(names.indexOf('PlayerActionPacket'));
        expect(names).not.toContain('StopSoundPacket');
        expect(names).not.toContain('PlayStatusPacket');

        const change = sequence.find((packet) => packet instanceof ChangeDimensionPacket);
        expect(change?.getPacketData()?.dimension).toBe(Dimensions.Nether.bedrockId);
        const chunks = sequence.filter((packet) => packet instanceof LevelChunkPacket);
        expect(chunks.length).toBeGreaterThan(0);
        expect(chunks.every((packet) => packet.getPacketData()?.dimension === Dimensions.Nether.bedrockId)).toBe(true);
    });

    it('sends the assigned custom id in the change and its arrival chunks', () => {
        const change = customSequence.find((packet) => packet instanceof ChangeDimensionPacket);
        expect(change?.getPacketData()?.dimension).toBe(FIRST_CUSTOM_DIMENSION_ID);

        const chunks = customSequence.filter((packet) => packet instanceof LevelChunkPacket);
        expect(chunks.length).toBeGreaterThan(0);
        expect(chunks.every((packet) => packet.getPacketData()?.dimension === FIRST_CUSTOM_DIMENSION_ID)).toBe(true);

        for (const codec of codecs) {
            const cases: ReturnType<typeof parityCase>[] = [];
            for (const packet of [change, ...chunks]) {
                if (packet === undefined) continue;
                const trip = roundTrip(codec, packet);
                const matched =
                    trip.reencoded.equals(trip.bytes) &&
                    matchesPacketData(trip.data, { dimension: FIRST_CUSTOM_DIMENSION_ID });
                cases.push(
                    parityCase(
                        `custom-dimension:${codec.protocolVersion}/${packet.getName()}`,
                        packet.getName(),
                        `Assigned custom dimension id · protocol ${codec.protocolVersion}`,
                        matched
                    )
                );
                expect(trip.reencoded, `${packet.getName()} at protocol ${codec.protocolVersion}`).toStrictEqual(
                    trip.bytes
                );
                expect(trip.data, `${packet.getName()} at protocol ${codec.protocolVersion}`).toMatchObject({
                    dimension: FIRST_CUSTOM_DIMENSION_ID
                });
            }
            reportParityCases(FAMILIES.protocolDimensionChange, import.meta.filename, cases);
        }
    });

    it('registers both codecs this row compares', () => {
        expect(codecs.map((codec) => codec.protocolVersion)).toEqual(
            expect.arrayContaining([Codec2193.protocolVersion, Codec2225.protocolVersion])
        );
    });

    for (const codec of codecs) {
        describe(`protocol ${codec.protocolVersion}`, () => {
            it('encodes every packet of the sequence and decodes it back to the same bytes and data', () => {
                const comparisons = sequence.map((packet) => {
                    const sent = packet.getPacketData();
                    const trip = roundTrip(codec, packet);
                    const expected =
                        sent !== null && typeof sent === 'object'
                            ? packet instanceof ChangeDimensionPacket
                                ? withFloat32Position(sent)
                                : sent
                            : undefined;
                    const matched =
                        trip.reencoded.equals(trip.bytes) &&
                        (expected === undefined || matchesPacketData(trip.data, expected));
                    return { packet, sent, trip, matched };
                });
                reportParityCases(
                    FAMILIES.protocolDimensionChange,
                    import.meta.filename,
                    comparisons.map(({ packet, matched }) =>
                        parityCase(
                            `sequence:${codec.protocolVersion}/${packet.getName()}`,
                            packet.getName(),
                            `Dimension-change packet round trip · protocol ${codec.protocolVersion}`,
                            matched
                        )
                    )
                );

                for (const { packet, sent, trip } of comparisons) {
                    expect(trip.reencoded, packet.getName()).toStrictEqual(trip.bytes);
                    // Every field the server set reads back equal. A version may append a gated
                    // field the server never set, such as `LevelChunk`'s `isClientBiomeUpdate` at
                    // 2225, which reads back as its fallback. The two field-style packets,
                    // RemoveActor and StopSound, keep their data on the instance rather than in a
                    // payload, so the byte comparison above is their whole check.
                    if (sent === null) continue;
                    expect(typeof sent, packet.getName()).toBe('object');
                    if (typeof sent !== 'object') continue;
                    expect(trip.data, packet.getName()).toMatchObject(
                        packet instanceof ChangeDimensionPacket ? withFloat32Position(sent) : sent
                    );
                }
            });
        });
    }

    it('reads through a later codec everything an earlier codec reads, equal', () => {
        const ascending = [...codecs].sort((a, b) => a.protocolVersion - b.protocolVersion);
        const cases: ReturnType<typeof parityCase>[] = [];
        for (const packet of sequence) {
            if (packet.getPacketData() === null) continue;
            let earlier: object | undefined;
            for (const codec of ascending) {
                const { data } = roundTrip(codec, packet);
                expect(typeof data, packet.getName()).toBe('object');
                if (typeof data !== 'object' || data === null) continue;
                if (earlier !== undefined) {
                    cases.push(
                        parityCase(
                            `cross-codec:${codec.protocolVersion}/${packet.getName()}`,
                            packet.getName(),
                            `Later protocol preserves fields read by earlier codecs · ${codec.protocolVersion}`,
                            matchesPacketData(data, earlier)
                        )
                    );
                    expect(data, packet.getName()).toMatchObject(earlier);
                }
                earlier = data;
            }
        }
        reportParityCases(FAMILIES.protocolDimensionChange, import.meta.filename, cases);
    });

    describe('DimensionDefinition', () => {
        const definition: DimensionDefinitionFields = {
            minimumY: -64,
            heightRange: 384,
            generatorType: 1,
            dimensionType: 1000,
            packId: new UUID(0x0f1e2d3c4b5a6978n, 0x8796a5b4c3d2e1f0n),
            defaultBiome: 'minecraft:plains',
            cloudHeight: 192,
            renderClouds: true
        };

        const through = (protocolVersion: number): { bytes: Buffer; read: DimensionDefinitionFields } => {
            const stream = new BinaryStream();
            writeDimensionDefinition(stream, definition, protocolVersion);
            const bytes = stream.getBuffer();
            const reader = new BinaryStream(bytes);
            const read = readDimensionDefinition(reader, protocolVersion);
            expect(reader.feof(), `protocol ${protocolVersion} left bytes unread`).toBe(true);
            return { bytes, read };
        };

        it('round-trips the cloud fields at protocol 2225', () => {
            const found = through(Codec2225.protocolVersion).read;
            reportParityCases(FAMILIES.protocolDimensionChange, import.meta.filename, [
                parityCase(
                    'dimension-definition:cloud-fields/2225',
                    'DimensionDefinition cloud fields',
                    'Bedrock protocol 2225 dimension definition',
                    matchesPacketData(found, definition)
                )
            ]);
            expect(found).toEqual(definition);
        });

        it('leaves the cloud fields off the wire at protocol 2193 and reads their fallbacks back', () => {
            const { bytes, read } = through(Codec2193.protocolVersion);
            const expected = { ...definition, cloudHeight: 0, renderClouds: false };
            reportParityCases(FAMILIES.protocolDimensionChange, import.meta.filename, [
                parityCase(
                    'dimension-definition:cloud-fields/2193',
                    'DimensionDefinition legacy fallback fields',
                    'Bedrock protocol 2193 omits cloud fields',
                    matchesPacketData(read, expected) && bytes.length < through(Codec2225.protocolVersion).bytes.length
                )
            ]);
            expect(read).toEqual(expected);
            expect(bytes.length).toBeLessThan(through(Codec2225.protocolVersion).bytes.length);
        });
    });

    it('reports how long the captured sequence is', () => {
        reportParityProgress(FAMILIES.protocolDimensionChange, {
            packets: sequence.length,
            packetTypes: new Set(names).size,
            codecs: codecs.length
        });
        expect(sequence.length).toBeGreaterThan(0);
    });
});
