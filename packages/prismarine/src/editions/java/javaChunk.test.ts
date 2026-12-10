import { decodeSections, LevelChunkWithLight } from '@jsprismarine/protocol/java/chunk/levelChunk';
import { unpackHeightmap } from '@jsprismarine/protocol/java/chunk/palettedContainer';
import { decodeJavaPacket, encodeJavaPacket, readJavaPacketId } from '@jsprismarine/protocol/java/packet/JavaPacket';
import { BLOCK_STATES } from '@jsprismarine/protocol/java/versions/newest';
import { describe, expect, it } from 'vitest';

import { Vector3 } from '@jsprismarine/math';
import { NBTTagCompound, Types } from '@jsprismarine/nbt';

import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import type { BlockEntity } from '../../blockentity/BlockEntity';
import { stub } from '../../testing/stub.test.helper';
import Chunk from '../../world/chunk/Chunk';
import { bedrockBiomeIdOf } from '../../world/generators/datadriven/javaTranslation';
import { javaBiomesOf, javaBiomeTranslation } from './editionTranslation';
import { JavaChunkTranslator, javaSectionKindsOf } from './javaChunk';
import { JAVA_RELEASES, NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';

/** A chunk of a default flat world: bedrock, two dirt and grass, from the bottom of the overworld. */
const flatChunk = (): Chunk => {
    const chunk = new Chunk(0, -1);
    const layers = ['minecraft:bedrock', 'minecraft:dirt', 'minecraft:dirt', 'minecraft:grass_block'];
    for (let x = 0; x < 16; x++) {
        for (let z = 0; z < 16; z++) {
            layers.forEach((name, layer) =>
                chunk.setBlockRuntimeId(x, -64 + layer, z, BlockRuntimeIds.getByName(name))
            );
        }
    }
    return chunk;
};

describe('JavaChunkTranslator', () => {
    it('sends a flat chunk with the column vanilla sends for the same layers', () => {
        const column = new JavaChunkTranslator().columnOf(flatChunk());
        // Through the wire and back, as the client reads it.
        const read = decodeJavaPacket(
            NEWEST_JAVA_RELEASE,
            LevelChunkWithLight,
            readJavaPacketId(encodeJavaPacket(NEWEST_JAVA_RELEASE, LevelChunkWithLight, column)).body
        );
        const sections = decodeSections(read.data, 24, javaSectionKindsOf());
        const bottom = sections[0]!;

        expect([0, 1, 2, 3, 4].map((y) => bottom.blocks[y * 256 + 5 * 16 + 7])).toEqual([
            BLOCK_STATES.idOf('minecraft:bedrock'),
            BLOCK_STATES.idOf('minecraft:dirt'),
            BLOCK_STATES.idOf('minecraft:dirt'),
            BLOCK_STATES.idOf('minecraft:grass_block', { snowy: 'false' }),
            BLOCK_STATES.idOf('minecraft:air')
        ]);
        expect([bottom.blockCount, bottom.fluidCount, sections[1]!.blockCount]).toEqual([1024, 0, 0]);
        // A new chunk's biome is plains, as vanilla's flat world's is.
        expect(new Set(Array.from(bottom.biomes))).toEqual(new Set([javaBiomesOf().indexOf('minecraft:plains')]));
        expect(new Set(unpackHeightmap(read.heightmaps[0]!.data, 384))).toEqual(new Set([4]));
    });

    it("sends a 26.4 client a biome a block, and an older one the biome at each cell's corner", () => {
        const chunk = flatChunk();
        chunk.setBiome(5, -63, 7, bedrockBiomeIdOf('minecraft:desert'));
        chunk.setBiome(4, -60, 8, bedrockBiomeIdOf('minecraft:desert'));
        const biomesAt = (release: (typeof JAVA_RELEASES)[number]) => {
            const translator = new JavaChunkTranslator(undefined, javaBiomeTranslation(release.tables), release);
            const [bottom] = decodeSections(translator.columnOf(chunk).data, 24, javaSectionKindsOf(release));
            const desert = javaBiomesOf(release.tables).indexOf('minecraft:desert');
            return Array.from(bottom!.biomes).flatMap((biome, index) => (biome === desert ? [index] : []));
        };

        expect(biomesAt(NEWEST_JAVA_RELEASE)).toEqual([1 * 256 + 7 * 16 + 5, 4 * 256 + 8 * 16 + 4]);
        const older = JAVA_RELEASES.find((release) => release.protocolVersion < NEWEST_JAVA_RELEASE.protocolVersion)!;
        // The cell at x 4, y -60, z 8 has its corner there; the block at x 5 is inside another cell's.
        expect(biomesAt(older)).toEqual([1 * 16 + 2 * 4 + 1]);
    });

    it('sends a block with water in its second layer as its waterlogged state, and counts it a fluid', () => {
        const chunk = flatChunk();
        const slab = BlockRuntimeIds.tryGetByState('minecraft:oak_slab', { 'minecraft:vertical_half': 'bottom' });
        if (slab === null) throw new Error('a bottom oak slab must be in the block palette');
        chunk.setBlockRuntimeId(7, -60, 5, slab);
        chunk.setBlockRuntimeId(7, -60, 5, BlockRuntimeIds.getByName('minecraft:water'), 1);
        chunk.setBlockRuntimeId(8, -60, 5, slab);

        const bottom = decodeSections(new JavaChunkTranslator().columnOf(chunk).data, 24, javaSectionKindsOf())[0]!;

        expect([bottom.blocks[4 * 256 + 5 * 16 + 7], bottom.blocks[4 * 256 + 5 * 16 + 8]]).toEqual([
            BLOCK_STATES.idOf('minecraft:oak_slab', { type: 'bottom', waterlogged: 'true' }),
            BLOCK_STATES.idOf('minecraft:oak_slab', { type: 'bottom', waterlogged: 'false' })
        ]);
        expect(bottom.fluidCount).toBe(1);
    });

    it("carries a sign's text, which a Java client draws from its data, and not a chest, which it draws without", () => {
        const front = new NBTTagCompound('FrontText');
        front.addValue('Text', new Types.StringVal('Welcome'));
        const sign = new NBTTagCompound('');
        sign.addValue('id', new Types.StringVal('Sign'));
        sign.addValue('FrontText', front);
        const chest = new NBTTagCompound('');
        chest.addValue('id', new Types.StringVal('Chest'));
        const placed = (x: number, y: number, z: number, nbt: NBTTagCompound) =>
            stub<BlockEntity>({ getPosition: () => new Vector3(x, y, z), toNBT: () => nbt });
        const chunk = Object.assign(flatChunk(), {
            getBlockEntities: () => [placed(3, -59, -15, sign), placed(4, -59, -15, chest)].values()
        });

        const { blockEntities } = new JavaChunkTranslator().columnOf(chunk);

        expect(blockEntities.map(({ packedXZ, y, type }) => ({ packedXZ, y, type }))).toEqual([
            // x 3 and z -15, which is 1 within its chunk.
            { packedXZ: 0x31, y: -59, type: 'minecraft:sign' }
        ]);
    });

    it("sends a shulker box facing the way its block entity says, which Bedrock keeps outside the block's state", () => {
        const box = BlockRuntimeIds.getByName('minecraft:undyed_shulker_box');
        const faces = ['down', 'up', 'north', 'south', 'west', 'east'] as const;
        const chunk = flatChunk();
        const entities = faces.map((_, facing) => {
            // One box per facing, side by side at x 0 to 5 and z -15, which is 1 within the chunk.
            chunk.setBlockRuntimeId(facing, -59, -15, box);
            const nbt = new NBTTagCompound('');
            nbt.addValue('id', new Types.StringVal('ShulkerBox'));
            nbt.addValue('facing', new Types.ByteVal(facing));
            return stub<BlockEntity>({ getPosition: () => new Vector3(facing, -59, -15), toNBT: () => nbt });
        });
        // A box with no block entity of its own facing keeps Java's default state, up.
        chunk.setBlockRuntimeId(6, -59, -15, box);
        const withEntities = Object.assign(chunk, { getBlockEntities: () => entities.values() });

        const bottom = decodeSections(
            new JavaChunkTranslator().columnOf(withEntities).data,
            24,
            javaSectionKindsOf()
        )[0]!;
        const at = (x: number) => bottom.blocks[5 * 256 + 1 * 16 + x];

        expect([0, 1, 2, 3, 4, 5, 6].map(at)).toEqual(
            [...faces, 'up'].map((facing) => BLOCK_STATES.idOf('minecraft:shulker_box', { facing }))
        );
    });

    it('lights the sky above the ground and nothing below it', () => {
        const column = new JavaChunkTranslator().columnOf(flatChunk());
        const bottomLight = column.skyLight[0]!;
        const nibble = (y: number) => (bottomLight[(y * 256) >> 1]! >> (((y * 256) & 1) * 4)) & 15;

        expect([0, 3, 4, 15].map(nibble)).toEqual([0, 0, 15, 15]);
        expect(column.skyLight[1]!.every((byte) => byte === 0xff)).toBe(true);
        expect(column.emptySkyMask).toEqual([0]);
    });

    it("carries the world's light, listing each dark section as empty", () => {
        const chunk = flatChunk();
        // A torch's glow at one block just above the grass, at x 3, z 4.
        /** One section's levels, y slowest, then z, then x, from a level at each world position. */
        const section =
            (level: (x: number, y: number, z: number) => number) =>
            (chunkX: number, sectionY: number, chunkZ: number) => {
                const levels = Uint8Array.from({ length: 4096 }, (_, i) =>
                    level((chunkX << 4) + (i & 15), (sectionY << 4) + (i >> 8), (chunkZ << 4) + ((i >> 4) & 15))
                );
                return levels.some((value) => value > 0) ? levels : undefined;
            };
        const column = new JavaChunkTranslator().columnOf(chunk, {
            sky: section((_x, y) => (y >= -60 ? 15 : 0)),
            block: section((x, y, z) => (x === 3 && y === -60 && z === -12 ? 14 : 0))
        });

        expect(column.blockMask).toEqual([1]);
        expect(column.emptyBlockMask).toEqual([0, ...Array.from({ length: 23 }, (_, i) => i + 2)]);
        const glow = column.blockLight[0]!;
        const at = 4 * 256 + 4 * 16 + 3;
        expect((glow[at >> 1]! >> ((at & 1) * 4)) & 15).toBe(14);
        expect(column.skyMask).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    });
});
