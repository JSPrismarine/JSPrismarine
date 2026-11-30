/**
 * A projectile flying into a block, routed to the block's data-driven `onProjectileHit` hook.
 *
 * Java's `Projectile.onHitBlock` calls the block's `onProjectileHit`, which is how a burning arrow
 * lights a candle, a campfire or TNT, a trident breaks pointed dripstone and an arrow rings a
 * bell. The entity runtime reports the block a projectile flew into, with what those rules read
 * of the projectile, and this runs the hook of the block there when its state declares one.
 *
 * @javaSee Projectile.onHitBlock
 */
import type { BlockProjectileHitEvent } from '@jsprismarine/blocks';
import type { BlockPosition } from '@jsprismarine/engine-systems';

import type { ServerContent } from '../content/ServerContent';
import type { World } from './World';

/**
 * Runs the `onProjectileHit` hook of the block at a position a projectile flew into.
 *
 * @returns Whether the block there declares the hook.
 */
export const dispatchProjectileHit = (
    content: ServerContent,
    world: World,
    at: BlockPosition,
    hit: Omit<BlockProjectileHitEvent, 'block'>
): boolean => {
    const stored = world.loadedBlockAt(at.x, at.y, at.z);
    if (stored === undefined) return false;
    const state = content.blocks.types.get(stored.name)?.state(stored.states);
    if (state === undefined || !state.content.hooks.has('onProjectileHit')) return false;

    state.content.hooks.dispatch('onProjectileHit', {
        ...hit,
        block: {
            identifier: stored.name,
            position: at,
            dimension: world.getDimension().name,
            level: world.getLevel().name,
            states: state.values
        }
    });
    return true;
};
