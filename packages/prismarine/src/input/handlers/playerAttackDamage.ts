import { effectAttackDamage } from '../../entity/effectAttackDamage';
import type { StorePlayer } from '../../entity/storePlayer';
import { Item } from '../../item/Item';

/**
 * What a player's blow is worth before its enchantments and any critical: what the main hand
 * holds, not the attack attribute. In vanilla the weapon is the number, and an empty hand is one
 * point rather than none. Strength and weakness move the attack damage attribute, which Java keeps
 * at 0 or more.
 * @param player - The player attacking.
 * @returns The damage, never below 0.
 */
export const playerAttackDamage = (player: Pick<StorePlayer, 'getInventory' | 'getStatusEffects'>): number =>
    Math.max(
        0,
        (player.getInventory().equipment('mainhand') ?? Item.air()).getAttackDamage() +
            effectAttackDamage(player.getStatusEffects())
    );
