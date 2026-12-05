/**
 * The accounts that have joined the server, by the name each last joined with: Java's user cache,
 * kept in `usercache.json` as vanilla keeps it.
 *
 * A command that names a player who is offline, such as `/deop Steve`, has only the name. The
 * operator list, the ban list and the permissions are filed by account, so the name has to be
 * turned into one: the cache answers with the account that last joined under it.
 *
 * Java's rules carry over. An entry lapses {@link USER_CACHE_EXPIRATION_MONTHS} months after its
 * account last joined, a lookup that finds a lapsed entry drops it, and the file keeps the
 * {@link USER_CACHE_LIMIT} entries used most recently. A name is matched without regard to case,
 * as Java's are. Java keeps one account per name; a name here can be held by one account of each
 * kind, since an Xbox account, a Java account and an offline name of the same spelling are three
 * players.
 */
import type { PlayerIdentity } from '../playerIdentity';
import type { Subject } from './Subject';
import { sameSubject, subjectId, subjectKey } from './Subject';

/** One account the cache holds. */
export interface CachedUser {
    /** The name the account last joined with. */
    readonly name: string;
    /** Who the account is to the permission files. */
    readonly subject: Subject;
    /** The login UUID the account last joined with. */
    readonly uuid: string;
    /** When the entry lapses, in milliseconds since the epoch. */
    readonly expiresAt: number;
}

/** Where the cache's entries are kept between starts. */
export interface UserCacheStore {
    /** Every entry, most recently used first. */
    load(): Promise<readonly CachedUser[]>;
    /** Replaces every entry, most recently used first. */
    save(users: readonly CachedUser[]): Promise<void>;
}

/** What a test may replace in the cache. */
export interface UserCacheOptions {
    /** Now, in milliseconds since the epoch. Defaults to `Date.now`. */
    readonly now?: () => number;
    /** Told of a save that failed. A failed save is not retried until the next change. */
    readonly onSaveError?: (error: unknown) => void;
}

/**
 * How many entries the file keeps.
 * @javaSource CachedUserNameToIdResolver.GAMEPROFILES_MRU_LIMIT
 */
export const USER_CACHE_LIMIT = 1000;

/**
 * How many months an entry lasts after its account last joined.
 * @javaSource CachedUserNameToIdResolver.GAMEPROFILES_EXPIRATION_MONTHS
 */
export const USER_CACHE_EXPIRATION_MONTHS = 1;

/** A held entry and when it was last used, as a count of uses across the cache. */
interface Held {
    readonly user: CachedUser;
    lastAccess: number;
}

/** The key a name is matched under. Java lowers it in the root locale; JavaScript's lowering is that. */
const nameKey = (name: string): string => name.toLowerCase();

/**
 * When an entry made at `now` lapses: the same day and time, a month later. A month with no such
 * day ends the entry on its last day, as Java's `Calendar.add` does.
 * @javaSee CachedUserNameToIdResolver.addInternal
 */
export const expiryFrom = (now: number): number => {
    const date = new Date(now);
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + USER_CACHE_EXPIRATION_MONTHS);
    const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(day, lastDay));
    return date.getTime();
};

/**
 * The accounts that have joined, by name and by account.
 */
export class UserCache {
    private readonly store: UserCacheStore;
    private readonly now: () => number;
    private readonly onSaveError: (error: unknown) => void;
    /** Every entry, by {@link subjectId}. */
    private readonly users = new Map<string, Held>();
    /** The count {@link Held.lastAccess} takes from: each use takes the next. */
    private operations = 0;
    /** The save in flight, which the next one waits behind. */
    private saving: Promise<void> = Promise.resolve();
    /**
     * Whether a lookup changed the order of use since the last save. Java writes the order only
     * with a login or a lapsed entry, so a restart forgets the lookups since; the order is written
     * on unload instead, so the entries the file drops first stay the ones used least recently.
     */
    private reordered = false;

    public constructor(store: UserCacheStore, options: UserCacheOptions = {}) {
        this.store = store;
        this.now = options.now ?? Date.now;
        this.onSaveError = options.onSaveError ?? (() => {});
    }

    /**
     * Reads the entries from the store, replacing any held. The first entry is the most recently
     * used, so it is taken last and gets the highest use.
     * @javaSee CachedUserNameToIdResolver.load
     * @group Lifecycle
     */
    public async load(): Promise<void> {
        const users = await this.store.load();
        this.users.clear();
        for (const user of users.toReversed()) this.hold(user);
    }

    /**
     * Lets go of every entry, once the saves already started have finished and the order of use
     * the lookups left is written.
     */
    public async unload(): Promise<void> {
        if (this.reordered) this.save();
        await this.saving;
        this.users.clear();
    }

    /** Waits for the saves already started. */
    public flush(): Promise<void> {
        return this.saving;
    }

    /**
     * Records an account that joined, under the name it joined with, for another month. Another
     * account of the same kind that held the name gives it up, since a name belongs to one
     * account of a kind at a time: the older entry would only name a player who has since been
     * renamed. The file is written behind any write already started.
     * @param identity - Who joined, as the login proved them, before any account link.
     * @javaSee CachedUserNameToIdResolver.add
     */
    public remember(identity: Pick<PlayerIdentity, 'name' | 'uuid' | 'subject'>): void {
        const key = nameKey(identity.name);
        for (const [id, { user }] of this.users) {
            if (
                user.subject.kind === identity.subject.kind &&
                nameKey(user.name) === key &&
                !sameSubject(user.subject, identity.subject)
            ) {
                this.users.delete(id);
            }
        }
        this.hold({
            name: identity.name,
            subject: identity.subject,
            uuid: identity.uuid,
            expiresAt: expiryFrom(this.now())
        });
        this.save();
    }

    /**
     * The accounts that last joined under a name, matched without regard to case: none, one, or
     * one of each kind. A lapsed entry is dropped and the file written without it.
     * @param name - The name to look up.
     * @returns The accounts, each counted as used now.
     * @javaSee CachedUserNameToIdResolver.get(Ljava/lang/String;)Ljava/util/Optional;
     */
    public named(name: string): CachedUser[] {
        const key = nameKey(name);
        return this.use(([, { user }]) => nameKey(user.name) === key);
    }

    /**
     * The entry of one account, unless it has lapsed. A lapsed entry is dropped and the file
     * written without it.
     * @param subject - The account.
     * @returns The entry, counted as used now, or undefined when the account has none.
     * @javaSee CachedUserNameToIdResolver.get(Ljava/util/UUID;)Ljava/util/Optional;
     */
    public of(subject: Subject): CachedUser | undefined {
        const id = subjectId(subject);
        return this.use(([key]) => key === id)[0];
    }

    /**
     * The accounts an id names: an Xbox Live account by its XUID, a Java Edition account by its
     * profile UUID, or any account by the login UUID it last joined with. An offline player's name
     * is not an id here; {@link UserCache.named} finds it. A lapsed entry is dropped and the file
     * written without it.
     * @param id - The XUID or UUID.
     * @returns The accounts, each counted as used now.
     */
    public withId(id: string): CachedUser[] {
        return this.use(
            ([, { user }]) => user.uuid === id || (user.subject.kind !== 'offline' && subjectKey(user.subject) === id)
        );
    }

    /** The live entries `matches` accepts, each counted as used; lapsed ones are dropped. */
    private use(matches: (entry: [string, Held]) => boolean): CachedUser[] {
        const now = this.now();
        const found: CachedUser[] = [];
        let lapsed = false;
        for (const entry of this.users) {
            if (!matches(entry)) continue;
            const [id, held] = entry;
            if (now >= held.user.expiresAt) {
                this.users.delete(id);
                lapsed = true;
                continue;
            }
            held.lastAccess = ++this.operations;
            this.reordered = true;
            found.push(held.user);
        }
        if (lapsed) this.save();
        return found;
    }

    /** Holds an entry as the one used most recently, replacing the account's previous entry. */
    private hold(user: CachedUser): void {
        this.users.set(subjectId(user.subject), { user, lastAccess: ++this.operations });
    }

    /**
     * The {@link USER_CACHE_LIMIT} entries used most recently, most recent first.
     * @javaSource CachedUserNameToIdResolver.getTopMRUProfiles
     */
    private mostRecentlyUsed(): CachedUser[] {
        return [...this.users.values()]
            .sort((a, b) => b.lastAccess - a.lastAccess)
            .slice(0, USER_CACHE_LIMIT)
            .map(({ user }) => user);
    }

    /**
     * Writes the entries behind the write already started. The entries are taken when the write
     * starts, so a burst of changes is written by the last write as it stands then.
     * @javaSee CachedUserNameToIdResolver.save
     */
    private save(): void {
        this.saving = this.saving
            .then(() => {
                this.reordered = false;
                return this.store.save(this.mostRecentlyUsed());
            })
            .catch((error: unknown) => this.onSaveError(error));
    }
}
