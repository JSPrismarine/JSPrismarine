/**
 * Whether a player's melee blow is a critical hit, which deals half again its weapon damage.
 */
import type { StatusEffect } from './StatusEffect';

/** What decides a critical hit about the player swinging. */
export interface CriticalSwing {
    readonly onGround: boolean;
    /** How far the player has fallen; water and a climbable block reset it. */
    readonly fallDistance: number;
    readonly flying: boolean;
    readonly sprinting: boolean;
    readonly effects: readonly Pick<StatusEffect, 'id'>[];
}

/**
 * A player falling, off the ground and not flying, sprinting or blinded, lands a critical hit.
 * Bedrock has no attack cooldown, so Java's full-strength condition always holds here.
 *
 * @javaSource Player.canCriticalAttack
 * @javaSource Player.isMobilityRestricted
 */
export const canCriticalAttack = (swing: CriticalSwing): boolean =>
    !swing.onGround &&
    swing.fallDistance > 0 &&
    !swing.flying &&
    !swing.sprinting &&
    !swing.effects.some((effect) => effect.id === 'minecraft:blindness');
