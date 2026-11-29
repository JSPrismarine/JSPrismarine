/**
 * An enchanting table's rows as a Java client is shown them: ten `Set Container Property` values
 * of the enchantment menu, which the client draws the rows, their costs, their runes and their
 * hints from.
 */
import { CONFIGURATION } from '@jsprismarine/protocol/java/versions/newest';

import type { ShownEnchantOffer } from '../../player/presenter/SessionPresenter';

/** The enchantments a Java client knows, by the network id their order in configuration gives. */
const ENCHANTMENT_IDS: ReadonlyMap<string, number> = new Map(
    (CONFIGURATION.registries.find(({ registry }) => registry === 'minecraft:enchantment')?.entries ?? []).map(
        (name, id) => [name, id]
    )
);

/** The rows the menu shows. */
const ROWS = 3;

/** A value as the 16-bit signed property `Set Container Property` carries. */
const asShort = (value: number): number => (value << 16) >> 16;

/**
 * The enchantment menu's properties for three rows: each row's cost, then the player's seed,
 * then each row's hint by enchantment id, then its level. An empty row's cost is 0 and its hint
 * and level are -1, which is how the menu starts.
 * @param offers - The rows, cheapest first, or none to clear the table.
 * @param seed - The player's enchantment seed.
 * @javaSee EnchantmentMenu.slotsChanged
 */
export const javaEnchantPropertiesOf = (
    offers: readonly ShownEnchantOffer[],
    seed: number
): { readonly property: number; readonly value: number }[] => {
    const rows = Array.from({ length: ROWS }, (_, row) => offers[row]);
    const clueOf = (offer: ShownEnchantOffer | undefined) =>
        offer === undefined || offer.cost <= 0 || offer.clue === undefined ? undefined : offer.clue;
    const values = [
        ...rows.map((offer) => offer?.cost ?? 0),
        asShort(seed),
        ...rows.map((offer) => {
            const clue = clueOf(offer);
            return clue === undefined ? -1 : (ENCHANTMENT_IDS.get(clue.enchantment) ?? -1);
        }),
        ...rows.map((offer) => {
            const clue = clueOf(offer);
            return clue === undefined || !ENCHANTMENT_IDS.has(clue.enchantment) ? -1 : clue.level;
        })
    ];
    return values.map((value, property) => ({ property, value }));
};
