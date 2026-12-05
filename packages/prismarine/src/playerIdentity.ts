/**
 * Who a player is, as the server tells one account from another.
 *
 * A login names a player three ways, and they do not always agree.
 *
 * - The name. On an offline-mode server it is whatever the client typed. On an online-mode server
 *   it is the gamertag from the verified token, which the account owner can change.
 * - The XUID. On an online-mode server it is the verified Xbox Live id. On an offline-mode server
 *   it is a claim the client may leave empty or make up.
 * - The UUID. On an online-mode server it is the token's `leguuid`, or one derived from the
 *   XUID, and so fixed for the account. On an offline-mode server it is the client's
 *   `SelfSignedId`, which each client install draws at random: the same name logging in from a
 *   second device arrives with a second UUID, and two names can send the same one.
 *
 * {@link playerKeyOf} picks the one the server keys per-player services and the saved record by.
 * {@link sameAccount} is the wider test a login uses to find the sessions it replaces, so that no
 * two live players share any of the three. The {@link Subject} beside them is what permissions,
 * operator entries and bans are filed by: the verified XUID, or the name on an offline-mode server.
 */
import { offlineUuid } from '@jsprismarine/protocol/java/javaIdentity';

import type { Subject } from './identity/Subject';
import { sameSubject } from './identity/Subject';

/** The three names a login gives a player. */
export interface PlayerIdentity {
    /** The display name. */
    readonly name: string;
    /** The Xbox Live id, or an empty string when the login carried none. */
    readonly xuid: string;
    /** The protocol identity, as a UUID string. */
    readonly uuid: string;
    /** Who the player is to the permission files: see {@link Subject}. */
    readonly subject: Subject;
    /**
     * The account the player logged in with, when a link made them play as another: see
     * `AccountLinks`. The other fields are then the primary account's.
     */
    readonly linkedFrom?: Subject;
}

/**
 * The key per-player services and the saved player record use: the XUID, or the name when there
 * is no XUID.
 *
 * Not the UUID. On an offline-mode server the UUID is drawn per client install, so a returning
 * player on another device would not find their own record, while the name is what they type
 * each time. On an online-mode server the XUID is the verified account and survives a gamertag
 * change, and the UUID is derived from it, so the two give the same answer. The record has been
 * filed under this key since before services existed, and keeping one key for both means a
 * service and the record can never disagree about whose state they hold.
 *
 * A Java Edition account has no XUID, and its name may be a Bedrock player's too, so it is keyed
 * by its profile UUID, under a `java:` prefix no name can carry. On an offline-mode server that
 * UUID is the one vanilla derives from the name, so a returning Java player finds their record.
 *
 * Unique among live players because {@link sameAccount} matches on the key as well as the name and
 * the XUID.
 * @param identity - The player's name, XUID and, where known, subject.
 * @returns The XUID when there is one, a Java account's UUID, otherwise the name.
 */
export const playerKeyOf = ({
    name,
    xuid,
    subject
}: Pick<PlayerIdentity, 'name' | 'xuid'> & Partial<Pick<PlayerIdentity, 'subject'>>): string => {
    if (xuid) return xuid;
    if (subject?.kind === 'java') return `java:${subject.uuid}`;
    if (subject?.kind === 'offline' && subject.edition === 'java') return `java:${offlineUuid(subject.name)}`;
    return name;
};

/** Whether the login came from a Java Edition client, as its subject records. */
export const isJavaLogin = ({ subject }: Pick<PlayerIdentity, 'subject'>): boolean =>
    subject.kind === 'java' || (subject.kind === 'offline' && subject.edition === 'java');

/**
 * Whether two identities belong to the same account, for the purpose of letting only one of them
 * be live at a time.
 *
 * Any one of the three is enough. The name and XUID cover {@link playerKeyOf} for most logins, and
 * the key itself is compared too: an offline login named `123` with no XUID has the key of a
 * player whose XUID is `123`, and the two would read and write one saved record. The UUID is what
 * the player list and the operator list are keyed by, so two live players sharing one would
 * collide there. An empty XUID matches nothing: every player on an offline-mode server has one.
 *
 * A Java login and a Bedrock login are different accounts even when they share a name, unless a
 * link made them one, so the name and XUID are compared only within one edition.
 * @param a - One identity.
 * @param b - The other.
 * @returns True when the two share a name, a non-empty XUID, a UUID or a {@link playerKeyOf} key.
 */
export const sameAccount = (a: PlayerIdentity, b: PlayerIdentity): boolean => {
    // Two accounts a sign-in vouched for are the same only as the same subject: a Java player and a
    // Bedrock player may share a name and both play. A link makes both logins the primary's subject.
    if (a.subject.kind !== 'offline' && b.subject.kind !== 'offline') {
        return sameSubject(a.subject, b.subject) || a.uuid === b.uuid;
    }
    // A Java player and a Bedrock player of one name on an offline-mode server have their own
    // records, so only what the player list and the record are keyed by can collide.
    if (isJavaLogin(a) !== isJavaLogin(b)) {
        return a.uuid === b.uuid || playerKeyOf(a) === playerKeyOf(b);
    }
    return (
        a.name === b.name ||
        (a.xuid !== '' && a.xuid === b.xuid) ||
        a.uuid === b.uuid ||
        playerKeyOf(a) === playerKeyOf(b)
    );
};

/**
 * {@link playerKeyOf} for a player object, whose `getXUID` answers null for no XUID.
 * @param player - The player.
 * @returns The player's key.
 */
export const keyOfPlayer = (player: { getName(): string; getXUID(): string | null; getSubject?(): Subject }): string =>
    playerKeyOf({ name: player.getName(), xuid: player.getXUID() ?? '', subject: player.getSubject?.() });
