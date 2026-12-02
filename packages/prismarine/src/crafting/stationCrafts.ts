/**
 * What the stonecutter's and the smithing table's inputs make: the recipe input their slots are
 * matched as, and the recipes that accept it. A Bedrock client names the recipe it crafts and a
 * Java client picks one at the stonecutter or takes the smithing table's one result, and both are
 * matched over the same input.
 * @javaSee StonecutterMenu.setupRecipeList
 * @javaSee SmithingMenu.createResult
 */
import type { RecipeInput, RecipeItemStack, RecipeMatch } from '@jsprismarine/recipes';
import { ingredientAccepts } from '@jsprismarine/recipes';

import type { ServerContent } from '../content/ServerContent';
import type { Item } from '../item/Item';
import { builtInResult, javaStackOf } from './craftedStacks';

/** A station's slots as its recipes match them, with the stacks they hold in the same order. */
export interface StationInput {
    readonly input: RecipeInput;
    /** The stacks in the station's slots, in the order the recipe's consumption counts them. */
    readonly items: readonly (Item | null)[];
}

/** The stacks of a station's slots as recipe stacks, or the slot whose stack has no Java item. */
const recipeStacksOf = (items: readonly (Item | null)[]): (RecipeItemStack | null)[] | number => {
    const stacks: (RecipeItemStack | null)[] = [];
    for (const [slot, item] of items.entries()) {
        const stack = item === null ? null : javaStackOf(item);
        if (stack === undefined) return slot;
        stacks.push(stack);
    }
    return stacks;
};

/** A slot's stack, or null for an empty slot. */
const held = (inputs: readonly (Item | null | undefined)[], slot: number): Item | null => inputs[slot] ?? null;

/**
 * The stonecutter's input slot as its recipes match it.
 * @param inputs - The open window's input slots.
 * @returns The input, or a refusal naming why it cannot be matched.
 */
export const stonecutterInputOf = (inputs: readonly (Item | null | undefined)[]): StationInput | string => {
    const items = [held(inputs, 0)];
    const stacks = recipeStacksOf(items);
    if (typeof stacks === 'number') return 'the stonecutter input has no Java item mapping';
    return { input: { station: 'stonecutting', item: stacks[0] ?? null }, items };
};

/**
 * The smithing table's template, base and addition slots as its recipes match them.
 * @param inputs - The open window's input slots.
 * @returns The input, or a refusal naming why it cannot be matched.
 */
export const smithingInputOf = (inputs: readonly (Item | null | undefined)[]): StationInput | string => {
    const items = [held(inputs, 0), held(inputs, 1), held(inputs, 2)];
    const stacks = recipeStacksOf(items);
    if (typeof stacks === 'number') return `smithing slot ${stacks} has no Java item mapping`;
    return {
        input: {
            station: 'smithing',
            template: stacks[0] ?? null,
            base: stacks[1] ?? null,
            addition: stacks[2] ?? null
        },
        items
    };
};

/**
 * Every recipe a station's input makes, in registry order. For the stonecutter that is the order
 * a Java client lists them in, since it filters the stonecutter recipes `Update Recipes` sent by
 * the same input, and picks one by its place in the list.
 * @param content - The server's content, whose recipes are matched.
 * @param station - The station's input, or a refusal, which matches nothing.
 */
export const stationRecipesOf = (content: ServerContent, station: StationInput | string): readonly RecipeMatch[] => {
    if (typeof station === 'string') return [];
    const { input, items } = station;
    if (items.every((item) => item === null)) return [];
    return content.recipes.matchAll(input);
};

/**
 * The stack a station recipe makes of the station's stacks: its result, copying the base's
 * name, enchantments and other components where the recipe makes the base's own kind.
 * @param content - The server's content.
 * @param match - The recipe matched.
 * @param items - The station's stacks, which the result copies from.
 */
export const stationResultOf = (
    content: ServerContent,
    match: RecipeMatch,
    items: readonly (Item | null)[]
): Item | undefined => builtInResult(match.result, items, content);

/**
 * Whether a smithing table's slot takes a stack: the template slot what some smithing recipe takes
 * as a template, the base slot its base and the addition slot its addition, as the recipes' property
 * sets have it.
 * @param content - The server's content, whose smithing recipes are read.
 * @param slot - The slot: 0 the template, 1 the base, 2 the addition.
 * @param item - The stack.
 * @javaSee SmithingMenu.createInputSlotDefinitions
 */
export const smithingSlotTakes = (content: ServerContent, slot: number, item: Item): boolean => {
    const stack = javaStackOf(item);
    if (stack === undefined) return false;
    return content.recipes.byStation('smithing').some((recipe) => {
        if (recipe.type !== 'minecraft:smithing_transform' && recipe.type !== 'minecraft:smithing_trim') return false;
        const ingredient =
            slot === 0 ? recipe.template : slot === 1 ? recipe.base : slot === 2 ? recipe.addition : undefined;
        return ingredient !== undefined && ingredientAccepts(ingredient, stack);
    });
};
