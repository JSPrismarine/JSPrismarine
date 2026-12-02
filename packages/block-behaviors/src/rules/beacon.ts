/**
 * The pyramid under a beacon: how many full layers of base blocks it stands on, which decides the
 * effects it offers and how far they reach.
 */
import type { BlockPosition } from '@jsprismarine/blocks';

import { bareName } from '../state';
import type { WorldActions } from '../world';

/** The Java tag of the blocks a pyramid is built from. */
const BEACON_BASE_BLOCKS = 'minecraft:beacon_base_blocks';

/** The most layers a pyramid counts. */
const MAX_LEVELS = 4;

/** The blocks the vanilla tag lists, for a host that answers no tags. */
const BEACON_BASE_NAMES: ReadonlySet<string> = new Set([
    'iron_block',
    'gold_block',
    'emerald_block',
    'diamond_block',
    'netherite_block'
]);

/**
 * How many full layers of base blocks stand under a beacon, from the one right below it, up to
 * four. A block is a base block when the host's `minecraft:beacon_base_blocks` tag holds it, or,
 * for a host that answers no tags, when it is one the vanilla tag lists.
 * @javaSource BeaconBlockEntity.updateBase
 */
export const beaconLevels = (world: WorldActions, position: BlockPosition): number => {
    let levels = 0;
    for (let level = 1; level <= MAX_LEVELS; level += 1) {
        for (let x = -level; x <= level; x += 1) {
            for (let z = -level; z <= level; z += 1) {
                const block = world.getBlock({ x: position.x + x, y: position.y - level, z: position.z + z });
                if (block === undefined) return levels;
                const base =
                    world.hasBlockTag?.(block, BEACON_BASE_BLOCKS) ?? BEACON_BASE_NAMES.has(bareName(block.identifier));
                if (!base) return levels;
            }
        }
        levels = level;
    }
    return levels;
};
