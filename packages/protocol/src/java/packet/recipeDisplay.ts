/**
 * How a Java Edition client is shown recipes: the slots a recipe book entry draws, the layout of the
 * whole recipe, and the entry the book lists it as. The server works each out from the recipe, and
 * the client draws it without knowing the recipe itself.
 */
import { ProtocolWireErrors } from '@jsprismarine/errors/protocol/wire';

import type { WireType } from '../../wire/fieldTypes';
import { custom, list, optional } from '../../wire/fieldTypes';
import {
    DATA_COMPONENT_TYPES,
    ITEMS,
    RECIPE_BOOK_CATEGORIES,
    RECIPE_DISPLAYS,
    SLOT_DISPLAYS
} from '../versions/newest';
import { float, optionalVarInt, varInt } from '../wire/javaTypes';
import { holderSet } from './itemBehavior';
import type { JavaHolderSet } from './itemBehavior';
import { configuredRegistry, itemStackTemplate } from './itemStack';
import type { JavaItemStack } from './itemStack';
import { entryIn, idIn, registryEntry } from './registryCodecs';

/** An item by its id in the release's item registry, as `Holder<Item>` writes it. */
export const javaItem = registryEntry(ITEMS, 'minecraft:item');

/** A set of items: a tag, or the items themselves. */
export const itemSet = holderSet(ITEMS, 'minecraft:item');

/**
 * What one slot of a recipe display shows. Most slots cycle through a set of items; the rest show
 * a stack, a fuel, or a preview the client works out, such as an armor piece with a trim.
 */
export type JavaSlotDisplay =
    | { readonly type: 'minecraft:empty' }
    | { readonly type: 'minecraft:any_fuel' }
    /** The display, with each stack given a random potion. */
    | { readonly type: 'minecraft:with_any_potion'; readonly display: JavaSlotDisplay }
    /** The display, keeping only the stacks that have the component. */
    | { readonly type: 'minecraft:only_with_component'; readonly display: JavaSlotDisplay; readonly component: string }
    | { readonly type: 'minecraft:item'; readonly item: string }
    | { readonly type: 'minecraft:item_stack'; readonly stack: JavaItemStack }
    /** Each item of a set, which vanilla writes for every ingredient. */
    | { readonly type: 'minecraft:tag'; readonly items: JavaHolderSet }
    /** The target dyed with the dye. */
    | { readonly type: 'minecraft:dyed'; readonly dye: JavaSlotDisplay; readonly target: JavaSlotDisplay }
    /** The base with a trim of the pattern in the material. */
    | {
          readonly type: 'minecraft:smithing_trim';
          readonly base: JavaSlotDisplay;
          readonly material: JavaSlotDisplay;
          readonly pattern: string;
      }
    /** The input, which leaves the remainder behind once crafted. */
    | {
          readonly type: 'minecraft:with_remainder';
          readonly input: JavaSlotDisplay;
          readonly remainder: JavaSlotDisplay;
      }
    | { readonly type: 'minecraft:composite'; readonly contents: readonly JavaSlotDisplay[] };

/** The trim patterns, which the configuration phase sent and a trim preview names by index. */
const TRIM_PATTERNS = configuredRegistry('minecraft:trim_pattern');

/**
 * `Holder<TrimPattern>`: a pattern the client was sent in configuration, by its index plus one.
 * Zero, a pattern written out in full, is not one this server reads.
 * @javaSource TrimPattern.STREAM_CODEC
 */
const trimPattern = custom<string>(
    'Holder<TrimPattern>',
    (s, pattern) => {
        const id = TRIM_PATTERNS.indexOf(pattern);
        if (id === -1)
            throw new ProtocolWireErrors.JavaRegistryEntryUnknown({
                registry: 'minecraft:trim_pattern',
                entry: pattern
            });
        varInt.write(s, id + 1);
    },
    (s) => {
        const id = varInt.read(s);
        if (id === 0) throw new ProtocolWireErrors.JavaRegistryEntryHasData();
        const pattern = TRIM_PATTERNS[id - 1];
        if (pattern === undefined)
            throw new ProtocolWireErrors.JavaRegistryEntryUnknown({
                registry: 'minecraft:trim_pattern',
                entry: `#${id}`
            });
        return pattern;
    }
);

const dataComponentType = registryEntry(DATA_COMPONENT_TYPES, 'minecraft:data_component_type');

/** A slot display type's network id. */
const slotDisplayType = (type: JavaSlotDisplay['type']): number => idIn(SLOT_DISPLAYS, 'minecraft:slot_display', type);

/**
 * `SlotDisplay`: the type's id in the `minecraft:slot_display` registry, then the type's fields.
 * @javaSource SlotDisplay.STREAM_CODEC
 */
export const slotDisplay: WireType<JavaSlotDisplay> = custom<JavaSlotDisplay>(
    'Slot Display',
    (s, display) => {
        varInt.write(s, slotDisplayType(display.type));
        switch (display.type) {
            case 'minecraft:empty':
            case 'minecraft:any_fuel':
                return;
            case 'minecraft:with_any_potion':
                slotDisplay.write(s, display.display);
                return;
            case 'minecraft:only_with_component':
                slotDisplay.write(s, display.display);
                dataComponentType.write(s, display.component);
                return;
            case 'minecraft:item':
                javaItem.write(s, display.item);
                return;
            case 'minecraft:item_stack':
                itemStackTemplate.write(s, display.stack);
                return;
            case 'minecraft:tag':
                itemSet.write(s, display.items);
                return;
            case 'minecraft:dyed':
                slotDisplay.write(s, display.dye);
                slotDisplay.write(s, display.target);
                return;
            case 'minecraft:smithing_trim':
                slotDisplay.write(s, display.base);
                slotDisplay.write(s, display.material);
                trimPattern.write(s, display.pattern);
                return;
            case 'minecraft:with_remainder':
                slotDisplay.write(s, display.input);
                slotDisplay.write(s, display.remainder);
                return;
            case 'minecraft:composite':
                slotDisplays.write(s, [...display.contents]);
                return;
        }
    },
    (s): JavaSlotDisplay => {
        const type = entryIn(SLOT_DISPLAYS, 'minecraft:slot_display', varInt.read(s));
        switch (type) {
            case 'minecraft:empty':
            case 'minecraft:any_fuel':
                return { type };
            case 'minecraft:with_any_potion':
                return { type, display: slotDisplay.read(s) };
            case 'minecraft:only_with_component':
                return { type, display: slotDisplay.read(s), component: dataComponentType.read(s) };
            case 'minecraft:item':
                return { type, item: javaItem.read(s) };
            case 'minecraft:item_stack':
                return { type, stack: itemStackTemplate.read(s) };
            case 'minecraft:tag':
                return { type, items: itemSet.read(s) };
            case 'minecraft:dyed':
                return { type, dye: slotDisplay.read(s), target: slotDisplay.read(s) };
            case 'minecraft:smithing_trim':
                return { type, base: slotDisplay.read(s), material: slotDisplay.read(s), pattern: trimPattern.read(s) };
            case 'minecraft:with_remainder':
                return { type, input: slotDisplay.read(s), remainder: slotDisplay.read(s) };
            case 'minecraft:composite':
                return { type, contents: slotDisplays.read(s) };
            default:
                throw new ProtocolWireErrors.JavaRegistryEntryUnknown({
                    registry: 'minecraft:slot_display',
                    entry: type
                });
        }
    }
);

const slotDisplays = list(slotDisplay);

/** How a recipe book entry lays a recipe out, by the screen it is made at. */
export type JavaRecipeDisplay =
    | {
          readonly type: 'minecraft:crafting_shapeless';
          readonly ingredients: readonly JavaSlotDisplay[];
          readonly result: JavaSlotDisplay;
          readonly craftingStation: JavaSlotDisplay;
      }
    | {
          readonly type: 'minecraft:crafting_shaped';
          readonly width: number;
          readonly height: number;
          /** `width * height` cells, row by row, with `minecraft:empty` for a gap. */
          readonly ingredients: readonly JavaSlotDisplay[];
          readonly result: JavaSlotDisplay;
          readonly craftingStation: JavaSlotDisplay;
      }
    | {
          readonly type: 'minecraft:furnace';
          readonly ingredient: JavaSlotDisplay;
          readonly fuel: JavaSlotDisplay;
          readonly result: JavaSlotDisplay;
          readonly craftingStation: JavaSlotDisplay;
          /** How many ticks the cook takes. */
          readonly duration: number;
          readonly experience: number;
      }
    | {
          readonly type: 'minecraft:stonecutter';
          readonly input: JavaSlotDisplay;
          readonly result: JavaSlotDisplay;
          readonly craftingStation: JavaSlotDisplay;
      }
    | {
          readonly type: 'minecraft:smithing';
          readonly template: JavaSlotDisplay;
          readonly base: JavaSlotDisplay;
          readonly addition: JavaSlotDisplay;
          readonly result: JavaSlotDisplay;
          readonly craftingStation: JavaSlotDisplay;
      };

/**
 * `RecipeDisplay`: the type's id in the `minecraft:recipe_display` registry, then the type's fields.
 * @javaSource RecipeDisplay.STREAM_CODEC
 */
export const recipeDisplay: WireType<JavaRecipeDisplay> = custom<JavaRecipeDisplay>(
    'Recipe Display',
    (s, display) => {
        varInt.write(s, idIn(RECIPE_DISPLAYS, 'minecraft:recipe_display', display.type));
        switch (display.type) {
            case 'minecraft:crafting_shapeless':
                slotDisplays.write(s, [...display.ingredients]);
                break;
            case 'minecraft:crafting_shaped':
                varInt.write(s, display.width);
                varInt.write(s, display.height);
                slotDisplays.write(s, [...display.ingredients]);
                break;
            case 'minecraft:furnace':
                slotDisplay.write(s, display.ingredient);
                slotDisplay.write(s, display.fuel);
                break;
            case 'minecraft:stonecutter':
                slotDisplay.write(s, display.input);
                break;
            case 'minecraft:smithing':
                slotDisplay.write(s, display.template);
                slotDisplay.write(s, display.base);
                slotDisplay.write(s, display.addition);
                break;
        }
        slotDisplay.write(s, display.result);
        slotDisplay.write(s, display.craftingStation);
        if (display.type === 'minecraft:furnace') {
            varInt.write(s, display.duration);
            float.write(s, display.experience);
        }
    },
    (s): JavaRecipeDisplay => {
        const type = entryIn(RECIPE_DISPLAYS, 'minecraft:recipe_display', varInt.read(s));
        switch (type) {
            case 'minecraft:crafting_shapeless':
                return {
                    type,
                    ingredients: slotDisplays.read(s),
                    result: slotDisplay.read(s),
                    craftingStation: slotDisplay.read(s)
                };
            case 'minecraft:crafting_shaped':
                return {
                    type,
                    width: varInt.read(s),
                    height: varInt.read(s),
                    ingredients: slotDisplays.read(s),
                    result: slotDisplay.read(s),
                    craftingStation: slotDisplay.read(s)
                };
            case 'minecraft:furnace':
                return {
                    type,
                    ingredient: slotDisplay.read(s),
                    fuel: slotDisplay.read(s),
                    result: slotDisplay.read(s),
                    craftingStation: slotDisplay.read(s),
                    duration: varInt.read(s),
                    experience: float.read(s)
                };
            case 'minecraft:stonecutter':
                return {
                    type,
                    input: slotDisplay.read(s),
                    result: slotDisplay.read(s),
                    craftingStation: slotDisplay.read(s)
                };
            case 'minecraft:smithing':
                return {
                    type,
                    template: slotDisplay.read(s),
                    base: slotDisplay.read(s),
                    addition: slotDisplay.read(s),
                    result: slotDisplay.read(s),
                    craftingStation: slotDisplay.read(s)
                };
            default:
                throw new ProtocolWireErrors.JavaRegistryEntryUnknown({
                    registry: 'minecraft:recipe_display',
                    entry: type
                });
        }
    }
);

/** One recipe in a player's recipe book, as the client lists it. */
export interface JavaRecipeDisplayEntry {
    /** The display's id, which the client names it by when it places or sees the recipe. */
    readonly id: number;
    readonly display: JavaRecipeDisplay;
    /** The recipe book group the client folds it into, by the server's number for the group. */
    readonly group: number | null;
    /** The tab it is listed under, in the `minecraft:recipe_book_category` registry. */
    readonly category: string;
    /**
     * The items each ingredient takes, which the client checks its inventory against to show
     * whether it can make the recipe, or null for a recipe it never checks.
     */
    readonly craftingRequirements: JavaHolderSet[] | null;
}

const category = registryEntry(RECIPE_BOOK_CATEGORIES, 'minecraft:recipe_book_category');
const craftingRequirements = optional(list(itemSet));

/**
 * `RecipeDisplayEntry`: the display's id, the display, its group, its category and the ingredients
 * the client checks.
 * @javaSource RecipeDisplayEntry.STREAM_CODEC
 */
export const recipeDisplayEntry = custom<JavaRecipeDisplayEntry>(
    'Recipe Display Entry',
    (s, entry) => {
        varInt.write(s, entry.id);
        recipeDisplay.write(s, entry.display);
        optionalVarInt.write(s, entry.group);
        category.write(s, entry.category);
        craftingRequirements.write(s, entry.craftingRequirements);
    },
    (s) => ({
        id: varInt.read(s),
        display: recipeDisplay.read(s),
        group: optionalVarInt.read(s),
        category: category.read(s),
        craftingRequirements: craftingRequirements.read(s)
    })
);
