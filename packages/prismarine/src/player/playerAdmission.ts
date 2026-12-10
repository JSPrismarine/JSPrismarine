/**
 * Whether a login is let in, the same for both editions: the ban list, the allow list and the
 * player limit, each checked against the account the login proved and the primary it is linked
 * to. Each edition tells its client a refusal in its own words.
 */
import type { PlayerIdentity } from '../playerIdentity';
import type { LoginServices } from './context/ConnectionContext';

/** Why a login is turned away. */
export type LoginRefusal =
    /** The account is banned; `reason` is empty when the ban gave none. */
    | { readonly kind: 'banned'; readonly reason: string }
    /** The allow list is on and the account is not on it. */
    | { readonly kind: 'notInvited' }
    /** The server has as many players as it takes, and the account's allow list entry does not ignore that. */
    | { readonly kind: 'full' };

/**
 * Checks a login against the lists and the player limit.
 *
 * A linked account plays as its primary, so each list is read for both: a ban of either keeps the
 * login out, and an allow list entry of either lets it in. An operator entry or a ban written
 * before subjects existed is keyed by the name; claimed here, it is this account's from now on.
 * The player limit is checked last, since an allow list entry that ignores it lets its player in
 * anyway. A login that is let in is recorded in the user cache under the name it joined with, so a
 * command can name the player once they have left.
 * @param login - The lists, the sessions and the account links.
 * @param account - The account the login proved, before any link.
 * @param maxPlayers - The player limit.
 * @returns Why the login is refused, or undefined when it is let in.
 */
export const loginRefusalOf = async (
    login: Pick<LoginServices, 'sessions' | 'bans' | 'allowList' | 'permissions' | 'users' | 'links'>,
    account: PlayerIdentity,
    maxPlayers: number
): Promise<LoginRefusal | undefined> => {
    login.permissions.claimLegacy(account);
    await login.bans.claimLegacy(account);
    const primary = login.links.resolve(account);
    const players = primary === account ? [account] : [account, primary];

    for (const player of players) {
        const banned = login.bans.isBanned(player);
        if (banned !== false) return { kind: 'banned', reason: banned === true ? '' : banned };
    }
    const listed = players.map((player) => ({ name: player.name, ...(player.xuid ? { xuid: player.xuid } : {}) }));
    if (!listed.some((player) => login.allowList.allows(player))) return { kind: 'notInvited' };
    if (
        login.sessions.getSessions().length >= maxPlayers &&
        !listed.some((player) => login.allowList.ignoresPlayerLimit(player))
    ) {
        return { kind: 'full' };
    }
    login.users.remember(account);
    return undefined;
};
