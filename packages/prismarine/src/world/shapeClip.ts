/**
 * Where a segment meets a block's shape, Java's `VoxelShape.clip` over the boxes of `AABB.clip`.
 * A player's view ray and a falling body's feet ask it the same way.
 *
 * @javaSee VoxelShape.clip
 */
import type { BedrockCollisionBox } from '@jsprismarine/blocks/geometry';

/** A point or a vector with the three coordinates. */
export interface Point {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** The three axes, in the order a box's faces are tested. */
export const AXES = ['x', 'y', 'z'] as const;

/** One of {@link AXES}. */
export type Axis = (typeof AXES)[number];

/** A full cube, the shape of most blocks. */
export const FULL_CUBE: readonly BedrockCollisionBox[] = [[0, 0, 0, 1, 1, 1]];

/** Where a segment meets a shape. */
export interface ShapeClip {
    /** How far along the segment, from 0 to 1. */
    readonly at: number;
    /** The axis of the face it came in through. */
    readonly axis: Axis;
    /**
     * Whether the face is the one on the low side of the axis, which a segment going toward the
     * axis's positive end comes in through: west, down or north.
     */
    readonly lowFace: boolean;
}

/**
 * The squared length below which a segment meets no shape at all.
 *
 * @javaSee VoxelShape.clip
 */
const MIN_CLIP_SQR = 1e-7;

/**
 * How far along the segment the start is stepped before it is asked whether it is inside the
 * shape, so a segment that leaves a shape through its face does not meet it.
 *
 * @javaSee VoxelShape.clip
 */
const START_NUDGE = 0.001;

/**
 * How small a component of the segment can be and still have its faces tested, and how far past a
 * face's edge the segment may cross it and still meet it.
 *
 * @javaSee AABB.clipPoint
 */
const EPSILON = 1e-7;

/** The axes in the order Java walks its directions: down and up, north and south, west and east. */
const NEAREST_ORDER: readonly Axis[] = ['y', 'z', 'x'];

/**
 * The face of the direction a segment points nearest, turned around, which is the face Java says
 * a segment that starts inside a shape came in through. Java compares the components as floats
 * and keeps the first of equal directions.
 *
 * @javaSource Direction.getApproximateNearest(FFF)Lnet/minecraft/core/Direction;
 */
const nearestFace = (delta: Point): Pick<ShapeClip, 'axis' | 'lowFace'> => {
    let best: Pick<ShapeClip, 'axis' | 'lowFace'> = { axis: 'z', lowFace: true };
    let bestDot = -Infinity;
    for (const axis of NEAREST_ORDER) {
        // The negative direction comes before the positive one, so it keeps a tie with itself.
        for (const sign of [-1, 1]) {
            const dot = Math.fround(delta[axis]) * sign;
            if (dot > bestDot) {
                bestDot = dot;
                // A segment pointing the positive way came in through the low face.
                best = { axis, lowFace: sign > 0 };
            }
        }
    }
    return best;
};

/**
 * Whether a point is inside one of the boxes, as `DiscreteVoxelShape.isFullWide` answers it for
 * the voxel the point falls in: a box holds its low faces and not its high ones.
 */
const insideShape = (point: Point, cell: Point, shape: readonly BedrockCollisionBox[]): boolean =>
    shape.some(([minX, minY, minZ, maxX, maxY, maxZ]) => {
        const x = point.x - cell.x;
        const y = point.y - cell.y;
        const z = point.z - cell.z;
        return x >= minX && x < maxX && y >= minY && y < maxY && z >= minZ && z < maxZ;
    });

/**
 * Where a segment crosses one face of a box, if nearer than `best`: Java's `AABB.clipPoint`, which
 * takes a crossing strictly after the start and strictly before the nearest one so far, a little
 * past the face's edges included.
 *
 * @javaSource AABB.clipPoint
 */
const clipFace = (
    from: Point,
    delta: Point,
    axis: Axis,
    face: number,
    min: Point,
    max: Point,
    best: number
): number | undefined => {
    const at = (face - from[axis]) / delta[axis];
    if (!(0 < at && at < best)) return undefined;
    for (const other of AXES) {
        if (other === axis) continue;
        const crossed = from[other] + at * delta[other];
        if (!(min[other] - EPSILON < crossed && crossed < max[other] + EPSILON)) return undefined;
    }
    return at;
};

/**
 * Where a segment meets a shape placed in a cell, Java's `VoxelShape.clip`: a segment too short to
 * count meets nothing, one whose start is inside the shape meets it at once, and any other meets
 * the nearest face of its boxes it crosses, as `AABB.clip` finds it. A box's faces are tested
 * only along the axes the segment moves on.
 *
 * @param from - Where the segment starts.
 * @param to - Where it ends.
 * @param cell - The cell the shape is placed in.
 * @param shape - The shape's boxes, normalized to the cell.
 * @returns Where the segment meets the shape, or undefined when it misses it.
 * @javaSource VoxelShape.clip
 * @javaSource AABB.clip(Ljava/lang/Iterable;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/phys/BlockHitResult;
 * @javaSource AABB.getDirection(Lnet/minecraft/world/phys/AABB;Lnet/minecraft/world/phys/Vec3;[DLnet/minecraft/core/Direction;DDD)Lnet/minecraft/core/Direction;
 */
export const clipShape = (
    from: Point,
    to: Point,
    cell: Point,
    shape: readonly BedrockCollisionBox[]
): ShapeClip | undefined => {
    if (shape.length === 0) return undefined;
    const delta = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    if (delta.x * delta.x + delta.y * delta.y + delta.z * delta.z < MIN_CLIP_SQR) return undefined;
    const nudged = {
        x: from.x + delta.x * START_NUDGE,
        y: from.y + delta.y * START_NUDGE,
        z: from.z + delta.z * START_NUDGE
    };
    if (insideShape(nudged, cell, shape)) return { at: START_NUDGE, ...nearestFace(delta) };

    let best = 1;
    let hit: ShapeClip | undefined;
    for (const [minX, minY, minZ, maxX, maxY, maxZ] of shape) {
        const min = { x: cell.x + minX, y: cell.y + minY, z: cell.z + minZ };
        const max = { x: cell.x + maxX, y: cell.y + maxY, z: cell.z + maxZ };
        for (const axis of AXES) {
            const d = delta[axis];
            if (d > EPSILON) {
                const at = clipFace(from, delta, axis, min[axis], min, max, best);
                if (at !== undefined) {
                    best = at;
                    hit = { at, axis, lowFace: true };
                }
            } else if (d < -EPSILON) {
                const at = clipFace(from, delta, axis, max[axis], min, max, best);
                if (at !== undefined) {
                    best = at;
                    hit = { at, axis, lowFace: false };
                }
            }
        }
    }
    return hit;
};
