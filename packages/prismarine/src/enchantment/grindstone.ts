/**
 * The grindstone: what its two slots make, and taking it.
 *
 * `grindstoneResult` and `grindstoneExperience` in `@jsprismarine/enchantments` are Java's rule,
 * which changes nothing and knows nothing of this server's stacks. This module is their caller for
 * both editions: it turns the two slots into the shape the rule takes, rebuilds the stack the rule
 * describes, and empties the slots when the result is taken, as Java's result slot does.
 */
import { enchantmentsForCrafting } from '@jsprismarine/enchantments';
import { grindstoneExperience, grindstoneResult } from '@jsprismarine/enchantments/grindstone';
import type { Vector3 } from '@jsprismarine/math';

import type { ServerContent } from '../content/ServerContent';
import { Item } from '../item/Item';

/** The slot of the item on top. */
export const GRINDSTONE_TOP = 0;

/** The slot of the item below it. */
export const GRINDSTONE_BOTTOM = 1;

/** What a grindstone made, and the experience it gives back for what it took off. */
export interface GrindstoneCraft {
    /** The finished stack, which the player takes out of the result slot. */
    readonly stack: Item;
    /** Experience points the grindstone drops as orbs. */
    readonly experience: number;
}

/**
 * Whether a stack may go into either of a grindstone's slots: one that wears down or carries an
 * enchantment, which an enchanted book does.
 * @javaSource GrindstoneMenu$2.mayPlace
 */
export const grindstoneTakes = (item: Item): boolean => item.getMaxDurability() > 0 || item.getEnchantments().size > 0;

/**
 * What a grindstone makes of its two slots, without changing them: one item stripped of every
 * enchantment but its curses, or two of one kind joined.
 * @param inputs - The grindstone's two slots, top first.
 * @param content - The server's content, whose enchantments the rule reads.
 * @returns Undefined when the grindstone makes nothing of its slots.
 * @javaSee GrindstoneMenu.computeResult
 */
export const grindstonePreview = (inputs: readonly (Item | null)[], content: ServerContent): Item | undefined => {
    const top = inputs[GRINDSTONE_TOP] ?? null;
    const bottom = inputs[GRINDSTONE_BOTTOM] ?? null;
    const base = top ?? bottom;
    if (base === null) return undefined;
    const output = grindstoneResult(content.enchantments, top?.asPredicateStack(), bottom?.asPredicateStack());
    if (output === undefined) return undefined;

    const levels = enchantmentsForCrafting(output);
    // An enchanted book left with no enchantment is a plain book that keeps the rest of the
    // book's data, its name and lore among it, as Java's `transmuteCopy` does; anything else
    // keeps its kind.
    let stack =
        output.id === base.getName()
            ? base.withEnchantments(levels).withCount(output.count)
            : new Item({ name: output.id, count: output.count, content })
                  .withDisplay(base.getCustomName(), base.getLore())
                  .withComponents(base.getComponents());
    const repairCost = output.components.get('minecraft:repair_cost');
    stack = stack.withComponents({
        'minecraft:repair_cost': typeof repairCost === 'number' && repairCost > 0 ? repairCost : undefined
    });
    const limit = stack.getMaxDurability();
    const damage = output.components.get('minecraft:damage');
    if (limit > 0 && typeof damage === 'number') stack = stack.withDurability(Math.max(0, limit - damage));
    return stack;
};

/**
 * Takes a grindstone's result, with the experience the enchantments taken off are worth, and
 * empties both slots, as Java's result slot takes both inputs.
 * @param inputs - The grindstone's two slots, top first, which this empties.
 * @param content - The server's content, whose enchantments the rule reads.
 * @param randomInt - The level's bounded integer draw, which the experience is drawn with.
 * @returns Undefined when the grindstone makes nothing of its slots.
 * @javaSee GrindstoneMenu$4.onTake
 */
export const takeGrindstoneResult = (
    inputs: (Item | null)[],
    content: ServerContent,
    randomInt: (bound: number) => number
): GrindstoneCraft | undefined => {
    const stack = grindstonePreview(inputs, content);
    if (stack === undefined) return undefined;
    const experience = grindstoneExperience(
        content.enchantments,
        inputs[GRINDSTONE_TOP]?.asPredicateStack(),
        inputs[GRINDSTONE_BOTTOM]?.asPredicateStack(),
        randomInt
    );
    inputs[GRINDSTONE_TOP] = null;
    inputs[GRINDSTONE_BOTTOM] = null;
    return { stack, experience };
};

/** Where the grindstone's experience lands: the world's orbs. */
export interface GrindstoneOrbs {
    award(position: { readonly x: number; readonly y: number; readonly z: number }, amount: number): void;
}

/**
 * Drops the experience a grindstone gave back as orbs at the middle of the block. The orbs are
 * looked up only when there is experience to drop.
 * @javaSee ExperienceOrb.award
 */
export const awardGrindstoneExperience = (orbs: () => GrindstoneOrbs, at: Vector3, experience: number): void => {
    if (experience <= 0) return;
    orbs().award({ x: at.getX() + 0.5, y: at.getY() + 0.5, z: at.getZ() + 0.5 }, experience);
};
