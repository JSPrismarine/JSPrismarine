import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { formatExpiry, parseExpiry, userCacheFile } from './userCacheFile';

describe('userCacheFile', () => {
    let directory: string;
    let file: string;

    beforeEach(() => {
        directory = mkdtempSync(path.join(tmpdir(), 'jsprismarine-user-cache-'));
        file = path.join(directory, 'usercache.json');
    });

    afterEach(() => rmSync(directory, { recursive: true, force: true }));

    it('reads back what it writes, in order', async () => {
        const store = userCacheFile(file);
        const expiresAt = Date.parse('2027-01-02T12:00:00Z');
        const users = [
            { name: 'Steve', subject: { kind: 'xbox', xuid: '2535400000000001' }, uuid: 'u1', expiresAt },
            { name: 'Alex', subject: { kind: 'offline', name: 'Alex' }, uuid: 'u2', expiresAt }
        ] as const;

        await store.save(users);

        expect(await store.load()).toEqual(users);
        expect(readFileSync(file, 'utf8')).toContain('"expiresOn": "2027-01-02 12:00:00 +0000"');
    });

    it('reads nothing from a missing file, and skips entries it cannot use', async () => {
        expect(await userCacheFile(file).load()).toEqual([]);

        writeFileSync(
            file,
            JSON.stringify([
                { name: 'Steve', kind: 'xbox', id: '1', uuid: 'u1', expiresOn: 'next month' },
                { name: 'Alex', kind: 'bedrock', id: 'Alex', uuid: 'u2', expiresOn: '2027-01-02 12:00:00 +0000' },
                { name: 'Kai', kind: 'offline', id: 'Kai', uuid: 'u3', expiresOn: '2027-01-02 12:00:00 +0000' }
            ])
        );

        expect((await userCacheFile(file).load()).map(({ name }) => name)).toEqual(['Kai']);
    });
});

describe('expiry dates', () => {
    it("reads Java's format in any offset", () => {
        const utc = Date.parse('2027-01-02T12:00:00Z');

        expect(parseExpiry('2027-01-02 13:00:00 +0100')).toBe(utc);
        expect(parseExpiry('2027-01-02 07:30:00 -0430')).toBe(utc);
        expect(parseExpiry(formatExpiry(utc))).toBe(utc);
        expect(parseExpiry('2027-01-02T12:00:00Z')).toBeUndefined();
    });
});
