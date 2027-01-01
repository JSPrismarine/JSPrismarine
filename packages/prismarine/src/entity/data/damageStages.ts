/**
 * The guards and modifier slots of a data-driven entity's damage pipeline, in their order.
 *
 * Guards, as ADR 0013 orders them:
 *
 * 1. `present` (pack): the target is in the store, alive, not already dying and has health.
 * 2. `invulnerable` (pack): the record's invulnerable flag, as the respawn sequence's end
 *    crystals carry.
 * 2a. `enchantment_immunity` (pack): an enchantment on what the target has equipped whose
 *    `damage_immunity` matches the blow, as Frost Walker's matches a magma block's.
 * 2a. `game_mode` (pack): a player in creative or spectator, whom only the void and `/kill` reach,
 *    and a spectator not even those.
 * 3. `damage_resistant` (pack): a dropped stack whose item's `minecraft:damage_resistant` names
 *    the cause, such as a nether star in a blast.
 * 4. `hit_grace` (pack): the half second after a hit during which a weaker blow is ignored. A
 *    raised shield takes its part first, as Java's `LivingEntity.hurtServer` runs
 *    `applyItemBlocking` before the grace check, so only what gets past the shield is weighed.
 * 5. `cannot_be_attacked` (pack): `minecraft:cannot_be_attacked` and the type rules an attacker
 *    in the store declares.
 * 6. `dragon` (pack): Java's `EnderDragon.hurt` rules, which the Bedrock pack does not carry.
 * 7. `damage_sensor` (pack): a `minecraft:damage_sensor` that does not deal damage, or an
 *    immunity component, replaces the amount with zero. The blow still commits, so the sensor's
 *    event fires and the hurt observers see it, which is what Bedrock does.
 * 8. Game rules: `fireDamage` for a burning entity.
 * 9. Before-hooks, which a host adds.
 *
 * Modifier slots, lowest priority first: a player's blow scaled for the difficulty, what a raised
 * shield blocks, the grace period's
 * difference, armor, protection enchantments, resistance, absorption, the dragon's scaling and the
 * damage sensor's multiplier.
 *
 * @javaSee LivingEntity.hurtServer
 * @javaSee EnderDragon.hurt(Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/world/entity/boss/enderdragon/EnderDragonPart;Lnet/minecraft/world/damagesource/DamageSource;F)Z
 */
import type { DamageSensing, FilterEntityView } from '@jsprismarine/entities';

import { DamageCause } from '../DamageCause';
import { armorFactor, protectionFactor, resistanceFactor } from '../Damage';
import type { DataEntity } from './DataEntity';
import type { DamageGuard, DamageIntent, DamageModifierSlot, DamageSourceFacts } from './damagePipeline';
import { PASS, VETO, replaceAmount } from './damagePipeline';

/** The grace period of one entity: ticks left and the blow it is measuring against. */
export interface HitGrace {
    readonly ticks: number;
    readonly last: number;
}

/** What armor, enchantments and effects a target meets a blow with. */
export interface DamageMitigation {
    readonly defensePoints: number;
    readonly toughness: number;
    readonly enchantmentProtection: number;
}

/** What the stages read. Nothing here writes. */
export interface DamageStageReads {
    /** The target, when the store holds it. */
    target(id: number): DataEntity | undefined;
    /** Whether the target's death is already running. */
    dying(id: number): boolean;
    /** The attacker, when the store holds it, for the type rules it declares. */
    storeEntity(id: number): DataEntity | undefined;
    /** Whether a runtime id names a player. */
    isPlayer(id: number): boolean;
    /** Whether a blow reaches its target in the target's game mode, which only a player has. */
    reachesGameMode(intent: DamageIntent): boolean;
    /** The extra hearts a target has in front of its health, which a player keeps in a component. */
    absorption(target: DataEntity): number;
    /** The filter view of whoever dealt a blow, for the sensor's filters. */
    damagerView(id: number): FilterEntityView | undefined;
    /** Whether a game rule is on. */
    gameRule(rule: PlayerDamageRule): boolean;
    /** The target's grace period, or undefined when none is running. */
    grace(id: number): HitGrace | undefined;
    /** What the target wears against this blow. Undefined means nothing. */
    mitigation?(target: DataEntity, intent: DamageIntent): DamageMitigation | undefined;
    /**
     * Whether an enchantment on what the target has equipped makes it immune to a blow.
     *
     * @javaSee EnchantmentHelper.isImmuneToDamage
     */
    immune?(target: DataEntity, intent: DamageIntent): boolean;
    /** Whether an attacker's type rules allow it to hurt the target. */
    canAttack(attacker: DataEntity, target: DataEntity): boolean;
    /** Whether the target turns a cause aside whole, as a dropped nether star does a blast. */
    resists?(target: DataEntity, cause: string): boolean;
    /** Whether a cause is one Java's `witch_resistant_to` damage type tag names. */
    witchResists?(cause: string): boolean;
    /** How much of a blow of `amount` the target's raised shield blocks, 0 when it blocks none. */
    blocked?(target: DataEntity, intent: DamageIntent, amount: number): number;
    /**
     * A blow scaled for the difficulty, or undefined when the difficulty does not reach it: only a
     * player's blows, of a damage type that scales, are.
     */
    difficultyScaled?(intent: DamageIntent, amount: number): number | undefined;
}

/**
 * The name of the slot that takes off what a raised shield blocks, which the commit reads to run
 * what a blocked blow does.
 */
export const ITEM_BLOCKING = 'item_blocking';

/**
 * The entity type Java's `Witch.getDamageAfterMagicAbsorb` shields.
 *
 * @javaSource Witch.getDamageAfterMagicAbsorb
 */
const WITCH = 'minecraft:witch';

/** The share of a `witch_resistant_to` blow `Witch.getDamageAfterMagicAbsorb` lets through. */
const WITCH_RESISTED_SHARE = 0.15;

/**
 * The entity type Java's `EndCrystal.hurtServer` breaks on any blow it takes.
 *
 * @javaSource EndCrystal.hurtServer
 */
const END_CRYSTAL = 'minecraft:ender_crystal';

/** Causes whose `cannot_be_attacked` and type rules are asked, which is every blow an entity deals. */
const ATTACK_CAUSES: ReadonlySet<string> = new Set(['entity_attack', 'entity_explosion', 'projectile']);

/** Java's damage type tag of the burning blows: fire, the burning tick, lava, fireballs, a magma block. */
const IS_FIRE = 'minecraft:is_fire';

/** The causes that stand for {@link IS_FIRE} when a blow names no damage type. */
const FIRE_CAUSES: ReadonlySet<string> = new Set(['fire', 'fire_tick', 'lava']);

/** The game rules that spare a player some blows when off: one kind of damage, or every blow by a player. */
export type PlayerDamageRule = 'drowningDamage' | 'fallDamage' | 'fireDamage' | 'freezeDamage' | 'pvp';

/**
 * Each rule and the damage type tag whose blows it covers, with the causes that stand for that
 * tag when a blow names no damage type.
 *
 * @javaSee Player.isInvulnerableTo
 */
const PLAYER_DAMAGE_RULES: ReadonlyArray<{
    readonly rule: PlayerDamageRule;
    readonly tag: string;
    readonly causes: ReadonlySet<string>;
}> = [
    { rule: 'drowningDamage', tag: 'minecraft:is_drowning', causes: new Set(['drowning']) },
    { rule: 'fallDamage', tag: 'minecraft:is_fall', causes: new Set(['fall']) },
    { rule: 'fireDamage', tag: IS_FIRE, causes: FIRE_CAUSES },
    { rule: 'freezeDamage', tag: 'minecraft:is_freezing', causes: new Set(['freezing']) }
];

/** Java's floor under a hit on the dragon. */
const DRAGON_MINIMUM_DAMAGE = 0.01;

/**
 * The dragon's scaling of one blow. A head hit lands whole; a body hit, which is every other
 * blow, is a quarter of it plus the amount capped at one.
 */
const dragonScaled = (amount: number, part: DamageSourceFacts['part']): number =>
    part === 'head' ? amount : amount / 4 + Math.min(amount, 1);

/**
 * The sensing of the run in progress.
 *
 * The sensor guard reads it, and the multiplier slot and the commit read the same answer, so a
 * blow is sensed once. A death inside a commit can start another run, which replaces it, so the
 * commit takes its copy before it does anything.
 */
export class DamageSensingSlot {
    private sensed: { readonly intent: DamageIntent; readonly sensing: DamageSensing } | undefined;

    public constructor(private readonly reads: DamageStageReads) {}

    /** Senses a blow, or answers the sensing already taken for it. */
    public of(intent: DamageIntent): DamageSensing | undefined {
        const sensed = this.sensed;
        if (
            sensed !== undefined &&
            sensed.intent.target === intent.target &&
            sensed.intent.cause === intent.cause &&
            sensed.intent.attacker === intent.attacker
        )
            return sensed.sensing;
        const target = this.reads.target(intent.target);
        if (target === undefined) return undefined;

        const damager = intent.attacker === undefined ? undefined : this.reads.damagerView(intent.attacker);
        const sensing = target.instance.senseDamage({
            cause: intent.cause,
            amount: intent.amount,
            damager,
            ...(intent.source.measured === true ? { measured: true } : {})
        });
        this.sensed = { intent, sensing };
        return sensing;
    }

    /** Forgets the sensing, so the next run senses its own blow. */
    public clear(): void {
        this.sensed = undefined;
    }
}

/** Whether a blow lands inside a running grace period. */
const inGrace = (intent: DamageIntent, grace: HitGrace | undefined): grace is HitGrace =>
    intent.source.graced === true && intent.source.bypassesGrace !== true && grace !== undefined && grace.ticks > 0;

/** What a target's raised shield takes off `amount` of a blow, 0 for none. */
export const blockedOf = (reads: DamageStageReads, intent: DamageIntent, amount: number): number => {
    const target = reads.target(intent.target);
    if (target === undefined || amount <= 0) return 0;
    return reads.blocked?.(target, intent, amount) ?? 0;
};

/** The pack and game-rule guards, in their order. */
export const damageGuards = (reads: DamageStageReads, sensing: DamageSensingSlot): readonly DamageGuard[] => [
    {
        name: 'present',
        stage: 'pack',
        check: (intent) => {
            const target = reads.target(intent.target);
            if (target === undefined || target.removed !== undefined || reads.dying(intent.target)) return VETO;
            const health = target.instance.attributes.get('health');
            return health === undefined || health.current <= 0 ? VETO : PASS;
        }
    },
    {
        name: 'invulnerable',
        stage: 'pack',
        check: (intent) => (reads.target(intent.target)?.body.invulnerable === true ? VETO : PASS)
    },
    {
        // Java's `LivingEntity.isInvulnerableTo` asks `EnchantmentHelper.isImmuneToDamage` after the
        // base invulnerability, and `hurtServer` asks it before anything else about the blow.
        name: 'enchantment_immunity',
        stage: 'pack',
        check: (intent) => {
            const target = reads.target(intent.target);
            return target !== undefined && reads.immune?.(target, intent) === true ? VETO : PASS;
        }
    },
    {
        // Java's `LivingEntity.hurtServer` turns every `is_fire` blow aside while the target is
        // under Fire Resistance, before armor or a shield is asked.
        name: 'fire_resistance',
        stage: 'pack',
        check: (intent) => {
            const target = reads.target(intent.target);
            if (target === undefined || !target.body.statusEffects.has('minecraft:fire_resistance')) return PASS;
            const tags = intent.source.tags;
            return (tags === undefined ? FIRE_CAUSES.has(intent.cause) : tags.includes(IS_FIRE)) ? VETO : PASS;
        }
    },
    {
        name: 'game_mode',
        stage: 'pack',
        check: (intent) => (reads.reachesGameMode(intent) ? PASS : VETO)
    },
    {
        name: 'damage_resistant',
        stage: 'pack',
        check: (intent) => {
            const target = reads.target(intent.target);
            return target !== undefined && reads.resists?.(target, intent.cause) === true ? VETO : PASS;
        }
    },
    {
        name: 'hit_grace',
        stage: 'pack',
        check: (intent) => {
            const grace = reads.grace(intent.target);
            if (!inGrace(intent, grace)) return PASS;
            return intent.amount - blockedOf(reads, intent, intent.amount) <= grace.last ? VETO : PASS;
        }
    },
    {
        name: 'cannot_be_attacked',
        stage: 'pack',
        check: (intent) => {
            if (intent.attacker === undefined || !ATTACK_CAUSES.has(intent.cause)) return PASS;
            const attacker = reads.storeEntity(intent.attacker);
            const target = reads.target(intent.target);
            if (attacker === undefined || target === undefined) return PASS;
            return reads.canAttack(attacker, target) ? PASS : VETO;
        }
    },
    {
        name: 'dragon',
        stage: 'pack',
        check: (intent) => {
            const target = reads.target(intent.target);
            if (target === undefined || intent.amount <= 0 || !target.instance.families().includes('dragon'))
                return PASS;
            // A dying dragon ignores damage, and a `/kill` lands whole, as Java's
            // `EnderDragon.kill` override takes the dragon out regardless of its rules.
            if (target.instance.hasComponent('minecraft:behavior.dragondeath')) return VETO;
            if (intent.cause === DamageCause.SelfDestruct) return PASS;

            // A hit counts only when a player dealt it or an explosion caused it, which is Java's
            // `#always_hurts_ender_dragons` tag.
            const isExplosion = intent.cause === 'entity_explosion' || intent.cause === 'block_explosion';
            const fromPlayer = intent.attacker !== undefined && reads.isPlayer(intent.attacker);
            if (!isExplosion && !fromPlayer) return VETO;
            return dragonScaled(intent.amount, intent.source.part) < DRAGON_MINIMUM_DAMAGE ? VETO : PASS;
        }
    },
    {
        name: 'damage_sensor',
        stage: 'pack',
        check: (intent) => (sensing.of(intent)?.blocked === true ? replaceAmount(0) : PASS)
    },
    {
        // Java's `Player.isInvulnerableTo` spares a player the drowning, falling, burning and
        // freezing blows whose rule is off, and `ServerPlayer.hurtServer` the blows a player is
        // answerable for with `pvp` off, a projectile's and their own included. A mob takes them
        // whatever the rules say.
        name: 'player_damage_rules',
        stage: 'game_rule',
        check: (intent) => {
            if (reads.target(intent.target)?.identifier !== 'minecraft:player') return PASS;
            const attacker = intent.attacker === undefined ? undefined : reads.storeEntity(intent.attacker);
            if (attacker?.identifier === 'minecraft:player' && !reads.gameRule('pvp')) return VETO;
            const tags = intent.source.tags;
            const off = PLAYER_DAMAGE_RULES.some(
                ({ rule, tag, causes }) =>
                    (tags === undefined ? causes.has(intent.cause) : tags.includes(tag)) && !reads.gameRule(rule)
            );
            return off ? VETO : PASS;
        }
    }
];

/** The resistance level a target is under, which is the effect's amplifier plus one. */
const resistanceOf = (target: DataEntity): number => {
    const resistance = target.body.statusEffects.get('minecraft:resistance');
    return resistance === undefined ? 0 : resistance.amplifier + 1;
};

/** The modifier slots, each with its priority. */
export const damageModifiers = (reads: DamageStageReads, sensing: DamageSensingSlot): readonly DamageModifierSlot[] => {
    const mitigationOf = (intent: DamageIntent): DamageMitigation | undefined => {
        if (intent.source.mitigated !== true) return undefined;
        const target = reads.target(intent.target);
        return target === undefined ? undefined : reads.mitigation?.(target, intent);
    };
    return [
        {
            // Java's `Player.hurtServer` scales the blow for the difficulty before
            // `LivingEntity.hurtServer` takes any part of it.
            name: 'difficulty',
            priority: 10,
            modifier: (intent, amount) => {
                if (amount <= 0) return undefined;
                const scaled = reads.difficultyScaled?.(intent, amount);
                return scaled === undefined || scaled === amount
                    ? undefined
                    : { operation: 'add', value: scaled - amount };
            }
        },
        {
            // Java's `LivingEntity.hurtServer` takes what `applyItemBlocking` blocks off first.
            name: ITEM_BLOCKING,
            priority: 50,
            modifier: (intent, amount) => {
                const blocked = blockedOf(reads, intent, amount);
                return blocked > 0 ? { operation: 'add', value: -blocked } : undefined;
            }
        },
        {
            // A harder blow than the one still running gets through, for the difference.
            name: 'hit_grace',
            priority: 100,
            modifier: (intent) => {
                const grace = reads.grace(intent.target);
                return inGrace(intent, grace) ? { operation: 'add', value: -grace.last } : undefined;
            }
        },
        {
            name: 'armor',
            priority: 200,
            modifier: (intent, amount) => {
                const mitigation = mitigationOf(intent);
                if (mitigation === undefined || intent.source.bypassesArmor === true || amount <= 0) return undefined;
                if (mitigation.defensePoints <= 0) return undefined;
                return {
                    operation: 'multiply',
                    value: armorFactor(amount, mitigation.defensePoints, mitigation.toughness)
                };
            }
        },
        {
            name: 'protection',
            priority: 300,
            modifier: (intent, amount) => {
                const mitigation = mitigationOf(intent);
                if (mitigation === undefined || intent.source.bypassesEnchantments === true || amount <= 0)
                    return undefined;
                if (mitigation.enchantmentProtection <= 0) return undefined;
                return { operation: 'multiply', value: protectionFactor(mitigation.enchantmentProtection) };
            }
        },
        {
            name: 'resistance',
            priority: 400,
            modifier: (intent, amount) => {
                const target = reads.target(intent.target);
                if (intent.source.mitigated !== true || target === undefined || amount <= 0) return undefined;
                const level = resistanceOf(target);
                return level <= 0 ? undefined : { operation: 'multiply', value: resistanceFactor(level) };
            }
        },
        {
            // Java's witch takes 15 percent of a magic blow, after armor and resistance.
            name: 'witch_resistance',
            priority: 420,
            modifier: (intent, amount) => {
                const target = reads.target(intent.target);
                if (target?.identifier !== WITCH || amount <= 0 || reads.witchResists?.(intent.cause) !== true)
                    return undefined;
                return { operation: 'multiply', value: WITCH_RESISTED_SHARE };
            }
        },
        {
            // Extra hearts in front of the real ones, spent first. The commit writes what was spent.
            name: 'absorption',
            priority: 450,
            modifier: (intent, amount) => {
                const target = reads.target(intent.target);
                if (intent.source.mitigated !== true || target === undefined || amount <= 0) return undefined;
                const absorption = reads.absorption(target);
                return absorption <= 0 ? undefined : { operation: 'add', value: -Math.min(absorption, amount) };
            }
        },
        {
            name: 'dragon',
            priority: 500,
            modifier: (intent, amount) => {
                const target = reads.target(intent.target);
                if (target === undefined || amount <= 0 || !target.instance.families().includes('dragon'))
                    return undefined;
                if (intent.cause === DamageCause.SelfDestruct) return undefined;
                if (intent.source.part === 'head') return undefined;
                return { operation: 'multiply', value: dragonScaled(amount, intent.source.part) / amount };
            }
        },
        {
            name: 'damage_sensor',
            priority: 600,
            modifier: (intent) => {
                const multiplier = sensing.of(intent)?.multiplier ?? 1;
                return multiplier === 1 ? undefined : { operation: 'multiply', value: multiplier };
            }
        },
        {
            // Java's end crystal has no health to wear down: `EndCrystal.hurtServer` removes it on
            // any blow that lands, however small, so a blow that lands takes all it has.
            name: 'end_crystal',
            priority: 700,
            modifier: (intent, amount) => {
                const target = reads.target(intent.target);
                if (target?.identifier !== END_CRYSTAL || amount <= 0) return undefined;
                const health = target.instance.attributes.get('health')?.current ?? 0;
                return amount >= health ? undefined : { operation: 'add', value: health - amount };
            }
        }
    ];
};
