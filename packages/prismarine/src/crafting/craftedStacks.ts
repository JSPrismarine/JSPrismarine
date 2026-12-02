/**
 * The stacks a crafting recipe makes, out of the stacks a player put in.
 *
 * Shared by the editions: Bedrock's `ItemStackRequest` and Java's crafting grid both match the
 * grid against the recipes, which name stacks by their Java identity, and build the result the
 * server keeps from what the recipe made.
 */
import { javaItemToBedrock } from '@jsprismarine/mapping';
import type { Ingredient as JavaIngredient, RecipeItemStack } from '@jsprismarine/recipes';
import { ingredientAccepts } from '@jsprismarine/recipes';

import type { ServerContent } from '../content/ServerContent';
import { splitOff } from '../inventory/stackMoves';
import { Item } from '../item/Item';
import { stackComponentsOf } from '../item/stackComponents';
import { isRecord } from '../utils/isRecord';
import type { Level } from '../world/Level';
import { lockedSavedMap, scaledSavedMap } from '../world/savedMap';
import { javaItemIdOf } from './javaItemId';

/** Resolves a Bedrock stack's name and legacy data back to its Java recipe identity. */
export const javaStackOf = (item: Item): RecipeItemStack | undefined => {
    const id = javaItemIdOf(item.getName(), item.meta);
    if (id === undefined) return undefined;

    const components = Object.fromEntries(item.asPredicateStack().components);
    return {
        id,
        count: item.getAmount(),
        ...(Object.keys(components).length === 0 ? {} : { components })
    };
};

/** The levels of a `minecraft:enchantments` component, which Java wraps in `levels`. */
const enchantmentLevelsOf = (value: unknown): Readonly<Record<string, number>> => {
    if (!isRecord(value)) return {};
    const levels = isRecord(value.levels) ? value.levels : value;
    return Object.fromEntries(
        Object.entries(levels).filter((entry): entry is [string, number] => typeof entry[1] === 'number')
    );
};

/**
 * The stack a built-in or trim recipe makes, which no entry advertises.
 *
 * Most of these copy one of their inputs: a trim its armor piece, a banner duplicate its
 * patterned banner, a cloned map or book its original. Copying that input keeps what the
 * server holds of it and the recipe never reads, such as its name, lore and map, and a recipe
 * with no input of the result's kind, such as a firework rocket, gets a new stack.
 *
 * The result's components then decide the rest, because the recipe computed them from the
 * inputs' own: its enchantments (a repaired tool keeps only its curses), the durability it has
 * spent, and every other component it carries, such as the trim, the firework's explosions or
 * the banner's patterns. One the input had and the result does not is removed.
 */
export const builtInResult = (
    result: RecipeItemStack,
    inputs: readonly (Item | null)[],
    content: ServerContent
): Item | undefined => {
    const source = inputs.find((input) => input !== null && javaStackOf(input)?.id === result.id);
    let made: Item;
    if (source != null) made = splitOff(source, result.count);
    else {
        const mapped = javaItemToBedrock(result.id);
        if (mapped.kind === 'unknown') return undefined;
        made = new Item({
            name: mapped.bedrock.identifier,
            meta: mapped.bedrock.data ?? 0,
            count: result.count,
            content
        });
    }

    const components = result.components ?? {};
    const damage = components['minecraft:damage'];
    if (typeof damage === 'number') made = made.withDurability(made.getMaxDurability() - damage);
    made = made.withEnchantments(enchantmentLevelsOf(components['minecraft:enchantments']));

    const kept = stackComponentsOf(components);
    const changes: Record<string, unknown> = { ...kept };
    for (const id of Object.keys(made.getComponents())) if (!(id in kept)) changes[id] = undefined;
    return made.withComponents(changes);
};

/** Java's `minecraft:map_post_processing`, which marks a crafted map for {@link postProcessedMap}. */
export const MAP_POST_PROCESSING = 'minecraft:map_post_processing';

/**
 * A crafted map after Java's `MapItem.onCraftedPostProcess`: a map extended with paper gets a
 * new id, saved as its old map one step further out, and a map locked with a glass pane gets a
 * new id, saved as a locked copy. Any other stack, and a map whose saved data the level does not
 * have, comes back with the post-processing mark removed.
 *
 * @javaSource MapItem.onCraftedPostProcess
 */
export const postProcessedMap = (item: Item, level: () => Pick<Level, 'getMap' | 'addMap'>): Item => {
    const processing = item.getComponents()[MAP_POST_PROCESSING];
    if (processing === undefined) return item;

    const plain = item.withComponents({ [MAP_POST_PROCESSING]: undefined });
    const id = item.getMapId();
    if ((processing !== 'scale' && processing !== 'lock') || id === undefined) return plain;
    const saved = level().getMap(id);
    if (saved === undefined) return plain;
    return plain.withMapId(level().addMap(processing === 'scale' ? scaledSavedMap(saved) : lockedSavedMap(saved)));
};

/**
 * A transmute's result with what its input held: a dyed shulker box keeps its contents, as
 * Java keeps the input's components and the client its user data.
 */
export const transmuted = (output: Item, input: JavaIngredient, inputs: readonly (Item | null)[]): Item => {
    const source = inputs.find((item) => {
        const stack = item === null ? undefined : javaStackOf(item);
        return stack !== undefined && ingredientAccepts(input, stack);
    });
    if (source == null) return output;

    return output
        .withEnchantments(source.getEnchantments())
        .withDisplay(source.getCustomName(), source.getLore())
        .withContents(source.getContents())
        .withComponents(source.getComponents());
};
