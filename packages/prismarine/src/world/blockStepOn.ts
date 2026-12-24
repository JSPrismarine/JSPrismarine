/**
 * An entity moving into a block, or standing on one, routed to the block's data-driven `onStepOn`
 * hook.
 *
 * Java's `Entity.checkInsideBlocks` calls `entityInside` on every block a body overlaps, which is
 * how a pressure plate, a detector rail or a tripwire learns something is on it. The entity
 * runtime reports each block a body's box has moved into, and this runs the hook of the block
 * there, when its state declares one. Java's `Entity.applyEffectsFromBlocks` also calls
 * `stepOn` on the block under a body on the ground, every tick, which is how brittle ice learns
 * something stands on it; that event carries `standing`.
 *
 * @javaSee Entity.applyEffectsFromBlocks(Ljava/util/List;Z)V
 * @javaSee Entity.checkInsideBlocks(Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/entity/InsideBlockEffectApplier$StepBasedCollector;Lit/unimi/dsi/fastutil/longs/LongSet;I)I
 */
import type { BlockState, HookActor } from '@jsprismarine/blocks';
import type { BlockPosition } from '@jsprismarine/engine-systems';

import type { ServerContent } from '../content/ServerContent';
import type { World } from './World';

/**
 * What each block state a body has stepped on resolves to in a content build, by runtime id: its
 * state there, or null when that one declares no `onStepOn`. Every body on the ground asks each
 * tick, and next to no block has the hook. A build's hooks never change, and another build is
 * another entry.
 */
const steppedOn = new WeakMap<ServerContent, Map<number, BlockState | null>>();

/** The state of the block at a position, when it declares `onStepOn`. */
const hookedStateAt = (content: ServerContent, world: World, at: BlockPosition): BlockState | undefined => {
    const runtimeId = world.loadedBlockRuntimeIdAt(at.x, at.y, at.z);
    if (runtimeId === undefined) return undefined;
    let states = steppedOn.get(content);
    if (states === undefined) {
        states = new Map();
        steppedOn.set(content, states);
    }
    let state = states.get(runtimeId);
    if (state === undefined) {
        const stored = world.loadedBlockAt(at.x, at.y, at.z);
        const read = stored === undefined ? undefined : content.blocks.types.get(stored.name)?.state(stored.states);
        state = read !== undefined && read.content.hooks.has('onStepOn') ? read : null;
        states.set(runtimeId, state);
    }
    return state ?? undefined;
};

/**
 * Runs the `onStepOn` hook of the block at a position for an entity that moved into it, or that
 * stands on it when `standing` is true.
 *
 * @param actor - Describes the entity, for a block that declares the hook.
 * @returns Whether the block there declares the hook.
 */
export const dispatchStepOn = (
    content: ServerContent,
    world: World,
    at: BlockPosition,
    actor: () => HookActor,
    standing = false
): boolean => {
    const state = hookedStateAt(content, world, at);
    if (state === undefined) return false;

    state.content.hooks.dispatch('onStepOn', {
        block: {
            identifier: state.type.identifier,
            position: at,
            dimension: world.getDimension().name,
            level: world.getLevel().name,
            states: state.values
        },
        entity: actor(),
        ...(standing ? { standing } : {})
    });
    return true;
};
