import { bedrockBlockToJava } from '@jsprismarine/mapping';

import type { ServerContent } from '../content/ServerContent';
import type { ContentTags } from '../content/tags';
import type { ContentBlock } from '../content/world/adapter';
import { GameRules } from '../world/GameRuleManager';
import { WATER, liquidOf } from '../world/physics/BlockRules';
import type { World } from '../world/World';
import { DamageCause } from './DamageCause';

/**
 * What the world does to things standing in it.
 *
 * The rules only, with no entity in sight: which blocks break a fall, how far is free, how often
 * a burn hurts. They used to be written for the player alone, where they applied to exactly one
 * kind of entity - so a player drowned and burned and a zombie stood in lava indefinitely.
 *
 * Kept as constants and small functions rather than as a base class, because the two things that
 * need them could hardly be less alike: a player's fall is *reported* by their own client and has
 * to be added up from position packets, while a mob's is simulated here and falls out of its
 * velocity. Only the rules are shared; the bookkeeping cannot be.
 */

/**
 * The blocks that make a landing free by themselves, rather than by being a liquid or something
 * to climb.
 *
 * Java decides this by overriding `Block.fallOn` and publishes no list, so these are written out.
 * `SlimeBlock.fallOn` deals no damage, `PowderSnowBlock.fallOn` none at all, and a cobweb and a
 * bush stop the entity before it lands. Hay, honey and a bed only soften a fall, which
 * {@link landingOn} works out.
 */
const FALL_BREAKERS: ReadonlySet<string> = new Set([
    'minecraft:slime',
    'minecraft:powder_snow',
    // `minecraft:cobweb` was listed here and is not a palette name, so nothing ever matched it.
    'minecraft:web',
    'minecraft:sweet_berry_bush'
]);

/** `HayBlock.fallOn` and `HoneyBlock.fallOn`: a fall onto them deals a fifth of its damage. */
const FALL_DAMAGE_SHARES: ReadonlyMap<string, number> = new Map([
    ['minecraft:hay_block', 0.2],
    ['minecraft:honey_block', 0.2]
]);

/** How a landing counts a fall: the distance it measures and the share of its damage it deals. */
export interface FallLanding {
    readonly distance: number;
    readonly multiplier: number;
}

/**
 * How landing on a block counts a fall, Java's `Block.fallOn` for it: a bed takes its fall
 * distance reduction off the fall, half of it, and hay and honey deal a fifth of the damage.
 *
 * @param content - The server's content, whose block table holds each state's reduction.
 * @param block - The block the body lands on, the one 0.2 under its feet.
 * @param fallen - How far the body fell.
 * @javaSource Block.fallOn
 */
export const landingOn = (content: ServerContent, block: ContentBlock | undefined, fallen: number): FallLanding => {
    if (block === undefined) return { distance: fallen, multiplier: 1 };
    const { palette, table } = content.blocks;
    const reduction =
        palette.entry(block.identifier) === undefined
            ? 0
            : (table.fallDistanceReduction[palette.runtimeId(block.identifier, block.states)] ?? 0);
    return { distance: fallen * (1 - reduction), multiplier: FALL_DAMAGE_SHARES.get(block.identifier) ?? 1 };
};

/** How far below the feet Java finds the block a body lands on, `Entity.getOnPosLegacy`. */
export const LANDING_BLOCK_OFFSET = 0.2;

/** The block tag climbable blocks belong to. */
const CLIMBABLE_TAG = 'minecraft:climbable';

/**
 * Whether `name` (or any Java block it maps from) is in the `#minecraft:climbable` block tag.
 * @javaSee LivingEntity.onClimbable
 */
const isClimbable = (name: string, tags: ContentTags | undefined): boolean => {
    if (tags === undefined) return false;
    if (tags.includes('block', CLIMBABLE_TAG, name)) return true;
    return bedrockBlockToJava(name).some((javaId) => tags.includes('block', CLIMBABLE_TAG, javaId));
};

/**
 * Whether landing in or on a block costs nothing.
 *
 * Three groups rather than one list. Any liquid, which is what makes a bucket of water at the
 * bottom of a drop the standard way down. Anything in the `#minecraft:climbable` block tag read
 * from the server's content tags - ladders, vines, scaffolding, weeping and twisting vines, and
 * cave vines. And {@link FALL_BREAKERS}, the blocks Java softens a landing with in code.
 * @param {string} name - The block's state name.
 * @param {ContentTags | undefined} tags - The server's merged content tags, or undefined when
 *   no content is loaded.
 * @returns {boolean} Whether a fall into it is free.
 */
export const breaksAFall = (name: string, tags: ContentTags | undefined): boolean =>
    liquidOf(name) !== null || FALL_BREAKERS.has(name) || isClimbable(name, tags);

/**
 * Blocks of falling anything gets for free.
 *
 * Vanilla's three: a one block step costs nothing, and neither does a jump from a two block ledge.
 * Above that it is one half-heart per further block.
 */
export const FALL_GRACE = 3;

/**
 * Whether a block is water, still or flowing.
 *
 * What counts as being underwater. Lava burns rather than drowns, so it answers false for it.
 * @param {string} name - The block's state name.
 * @returns {boolean} Whether something standing in it would be holding its breath.
 */
export const isUnderwater = (name: string): boolean => liquidOf(name) === WATER;

/** How often standing in something harmful hurts, in ticks. */
export const HAZARD_INTERVAL = 10;

/** Half-hearts each hazard is worth per {@link HAZARD_INTERVAL}. */
export const HAZARD_DAMAGE: Readonly<Record<string, number>> = {
    [DamageCause.Lava]: 4,
    [DamageCause.Fire]: 1,
    [DamageCause.Contact]: 1
};

/**
 * How long something keeps burning after it stops standing in the fire, in ticks.
 *
 * Vanilla's eight seconds. It is what makes walking through a fire worse than walking past one,
 * and what makes water worth running to.
 * @javaSee BaseFireBlock.fireIgnite
 */
export const BURN_TICKS = 160;

/**
 * How long something keeps burning after it leaves lava, in ticks: Java's fifteen seconds.
 * @javaSee Entity.lavaIgnite
 */
export const LAVA_BURN_TICKS = 300;

/**
 * The fire blocks, and the `inFire` damage each deals every tick something stands in it, which a
 * blow's grace period spaces out: Java's `FireBlock` and `SoulFireBlock` pass 1 and 2 to
 * `BaseFireBlock`.
 * @javaSee BaseFireBlock.entityInside
 */
export const FIRE_BLOCK_DAMAGE: Readonly<Record<string, number>> = {
    'minecraft:fire': 1,
    'minecraft:soul_fire': 2
};

/**
 * The longer of the burn an entity has left and the one its contact gives it, as Java's
 * `Entity.igniteForTicks` keeps the longer.
 * @param fireTicks - The burn it has left.
 * @param inLava - Whether it touches lava.
 * @param inFire - Whether it touches a fire block.
 * @returns How long it burns from now.
 * @javaSee Entity.igniteForTicks
 */
export const igniteByContact = (fireTicks: number, inLava: boolean, inFire: boolean): number =>
    Math.max(fireTicks, inLava ? LAVA_BURN_TICKS : 0, inFire ? BURN_TICKS : 0);

/** Half-hearts a tick of suffocation costs, and how often - vanilla charges it every tick. */
export const SUFFOCATION_DAMAGE = 1;
export const SUFFOCATION_INTERVAL = 10;

/** The void: how far below the world's floor is fatal, and what it costs. */
export const VOID_DEPTH = 64;
export const VOID_DAMAGE = 4;
export const VOID_INTERVAL = 10;

/**
 * How often a burning entity takes `onFire` damage, in ticks: Java's `Entity.baseTick` hurts it
 * whenever its fire ticks are a multiple of 20.
 * @javaSee Entity.baseTick
 */
export const ON_FIRE_INTERVAL = 20;

/** The `onFire` damage a burning entity takes each {@link ON_FIRE_INTERVAL}, in half-hearts. */
export const ON_FIRE_DAMAGE = 1;

/** Half-hearts lost per second once the breath runs out, as in vanilla. */
export const DROWNING_DAMAGE = 2;
export const DROWNING_INTERVAL = 20;

/**
 * How long something can hold its breath, in ticks.
 *
 * Fifteen seconds, the same as a player's. Kept here rather than read from the metadata because a
 * mob has no air bar to show anybody - only the moment it runs out matters.
 */
export const BREATH_TICKS = 300;

/**
 * Which gamerule governs a kind of damage, where one does.
 *
 * These have been registered and defaulted since long before anything read them. A cause absent
 * from here is one no gamerule turns off - a cactus is a cactus whatever the world is set to.
 */
const GOVERNED_BY: Readonly<Partial<Record<DamageCause, string>>> = {
    [DamageCause.Fall]: GameRules.FallDamage,
    [DamageCause.Fire]: GameRules.FireDamage,
    [DamageCause.Lava]: GameRules.FireDamage,
    [DamageCause.Drowning]: GameRules.DrowningDamage
};

/**
 * Whether the world is set to allow this kind of damage at all.
 * @param {World} world - Where it is happening.
 * @param {DamageCause} cause - What kind of damage.
 * @returns {boolean} `true` if it should be applied.
 */
export const isAllowed = (world: World, cause: DamageCause): boolean => {
    const rule = GOVERNED_BY[cause];
    if (!rule) return true;

    const [enabled] = world.getGameRuleManager()?.getGameRule(rule) ?? [true];
    return Boolean(enabled);
};
