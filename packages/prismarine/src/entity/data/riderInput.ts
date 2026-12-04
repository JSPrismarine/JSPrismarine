/**
 * The movement keys a player holds, which a minecart the player sits in front of reads.
 *
 * Java's server keeps each player's last `ServerboundPlayerInputPacket` and turns its keys into
 * the way the player wants to go, `ServerPlayer.getLastClientMoveIntent`, which
 * `OldMinecartBehavior.moveAlongTrack` adds to a cart nearly at rest. A player steering a boat
 * or a mount moves it on its own client and needs none of this.
 */

/** The four movement keys, held or not. */
export interface MoveKeys {
    readonly forward: boolean;
    readonly backward: boolean;
    readonly left: boolean;
    readonly right: boolean;
}

/** A direction across the ground. */
export interface GroundVector {
    readonly x: number;
    readonly z: number;
}

/** The smallest squared length `Entity.getInputVector` takes for a direction at all. */
const LEAST_INPUT_SQUARED = 1.0e-7;

const DEGREES = Math.PI / 180;

/**
 * Turns an input along a body's own axes, `x` to its left and `z` ahead, into the world's, at no
 * more than `speed` long.
 *
 * @javaSource Entity.getInputVector
 */
export const inputVector = (input: GroundVector, speed: number, yaw: number): GroundVector => {
    const length = input.x * input.x + input.z * input.z;
    if (length < LEAST_INPUT_SQUARED) return { x: 0, z: 0 };
    const scale = (length > 1 ? 1 / Math.sqrt(length) : 1) * speed;
    const x = input.x * scale;
    const z = input.z * scale;
    const sin = Math.sin(yaw * DEGREES);
    const cos = Math.cos(yaw * DEGREES);
    return { x: x * cos - z * sin, z: z * cos + x * sin };
};

/**
 * Where a player facing `yaw` wants to go with the keys it holds: one long, or nothing when its
 * keys cancel out.
 *
 * @javaSource ServerPlayer.getLastClientMoveIntent
 */
export const moveIntentOf = (keys: MoveKeys, yaw: number): GroundVector => {
    const left = keys.left === keys.right ? 0 : keys.left ? 1 : -1;
    const forward = keys.forward === keys.backward ? 0 : keys.forward ? 1 : -1;
    return inputVector({ x: left, z: forward }, 1, yaw);
};
