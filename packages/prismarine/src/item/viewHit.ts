/**
 * Where a player's view first meets a block or a fluid, Java's `Level.clip`, which
 * `Item.getPlayerPOVHitResult` runs from the player's eyes out to its block interaction range.
 *
 * The ray stops at a block's shape and, as the clip's fluid setting says, at a fluid's surface,
 * whichever of the two it meets first in a cell. Java stops at a block's outline; neither edition
 * publishes outline shapes, so the block's collision shape stands in for it, and a block with
 * none, such as a flower or a rail, lets the ray through.
 *
 * @javaSee Item.getPlayerPOVHitResult
 */
import { liquidStateOf } from '@jsprismarine/block-behaviors';
import type { BedrockCollisionBox } from '@jsprismarine/blocks/geometry';
import type { BlockFace, BlockPosition, FluidClip } from '@jsprismarine/item-behaviors';

import { AXES, clipShape } from '../world/shapeClip';
import type { Axis } from '../world/shapeClip';

/** A block as the clip reads it: what it is, and the boxes the ray stops at. */
export interface ClipBlock {
    readonly identifier: string;
    readonly states: Readonly<Record<string, string | number | boolean>>;
    /** The block's shape, normalized to its cell. */
    readonly shape: readonly BedrockCollisionBox[];
}

/** The world the clip reads. */
export interface ClipWorld {
    /** The block in a cell, or undefined where the world is not loaded. */
    blockAt(cell: BlockPosition): ClipBlock | undefined;
    /** The liquid in a cell's second layer, where Bedrock keeps a waterlogged block's water. */
    liquidAt?(cell: BlockPosition): Pick<ClipBlock, 'identifier' | 'states'> | undefined;
}

/** The first block or fluid the ray met. */
export interface ClipHit {
    /** The cell it met. */
    readonly cell: BlockPosition;
    /** The block in that cell, which is the fluid's own block when the ray met the fluid. */
    readonly block: Pick<ClipBlock, 'identifier' | 'states'>;
    /** The face it came in through. */
    readonly face: BlockFace;
    /** The exact point it met. */
    readonly location: BlockPosition;
}

/** The face a segment coming in through the low or the high side of an axis meets. */
const ENTRY_FACE: Readonly<Record<Axis, readonly [low: BlockFace, high: BlockFace]>> = {
    x: ['west', 'east'],
    y: ['down', 'up'],
    z: ['north', 'south']
};

/**
 * How high a fluid stands in its cell, Java's `FluidState.getHeight`: the whole cell under the
 * same fluid, otherwise its amount in ninths, so a source with open air above stands 8/9 high.
 *
 * @javaSource FlowingFluid.getHeight
 */
const fluidHeight = (world: ClipWorld, cell: BlockPosition, kind: string, amount: number): number => {
    const above = { x: cell.x, y: cell.y + 1, z: cell.z };
    const over = fluidAt(world, above);
    return over?.kind === kind ? 1 : amount / 9;
};

/** The fluid a cell holds, in its block or in its second layer. */
const fluidAt = (world: ClipWorld, cell: BlockPosition) =>
    liquidStateOf(world.blockAt(cell)) ?? liquidStateOf(world.liquidAt?.(cell));

/**
 * Which fluids stop a clip: those of an item's view, or only water, as Java's
 * `ClipContext.Fluid.WATER` stops 26.3's long-fall ray.
 */
export type ClipFluid = FluidClip | 'water';

/** The fluid in a cell the clip stops at, with the block that holds it, or undefined. */
const clippedFluid = (world: ClipWorld, cell: BlockPosition, block: ClipBlock, clip: ClipFluid) => {
    if (clip === 'none') return undefined;
    const own = liquidStateOf(block);
    const layer = own === undefined ? world.liquidAt?.(cell) : undefined;
    const fluid = own ?? liquidStateOf(layer);
    if (
        fluid === undefined ||
        (clip === 'source_only' && !fluid.source) ||
        (clip === 'water' && fluid.kind !== 'water')
    )
        return undefined;
    return { fluid, block: own === undefined && layer !== undefined ? layer : block };
};

/**
 * The first block or fluid a segment meets, Java's `BlockGetter.clip`: the cells along the
 * segment in order, and in each the nearer of the block's shape and the fluid's surface. A cell
 * the world has not loaded stops nothing.
 *
 * @param from - Where the ray starts, a player's eyes.
 * @param to - Where it ends, the eyes plus the look times the reach.
 * @param clip - Which fluids stop it.
 * @javaSee BlockGetter.clip
 */
export const clipView = (
    from: BlockPosition,
    to: BlockPosition,
    world: ClipWorld,
    clip: ClipFluid
): ClipHit | undefined => {
    const delta = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    if (delta.x === 0 && delta.y === 0 && delta.z === 0) return undefined;

    const cell = { x: Math.floor(from.x), y: Math.floor(from.y), z: Math.floor(from.z) };
    const end = { x: Math.floor(to.x), y: Math.floor(to.y), z: Math.floor(to.z) };
    const step = { x: Math.sign(delta.x), y: Math.sign(delta.y), z: Math.sign(delta.z) };
    // How far along the segment each axis crosses its next cell boundary, and how far apart its
    // boundaries are.
    const next = { x: Infinity, y: Infinity, z: Infinity };
    const span = { x: Infinity, y: Infinity, z: Infinity };
    for (const axis of AXES) {
        if (step[axis] === 0) continue;
        span[axis] = Math.abs(1 / delta[axis]);
        const boundary = step[axis] > 0 ? cell[axis] + 1 : cell[axis];
        next[axis] = (boundary - from[axis]) / delta[axis];
    }

    for (;;) {
        const hit = hitIn(world, from, to, { ...cell }, clip);
        if (hit !== undefined) return hit;
        if (cell.x === end.x && cell.y === end.y && cell.z === end.z) return undefined;
        const axis = next.x <= next.y && next.x <= next.z ? 'x' : next.y <= next.z ? 'y' : 'z';
        if (next[axis] > 1) return undefined;
        cell[axis] += step[axis];
        next[axis] += span[axis];
    }
};

/** What the segment meets in one cell: the nearer of the block's shape and the fluid's surface. */
const hitIn = (
    world: ClipWorld,
    from: BlockPosition,
    to: BlockPosition,
    cell: BlockPosition,
    clip: ClipFluid
): ClipHit | undefined => {
    const block = world.blockAt(cell);
    if (block === undefined) return undefined;
    const solid = clipShape(from, to, cell, block.shape);
    const held = clippedFluid(world, cell, block, clip);
    const liquid =
        held === undefined
            ? undefined
            : clipShape(from, to, cell, [
                  [0, 0, 0, 1, fluidHeight(world, cell, held.fluid.kind, held.fluid.amount), 1]
              ]);
    // Java's `BlockGetter.clip` keeps the block's hit when it is no farther than the fluid's.
    const useFluid = liquid !== undefined && (solid === undefined || liquid.at < solid.at);
    const crossing = useFluid ? liquid : solid;
    if (crossing === undefined) return undefined;
    return {
        cell,
        block: useFluid && held !== undefined ? held.block : block,
        face: ENTRY_FACE[crossing.axis][crossing.lowFace ? 0 : 1],
        location: {
            x: from.x + (to.x - from.x) * crossing.at,
            y: from.y + (to.y - from.y) * crossing.at,
            z: from.z + (to.z - from.z) * crossing.at
        }
    };
};
