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

/** The three axes, in the order the clip walks them. */
const AXES = ['x', 'y', 'z'] as const;

/** The face a ray going the way of one axis's sign comes in through. */
const ENTRY_FACE: Readonly<Record<(typeof AXES)[number], readonly [positive: BlockFace, negative: BlockFace]>> = {
    x: ['west', 'east'],
    y: ['down', 'up'],
    z: ['north', 'south']
};

/** One box crossing: how far along the ray, from 0 to 1, and the face it came in through. */
interface BoxCrossing {
    readonly at: number;
    readonly face: BlockFace;
}

/**
 * Where a segment first enters a box, Java's `AABB.clip`: the slab test over the three axes.
 * A segment that starts inside the box meets it at once, through the face it points away from,
 * as `VoxelShape.clip` answers.
 *
 * @javaSee AABB.clip(Ljava/lang/Iterable;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/phys/BlockHitResult;
 * @javaSee VoxelShape.clip
 */
const crossBox = (
    from: BlockPosition,
    delta: BlockPosition,
    min: BlockPosition,
    max: BlockPosition
): BoxCrossing | undefined => {
    let enter = 0;
    let exit = 1;
    let face: BlockFace | undefined;
    for (const axis of AXES) {
        const d = delta[axis];
        if (d === 0) {
            if (from[axis] < min[axis] || from[axis] > max[axis]) return undefined;
            continue;
        }
        const near = ((d > 0 ? min[axis] : max[axis]) - from[axis]) / d;
        const far = ((d > 0 ? max[axis] : min[axis]) - from[axis]) / d;
        if (near > enter) {
            enter = near;
            face = ENTRY_FACE[axis][d > 0 ? 0 : 1];
        }
        exit = Math.min(exit, far);
        if (enter > exit) return undefined;
    }
    if (face !== undefined) return { at: enter, face };
    // Inside already: the face opposite the axis the ray mostly follows.
    const main = AXES.reduce((best, axis) => (Math.abs(delta[axis]) > Math.abs(delta[best]) ? axis : best));
    return { at: 0, face: ENTRY_FACE[main][delta[main] > 0 ? 1 : 0] };
};

/** The nearest crossing of the boxes of a shape placed in a cell. */
const crossShape = (
    from: BlockPosition,
    delta: BlockPosition,
    cell: BlockPosition,
    shape: readonly BedrockCollisionBox[]
): BoxCrossing | undefined => {
    let best: BoxCrossing | undefined;
    for (const [minX, minY, minZ, maxX, maxY, maxZ] of shape) {
        const crossing = crossBox(
            from,
            delta,
            { x: cell.x + minX, y: cell.y + minY, z: cell.z + minZ },
            { x: cell.x + maxX, y: cell.y + maxY, z: cell.z + maxZ }
        );
        if (crossing !== undefined && (best === undefined || crossing.at < best.at)) best = crossing;
    }
    return best;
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

/** The fluid in a cell the clip stops at, with the block that holds it, or undefined. */
const clippedFluid = (world: ClipWorld, cell: BlockPosition, block: ClipBlock, clip: FluidClip) => {
    if (clip === 'none') return undefined;
    const own = liquidStateOf(block);
    const layer = own === undefined ? world.liquidAt?.(cell) : undefined;
    const fluid = own ?? liquidStateOf(layer);
    if (fluid === undefined || (clip === 'source_only' && !fluid.source)) return undefined;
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
    clip: FluidClip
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
        const hit = hitIn(world, from, delta, { ...cell }, clip);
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
    delta: BlockPosition,
    cell: BlockPosition,
    clip: FluidClip
): ClipHit | undefined => {
    const block = world.blockAt(cell);
    if (block === undefined) return undefined;
    const solid = crossShape(from, delta, cell, block.shape);
    const held = clippedFluid(world, cell, block, clip);
    const liquid =
        held === undefined
            ? undefined
            : crossShape(from, delta, cell, [
                  [0, 0, 0, 1, fluidHeight(world, cell, held.fluid.kind, held.fluid.amount), 1]
              ]);
    // Java's `BlockGetter.clip` keeps the block's hit when it is no farther than the fluid's.
    const useFluid = liquid !== undefined && (solid === undefined || liquid.at < solid.at);
    const crossing = useFluid ? liquid : solid;
    if (crossing === undefined) return undefined;
    return {
        cell,
        block: useFluid && held !== undefined ? held.block : block,
        face: crossing.face,
        location: {
            x: from.x + delta.x * crossing.at,
            y: from.y + delta.y * crossing.at,
            z: from.z + delta.z * crossing.at
        }
    };
};
