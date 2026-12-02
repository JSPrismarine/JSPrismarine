/**
 * What a crafting grid makes, and taking it: the recipe the grid's stacks match, the stack it
 * makes, and what taking that stack spends from the grid and leaves in it.
 *
 * Java's crafting result slot works this way: the result is worked out again whenever the grid
 * changes, and taking it spends one craft's ingredients. Bedrock's client names its crafts by
 * recipe instead, through `ItemStackRequest`, and its server side builds on the same stacks
 * (`craftedStacks`).
 * @javaSee ResultSlot.onTake
 */
import type { RecipeItemStack, RecipeMatch } from '@jsprismarine/recipes';

import type { ServerContent } from '../content/ServerContent';
import type { Item } from '../item/Item';
import type { Level } from '../world/Level';
import { WORKBENCH_GRID_SLOTS, WORKBENCH_RESULT_SLOT } from '../inventory/workbenchWindow';
import CraftingInput from './CraftingInput';
import { builtInResult, javaStackOf, postProcessedMap, transmuted } from './craftedStacks';

/** One craft a grid makes. */
export interface GridCraft {
    /** The recipe matched. */
    readonly recipeId: string;
    /**
     * The stack the result shows, which {@link takenOutputOf} turns into the one taking it gives:
     * a map the grid extends is only saved once it is taken.
     */
    readonly output: Item;
    /** How many items one craft takes from each grid slot, row by row. */
    readonly consumed: readonly number[];
    /** What one craft leaves in each grid slot, such as the bucket a milk bucket leaves. */
    readonly remainder: readonly (Item | null)[];
}

/** A slot's stack, or null for an empty slot or air. */
const filledOrNull = (item: Item | null): Item | null =>
    item === null || item.getName() === 'minecraft:air' ? null : item;

/**
 * Every recipe a square grid's stacks match, in registry order. A grid with nothing in it, or a
 * stack with no Java identity, matches none.
 * @param content - The server's content, whose recipes are matched.
 * @param slots - The grid's slots, row by row.
 * @param size - The grid's side: 2 for the inventory's, 3 for a crafting table's.
 */
export const gridRecipesOf = (
    content: ServerContent,
    slots: readonly (Item | null)[],
    size: number
): readonly RecipeMatch[] => {
    const inputs = slots.map(filledOrNull);
    if (inputs.every((item) => item === null)) return [];
    const stacks: (RecipeItemStack | null)[] = [];
    for (const item of inputs) {
        const stack = item === null ? null : javaStackOf(item);
        if (stack === undefined) return [];
        stacks.push(stack);
    }
    return content.recipes.matchAll({ station: 'crafting', grid: { width: size, height: size, slots: stacks } });
};

/**
 * The crafting table's grid and the stack it makes, by the window slot the client shows each in:
 * 0 the result, then the grid from 1.
 * @param content - The server's content, whose recipes are matched.
 * @param grid - The player's crafting grid, all nine slots.
 */
export const workbenchSlotsOf = (
    content: ServerContent,
    grid: { get(slot: number): Item | null }
): { readonly slot: number; readonly item: Item | null }[] => {
    const slots = Array.from({ length: WORKBENCH_GRID_SLOTS }, (_, slot) => grid.get(slot));
    const made = gridCraftOf(content, slots, CraftingInput.LARGE);
    return [
        { slot: WORKBENCH_RESULT_SLOT, item: made?.output ?? null },
        ...slots.map((item, slot) => ({ slot: WORKBENCH_RESULT_SLOT + 1 + slot, item }))
    ];
};

/**
 * The craft a square grid makes, or undefined when its stacks match no recipe.
 * @param content - The server's content, whose recipes are matched.
 * @param slots - The grid's slots, row by row.
 * @param size - The grid's side: 2 for the inventory's, 3 for a crafting table's.
 */
export const gridCraftOf = (
    content: ServerContent,
    slots: readonly (Item | null)[],
    size: number
): GridCraft | undefined => {
    const inputs = slots.map(filledOrNull);
    const [matched] = gridRecipesOf(content, inputs, size);
    if (matched === undefined) return undefined;
    const made = builtInResult(matched.result, inputs, content);
    if (made === undefined) return undefined;
    const output =
        matched.recipe.type === 'minecraft:crafting_transmute' ? transmuted(made, matched.recipe.input, inputs) : made;
    return {
        recipeId: matched.recipe.id,
        output,
        consumed: matched.consumed,
        remainder: matched.remainder.map((stack) =>
            stack === null ? null : (builtInResult(stack, [], content) ?? null)
        )
    };
};

/**
 * The stack taking a craft gives: its output after Java's post-processing of a crafted map, which
 * saves an extended map's new data in the level. Called once a take is certain, never for a
 * result that is only shown.
 * @param craft - The craft taken.
 * @param level - The level a crafted map is saved in.
 */
export const takenOutputOf = (craft: GridCraft, level: () => Level): Item => postProcessedMap(craft.output, level);

/**
 * Spends one craft from a grid: takes what the craft consumes from each slot, then leaves what it
 * leaves, in the slot when the slot is empty or holds the same item, or else through `elsewhere`,
 * as vanilla puts it in the inventory or drops it.
 * @param grid - The grid's slots, read and written by index.
 * @param craft - The craft.
 * @param elsewhere - Takes a remainder the grid has no room for.
 * @returns The stacks the craft spent, for the advancement that hears of it.
 * @javaSource ResultSlot.onTake
 */
export const spendGridCraft = (
    grid: { get(slot: number): Item | null; set(slot: number, item: Item | null): void },
    craft: GridCraft,
    elsewhere: (item: Item) => void
): Item[] => {
    const spent: Item[] = [];
    craft.consumed.forEach((count, slot) => {
        const held = grid.get(slot);
        if (count <= 0 || held === null) return;
        spent.push(held);
        const left = held.getAmount() - count;
        grid.set(slot, left > 0 ? held.withCount(left) : null);
    });
    craft.remainder.forEach((left, slot) => {
        if (left === null) return;
        const held = grid.get(slot);
        if (held === null) grid.set(slot, left);
        else if (held.getName() === left.getName() && held.getAmount() + left.getAmount() <= held.getMaxAmount()) {
            grid.set(slot, held.withCount(held.getAmount() + left.getAmount()));
        } else elsewhere(left);
    });
    return spent;
};
