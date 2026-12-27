import type { StorePlayer } from './storePlayer';

/**
 * The attack charge of one player, rebuilt from the tick their last swing landed.
 *
 * An attack's charge rebuilds from zero after a swing, at `attackSpeed / 20` per tick, and a
 * spear's `minecraft:minimum_attack_charge` is the fraction that must be rebuilt before a jab
 * deals damage.
 *
 * The server does not track the `attack_speed` attribute, so the cooldown the charge rebuilds
 * against is supplied by whoever knows the weapon (the attack handler reads it from the item's
 * `minecraft:attribute_modifiers`).
 */

const attacks = new Map<number, number>();

/** The tick the given player last landed a swing, if they have. */
const lastSwingOf = (player: StorePlayer): number | undefined => attacks.get(Number(player.getRuntimeId()));

/** Records that the given player landed a swing at `now`. */
const swung = (player: StorePlayer, now: number): void => {
    attacks.set(Number(player.getRuntimeId()), now);
};

/** How charged the player's next attack is, from 0 (just swung) to 1 (fully charged). */
export const chargeOf = (player: StorePlayer, now: number, cooldownTicks: number): number => {
    const last = lastSwingOf(player);
    if (last === undefined) return 1;
    return Math.min(1, Math.max(0, (now - last) / cooldownTicks));
};

/** Marks that the player swung at `now`, draining their charge. */
export const markSwing = (player: StorePlayer, now: number): void => {
    swung(player, now);
};
