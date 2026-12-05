import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { PrismarineServerErrors } from '@jsprismarine/errors/prismarine/server';
import { afterEach, describe, expect, it } from 'vitest';

import type { PlayerStoreFiles, StoredPack } from './PlayerStore';
import { PLAYER_STORE_ENTRY_BYTES, PLAYER_STORE_PACK_BYTES, PlayerStore } from './PlayerStore';
import { playerStoreFiles } from './playerStoreFiles';

const shop = { uuid: 'aaaaaaaa-0000-4000-8000-000000000001', name: 'Shop' };
const quests = { uuid: 'bbbbbbbb-0000-4000-8000-000000000002', name: 'Quests' };
const steve = '2535400000000000';
const alex = 'java:0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';

/** A store over files that keep what they are given, and fail while `failing` is set. */
const setUp = (loaded: StoredPack[] = []) => {
    const saved: StoredPack[] = [];
    const state = { failing: false };
    const files: PlayerStoreFiles = {
        load: async () => loaded,
        save: async (pack) => {
            if (state.failing) throw new Error('disk full');
            saved.push(structuredClone(pack));
        }
    };
    return { store: new PlayerStore(files), saved, state };
};

/** A JSON string of `length` characters. */
const textOf = (length: number): string => JSON.stringify('x'.repeat(length - 2));

describe('PlayerStore', () => {
    it("keeps each pack's entries for each player apart", () => {
        const { store } = setUp();
        store.set(shop, steve, 'coins', '12');
        store.set(quests, steve, 'coins', '"quest coins"');
        store.set(shop, alex, 'coins', '3');

        expect(store.get(shop, steve, 'coins')).toBe('12');
        expect(store.get(quests, steve, 'coins')).toBe('"quest coins"');
        expect(store.get(shop, alex, 'coins')).toBe('3');
        expect(store.get(quests, alex, 'coins')).toBeUndefined();
        expect(store.keys(shop, steve)).toEqual(['coins']);
    });

    it('takes a pack by its UUID in any case', () => {
        const { store } = setUp();
        store.set(shop, steve, 'coins', '12');

        expect(store.get({ ...shop, uuid: shop.uuid.toUpperCase() }, steve, 'coins')).toBe('12');
    });

    it('deletes an entry and says whether there was one', () => {
        const { store } = setUp();
        store.set(shop, steve, 'coins', '12');

        expect(store.delete(shop, steve, 'coins')).toBe(true);
        expect(store.delete(shop, steve, 'coins')).toBe(false);
        expect(store.get(shop, steve, 'coins')).toBeUndefined();
        expect(store.keys(shop, steve)).toEqual([]);
    });

    it('refuses an entry larger than the limit and keeps the one before it', () => {
        const { store } = setUp();
        store.set(shop, steve, 'k', '1');
        const fits = textOf(PLAYER_STORE_ENTRY_BYTES - 1);
        store.set(shop, steve, 'k', fits);

        expect(() => store.set(shop, steve, 'k', textOf(PLAYER_STORE_ENTRY_BYTES))).toThrow(
            PrismarineServerErrors.PlayerStoreEntryTooLarge
        );
        expect(store.get(shop, steve, 'k')).toBe(fits);
    });

    it('counts a value in UTF-8 bytes, with its key', () => {
        const { store } = setUp();
        // Each `é` is two bytes, so this is two bytes over with the key, and well under in characters.
        const value = JSON.stringify('é'.repeat((PLAYER_STORE_ENTRY_BYTES - 2) / 2));

        expect(() => store.set(shop, steve, 'kk', value)).toThrow(PrismarineServerErrors.PlayerStoreEntryTooLarge);
    });

    it("refuses a write that takes a pack's entries for a player past their limit", () => {
        const { store } = setUp();
        const entry = textOf(PLAYER_STORE_ENTRY_BYTES - 1);
        const fit = PLAYER_STORE_PACK_BYTES / PLAYER_STORE_ENTRY_BYTES;
        for (let index = 0; index < fit; index++) store.set(shop, steve, String.fromCharCode(97 + index), entry);

        expect(() => store.set(shop, steve, 'z', '1')).toThrow(PrismarineServerErrors.PlayerStorePackFull);
        // Another player, or another pack, has room of its own.
        store.set(shop, alex, 'z', '1');
        store.set(quests, steve, 'z', '1');
        // A write that replaces an entry counts the new size, not both.
        store.set(shop, steve, 'a', '1');
        store.set(shop, steve, 'z', '1');
    });

    it('writes the packs whose entries changed since the last save, and nothing else', async () => {
        const { store, saved } = setUp();
        store.set(shop, steve, 'coins', '12');
        store.set(quests, alex, 'step', '{"id":3}');
        await store.save();

        expect(saved).toEqual([
            { uuid: shop.uuid, name: 'Shop', players: { [steve]: { coins: '12' } } },
            { uuid: quests.uuid, name: 'Quests', players: { [alex]: { step: '{"id":3}' } } }
        ]);

        saved.length = 0;
        await store.save();
        expect(saved).toEqual([]);

        store.delete(shop, steve, 'coins');
        await store.save();
        expect(saved).toEqual([{ uuid: shop.uuid, name: 'Shop', players: {} }]);
    });

    it('writes a pack again at the next save when its write failed', async () => {
        const { store, saved, state } = setUp();
        store.set(shop, steve, 'coins', '12');
        state.failing = true;

        await expect(store.save()).rejects.toThrow('disk full');
        state.failing = false;
        await store.save();

        expect(saved).toEqual([{ uuid: shop.uuid, name: 'Shop', players: { [steve]: { coins: '12' } } }]);
    });

    it('keeps an entry a failed save left unwritten when it is loaded again, as on a reload', async () => {
        const { store, saved, state } = setUp([
            { uuid: shop.uuid, name: 'Shop', players: { [steve]: { coins: '1' } } }
        ]);
        await store.load();
        store.set(shop, steve, 'coins', '12');
        state.failing = true;
        await expect(store.save()).rejects.toThrow('disk full');

        await store.load();
        state.failing = false;
        await store.save();

        expect(store.get(shop, steve, 'coins')).toBe('12');
        expect(saved).toEqual([{ uuid: shop.uuid, name: 'Shop', players: { [steve]: { coins: '12' } } }]);
    });

    it('reads the files again after a read that failed, as on a start retried after a failed one', async () => {
        const pack: StoredPack = { uuid: shop.uuid, name: 'Shop', players: { [steve]: { coins: '12' } } };
        let reads = 0;
        const store = new PlayerStore({
            load: async () => {
                reads++;
                if (reads === 1) throw new Error('disk unreadable');
                return [pack];
            },
            save: async () => {}
        });
        await expect(store.load()).rejects.toThrow('disk unreadable');

        await store.load();

        expect(store.get(shop, steve, 'coins')).toBe('12');
    });

    it('reads back what the files held', async () => {
        const { store } = setUp([{ uuid: shop.uuid, name: 'Shop', players: { [steve]: { coins: '12' } } }]);
        await store.load();

        expect(store.get(shop, steve, 'coins')).toBe('12');
    });
});

describe('playerStoreFiles', () => {
    let directory: string | undefined;
    afterEach(() => {
        if (directory !== undefined) rmSync(directory, { recursive: true, force: true });
        directory = undefined;
    });

    it('keeps one file per pack, named by its UUID, that reads back as it was written', async () => {
        directory = mkdtempSync(path.join(tmpdir(), 'jsprismarine-player-store-'));
        const folder = path.join(directory, 'player-store');
        const files = playerStoreFiles(folder);
        const pack: StoredPack = {
            uuid: shop.uuid,
            name: 'Shop',
            players: { [steve]: { coins: '12', bag: '[1,"a"]' } }
        };

        await files.save(pack);

        expect(readdirSync(folder)).toEqual([`${shop.uuid}.json`]);
        expect(JSON.parse(readFileSync(path.join(folder, `${shop.uuid}.json`), 'utf8'))).toEqual({
            pack: 'Shop',
            players: { [steve]: { coins: 12, bag: [1, 'a'] } }
        });
        expect(await files.load()).toEqual([pack]);
    });

    it('reads nothing from a folder that does not exist yet', async () => {
        directory = mkdtempSync(path.join(tmpdir(), 'jsprismarine-player-store-'));

        expect(await playerStoreFiles(path.join(directory, 'player-store')).load()).toEqual([]);
    });

    it('names a file by a UUID that holds a path separator without leaving the folder', async () => {
        directory = mkdtempSync(path.join(tmpdir(), 'jsprismarine-player-store-'));
        const folder = path.join(directory, 'player-store');
        const files = playerStoreFiles(folder);
        const pack: StoredPack = { uuid: '../escape', name: 'Odd', players: {} };

        await files.save(pack);

        expect(readdirSync(directory)).toEqual(['player-store']);
        expect(await files.load()).toEqual([pack]);
    });
});
