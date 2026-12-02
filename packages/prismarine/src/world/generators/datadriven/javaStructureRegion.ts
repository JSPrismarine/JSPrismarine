/**
 * Writing a structure's pieces into the chunk being generated.
 *
 * Java places a structure once per chunk it covers, clipped to that chunk's box, which is how a
 * village that spans a dozen chunks ends up whole without any chunk knowing about its neighbors.
 * The clip is the whole of what this adds over the region's own writes: a piece places its
 * blocks freely and the ones outside the chunk are dropped, exactly as they are dropped at the
 * edge of Java's write region.
 */
import { bedrockBlockStateToJava } from '@jsprismarine/mapping';
import type { BoundingBox } from '@jsprismarine/structures';

import type { GenerationRegion } from './GenerationRegion';
import type { StructureLevel, StructureWriter } from './javaStructureWorld';
import { boxContains } from './javaStructureWorld';

/** The smallest box holding both. */
const encapsulate = (a: BoundingBox, b: BoundingBox): BoundingBox => ({
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    minZ: Math.min(a.minZ, b.minZ),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
    maxZ: Math.max(a.maxZ, b.maxZ)
});

/**
 * The blocks Java's `StructurePiece.placeBlock` marks for post-processing once it has placed them,
 * its `SHAPE_CHECK_BLOCKS`: fences and bars that join what stands beside them, and torches and
 * ladders that let go of a wall a later piece took away.
 *
 * @javaSource StructurePiece.placeBlock
 */
export const SHAPE_CHECK_BLOCKS: ReadonlySet<string> = new Set([
    'minecraft:nether_brick_fence',
    'minecraft:torch',
    'minecraft:wall_torch',
    'minecraft:oak_fence',
    'minecraft:spruce_fence',
    'minecraft:dark_oak_fence',
    'minecraft:pale_oak_fence',
    'minecraft:acacia_fence',
    'minecraft:birch_fence',
    'minecraft:jungle_fence',
    'minecraft:ladder',
    'minecraft:iron_bars'
]);

/** The box covering one chunk's full height, which is the box Java clips a structure to. */
export const chunkWriteBox = (chunkX: number, chunkZ: number, minY: number, maxY: number): BoundingBox => ({
    minX: chunkX * 16,
    minY,
    minZ: chunkZ * 16,
    maxX: chunkX * 16 + 15,
    maxY,
    maxZ: chunkZ * 16 + 15
});

/**
 * Builds the writer a structure's pieces are placed through.
 *
 * @param clip - The chunk box writes are kept to. A write outside it is dropped and reported as
 *   not landed, which is what tells a piece its block went nowhere.
 */
export const createRegionStructureWriter = (
    region: GenerationRegion,
    level: StructureLevel,
    clip: BoundingBox,
    options: {
        readonly seed?: bigint;
        readonly placeFeature?: StructureWriter['placeFeature'];
        readonly regionRandom?: StructureWriter['regionRandom'];
        /**
         * Collects each fence and bar a piece places, which the caller settles against its
         * neighbors once the piece is done, as Java's post-processing settles what
         * `StructurePiece.placeBlock` marked.
         */
        readonly shapeChecks?: Array<readonly [number, number, number]>;
    } = {}
): StructureWriter => {
    const world = region.featureWorld();
    const { seed, placeFeature, regionRandom, shapeChecks } = options;

    /** A writer whose writes are kept to `writeBox`, which is the chunk's box unless widened. */
    const writerFor = (writeBox: BoundingBox): StructureWriter => ({
        level,
        chunkBox: clip,
        ...(seed === undefined ? {} : { seed }),
        ...(placeFeature === undefined ? {} : { placeFeature }),
        ...(regionRandom === undefined ? {} : { regionRandom }),
        widened: (box) => writerFor(encapsulate(writeBox, box)),
        blockAt: (x, y, z) => region.stateAt(x, y, z),
        setBlock: (x, y, z, state) => {
            if (!boxContains(writeBox, x, y, z) || !region.write(x, y, z, state)) return false;
            // Java's `StructurePiece.placeBlock` ticks the fluid a placed block holds, which is
            // what lets a fortress's lava fall and a monument's water settle.
            if (world.blocks.fluid(region.stateAt(x, y, z)) !== 'empty') region.scheduleFluidTick(x, y, z);
            // It writes through `WorldGenRegion.setBlock`, which marks a block's post-process
            // position: a ruined portal's magma marks the block above it.
            region.markPostProcessOf(x, y, z, state.name);
            if (SHAPE_CHECK_BLOCKS.has(state.name)) {
                region.markForPostProcessing(x, y, z);
                shapeChecks?.push([x, y, z]);
            }
            return true;
        },
        setBedrockBlock: (x, y, z, state, waterlogged) => {
            if (!boxContains(writeBox, x, y, z)) return false;
            // The region keeps Java states, and a Java state carries its water in `waterlogged`.
            const java = waterlogged === true ? bedrockBlockStateToJava(state.name, state.states) : undefined;
            const written =
                java?.kind === 'mapped' && 'waterlogged' in java.java.properties
                    ? region.write(x, y, z, {
                          name: java.java.name,
                          properties: { ...java.java.properties, waterlogged: 'true' }
                      })
                    : region.writeBedrock(x, y, z, state);
            if (!written) return false;
            region.markPostProcessOf(x, y, z, state.name);
            return true;
        },
        setBlockEntity: (x, y, z, request) => {
            if (boxContains(writeBox, x, y, z)) world.setBlockEntity?.({ x, y, z }, request);
        },
        spawnEntity: (type, x, y, z, yaw) => {
            // Java clips an entity by the block it stands over, which is what decides the chunk
            // the spawn belongs to as well.
            if (boxContains(writeBox, Math.floor(x), Math.floor(y), Math.floor(z))) {
                region.spawnEntityAt(type, x, y, z, yaw);
            }
        },
        heightAt: (heightmap, x, z) =>
            // The region holds terrain for the chunk being generated and nothing for its
            // neighbors, so a column outside it answers from the noise instead of reading air.
            x >= clip.minX && x <= clip.maxX && z >= clip.minZ && z <= clip.maxZ
                ? world.getHeight(heightmap, x, z)
                : level.baseHeight(x, z, heightmap),
        hasTag: (identifier, tag) => world.blocks.hasTag({ name: identifier, properties: {} }, tag),
        isFaceSturdy: (state, face) => world.blocks.isSturdy(state, face)
    });

    return writerFor(clip);
};
