/**
 * The one chunk everything near a body lies in, which tells whether an answer read from the blocks
 * around the body still stands.
 *
 * What a body's box is in and what its feet rest on are asked every tick, and a body standing still
 * gets the same answer until a block near it changes. The dimension's block-write version moves
 * with every write anywhere in it, a leaf decaying a hundred blocks away among them. A chunk's own
 * block revision moves with the writes in that chunk alone, so an answer kept under the chunk's
 * identity and revision outlives the rest.
 */
import type { EntityPosition } from '@jsprismarine/entities';

import type { ContentBlockAccess, ContentBlockChunk } from '../../content/world/adapter';

/** How wide a chunk is, as the shift that divides a block coordinate by it. */
const CHUNK_BITS = 4;

/**
 * The loaded chunk holding every block within `reach` of a position, measured sideways.
 *
 * @param blocks - The dimension's blocks.
 * @param at - The position, which need not be a whole block.
 * @param reach - How far to each side the blocks read lie, in blocks.
 * @returns The chunk, or undefined when the reach crosses into a second one, when none is loaded
 *   there and when the host names no chunks. The dimension's block-write version stands in then.
 */
export const chunkAround = (
    blocks: Pick<ContentBlockAccess, 'blockChunkAt'>,
    at: EntityPosition,
    reach: number
): ContentBlockChunk | undefined => {
    const x = Math.floor(at.x - reach);
    const z = Math.floor(at.z - reach);
    if (x >> CHUNK_BITS !== Math.floor(at.x + reach) >> CHUNK_BITS) return undefined;
    if (z >> CHUNK_BITS !== Math.floor(at.z + reach) >> CHUNK_BITS) return undefined;
    return blocks.blockChunkAt?.({ x, y: Math.floor(at.y), z });
};
