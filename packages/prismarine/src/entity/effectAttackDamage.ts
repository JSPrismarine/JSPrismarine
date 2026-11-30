/**
 * What the status effects on an attacker add to its attack damage. Java registers strength and
 * weakness with an `ATTACK_DAMAGE` modifier that adds its amount once per level, so a level II
 * strength adds 6 and a level I weakness takes 4 away.
 */
import type { StatusEffect } from './StatusEffect';

/**
 * The attack damage each effect adds per level, from `MobEffects`' registrations.
 *
 * @javaSee MobEffects.STRENGTH
 * @javaSee MobEffects.WEAKNESS
 */
export const EFFECT_ATTACK_DAMAGE: Readonly<Record<string, number>> = {
    'minecraft:strength': 3,
    'minecraft:weakness': -4
};

/**
 * The attack damage an attacker's effects add, which can take it below its weapon's own.
 *
 * @javaSee MobEffect.addAttributeModifiers
 */
export const effectAttackDamage = (effects: readonly Pick<StatusEffect, 'id' | 'amplifier'>[]): number =>
    effects.reduce((total, effect) => total + (EFFECT_ATTACK_DAMAGE[effect.id] ?? 0) * (effect.amplifier + 1), 0);
