/**
 * What a player's stacks can craft, as Java's recipe book works it out: the items counted by type,
 * and a matching of each ingredient to one item type that holds enough for every craft.
 *
 * Each ingredient takes all its items from one type, so two cells of planks filled for three crafts
 * need three of one kind of planks per cell, never a mix. Finding that assignment is a bipartite
 * matching between ingredients and item types, which Java grows one augmenting path at a time.
 * @javaSee StackedContents.tryPick
 */

/** How many of each item type the player holds, in the order the types were first counted. */
export type StackedItems<T> = Map<T, number>;

/** Counts `count` more of an item type. */
export const accountItem = <T>(contents: StackedItems<T>, item: T, count: number): void => {
    if (count <= 0) return;
    contents.set(item, (contents.get(item) ?? 0) + count);
};

/** Whether an ingredient accepts an item type. */
export type IngredientTest<T> = (item: T) => boolean;

/**
 * One attempt at `amount` crafts: the matching vanilla's `RecipePicker` builds over the item types
 * some ingredient accepts.
 */
class RecipePicker<T> {
    private readonly items: readonly T[];
    private readonly connected: boolean[][];
    private readonly assigned: boolean[][];
    private readonly satisfied: boolean[];
    private readonly visitedItems: boolean[];
    private readonly visitedIngredients: boolean[];

    public constructor(
        private readonly contents: StackedItems<T>,
        private readonly ingredients: readonly IngredientTest<T>[]
    ) {
        this.items = [...contents]
            .filter(([item, count]) => count > 0 && ingredients.some((accepts) => accepts(item)))
            .map(([item]) => item);
        this.connected = this.items.map((item) => ingredients.map((accepts) => accepts(item)));
        this.assigned = this.items.map(() => ingredients.map(() => false));
        this.satisfied = ingredients.map(() => false);
        this.visitedItems = this.items.map(() => false);
        this.visitedIngredients = ingredients.map(() => false);
    }

    /**
     * Whether `amount` crafts can be made, each ingredient drawing them all from one item type.
     * @returns The item type each ingredient was given, in ingredient order, or undefined when
     *   they cannot all be given one.
     * @javaSource StackedContents$RecipePicker.tryPick
     */
    public tryPick(amount: number): readonly T[] | undefined {
        if (amount <= 0) return [];
        let found = 0;
        for (let path = this.tryAssigningNewItem(amount); path !== undefined; path = this.tryAssigningNewItem(amount)) {
            const start = this.items[path[0] ?? 0];
            if (start !== undefined) this.contents.set(start, (this.contents.get(start) ?? 0) - amount);
            const last = path.length - 1;
            this.satisfied[path[last] ?? 0] = true;
            found++;
            for (let at = 0; at < last; at++) {
                const from = path[at] ?? 0;
                const to = path[at + 1] ?? 0;
                // An even place on the path is an item, which takes the next ingredient; an odd
                // place is an ingredient, which gives its item back.
                if (at % 2 === 0) this.assigned[from]![to] = true;
                else this.assigned[to]![from] = false;
            }
        }
        const picked: T[] = [];
        this.visitedItems.fill(false);
        this.visitedIngredients.fill(false);
        this.satisfied.fill(false);
        this.ingredients.forEach((_, ingredient) => {
            const item = this.assigned.findIndex((row) => row[ingredient] === true);
            if (item === -1) return;
            this.assigned[item]![ingredient] = false;
            const type = this.items[item]!;
            this.contents.set(type, (this.contents.get(type) ?? 0) + amount);
            picked.push(type);
        });
        return found === this.ingredients.length ? picked : undefined;
    }

    /** A path from the first item that holds `amount` to an ingredient no item covers yet. */
    private tryAssigningNewItem(amount: number): number[] | undefined {
        this.visitedItems.fill(false);
        this.visitedIngredients.fill(false);
        for (let item = 0; item < this.items.length; item++) {
            if ((this.contents.get(this.items[item]!) ?? 0) < amount) continue;
            const path = this.findNewItemAssignmentPath(item);
            if (path !== undefined) return path;
        }
        return undefined;
    }

    /**
     * Walks item, ingredient, item, ... depth first: from an item to an ingredient it accepts and
     * is not given to, from a covered ingredient back to the item that covers it, until an
     * ingredient nothing covers ends the path.
     * @javaSource StackedContents$RecipePicker.findNewItemAssignmentPath
     */
    private findNewItemAssignmentPath(start: number): number[] | undefined {
        const path = [start];
        this.visitedItems[start] = true;
        while (path.length > 0) {
            const size = path.length;
            const last = path[size - 1]!;
            if ((size - 1) % 2 === 0) {
                const ingredient = this.ingredients.findIndex(
                    (_, at) =>
                        !this.visitedIngredients[at] && this.connected[last]![at] === true && !this.assigned[last]![at]
                );
                if (ingredient !== -1) {
                    this.visitedIngredients[ingredient] = true;
                    path.push(ingredient);
                }
            } else {
                if (!this.satisfied[last]) return path;
                const item = this.items.findIndex(
                    (_, at) => !this.visitedItems[at] && this.assigned[at]![last] === true
                );
                if (item !== -1) {
                    this.visitedItems[item] = true;
                    path.push(item);
                }
            }
            if (path.length === size) path.pop();
        }
        return undefined;
    }
}

/**
 * Whether the contents make `amount` crafts of the ingredients.
 * @returns The item type each ingredient takes, in ingredient order, or undefined when they do not.
 * @javaSee StackedContents.tryPick
 */
export const pickIngredients = <T>(
    contents: StackedItems<T>,
    ingredients: readonly IngredientTest<T>[],
    amount: number
): readonly T[] | undefined => new RecipePicker(contents, ingredients).tryPick(amount);

/**
 * The most an ingredient can take of one type: the largest count among the types it accepts, at
 * most, since each ingredient draws on one type.
 * @javaSource StackedContents.getResultUpperBound
 */
const resultUpperBound = <T>(contents: StackedItems<T>, ingredients: readonly IngredientTest<T>[]): number => {
    let bound = Number.MAX_SAFE_INTEGER;
    for (const accepts of ingredients) {
        let most = 0;
        for (const [item, count] of contents) if (count > most && accepts(item)) most = count;
        bound = Math.min(bound, most);
        if (bound === 0) break;
    }
    return bound;
};

/**
 * The most crafts the contents make, by halving between none and the upper bound.
 * @returns How many, and the item type each ingredient takes for that many.
 * @javaSource StackedContents$RecipePicker.tryPickAll
 */
export const biggestCraftableStack = <T>(
    contents: StackedItems<T>,
    ingredients: readonly IngredientTest<T>[]
): { readonly crafts: number; readonly picked: readonly T[] } => {
    const picker = new RecipePicker(contents, ingredients);
    let low = 0;
    let high = resultUpperBound(contents, ingredients) + 1;
    for (;;) {
        const middle = Math.floor((low + high) / 2);
        if (picker.tryPick(middle) !== undefined) {
            if (high - low <= 1) return { crafts: middle, picked: middle > 0 ? (picker.tryPick(middle) ?? []) : [] };
            low = middle;
        } else high = middle;
    }
};
