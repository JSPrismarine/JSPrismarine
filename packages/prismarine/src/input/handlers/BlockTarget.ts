import type { Vector3 } from '@jsprismarine/math';
import { CREATIVE_REACH } from '../../entity/Combat';
import type PlayerSession from '../../player/PlayerSession';

/**
 * How far from the player a block named in a packet may stand.
 *
 * Every packet checked through {@link blockTargetRejection} comes from a screen the player
 * opened by using the block, so a real position is within reach. `CREATIVE_REACH` is the
 * furthest any player can use a block from, and the extra block covers the distance from a
 * player's feet to their eyes and from a block's corner to its middle. This bounds nonsense;
 * it is not an anti-cheat reach check.
 */
export const MAX_BLOCK_TARGET_DISTANCE = CREATIVE_REACH + 1;

/**
 * What {@link blockTargetRejection} reads of the session that sent a block position: where its
 * player's eyes are, and the world the block is read in.
 */
export type BlockTargetSender = Pick<PlayerSession, 'getViewPosition' | 'getWorld'>;

/**
 * Why a block position a client sent must not be acted on, or null when it names one of
 * `blocks` within reach.
 *
 * Three checks, cheapest first. The position has to be within
 * {@link MAX_BLOCK_TARGET_DISTANCE} of the player. Its chunk has to be in memory already:
 * the block is read through `getLoadedChunk`, never `getChunkAt`, so a crafted packet cannot
 * make the server load or generate terrain. The block there has to be one of `blocks`.
 *
 * The block is checked rather than a block entity because the server only files block
 * entities it read from disk; a lectern a player placed has none, and refusing it would
 * drop every legitimate packet.
 *
 * @param sender - The session that sent the position.
 * @param position - The block position the packet names.
 * @param blocks - The block names the packet may name, such as `minecraft:lectern`.
 * @returns The reason to drop the packet, fit for a log line, or null to go ahead.
 */
export const blockTargetRejection = (
    sender: BlockTargetSender,
    position: Vector3,
    blocks: ReadonlySet<string> | ((name: string) => boolean)
): string | null => {
    const distance = sender.getViewPosition().distanceTo(position);
    if (!Number.isFinite(distance) || distance > MAX_BLOCK_TARGET_DISTANCE) {
        return `it is ${distance.toFixed(1)} blocks away`;
    }

    const x = position.getX();
    const y = position.getY();
    const z = position.getZ();
    const chunk = sender.getWorld().getLoadedChunk(x >> 4, z >> 4);
    if (chunk === null) return 'its chunk is not loaded';

    const { name } = chunk.getBlock(x, y, z);
    if (typeof blocks === 'function' ? !blocks(name) : !blocks.has(name)) return `the block there is ${name}`;

    return null;
};
