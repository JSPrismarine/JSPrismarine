/**
 * A piercing weapon's stab: it hits every entity whose body crosses the stretch of the holder's
 * look between the weapon's least and greatest reach, short of the first solid block.
 *
 * {@link piercedBy} is the geometry alone, over what the caller passes in. {@link stabAttack}
 * runs it in the holder's world and lands the blows, for a player or a mob alike, as
 * `meleeAttack` does for a swing.
 */
import type { EntityPosition } from '@jsprismarine/entities';
import { Vector3 } from '@jsprismarine/math';

import { canHarm, distanceToBody, meleeAttack } from './Combat';
import type { StoreActor } from './data/storeActors';
import { viewVector } from './data/lookingAt';

/** The stretch of the look a stab reaches along, in blocks from the eyes. */
export interface PiercingReach {
    /** Where along the look the stab starts to hit. */
    readonly min: number;
    /** Where along the look it stops. */
    readonly max: number;
    /** How far past a body's box the stab still catches it. */
    readonly margin: number;
}

/** A weapon's `minecraft:attack_range`, as the item's data spells it. */
export interface AttackRangeData {
    readonly min_reach?: number;
    readonly max_reach?: number;
    readonly min_creative_reach?: number;
    readonly max_creative_reach?: number;
    readonly hitbox_margin?: number;
}

/**
 * The reach a player's stab has: the weapon's `minecraft:attack_range`, its creative reach for a
 * creative player, and the fields it leaves out at Java's defaults. A weapon with no range reaches
 * as far as the player does, from the eyes on, and catches nothing beyond a body's box.
 * @param range - The weapon's `minecraft:attack_range`, if it has one.
 * @param creative - Whether the player is in creative.
 * @param playerReach - How far the player reaches without the weapon's range.
 * @javaSee AttackRange.effectiveMinRange
 * @javaSee AttackRange.effectiveMaxRange
 * @javaSee AttackRange.defaultFor
 */
export const piercingReachOf = (
    range: AttackRangeData | undefined,
    creative: boolean,
    playerReach: number
): PiercingReach => {
    if (range === undefined) return { min: 0, max: playerReach, margin: 0 };
    return creative
        ? { min: range.min_creative_reach ?? 0, max: range.max_creative_reach ?? 5, margin: range.hitbox_margin ?? 0.3 }
        : { min: range.min_reach ?? 0, max: range.max_reach ?? 3, margin: range.hitbox_margin ?? 0.3 };
};

/** An entity's body: where it stands and the size of its box. */
export interface PiercedBody {
    /** The point the box's width is centered on. */
    readonly x: number;
    readonly z: number;
    /** The bottom of the box. */
    readonly feetY: number;
    readonly width: number;
    readonly height: number;
}

/** A box as its two corners. */
interface Box {
    readonly min: EntityPosition;
    readonly max: EntityPosition;
}

/** The box of a body, grown by `margin` on every side. */
const boxOf = (body: PiercedBody, margin = 0): Box => {
    const half = body.width / 2 + margin;
    return {
        min: { x: body.x - half, y: body.feetY - margin, z: body.z - half },
        max: { x: body.x + half, y: body.feetY + body.height + margin, z: body.z + half }
    };
};

/** Whether a point lies inside a box. */
const contains = ({ min, max }: Box, point: EntityPosition): boolean =>
    point.x >= min.x &&
    point.x <= max.x &&
    point.y >= min.y &&
    point.y <= max.y &&
    point.z >= min.z &&
    point.z <= max.z;

/**
 * How far along the segment from `from` to `to` it first meets the box, from 0 to 1, or undefined
 * when it misses.
 */
const entryOf = ({ min, max }: Box, from: EntityPosition, to: EntityPosition): number | undefined => {
    let enter = 0;
    let leave = 1;
    for (const axis of ['x', 'y', 'z'] as const) {
        const delta = to[axis] - from[axis];
        if (delta === 0) {
            if (from[axis] < min[axis] || from[axis] > max[axis]) return undefined;
            continue;
        }
        const near = (min[axis] - from[axis]) / delta;
        const far = (max[axis] - from[axis]) / delta;
        enter = Math.max(enter, Math.min(near, far));
        leave = Math.min(leave, Math.max(near, far));
        if (enter > leave) return undefined;
    }
    return enter;
};

/** The point `t` of the way from `from` to `to`. */
const along = (from: EntityPosition, to: EntityPosition, t: number): EntityPosition => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
    z: from.z + (to.z - from.z) * t
});

/** One stab: where it comes from, where it points and how far it goes. */
export interface Stab {
    /** The holder's eyes. */
    readonly eye: EntityPosition;
    /** The unit vector of the holder's look. */
    readonly look: EntityPosition;
    readonly reach: PiercingReach;
    /** How far the holder is moving along its look, which carries the stab that much further. */
    readonly forward: number;
}

/**
 * The bodies a stab hits, in the order given.
 *
 * The stab runs along the look from the least reach to the greatest, which moving forward adds
 * to. A body is hit when the stab starts inside its box or crosses it. Within the margin around
 * the box it is hit when nothing solid stands between where the stab crossed the margin and the
 * box's center. Nothing is hit past a solid block between the eyes and the body, so a block in
 * front of the least reach stops the stab whole.
 * @param stab - The stab.
 * @param bodies - Each candidate with its body. Leave out the holder and anything it may not hurt.
 * @param clear - Whether no solid block stands on the line between two points.
 * @returns The candidates the stab hits.
 * @javaSee ProjectileUtil.getHitEntitiesAlong(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/item/component/AttackRange;Ljava/util/function/Predicate;Lnet/minecraft/world/level/ClipContext$Block;)Lcom/mojang/datafixers/util/Either;
 * @javaSee ProjectileUtil.getManyEntityHitResult(Lnet/minecraft/world/level/Level;Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/AABB;Ljava/util/function/Predicate;FLnet/minecraft/world/level/ClipContext$Block;ZZ)Ljava/util/Collection;
 */
export const piercedBy = <T>(
    { eye, look, reach, forward }: Stab,
    bodies: readonly (readonly [T, PiercedBody])[],
    clear: (from: EntityPosition, to: EntityPosition) => boolean
): T[] => {
    const ahead = (distance: number): EntityPosition => ({
        x: eye.x + look.x * distance,
        y: eye.y + look.y * distance,
        z: eye.z + look.z * distance
    });
    const from = ahead(reach.min);
    const to = ahead(reach.max + Math.max(0, forward));
    if (!clear(eye, from)) return [];

    const hits: T[] = [];
    for (const [candidate, body] of bodies) {
        const box = boxOf(body);
        const entry = contains(box, from) ? 0 : entryOf(box, from, to);
        if (entry !== undefined) {
            if (clear(eye, along(from, to, entry))) hits.push(candidate);
            continue;
        }
        if (!(reach.margin > 0)) continue;
        const grazed = entryOf(boxOf(body, reach.margin), from, to);
        if (grazed === undefined) continue;
        const point = along(from, to, grazed);
        const center = { x: body.x, y: body.feetY + body.height / 2, z: body.z };
        if (clear(eye, point) && clear(point, center)) hits.push(candidate);
    }
    return hits;
};

/**
 * The knockback levels a stab adds when its weapon deals knockback: one, the push Java's
 * `causeExtraKnockback` adds on top of the blow's own, as a sprint does.
 * @javaSee LivingEntity.stabAttack
 */
const STAB_KNOCKBACK = 1;

/** What to vary about one stab: what the weapon is and what the caller knows. */
export interface StabOptions {
    readonly reach: PiercingReach;
    /** Half-hearts each blow is worth. */
    readonly damage: number;
    /** Whether each blow pushes its target back. */
    readonly knockback: boolean;
    /** The weapon's sound, played at the holder whatever the stab hits. */
    readonly sound?: string;
    /** The weapon's hit sound, played at the holder when a blow landed. */
    readonly hitSound?: string;
    /** The Java damage type each blow is dealt as, when the weapon names one. */
    readonly damageType?: string;
    /** Whether the blow at one target may go ahead, which a plugin may refuse; absent, every one may. */
    readonly allow?: (target: StoreActor) => boolean;
}

/**
 * Stabs along the holder's look, and hurts every entity the stab reaches that the holder may
 * harm. Each blow goes through `meleeAttack`, so it lands as a swing's does, without a critical.
 * @param attacker - Who stabs; for a player, its position is its eyes.
 * @param options - The weapon and the blow.
 * @returns The entities a blow landed on.
 * @javaSee PiercingWeapon.attack
 * @javaSee LivingEntity.stabAttack
 */
export const stabAttack = (attacker: StoreActor, options: StabOptions): StoreActor[] => {
    const { reach, damage, knockback, sound, hitSound, damageType, allow = () => true } = options;
    const look = viewVector({ yaw: attacker.headYaw, pitch: attacker.pitch });
    const at = attacker.getPosition();
    const velocity = attacker.getVelocity();
    const forward = velocity.getX() * look.x + velocity.getY() * look.y + velocity.getZ() * look.z;

    const world = attacker.getWorld();
    // Only what could be in reach is measured: the far end of the stab, past its margin.
    const farthest = reach.max + Math.max(0, forward) + reach.margin;
    const bodies = world
        .getActors()
        .filter((target) => canHarm(attacker, target) && distanceToBody(at, target) <= farthest)
        .map((target): readonly [StoreActor, PiercedBody] => {
            const position = target.getPosition();
            const { width, height } = target.getBox();
            return [target, { x: position.getX(), z: position.getZ(), feetY: target.getFeetY(), width, height }];
        });
    const runtime = world.dataEntities().runtime;
    const eye = { x: at.getX(), y: at.getY(), z: at.getZ() };
    const pierced = piercedBy({ eye, look, reach, forward }, bodies, (from, to) => runtime.hasLineOfSight(from, to));

    // In reach already, measured along the look rather than to the body.
    const blow = {
        reach: Number.POSITIVE_INFINITY,
        damage,
        knockbackLevels: knockback ? STAB_KNOCKBACK : 0,
        ...(damageType === undefined ? {} : { damageType })
    };
    const landed = pierced.filter((target) => allow(target) && meleeAttack(attacker, target, blow));

    const feet = new Vector3(at.getX(), attacker.getFeetY(), at.getZ());
    if (landed.length > 0 && hitSound !== undefined) world.playNamedSoundAt(feet, hitSound);
    // A stabbing player's Java client plays the weapon's own sound itself.
    if (sound !== undefined) world.playNamedSoundAt(feet, sound, { madeBy: attacker.getRuntimeId() });
    return landed;
};
