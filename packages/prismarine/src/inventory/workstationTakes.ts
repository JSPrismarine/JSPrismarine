/**
 * Taking what a workstation other than the crafting grid makes: an enchanting table's row and an
 * anvil's result, out of the inputs the player keeps in
 * {@link import('../player/PlayerSession').OpenBlockContainer.inputs} while the screen is open.
 *
 * Stonecutting and smithing use the recipe registry instead. How a client names these slots is
 * its edition's: Bedrock's container names are in `editions/bedrock/workstationContainers.ts`.
 */
import type { EnchantmentRegistry } from '@jsprismarine/enchantments';

import { enchantmentSeedOf, takeEnchantingRow } from '../enchantment/enchantingTable';
import type { EnchantingPlayer } from '../enchantment/enchantingTable';
import { takeFromAnvilSlots } from '../enchantment/anvil';
import type { takeFromAnvil } from '../enchantment/anvil';
import type { Item } from '../item/Item';
import type { KeyedPlayerHolder } from '../keyedPlayer';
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
