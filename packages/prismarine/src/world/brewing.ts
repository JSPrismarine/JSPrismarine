/** Server-side brewing for the brewing stand block entity, for both editions. */
import type { BlockEntityData, ItemDrop } from '@jsprismarine/block-behaviors';
import { brewingSpeedOf, brewingUsesOf, isBrewingFuel } from '@jsprismarine/items';
import { javaItemToBedrock } from '@jsprismarine/mapping';
import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import type { RecipeItemStack, RecipeMatch } from '@jsprismarine/recipes';

import { BrewingStand } from '../blockentity/BlockEntities';
import type { BlockEntity } from '../blockentity/BlockEntity';
import { applyBlockEntityRecord, blockEntityRecord } from '../blockentity/contentRecord';
import type { ServerContent } from '../content/ServerContent';
import { javaItemIdOf } from '../crafting/javaItemId';
import { javaPotionOf, potionDataOf } from '../crafting/potionStacks';
import { javaStackOf } from '../crafting/craftedStacks';
import { itemOfDrop } from '../inventory/persistence';
import { dropOfRolledStack } from '../item/lootStack';
import { isRecord } from '../utils/isRecord';

/** The brewing stand block. */
const BREWING_STAND = 'minecraft:brewing_stand';

/**
 * Whether a block is a brewing stand.
 *
 * @param identifier - The block's identifier.
 */
export const isBrewingStand = (identifier: string): boolean => identifier === BREWING_STAND;

/** How many bottle slots the stand has, which are its slots 0 to 2 in Java's and Bedrock's numbering. */
export const BREWING_BOTTLE_SLOTS = 3;

/** The stand's ingredient slot, above the bottles. */
export const BREWING_INGREDIENT_SLOT = 3;

/** The stand's fuel slot, which takes blaze powder. */
export const BREWING_FUEL_SLOT = 4;

/**
 * How many ticks one brew takes at a speed multiplier of 1, which every vanilla fuel has.
 *
 * @javaSee BrewingStandBlockEntity.serverTick
 */
export const BREW_TICKS = 400;

/**
 * The `ContainerSetDataPacket` properties a brewing stand's screen draws from: the brew's ticks
 * left, which is the arrow and the bubbles, then the brews the fuel has left and what the last
 * fuel item gave, which is the fuel bar. The ids are the Bedrock brewing stand screen's own.
 */
export const BREWING_DATA_BREW_TIME = 0;

/** The property holding how many brews the burned fuel has left. */
export const BREWING_DATA_FUEL_AMOUNT = 1;

/** The property holding how many brews the last fuel item gave, which the fuel bar is a fraction of. */
export const BREWING_DATA_FUEL_TOTAL = 2;

/** Bedrock's tags for the three timers. */
const BREW_TIME_TAG = 'CookTime';
const FUEL_AMOUNT_TAG = 'FuelAmount';
const FUEL_TOTAL_TAG = 'FuelTotal';

/**
 * The record fields for what Java's stand keeps and Bedrock's does not: the item the brew under
 * way started with, which the brew stops for when the ingredient slot no longer holds it, and
 * the speed multiplier of the fuel last burned.
 *
 * @javaSee BrewingStandBlockEntity.ingredient
 * @javaSee BrewingStandBlockEntity.speedMultiplier
 */
const INGREDIENT_FIELD = 'brewingIngredient';
const SPEED_FIELD = 'brewingSpeed';

/** The block states that show a bottle in each of the three bottle slots. */
const BOTTLE_STATES = ['brewing_stand_slot_a_bit', 'brewing_stand_slot_b_bit', 'brewing_stand_slot_c_bit'] as const;

/** Which bottle slots hold something, as the block shows them. */
export type BrewingBottles = Readonly<Record<(typeof BOTTLE_STATES)[number], boolean>>;

/**
 * What a brewing stand's screen has to be told after a tick, by property id.
 *
 * @param source - The current brewing stand or its serialized block entity.
 */
export const brewingScreenData = (source: BrewingStand | NBTTagCompound): ReadonlyMap<number, number> => {
    const values: readonly [number, number, number] =
        source instanceof BrewingStand
            ? [source.getBrewTime(), source.getFuelAmount(), source.getFuelTotal()]
            : [
                  source.getShort(BREW_TIME_TAG, 0),
                  source.getShort(FUEL_AMOUNT_TAG, 0),
                  source.getShort(FUEL_TOTAL_TAG, 0)
              ];
    return new Map<number, number>([
        [BREWING_DATA_BREW_TIME, values[0]],
        [BREWING_DATA_FUEL_AMOUNT, values[1]],
        [BREWING_DATA_FUEL_TOTAL, values[2]]
    ]);
};

/**
 * The block states that show which bottle slots hold something.
 *
 * @javaSource BrewingStandBlockEntity.getPotionBits
 * @param items - The stand's slots.
 */
const bottlesOf = (items: readonly (ItemDrop | undefined)[]): BrewingBottles => ({
    brewing_stand_slot_a_bit: items[0] !== undefined,
    brewing_stand_slot_b_bit: items[1] !== undefined,
    brewing_stand_slot_c_bit: items[2] !== undefined
});

/**
 * Which bottle slots of a loaded stand hold something, read from its items without rebuilding
 * its record.
 *
 * @param stand - The brewing stand.
 */
export const brewingBottlesOf = (stand: BrewingStand): BrewingBottles => {
    const filled = new Set<number>();
    let index = 0;
    for (const item of stand.getItems()) {
        const slot = item.getByte('Slot', index);
        index++;
        if (item.getString('Name', '') !== '' && item.getByte('Count', 0) > 0) filled.add(slot);
    }
    return {
        brewing_stand_slot_a_bit: filled.has(0),
        brewing_stand_slot_b_bit: filled.has(1),
        brewing_stand_slot_c_bit: filled.has(2)
    };
};

/**
 * Whether a block's states show other bottles than a stand holds.
 *
 * @param states - The block's states.
 * @param bottles - What the stand holds.
 */
export const bottlesDiffer = (
    states: Readonly<Record<string, string | number | boolean>>,
    bottles: BrewingBottles
): boolean => BOTTLE_STATES.some((state) => Boolean(states[state]) !== bottles[state]);

/**
 * A Bedrock stack as the Java stack a brewing recipe matches: its item, the Java components its
 * stored fields are, such as a name or lore, which a pack's recipe may test, and the potion it
 * holds, out of its data.
 */
const recipeStackOf = (content: ServerContent, drop: ItemDrop | undefined): RecipeItemStack | null => {
    if (drop === undefined) return null;
    const meta = drop.meta ?? 0;
    const item = itemOfDrop(drop, content);
    const stack = item === null ? undefined : javaStackOf(item);
    if (stack === undefined) return null;
    const potion = javaPotionOf(drop.identifier, meta);
    if (potion === undefined) return stack;
    return { ...stack, components: { ...stack.components, [POTION_CONTENTS]: { potion } } };
};

/** Java's component naming the potion a bottle holds, which Bedrock keeps as the stack's data. */
const POTION_CONTENTS = 'minecraft:potion_contents';

/**
 * The most a brewing stand's `FuelAmount` and `FuelTotal` hold, as the signed shorts the NBT writer
 * takes. A fuel worth more uses is clamped, so a pack's fuel cannot write a value the writer
 * refuses and stop the world's tick.
 */
const MAX_FUEL_USES = 32_767;

/** The potion a `minecraft:potion_contents` component names, in its string or its object form. */
const potionOf = (component: unknown): string | undefined => {
    if (typeof component === 'string') return component;
    return isRecord(component) && typeof component['potion'] === 'string' ? component['potion'] : undefined;
};

/**
 * The Bedrock stack a brewing recipe's Java result is, or undefined for one Bedrock cannot hold.
 * The potion it holds is the stack's data, as Bedrock keeps it; every other component the result
 * declares, such as a name or lore, is read onto the stack as a loot table's are.
 */
const bedrockStackOf = (stack: RecipeItemStack): ItemDrop | undefined => {
    const mapped = javaItemToBedrock(stack.id);
    if (mapped.kind === 'unknown') return undefined;
    const identifier = mapped.bedrock.identifier;
    const { [POTION_CONTENTS]: potionContents, ...others } = stack.components ?? {};
    const potion = potionOf(potionContents);
    const meta = potion === undefined ? mapped.bedrock.data : potionDataOf(identifier, potion);
    if (potion !== undefined && meta === undefined) return undefined;
    return dropOfRolledStack({
        id: identifier,
        count: stack.count,
        ...(meta === undefined ? {} : { meta }),
        components: new Map(Object.entries(others))
    });
};

/**
 * Whether a stack can go in a brewing stand's ingredient slot: whether it is the reagent of a
 * brewing recipe, by its item, which is Java's `BREWING_REAGENTS` property set.
 *
 * @javaSee BrewingStandMenu$IngredientsSlot.mayPlace
 * @param content - The server's content, whose brewing recipes are read.
 * @param item - The item, by its Bedrock identifier and data.
 */
export const isBrewingReagent = (
    content: ServerContent,
    item: { readonly identifier: string; readonly meta: number }
): boolean => {
    const id = javaItemIdOf(item.identifier, item.meta);
    if (id === undefined) return false;
    return content.recipes
        .byStation('brewing')
        .some((recipe) => recipe.type === 'minecraft:brewing' && recipe.reagent.items.includes(id));
};

/** The item tag of what a bottle slot takes besides a brewing recipe's inputs. */
const POTION_INPUTS_TAG = 'minecraft:brewing_potion_inputs';

/**
 * Whether a stack can go in a brewing stand's bottle slot: whether it is the input of a brewing
 * recipe, by its item, which is Java's `BREWING_INPUTS` property set, or is in
 * `#minecraft:brewing_potion_inputs`.
 *
 * @javaSource PotionIngredient.isPotionInput
 * @param content - The server's content, whose brewing recipes and item tags are read.
 * @param item - The item, by its Bedrock identifier and data.
 */
export const isPotionInput = (
    content: ServerContent,
    item: { readonly identifier: string; readonly meta: number }
): boolean => {
    const id = javaItemIdOf(item.identifier, item.meta);
    if (id === undefined) return false;
    const recipes = content.recipes.byStation('brewing');
    if (recipes.some((recipe) => recipe.type === 'minecraft:brewing' && recipe.input.items.includes(id))) return true;
    return content.tags.has('item', POTION_INPUTS_TAG) && content.tags.members('item', POTION_INPUTS_TAG).includes(id);
};

/**
 * Whether a stack can power a brewing stand, which is what its fuel slot takes.
 *
 * @javaSee BrewingStandMenu$FuelSlot.mayPlaceItem
 * @param content - The server's content, whose item types are read.
 * @param identifier - The item's Bedrock identifier.
 */
export const isBrewingFuelItem = (content: ServerContent, identifier: string): boolean => {
    const type = content.items.types.get(identifier);
    return type !== undefined && isBrewingFuel(type);
};

/** The recipe each bottle slot's brew matches, by slot; undefined where none does. */
const brewsOf = (
    content: ServerContent,
    items: readonly (ItemDrop | undefined)[]
): readonly (RecipeMatch | undefined)[] => {
    const reagent = recipeStackOf(content, items[BREWING_INGREDIENT_SLOT]);
    return Array.from({ length: BREWING_BOTTLE_SLOTS }, (_, slot) => {
        const input = recipeStackOf(content, items[slot]);
        if (input === null || reagent === null) return undefined;
        const match = content.recipes.match({ station: 'brewing', input, reagent });
        // A brew whose result Bedrock cannot hold, such as Java's luck potion, leaves the bottle.
        return match !== undefined && bedrockStackOf(match.result) !== undefined ? match : undefined;
    });
};

/** One brewing stand update. */
export interface BrewingTick {
    /** The complete block entity after its timers and inventory advance. */
    readonly tags: NBTTagCompound;
    /** The slots whose stacks changed, in slot order; empty for none. */
    readonly changedSlots: readonly number[];
    /** Which bottle slots hold something, which the block's states show. */
    readonly bottles: BrewingBottles;
    /** Whether a brew finished, which plays the stand's brewing sound. */
    readonly brewed: boolean;
    /** What the stand drops beside itself: a remainder its slot had no room for. */
    readonly drops: readonly ItemDrop[];
}

/** The one-stack-smaller slot, or the remainder in its place when the stack runs out. */
const shrunk = (stack: ItemDrop, remainder: ItemDrop | undefined, drops: ItemDrop[]): ItemDrop | undefined => {
    const left = stack.count > 1 ? { ...stack, count: stack.count - 1 } : undefined;
    if (remainder === undefined) return left;
    if (left === undefined) return remainder;
    drops.push(remainder);
    return left;
};

/**
 * Advances one brewing stand by a game tick.
 *
 * The fuel slot burns an item as soon as the stand has no fuel left, whether or not anything
 * brews. A brew starts when the ingredient brews at least one bottle and there is fuel to spend,
 * stops when the ingredient leaves or no bottle brews any more, and on its last tick turns every
 * bottle the ingredient brews and uses one of the ingredient up. As in Java, the last tick brews
 * before the ingredient is checked: an ingredient swapped in on that tick brews what it brews,
 * and one swapped in a tick earlier stops the brew.
 *
 * Only the slots a tick changes are written back: every other stack keeps its compound as it was,
 * tags the item model does not read included.
 *
 * Java leaves an item's crafting remainder in the fuel slot or the ingredient slot. The fuel's is
 * none, since no source names one, and the ingredient's is what the recipe book's remainder
 * lookup gives (`RecipeMatch.remainder`).
 *
 * @javaSource BrewingStandBlockEntity.serverTick
 * @javaSource BrewingStandBlockEntity.isBrewable
 * @javaSource BrewingStandBlockEntity.doBrew
 * @param content - The item types and recipes this world is running.
 * @param stand - The brewing stand's block entity.
 * @returns The update, or undefined when nothing in the stand can change.
 */
export const tickBrewingStand = (content: ServerContent, stand: BlockEntity): BrewingTick | undefined => {
    if (!(stand instanceof BrewingStand)) return undefined;
    // With nothing brewing and no ingredient, only an unburned fuel item can change anything.
    if (stand.getBrewTime() === 0 && !hasIngredientOrFuelToBurn(stand)) return undefined;

    const tags = stand.toNBT();
    const record = blockEntityRecord(tags);
    const items: (ItemDrop | undefined)[] = [...(record.items ?? [])];
    while (items.length < BREWING_FUEL_SLOT + 1) items.push(undefined);
    let brewTime = tags.getShort(BREW_TIME_TAG, 0);
    let fuel = tags.getShort(FUEL_AMOUNT_TAG, 0);
    let fuelTotal = tags.getShort(FUEL_TOTAL_TAG, 0);
    let speed = typeof record[SPEED_FIELD] === 'number' ? record[SPEED_FIELD] : 1;
    // Java reads the ingredient back from its slot when a brew was saved under way.
    let ingredient =
        typeof record[INGREDIENT_FIELD] === 'string'
            ? record[INGREDIENT_FIELD]
            : items[BREWING_INGREDIENT_SLOT]?.identifier;
    const changed = new Set<number>();
    const drops: ItemDrop[] = [];
    let brewed = false;

    const fuelStack = items[BREWING_FUEL_SLOT];
    const fuelType = fuelStack === undefined ? undefined : content.items.types.get(fuelStack.identifier);
    if (fuel <= 0 && fuelStack !== undefined && fuelType !== undefined && isBrewingFuel(fuelType)) {
        fuel = Math.min(brewingUsesOf(fuelType), MAX_FUEL_USES);
        fuelTotal = fuel;
        speed = brewingSpeedOf(fuelType);
        items[BREWING_FUEL_SLOT] = shrunk(fuelStack, undefined, drops);
        changed.add(BREWING_FUEL_SLOT);
    }

    const brews = items[BREWING_INGREDIENT_SLOT] === undefined ? [] : brewsOf(content, items);
    const brewable = brews.some((match) => match !== undefined);
    const ingredientStack = items[BREWING_INGREDIENT_SLOT];

    if (brewTime > 0) {
        brewTime--;
        if (brewTime === 0 && brewable && ingredientStack !== undefined) {
            let remainder: ItemDrop | undefined;
            for (const [slot, match] of brews.entries()) {
                if (match === undefined) continue;
                items[slot] = bedrockStackOf(match.result);
                changed.add(slot);
                const left = match.remainder[1];
                if (left !== null && left !== undefined) remainder ??= bedrockStackOf(left);
            }
            items[BREWING_INGREDIENT_SLOT] = shrunk(ingredientStack, remainder, drops);
            changed.add(BREWING_INGREDIENT_SLOT);
            brewed = true;
        } else if (!brewable || ingredientStack?.identifier !== ingredient) {
            brewTime = 0;
        }
    } else if (brewable && fuel > 0) {
        fuel--;
        brewTime = Math.ceil(Math.fround(BREW_TICKS / Math.fround(speed > 0 ? speed : 1)));
        ingredient = ingredientStack?.identifier;
    }

    const { [INGREDIENT_FIELD]: _ingredient, [SPEED_FIELD]: _speed, ...rest } = record;
    const data: BlockEntityData = {
        ...rest,
        items,
        ...(brewTime > 0 && ingredient !== undefined ? { [INGREDIENT_FIELD]: ingredient } : {}),
        ...(speed === 1 ? {} : { [SPEED_FIELD]: speed })
    };
    applyBlockEntityRecord(tags, data);
    keepUnchangedStacks(tags, stand, changed);
    tags.addValue(BREW_TIME_TAG, new Types.ShortVal(brewTime));
    tags.addValue(FUEL_AMOUNT_TAG, new Types.ShortVal(fuel));
    tags.addValue(FUEL_TOTAL_TAG, new Types.ShortVal(fuelTotal));

    return {
        tags,
        changedSlots: [...changed].sort((a, b) => a - b),
        bottles: bottlesOf(items),
        brewed,
        drops
    };
};

/** A stack compound's slot, or its place in the list for one saved without a `Slot`. */
const slotsOf = (stacks: Iterable<NBTTagCompound>): Map<number, NBTTagCompound> => {
    const bySlot = new Map<number, NBTTagCompound>();
    let index = 0;
    for (const stack of stacks) {
        bySlot.set(stack.getByte('Slot', index), stack);
        index++;
    }
    return bySlot;
};

/**
 * Puts the stand's own compounds back in `tags`' `Items` for every slot the tick did not change,
 * so a tag the item model does not read survives a tick that only moved the timers.
 */
const keepUnchangedStacks = (tags: NBTTagCompound, stand: BrewingStand, changed: ReadonlySet<number>): void => {
    const before = slotsOf(stand.getItems());
    const written = slotsOf((tags.getList('Items', false) ?? []) as Iterable<NBTTagCompound>);
    const stacks: NBTTagCompound[] = [];
    for (let slot = 0; slot <= BREWING_FUEL_SLOT; slot++) {
        const stack = changed.has(slot) ? written.get(slot) : before.get(slot);
        if (stack !== undefined) stacks.push(stack);
    }
    tags.addValue('Items', new Set(stacks));
};

/** Whether a stand holds an ingredient, or a fuel item it would burn for want of fuel. */
const hasIngredientOrFuelToBurn = (stand: BrewingStand): boolean => {
    const burnsFuel = stand.getFuelAmount() <= 0;
    let index = 0;
    for (const item of stand.getItems()) {
        if (!(item instanceof NBTTagCompound)) continue;
        const slot = item.getByte('Slot', index);
        index++;
        if (item.getString('Name', '') === '' || item.getByte('Count', 0) <= 0) continue;
        if (slot === BREWING_INGREDIENT_SLOT) return true;
        if (slot === BREWING_FUEL_SLOT && burnsFuel) return true;
    }
    return false;
};
