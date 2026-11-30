/**
 * The connection states a fence, a pane and a wall recompute from their
 * neighbors.
 *
 * The three shapes use two different state spellings. Fences, panes and bars
 * carry the `minecraft:connection_*` trait states as booleans; walls carry
 * `wall_connection_type_*` with a height and a `wall_post_bit`. A family
 * patches only the states its block actually has, so a block whose palette
 * entry carries neither is left alone.
 */
import type { HookBlock } from '@jsprismarine/blocks';

import type { HorizontalFace } from '../geometry';
import { HORIZONTAL_FACES, offset } from '../geometry';
import { bareName, hasState, stateBoolean } from '../state';
import type { BlockStates, WorldActions } from '../world';
import { isSolidSupport } from './support';

/** Which connection rule a block follows. */
export type ConnectionKind = 'fence' | 'pane' | 'wall';

/** The trait state a fence, a pane or a set of bars carries per direction. */
export const CONNECTION_STATES: Readonly<Record<HorizontalFace, string>> = {
    north: 'minecraft:connection_north',
    south: 'minecraft:connection_south',
    west: 'minecraft:connection_west',
    east: 'minecraft:connection_east'
};

/** The state a wall carries per direction, which holds a height rather than a flag. */
export const WALL_CONNECTION_STATES: Readonly<Record<HorizontalFace, string>> = {
    north: 'wall_connection_type_north',
    south: 'wall_connection_type_south',
    west: 'wall_connection_type_west',
    east: 'wall_connection_type_east'
};

/** The three heights a wall connection takes. */
export type WallConnection = 'none' | 'short' | 'tall';

const isFenceName = (name: string): boolean => name.endsWith('fence') && !name.endsWith('fence_gate');

const isNetherFenceName = (name: string): boolean => name === 'nether_brick_fence';

const isPaneName = (name: string): boolean => name.endsWith('_pane') || name.endsWith('_bars');

const isWallName = (name: string): boolean => name.endsWith('_wall') && !name.endsWith('_wall_sign');

const isGateName = (name: string): boolean => name.endsWith('fence_gate');

/**
 * Whether a thin block connects to the neighbor on one face.
 *
 * A fence joins fences of its own group, walls, gates and solid blocks, and
 * a nether brick fence counts as its own group so it refuses wooden ones.
 * Panes and bars join each other, walls and solid blocks, and refuse fences.
 */
export const connectsTo = (
    world: WorldActions,
    kind: ConnectionKind,
    block: HookBlock,
    face: HorizontalFace
): boolean => {
    const position = offset(block.position, face);
    const neighbor = world.getBlock(position);
    if (neighbor === undefined) return false;

    const self = bareName(block.identifier);
    const other = bareName(neighbor.identifier);

    if (isFenceName(other)) {
        if (kind === 'pane') return false;
        if (kind === 'wall') return true;
        return isNetherFenceName(other) === isNetherFenceName(self);
    }
    if (isPaneName(other)) return kind !== 'fence';
    if (isWallName(other) || isGateName(other)) return true;

    return isSolidSupport(world, position);
};

/** The states a fence, a pane or a set of bars takes from its four neighbors. */
export const connectionStates = (world: WorldActions, kind: ConnectionKind, block: HookBlock): BlockStates => {
    const states: Record<string, boolean> = {};
    for (const face of HORIZONTAL_FACES) {
        const name = CONNECTION_STATES[face];
        if (!hasState(block, name)) continue;
        states[name] = connectsTo(world, kind, block, face);
    }
    return states;
};

/**
 * The states a wall takes from its neighbors.
 *
 * A connection is tall when a solid block sits on the wall, which is the
 * rule that makes a wall under a slab reach up to it, and the post follows
 * Java's `shouldRaisePost`.
 */
export const wallStates = (world: WorldActions, block: HookBlock): BlockStates => {
    const above = isSolidSupport(world, offset(block.position, 'up'));
    const states: Record<string, string | boolean> = {};

    for (const face of HORIZONTAL_FACES) {
        const name = WALL_CONNECTION_STATES[face];
        if (!hasState(block, name)) continue;
        const connection: WallConnection = connectsTo(world, 'wall', block, face)
            ? coversSide(world, block, face, above)
                ? 'tall'
                : 'short'
            : 'none';
        states[name] = connection;
    }

    if (hasState(block, 'wall_post_bit')) states['wall_post_bit'] = raisesPost(world, block, above, states);

    return states;
};

/**
 * Whether the block above a wall covers one of its sides, which makes that side tall: a solid
 * block covers every side, and a wall above covers the sides where it has an arm, as Java's
 * `WallBlock.isCovered` tests the shape above against each side.
 */
const coversSide = (world: WorldActions, block: HookBlock, face: HorizontalFace, solidAbove: boolean): boolean => {
    const above = world.getBlock(offset(block.position, 'up'));
    if (above !== undefined && isWallName(bareName(above.identifier))) {
        const side = above.states[WALL_CONNECTION_STATES[face]];
        return side !== undefined && side !== 'none';
    }
    return solidAbove;
};

/** The blocks Java always raises a wall's post under, `BlockTags.WALL_POST_OVERRIDE`. */
const WALL_POST_OVERRIDE_TAG = 'minecraft:wall_post_override';

/**
 * Whether a wall raises its post, Java's `WallBlock.shouldRaisePost`: under a wall that has
 * one, at an end, a corner, a lone post or a T, and otherwise only where a tall pair along one
 * axis does not hide it and the block above calls for it.
 *
 * @javaSource WallBlock.shouldRaisePost
 */
const raisesPost = (
    world: WorldActions,
    block: HookBlock,
    coveredAbove: boolean,
    sides: Readonly<Record<string, string | boolean>>
): boolean => {
    const above = world.getBlock(offset(block.position, 'up'));
    if (above !== undefined && isWallName(bareName(above.identifier)) && stateBoolean(above, 'wall_post_bit')) {
        return true;
    }
    const side = (face: HorizontalFace): unknown => sides[WALL_CONNECTION_STATES[face]] ?? 'none';
    const none = (face: HorizontalFace): boolean => side(face) === 'none';
    if (
        (none('north') && none('south') && none('west') && none('east')) ||
        none('north') !== none('south') ||
        none('west') !== none('east')
    ) {
        return true;
    }
    if (
        (side('north') === 'tall' && side('south') === 'tall') ||
        (side('east') === 'tall' && side('west') === 'tall')
    ) {
        return false;
    }
    const override = above !== undefined && world.hasBlockTag?.(above, WALL_POST_OVERRIDE_TAG) === true;
    return override || coveredAbove;
};
