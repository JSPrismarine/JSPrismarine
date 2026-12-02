/**
 * `usercache.json`: the accounts that have joined, most recently used first, beside the ban list
 * and the operators.
 *
 * ```json
 * [{ "name": "Steve", "kind": "xbox", "id": "<xuid>", "uuid": "<login uuid>", "expiresOn": "2027-01-02 12:00:00 +0000" }]
 * ```
 *
 * The server owns the file and rewrites it whole, as Java does.
 */
import type { UserCacheEntry } from '../config/JsonConfigTypes';
import { parseConfigDocument } from '../config/ConfigDocument';
import { readJsonFile, writeJsonFile } from '../config/JsonFile';
import { subjectEntryOf, subjectOfEntry } from '../config/subjectEntry';
import { isRecord } from '../utils/isRecord';
import type { CachedUser, UserCacheStore } from './UserCache';

/** The file's name in the server's directory. */
export const USER_CACHE_FILE = 'usercache.json';

const pad = (value: number): string => String(value).padStart(2, '0');

/**
 * A time as Java's `yyyy-MM-dd HH:mm:ss Z` spells it, in UTC.
 * @javaSee CachedUserNameToIdResolver.createDateFormat
 */
export const formatExpiry = (time: number): string => {
    const date = new Date(time);
    return (
        `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ` +
        `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} +0000`
    );
};

const EXPIRY = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/;

/**
 * The time a `yyyy-MM-dd HH:mm:ss Z` string names, in any offset, or undefined when it names none.
 */
export const parseExpiry = (text: string): number | undefined => {
    const match = EXPIRY.exec(text);
    if (match === null) return undefined;
    const [, year, month, day, hours, minutes, seconds, sign, offsetHours, offsetMinutes] = match;
    const local = Date.UTC(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hours),
        Number(minutes),
        Number(seconds)
    );
    // A clock ahead of UTC reads a later hour than UTC does at the same moment.
    const offset = (Number(offsetHours) * 60 + Number(offsetMinutes)) * 60_000;
    return sign === '-' ? local + offset : local - offset;
};

/**
 * The entry a line of the file holds, or undefined for one that is not an entry. Java drops a line
 * whose date does not parse, and so does this.
 * @javaSee CachedUserNameToIdResolver.readGameProfile
 */
const userOf = (entry: unknown): CachedUser | undefined => {
    if (!isRecord(entry) || typeof entry.name !== 'string' || typeof entry.uuid !== 'string') return undefined;
    if (typeof entry.expiresOn !== 'string') return undefined;
    const subject = subjectOfEntry(entry);
    const expiresAt = parseExpiry(entry.expiresOn);
    if (subject === undefined || expiresAt === undefined) return undefined;
    return { name: entry.name, subject, uuid: entry.uuid, expiresAt };
};

/** A cached account as the file writes it. */
const entryOf = (user: CachedUser): UserCacheEntry => ({
    name: user.name,
    ...subjectEntryOf(user.subject),
    uuid: user.uuid,
    expiresOn: formatExpiry(user.expiresAt)
});

/**
 * The cache kept in a file.
 * @param path - The file, which a first save creates.
 * @returns The store.
 */
export const userCacheFile = (path: string): UserCacheStore => ({
    load: async () => {
        const users = (await readJsonFile(path, '[]')).get([]);
        return Array.isArray(users) ? users.flatMap((entry: unknown) => userOf(entry) ?? []) : [];
    },
    save: async (users) => {
        await writeJsonFile(path, parseConfigDocument(`${JSON.stringify(users.map(entryOf), null, 4)}\n`));
    }
});
