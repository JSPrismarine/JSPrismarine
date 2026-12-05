import { describe, expect, it } from 'vitest';

import type { CachedUser, UserCacheStore } from './UserCache';
import { expiryFrom, USER_CACHE_LIMIT, UserCache } from './UserCache';

const NOON = Date.parse('2026-12-02T12:00:00Z');

const xboxSteve = {
    name: 'Steve',
    uuid: 'uuid-xbox-steve',
    subject: { kind: 'xbox', xuid: '2535400000000001' }
} as const;
const javaSteve = {
    name: 'Steve',
    uuid: 'uuid-java-steve',
    subject: { kind: 'java', uuid: 'uuid-java-steve' }
} as const;
const offlineAlex = { name: 'Alex', uuid: 'uuid-alex', subject: { kind: 'offline', name: 'Alex' } } as const;

/** A cache over a store that keeps each save, on a clock the test moves. */
const setUp = (stored: readonly CachedUser[] = []) => {
    const saves: (readonly CachedUser[])[] = [];
    const store: UserCacheStore = { load: async () => stored, save: async (users) => void saves.push(users) };
    let now = NOON;
    const cache = new UserCache(store, { now: () => now });
    return { cache, saves, advance: (ms: number) => (now += ms) };
};

describe('UserCache', () => {
    it('finds an account that joined by its name in any case, and by its account', async () => {
        const { cache, saves } = setUp();

        cache.remember(xboxSteve);
        await cache.flush();

        expect(cache.named('sTEVE').map(({ subject }) => subject)).toEqual([xboxSteve.subject]);
        expect(cache.of(xboxSteve.subject)).toMatchObject({ name: 'Steve', uuid: 'uuid-xbox-steve' });
        expect(cache.named('Alex')).toEqual([]);
        expect(saves.at(-1)?.map(({ name }) => name)).toEqual(['Steve']);
    });

    it('keeps one account of each kind under a name, the one that joined under it last', async () => {
        const { cache } = setUp();
        const renamed = { ...xboxSteve, subject: { kind: 'xbox', xuid: '2535400000000002' } } as const;

        cache.remember(xboxSteve);
        cache.remember(javaSteve);
        cache.remember(renamed);

        expect(cache.named('Steve').map(({ subject }) => subject)).toEqual([javaSteve.subject, renamed.subject]);
        expect(cache.of(xboxSteve.subject)).toBeUndefined();
    });

    it("finds an account by its XUID, its Java profile UUID or its login UUID, but not an offline player's name", () => {
        const { cache } = setUp();

        cache.remember(xboxSteve);
        cache.remember(javaSteve);
        cache.remember(offlineAlex);

        expect(cache.withId('2535400000000001').map(({ subject }) => subject)).toEqual([xboxSteve.subject]);
        expect(cache.withId('uuid-xbox-steve').map(({ subject }) => subject)).toEqual([xboxSteve.subject]);
        expect(cache.withId('uuid-java-steve').map(({ subject }) => subject)).toEqual([javaSteve.subject]);
        expect(cache.withId('uuid-alex').map(({ subject }) => subject)).toEqual([offlineAlex.subject]);
        expect(cache.withId('Alex')).toEqual([]);
    });

    it('moves an account to the name it joined with last', () => {
        const { cache } = setUp();

        cache.remember(xboxSteve);
        cache.remember({ ...xboxSteve, name: 'Stephen' });

        expect(cache.named('Steve')).toEqual([]);
        expect(cache.named('Stephen').map(({ subject }) => subject)).toEqual([xboxSteve.subject]);
    });

    it('lets an entry lapse a month after its account joined, and drops it from the file', async () => {
        const { cache, saves, advance } = setUp();
        cache.remember(xboxSteve);
        cache.remember(offlineAlex);
        await cache.flush();

        advance(expiryFrom(NOON) - NOON - 1);
        expect(cache.named('Steve')).toHaveLength(1);
        advance(1);
        expect(cache.named('Steve')).toEqual([]);
        await cache.flush();

        expect(saves.at(-1)?.map(({ name }) => name)).toEqual(['Alex']);
    });

    it('writes the most recently used first, and no more than the limit', async () => {
        const { cache, saves } = setUp();
        for (let index = 0; index <= USER_CACHE_LIMIT; index++) {
            cache.remember({
                name: `P${index}`,
                uuid: `uuid-${index}`,
                subject: { kind: 'offline', name: `P${index}` }
            });
        }
        // Looked up, the first player is the most recently used.
        cache.named('P0');
        cache.remember(offlineAlex);
        await cache.flush();

        const written = saves.at(-1)!.map(({ name }) => name);
        expect(written).toHaveLength(USER_CACHE_LIMIT);
        expect(written.slice(0, 2)).toEqual(['Alex', 'P0']);
        expect(written).not.toContain('P1');
    });

    it('reads the first entry of the store as the most recently used', async () => {
        const later = expiryFrom(NOON);
        const { cache, saves } = setUp([
            { name: 'Alex', subject: offlineAlex.subject, uuid: offlineAlex.uuid, expiresAt: later },
            { name: 'Steve', subject: xboxSteve.subject, uuid: xboxSteve.uuid, expiresAt: later }
        ]);
        await cache.load();

        cache.remember(javaSteve);
        await cache.flush();

        expect(saves.at(-1)?.map(({ subject }) => subject.kind)).toEqual(['java', 'offline', 'xbox']);
    });
    it('writes the order lookups left when it unloads, so a restart drops the least recently used first', async () => {
        const { cache, saves } = setUp();
        cache.remember(xboxSteve);
        cache.remember(offlineAlex);
        await cache.flush();
        const written = saves.length;

        cache.named('Steve');
        await cache.unload();

        expect(saves).toHaveLength(written + 1);
        expect(saves.at(-1)?.map(({ name }) => name)).toEqual(['Steve', 'Alex']);

        // Nothing looked up since, so nothing to write.
        await cache.unload();
        expect(saves).toHaveLength(written + 1);
    });
});

describe('expiryFrom', () => {
    it('is the same time a month later, or the last day of a shorter month', () => {
        expect(new Date(expiryFrom(Date.parse('2026-12-02T12:00:00Z'))).toISOString()).toBe('2027-01-02T12:00:00.000Z');
        expect(new Date(expiryFrom(Date.parse('2027-01-31T08:30:00Z'))).toISOString()).toBe('2027-02-28T08:30:00.000Z');
    });
});
