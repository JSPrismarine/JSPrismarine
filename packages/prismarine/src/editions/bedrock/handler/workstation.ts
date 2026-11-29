/**
 * The player's slots and result actions for workstations other than the crafting grid.
 *
 * Enchanting and anvil results have rules of their own; stonecutting and smithing use the
 * recipe registry. This module maps each screen's `ContainerUiId` values to the player's inputs
 * kept in {@link import('../../../player/PlayerSession').OpenBlockContainer.inputs} while the screen is open.
 */
import type { EnchantmentRegistry } from '@jsprismarine/enchantments';
import { ContainerUiId, WindowTypes } from '@jsprismarine/minecraft';

import { bookshelfPowerAround } from '../../../enchantment/bookshelves';
import type { BookshelfWorld } from '../../../enchantment/bookshelves';
import {
    enchantingRows,
    enchantmentSeedOf,
    enchantOptionsOf,
    sendEnchantOptions,
    takeEnchantingRow
} from '../../../enchantment/enchantingTable';
import type { EnchantingPlayer } from '../../../enchantment/enchantingTable';
import { takeFromAnvil } from '../../../enchantment/anvil';
import type { Item } from '../../../item/Item';
import type { KeyedPlayerHolder } from '../../../keyedPlayer';
import type { World } from '../../../world/World';
import type { OpenBlockContainer } from '../../../player/PlayerSession';

/** The slot the item being worked on sits in. */
export const WORKSTATION_ITEM = 0;

/** The slot the material sits in: an enchanting table's lapis, an anvil's second item. */
export const WORKSTATION_MATERIAL = 1;

/** Which workstation slot each `ContainerUiId` names, by the screen that owns it. */
const SLOT_IDS: Partial<Record<WindowTypes, readonly number[]>> = {
    [WindowTypes.ENCHANTMENT]: [ContainerUiId.ENCHANTING_INPUT_CONTAINER, ContainerUiId.ENCHANTING_MATERIAL_CONTAINER],
    [WindowTypes.ANVIL]: [ContainerUiId.ANVIL_INPUT_CONTAINER, ContainerUiId.ANVIL_MATERIAL_CONTAINER],
    [WindowTypes.TRADE]: [ContainerUiId.TRADE2_INGREDIENT1_CONTAINER, ContainerUiId.TRADE2_INGREDIENT2_CONTAINER],
    [WindowTypes.STONECUTTER]: [ContainerUiId.STONECUTTER_INPUT_CONTAINER],
    [WindowTypes.SMITHING_TABLE]: [
        ContainerUiId.SMITHING_TABLE_TEMPLATE_CONTAINER,
        ContainerUiId.SMITHING_TABLE_INPUT_CONTAINER,
        ContainerUiId.SMITHING_TABLE_MATERIAL_CONTAINER
    ]
};

/**
 * The workstation slot a container name points at, or null when it points at none.
 *
 * @param open - The block container the session has open, or undefined when it has none.
 * @param containerId - The `Container Name` byte off the request.
 */
export const workstationSlotOf = (open: OpenBlockContainer | undefined, containerId: number): number | null => {
    const ids = open === undefined ? undefined : SLOT_IDS[open.screen];
    if (ids === undefined) return null;

    const slot = ids.indexOf(containerId);
    return slot === -1 ? null : slot;
};

/** The `Container Name` the client knows one workstation slot by, for the response. */
export const workstationContainerId = (open: OpenBlockContainer, slot: number): number =>
    SLOT_IDS[open.screen]?.[slot] ?? ContainerUiId.ANVIL_INPUT_CONTAINER;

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
 * The blocks around a table as the bookshelf count reads them, from loaded chunks only. A block
 * whose chunk is not loaded reads as air, so it holds no shelf: the count never loads a chunk.
 */
const loadedShelves = (world: Pick<World, 'loadedBlockAt'>): BookshelfWorld => ({
    getBlockState: async (x, y, z) => ({ name: world.loadedBlockAt(x, y, z)?.name ?? 'minecraft:air' })
});

/**
 * Redraws an open enchanting table's three rows for whatever is now in it.
 *
 * Called after any request that moved something into or out of the table, because the rows are
 * a function of the stack. The bookshelf power is worked out here and kept on the window, so
 * that the rows the player is shown and the row {@link takeEnchantOption} later applies are
 * drawn from the same number rather than from two walks of the same bookshelves.
 *
 * @param player - Who is shown the rows, and whose seed draws them.
 * @param open - The open table.
 * @param enchantments - The server's enchantments, which the rows are drawn from.
 * @param world - The world the table stands in, whose loaded blocks hold the bookshelves.
 */
export const refreshEnchantOptions = async (
    player: WorkstationPlayer,
    open: OpenBlockContainer,
    enchantments: EnchantmentRegistry,
    world: Pick<World, 'loadedBlockAt'>
): Promise<void> => {
    const stack = open.inputs[WORKSTATION_ITEM];
    if (stack === null || stack === undefined || stack.getName() === 'minecraft:air') {
        await sendEnchantOptions(player, []);
        return;
    }

    open.bookshelfPower = await bookshelfPowerAround(loadedShelves(world), {
        x: open.position.getX(),
        y: open.position.getY(),
        z: open.position.getZ()
    });

    const rows = enchantingRows(enchantments, stack, enchantmentSeedOf(player.keyed()), open.bookshelfPower);
    await sendEnchantOptions(player, enchantOptionsOf(enchantments, rows));
};

/**
 * Takes one of an enchanting table's three rows.
 *
 * The row is named by the `Recipe Net Id` of a `CRAFTING_RECIPE` action, which for an open
 * enchanting table is the `enchantNetId` this server assigned in `enchantOptionsOf`: one-based,
 * counting within the set of rows the player was offered.
 *
 * `takeEnchantingRow` is what charges for it and rerolls the seed, so a caller cannot enchant
 * twice from one draw, and it redraws the row from the stored seed rather than trusting the
 * client's number for anything but which of the three.
 *
 * @param infinite - Whether the player has infinite materials, so needs no levels for the row.
 * @returns Undefined when there is no item in the table, the row is empty, or the player cannot
 *   pay - each of which is a refusal rather than a free enchantment.
 */
export const takeEnchantOption = (
    player: WorkstationPlayer,
    open: OpenBlockContainer,
    enchantNetId: number,
    registry: EnchantmentRegistry,
    infinite = false
): WorkstationCraft | undefined => {
    const stack = open.inputs[WORKSTATION_ITEM];
    const row = enchantNetId - 1;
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
 * The name comes off `Strings To Filter`, which is where a `CRAFTING_RECIPE_OPTIONAL` carries
 * the text a player typed into the anvil's field, indexed by the action's `Filter String Index`.
 *
 * @returns Undefined when there is nothing in the base slot, the combination does nothing, or
 *   the player cannot pay.
 */
export const takeAnvilResult = (
    player: WorkstationPlayer,
    open: OpenBlockContainer,
    registry: EnchantmentRegistry,
    name?: string
): WorkstationCraft | undefined => {
    const base = open.inputs[WORKSTATION_ITEM];
    if (base === null || base === undefined) return undefined;

    const addition = open.inputs[WORKSTATION_MATERIAL] ?? undefined;
    const outcome = takeFromAnvil(registry, player, { base, addition, name });
    if (outcome === undefined) return undefined;

    open.inputs[WORKSTATION_ITEM] = null;
    open.inputs[WORKSTATION_MATERIAL] = null;
    return { stack: outcome.stack, cost: outcome.cost };
};
