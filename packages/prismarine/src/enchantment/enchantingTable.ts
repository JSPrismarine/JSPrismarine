/**
 * The enchanting table: the three rows a player is offered, and what taking
 * one does.
 *
 * `enchantingOffers` in `@jsprismarine/enchantments` is Java's draw, verbatim
 * and tested against values a Java program produced from the real
 * `java.util.Random`. This module is the server's half of it: where the seed
 * lives, how an offer reaches the client, and what paying for one costs.
 *
 * The seed is the load-bearing detail. Java drives all three rows from one
 * generator seeded with the player's enchantment seed, which is what makes the
 * rows stay put while the player puts the item in and takes it out again, and
 * rerolls the seed once something is enchanted so the next item is a fresh
 * draw. Keeping that per player, and in the player data record, is what makes
 * a table behave the same way across a login.
 */
import { BOOK_ITEM, enchantingOffers, selectEnchantments } from '@jsprismarine/enchantments';
import { javaRandom } from '@jsprismarine/enchantments';
import type { EnchantmentRegistry } from '@jsprismarine/enchantments';

import { advancementEnchantedItem } from '../advancement/triggers';
import type { AdvancementPlayer } from '../advancement/triggers';
import type { AnnouncingWorld } from '../advancement/raise';
import { restoredItem, storedItem } from '../inventory/persistence';
import type { Item } from '../item/Item';
import PlayerEnchantOptionsPacket from '@jsprismarine/protocol/bedrock/packet/PlayerEnchantOptionsPacket';
import type {
    EnchantmentInstance,
    ItemEnchantOption
} from '@jsprismarine/protocol/bedrock/packet/PlayerEnchantOptionsPacket';
import { bedrockEnchantType } from './bedrockIds';
import { bookshelfPowerAround } from './bookshelves';
import type { BlockPosition, BookshelfWorld } from './bookshelves';
import { randomOf } from '../utils/Random';
import type { KeyedPlayer, PlayerKeySource } from '../keyedPlayer';
import { playerKeyFrom } from '../keyedPlayer';
import type Server from '../Server';
import type PlayerSession from '../player/PlayerSession';

/** Where the three rows go: the player's session. */
type EnchantOptionsRecipient = Pick<PlayerSession, 'send'>;

/**
 * What the table reads of the player at it: the session the rows go to, the world its bookshelves
 * stand in, the key its seed is kept under, and the experience a row costs.
 */
export interface EnchantingPlayer extends AdvancementPlayer, EnchantOptionsRecipient {
    getWorld(): AnnouncingWorld & BookshelfWorld;
}

/** An enchanting table always shows three rows, even when some of them are empty. */
export const ENCHANTING_SLOTS = 3;

/**
 * The slot groups Bedrock calls equipment-activated: the ones that do their
 * work while the item is worn rather than held.
 */
const WORN_GROUPS: ReadonlySet<string> = new Set(['armor', 'head', 'chest', 'legs', 'feet', 'body', 'saddle']);

/** The groups that work while the item is in a hand. */
const HELD_GROUPS: ReadonlySet<string> = new Set(['mainhand', 'offhand', 'hand']);

/**
 * Each player's enchantment seed, by the player's key (`playerKeyOf`). The seed is read from the
 * player data at join and saved at leave. Keyed by the account rather than the entity runtime id
 * for the reason `advancement/progress.ts` gives. `PlayerSession.disable` calls
 * {@link forgetEnchantmentSeed} once it is saved.
 */
const seeds = new Map<string, number>();

/** A fresh seed, in the 32-bit range Java's own reroll produces. */
const freshSeed = (server: Server): number => {
    // Use the checkpointed server stream so table creation and rerolls replay with the same seed.
    return Math.floor(randomOf(server)() * 0x7fffffff);
};

/**
 * The player's enchantment seed, drawn once and then kept.
 *
 * @param stored - The seed off the player data record, used the first time
 *   this player is asked.
 */
export const enchantmentSeedOf = ({ key, server }: KeyedPlayer, stored?: number): number => {
    const held = seeds.get(key);
    if (held !== undefined) return held;

    const seed = stored ?? freshSeed(server);
    seeds.set(key, seed);
    return seed;
};

/** Draws a new seed, which is what Java does the moment something is enchanted. */
export const rerollEnchantmentSeed = ({ key, server }: KeyedPlayer): number => {
    const seed = freshSeed(server);
    seeds.set(key, seed);
    return seed;
};

/**
 * Lets go of a player's seed, for a player who is leaving.
 *
 * Called after the seed has been saved. A player who comes back has it read from the record
 * again through {@link enchantmentSeedOf}.
 */
export const forgetEnchantmentSeed = (player: PlayerKeySource): void => {
    seeds.delete(playerKeyFrom(player));
};

/** Where an offer's enchantments go in the three lists the packet carries. */
const splitBySlot = (registry: EnchantmentRegistry, picks: readonly { enchantment: string; level: number }[]) => {
    const equipActivatedEnchants: EnchantmentInstance[] = [];
    const heldActivatedEnchants: EnchantmentInstance[] = [];
    const selfActivatedEnchants: EnchantmentInstance[] = [];

    for (const pick of picks) {
        const enchantType = bedrockEnchantType(pick.enchantment);
        // Nothing to send for an enchantment the client's registry does not
        // list. The draw still happened and taking the row still applies it;
        // the client simply cannot draw that line of the tooltip.
        if (enchantType === undefined) continue;

        const instance = { enchantType, enchantLevel: pick.level };
        const slots = registry.get(pick.enchantment)?.slots ?? [];
        if (slots.some((slot) => WORN_GROUPS.has(slot))) equipActivatedEnchants.push(instance);
        else if (slots.some((slot) => HELD_GROUPS.has(slot))) heldActivatedEnchants.push(instance);
        else selfActivatedEnchants.push(instance);
    }

    return { equipActivatedEnchants, heldActivatedEnchants, selfActivatedEnchants };
};

/**
 * Redraws one row's picks.
 *
 * `enchantingOffers` returns the cost and the one enchantment the client shows
 * as a hint, not the whole draw, because that is all the preview needs. Taking
 * the row needs the rest, and Java gets it the same way: by reseeding with
 * `seed + row` and running the same selection again. A book gives up one of
 * what was drawn, at random, when more than one was.
 * @javaSource EnchantmentMenu.getEnchantmentList
 */
export const enchantmentsForRow = (
    registry: EnchantmentRegistry,
    stack: Item,
    seed: number,
    row: number,
    cost: number
): readonly { enchantment: string; level: number }[] => {
    const random = javaRandom(seed + row);
    const drawn = [...selectEnchantments(registry, random, stack.asPredicateStack(), cost)];
    if (stack.getName() === BOOK_ITEM && drawn.length > 1) drawn.splice(random.nextInt(drawn.length), 1);
    return drawn;
};

/** One row of the table, ready to send and ready to pay for. */
export interface EnchantingRow {
    readonly cost: number;
    readonly picks: readonly { enchantment: string; level: number }[];
}

/**
 * The three rows for one stack in one table.
 *
 * @param bookshelfPower - Bookshelves around the table, clamped to
 *   {@link MAX_BOOKSHELF_POWER}.
 * @returns Exactly {@link ENCHANTING_SLOTS} rows, cheapest first. A row with a
 *   cost of zero is one the table shows empty.
 */
export const enchantingRows = (
    registry: EnchantmentRegistry,
    stack: Item,
    seed: number,
    bookshelfPower: number
): readonly EnchantingRow[] =>
    enchantingOffers(registry, stack.asPredicateStack(), { seed, bookshelfPower }).map((offer, row) => ({
        cost: offer.cost,
        picks: offer.cost <= 0 ? [] : enchantmentsForRow(registry, stack, seed, row, offer.cost)
    }));

/**
 * The rows as `PlayerEnchantOptionsPacket` carries them.
 *
 * The net ids count from one within this set, which is what the client sends
 * back to pick a row; {@link takeEnchantingRow} reads one back out.
 */
export const enchantOptionsOf = (registry: EnchantmentRegistry, rows: readonly EnchantingRow[]): ItemEnchantOption[] =>
    rows.flatMap((row, slot) =>
        row.cost <= 0
            ? []
            : [
                  {
                      cost: row.cost,
                      enchants: { slot, ...splitBySlot(registry, row.picks) },
                      // Shown in the Standard Galactic Alphabet, so it is
                      // decoration rather than information; vanilla draws it
                      // from a list of made-up words.
                      enchantName: '',
                      enchantNetId: slot + 1
                  }
              ]
    );

/**
 * Sends the three rows to one player, or clears the table when there is
 * nothing to offer.
 */
export const sendEnchantOptions = async (
    player: EnchantOptionsRecipient,
    options: readonly ItemEnchantOption[]
): Promise<void> => {
    const packet = new PlayerEnchantOptionsPacket({ options: [...options] });
    await player.send(packet);
};

/**
 * Works out the three rows for a player at a table and sends them.
 *
 * This is the whole call the interaction path needs: a right-click on a
 * `minecraft:enchanting_table` that puts a stack in the table's input slot
 * calls this, and the client draws real offers rather than the placeholders
 * its own preview would compute. It is also what has to be called again each
 * time the input slot changes, because the rows depend on the stack.
 *
 * @param stack - What is in the table's input slot, or undefined to clear it.
 */
export const showEnchantingTable = async (
    player: EnchantingPlayer,
    stack: Item | undefined,
    at: BlockPosition
): Promise<void> => {
    const registry = player.getServer().getContent().enchantments;
    if (!stack || stack.getName() === 'minecraft:air') {
        await sendEnchantOptions(player, []);
        return;
    }

    const power = await bookshelfPowerAround(player.getWorld(), at);
    const rows = enchantingRows(registry, stack, enchantmentSeedOf(player.keyed()), power);
    await sendEnchantOptions(player, enchantOptionsOf(registry, rows));
};

/** What taking a row produced. */
export interface EnchantingResult {
    readonly stack: Item;
    /** Experience levels actually spent. */
    readonly cost: number;
}

/** What a book becomes once it is enchanted. */
const ENCHANTED_BOOK = 'minecraft:enchanted_book';

/**
 * Applies one row to a stack and charges for it.
 *
 * As vanilla's table does, the player has to have the row's cost in levels,
 * unless it has infinite materials, and pays one level for the top row, two
 * for the middle and three for the bottom, down to no fewer than none. A book
 * becomes an enchanted book. The levels are spent here and the seed is
 * rerolled here, so a caller cannot enchant twice from one draw. The lapis
 * the row also costs is the caller's to spend, since it sits in a slot of the
 * caller's window.
 *
 * @param infinite - Whether the player has infinite materials, which a
 *   creative player has.
 * @returns Undefined when the row is empty, the player cannot pay, or the
 *   draw produced nothing.
 * @javaSee EnchantmentMenu.clickMenuButton
 * @javaSource Player.onEnchantmentPerformed
 */
export const takeEnchantingRow = (
    registry: EnchantmentRegistry,
    player: AdvancementPlayer,
    stack: Item,
    seed: number,
    bookshelfPower: number,
    row: number,
    infinite = false
): EnchantingResult | undefined => {
    const rows = enchantingRows(registry, stack, seed, bookshelfPower);
    const chosen = rows[row];
    if (!chosen || chosen.cost <= 0 || chosen.picks.length === 0) return undefined;

    const holder = player.getExperience();
    const level = Math.trunc(holder.getLevel());
    if (level < chosen.cost && !infinite) return undefined;
    const spent = row + 1;
    if (level - spent < 0) holder.setProgress(0);
    holder.setLevel(Math.max(0, level - spent));

    const levels = new Map(stack.getEnchantments());
    for (const pick of chosen.picks) levels.set(pick.enchantment, pick.level);

    const base = stack.getName() === BOOK_ITEM ? bookAsEnchanted(stack) : stack;
    const enchanted = base.withEnchantments(levels);
    rerollEnchantmentSeed(player.keyed());
    advancementEnchantedItem(player, enchanted, spent);

    return { stack: enchanted, cost: spent };
};

/** A book as the enchanted book it turns into, keeping what else it carries, such as a name. */
const bookAsEnchanted = (book: Item): Item => {
    const stored = storedItem(book);
    return (stored === null ? null : restoredItem({ ...stored, name: ENCHANTED_BOOK })) ?? book;
};
