/**
 * Java's `LivingEntity.travel` on land: the drag, the friction and the stride a mob's input gives.
 *
 * @javaSee LivingEntity.travel
 */

/** Java's horizontal drag on an airborne entity, applied once a tick. */
export const DRAG = 0.91;

/** Java's default slipperiness for a block the loaded world cannot resolve. */
export const DEFAULT_BLOCK_FRICTION = 0.6;

/**
 * The numerator of Java's `LivingEntity.getFrictionInfluencedSpeed`, the cube of the default friction.
 *
 * @javaSource LivingEntity.getFrictionInfluencedSpeed
 */
const FRICTION_SPEED_REFERENCE = 0.21600002;

/**
 * Java's `LivingEntity.getFlyingSpeed`: what a mob's input is scaled by while it is off the ground.
 *
 * @javaSource LivingEntity.getFlyingSpeed
 */
const AIR_SPEED = 0.02;

/**
 * The share of its forward input a mob keeps when it moves, Java's `zza *= 0.98F` in
 * `LivingEntity.aiStep`, which runs before the tick's travel.
 *
 * @javaSee LivingEntity.aiStep
 */
const INPUT_DAMPING = 0.98;

/** One tick of a walk: how far the mob goes, and the momentum it carries into the next tick. */
export interface WalkStride {
    /** Blocks moved along the heading this tick. */
    readonly stride: number;
    /** Blocks per tick carried into the next tick, after drag. */
    readonly momentum: number;
}

/**
 * One tick of Java's `LivingEntity.travel` along a mob's heading.
 *
 * Java's move control sets a mob's forward input to its speed, the movement attribute times the
 * goal's speed modifier, `aiStep` damps it to 0.98 of that, and `moveRelative` scales that input
 * by the speed again on the ground,
 * or by `0.02` in the air. The momentum then loses the block's friction times `0.91`, or `0.91`
 * in the air. A zombie at `0.23` settles at `0.98 × 0.23² / (1 - 0.546)`, about `0.114` blocks a tick,
 * and a slime covers ground only in the hop its jump tick launched.
 *
 * @param momentum - Blocks per tick the walk carried out of the last tick.
 * @param speed - The movement attribute times the goal's speed multiplier.
 * @param grounded - Whether the mob stands on the ground at the start of the tick.
 * @param friction - The Java friction of the block under the mob.
 * @param speedFactor - The block speed factor, Java's `Entity.getBlockSpeedFactor`, which
 *   `Entity.move` scales the momentum by after the move: 0.4 on soul sand or honey.
 * @returns The stride this tick and the momentum left for the next.
 * @javaSource LivingEntity.travel
 */
export const walkStride = (
    momentum: number,
    speed: number,
    grounded: boolean,
    friction: number,
    speedFactor = 1
): WalkStride => {
    // `aiStep` damps the forward input, and `moveRelative` normalizes an input longer than one block.
    const input = Math.min(speed * INPUT_DAMPING, 1);
    const acceleration = grounded ? input * speed * (FRICTION_SPEED_REFERENCE / friction ** 3) : input * AIR_SPEED;
    const stride = momentum + acceleration;
    return { stride, momentum: stride * speedFactor * (grounded ? friction * DRAG : DRAG) };
};
