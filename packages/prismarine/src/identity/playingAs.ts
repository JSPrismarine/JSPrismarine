/**
 * Who cached accounts are to the permission files: an account linked to another plays as that
 * account, so `/perms`, `/op` and `/deop` change the record its logins read, not one under its own
 * subject that nothing reads.
 */
import type { NamedSubject } from '../permission/PermissionManager';
import type { AccountLinks } from './AccountLinks';
import { subjectId } from './Subject';
import type { CachedUser } from './UserCache';

/**
 * The players cached accounts log in as, each once: a linked account as the account it is linked
 * to, by that account's name, and any other as itself.
 * @param links - The account links, which say whom a linked account plays as while linking is on.
 * @param users - The cached accounts, in the order to answer them.
 * @returns The players, with an account two cached ones resolve to listed once.
 */
export const playingAs = (links: Pick<AccountLinks, 'resolve'>, users: readonly CachedUser[]): NamedSubject[] => {
    const players = new Map<string, NamedSubject>();
    for (const user of users) {
        const { subject, name } = links.resolve({ name: user.name, xuid: '', uuid: user.uuid, subject: user.subject });
        const id = subjectId(subject);
        if (!players.has(id)) players.set(id, { subject, name });
    }
    return [...players.values()];
};
