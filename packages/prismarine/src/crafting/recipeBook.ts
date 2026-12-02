/**
 * Which recipes each player has unlocked, and what unlocking one does.
 *
 * Java keeps a recipe book per player, `ServerRecipeBook`, and a recipe gets into it two ways:
 * `/recipe give`, and the `rewards.recipes` of an advancement, which is how vanilla's 1739
 * `recipes/` advancements unlock a recipe once the player holds one of its ingredients. The book
 * is saved in the player record and sent whole at join, and each change after that is sent as a
 * delta. Every unlock also raises the `recipe_unlocked` trigger, which is what completes the
 * `recipes/` advancement of a recipe a command unlocked.
 *
 * The book also keeps what the player's client shows of it: each screen's book open or closed and
 * filtered or not, and the recipes unlocked since the player last looked at them, which the client
 * highlights. Java saves both beside the recipes, and so does the player record.
 *
 * The store is keyed by the player's key, like the advancement progress in
 * `advancement/progress.ts`, and lives from the load at join to the forget at leave. The session
 * hands its presenter over at the load, so a reward that only knows the player's key still
 * reaches its client.
 */
import type { Recipe, RecipeBook as RecipeRegistry } from '@jsprismarine/recipes';
import { SPECIAL_RECIPE_TYPES } from '@jsprismarine/recipes';

import { advancementsOf } from '../advancement/progress';
import { raiseAdvancement } from '../advancement/raise';
import { advancementSubject } from '../advancement/subject';
import type { AdvancementSubjectPlayer } from '../advancement/subject';
import type { RecipeBook as RecipeBookName } from '../input/Intent';
import type { KeyedPlayer, PlayerKeySource } from '../keyedPlayer';
import { playerKeyFrom } from '../keyedPlayer';
import type { RecipeBookSetting, RecipeBookSettings, SessionPresenter } from '../player/presenter/SessionPresenter';
import { isRecord } from '../utils/isRecord';

/** Where a player's book changes are shown. */
export type RecipeBookPresenter = Pick<SessionPresenter, 'showRecipeBook'>;

interface Book {
    /** Java recipe ids, in the order they were unlocked. */
    readonly recipes: Set<string>;
    /** The unlocked recipes the player has not looked at yet. */
    readonly highlighted: Set<string>;
    /** Each screen's book, as the player last left it. */
    settings: RecipeBookSettings;
    readonly presenter: RecipeBookPresenter | undefined;
    /** The server's recipes, which a change names to the client; absent for a book filed under a bare key. */
    readonly registry: (() => RecipeRegistry) | undefined;
}

/** A book closed and showing every recipe, which is how a new player's screens open it. */
const CLOSED: RecipeBookSetting = { open: false, filtering: false };

/** Each book's settings, by what one book's are. */
const settingsBy = (of: (book: RecipeBookName) => RecipeBookSetting): RecipeBookSettings => ({
    crafting: of('crafting'),
    furnace: of('furnace'),
    blastFurnace: of('blastFurnace'),
    smoker: of('smoker')
});

/** Every book closed and unfiltered. */
export const DEFAULT_RECIPE_BOOK_SETTINGS: RecipeBookSettings = settingsBy(() => CLOSED);

/** Whether every book is closed and unfiltered, as a new player's are. */
export const isDefaultRecipeBookSettings = (settings: RecipeBookSettings): boolean =>
    Object.values(settings).every(({ open, filtering }) => !open && !filtering);

const books = new Map<string, Book>();

/** Where the server's recipes are read from, for a player that names its server. */
const registryOf = (player: PlayerKeySource): (() => RecipeRegistry) | undefined =>
    typeof player === 'string' ? undefined : () => player.server.getContent().recipes;

const bookOf = (player: PlayerKeySource): Book => {
    const key = playerKeyFrom(player);
    const held = books.get(key);
    if (held !== undefined) return held;

    const created: Book = {
        recipes: new Set(),
        highlighted: new Set(),
        settings: DEFAULT_RECIPE_BOOK_SETTINGS,
        presenter: undefined,
        registry: registryOf(player)
    };
    books.set(key, created);
    return created;
};

/** The server's recipes a change carries, when the book knows its server. */
const registryField = (book: Book): { readonly registry?: RecipeRegistry } => {
    const registry = book.registry?.();
    return registry === undefined ? {} : { registry };
};

const SPECIAL_TYPES: ReadonlySet<string> = new Set<string>([
    ...SPECIAL_RECIPE_TYPES,
    'minecraft:crafting_decorated_pot',
    'minecraft:brewing'
]);

/**
 * Whether a recipe can be in the book. Java leaves out the recipes whose result its code works
 * out rather than the recipe file: the `crafting_special_` serializers and the decorated pot,
 * which extend `CustomRecipe`, and the brewing recipes.
 * @javaSee Recipe.isSpecial
 * @javaSee CustomRecipe.isSpecial
 * @javaSee BrewingRecipe.isSpecial
 */
export const isLearnableRecipe = (recipe: Pick<Recipe, 'type'>): boolean => !SPECIAL_TYPES.has(recipe.type);

/** The recipes one player has unlocked, in the order they were unlocked. */
export const recipeBookOf = (player: PlayerKeySource): readonly string[] => [
    ...(books.get(playerKeyFrom(player))?.recipes ?? [])
];

/** Whether a player has unlocked a recipe. */
export const hasRecipe = (player: PlayerKeySource, recipe: string): boolean =>
    books.get(playerKeyFrom(player))?.recipes.has(recipe) ?? false;

/** The unlocked recipes a player has not looked at yet, in the order they were unlocked. */
export const recipeBookHighlightOf = (player: PlayerKeySource): readonly string[] => [
    ...(books.get(playerKeyFrom(player))?.highlighted ?? [])
];

/** Each screen's book as a player last left it. */
export const recipeBookSettingsOf = (player: PlayerKeySource): RecipeBookSettings =>
    books.get(playerKeyFrom(player))?.settings ?? DEFAULT_RECIPE_BOOK_SETTINGS;

/** The strings of a stored list, or undefined for anything that is not a list. */
const storedStrings = (stored: unknown): string[] | undefined =>
    Array.isArray(stored) ? stored.filter((entry): entry is string => typeof entry === 'string') : undefined;

/**
 * The settings a record stored, each book that has none closed and unfiltered.
 * @param stored - The record's `recipeBookSettings`, which a hand edit may have left in any shape.
 */
export const storedRecipeBookSettings = (stored: unknown): RecipeBookSettings => {
    if (!isRecord(stored)) return DEFAULT_RECIPE_BOOK_SETTINGS;
    const settingOf = (value: unknown): RecipeBookSetting =>
        isRecord(value) ? { open: value.open === true, filtering: value.filtering === true } : CLOSED;
    return settingsBy((book) => settingOf(stored[book]));
};

/** What a record keeps of a book beside its recipes. */
export interface StoredRecipeBookState {
    /** The record's `recipeBookSettings`. */
    readonly settings?: unknown;
    /** The record's `recipeBookHighlight`. */
    readonly highlighted?: unknown;
}

/**
 * Replaces a player's book with what was stored, and names where its changes are shown.
 *
 * @param stored - The record's `recipeBook`, or undefined for a record that has none.
 * @param presenter - The player's client.
 * @param fallback - The recipes of a record written before the book was saved, which are the
 *   ones its completed advancements reward.
 * @param state - The settings and highlighted recipes the record kept; a record without them has
 *   every book closed and nothing highlighted.
 */
export const loadRecipeBook = (
    player: PlayerKeySource,
    stored: unknown,
    presenter: RecipeBookPresenter | undefined,
    fallback: () => readonly string[] = () => [],
    state: StoredRecipeBookState = {}
): void => {
    const recipes = new Set(storedStrings(stored) ?? fallback());
    const highlighted = new Set((storedStrings(state.highlighted) ?? []).filter((recipe) => recipes.has(recipe)));
    books.set(playerKeyFrom(player), {
        recipes,
        highlighted,
        settings: storedRecipeBookSettings(state.settings),
        presenter,
        registry: registryOf(player)
    });
};

/** Lets go of a player's book once it is saved. */
export const forgetRecipeBook = (player: PlayerKeySource): void => {
    books.delete(playerKeyFrom(player));
};

/**
 * Sends the client the whole book, with its settings and the recipes it highlights, which it
 * starts from at join.
 * @javaSee ServerRecipeBook.sendInitialRecipeBook
 */
export const showRecipeBook = (player: PlayerKeySource): Promise<void> => {
    const book = bookOf(player);
    return (
        book.presenter?.showRecipeBook({
            kind: 'initial',
            recipes: [...book.recipes],
            settings: book.settings,
            highlighted: [...book.highlighted],
            ...registryField(book)
        }) ?? Promise.resolve()
    );
};

/**
 * Keeps a book's settings as the player left them.
 * @param open - Whether the book is open beside its screen, or null to keep what it was.
 * @param filtering - Whether it lists only the recipes the player can make.
 * @javaSee RecipeBook.setBookSetting
 */
export const setRecipeBookSetting = (
    player: PlayerKeySource,
    name: RecipeBookName,
    open: boolean | null,
    filtering: boolean
): void => {
    const book = bookOf(player);
    book.settings = { ...book.settings, [name]: { open: open ?? book.settings[name].open, filtering } };
};

/**
 * Stops highlighting a recipe the player looked at.
 * @returns Whether the recipe was highlighted.
 * @javaSee ServerRecipeBook.removeHighlight
 */
export const seeRecipe = (player: PlayerKeySource, recipe: string): boolean =>
    bookOf(player).highlighted.delete(recipe);

/**
 * Unlocks recipes for a player: adds the ones the book lacks, shows them to the client, and raises
 * `recipe_unlocked` for each.
 *
 * @param player - The player, as the advancement triggers read it.
 * @param recipes - The recipes to unlock. The caller leaves out the ones
 *   {@link isLearnableRecipe} refuses.
 * @returns The recipes that were not unlocked before.
 * @javaSee ServerRecipeBook.addRecipes
 */
export const unlockRecipes = (player: AdvancementSubjectPlayer, recipes: readonly string[]): readonly string[] => {
    const book = bookOf(player.keyed());
    const added = recipes.filter((id) => !book.recipes.has(id));
    if (added.length === 0) return added;

    for (const id of added) {
        book.recipes.add(id);
        book.highlighted.add(id);
    }
    void book.presenter?.showRecipeBook({ kind: 'unlocked', recipes: added, ...registryField(book) });

    const keyed = player.keyed();
    if (keyed.server.getContent().advancements.listensFor('recipe_unlocked')) {
        const subject = advancementSubject(player);
        for (const recipe of added) raiseAdvancement(player, 'recipe_unlocked', { player: subject, recipe });
    }
    return added;
};

/**
 * Locks recipes for a player and shows the client the ones it lost.
 *
 * @returns The recipes that were unlocked and now are not.
 * @javaSee ServerRecipeBook.removeRecipes
 */
export const lockRecipes = (player: PlayerKeySource, recipes: readonly string[]): readonly string[] => {
    const book = bookOf(player);
    const removed = recipes.filter((id) => book.recipes.delete(id));
    for (const id of removed) book.highlighted.delete(id);
    if (removed.length > 0)
        void book.presenter?.showRecipeBook({ kind: 'locked', recipes: removed, ...registryField(book) });
    return removed;
};

/**
 * The recipes a player's completed advancements reward, which is what a record written before the
 * book was saved starts from: those players earned the rewards while nothing paid them. Read after
 * the player's advancement progress is loaded.
 */
export const rewardedRecipesOf = (keyed: KeyedPlayer): readonly string[] => {
    const content = keyed.server.getContent();
    const progress = advancementsOf(keyed);
    return Object.keys(progress.toJSON()).flatMap((id) => {
        const advancement = content.advancements.get(id);
        if (advancement === undefined || !progress.isDone(advancement)) return [];
        return advancement.rewards.recipes.filter((recipe) => {
            const known = content.recipes.get(recipe);
            return known !== undefined && isLearnableRecipe(known);
        });
    });
};
