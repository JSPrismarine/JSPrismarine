import { attackRange, piercingWeapon } from '@jsprismarine/items';
import { Gametype } from '@jsprismarine/minecraft';

import { CREATIVE_REACH, SURVIVAL_REACH } from '../../entity/Combat';
import { piercingReachOf, stabAttack } from '../../entity/piercingAttack';
import PlayerAttackEntityEvent from '../../events/player/PlayerAttackEntityEvent';
import type { InputContext } from '../../player/context/HandlerContext';
import { isRecord } from '../../utils/isRecord';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';
import { playerAttackDamage } from './playerAttackDamage';

/** A sound as an item's data names it: an event's id, or an inline event under `sound_id`. */
export const soundNameOf = (sound: unknown): string | undefined => {
    if (typeof sound === 'string') return sound;
    return isRecord(sound) && typeof sound.sound_id === 'string' ? sound.sound_id : undefined;
};

/**
 * The player stabbed with the spear in its main hand.
 *
 * A main hand with no `minecraft:piercing_weapon` does nothing, and nor does a spectator. The
 * stab reaches as far as the weapon's `minecraft:attack_range` says, its creative reach in
 * creative, and each blow is worth what the hand is, as a swing's is. `playerAttackEntity` is
 * posted for each entity the stab reaches, and a plugin that cancels one spares that entity.
 *
 * Known gaps: the attack cooldown is not kept, so a stab is never refused for coming too soon
 * after the last swing, and the weapon's `dismounts` does not take a rider off its mount.
 * @javaSee ServerGamePacketListenerImpl.handlePlayerAction
 */
export default class StabHandler implements IntentHandler<'stab'> {
    public static readonly Kind = 'stab';

    /** Reads the weapon in the main hand and stabs with it. */
    public handle(_intent: Intent<'stab'>, { session, services }: InputContext): undefined {
        const player = session.getPlayer();
        if (player.gamemode === Gametype.SPECTATOR) return;
        const held = player.getInventory().equipment('mainhand');
        const type = held === null ? undefined : services.content.items.types.get(held.getName());
        const piercing = type?.params(piercingWeapon);
        if (type === undefined || piercing === undefined) return;
        const attacker = session.getActor();
        if (attacker === undefined) return;

        const creative = player.gamemode === Gametype.CREATIVE;
        const sound = soundNameOf(piercing.sound);
        const hitSound = soundNameOf(piercing.hit_sound);
        stabAttack(attacker, {
            reach: piercingReachOf(type.params(attackRange), creative, creative ? CREATIVE_REACH : SURVIVAL_REACH),
            damage: playerAttackDamage(player),
            knockback: piercing.deals_knockback !== false,
            ...(sound === undefined ? {} : { sound }),
            ...(hitSound === undefined ? {} : { hitSound }),
            allow: (target) => {
                const blow = new PlayerAttackEntityEvent(attacker, target, held);
                services.events.post('playerAttackEntity', blow);
                return !blow.isCanceled();
            }
        });
    }
}
