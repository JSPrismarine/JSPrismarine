/**
 * The two halves of a tall plant, which Bedrock marks with `upper_block_bit`, or for tall seagrass
 * with a `sea_grass_type` of `double_top` over `double_bot`.
 */
import type { BlockBreakEvent, HookBlock } from '@jsprismarine/blocks';

import { offset } from '../geometry';
import { AIR, WATER } from '../identifiers';
import { stateBoolean, stateString } from '../state';
import type { WorldActions } from '../world';

/** Whether a block is the upper half of a tall plant. */
const isUpperHalf = (block: HookBlock): boolean =>
    stateBoolean(block, 'upper_block_bit') || stateString(block, 'sea_grass_type', 'default') === 'double_top';

/** Whether a block is the lower half of a tall plant of the given kind. */
const isLowerHalf = (block: HookBlock | undefined, identifier: string): block is HookBlock =>
    block !== undefined &&
    block.identifier === identifier &&
    !stateBoolean(block, 'upper_block_bit') &&
    stateString(block, 'sea_grass_type', 'double_bot') === 'double_bot';

/**
 * A creative player breaking a tall plant's upper half takes the lower half away with it and
 * drops nothing: the lower half goes quietly before it could break and drop for losing its top.
 * Tall seagrass leaves its water.
 *
 * @javaSource DoublePlantBlock.playerWillDestroy
 * @javaSource DoublePlantBlock.preventDropFromBottomPart
 */
export const clearLowerHalfQuietly = (world: WorldActions, event: BlockBreakEvent): void => {
    if (event.preventsDrops !== true || !isUpperHalf(event.brokenBlock)) return;
    const below = offset(event.brokenBlock.position, 'down');
    const lower = world.getBlock(below);
    if (!isLowerHalf(lower, event.brokenBlock.identifier)) return;
    const seagrass = stateString(lower, 'sea_grass_type', 'default') === 'double_bot';
    world.setBlock(below, seagrass ? WATER : AIR, seagrass ? { liquid_depth: 0 } : {});
};
