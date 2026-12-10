/**
 * A chunk column of the world as a Java Edition client is sent it.
 *
 * The world keeps Bedrock block states and biomes, which the server's edition translations turn
 * into the ids a Java client names them by. Light comes from the world's light engine when the
 * caller gives one, and is otherwise worked out from each column's height.
 */
import type {
    JavaChunkBlockEntity,
    JavaChunkSection,
    JavaSectionKinds
} from '@jsprismarine/protocol/java/chunk/levelChunk';
import { encodeSectionBiomes, encodeSections, JavaHeightmapType } from '@jsprismarine/protocol/java/chunk/levelChunk';
import { biomesKind, blockStatesKind, packHeightmap } from '@jsprismarine/protocol/java/chunk/palettedContainer';
import { NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import type { JavaProtocol } from '@jsprismarine/protocol/java/versions/javaRelease';

import { shulkerFacingFromNbt } from '../../blockentity/contentRecord';
import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import type Chunk from '../../world/chunk/Chunk';
import { isWaterIdentifier } from '../../entity/data/navigationView';
import type { ShownLight } from '../../player/presenter/SessionPresenter';
import type { EditionTranslation } from './editionTranslation';
import { javaBlockEntityOf, javaStateFacing } from './javaBlockEntities';
import { javaBiomesOf, javaBiomeTranslation, javaBlockTranslation, javaWaterloggedOf } from './editionTranslation';

const JAVA_AIR = new Set(['minecraft:air', 'minecraft:cave_air', 'minecraft:void_air']);

/** What a release's chunks are written against: its protocol number and its tables. */
export type JavaChunkRelease = Pick<JavaProtocol, 'protocolVersion' | 'tables'>;

/**
 * The containers a release's sections are written as: the sizes of its registries, and how many
 * biomes a section keeps.
 * @param release - The release.
 * @returns The kinds.
 */
export const javaSectionKindsOf = (release: JavaChunkRelease = NEWEST_JAVA_RELEASE): JavaSectionKinds => ({
    blocks: blockStatesKind(release.tables.BLOCK_STATES.size),
    biomes: biomesKind(javaBiomesOf(release.tables).length, release.protocolVersion)
});

/**
 * The world's light, one section at a time: 4096 levels, y slowest, then z, then x, or undefined
 * for a section dark throughout. Without one, sky light is worked out from each column's height
 * and there is no block light.
 *
 * A section rather than a block, because a column carries both layers for every section and a
 * read a block paid the light engine's bookkeeping 4096 times a section.
 */
export interface JavaChunkLight {
    sky(chunkX: number, sectionY: number, chunkZ: number): Uint8Array | undefined;
    block(chunkX: number, sectionY: number, chunkZ: number): Uint8Array | undefined;
}

/** A section lit 15 throughout, shared, since the sky above the ground is the same everywhere. */
const FULL_LIGHT = Buffer.alloc(2048, 0xff);

/** A section's light as Java packs it: two blocks a byte, the even index in the low nibble, y slowest. */
const nibbles = (level: (index: number) => number): Buffer => {
    const array = Buffer.alloc(2048);
    for (let i = 0; i < 4096; i++) array[i >> 1] = array[i >> 1]! | (level(i) << ((i & 1) * 4));
    return array;
};

/**
 * The masks and arrays for each section's light. Light sections run one below the world to one
 * above it, so the world's own are 1 to the section count. A dark section is listed as empty and
 * carries no array, as vanilla sends it; the one below the world is empty, and the one above is
 * left out.
 */
const lightMasks = (
    sky: readonly (Buffer | undefined)[],
    block: readonly (Buffer | undefined)[]
): Pick<JavaChunkColumn, 'skyMask' | 'blockMask' | 'emptySkyMask' | 'emptyBlockMask' | 'skyLight' | 'blockLight'> => {
    const split = (arrays: readonly (Buffer | undefined)[]) => {
        const mask: number[] = [];
        const empty: number[] = [0];
        const lit: Buffer[] = [];
        arrays.forEach((array, section) => {
            if (array === undefined) empty.push(section + 1);
            else {
                mask.push(section + 1);
                lit.push(array);
            }
        });
        return { mask, empty, lit };
    };
    const skyLayer = split(sky);
    const blockLayer = split(block);
    return {
        skyMask: skyLayer.mask,
        blockMask: blockLayer.mask,
        emptySkyMask: skyLayer.empty,
        emptyBlockMask: blockLayer.empty,
        skyLight: skyLayer.lit,
        blockLight: blockLayer.lit
    };
};

/**
 * The fields of an `Update Light` packet for the sections of a column whose light changed. A
 * section's light section is its place from the bottom of Java's world, plus one for the light
 * section below the world; one outside Java's height is left out. A section listed in neither
 * mask keeps the light the client has.
 * @param light - The changed sections, each 4096 levels or undefined for dark.
 */
export const javaLightUpdateOf = ({ chunkX, chunkZ, dimension, sky, block }: ShownLight) => {
    const { minY, height } = dimension.java;
    const lowest = minY >> 4;
    const count = height / 16;
    const layer = (sections: ReadonlyMap<number, Uint8Array | undefined>) => {
        const mask: number[] = [];
        const empty: number[] = [];
        const arrays: Buffer[] = [];
        for (const [sectionY, levels] of [...sections].sort(([a], [b]) => a - b)) {
            const index = sectionY - lowest;
            if (index < 0 || index >= count) continue;
            if (levels === undefined) empty.push(index + 1);
            else {
                mask.push(index + 1);
                arrays.push(nibbles((i) => levels[i]!));
            }
        }
        return { mask, empty, arrays };
    };
    const skyLayer = layer(sky);
    const blockLayer = layer(block);
    return {
        x: chunkX,
        z: chunkZ,
        skyMask: skyLayer.mask,
        blockMask: blockLayer.mask,
        emptySkyMask: skyLayer.empty,
        emptyBlockMask: blockLayer.empty,
        skyLight: skyLayer.arrays,
        blockLight: blockLayer.arrays
    };
};

/**
 * The block entities of a chunk that a Java client draws from their data, such as a sign's text,
 * within Java's height. One it draws without any, such as a chest, it makes itself from the block.
 * @param chunk - The chunk.
 * @param minY - The bottom of Java's world.
 * @param height - The height of Java's world.
 */
const javaChunkBlockEntitiesOf = (
    chunk: Pick<Chunk, 'getBlockEntities'>,
    minY: number,
    height: number
): JavaChunkBlockEntity[] => {
    const entities: JavaChunkBlockEntity[] = [];
    for (const blockEntity of chunk.getBlockEntities()) {
        const at = blockEntity.getPosition();
        const y = at.getY();
        if (y < minY || y >= minY + height) continue;
        const shown = javaBlockEntityOf(blockEntity.toNBT());
        if (shown === undefined) continue;
        entities.push({ packedXZ: ((at.getX() & 15) << 4) | (at.getZ() & 15), y, type: shown.type, data: shown.data });
    }
    return entities;
};

/** The fields of a `Chunk Data and Update Light` packet. */
export interface JavaChunkColumn {
    x: number;
    z: number;
    heightmaps: { type: number; data: bigint[] }[];
    data: Buffer;
    blockEntities: JavaChunkBlockEntity[];
    skyMask: number[];
    blockMask: number[];
    emptySkyMask: number[];
    emptyBlockMask: number[];
    skyLight: Buffer[];
    blockLight: Buffer[];
}

/** Translates the world's chunks for Java clients, through the server's block and biome translations. */
export class JavaChunkTranslator {
    /** Whether each Java state id is air, and whether it holds a fluid, which a section counts. */
    private readonly facts = new Map<number, { readonly air: boolean; readonly fluid: boolean }>();

    /** The registry sizes the sections are written against. */
    private readonly kinds: JavaSectionKinds;

    /** The tables of the release both translations give ids of. */
    private readonly tables: JavaProtocol['tables'];

    /**
     * @param blocks - Bedrock runtime ids to Java state ids.
     * @param biomes - Bedrock biome ids to Java biome ids.
     * @param release - The release both translations give ids of.
     */
    public constructor(
        private readonly blocks: EditionTranslation<number, number> = javaBlockTranslation(),
        private readonly biomes: EditionTranslation<number, number> = javaBiomeTranslation(),
        release: JavaChunkRelease = NEWEST_JAVA_RELEASE
    ) {
        this.tables = release.tables;
        this.kinds = javaSectionKindsOf(release);
    }

    /**
     * One section's biomes, in Java's ids, as many as the release keeps a section: one a block
     * from 26.4, one a 4-block cell before it, y slowest, then z, then x.
     * @param chunk - The world's chunk.
     * @param baseY - The section's lowest block y.
     * @returns The ids.
     */
    private sectionBiomes(chunk: Pick<Chunk, 'getBiome' | 'getDimension'>, baseY: number): number[] {
        const dimension = chunk.getDimension();
        // Above the world the chunk keeps, the top of it stands in.
        const top = dimension.minY + dimension.height - 1;
        if (this.kinds.biomes.entries === 4096) {
            return Array.from({ length: 4096 }, (_, i) =>
                this.biomes.toJava(chunk.getBiome(i & 15, Math.min(baseY + (i >> 8), top), (i >> 4) & 15))
            );
        }
        return Array.from({ length: 64 }, (_, i) =>
            this.biomes.toJava(chunk.getBiome((i & 3) * 4, Math.min(baseY + (i >> 4) * 4, top), ((i >> 2) & 3) * 4))
        );
    }

    /**
     * Every section's biomes, bottom first, as a column of `Chunk Biomes` carries them, over the
     * height of the Java dimension the client was configured with.
     * @param chunk - The world's chunk.
     * @returns The bytes.
     * @javaSee ClientboundChunksBiomesPacket$ChunkBiomeData.extractChunkData
     */
    public biomesOf(chunk: Pick<Chunk, 'getBiome' | 'getDimension'>): Buffer {
        const { minY, height } = chunk.getDimension().java;
        return encodeSectionBiomes(
            Array.from({ length: height / 16 }, (_, section) => this.sectionBiomes(chunk, minY + section * 16)),
            this.kinds.biomes
        );
    }

    private factsOf(javaId: number): { readonly air: boolean; readonly fluid: boolean } {
        const known = this.facts.get(javaId);
        if (known !== undefined) return known;
        const state = this.tables.BLOCK_STATES.stateOf(javaId);
        const facts = {
            air: state === undefined || JAVA_AIR.has(state.name),
            fluid:
                state?.name === 'minecraft:water' ||
                state?.name === 'minecraft:lava' ||
                state?.properties['waterlogged'] === 'true'
        };
        this.facts.set(javaId, facts);
        return facts;
    }

    /**
     * One section's light from a light source, packed as Java packs it, or undefined when every
     * block of it is dark.
     * @param layer - The section's levels, as {@link JavaChunkLight} reads them.
     * @param chunkX - The chunk x.
     * @param baseY - The section's lowest block y.
     * @param chunkZ - The chunk z.
     */
    private lightOf(layer: JavaChunkLight['sky'], chunkX: number, baseY: number, chunkZ: number): Buffer | undefined {
        const levels = layer(chunkX, baseY >> 4, chunkZ);
        return levels === undefined ? undefined : nibbles((i) => levels[i]!);
    }

    /**
     * One column as a Java client is sent it.
     * @param chunk - The world's chunk.
     * @param light - The world's light, or none to work sky light out from the ground.
     * @returns The packet's fields.
     */
    public columnOf(
        chunk: Pick<
            Chunk,
            'getX' | 'getZ' | 'getSubChunk' | 'getBiome' | 'heightmap' | 'getDimension' | 'getBlockEntities'
        >,
        light?: JavaChunkLight
    ): JavaChunkColumn {
        const dimension = chunk.getDimension();
        // A Java client is configured with the Java dimension, which can be taller than the one the
        // world keeps (the Nether's 256 where Bedrock has 128); what the world lacks is air.
        const { minY, height } = dimension.java;
        const count = height / 16;
        const kept = { from: dimension.minY >> 4, to: (dimension.minY + dimension.height) >> 4 };
        // Measured from the floor of the world the chunk keeps, which is Java's too in the overworld.
        const bedrockHeights = chunk.heightmap();
        // Java indexes a heightmap and every array x fastest, then z; Bedrock's heightmap is z fastest.
        const heights = Array.from({ length: 256 }, (_, i) => bedrockHeights[(i & 15) * 16 + (i >> 4)] ?? 0);

        const air = BlockRuntimeIds.getByName('minecraft:air');
        // A shulker box's facing is in its block entity, where Bedrock keeps it, and in its block
        // state in Java. Keyed by the block's place from the bottom of Java's world, as `blocks` is.
        const facings = new Map<number, number>();
        for (const blockEntity of chunk.getBlockEntities()) {
            const facing = shulkerFacingFromNbt(blockEntity.toNBT());
            if (facing === undefined) continue;
            const at = blockEntity.getPosition();
            facings.set(((at.getY() - minY) << 8) | ((at.getZ() & 15) << 4) | (at.getX() & 15), facing);
        }
        const highest = minY + Math.max(0, ...heights);
        // Every light source is a block, and light falls off by one a block, so no block light
        // reaches past 15 above the highest block; those sections are dark without a read.
        const blockLightOf = (baseY: number): Buffer | undefined =>
            light === undefined || baseY > highest + 15
                ? undefined
                : this.lightOf(light.block, chunk.getX(), baseY, chunk.getZ());
        /** Each section's sky and block light, undefined where the section is dark. */
        const sky: (Buffer | undefined)[] = [];
        const block: (Buffer | undefined)[] = [];
        const sections: JavaChunkSection[] = [];
        for (let section = 0; section < count; section++) {
            const baseY = minY + section * 16;
            const sub = baseY >> 4 >= kept.from && baseY >> 4 < kept.to ? chunk.getSubChunk(baseY >> 4) : null;
            const blocks = new Array<number>(4096);
            let blockCount = 0;
            let fluidCount = 0;
            // Only a section with a second storage layer can hold a waterlogged block.
            const liquids = sub !== null && sub.getStorages().length > 1;
            for (let i = 0; i < 4096; i++) {
                const x = i & 15;
                const y = i >> 8;
                const z = (i >> 4) & 15;
                const mapped = this.blocks.toJava(sub === null ? air : sub.getBlockRuntimeId(x, y, z));
                const facing = facings.get(section * 4096 + i);
                const main = facing === undefined ? mapped : javaStateFacing(mapped, facing, this.tables);
                const id =
                    liquids && isWaterIdentifier(BlockRuntimeIds.getState(sub.getBlockRuntimeId(x, y, z, 1))?.name)
                        ? javaWaterloggedOf(main, this.tables)
                        : main;
                blocks[i] = id;
                const facts = this.factsOf(id);
                if (!facts.air) blockCount += 1;
                if (facts.fluid) fluidCount += 1;
            }
            const biomes = this.sectionBiomes(chunk, baseY);
            sections.push({ blockCount, fluidCount, blocks, biomes });

            // Above every column's highest block, the sky is all there is.
            if (baseY >= highest) {
                sky.push(FULL_LIGHT);
                block.push(blockLightOf(baseY));
                continue;
            }
            sky.push(
                light === undefined
                    ? nibbles((i) => (baseY + (i >> 8) >= minY + (heights[i & 255] ?? 0) ? 15 : 0))
                    : this.lightOf(light.sky, chunk.getX(), baseY, chunk.getZ())
            );
            block.push(blockLightOf(baseY));
        }

        const heightmap = packHeightmap(heights, height);
        return {
            x: chunk.getX(),
            z: chunk.getZ(),
            heightmaps: [
                { type: JavaHeightmapType.MotionBlocking, data: heightmap },
                { type: JavaHeightmapType.MotionBlockingNoLeaves, data: heightmap },
                { type: JavaHeightmapType.WorldSurface, data: heightmap }
            ],
            data: encodeSections(sections, this.kinds),
            blockEntities: javaChunkBlockEntitiesOf(chunk, minY, height),
            // Light sections run one below the world to one above: the world's own are 1 to count.
            ...lightMasks(sky, block)
        };
    }
}
