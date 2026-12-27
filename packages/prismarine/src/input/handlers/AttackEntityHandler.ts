import { Gametype } from '@jsprismarine/minecraft';
import type { ItemType } from '@jsprismarine/items';
import {
    attackRange,
    attributeModifiers,
    damageType,
    kineticWeapon,
    minimumAttackCharge,
    piercingWeapon
} from '@jsprismarine/items';

import { CREATIVE_REACH, meleeAttack, SURVIVAL_REACH } from '../../entity/Combat';
import { chargeOf, markSwing } from '../../entity/spearCharge';
import { piercingReachOf, stabAttack } from '../../entity/piercingAttack';
import { EXHAUSTION } from '../../entity/playerHunger';
import PlayerAttackEntityEvent from '../../events/player/PlayerAttackEntityEvent';
import type { InputContext } from '../../player/context/HandlerContext';
import type { StoreActor } from '../../entity/data/storeActors';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';
import { canCriticalAttack } from '../../entity/criticalHit';
import { playerAttackDamage } from './playerAttackDamage';
import { soundNameOf } from './StabHandler';

/** What sprinting is worth in knockback levels. */
const SPRINT_KNOCKBACK = 1;

/** Java's player attack speed, in swings per second, before any held weapon's modifier. */
const PLAYER_ATTACK_SPEED = 4;

/** How many ticks a full attack charge takes for one swing per second of attack speed. */
const TICKS_PER_SPEED = 20;

/**
 * The player hit an actor with the item in hand.
 *
 * The target is looked up by runtime id in the world's own map. A runtime id the world does not
 * track is ordinary traffic, since a client can swing at something the server removed in the
 * same tick, and it is logged at verbose level and dropped.
 *
 * A main hand holding a `minecraft:piercing_weapon` stabs: it reaches as far as the weapon's
 * `minecraft:attack_range` says, jabs every entity the stab crosses along the holder's look,
 * and deals its `minecraft:damage_type` once charged past its `minecraft:minimum_attack_charge`,
 * with damage scaled by the `minecraft:kinetic_weapon` charge. Anything else swings: its reach
 * is measured by `meleeAttack` from the server's position for the player, not from anything the
 * client sent.
 */
export default class AttackEntityHandler implements IntentHandler<'attackEntity'> {
    public static readonly Kind = 'attackEntity';

    /** Posts `playerAttackEntity` and, unless a plugin cancels it, swings or stabs. */
    public handle({ target: runtimeId }: Intent<'attackEntity'>, { session, services, log }: InputContext): undefined {
        const player = session.getPlayer();
        if (player.gamemode === Gametype.SPECTATOR) return;

        const target = session.getWorld().getActor(runtimeId);
        if (target === null) {
            log.verbose(`${session.identity.name} swung at runtime id ${runtimeId}, which is not an entity here`);
            return;
        }

        // A player whose entity is in no store yet cannot reach anything.
        const attacker = session.getActor();
        if (attacker === undefined) return;
        const components = player.getComponents();
        const held = player.getInventory().equipment('mainhand');
        const type = held === null ? undefined : services.content.items.types.get(held.getName());
        const piercing = type === undefined ? undefined : type.params(piercingWeapon);
        const creative = player.gamemode === Gametype.CREATIVE;
        const now = session.getServer().getTick();

        // A spear stabs along the holder's look, reaching as far as its own attack_range says
        // and piercing every entity the stab crosses. A swing has a single target and the
        // player's ordinary reach.
        if (piercing !== undefined && type !== undefined) {
            const charge = chargeOf(player, now, this.cooldownTicksOf(type));
            const minimum = type.params(minimumAttackCharge) ?? 0;
            if (charge < minimum) return;
            const reach = piercingReachOf(
                type.params(attackRange),
                creative,
                creative ? CREATIVE_REACH : SURVIVAL_REACH
            );
            const base = playerAttackDamage(player);
            const damage = this.kineticDamageOf(type, base, charge);
            const harm = type.params(damageType);
            const sound = soundNameOf(piercing.sound);
            const hitSound = soundNameOf(piercing.hit_sound);
            const landed = stabAttack(attacker, {
                reach,
                damage,
                knockback: piercing.deals_knockback !== false,
                ...(sound === undefined ? {} : { sound }),
                ...(hitSound === undefined ? {} : { hitSound }),
                ...(harm === undefined ? {} : { damageType: harm }),
                allow: (t: StoreActor) => {
                    const blow = new PlayerAttackEntityEvent(attacker, t, held);
                    services.events.post('playerAttackEntity', blow);
                    return !blow.isCanceled();
                }
            });
            if (landed.length > 0) {
                markSwing(player, now);
                session.inputs().exhaustPlayer(player, EXHAUSTION.attacking);
            }
            return;
        }

        const swing = new PlayerAttackEntityEvent(attacker, target, held);
        services.events.post('playerAttackEntity', swing);
        if (swing.isCanceled()) return;
        // In this input's unit: the blow, its sounds and the hunger it costs are all written
        // before `meleeAttack` returns, so a throw anywhere undoes the swing whole.
        const landed = meleeAttack(attacker, target, {
            reach: player.gamemode === Gametype.CREATIVE ? CREATIVE_REACH : SURVIVAL_REACH,

            damage: playerAttackDamage(player),

            // Falling, and actually descending: a player on the way up through a jump is off
            // the ground too, and vanilla does not let them crit from there.
            critical: canCriticalAttack({
                onGround: player.isOnGround(),
                fallDistance: components.get('vitals.fallDistance'),
                flying: player.isFlying(),
                sprinting: components.get('movement.sprinting'),
                effects: player.getStatusEffects()
            }),

            knockbackLevels: components.get('movement.sprinting') ? SPRINT_KNOCKBACK : 0
        });

        // Only a swing that connected costs anything. A miss is free, which is why the hunger
        // is charged here rather than before the attempt.
        if (landed) session.inputs().exhaustPlayer(player, EXHAUSTION.attacking);
    }

    /** The `minecraft:kinetic_weapon` damage of a charged jab with this weapon. */
    private kineticDamageOf(type: ItemType, base: number, charge: number): number {
        const rules = type.params(kineticWeapon);
        const multiplier = rules?.damage_multiplier ?? 1;
        const modifier = rules?.damage_modifier ?? 0;
        return base * (1 + (multiplier - 1) * Math.min(1, Math.max(0, charge))) + modifier;
    }

    /** How many ticks this weapon's charge takes to rebuild, from its attack speed. */
    private cooldownTicksOf(type: ItemType): number {
        const modifiers = type.params(attributeModifiers);
        let speed = PLAYER_ATTACK_SPEED;
        if (Array.isArray(modifiers)) {
            for (const modifier of modifiers) {
                if (
                    modifier !== null &&
                    typeof modifier === 'object' &&
                    modifier.type === 'minecraft:attack_speed' &&
                    typeof modifier.amount === 'number'
                ) {
                    speed += modifier.amount;
                }
            }
        }
        return TICKS_PER_SPEED / Math.max(0.1, speed);
    }
}
