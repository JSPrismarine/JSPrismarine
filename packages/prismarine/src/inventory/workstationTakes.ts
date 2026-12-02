/**
 * Taking what a workstation other than the crafting grid makes: an enchanting table's row, an
 * anvil's result, a stonecutter's and a smithing table's, out of the inputs the player keeps in
 * {@link import('../player/PlayerSession').OpenBlockContainer.inputs} while the screen is open.
 * Both editions take through these: a Java client's click on a result slot and a Bedrock client's
 * `ItemStackRequest`. A grindstone's is `enchantment/grindstone.ts`.
 *
 * How a client names these slots is its edition's: Bedrock's container names are in
 * `editions/bedrock/workstationContainers.ts`, Java's window numbers in the window models under
 * `inventory/`.
 */
import type { EnchantmentRegistry } from '@jsprismarine/enchantments';

import { enchantmentSeedOf, takeEnchantingRow } from '../enchantment/enchantingTable';
import type { EnchantingPlayer } from '../enchantment/enchantingTable';
import { takeFromAnvilSlots } from '../enchantment/anvil';
import type { takeFromAnvil } from '../enchantment/anvil';
import type { ServerContent } from '../content/ServerContent';
import type { Item } from '../item/Item';
import type { KeyedPlayerHolder } from '../keyedPlayer';
import { smithingInputOf, stationRecipesOf, stationResultOf, stonecutterInputOf } from '../crafting/stationCrafts';
import type { OpenBlockContainer } from '../player/PlayerSession';

/** The slot the item being worked on sits in. */
export const WORKSTATION_ITEM = 0;

/** The slot the material sits in: an enchanting table's lapis, an anvil's second item. */
export const WORKSTATION_MATERIAL = 1;

/**
 * The player at a workstation: who is shown the enchanting table's rows, whose seed draws them,
 * who is told of an enchanting, and whose experience a craft spends.
 */
export type WorkstationPlayer = EnchantingPlayer & KeyedPlayerHolder & Parameters<typeof takeFromAnvil>[1];

/** What a workstation craft produced, and what it cost. */
export interface WorkstationCraft {
    /** The finished stack, which the client takes out of the result slot. */
    readonly stack: Item;
    /** Experience levels spent. */
    readonly cost: number;
}

/**
 * Takes one of an enchanting table's three rows, by its place from 0.
 *
 * `takeEnchantingRow` is what charges for it and rerolls the seed, so a caller cannot enchant
 * twice from one draw, and it redraws the row from the stored seed rather than trusting the
 * client's number for anything but which of the three.
 *
 * @param infinite - Whether the player has infinite materials, so needs no levels for the row.
 * @returns Undefined when there is no item in the table, the row is empty, or the player cannot
 *   pay - each of which is a refusal rather than a free enchantment.
 */
export const takeEnchantRow = (
    player: WorkstationPlayer,
    open: OpenBlockContainer,
    row: number,
    registry: EnchantmentRegistry,
    infinite = false
): WorkstationCraft | undefined => {
    const stack = open.inputs[WORKSTATION_ITEM];
    if (stack === null || stack === undefined) return undefined;
    if (!Number.isInteger(row) || row < 0) return undefined;

    const result = takeEnchantingRow(
        registry,
        player,
        stack,
        enchantmentSeedOf(player.keyed()),
        open.bookshelfPower,
        row,
        infinite
    );
    if (result === undefined) return undefined;

    open.inputs[WORKSTATION_ITEM] = null;
    return { stack: result.stack, cost: result.cost };
};

/**
 * Takes an anvil's result: the two inputs combined, renamed to whatever the player typed.
 *
 * @param infinite - Whether the player has infinite materials, who pays no levels.
 * @returns Undefined when there is nothing in the base slot, the combination does nothing, or
 *   the player cannot pay.
 */
export const takeAnvilResult = (
    player: WorkstationPlayer,
    open: OpenBlockContainer,
    registry: EnchantmentRegistry,
    name?: string,
    infinite = false
): WorkstationCraft | undefined => {
    const outcome = takeFromAnvilSlots(registry, player, open.inputs, name, infinite);
    return outcome === undefined ? undefined : { stack: outcome.stack, cost: outcome.cost };
};

/** What a stonecutter or a smithing table made, and the recipe it made it by. */
export interface StationCraft {
    /** The finished stack, which the client takes out of the result slot. */
    readonly stack: Item;
    /** The recipe the stack was made by. */
    readonly recipeId: string;
    /** The stacks the craft spent from, as they were before it. */
    readonly spent: readonly Item[];
}

/** The stonecutter's input slot. */
export const STONECUTTER_INPUT = 0;

/** The stonecutter screen's one property: the picked recipe's place in the list, or -1 for none. */
export const STONECUTTER_DATA_RECIPE = 0;

/**
 * The stonecutter recipes the stack in its input slot is cut by, in the order a Java client
 * lists them and picks one by.
 * @javaSee SelectableRecipe$SingleInputSet.selectByInput
 */
export const stonecutterRecipesFor = (open: Pick<OpenBlockContainer, 'inputs'>, content: ServerContent) =>
    stationRecipesOf(content, stonecutterInputOf(open.inputs));

/**
 * The stack the stonecutter's result slot holds: what the picked recipe makes of the input, or
 * undefined while no recipe is picked or the pick is not one of the input's.
 * @javaSee StonecutterMenu.setupResultSlot
 */
export const stonecutterResultOf = (
    open: Pick<OpenBlockContainer, 'inputs' | 'pickedRecipe'>,
    content: ServerContent
): Item | undefined => {
    const picked = open.pickedRecipe;
    if (picked === undefined || picked < 0) return undefined;
    const station = stonecutterInputOf(open.inputs);
    const match = stationRecipesOf(content, station)[picked];
    return match === undefined || typeof station === 'string'
        ? undefined
        : stationResultOf(content, match, station.items);
};

/**
 * Picks a stonecutter recipe by its place in the input's list, as a Java client's button does.
 * @returns Whether the pick changed the result: false for the recipe already picked or a place the list does not have.
 * @javaSource StonecutterMenu.clickMenuButton
 */
export const pickStonecutterRecipe = (
    open: Pick<OpenBlockContainer, 'inputs' | 'pickedRecipe'>,
    content: ServerContent,
    index: number
): boolean => {
    if ((open.pickedRecipe ?? -1) === index) return false;
    if (!Number.isInteger(index) || index < 0 || index >= stonecutterRecipesFor(open, content).length) return false;
    open.pickedRecipe = index;
    return true;
};

/**
 * Forgets the stonecutter's pick when the kind of item in its input changed, as vanilla lists the
 * recipes again with none picked.
 * @param before - The input before the change.
 * @returns Whether the pick was forgotten.
 * @javaSource StonecutterMenu.slotsChanged
 */
export const stonecutterInputChanged = (
    open: Pick<OpenBlockContainer, 'inputs' | 'pickedRecipe'>,
    before: Item | null
): boolean => {
    const after = open.inputs[STONECUTTER_INPUT] ?? null;
    if (before?.getName() === after?.getName() && before?.meta === after?.meta) return false;
    open.pickedRecipe = -1;
    return true;
};

/**
 * Takes the stonecutter's result: one of the input is cut into the picked recipe's stack. The
 * pick lasts while the input does.
 * @returns Undefined when the result slot holds nothing.
 * @javaSee StonecutterMenu$2.onTake
 */
export const takeStonecutterResult = (open: OpenBlockContainer, content: ServerContent): StationCraft | undefined => {
    const picked = open.pickedRecipe ?? -1;
    const input = open.inputs[STONECUTTER_INPUT] ?? null;
    const match = stonecutterRecipesFor(open, content)[picked];
    const stack = stonecutterResultOf(open, content);
    if (input === null || match === undefined || stack === undefined) return undefined;
    const left = input.getAmount() - 1;
    open.inputs[STONECUTTER_INPUT] = left > 0 ? input.withCount(left) : null;
    stonecutterInputChanged(open, input);
    return { stack, recipeId: match.recipe.id, spent: [input] };
};

/** The smithing table's template, base and addition slots. */
export const SMITHING_INPUTS = 3;

/**
 * The stack the smithing table's result slot holds: what the first recipe its three slots match
 * makes of them, or undefined when they match none.
 * @javaSee SmithingMenu.createResult
 */
export const smithingResultOf = (open: Pick<OpenBlockContainer, 'inputs'>, content: ServerContent) => {
    const station = smithingInputOf(open.inputs);
    const [match] = stationRecipesOf(content, station);
    if (match === undefined || typeof station === 'string') return undefined;
    const stack = stationResultOf(content, match, station.items);
    return stack === undefined ? undefined : { stack, match };
};

/**
 * Takes the smithing table's result: one of each of the template, the base and the addition
 * goes into it.
 * @returns Undefined when the slots make nothing.
 * @javaSee SmithingMenu.onTake
 */
export const takeSmithingResult = (open: OpenBlockContainer, content: ServerContent): StationCraft | undefined => {
    const made = smithingResultOf(open, content);
    if (made === undefined) return undefined;
    const spent: Item[] = [];
    for (let slot = 0; slot < SMITHING_INPUTS; slot++) {
        const held = open.inputs[slot] ?? null;
        if (held === null) continue;
        spent.push(held);
        const left = held.getAmount() - 1;
        open.inputs[slot] = left > 0 ? held.withCount(left) : null;
    }
    return { stack: made.stack, recipeId: made.match.recipe.id, spent };
};
