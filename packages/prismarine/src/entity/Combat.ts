import type { Vector3 } from '@jsprismarine/math';
import { LevelSoundEvent } from '@jsprismarine/minecraft';
import { meleeEnchantmentBonus, meleePostAttackEffects } from '../enchantment/melee';
import type { Item } from '../item/Item';
import { GameRules } from '../world/GameRuleManager';
import type { StoreActor } from './data/storeActors';
import { AttributeIds } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import { DamageCause } from './DamageCause';
import { DamageSource } from './DamageSource';
import { PLAYER_IDENTIFIER } from './playerOverlay';
import EntityHitEntityEvent from '../events/entity/EntityHitEntityEvent';

/**
 * One entity hitting another.
 *
 * Free functions rather than a method, because both sides of a fight need the same code: a
 * player and a mob are each a store entity shown through its actor, and an actor has no business
 * knowing what a weapon is. Putting it here also keeps it out of the packet handler, where it
 * would only ever have served players.
 *
 * Deliberately imports neither the player nor anything under `entity/data`, which would import
 * this back. Anything species-specific is passed in by whoever knows it, which is why the reach and
 * the critical are options and not worked out here.
 */

/** How far a player may reach in survival, measured to the target's body rather than its center. */
export const SURVIVAL_REACH = 3;

/** The same in creative, where vanilla is more generous. */
export const CREATIVE_REACH = 6;

/**
 * What a mob may reach, and what anything is allowed that does not say.
 *
 * Generous next to a player's, because a mob's own body is part of the distance: an enderman is
 * nearly three blocks tall and its position is its feet, so a strict three would have tall mobs
 * unable to reach what they were standing next to.
 */
export const DEFAULT_REACH = 4;

/** A critical is half again as much, and vanilla's multiplier. */
const CRITICAL_MULTIPLIER = 1.5;

/** How much of a swing survives being blocked by nothing at all - see {@link meleeAttack}. */
const NO_DAMAGE = 0;

/** What to vary about one blow. Everything the caller knows and this module deliberately does not. */
export interface MeleeOptions {
    /** How far the attacker may reach, to the target's body. */
    reach?: number;

    /**
     * Half-hearts the blow is worth, before the critical.
     *
     * A player's comes from what they are holding; a mob's from its attack attribute, which is
     * what this falls back to.
     */
    damage?: number;

    /** Whether this is a critical: half again as much, and a burst of particles. */
    critical?: boolean;

    /** Sprint and Knockback levels, summed - see `DamageSource.knockbackLevels`. */
    knockbackLevels?: number;

    /** The Java damage type the blow is dealt as, when the weapon names one. */
    damageType?: string;
}

/**
 * The distance from a point to the nearest part of an entity's body.
 *
 * To the *box*, not to the position, and that is the whole difficulty: a player's position is
 * their eyes and every other entity's is its feet, so a straight point-to-point distance is
 * measuring between two things that are not the same kind of thing. Measured to the body, a
 * player standing on a cow and a player standing beside one are both within reach of it, which is
 * what a player would expect and what a center-to-center check gets wrong for anything tall.
 * @param {Vector3} from - Where the blow comes from; for a player, their eyes.
 * @param {StoreActor} target - Who is being reached for.
 * @returns {number} Blocks to the nearest point of the target's body; zero if inside it.
 */
export const distanceToBody = (
    from: Pick<Vector3, 'getX' | 'getY' | 'getZ'>,
    target: Pick<StoreActor, 'getBox' | 'getFeetY'> & { getPosition(): Pick<Vector3, 'getX' | 'getZ'> }
): number => {
    const at = target.getPosition();
    const { width, height } = target.getBox();
    const half = width / 2;
    const feet = target.getFeetY();

    const dx = Math.max(0, Math.abs(from.getX() - at.getX()) - half);
    const dz = Math.max(0, Math.abs(from.getZ() - at.getZ()) - half);
    const dy = Math.max(0, feet - from.getY(), from.getY() - (feet + height));

    return Math.hypot(dx, dy, dz);
};

/**
 * Whether one entity is allowed to hurt another at all.
 *
 * The gate every fight goes through, so the rules are stated once rather than in each of the
 * handler, the goals and whatever comes next.
 *
 * A dead target is refused here rather than left to the damage pipeline, because a mob keeps its
 * place in the world for a second while its death animation plays and would otherwise be a
 * punchbag for that second. A boat or minecart has no health and is hit all the same, as Java's
 * `VehicleEntity` is attackable.
 * @param {StoreActor} attacker - Who is swinging.
 * @param {StoreActor} target - Who at.
 * @returns {boolean} `true` if the blow is permitted.
 */
export const canHarm = (attacker: StoreActor, target: StoreActor): boolean => {
    if (attacker === target || !target.isAttackable()) return false;

    // A fight cannot cross worlds, and the runtime id a client names is only unique within one.
    if (attacker.getWorld() !== target.getWorld()) return false;

    // By type, so a store player is one too.
    if (attacker.getType() === PLAYER_IDENTIFIER && target.getType() === PLAYER_IDENTIFIER) {
        const [pvp] = target.getWorld().getGameRuleManager()?.getGameRule(GameRules.PVP) ?? [true];
        if (!pvp) return false;
    }

    return true;
};

/**
 * What a landed blow's enchantments do after it: a Fire Aspect weapon sets the victim alight,
 * and Thorns on the victim's armor hurts the attacker.
 *
 * @javaSee EnchantmentHelper.doPostAttackEffects
 */
const applyPostAttackEffects = (attacker: StoreActor, target: StoreActor, weapon: Item | undefined): void => {
    const draw = attacker.getServer().getRandom();
    const runs = meleePostAttackEffects(
        {
            content: attacker.getServer().getContent(),
            weapon,
            victim: target,
            victimEquipment: target.getEquipment(),
            source: { cause: DamageCause.Attack, attacker, projectile: null }
        },
        { nextFloat: draw, nextInt: (bound) => Math.floor(draw() * bound) }
    );
    const entities = attacker.getWorld().dataEntities();
    for (const run of runs) {
        const affected = run.affected === 'victim' ? target : attacker;
        const effect = run.effect;
        if (effect.type === 'ignite') entities.igniteEntity(affected, effect.duration);
        else if (effect.type === 'damage_entity') {
            const amount = effect.minDamage + draw() * (effect.maxDamage - effect.minDamage);
            const source = new DamageSource({
                cause: DamageCause.Thorns,
                attacker: affected === attacker ? target : attacker,
                damageType: effect.damageType
            });
            entities.damageEntity(affected, amount, source, 'interaction');
        }
    }
};

/**
 * Swings at something, and hurts it if the swing connects.
 *
 * Returns `false` for every way a swing can fail to land - out of reach, refused by the rules,
 * absorbed by the target's grace period, canceled by a listener - and the caller wants that,
 * because a swing that did not land costs no hunger and wears out no weapon.
 * @param {StoreActor} attacker - Who is swinging.
 * @param {StoreActor} target - Who at.
 * @param {MeleeOptions} [options] - What the caller knows about this particular blow.
 * Synchronous: the blow goes through the store's damage pipeline, and its sounds and particles
 * are occurrences in the change log, so everything it does has happened when it returns.
 * @returns {boolean} `true` if the target actually took damage.
 * @example
 * ```typescript
 * meleeAttack(player, zombie, { reach: SURVIVAL_REACH, damage: sword.getAttackDamage() });
 * ```
 */
export const meleeAttack = (attacker: StoreActor, target: StoreActor, options: MeleeOptions = {}): boolean => {
    const { reach = DEFAULT_REACH, critical = false, knockbackLevels = 0 } = options;

    if (!canHarm(attacker, target)) return false;
    if (distanceToBody(attacker.getPosition(), target) > reach) return false;

    const world = attacker.getWorld();
    const { events } = attacker.getServer().getKernel();
    if (events.hasListeners('entityHitEntity'))
        events.post('entityHitEntity', new EntityHitEntityEvent(attacker, target));
    const base = options.damage ?? attacker.attributes.getValue(AttributeIds.AttackDamage);

    // Read here rather than passed in, which is what lets the handler, the
    // mob goal and anything else swing an enchanted weapon without each
    // learning what an enchantment is. It is also where Java reads it.
    const weapon = attacker.getEquipment().mainhand;
    const bonus = meleeEnchantmentBonus(
        {
            content: attacker.getServer().getContent(),
            weapon,
            victim: target,
            victimEquipment: target.getEquipment(),
            source: { cause: DamageCause.Attack, attacker, projectile: null }
        },
        base
    );

    // The critical multiplies the weapon's own damage and not the
    // enchantment's: Java scales the two separately and adds them, which is
    // why a sharpened sword keeps all of its Sharpness on an uncharged swing
    // and almost none of its own damage.
    const damage = (critical ? base * CRITICAL_MULTIPLIER : base) + bonus.damage;
    const shove = knockbackLevels + bonus.knockbackLevels;

    // Something that does no damage still makes a noise, because the alternative is a swing that
    // produces nothing at all and reads as the server having missed the packet.
    // A store entity takes the blow through the store's damage pipeline. One that has left its
    // world's store takes nothing, which is what the pipeline answers for an entity it no
    // longer holds.
    const source =
        options.damageType === undefined
            ? DamageSource.entity(attacker, shove)
            : new DamageSource({
                  cause: DamageCause.Attack,
                  attacker,
                  knockbackLevels: shove,
                  damageType: options.damageType
              });
    let canceled = false;
    const landed =
        damage > NO_DAMAGE &&
        (world.dataEntities().damageEntity(target, damage, source, 'melee', () => {
            canceled = true;
        }) ??
            false);

    // The sounds and the particles are occurrences in the change log, which replication sends.
    if (!landed) {
        // A blow a listener canceled never happened, so nobody hears it.
        if (canceled) return false;
        world.sendActorSound(attacker, LevelSoundEvent.ATTACK_NODAMAGE);
        return false;
    }

    world.sendActorSound(attacker, critical ? LevelSoundEvent.ATTACK_STRONG : LevelSoundEvent.ATTACK);
    applyPostAttackEffects(attacker, target, weapon);

    // On the target rather than on the attacker: the stars burst around what was hit. Java's
    // `Player.attack` draws a magic critical for any blow enchantments added damage to.
    const magic = bonus.damage > 0;
    if (critical || magic) world.showCritical(attacker, target, { critical, magic });

    return true;
};
