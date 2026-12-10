/**
 * What a blow meets on the way in, as the enchantment data states it.
 *
 * The damage pipeline used to take an Enchantment Protection Factor that was
 * a literal zero on every entity, so the Protection family did nothing however
 * good the armor was. This is the bridge that fills it in: live entity to
 * `EntityView`, live `DamageSource` to the Java damage type and its tags, worn
 * stacks to their `minecraft:enchantments`, and then
 * `EnchantmentRegistry.modifyValue` over the real `damage_protection`
 * components.
 *
 * It answers zero when the server built no content, which is the default. That
 * is the honest answer rather than a fallback table: with no pack stack there
 * are no enchantment definitions to run, and a hard-coded Protection curve
 * would be a second source of truth that a datapack could not change.
 */
import type { EquipmentSlotName } from '@jsprismarine/enchantments';
import type { ItemStack as PredicateItemStack, RandomSource } from '@jsprismarine/predicates';

import { damageProtectionOf, isImmuneToDamage } from './values';
import type { EnchantedDamageContext } from './values';
import type { ServerContent } from '../content/ServerContent';
import type { Item } from '../item/Item';
import { lootDamageSource } from '../entity/mobLoot';
import type { LootKill } from '../entity/mobLoot';
import { entityPredicateView } from '../entity/predicateView';
import type { ViewableEntity, ViewableEquipment } from '../entity/predicateView';

/** Everything the protection total is worked out from. */
export interface MitigationInput {
    /** The content build, or undefined when the server has none. */
    readonly content: ServerContent | undefined;
    /** Who is being hit, which is `this_entity` for every `damage_protection` condition. */
    readonly victim: ViewableEntity;
    /** What the victim is wearing and holding. */
    readonly equipment: ViewableEquipment;
    /** What hit them, which is what Fire Protection and Feather Falling branch on. */
    readonly source: LootKill;
}

/** The slots Java's `getDamageProtection` iterates, in its own order. */
const WORN_SLOTS = ['head', 'chest', 'legs', 'feet'] as const;

/**
 * The Enchantment Protection Factor of everything worn, against one blow.
 *
 * @returns The factor, which the damage formula caps at 20 out of 25.
 */
export const enchantmentProtection = (input: MitigationInput): number => {
    const registry = input.content?.enchantments;
    if (registry === undefined || input.content === undefined) return 0;

    const worn = WORN_SLOTS.map((slot) => input.equipment[slot]).filter(
        (stack): stack is Item => stack !== undefined && stack.getEnchantments().size > 0
    );
    if (worn.length === 0) return 0;

    const context = enchantedDamageContext(input);
    if (context === undefined) return 0;

    return damageProtectionOf(
        registry,
        worn.map((stack) => stack.asPredicateStack()),
        context
    );
};

/**
 * Every slot Java visits for an entity's enchantments that an entity here can fill. Java's list
 * also holds a saddle slot, which no entity here carries.
 *
 * @javaSee EnchantmentHelper.runIterationOnEquipment
 */
const EQUIPPED_SLOTS = ['mainhand', 'offhand', 'feet', 'legs', 'chest', 'head', 'body'] as const;

/**
 * Whether an enchantment on anything the victim has equipped makes it immune to one blow, as
 * `damage_immunity` declares. False when the server built no content.
 *
 * @param random - What a `random_chance` requirement draws from.
 *
 * @javaSee EnchantmentHelper.isImmuneToDamage
 */
export const enchantmentImmunity = (input: MitigationInput, random?: RandomSource): boolean => {
    const registry = input.content?.enchantments;
    if (registry === undefined) return false;

    const equipped: (readonly [EquipmentSlotName, PredicateItemStack])[] = [];
    for (const slot of EQUIPPED_SLOTS) {
        const stack = input.equipment[slot];
        if (stack !== undefined && stack.getEnchantments().size > 0) equipped.push([slot, stack.asPredicateStack()]);
    }
    if (equipped.length === 0) return false;

    const context = enchantedDamageContext(input);
    return context !== undefined && isImmuneToDamage(registry, equipped, context, random);
};

/**
 * The `enchanted_damage` context one blow evaluates in.
 *
 * Undefined when the damage source has nothing on record, because the key set
 * requires `damage_source` and a condition that reads a missing required
 * parameter reports rather than quietly matching.
 *
 * A player victim's view carries its flags and bars, which the view reads off the entity's own
 * `getPlayerState`, as Java passes the entity itself.
 *
 * @javaSee Enchantment.damageContext
 */
export const enchantedDamageContext = (input: MitigationInput): EnchantedDamageContext | undefined => {
    if (input.content === undefined) return undefined;

    const damageSource = lootDamageSource(input.content, input.source);
    if (damageSource === undefined) return undefined;

    const entity = entityPredicateView(input.victim, {
        equipment: input.equipment,
        tags: input.content.tags
    });
    return { entity, damageSource };
};
