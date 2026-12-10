/**
 * `/fillbiome`'s fill: sets the biome of every block of a region, as Java 26.4 keeps a biome a
 * block, through the chunks' own biome writers so a save sees the change.
 */
import type Chunk from './chunk/Chunk';

/** A region of blocks, each corner inside it. */
export interface BiomeFillRegion {
    readonly minX: number;
    readonly minY: number;
    readonly minZ: number;
    readonly maxX: number;
    readonly maxY: number;
    readonly maxZ: number;
}

/** What a fill did, or why it did nothing. */
export type BiomeFillOutcome =
    /** The region holds more blocks than one command may change; Java's `commands.fillbiome.toobig`. */
    | { readonly kind: 'too-big'; readonly limit: number; readonly volume: number }
    /** A chunk the region reaches is not loaded; Java's `argument.pos.unloaded`. */
    | { readonly kind: 'not-loaded' }
    /** Every block already had the biome, or the filter matched none; `commands.fillbiome.no_changes`. */
    | { readonly kind: 'no-changes' }
    /** How many blocks changed biome, and the chunks they are in, which their viewers are shown. */
    | { readonly kind: 'filled'; readonly count: number; readonly chunks: readonly Chunk[] };

/** The chunks a fill reads and writes: the loaded ones only. */
export interface BiomeFillWorld {
    getLoadedChunk(x: number, z: number): Chunk | null;
}

/**
 * Sets `biome` on every block of the region whose biome `filter` accepts, in the chunks the world
 * has loaded. A region bigger than `limit` blocks, or one that reaches a chunk not loaded, changes
 * nothing. A block already of the biome is not counted, and a chunk none of whose blocks changed
 * is not in the outcome's chunks. Height outside the chunk's world is skipped, as Java's chunk
 * holds no sections there.
 * @param world - The world's loaded chunks.
 * @param region - The blocks, both corners included.
 * @param biome - The biome id to set.
 * @param filter - Whether a block's current biome is replaced.
 * @param limit - The most blocks one fill may cover, Java's `max_block_modifications` rule.
 * @returns What it did.
 * @javaSource FillBiomeCommand.fill(Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/core/BlockPos;Lnet/minecraft/core/BlockPos;Lnet/minecraft/core/Holder;Ljava/util/function/Predicate;Ljava/util/function/Consumer;)Lcom/mojang/datafixers/util/Either;
 * @javaSource FillBiomeCommand.makeResolver
 */
export const fillBiome = (
    world: BiomeFillWorld,
    region: BiomeFillRegion,
    biome: number,
    filter: (current: number) => boolean,
    limit: number
): BiomeFillOutcome => {
    const volume = (region.maxX - region.minX + 1) * (region.maxY - region.minY + 1) * (region.maxZ - region.minZ + 1);
    if (volume > limit) return { kind: 'too-big', limit, volume };

    const chunks: Chunk[] = [];
    for (let chunkZ = region.minZ >> 4; chunkZ <= region.maxZ >> 4; chunkZ++) {
        for (let chunkX = region.minX >> 4; chunkX <= region.maxX >> 4; chunkX++) {
            const chunk = world.getLoadedChunk(chunkX, chunkZ);
            if (chunk === null) return { kind: 'not-loaded' };
            chunks.push(chunk);
        }
    }

    let count = 0;
    const changed: Chunk[] = [];
    for (const chunk of chunks) {
        const before = count;
        const { minY, height } = chunk.getDimension();
        const fromX = Math.max(region.minX, chunk.getX() * 16);
        const toX = Math.min(region.maxX, chunk.getX() * 16 + 15);
        const fromZ = Math.max(region.minZ, chunk.getZ() * 16);
        const toZ = Math.min(region.maxZ, chunk.getZ() * 16 + 15);
        const fromY = Math.max(region.minY, minY);
        const toY = Math.min(region.maxY, minY + height - 1);
        for (let y = fromY; y <= toY; y++) {
            for (let z = fromZ; z <= toZ; z++) {
                for (let x = fromX; x <= toX; x++) {
                    const current = chunk.getBiome(x, y, z);
                    if (current === biome || !filter(current)) continue;
                    chunk.setBiome(x, y, z, biome);
                    count++;
                }
            }
        }
        if (count !== before) changed.push(chunk);
    }
    return count === 0 ? { kind: 'no-changes' } : { kind: 'filled', count, chunks: changed };
};
