/**
 * Redstone power-change hooks for resolved block content.
 *
 * The engine reports neighbor updates in the order its signal system computes
 * them. This bridge compares the new power with the previous value, then
 * dispatches the active state's `onRedstoneUpdate` hook when that reading
 * changes.
 */
import type { BlockRef, BlockPosition } from '@jsprismarine/engine-systems';

import type { ServerContent } from '../content/ServerContent';
import type { World } from './World';
import { blockPositionKeys, coordinatePairKey } from './positionKeys';

/** The content, live world, and error reporter needed by the redstone bridge. */
export interface ContentRedstoneUpdateOptions {
    /** Resolved block types and their hook tables. */
    readonly content: ServerContent;
    /** The world to read at dispatch time. */
    readonly world: () => World | undefined;
    /** Where a failing hook is reported once per block identifier. */
    readonly report: (identifier: string, error: unknown) => void;
}

/** The power-change dispatcher and the cache invalidation the world lifecycle needs. */
export interface ContentRedstoneUpdateHandlers {
    /** Whether a block at this position has a resolved redstone hook. */
    shouldDispatch?(at: BlockPosition, block: BlockRef): boolean;
    /** Dispatches a change in redstone power to the active content state. */
    dispatch(at: BlockPosition, block: BlockRef, power: number): void;
    /** Clears the cached reading after a block at this position changes. */
    forgetPosition(at: BlockPosition): void;
    /** Clears every cached reading in a chunk that unloads. */
    forgetChunk(chunkX: number, chunkZ: number): void;
}

/**
 * Builds the redstone hook dispatcher for one world's resolved content.
 *
 * Power readings are scoped to loaded chunks and discarded when a block
 * changes or its chunk unloads. Neighbor hooks run separately through the
 * content block adapter.
 *
 * @param options - The content, live world, and error reporter.
 * @returns A dispatcher and its world-lifecycle invalidation methods.
 */
export const contentRedstoneUpdateHandlers = (options: ContentRedstoneUpdateOptions): ContentRedstoneUpdateHandlers => {
    const { content, world, report } = options;
    /** Whether any state of a block has a redstone hook. Most blocks have none, and are asked beside every write. */
    const hooked = new Map<string, boolean>();
    const mayDispatch = (name: string): boolean => {
        let known = hooked.get(name);
        if (known === undefined) {
            const states = content.blocks.types.get(name)?.states ?? [];
            known = states.some((state) => state.content.hooks.has('onRedstoneUpdate'));
            hooked.set(name, known);
        }
        return known;
    };
    const reported = new Set<string>();
    const powerByChunk = new Map<string | number, Map<string | number, number>>();
    const dispatching = new Map<string | number, Set<string | number>>();

    return {
        shouldDispatch(at, block) {
            if (!mayDispatch(block.name)) return false;
            const live = world();
            if (live === undefined) return false;
            const stored = live.loadedBlockAt(at.x, at.y, at.z);
            if (stored === undefined || stored.name !== block.name) return false;

            const type = content.blocks.types.get(block.name);
            return type?.state(stored.states).content.hooks.has('onRedstoneUpdate') ?? false;
        },
        dispatch(at, block, power) {
            const live = world();
            if (live === undefined) return;
            const stored = live.loadedBlockAt(at.x, at.y, at.z);
            if (stored === undefined || stored.name !== block.name) return;

            const type = content.blocks.types.get(block.name);
            if (type === undefined) return;
            const state = type.state(stored.states);
            const hooks = state.content.hooks;
            if (!hooks.has('onRedstoneUpdate')) return;

            const { chunk, position: key } = blockPositionKeys(at.x, at.y, at.z);
            const positions = powerByChunk.get(chunk) ?? new Map<string | number, number>();
            const previous = positions.get(key);
            positions.set(key, power);
            powerByChunk.set(chunk, positions);
            const changed = previous !== power && !(previous === undefined && power === 0);
            if (!changed) return;

            const positionsDispatching = dispatching.get(chunk) ?? new Set<string | number>();
            positionsDispatching.add(key);
            dispatching.set(chunk, positionsDispatching);
            try {
                hooks.dispatch('onRedstoneUpdate', {
                    block: {
                        identifier: block.name,
                        position: at,
                        dimension: live.getDimension().name,
                        level: live.getLevel().name,
                        states: state.values
                    },
                    power
                });
            } catch (error: unknown) {
                if (!reported.has(block.name)) {
                    reported.add(block.name);
                    report(block.name, error);
                }
            } finally {
                positionsDispatching.delete(key);
                if (positionsDispatching.size === 0) dispatching.delete(chunk);
                // A hook may swap the block's identifier, which clears this cache entry. Keep
                // the edge just handled so the paired state does not replay it recursively.
                positions.set(key, power);
            }
        },
        forgetPosition(at) {
            const { chunk, position } = blockPositionKeys(at.x, at.y, at.z);
            if (!dispatching.get(chunk)?.has(position)) powerByChunk.get(chunk)?.delete(position);
        },
        forgetChunk(chunkX, chunkZ) {
            powerByChunk.delete(coordinatePairKey(chunkX, chunkZ));
        }
    };
};
