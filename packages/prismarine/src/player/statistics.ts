/**
 * A player's statistics: how much of each thing Java counts the player has done, kept from their
 * first join, which a Java client's statistics screen shows.
 *
 * The statistics are the ones this server awards a player's scores for (`playerScores.ts`): the
 * play time and the other timers, the deaths and the kills. Each is kept by its criterion name,
 * such as `minecraft.custom:minecraft.play_time`, which is the name a scoreboard counts it by.
 *
 * As with advancement progress (`advancement/progress.ts`), the totals live in a map keyed by the
 * player's key rather than on the player, from the load at join to the save at leave, and go into
 * the player data record beside the progress.
 */
import { criterionByName } from '@jsprismarine/commands/criteria';

import type { PlayerKeySource } from '../keyedPlayer';
import { playerKeyFrom } from '../keyedPlayer';
import { isRecord } from '../utils/isRecord';

/** One statistic and its total, by the statistic type and its entry, each a Java id. */
export interface ShownStatistic {
    /** The statistic type, such as `minecraft:custom`. */
    readonly type: string;
    /** The entry of the type's registry, such as `minecraft:play_time`. */
    readonly stat: string;
    readonly value: number;
}

/** The largest total Java keeps, the most an `int` holds. */
const MAX_TOTAL = 2_147_483_647;

const stores = new Map<string, Map<string, number>>();

/** The player's totals, created empty on first ask, as a first join starts from nothing. */
const totalsOf = (player: PlayerKeySource): Map<string, number> => {
    const key = playerKeyFrom(player);
    const held = stores.get(key);
    if (held !== undefined) return held;
    const created = new Map<string, number>();
    stores.set(key, created);
    return created;
};

/**
 * Adds to one of a player's statistics.
 * @param player - The player.
 * @param criterion - The statistic's criterion name, such as `minecraft.custom:minecraft.deaths`.
 * @param amount - How much to add.
 * @javaSee StatsCounter.increment
 */
export const awardStatistic = (player: PlayerKeySource, criterion: string, amount = 1): void => {
    const totals = totalsOf(player);
    totals.set(criterion, Math.min(MAX_TOTAL, (totals.get(criterion) ?? 0) + amount));
};

/**
 * Sets one of a player's statistics back to 0, as a death does the time since death.
 * @javaSee ServerPlayer.resetStat
 */
export const resetStatistic = (player: PlayerKeySource, criterion: string): void => {
    totalsOf(player).delete(criterion);
};

/**
 * A player's statistics, each by its type and entry, as a statistics screen lists them.
 * @param player - The player.
 * @returns Every statistic the player has a total for.
 */
export const shownStatistics = (player: PlayerKeySource): ShownStatistic[] =>
    [...totalsOf(player)].flatMap(([name, value]) => {
        const criterion = criterionByName(name);
        return criterion?.kind === 'statistic' ? [{ type: criterion.type, stat: criterion.stat, value }] : [];
    });

/**
 * Replaces a player's statistics with what was stored. A total that is not a whole number from 0
 * is dropped, and the rest still load.
 * @param player - The player.
 * @param stored - The record's statistics, or undefined for a player who has none.
 */
export const loadStatistics = (player: PlayerKeySource, stored: unknown): void => {
    const totals = new Map<string, number>();
    if (isRecord(stored)) {
        for (const [name, value] of Object.entries(stored)) {
            if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
                totals.set(name, Math.min(MAX_TOTAL, value));
            }
        }
    }
    stores.set(playerKeyFrom(player), totals);
};

/** Lets go of a player's statistics, once they are saved, for a player who is leaving. */
export const forgetStatistics = (player: PlayerKeySource): void => {
    stores.delete(playerKeyFrom(player));
};

/**
 * The player's statistics in the shape the player data record stores: each total by its
 * criterion name.
 */
export const storedStatistics = (player: PlayerKeySource): Readonly<Record<string, number>> =>
    Object.fromEntries(totalsOf(player));
