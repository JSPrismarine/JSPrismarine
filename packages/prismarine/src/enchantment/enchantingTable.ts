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
import { bookshelfPowerAround } from './bookshelves';
import type { BookshelfWorld } from './bookshelves';
import { randomOf } from '../utils/Random';
import type { KeyedPlayer, PlayerKeySource } from '../keyedPlayer';
import { playerKeyFrom } from '../keyedPlayer';
import type Server from '../Server';
import type { OpenBlockContainer } from '../player/PlayerSession';
import type { SessionPresenter, ShownEnchantOffer } from '../player/presenter/SessionPresenter';
import type { World } from '../world/World';

/** Who is shown a table's rows: the session whose presenter draws them, and the key its seed is kept under. */
export interface EnchantOffersViewer extends Pick<AdvancementPlayer, 'keyed'> {
    readonly presenter: Pick<SessionPresenter, 'showEnchantOffers'>;
}

/**
 * What the table reads of the player at it: the session the rows go to, the world its bookshelves
 * stand in, the key its seed is kept under, and the experience a row costs.
 */
export interface EnchantingPlayer extends AdvancementPlayer, EnchantOffersViewer {
    readonly presenter: Pick<SessionPresenter, 'showEnchantOffers' | 'showAdvancementEarned'>;
    getWorld(): AnnouncingWorld & BookshelfWorld;
}

/** An enchanting table always shows three rows, even when some of them are empty. */
export const ENCHANTING_SLOTS = 3;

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
    /** The one enchantment the table shows as the row's hint, or undefined for an empty row. */
    readonly clue?: { readonly enchantment: string; readonly level: number };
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
        ...(offer.clue === undefined ? {} : { clue: offer.clue }),
        picks: offer.cost <= 0 ? [] : enchantmentsForRow(registry, stack, seed, row, offer.cost)
    }));

/**
 * The rows as a presenter shows them: each pick with the slot groups it works in, which Bedrock's
 * tooltip sorts them by.
 */
export const shownEnchantOffersOf = (
    registry: EnchantmentRegistry,
    rows: readonly EnchantingRow[]
): ShownEnchantOffer[] =>
    rows.map((row) => ({
        cost: row.cost,
        ...(row.clue === undefined ? {} : { clue: row.clue }),
        picks: row.picks.map((pick) => ({ ...pick, slots: registry.get(pick.enchantment)?.slots ?? [] }))
    }));

/**
 * The blocks around a table as the bookshelf count reads them, from loaded chunks only. A block
 * whose chunk is not loaded reads as air, so it holds no shelf: the count never loads a chunk.
 */
const loadedShelves = (world: Pick<World, 'loadedBlockAt'>): BookshelfWorld => ({
    getBlockState: async (x, y, z) => ({ name: world.loadedBlockAt(x, y, z)?.name ?? 'minecraft:air' })
});

/**
 * Redraws an open enchanting table's three rows for whatever is now in it, and shows them.
 *
 * Called when the table opens and after anything moved into or out of it, because the rows are
 * a function of the stack. The bookshelf power is worked out here and kept on the window, so
 * that the rows the player is shown and the row a take later applies are drawn from the same
 * number rather than from two walks of the same bookshelves.
 *
 * @param viewer - Who is shown the rows, and whose seed draws them.
 * @param open - The open table.
 * @param enchantments - The server's enchantments, which the rows are drawn from.
 * @param world - The world the table stands in, whose loaded blocks hold the bookshelves.
 * @javaSee EnchantmentMenu.slotsChanged
 */
export const refreshEnchantOptions = async (
    viewer: EnchantOffersViewer,
    open: OpenBlockContainer,
    enchantments: EnchantmentRegistry,
    world: Pick<World, 'loadedBlockAt'>
): Promise<void> => {
    const seed = enchantmentSeedOf(viewer.keyed());
    const stack = open.inputs[0];
    if (stack === null || stack === undefined || stack.getName() === 'minecraft:air') {
        await viewer.presenter.showEnchantOffers(open, [], seed);
        return;
    }

    open.bookshelfPower = await bookshelfPowerAround(loadedShelves(world), {
        x: open.position.getX(),
        y: open.position.getY(),
        z: open.position.getZ()
    });

    const rows = enchantingRows(enchantments, stack, seed, open.bookshelfPower);
    await viewer.presenter.showEnchantOffers(open, shownEnchantOffersOf(enchantments, rows), seed);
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
 * @param settle - Runs the charge: the levels, the seed's reroll and the
 *   `enchanted_item` trigger. By default it runs them at once. A caller that
 *   may still refuse the take passes its own and runs them once it will not.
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
    infinite = false,
    settle: (charge: () => void) => void = (charge) => charge()
): EnchantingResult | undefined => {
    const rows = enchantingRows(registry, stack, seed, bookshelfPower);
    const chosen = rows[row];
    if (!chosen || chosen.cost <= 0 || chosen.picks.length === 0) return undefined;

    const holder = player.getExperience();
    if (Math.trunc(holder.getLevel()) < chosen.cost && !infinite) return undefined;
    const spent = row + 1;

    const levels = new Map(stack.getEnchantments());
    for (const pick of chosen.picks) levels.set(pick.enchantment, pick.level);

    const base = stack.getName() === BOOK_ITEM ? bookAsEnchanted(stack) : stack;
    const enchanted = base.withEnchantments(levels);
    settle(() => {
        const level = Math.trunc(holder.getLevel());
        if (level - spent < 0) holder.setProgress(0);
        holder.setLevel(Math.max(0, level - spent));
        rerollEnchantmentSeed(player.keyed());
        advancementEnchantedItem(player, enchanted, spent);
    });

    return { stack: enchanted, cost: spent };
};

/** A book as the enchanted book it turns into, keeping what else it carries, such as a name. */
const bookAsEnchanted = (book: Item): Item => {
    const stored = storedItem(book);
    return (stored === null ? null : restoredItem({ ...stored, name: ENCHANTED_BOOK })) ?? book;
};
