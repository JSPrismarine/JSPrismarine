/**
 * The grindstone: what it makes of its two slots, and the experience it gives back.
 *
 * Java's `GrindstoneMenu`, step for step. One enchanted item loses every enchantment but its
 * curses. Two items of one kind merge into one with both their durability and 5 % of the maximum
 * besides, keeping the curses of either. Whatever comes out has its prior work penalty worked out
 * again from the curses left on it, and an enchanted book left with none is a plain book.
 */
import { defaultItemStackOps } from '@jsprismarine/predicates';
import type { ItemStack, ItemStackOps } from '@jsprismarine/predicates';

import { increasedRepairCost } from './anvil';
import { costAt } from './definition';
import {
    DAMAGE_COMPONENT,
    ENCHANTMENTS_COMPONENT,
    MAX_DAMAGE_COMPONENT,
    STORED_ENCHANTMENTS_COMPONENT,
    enchantmentsForCrafting,
    withRepairCost
} from './item';
import type { EnchantmentRegistry } from './registry';

/** The share of the maximum durability two merged items gain besides their own, in percent. */
export const GRINDSTONE_MERGE_BONUS_PERCENT = 5;

/** The enchantment tag whose members a grindstone leaves on an item. */
const CURSE_TAG = 'minecraft:curse';

const ENCHANTED_BOOK = 'minecraft:enchanted_book';
const BOOK = 'minecraft:book';

/** What the grindstone needs besides the registry. */
export interface GrindstoneOptions {
    /** How result stacks are built; defaults to the plain record operations. */
    readonly items?: ItemStackOps;
}

/** The enchantments of an item, applied or stored, with the curses kept and the rest dropped. */
const cursesOf = (registry: EnchantmentRegistry, stack: ItemStack): Map<string, number> =>
    new Map([...enchantmentsForCrafting(stack)].filter(([id]) => registry.hasTag(id, CURSE_TAG)));

/**
 * Writes an item's enchantments as only its curses, turns an enchanted book left with none into a
 * book, and works the prior work penalty out again from what is left.
 *
 * @javaSource GrindstoneMenu.removeNonCursesFrom
 */
const removeNonCurses = (
    _registry: EnchantmentRegistry,
    stack: ItemStack,
    curses: ReadonlyMap<string, number>,
    ops: ItemStackOps
): ItemStack => {
    const component = stack.id === ENCHANTED_BOOK ? STORED_ENCHANTMENTS_COMPONENT : ENCHANTMENTS_COMPONENT;
    let result = ops.withComponent(stack, component, { levels: Object.fromEntries(curses) });
    if (stack.id === ENCHANTED_BOOK && curses.size === 0)
        result = ops.withComponent(ops.withId(result, BOOK), STORED_ENCHANTMENTS_COMPONENT, undefined);
    let repairCost = 0;
    for (let index = 0; index < curses.size; index++) repairCost = increasedRepairCost(repairCost);
    return withRepairCost(result, repairCost, ops);
};

/**
 * What a grindstone makes of its two slots, or undefined when it makes nothing: both slots
 * empty, a slot holding more than one, a single item with no enchantment, or two items that are
 * not of one kind.
 *
 * @param top - The upper slot, or undefined when it is empty.
 * @param bottom - The lower slot, or undefined when it is empty.
 * @javaSource GrindstoneMenu.computeResult
 * @javaSource GrindstoneMenu.mergeItems
 * @javaSource GrindstoneMenu.mergeEnchantsFrom
 */
export const grindstoneResult = (
    registry: EnchantmentRegistry,
    top: ItemStack | undefined,
    bottom: ItemStack | undefined,
    options: GrindstoneOptions = {}
): ItemStack | undefined => {
    const ops = options.items ?? defaultItemStackOps;
    if (top === undefined && bottom === undefined) return undefined;
    if ((top?.count ?? 0) > 1 || (bottom?.count ?? 0) > 1) return undefined;

    if (top === undefined || bottom === undefined) {
        const only = top ?? bottom;
        if (only === undefined || enchantmentsForCrafting(only).size === 0) return undefined;
        return removeNonCurses(registry, only, cursesOf(registry, only), ops);
    }

    if (top.id !== bottom.id) return undefined;
    const maxDamageOf = (stack: ItemStack): number => registry.items.maxDamage?.(stack) ?? 0;
    const damageOf = (stack: ItemStack): number => registry.items.damage?.(stack) ?? 0;
    const damageable = maxDamageOf(top) > 0;
    // Two of an item that takes no damage merge only when they could stack, into a pair.
    if (!damageable && ops.maxStackSize(top) < 2) return undefined;

    let merged = ops.withCount(top, damageable ? 1 : 2);
    if (damageable) {
        const max = Math.max(maxDamageOf(top), maxDamageOf(bottom));
        const left =
            maxDamageOf(top) -
            damageOf(top) +
            (maxDamageOf(bottom) - damageOf(bottom)) +
            Math.trunc((max * GRINDSTONE_MERGE_BONUS_PERCENT) / 100);
        merged = ops.withComponent(merged, MAX_DAMAGE_COMPONENT, max);
        merged = ops.withComponent(merged, DAMAGE_COMPONENT, Math.max(max - left, 0));
    }

    // The upper item's curses, and each of the lower's at the higher of the two levels.
    const curses = cursesOf(registry, top);
    for (const [id, level] of cursesOf(registry, bottom)) curses.set(id, Math.max(curses.get(id) ?? 0, level));
    return removeNonCurses(registry, merged, curses, ops);
};

/**
 * The experience a grindstone gives back for one item: the least enchanting cost of each
 * enchantment on it but the curses, at its level.
 *
 * @javaSource GrindstoneMenu$4.getExperienceFromItem
 */
const experienceFromItem = (registry: EnchantmentRegistry, stack: ItemStack | undefined): number => {
    if (stack === undefined) return 0;
    let experience = 0;
    for (const [id, level] of enchantmentsForCrafting(stack)) {
        const definition = registry.get(id);
        if (definition === undefined || registry.hasTag(id, CURSE_TAG)) continue;
        experience += costAt(definition.minCost, level);
    }
    return experience;
};

/**
 * The experience a grindstone gives back for what it took off both slots: half the enchanting
 * costs, rounded up, plus a draw below that half.
 *
 * @param randomInt - The level's bounded integer draw, Java's `RandomSource.nextInt(int)`.
 * @javaSource GrindstoneMenu$4.getExperienceAmount
 */
export const grindstoneExperience = (
    registry: EnchantmentRegistry,
    top: ItemStack | undefined,
    bottom: ItemStack | undefined,
    randomInt: (bound: number) => number
): number => {
    const total = experienceFromItem(registry, top) + experienceFromItem(registry, bottom);
    if (total <= 0) return 0;
    const half = Math.ceil(total / 2);
    return half + randomInt(half);
};
