/**
 * The server's recipes as a Java client's recipe book is shown them: each recipe's displays, the
 * entries the book lists them as, and what the furnace, smithing, brewing and stonecutter screens
 * take from them.
 *
 * Vanilla numbers every recipe's displays in one list when it loads its recipes, and a client
 * names a recipe by its display's place in that list when it places or looks at it. The list here
 * is worked out from the recipe registry in its id order, so the same recipes give the same ids
 * on every start, and is kept for as long as the registry is.
 * @javaSee RecipeManager.unpackRecipeInfo
 */
import type { Ingredient, ItemStackTemplate, Recipe, RecipeBook as RecipeRegistry } from '@jsprismarine/recipes';
import type { JavaPayload } from '@jsprismarine/protocol/java/packet/JavaPacket';
import type { UpdateRecipes } from '@jsprismarine/protocol/java/packet/play';
import type {
    JavaRecipeDisplay,
    JavaRecipeDisplayEntry,
    JavaSlotDisplay
} from '@jsprismarine/protocol/java/packet/recipeDisplay';
import type { JavaRegistry } from '@jsprismarine/protocol/java/versions/javaRegistry';

import { isLearnableRecipe } from '../../crafting/recipeBook';
import { recipePlacementOf } from '../../crafting/recipePlacement';

/** Every display of the server's recipes, numbered as a Java client names them. */
export interface JavaRecipeDisplays {
    /** Every entry, its id its place in the list. */
    readonly entries: readonly JavaRecipeDisplayEntry[];
    /** The entries of one recipe, by its Java recipe id. */
    entriesOf(recipe: string): readonly JavaRecipeDisplayEntry[];
    /** The recipe a display id names, or undefined for an id past the list. */
    recipeOf(display: number): string | undefined;
    /** What `Update Recipes` carries: the item sets the screens take, and the stonecutter's recipes. */
    readonly updateRecipes: JavaPayload<typeof UpdateRecipes>;
}

const EMPTY: JavaSlotDisplay = { type: 'minecraft:empty' };

/**
 * The slots a recipe shows, in one release's item ids: the release a connection speaks, since a
 * release that adds an item moves the ids after it.
 * @param items - The release's items.
 * @returns The slot builders.
 */
const slotsIn = (items: JavaRegistry) => {
    /** An item the client's registry has, which is every item a slot can name. */
    const isJavaItem = (id: string): boolean => items.idOf(id) !== undefined;

    /**
     * The items an ingredient accepts. Written as the items themselves even for an ingredient
     * written as a tag, so a datapack's tag that the client was never sent still shows.
     */
    const itemsOf = (ingredient: Ingredient): string[] => ingredient.items.filter(isJavaItem);

    /**
     * The slot an ingredient shows: each item it accepts in turn.
     * @javaSource Ingredient.display
     */
    const ingredientDisplay = (ingredient: Ingredient): JavaSlotDisplay => ({
        type: 'minecraft:tag',
        items: itemsOf(ingredient)
    });

    /**
     * The slot an ingredient a recipe may leave out shows: nothing when it is left out.
     * @javaSource Ingredient.optionalIngredientToDisplay
     */
    const optionalDisplay = (ingredient: Ingredient | undefined): JavaSlotDisplay =>
        ingredient === undefined ? EMPTY : ingredientDisplay(ingredient);

    /**
     * A stack of an item, or nothing for an item the client has no id for. The components a
     * result sets, such as a suspicious stew's effects, are left out: the protocol's item codec
     * writes only the components the server's own stacks carry.
     */
    const stackDisplay = (id: string | undefined, count: number): JavaSlotDisplay => {
        const item = id === undefined ? undefined : items.idOf(id);
        return item === undefined ? EMPTY : { type: 'minecraft:item_stack', stack: { item, count } };
    };

    /** The slot a recipe's result shows. */
    const resultDisplay = (result: ItemStackTemplate): JavaSlotDisplay => stackDisplay(result.id, result.count);

    /** The client's item id order, which a property set is written in. */
    const byItemId = (left: string, right: string): number => (items.idOf(left) ?? 0) - (items.idOf(right) ?? 0);

    return { isJavaItem, itemsOf, ingredientDisplay, optionalDisplay, stackDisplay, resultDisplay, byItemId };
};

/** The slot a screen's own block shows, as the station a recipe is made at. */
const station = (item: string): JavaSlotDisplay => ({ type: 'minecraft:item', item });

const CRAFTING_TABLE = station('minecraft:crafting_table');

/** The block each cooking recipe's furnace icon is. */
const FURNACE_ICONS = {
    'minecraft:smelting': 'minecraft:furnace',
    'minecraft:blasting': 'minecraft:blast_furnace',
    'minecraft:smoking': 'minecraft:smoker',
    'minecraft:campfire_cooking': 'minecraft:campfire'
} as const;

/**
 * How a recipe is laid out in the book, one display a way it can be made: a transmute recipe has
 * one for each count of material it takes, and a recipe whose result Java's code works out, such
 * as a firework, has none.
 * @param recipe - The recipe.
 * @param items - The items of the release the connection speaks.
 * @returns The displays.
 * @javaSee Recipe.display
 */
export const javaDisplaysOf = (recipe: Recipe, items: JavaRegistry): readonly JavaRecipeDisplay[] => {
    const { isJavaItem, ingredientDisplay, optionalDisplay, stackDisplay, resultDisplay } = slotsIn(items);
    switch (recipe.type) {
        // @javaSee ShapedRecipe.display
        case 'minecraft:crafting_shaped':
            return [
                {
                    type: 'minecraft:crafting_shaped',
                    width: recipe.pattern.width,
                    height: recipe.pattern.height,
                    ingredients: recipe.pattern.cells.map((cell) => (cell === null ? EMPTY : ingredientDisplay(cell))),
                    result: resultDisplay(recipe.result),
                    craftingStation: CRAFTING_TABLE
                }
            ];
        // @javaSee ShapelessRecipe.display
        case 'minecraft:crafting_shapeless':
            return [
                {
                    type: 'minecraft:crafting_shapeless',
                    ingredients: recipe.ingredients.map(ingredientDisplay),
                    result: resultDisplay(recipe.result),
                    craftingStation: CRAFTING_TABLE
                }
            ];
        // One display for each count of material, its result the input turned into the result's
        // item, or every input item in turn when the result keeps the input's.
        // @javaSee TransmuteRecipe.display
        case 'minecraft:crafting_transmute': {
            const input = ingredientDisplay(recipe.input);
            const material = ingredientDisplay(recipe.material);
            const displays: JavaRecipeDisplay[] = [];
            for (let count = recipe.materialCount.min; count <= recipe.materialCount.max; count++) {
                const size = recipe.addMaterialCountToResult ? count + recipe.result.count : recipe.result.count;
                displays.push({
                    type: 'minecraft:crafting_shapeless',
                    ingredients: [input, ...Array.from({ length: count }, () => material)],
                    result:
                        recipe.result.id === undefined
                            ? {
                                  type: 'minecraft:composite',
                                  contents: recipe.input.items
                                      .filter(isJavaItem)
                                      .map((item) => stackDisplay(item, size))
                              }
                            : stackDisplay(recipe.result.id, size),
                    craftingStation: CRAFTING_TABLE
                });
            }
            return displays;
        }
        // @javaSee DyeRecipe.display
        case 'minecraft:crafting_dye': {
            const dye: JavaSlotDisplay = {
                type: 'minecraft:only_with_component',
                display: ingredientDisplay(recipe.dye),
                component: 'minecraft:dye'
            };
            const target = ingredientDisplay(recipe.target);
            return [
                {
                    type: 'minecraft:crafting_shapeless',
                    ingredients: [target, dye],
                    result: { type: 'minecraft:dyed', dye, target },
                    craftingStation: CRAFTING_TABLE
                }
            ];
        }
        // @javaSee ImbueRecipe.display
        case 'minecraft:crafting_imbue': {
            const material = ingredientDisplay(recipe.material);
            const source: JavaSlotDisplay = {
                type: 'minecraft:with_any_potion',
                display: ingredientDisplay(recipe.source)
            };
            return [
                {
                    type: 'minecraft:crafting_shaped',
                    width: 3,
                    height: 3,
                    ingredients: [
                        material,
                        material,
                        material,
                        material,
                        source,
                        material,
                        material,
                        material,
                        material
                    ],
                    result: { type: 'minecraft:with_any_potion', display: resultDisplay(recipe.result) },
                    craftingStation: CRAFTING_TABLE
                }
            ];
        }
        // @javaSee AbstractCookingRecipe.display
        case 'minecraft:smelting':
        case 'minecraft:blasting':
        case 'minecraft:smoking':
        case 'minecraft:campfire_cooking':
            return [
                {
                    type: 'minecraft:furnace',
                    ingredient: ingredientDisplay(recipe.ingredient),
                    fuel: { type: 'minecraft:any_fuel' },
                    result: resultDisplay(recipe.result),
                    craftingStation: station(FURNACE_ICONS[recipe.type]),
                    duration: recipe.cookingTime,
                    experience: recipe.experience
                }
            ];
        // @javaSee StonecutterRecipe.display
        case 'minecraft:stonecutting':
            return [
                {
                    type: 'minecraft:stonecutter',
                    input: ingredientDisplay(recipe.ingredient),
                    result: resultDisplay(recipe.result),
                    craftingStation: station('minecraft:stonecutter')
                }
            ];
        // @javaSee SmithingTransformRecipe.display
        case 'minecraft:smithing_transform':
            return [
                {
                    type: 'minecraft:smithing',
                    template: optionalDisplay(recipe.template),
                    base: ingredientDisplay(recipe.base),
                    addition: optionalDisplay(recipe.addition),
                    result: resultDisplay(recipe.result),
                    craftingStation: station('minecraft:smithing_table')
                }
            ];
        // @javaSee SmithingTrimRecipe.display
        case 'minecraft:smithing_trim': {
            const base = ingredientDisplay(recipe.base);
            const addition = optionalDisplay(recipe.addition);
            return [
                {
                    type: 'minecraft:smithing',
                    template: optionalDisplay(recipe.template),
                    base,
                    addition,
                    result: { type: 'minecraft:smithing_trim', base, material: addition, pattern: recipe.pattern },
                    craftingStation: station('minecraft:smithing_table')
                }
            ];
        }
        default:
            return [];
    }
};

/**
 * The tab a recipe is listed under, by its category and the screen it is made at.
 * @javaSee CraftingRecipe.recipeBookCategory
 * @javaSee SmeltingRecipe.recipeBookCategory
 * @javaSee BlastingRecipe.recipeBookCategory
 */
const categoryOf = (recipe: Recipe): string => {
    switch (recipe.station) {
        case 'crafting':
            switch (recipe.category) {
                case 'building':
                    return 'minecraft:crafting_building_blocks';
                case 'equipment':
                    return 'minecraft:crafting_equipment';
                case 'redstone':
                    return 'minecraft:crafting_redstone';
                default:
                    return 'minecraft:crafting_misc';
            }
        case 'smelting':
            return recipe.category === 'blocks'
                ? 'minecraft:furnace_blocks'
                : recipe.category === 'food'
                  ? 'minecraft:furnace_food'
                  : 'minecraft:furnace_misc';
        case 'blasting':
            return recipe.category === 'blocks' ? 'minecraft:blast_furnace_blocks' : 'minecraft:blast_furnace_misc';
        case 'smoking':
            return 'minecraft:smoker_food';
        case 'campfire_cooking':
            return 'minecraft:campfire';
        case 'stonecutting':
            return 'minecraft:stonecutter';
        default:
            return 'minecraft:smithing';
    }
};

/** The item set each of a recipe's inputs adds to, by the property set's id. */
const PROPERTY_SETS = [
    'minecraft:smithing_base',
    'minecraft:smithing_template',
    'minecraft:smithing_addition',
    'minecraft:furnace_input',
    'minecraft:blast_furnace_input',
    'minecraft:smoker_input',
    'minecraft:campfire_input',
    'minecraft:brewing_input',
    'minecraft:brewing_reagent'
] as const;

/**
 * The ingredients a recipe adds to each property set.
 * @javaSee RecipeManager.RECIPE_PROPERTY_SETS
 */
const propertyInputsOf = (recipe: Recipe): readonly [(typeof PROPERTY_SETS)[number], Ingredient | undefined][] => {
    switch (recipe.type) {
        case 'minecraft:smithing_transform':
        case 'minecraft:smithing_trim':
            return [
                ['minecraft:smithing_base', recipe.base],
                ['minecraft:smithing_template', recipe.template],
                ['minecraft:smithing_addition', recipe.addition]
            ];
        case 'minecraft:smelting':
            return [['minecraft:furnace_input', recipe.ingredient]];
        case 'minecraft:blasting':
            return [['minecraft:blast_furnace_input', recipe.ingredient]];
        case 'minecraft:smoking':
            return [['minecraft:smoker_input', recipe.ingredient]];
        case 'minecraft:campfire_cooking':
            return [['minecraft:campfire_input', recipe.ingredient]];
        case 'minecraft:brewing':
            return [
                ['minecraft:brewing_input', recipe.input],
                ['minecraft:brewing_reagent', recipe.reagent]
            ];
        default:
            return [];
    }
};

/**
 * The displays of every recipe, numbered in the registry's order, with the property sets and the
 * stonecutter recipes the recipes give.
 * @javaSee RecipeManager.finalizeRecipeLoading
 */
const buildDisplays = (registry: RecipeRegistry, items: JavaRegistry): JavaRecipeDisplays => {
    const { itemsOf, resultDisplay, byItemId } = slotsIn(items);
    const entries: JavaRecipeDisplayEntry[] = [];
    const byRecipe = new Map<string, JavaRecipeDisplayEntry[]>();
    const recipeByDisplay: string[] = [];
    const groups = new Map<string, number>();
    const properties = new Map<string, Set<string>>(PROPERTY_SETS.map((id) => [id, new Set()]));
    const stonecutterRecipes: JavaPayload<typeof UpdateRecipes>['stonecutterRecipes'] = [];

    for (const recipe of registry.recipes) {
        const special = !isLearnableRecipe(recipe);
        const placement = recipePlacementOf(recipe);
        // A recipe the book can never place adds nothing the screens take; it is still listed.
        if (special || placement !== undefined) {
            for (const [set, ingredient] of propertyInputsOf(recipe)) {
                for (const item of ingredient === undefined ? [] : itemsOf(ingredient)) properties.get(set)?.add(item);
            }
            if (recipe.type === 'minecraft:stonecutting') {
                const input = itemsOf(recipe.ingredient);
                // An empty holder set reads back as an empty Ingredient, which the client refuses.
                if (input.length > 0) stonecutterRecipes.push({ input, display: resultDisplay(recipe.result) });
            }
        }

        let group: number | null = null;
        if (recipe.group !== undefined && recipe.group !== '') {
            group = groups.get(recipe.group) ?? groups.size;
            groups.set(recipe.group, group);
        }
        const requirements = special ? null : (placement?.ingredients ?? []).map(itemsOf);
        const own: JavaRecipeDisplayEntry[] = [];
        for (const display of javaDisplaysOf(recipe, items)) {
            const entry: JavaRecipeDisplayEntry = {
                id: entries.length,
                display,
                group,
                category: categoryOf(recipe),
                craftingRequirements: requirements === null ? null : [...requirements]
            };
            entries.push(entry);
            own.push(entry);
            recipeByDisplay.push(recipe.id);
        }
        if (own.length > 0) byRecipe.set(recipe.id, own);
    }

    return {
        entries,
        entriesOf: (recipe) => byRecipe.get(recipe) ?? [],
        recipeOf: (display) => recipeByDisplay[display],
        updateRecipes: {
            propertySets: [...properties].map(([id, members]) => ({ id, items: [...members].sort(byItemId) })),
            stonecutterRecipes
        }
    };
};

/** The displays worked out of each registry, by the release items they name. */
const built = new WeakMap<RecipeRegistry, Map<JavaRegistry, JavaRecipeDisplays>>();

/**
 * The displays of a recipe registry in one release's item ids, worked out once for as long as the
 * registry is held. Every release numbers the displays alike: a recipe has as many whatever its
 * items' ids.
 * @param registry - The server's recipes, which a content reload replaces.
 * @param items - The items of the release the connection speaks.
 */
export const javaRecipeDisplaysOf = (registry: RecipeRegistry, items: JavaRegistry): JavaRecipeDisplays => {
    const byRelease = built.get(registry) ?? new Map<JavaRegistry, JavaRecipeDisplays>();
    built.set(registry, byRelease);
    const held = byRelease.get(items);
    if (held !== undefined) return held;
    const displays = buildDisplays(registry, items);
    byRelease.set(items, displays);
    return displays;
};
