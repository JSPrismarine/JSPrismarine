/**
 * A blast that triggers blocks, routed to each reached block's data-driven `onExplosionHit` hook.
 *
 * Java's `ServerExplosion.interactWithBlocks` calls `onExplosionHit` on every position its rays
 * reached. A blast whose block interaction is `TRIGGER_BLOCK`, a wind charge's, breaks nothing:
 * it presses the buttons, opens the doors and rings the bells it reaches instead.
 *
 * @javaSee ServerExplosion.interactWithBlocks
 */
import type { BlockPosition } from '@jsprismarine/engine-systems';

import type { ServerContent } from '../content/ServerContent';
import type { World } from './World';

/**
 * Runs the `onExplosionHit` hook of the block at a position a triggering blast reached.
 *
 * @returns Whether the block there declares the hook.
 */
export const dispatchExplosionHit = (content: ServerContent, world: World, at: BlockPosition): boolean => {
    const stored = world.loadedBlockAt(at.x, at.y, at.z);
    if (stored === undefined) return false;
    const state = content.blocks.types.get(stored.name)?.state(stored.states);
    if (state === undefined || !state.content.hooks.has('onExplosionHit')) return false;

    state.content.hooks.dispatch('onExplosionHit', {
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
