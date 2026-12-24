import type { Logger } from '@jsprismarine/logger';
import { Vector3 } from '@jsprismarine/math';
import { describe, expect, it, vi } from 'vitest';
import type { ProtocolCodec } from '@jsprismarine/protocol';

import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import type Server from '../Server';
import type { Config } from '../config/Config';
import { stub } from '../testing/stub.test.helper';
import type { World } from '../world/World';
import type Chunk from '../world/chunk/Chunk';
import { Position } from '../world/Position';
import type ClientConnection from './ClientConnection';
import type PlayerSession from '../player/PlayerSession';
import type { SessionPresenter, ShownBlockChange } from '../player/presenter/SessionPresenter';
import Codec2193 from './codec/Codec2193';
import Codec2225 from './codec/Codec2225';
import { NetworkWorldReplicator } from './NetworkWorldReplicator';
import { PacketCompressionAlgorithm } from '@jsprismarine/minecraft';
import { BatchCodec, blockRuntimeId } from '@jsprismarine/protocol';
import UpdateBlockPacket, {
    UpdateBlockFlagsType,
    UpdateBlockLayerType
} from '@jsprismarine/protocol/bedrock/packet/UpdateBlockPacket';
import UpdateSubChunkBlocksPacket from '@jsprismarine/protocol/bedrock/packet/UpdateSubChunkBlocksPacket';
import NetworkBinaryStream from '@jsprismarine/protocol/NetworkBinaryStream';
import { readPacketId } from '@jsprismarine/protocol/NetworkPacket';
import { PacketIdentifier } from '@jsprismarine/protocol';
import { isInView } from '../world/Proximity';
import { blockEntry, sealBlockWrite, sealEntries } from '../testing/sealedBlocks.test.helper';

/** Viewers' sessions and the block updates the replicator batches for each. */
const replicatorFor = (
    viewers: readonly {
        readonly x: number;
        readonly z: number;
        readonly viewDistance: number;
        /** Makes the viewer a Java client, whose presenter's block changes land here. */
        readonly shown?: ShownBlockChange[][];
    }[],
    codec: ProtocolCodec | ((viewerIndex: number) => ProtocolCodec) = Codec2225,
    compression: (viewerIndex: number) => { algorithm: PacketCompressionAlgorithm; threshold: number } = () => ({
        algorithm: PacketCompressionAlgorithm.ZLIB,
        threshold: 256
    }),
    fullFlushFragments = false,
    /** What the world's loaded chunks hold, by `x,y,z` and then layer; air where it says nothing. */
    standing: ReadonlyMap<string, readonly number[]> = new Map()
) => {
    const world = stub<World>({ getName: () => 'test' });
    const batches = viewers.map((): Buffer[] => []);
    const players = viewers.map((viewer, index) => {
        const viewerCodec = typeof codec === 'function' ? codec(index) : codec;
        const { algorithm, threshold } = compression(index);
        const connection = stub<ClientConnection>({
            codec: viewerCodec,
            compressionAlgorithm: algorithm,
            compressionThreshold: threshold,
            sendSharedBatch: async (content) => void batches[index]!.push(content)
        });
        const { shown } = viewer;
        const presenter =
            shown === undefined
                ? stub<SessionPresenter>({ edition: 'bedrock' })
                : stub<SessionPresenter>({
                      edition: 'java',
                      showBlocks: async (changes) => void shown.push([...changes])
                  });
        return stub<PlayerSession>({
            presenter,
            getConnection: () => connection,
            getViewPosition: () => new Position(viewer.x, 64, viewer.z, world),
            getViewDistance: () => viewer.viewDistance
        });
    });
    const air = BlockRuntimeIds.getByName('minecraft:air');
    const visibleWorld = stub<World>({
        getName: () => 'test',
        getViewers: () => players,
        getLoadedChunk: () =>
            stub<Chunk>({
                getBlockRuntimeId: (x, y, z, layer = 0) => standing.get(`${x},${y},${z}`)?.[layer] ?? air,
                // No block here has a block entity, so a Java viewer is sent no shulker box facing.
                getBlockEntity: () => null
            })
    });
    const server = stub<Server>({
        getConfig: () =>
            stub<Config>({
                getProximityBroadcast: () => true,
                getPacketCompressionLevel: () => 1,
                getPacketCompressionThreshold: () => 256,
                getPacketFullFlushFragments: () => fullFlushFragments
            }),
        getLogger: () => stub<Logger>({ error: () => {}, verbose: () => {} })
    });

    return { batches, players, replicator: new NetworkWorldReplicator(visibleWorld, server) };
};

/** One block change as the client receives it, whichever of the two packets carried it. */
interface ReceivedUpdate {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly runtimeId: number;
    readonly flags: number;
}

/** Every packet the batches hold, in order, decoded as whichever of the two it is. */
const packetsIn = (batches: readonly Buffer[]) =>
    batches.flatMap((batch) =>
        BatchCodec.compressed({ algorithm: PacketCompressionAlgorithm.ZLIB })
            .decode(batch)
            .map((packetBytes) => {
                if (readPacketId(packetBytes) === PacketIdentifier.UPDATE_SUB_CHUNK_BLOCKS) {
                    const stream = new NetworkBinaryStream(Buffer.from(packetBytes));
                    return { kind: 'sub-chunk' as const, data: new UpdateSubChunkBlocksPacket().deserialize(stream) };
                }

                const packet = new UpdateBlockPacket(packetBytes);
                packet.decode();
                return { kind: 'block' as const, packet };
            })
    );

/** Decodes every block change sent in one player's batches, in packet order. */
const updatesIn = (batches: readonly Buffer[]): ReceivedUpdate[] =>
    packetsIn(batches).flatMap((decoded): ReceivedUpdate[] => {
        if (decoded.kind === 'block') {
            const { x, y, z, blockRuntimeId, flags } = decoded.packet;
            return [{ x, y, z, runtimeId: blockRuntimeId, flags }];
        }

        return decoded.data.blocksChanged.standards.map((info) => ({
            x: info.position.x,
            y: info.position.y,
            z: info.position.z,
            runtimeId: info.runtimeId,
            flags: info.updateFlags
        }));
    });

describe('NetworkWorldReplicator block changes', () => {
    it('asks the client to update neighboring block visuals', async () => {
        const { batches, replicator } = replicatorFor([{ x: 8, z: 8, viewDistance: 4 }]);
        const fireRuntimeId = BlockRuntimeIds.tryGetByState('minecraft:fire', { age: 0 });
        if (fireRuntimeId === null) throw new Error('minecraft:fire age 0 must be in the block palette');

        sealBlockWrite(replicator, new Vector3(8, 64, 8), fireRuntimeId);
        await replicator.flushBlockChanges();

        const [update] = updatesIn(batches[0]!);
        if (update === undefined) throw new Error('Expected one block update');

        expect(update.runtimeId).toBe(fireRuntimeId >>> 0);
        expect(update.flags).toBe(UpdateBlockFlagsType.Neighbors | UpdateBlockFlagsType.Network);
    });

    it('matches the exact view test at chunk edges and preserves packet order for negative coordinates', async () => {
        const viewers = [
            { x: -0.1, z: -0.1, viewDistance: 2 },
            { x: 64.1, z: 64.1, viewDistance: 1 }
        ];
        const changes = [
            new Vector3(-64, 64, -16), // first viewer's west boundary, including the margin
            new Vector3(-64, 64, -32), // outside the circular corner
            new Vector3(-16, 64, -16),
            new Vector3(96, 64, 64), // second viewer's east boundary
            new Vector3(96, 64, 96), // outside the circular corner
            new Vector3(-80, 64, -16), // outside the first viewer's range
            new Vector3(63, 64, 63)
        ];
        const { batches, players, replicator } = replicatorFor(viewers);
        const stone = BlockRuntimeIds.getByName('minecraft:stone');
        const fire = BlockRuntimeIds.tryGetByState('minecraft:fire', { age: 0 });
        if (fire === null) throw new Error('minecraft:fire age 0 must be in the block palette');

        const expectedChanges = new Map<string, { readonly position: Vector3; readonly runtimeId: number }>();
        for (const [index, position] of changes.entries()) {
            const runtimeId = index === 2 ? stone : fire;
            const key = `${position.getX()},${position.getY()},${position.getZ()}`;
            expectedChanges.set(key, { position, runtimeId });
            sealBlockWrite(replicator, position, runtimeId);
        }
        // Replacing an existing position keeps its original position in the pending packet order.
        const first = changes[0]!;
        sealBlockWrite(replicator, first, stone);
        expectedChanges.set(`${first.getX()},${first.getY()},${first.getZ()}`, { position: first, runtimeId: stone });

        await replicator.flushBlockChanges();

        for (const [index, viewer] of viewers.entries()) {
            const expected = [...expectedChanges.values()]
                .filter(({ position }) =>
                    isInView({
                        event: position,
                        viewer: players[index]!.getViewPosition(),
                        viewDistance: viewer.viewDistance
                    })
                )
                .map(({ position, runtimeId }) => ({
                    x: position.getX(),
                    y: position.getY(),
                    z: position.getZ(),
                    runtimeId: runtimeId >>> 0,
                    flags: UpdateBlockFlagsType.Neighbors | UpdateBlockFlagsType.Network
                }));

            expect(updatesIn(batches[index]!)).toEqual(expected);
        }
    });

    it('gives each viewer one packet per sub chunk in its view, in the order the tick first changed each', async () => {
        const viewers = [
            { x: 8, z: 8, viewDistance: 1 },
            { x: 8, z: 8, viewDistance: 3 },
            { x: -40, z: 72, viewDistance: 2 },
            { x: 900, z: 900, viewDistance: 8 }
        ];
        const { batches, players, replicator } = replicatorFor(viewers);
        const water = BlockRuntimeIds.getByName('minecraft:water');
        const stone = BlockRuntimeIds.getByName('minecraft:stone');

        // A fixed walk over 8 x 3 x 8 sub chunks that interleaves them, as long as it visits no
        // block twice.
        const changes = Array.from({ length: 384 }, (_, index) => ({
            position: { x: ((index * 37) % 128) - 64, y: ((index * 23) % 48) + 48, z: ((index * 53) % 128) - 64 },
            layer: index % 5 === 0 ? (1 as const) : (0 as const)
        }));
        sealEntries(
            replicator,
            changes.map(({ position, layer }) => blockEntry(position, layer === 1 ? water : stone, layer))
        );
        await replicator.flushBlockChanges();

        // The block layer's changes come first, then the second layer's.
        const pending = [...changes.filter(({ layer }) => layer === 0), ...changes.filter(({ layer }) => layer === 1)];
        for (const [index, { viewDistance }] of viewers.entries()) {
            const viewer = players[index]!.getViewPosition();
            const expected = new Map<string, string[]>();
            for (const { position, layer } of pending) {
                const { x, y, z } = position;
                if (!isInView({ event: new Vector3(x, y, z), viewer, viewDistance })) continue;
                const subChunk = `${x >> 4},${y >> 4},${z >> 4}`;
                expected.set(subChunk, [...(expected.get(subChunk) ?? []), `${x},${y},${z}:${layer}`]);
            }
            const received = packetsIn(batches[index]!).map((decoded) => {
                if (decoded.kind === 'block') {
                    const { x, y, z, layer } = decoded.packet;
                    return [`${x},${y},${z}:${layer === UpdateBlockLayerType.Liquid ? 1 : 0}`];
                }
                const { standards, extras } = decoded.data.blocksChanged;
                return [
                    ...standards.map(({ position: { x, y, z } }) => `${x},${y},${z}:0`),
                    ...extras.map(({ position: { x, y, z } }) => `${x},${y},${z}:1`)
                ];
            });
            expect(received).toEqual([...expected.values()]);
        }
        expect(batches.map((sent) => sent.length)).toEqual([1, 1, 1, 0]);
    });

    /**
     * A `/fill` used to go out as one `UpdateBlockPacket` per block, and a real client drops
     * the connection a few seconds after a batch of twenty thousand of them. The sub chunk
     * packet is what the protocol has for a bulk change, and it is what keeps the count down.
     */
    it('sends one sub chunk packet for the blocks a fill changed inside it', async () => {
        const { batches, replicator } = replicatorFor([{ x: 8, z: 8, viewDistance: 4 }]);
        const stone = BlockRuntimeIds.getByName('minecraft:stone');
        const changed: Vector3[] = [];

        // One whole sub chunk layer at the origin, which is 256 blocks in one sub chunk.
        for (let x = 0; x < 16; x += 1) {
            for (let z = 0; z < 16; z += 1) {
                const position = new Vector3(x, 64, z);
                changed.push(position);
                sealBlockWrite(replicator, position, stone);
            }
        }

        await replicator.flushBlockChanges();

        const packets = packetsIn(batches[0]!);
        expect(packets).toHaveLength(1);
        const [only] = packets;
        if (only?.kind !== 'sub-chunk') throw new Error('Expected one sub chunk packet');

        const origin = only.data.subChunkBlockPosition;
        expect([origin.x, origin.y, origin.z]).toEqual([0, 64, 0]);
        expect(only.data.blocksChanged.extras).toEqual([]);
        // No actor syncs a fill's changes, which BDS writes as an entity id of -1.
        expect(
            only.data.blocksChanged.standards.every(
                (entry) => entry.syncMessageEntityUniqueId === 0xffff_ffff_ffff_ffffn && entry.syncMessageType === 0
            )
        ).toBe(true);
        expect(updatesIn(batches[0]!)).toEqual(
            changed.map((position) => ({
                x: position.getX(),
                y: position.getY(),
                z: position.getZ(),
                runtimeId: stone >>> 0,
                flags: UpdateBlockFlagsType.Neighbors | UpdateBlockFlagsType.Network
            }))
        );
    });

    it('keeps a lone change in a sub chunk as a single block update', async () => {
        const { batches, replicator } = replicatorFor([{ x: 8, z: 8, viewDistance: 4 }]);
        const stone = BlockRuntimeIds.getByName('minecraft:stone');

        // Two changes, one sub chunk apart on each axis, so neither has company.
        sealBlockWrite(replicator, new Vector3(1, 64, 1), stone);
        sealBlockWrite(replicator, new Vector3(1, 80, 1), stone);

        await replicator.flushBlockChanges();

        expect(packetsIn(batches[0]!).map(({ kind }) => kind)).toEqual(['block', 'block']);
    });

    it("sends a waterlogged block's water on the liquid layer, alone and among other changes", async () => {
        const { batches, replicator } = replicatorFor([{ x: 8, z: 8, viewDistance: 4 }]);
        const water = BlockRuntimeIds.getByName('minecraft:water');
        const stone = BlockRuntimeIds.getByName('minecraft:stone');

        sealEntries(replicator, [blockEntry({ x: 1, y: 64, z: 1 }, water, 1)]);
        await replicator.flushBlockChanges();
        sealEntries(replicator, [
            blockEntry({ x: 2, y: 64, z: 2 }, stone),
            blockEntry({ x: 2, y: 64, z: 2 }, water, 1)
        ]);
        await replicator.flushBlockChanges();

        const [lone, batch] = packetsIn(batches[0]!);
        if (lone?.kind !== 'block' || batch?.kind !== 'sub-chunk') throw new Error('expected an update and a batch');
        expect(lone.packet.layer).toBe(UpdateBlockLayerType.Liquid);
        expect(lone.packet.blockRuntimeId).toBe(water >>> 0);
        expect(batch.data.blocksChanged.standards.map((info) => info.runtimeId)).toEqual([stone >>> 0]);
        expect(batch.data.blocksChanged.extras.map((info) => info.runtimeId)).toEqual([water >>> 0]);
    });

    it("hands a Java viewer each changed block in its view as it stands, water and all, and Bedrock's batches to no one else", async () => {
        const shown: ShownBlockChange[][] = [];
        const water = BlockRuntimeIds.getByName('minecraft:water');
        const stone = BlockRuntimeIds.getByName('minecraft:stone');
        const slab = BlockRuntimeIds.getByName('minecraft:oak_slab');
        const { batches, replicator } = replicatorFor(
            [
                { x: 8, z: 8, viewDistance: 4 },
                { x: 8, z: 8, viewDistance: 4, shown }
            ],
            Codec2225,
            undefined,
            false,
            new Map([
                ['2,64,-3', [stone, water]],
                // A slab that stood there before: only the water came this tick.
                ['3,64,-3', [slab, water]]
            ])
        );

        sealEntries(replicator, [
            blockEntry({ x: 2, y: 64, z: -3 }, stone),
            blockEntry({ x: 2, y: 64, z: -3 }, water, 1),
            blockEntry({ x: 3, y: 64, z: -3 }, water, 1),
            blockEntry({ x: 4_000, y: 64, z: 4_000 }, stone)
        ]);
        await replicator.flushBlockChanges();

        expect(shown).toEqual([
            [
                { x: 2, y: 64, z: -3, runtimeId: stone, waterlogged: true },
                { x: 3, y: 64, z: -3, runtimeId: slab, waterlogged: true }
            ]
        ]);
        expect(batches[1]).toEqual([]);
        const [batch] = packetsIn(batches[0]!);
        if (batch?.kind !== 'sub-chunk') throw new Error('expected the Bedrock viewer a sub chunk batch');
        expect(batch.data.blocksChanged.extras.map((info) => info.runtimeId)).toEqual([water >>> 0, water >>> 0]);
    });

    it('names the sub chunk a negative column belongs to by its own origin corner', async () => {
        const { batches, replicator } = replicatorFor([{ x: -8, z: -8, viewDistance: 4 }]);
        const stone = BlockRuntimeIds.getByName('minecraft:stone');

        for (const position of [new Vector3(-1, -1, -1), new Vector3(-16, -16, -16)]) {
            sealBlockWrite(replicator, position, stone);
        }

        await replicator.flushBlockChanges();

        const packets = packetsIn(batches[0]!);
        expect(packets).toHaveLength(1);
        const [only] = packets;
        if (only?.kind !== 'sub-chunk') throw new Error('Expected one sub chunk packet');

        // Both positions are in the sub chunk that starts at -16 on every axis, and the
        // corner floors rather than truncating, which is what keeps -1 out of sub chunk 0.
        const origin = only.data.subChunkBlockPosition;
        expect([origin.x, origin.y, origin.z]).toEqual([-16, -16, -16]);
    });

    it('encodes each change once per codec and shares an identical visible batch', async () => {
        const encodesByCodec = { codec2193: 0, codec2225: 0 };
        const codec2193: ProtocolCodec = {
            ...Codec2193,
            prepareOutbound: (packet) => {
                encodesByCodec.codec2193++;
                return Codec2193.prepareOutbound(packet);
            }
        };
        const codec2225: ProtocolCodec = {
            ...Codec2225,
            prepareOutbound: (packet) => {
                encodesByCodec.codec2225++;
                return Codec2225.prepareOutbound(packet);
            }
        };
        const { batches, replicator } = replicatorFor(
            [
                { x: 8, z: 8, viewDistance: 4 },
                { x: 9, z: 9, viewDistance: 4 },
                { x: 10, z: 10, viewDistance: 4 }
            ],
            (index) => (index === 2 ? codec2225 : codec2193)
        );
        const stone = BlockRuntimeIds.getByName('minecraft:stone');
        sealBlockWrite(replicator, new Vector3(8, 64, 8), stone);

        await replicator.flushBlockChanges();

        expect(encodesByCodec).toStrictEqual({ codec2193: 1, codec2225: 1 });
        expect(batches[0]).toHaveLength(1);
        expect(batches[1]).toStrictEqual(batches[0]);
        expect(batches[2]).toHaveLength(1);
        expect(updatesIn(batches[2]!)).toHaveLength(1);
    });

    it('sends each viewer the block as its own release writes it', async () => {
        // 1.26.60 gave fire connection states, so a 1.26.51 client knows the fire only without them.
        const { batches, replicator } = replicatorFor(
            [
                { x: 8, z: 8, viewDistance: 4 },
                { x: 9, z: 9, viewDistance: 4 }
            ],
            (index) => (index === 0 ? Codec2193 : Codec2225)
        );
        const fire = BlockRuntimeIds.tryGetByState('minecraft:fire', { age: 3, 'minecraft:connection_up': true });
        if (fire === null) throw new Error('minecraft:fire must have its 1.26.60 connection states');

        sealBlockWrite(replicator, new Vector3(8, 64, 8), fire);
        await replicator.flushBlockChanges();

        expect(updatesIn(batches[0]!).map(({ runtimeId }) => runtimeId)).toEqual([
            blockRuntimeId('minecraft:fire', { age: 3 }) >>> 0
        ]);
        expect(updatesIn(batches[1]!).map(({ runtimeId }) => runtimeId)).toEqual([fire >>> 0]);
    });

    it('reuses encoded subchunk packets across overlapping but different viewer sets', async () => {
        let encodes = 0;
        const codec: ProtocolCodec = {
            ...Codec2193,
            prepareOutbound: (packet) => {
                encodes++;
                return Codec2193.prepareOutbound(packet);
            }
        };
        const { batches, replicator } = replicatorFor(
            [
                { x: 8, z: 8, viewDistance: 1 },
                { x: 72, z: 8, viewDistance: 1 }
            ],
            codec
        );
        const stone = BlockRuntimeIds.getByName('minecraft:stone');
        sealBlockWrite(replicator, new Vector3(8, 64, 8), stone);
        sealBlockWrite(replicator, new Vector3(40, 64, 8), stone);
        sealBlockWrite(replicator, new Vector3(41, 64, 8), stone);
        sealBlockWrite(replicator, new Vector3(72, 64, 8), stone);

        // The viewers have different visible chunk sets, but both see the middle chunk.
        // Cache whole packets per chunk so its shared update is encoded only once.
        await replicator.flushBlockChanges();

        expect(encodes).toBe(3);
        expect(updatesIn(batches[0]!).map(({ x }) => x)).toEqual([8, 40, 41]);
        expect(updatesIn(batches[1]!).map(({ x }) => x)).toEqual([40, 41, 72]);
    });

    it('uses each viewer’s negotiated algorithm for a shared block update', async () => {
        const { batches, replicator } = replicatorFor(
            [
                { x: 8, z: 8, viewDistance: 4 },
                { x: 8, z: 8, viewDistance: 4 }
            ],
            Codec2193,
            (index) =>
                index === 0
                    ? { algorithm: PacketCompressionAlgorithm.SNAPPY, threshold: 1 }
                    : { algorithm: PacketCompressionAlgorithm.NONE, threshold: 0 }
        );
        const stone = BlockRuntimeIds.getByName('minecraft:stone');
        sealBlockWrite(replicator, new Vector3(8, 64, 8), stone);

        await replicator.flushBlockChanges();

        expect(batches[0]![0]![1]).toBe(PacketCompressionAlgorithm.SNAPPY);
        expect(batches[1]![0]![1]).toBe(0xff);
        expect(updatesIn(batches[0]!)).toHaveLength(1);
        expect(updatesIn(batches[1]!)).toHaveLength(1);
    });

    it('assembles opted-in clustered block updates from cached full-flush fragments', async () => {
        const { batches, replicator } = replicatorFor(
            [
                { x: 8, z: 8, viewDistance: 4 },
                { x: 9, z: 8, viewDistance: 4 }
            ],
            Codec2193,
            () => ({ algorithm: PacketCompressionAlgorithm.ZLIB, threshold: 256 }),
            true
        );
        const stoneRuntimeId = BlockRuntimeIds.tryGetByState('minecraft:stone', {});
        if (stoneRuntimeId === null) throw new Error('minecraft:stone must be in the block palette');
        const encodeFragment = vi.spyOn(BatchCodec.prototype, 'encodeFullFlushFragment');
        try {
            for (let index = 0; index < 32; index++) {
                sealBlockWrite(replicator, new Vector3(index % 8, 64, Math.trunc(index / 8)), stoneRuntimeId);
            }
            await replicator.flushBlockChanges();

            // All 32 changes share a sub chunk packet, so that one packet contributes one fragment.
            expect(encodeFragment).toHaveBeenCalledTimes(1);
            expect(updatesIn(batches[0]!)).toHaveLength(32);
            expect(updatesIn(batches[1]!)).toEqual(updatesIn(batches[0]!));
        } finally {
            vi.restoreAllMocks();
        }
    });
});
