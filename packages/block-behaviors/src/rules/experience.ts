/**
 * The experience a broken block gives: a number drawn from the block's range, which silk touch's
 * `block_experience` effect sets to nothing, released as an orb at the block's middle. Only a break that drops the block's resources gives any, so a creative
 * break, a break with the wrong tool and a break the world made give none.
 */
import type { BlockBreakEvent } from '@jsprismarine/blocks';

import { centerOf } from '../geometry';
import type { WorldActions } from '../world';
import { hasSilkTouch } from './heldItem';

/** A block's experience range, both ends included, Java's `UniformInt` or `ConstantInt`. */
export interface ExperienceRange {
    readonly min: number;
    readonly max: number;
}

/**
 * Releases the experience a break gives.
 *
 * @javaSource Block.tryDropExperience
 * @javaSee EnchantmentHelper.processBlockExperience
 */
export const dropBlockExperience = (world: WorldActions, event: BlockBreakEvent, range: ExperienceRange): void => {
    if (event.dropsExperience === false || event.correctTool === false || hasSilkTouch(event.itemStack)) return;
    const amount = range.min + Math.floor(world.random() * (range.max - range.min + 1));
    if (amount > 0) world.spawnEntity(centerOf(event.brokenBlock.position), 'minecraft:xp_orb', { value: amount });
};
