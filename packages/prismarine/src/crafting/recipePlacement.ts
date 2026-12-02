/**
 * How the recipe book places a recipe: the ingredients one craft takes, and which grid cell each
 * goes in. Java keeps this as each recipe's `PlacementInfo`, and both the book's placing and the
 * client's check of what it can make read it.
 * @javaSee PlacementInfo.createFromOptionals
 */
import type { Ingredient, Recipe } from '@jsprismarine/recipes';
import { isEmptyIngredient } from '@jsprismarine/recipes';

/** A recipe's ingredients, each once per item one craft takes, and where they go. */
export interface RecipePlacement {
    readonly ingredients: readonly Ingredient[];
    /**
     * For each cell of the recipe's own layout, row by row, the index of the ingredient it takes,
     * or -1 for a gap. A recipe without a shape lists its ingredients in order.
     */
    readonly slotsToIngredient: readonly number[];
    /** A shaped recipe's width and height, which the placing centers in the grid. */
    readonly shape?: { readonly width: number; readonly height: number };
}

/**
 * The ingredients as given, each in its own slot, or undefined when one accepts no item.
 * @javaSource PlacementInfo.create(Ljava/util/List;)Lnet/minecraft/world/item/crafting/PlacementInfo;
 */
const placementOf = (ingredients: readonly Ingredient[]): RecipePlacement | undefined =>
    ingredients.length === 0 || ingredients.some(isEmptyIngredient)
        ? undefined
        : { ingredients, slotsToIngredient: ingredients.map((_, index) => index) };

/**
 * The ingredients of the cells that have one, with a gap for each that has none, or undefined
 * when a cell's ingredient accepts no item.
 * @javaSource PlacementInfo.createFromOptionals
 */
const placementOfCells = (cells: readonly (Ingredient | null | undefined)[]): RecipePlacement | undefined => {
    const ingredients: Ingredient[] = [];
    const slotsToIngredient: number[] = [];
    for (const cell of cells) {
        if (cell === null || cell === undefined) {
            slotsToIngredient.push(-1);
            continue;
        }
        if (isEmptyIngredient(cell)) return undefined;
        slotsToIngredient.push(ingredients.length);
        ingredients.push(cell);
    }
    return { ingredients, slotsToIngredient };
};

/**
 * How the book places a recipe, or undefined for one it cannot: a recipe whose result Java's code
 * works out, such as a firework, or one with an ingredient no item satisfies.
 * @javaSee Recipe.placementInfo
 */
export const recipePlacementOf = (recipe: Recipe): RecipePlacement | undefined => {
    switch (recipe.type) {
        case 'minecraft:crafting_shaped': {
            const placement = placementOfCells(recipe.pattern.cells);
            return placement === undefined || placement.ingredients.length === 0
                ? undefined
                : { ...placement, shape: { width: recipe.pattern.width, height: recipe.pattern.height } };
        }
        case 'minecraft:crafting_shapeless':
            return placementOf(recipe.ingredients);
        // The input and the most material the recipe takes.
        // @javaSee TransmuteRecipe.createPlacementInfo
        case 'minecraft:crafting_transmute':
            return placementOf([
                recipe.input,
                ...Array.from({ length: recipe.materialCount.max }, () => recipe.material)
            ]);
        // @javaSee DyeRecipe.createPlacementInfo
        case 'minecraft:crafting_dye':
            return placementOf([recipe.target, recipe.dye]);
        // Eight materials around the source, as the tipped arrow is laid out.
        // @javaSee ImbueRecipe.createPlacementInfo
        case 'minecraft:crafting_imbue': {
            const { material, source } = recipe;
            return placementOf([
                material,
                material,
                material,
                material,
                source,
                material,
                material,
                material,
                material
            ]);
        }
        case 'minecraft:smelting':
        case 'minecraft:blasting':
        case 'minecraft:smoking':
        case 'minecraft:campfire_cooking':
        case 'minecraft:stonecutting':
            return placementOf([recipe.ingredient]);
        // @javaSee SmithingTransformRecipe.createPlacementInfo
        // @javaSee SmithingTrimRecipe.createPlacementInfo
        case 'minecraft:smithing_transform':
        case 'minecraft:smithing_trim': {
            const placement = placementOfCells([recipe.template, recipe.base, recipe.addition]);
            return placement === undefined || placement.ingredients.length === 0 ? undefined : placement;
        }
        default:
            return undefined;
    }
};
