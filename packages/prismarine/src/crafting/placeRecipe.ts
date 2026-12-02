/**
 * Filling an open window's grid from the player's inventory, as a click on a recipe in Java's
 * recipe book does: one craft's ingredients, a craft more when the grid already holds the recipe,
 * or with a shift-click as many crafts as the inventory holds and a stack takes.
 *
 * When the inventory cannot make even one craft the grid is emptied, and the caller shows the
 * recipe as a ghost in it instead.
 * @javaSee ServerPlaceRecipe.tryPlaceRecipe
 */
import { ingredientAccepts } from '@jsprismarine/recipes';

import type { Item } from '../item/Item';
import { sameItem } from '../inventory/stackMoves';
import { javaItemIdOf } from './javaItemId';
import type { RecipePlacement } from './recipePlacement';
import type { IngredientTest, StackedItems } from './stackedContents';
import { accountItem, biggestCraftableStack, pickIngredients } from './stackedContents';

/** One slot of the open window the placing reads and writes. */
export interface PlacementSlot {
    get(): Item | null;
    set(item: Item | null): void;
}

/** The window a recipe is placed in: a crafting grid, or a furnace's input. */
export interface PlacementMenu {
    readonly width: number;
    readonly height: number;
    /** The grid's slots, row by row. */
    readonly inputs: readonly PlacementSlot[];
    /** What a placing empties back into the inventory first: the grid, and a furnace's result. */
    readonly cleared: readonly PlacementSlot[];
    /** The stacks the window holds that count toward what the player can craft. */
    counted(): readonly Item[];
    /** Whether the grid already holds this recipe, which a click then adds a craft to. */
    recipeMatches(): boolean;
}

/** The player's 36 inventory and hotbar slots, which the ingredients come from. */
export interface PlacementInventory {
    readonly size: number;
    get(slot: number): Item | null;
    set(slot: number, item: Item | null): void;
    /** Puts a stack back into the inventory, and drops what does not fit. */
    putBack(item: Item): void;
}

/** What a placing did: filled the grid, left it as it was, or emptied it for a ghost of the recipe. */
export type PlacementOutcome = 'placed' | 'unchanged' | 'ghost';

/** A stack's Java item id, which the book counts items by. */
const javaIdOf = (item: Item): string | undefined => javaItemIdOf(item.getName(), item.meta);

/**
 * Whether a stack can go into a recipe: one that is worn, enchanted or named stays where it is.
 * @javaSource Inventory.isUsableForCrafting
 */
export const isUsableForCrafting = (item: Item): boolean =>
    !(item.getMaxDurability() > 0 && item.getDurability() < item.getMaxDurability()) &&
    item.getEnchantments().size === 0 &&
    item.getCustomName() === undefined;

/** The stacks of the inventory and the window, counted by Java item id. */
const stackedContentsOf = (inventory: PlacementInventory, menu: PlacementMenu): StackedItems<string> => {
    const contents: StackedItems<string> = new Map();
    const account = (item: Item | null): void => {
        if (item === null) return;
        const id = javaIdOf(item);
        if (id !== undefined) accountItem(contents, id, Math.min(item.getMaxAmount(), item.getAmount()));
    };
    for (let slot = 0; slot < inventory.size; slot++) {
        const item = inventory.get(slot);
        if (item !== null && isUsableForCrafting(item)) account(item);
    }
    for (const item of menu.counted()) account(item);
    return contents;
};

/**
 * Whether the grid's stacks would all fit back in the inventory, as a placing puts them: each
 * onto a stack of its kind with room, or into a free slot.
 * @javaSource ServerPlaceRecipe.testClearGrid
 */
const gridFitsBack = (inventory: PlacementInventory, menu: PlacementMenu): boolean => {
    let free = 0;
    for (let slot = 0; slot < inventory.size; slot++) if (inventory.get(slot) === null) free++;
    const roomFor = (item: Item): boolean => {
        for (let slot = 0; slot < inventory.size; slot++) {
            const held = inventory.get(slot);
            if (
                held !== null &&
                sameItem(held, item) &&
                held.getMaxAmount() > 1 &&
                held.getAmount() < held.getMaxAmount()
            )
                return true;
        }
        return false;
    };
    const needSlots: { item: Item; count: number }[] = [];
    for (const input of menu.inputs) {
        const item = input.get();
        if (item === null || roomFor(item)) continue;
        if (needSlots.length > free) return false;
        let count = item.getAmount();
        const shared = needSlots.find(
            (kept) =>
                sameItem(kept.item, item) &&
                kept.count !== kept.item.getMaxAmount() &&
                kept.count + count <= kept.item.getMaxAmount()
        );
        if (shared !== undefined) {
            shared.count += count;
            count = 0;
        }
        if (count === 0) continue;
        if (needSlots.length >= free) return false;
        needSlots.push({ item, count });
    }
    return true;
};

/**
 * Empties the window's grid, and a furnace's result, back into the inventory.
 * @javaSource ServerPlaceRecipe.clearGrid
 */
const clearGrid = (inventory: PlacementInventory, menu: PlacementMenu): void => {
    for (const slot of menu.cleared) {
        const item = slot.get();
        if (item === null) continue;
        inventory.putBack(item);
        slot.set(null);
    }
};

/**
 * How many crafts to place: all the inventory makes with a shift-click, one more than the grid
 * holds when it already holds the recipe, or else one.
 * @javaSource ServerPlaceRecipe.calculateAmountToCraft
 */
const amountToCraft = (menu: PlacementMenu, biggest: number, matches: boolean, useMaxItems: boolean): number => {
    if (useMaxItems) return biggest;
    if (!matches) return 1;
    let least = Number.MAX_SAFE_INTEGER;
    for (const input of menu.inputs) {
        const item = input.get();
        if (item !== null && least > item.getAmount()) least = item.getAmount();
    }
    return least === Number.MAX_SAFE_INTEGER ? least : least + 1;
};

/**
 * Moves up to `count` of an item type from the first inventory slot that holds it into a grid
 * slot, onto what the slot already holds.
 * @returns How many are still to move, or -1 when no slot holds the item.
 * @javaSource ServerPlaceRecipe.moveItemToGrid
 * @javaSource Inventory.findSlotMatchingCraftingIngredient
 */
const moveItemToGrid = (inventory: PlacementInventory, slot: PlacementSlot, id: string, count: number): number => {
    const inGrid = slot.get();
    let from = -1;
    for (let at = 0; at < inventory.size && from === -1; at++) {
        const held = inventory.get(at);
        if (
            held !== null &&
            javaIdOf(held) === id &&
            isUsableForCrafting(held) &&
            (inGrid === null || sameItem(inGrid, held))
        )
            from = at;
    }
    if (from === -1) return -1;
    const held = inventory.get(from)!;
    const taken = Math.min(count, held.getAmount());
    inventory.set(from, taken < held.getAmount() ? held.withCount(held.getAmount() - taken) : null);
    slot.set(inGrid === null ? held.withCount(taken) : inGrid.withCount(inGrid.getAmount() + taken));
    return count - taken;
};

/**
 * Walks the grid row by row and hands each cell the recipe's layout reaches its entry, the layout
 * centered when it is less than half the grid's size.
 * @javaSource PlaceRecipeHelper.placeRecipe(IIIILjava/lang/Iterable;Lnet/minecraft/recipebook/PlaceRecipeHelper$Output;)V
 */
export const placeInGrid = <T>(
    gridWidth: number,
    gridHeight: number,
    recipeWidth: number,
    recipeHeight: number,
    entries: readonly T[],
    place: (entry: T, gridIndex: number) => void
): void => {
    let next = 0;
    let gridIndex = 0;
    for (let y = 0; y < gridHeight; y++) {
        const startY = Math.floor(gridHeight / 2 - recipeHeight / 2);
        if (recipeHeight < gridHeight / 2 && startY > y) {
            gridIndex += gridWidth;
            y++;
        }
        for (let x = 0; x < gridWidth; x++) {
            if (next >= entries.length) return;
            const centered = recipeWidth < gridWidth / 2;
            const startX = Math.floor(gridWidth / 2 - recipeWidth / 2);
            const end = centered ? startX + recipeWidth : recipeWidth;
            const inside = centered ? startX <= x && x < startX + recipeWidth : x < recipeWidth;
            if (inside) {
                place(entries[next]!, gridIndex);
                next++;
            } else if (end === x) {
                gridIndex += gridWidth - x;
                break;
            }
            gridIndex++;
        }
    }
};

/**
 * Places a recipe in the window's grid from the inventory.
 *
 * A grid whose stacks would not fit back in the inventory is left alone, unless the player is in
 * creative, whose overflow drops. Otherwise the grid is emptied into the inventory and filled
 * again, each ingredient from one item type, or left empty for a ghost when the inventory holds
 * too little for one craft.
 * @param menu - The window.
 * @param inventory - The player's inventory and hotbar.
 * @param placement - The recipe's ingredients and layout.
 * @param useMaxItems - A shift-click: as many crafts as the inventory makes.
 * @param creative - Whether the grid's stacks may drop when the inventory has no room for them.
 * @returns What the placing did.
 * @javaSource ServerPlaceRecipe.placeRecipe(Lnet/minecraft/recipebook/ServerPlaceRecipe$CraftingMenuAccess;IILjava/util/List;Ljava/util/List;Lnet/minecraft/world/entity/player/Inventory;Lnet/minecraft/world/item/crafting/RecipeHolder;ZZ)Lnet/minecraft/world/inventory/RecipeBookMenu$PostPlaceAction;
 * @javaSource ServerPlaceRecipe.tryPlaceRecipe
 * @javaSource ServerPlaceRecipe.placeRecipe(Lnet/minecraft/world/item/crafting/RecipeHolder;Lnet/minecraft/world/entity/player/StackedItemContents;)V
 */
export const placeRecipe = (
    menu: PlacementMenu,
    inventory: PlacementInventory,
    placement: RecipePlacement,
    useMaxItems: boolean,
    creative: boolean
): PlacementOutcome => {
    if (!creative && !gridFitsBack(inventory, menu)) return 'unchanged';
    const contents = stackedContentsOf(inventory, menu);
    const ingredients: IngredientTest<string>[] = placement.ingredients.map(
        (ingredient) => (id) => ingredientAccepts(ingredient, { id, count: 1 })
    );
    if (pickIngredients(contents, ingredients, 1) === undefined) {
        clearGrid(inventory, menu);
        return 'ghost';
    }

    const matches = menu.recipeMatches();
    const { crafts: biggest } = biggestCraftableStack(contents, ingredients);
    if (matches) {
        for (const input of menu.inputs) {
            const item = input.get();
            // The grid already holds as many crafts as a stack, or the inventory, allows.
            if (item !== null && Math.min(biggest, item.getMaxAmount()) < item.getAmount() + 1) return 'unchanged';
        }
    }
    const amount = amountToCraft(menu, biggest, matches, useMaxItems);
    let picked = pickIngredients(contents, ingredients, amount);
    if (picked === undefined) return 'unchanged';
    // No more crafts than the smallest stack of a picked item holds.
    // @javaSee ServerPlaceRecipe.clampToMaxStackSize
    const maxOf = new Map<string, number>();
    for (let slot = 0; slot < inventory.size; slot++) {
        const item = inventory.get(slot);
        const id = item === null ? undefined : javaIdOf(item);
        if (item !== null && id !== undefined) maxOf.set(id, item.getMaxAmount());
    }
    for (const item of menu.counted()) {
        const id = javaIdOf(item);
        if (id !== undefined && !maxOf.has(id)) maxOf.set(id, item.getMaxAmount());
    }
    const clamped = picked.reduce((least, id) => Math.min(least, maxOf.get(id) ?? 1), amount);
    if (clamped !== amount) {
        picked = pickIngredients(contents, ingredients, clamped);
        if (picked === undefined) return 'unchanged';
    }
    const chosen = picked;

    clearGrid(inventory, menu);
    const { width, height } = placement.shape ?? menu;
    placeInGrid(menu.width, menu.height, width, height, placement.slotsToIngredient, (ingredient, gridIndex) => {
        const id = chosen[ingredient];
        const slot = menu.inputs[gridIndex];
        if (ingredient === -1 || id === undefined || slot === undefined) return;
        let remaining = clamped;
        while (remaining > 0) {
            remaining = moveItemToGrid(inventory, slot, id, remaining);
            if (remaining === -1) return;
        }
    });
    return 'placed';
};
