/**
 * `Chunk Data and Update Light`: one chunk column's heightmaps, sections and light, as a Java
 * Edition client reads them. The layout was read off the vanilla 26.3 server's own encoder and a
 * captured chunk, which `levelChunk.test.ts` decodes.
 *
 * A section is its non-air block count, its fluid count, then its block states and its biomes as
 * paletted containers. Light comes as four bit sets over the light sections, which reach one past
 * the world at each end, then one 2048-byte array per section a mask names.
 */
import BinaryStream from '@jsprismarine/binaryutils';

import type { WireType } from '../../wire/fieldTypes';
import { byteArray, custom, list, record, uint8 } from '../../wire/fieldTypes';
import { defineJavaPacket } from '../packet/JavaPacket';
import type { NBTTagCompound } from '@jsprismarine/nbt';
import { int, long, optionalNetworkCompound, short, varInt } from '../wire/javaTypes';
import { registryEntry } from '../packet/registryCodecs';
import type { PalettedContainerKind } from './palettedContainer';
import { readPalettedContainer, writePalettedContainer } from './palettedContainer';

/** One chunk section: 16 by 16 by 16 blocks, and its biomes as the release keeps them. */
export interface JavaChunkSection {
    /** How many of its blocks are not air. */
    readonly blockCount: number;
    /** How many of its blocks hold a fluid. */
    readonly fluidCount: number;
    /** Each block's state id, y slowest, then z, then x. */
    readonly blocks: ArrayLike<number>;
    /**
     * Each biome id, in the same order: one a block from 26.4, and one a 4-block cell before it.
     * `biomesKind` gives a release's count.
     */
    readonly biomes: ArrayLike<number>;
}

/** The registries a section's containers index into. */
export interface JavaSectionKinds {
    readonly blocks: PalettedContainerKind;
    readonly biomes: PalettedContainerKind;
}

/**
 * The sections as the packet's data carries them.
 * @param sections - Every section of the column, bottom first.
 * @param kinds - The block state and biome registries' sizes.
 * @returns The bytes.
 */
export const encodeSections = (sections: readonly JavaChunkSection[], kinds: JavaSectionKinds): Buffer => {
    const stream = new BinaryStream();
    for (const section of sections) {
        stream.writeShort(section.blockCount);
        stream.writeShort(section.fluidCount);
        writePalettedContainer(stream, section.blocks, kinds.blocks);
        writePalettedContainer(stream, section.biomes, kinds.biomes);
    }
    return stream.getBuffer();
};

/**
 * The sections in a packet's data.
 * @param data - The bytes.
 * @param count - How many sections the dimension has.
 * @param kinds - The block state and biome registries' sizes.
 * @returns The sections, bottom first.
 */
export const decodeSections = (data: Buffer, count: number, kinds: JavaSectionKinds): JavaChunkSection[] => {
    const stream = new BinaryStream(data);
    return Array.from({ length: count }, () => ({
        blockCount: stream.readShort(),
        fluidCount: stream.readShort(),
        blocks: readPalettedContainer(stream, kinds.blocks),
        biomes: readPalettedContainer(stream, kinds.biomes)
    }));
};

/**
 * `BitSet`: Java's `BitSet.toByteArray`, least significant byte first, behind a VarInt length, as
 * the set bits' indices in ascending order.
 */
export const bitSet: WireType<number[]> = custom<number[]>(
    'BitSet',
    (s, indices) => {
        const bytes = Buffer.alloc(indices.length === 0 ? 0 : Math.floor(Math.max(...indices) / 8) + 1);
        for (const index of indices) bytes[index >> 3] = bytes[index >> 3]! | (1 << (index & 7));
        varInt.write(s, bytes.byteLength);
        s.write(bytes);
    },
    (s) => {
        const bytes = s.read(varInt.read(s));
        const indices: number[] = [];
        for (let index = 0; index < bytes.byteLength * 8; index++) {
            if ((bytes[index >> 3]! >> (index & 7)) & 1) indices.push(index);
        }
        return indices;
    }
);

/** One block entity a chunk carries, as Java writes it. */
export interface JavaChunkBlockEntity {
    /** Its block's x within the chunk in the high four bits, and its z in the low four. */
    readonly packedXZ: number;
    /** Its block's y. */
    readonly y: number;
    /** Its type, such as `minecraft:sign`. */
    readonly type: string;
    /** The data its client draws it from, or null for none. */
    readonly data: NBTTagCompound | null;
}

/**
 * `Block Entity` in a chunk: its place, its type and its data.
 * @javaSource ClientboundLevelChunkPacketData$BlockEntityInfo.STREAM_CODEC
 */
const chunkBlockEntity: WireType<JavaChunkBlockEntity> = record({
    packedXZ: uint8,
    y: short,
    type: registryEntry((t) => t.BLOCK_ENTITY_TYPES, 'minecraft:block_entity_type'),
    data: optionalNetworkCompound
});

/** Which heightmap an entry is, by Java's `Heightmap.Types` ordinal. */
export enum JavaHeightmapType {
    WorldSurface = 1,
    MotionBlocking = 4,
    MotionBlockingNoLeaves = 5
}

/**
 * `Chunk Data and Update Light` (clientbound).
 * @javaSource ClientboundLevelChunkWithLightPacket.STREAM_CODEC
 */
export const LevelChunkWithLight = defineJavaPacket(
    'Chunk Data and Update Light',
    'play/clientbound/level_chunk_with_light',
    {
        x: int,
        z: int,
        heightmaps: list(record({ type: varInt, data: list(long) })),
        data: byteArray,
        blockEntities: list(chunkBlockEntity),
        skyMask: bitSet,
        blockMask: bitSet,
        emptySkyMask: bitSet,
        emptyBlockMask: bitSet,
        skyLight: list(byteArray),
        blockLight: list(byteArray)
    }
);

/**
 * `Update Light` (clientbound): the light of a chunk column the client already holds, for the
 * light sections the masks list. The light fields are the chunk packet's: light sections run one
 * below the world to one above it, a set section carries its array, and an empty one is dark.
 * @javaSource ClientboundLightUpdatePacket.STREAM_CODEC
 * @javaSource ClientboundLightUpdatePacketData.STREAM_CODEC
 */
export const LightUpdate = defineJavaPacket('Update Light', 'play/clientbound/light_update', {
    x: varInt,
    z: varInt,
    skyMask: bitSet,
    blockMask: bitSet,
    emptySkyMask: bitSet,
    emptyBlockMask: bitSet,
    skyLight: list(byteArray),
    blockLight: list(byteArray)
});

/**
 * `Chunk Biomes` (clientbound): the biomes of chunk columns the client holds, after a command
 * changed them. Each column is its place, z first as `ChunkPos` writes it, then every section's
 * biome container, bottom first, as {@link encodeSections} writes them.
 * @javaSource ClientboundChunksBiomesPacket.STREAM_CODEC
 * @javaSource ClientboundChunksBiomesPacket$ChunkBiomeData.STREAM_CODEC
 */
export const ChunksBiomes = defineJavaPacket('Chunk Biomes', 'play/clientbound/chunks_biomes', {
    chunks: list(record({ z: int, x: int, data: byteArray }))
});

/**
 * Every section's biomes as a column of {@link ChunksBiomes} carries them.
 * @param sections - Each section's biome ids, bottom first.
 * @param kind - The release's biome container.
 * @returns The bytes.
 * @javaSource ClientboundChunksBiomesPacket$ChunkBiomeData.extractChunkData
 */
export const encodeSectionBiomes = (sections: readonly ArrayLike<number>[], kind: PalettedContainerKind): Buffer => {
    const stream = new BinaryStream();
    for (const biomes of sections) writePalettedContainer(stream, biomes, kind);
    return stream.getBuffer();
};

/**
 * The sections' biomes in a column of {@link ChunksBiomes}.
 * @param data - The bytes.
 * @param count - How many sections the dimension has.
 * @param kind - The release's biome container.
 * @returns Each section's biome ids, bottom first.
 */
export const decodeSectionBiomes = (data: Buffer, count: number, kind: PalettedContainerKind): number[][] => {
    const stream = new BinaryStream(data);
    return Array.from({ length: count }, () => readPalettedContainer(stream, kind));
};
