import { describe, expect, it } from 'vitest';

import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import { HeightMapDataType } from '@jsprismarine/protocol/bedrock/structure/SubChunkHeightmapData';

import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import { BlockEntityRegistry } from '../../blockentity/BlockEntityRegistry';
import { Dimensions } from '../DimensionType';
import type { DimensionType } from '../DimensionType';
import Chunk from './Chunk';

const filled = () => {
    const chunk = new Chunk(0, 0);
    const stone = BlockRuntimeIds.getByName('minecraft:stone');
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) chunk.fillColumn(x, z, 0, 40, stone);

    return chunk;
};

describe('world', () => {
    describe('chunk payload cache', () => {
        // Serialising costs ~0.3 ms, and every player in range asks for the same bytes.
        it('serialises once and hands the same buffer back', () => {
            const chunk = filled();

            const first = chunk.networkSerialize();
            const second = chunk.networkSerialize();

            expect(second).toBe(first); // the same object, not merely equal
        });

        it('throws the cache away when a block changes', () => {
            const chunk = filled();
            const before = chunk.networkSerialize();

            chunk.setBlockRuntimeId(3, 20, 3, BlockRuntimeIds.getByName('minecraft:diamond_ore'));
            const after = chunk.networkSerialize();

            expect(after).not.toBe(before);
            expect(after.equals(before)).toBe(false); // and the bytes really did change
        });

        it('throws it away for a column fill too', () => {
            const chunk = filled();
            const before = chunk.networkSerialize();

            chunk.fillColumn(1, 1, 41, 45, BlockRuntimeIds.getByName('minecraft:dirt'));

            expect(chunk.networkSerialize()).not.toBe(before);
        });

        it('throws the cache away when a live biome palette changes', () => {
            const chunk = filled();
            const before = chunk.networkSerialize();

            chunk.setBiome(1, 20, 1, 2);
            const after = chunk.networkSerialize();

            expect(after).not.toBe(before);
            expect(after.equals(before)).toBe(false);
        });

        it('produces the same bytes cached as it did fresh', () => {
            // The cache must not change what goes on the wire, only how often it is built.
            const a = filled();
            const b = filled();

            expect(a.networkSerialize().equals(b.networkSerialize())).toBe(true);
        });
    });

    describe('requested sub chunks', () => {
        const stone = () => BlockRuntimeIds.getByName('minecraft:stone');

        it('keeps the terrain of a sub chunk while the rest of the column changes', () => {
            const chunk = filled();
            const before = chunk.networkSerializeRequestSubChunk(1);

            chunk.setBlockRuntimeId(3, 60, 3, stone());
            chunk.setBiome(1, 20, 1, 2);
            expect(chunk.networkSerializeRequestSubChunk(1)).toBe(before);

            chunk.setBlockRuntimeId(3, 20, 3, BlockRuntimeIds.getByName('minecraft:dirt'));
            const after = chunk.networkSerializeRequestSubChunk(1);
            expect(after.equals(before)).toBe(false);

            // The same section written by a chunk that never cached one.
            const fresh = filled();
            fresh.setBlockRuntimeId(3, 20, 3, BlockRuntimeIds.getByName('minecraft:dirt'));
            expect(after).toEqual(fresh.networkSerializeRequestSubChunk(1));
        });

        it('writes the block entities of a sub chunk behind its terrain, as they are now', () => {
            const chunk = filled();
            const terrain = chunk.networkSerializeRequestSubChunk(1);
            const saved = new NBTTagCompound('');
            saved.addValue('id', new Types.StringVal('Chest'));
            for (const [axis, value] of Object.entries({ x: 3, y: 20, z: 3 })) {
                saved.addValue(axis, new Types.NumberVal(value));
            }
            const chest = BlockEntityRegistry.fromNBT(saved)!;

            chunk.setBlockEntity(chest);
            const withChest = chunk.networkSerializeRequestSubChunkParts(1);
            expect(withChest.terrain).toBe(terrain);
            expect(withChest.blockEntities.byteLength).toBeGreaterThan(0);
            expect(chunk.networkSerializeRequestSubChunk(1)).toEqual(
                Buffer.concat([withChest.terrain, withChest.blockEntities])
            );
            expect(chunk.networkSerializeRequestSubChunkParts(0).blockEntities.byteLength).toBe(0);

            chunk.removeBlockEntity(3, 20, 3);
            expect(chunk.networkSerializeRequestSubChunk(1)).toBe(terrain);
        });
    });

    describe('requested heightmaps', () => {
        const stone = () => BlockRuntimeIds.getByName('minecraft:stone');
        /** A dimension whose floor is above the client's, so the client asks for sub chunks under it. */
        const shallow: DimensionType = { ...Dimensions.Overworld, minY: 0, height: 256 };

        /** The answer worked out column by column from the blocks. */
        const described = (chunk: Chunk, y: number): { type: HeightMapDataType; rows?: number[][] } => {
            const rows = Array.from({ length: 16 }, (_, z) =>
                Array.from({ length: 16 }, (__, x) => {
                    const highest = chunk.getHighestBlockAt(x, z);
                    if (highest === null || highest < y * 16) return -1;
                    return Math.min(highest - y * 16, 16);
                })
            );
            const flat = rows.flat();
            if (flat.every((height) => height === 16)) return { type: HeightMapDataType.ALL_TOO_HIGH };
            if (flat.every((height) => height === -1)) return { type: HeightMapDataType.ALL_TOO_LOW };
            return { type: HeightMapDataType.HAS_DATA, rows };
        };

        const hills = (dimension: DimensionType): Chunk => {
            const chunk = new Chunk(0, 0, new Map(), dimension);
            for (let x = 0; x < 16; x++) {
                for (let z = 0; z < 16; z++) {
                    // One column stays empty, and air was written over the top of some others.
                    if (x === 5 && z === 9) continue;
                    const top = 20 + ((x * 7 + z * 13) % 40);
                    chunk.fillColumn(x, z, dimension.minY, top, stone());
                    if (z % 3 === 0) chunk.fillColumn(x, z, top - 4, top, BlockRuntimeIds.getByName('minecraft:air'));
                }
            }
            return chunk;
        };

        it('describes every sub chunk as its columns do', () => {
            for (const dimension of [Dimensions.Overworld, shallow]) {
                for (const chunk of [hills(dimension), new Chunk(0, 0, new Map(), dimension)]) {
                    for (const packed of [false, true]) {
                        if (packed) chunk.packBlockStorage();
                        for (let y = -4; y < 20; y++) {
                            const { heightMapType, heightMap } = chunk.networkSubChunkHeightmaps(y);
                            const expected = described(chunk, y);
                            expect({ y, type: heightMapType }).toEqual({ y, type: expected.type });
                            expect(heightMap).toEqual(expected.rows);
                        }
                    }
                }
            }
        });

        it('describes a sub chunk once, until the chunk changes', () => {
            const chunk = hills(Dimensions.Overworld);
            const before = chunk.networkSubChunkHeightmaps(2);
            expect(chunk.networkSubChunkHeightmaps(2)).toBe(before);

            chunk.setBlockRuntimeId(5, 40, 9, stone());
            const after = chunk.networkSubChunkHeightmaps(2);
            expect(before.heightMap![9]![5]).toBe(-1);
            expect(after.heightMap![9]![5]).toBe(8);
        });
    });
});
