/**
 * Where a player who appears in a level should be: left there, or sent to the lobby.
 *
 * The server already sends a returning player back to the level they logged out in, and
 * `levels.transfer` back to where they were in it. The hub only steps in for a new player, who
 * joins in the level `level-name` names when the lobby is another, and, with
 * `alwaysStartInLobby`, for every login outside the lobby. `levels.arrivalOf` tells a login from a
 * move between levels, which both reach the scripts as `playerSpawn`. Nothing here imports a
 * module at run time.
 */
import type { LevelArrivalCause } from '@jsprismarine/server';

/** The player dynamic property, kept in the entry level's record of a player, that says they joined before. */
export const SEEN_PROPERTY = 'hub:seen';

/** What the hub knows when a player appears in a level. */
export interface Arrival {
    /** Whether this level is the lobby. */
    readonly inLobby: boolean;
    /** Whether this level is the one `level-name` names, where a new player joins. */
    readonly inEntry: boolean;
    /** Whether the entry level has no record of the player having been there. */
    readonly firstTimeInEntry: boolean;
    /** Whether the player logged in here or a move from another level brought them. */
    readonly cause: LevelArrivalCause;
    /** The config's `alwaysStartInLobby`. */
    readonly alwaysStartInLobby: boolean;
}

/** Whether a player who appears in a level goes on to the lobby. */
export const sendsToLobby = (arrival: Arrival): boolean => {
    if (arrival.inLobby || arrival.cause !== 'join') return false;
    if (arrival.inEntry && arrival.firstTimeInEntry) return true;
    return arrival.alwaysStartInLobby;
};
