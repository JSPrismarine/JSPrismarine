import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { startTestModule } from '@jsprismarine/kernel/testing';
import { Logger } from '@jsprismarine/logger';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TickEvent from '../events/other/TickEvent';
import type { ServerEvents } from '../events/ServerEvents';
import { AUTO_SAVE_INTERVAL_TICKS } from '../world/LevelSave';
import type { PlayerStoreFiles, StoredPack } from '../playerStore/PlayerStore';
import { playerStoreModule } from './playerStore';
import { playerStoreToken } from './tokens';

const pack = { uuid: 'aaaaaaaa-0000-4000-8000-000000000001', name: 'Shop' };

describe('modules/playerStore', () => {
    let directory: string;
    let logger: Logger;
    const file = (): string => path.join(directory, 'player-store', `${pack.uuid}.json`);

    beforeEach(() => {
        directory = mkdtempSync(path.join(tmpdir(), 'jsprismarine-player-store-module-'));
        vi.stubEnv('JSP_DIR', directory);
        logger = new Logger();
    });

    afterEach(() => {
        vi.unstubAllEnvs();
        rmSync(directory, { recursive: true, force: true });
    });

    it('reads the folder on start', async () => {
        mkdirSync(path.join(directory, 'player-store'));
        writeFileSync(file(), '{ "pack": "Shop", "players": { "Steve": { "coins": 12 } } }');

        const handle = await startTestModule(playerStoreModule({ getLogger: () => logger }));
        try {
            expect(handle.get(playerStoreToken).get(pack, 'Steve', 'coins')).toBe('12');
        } finally {
            await handle.stop();
        }
    });

    it('saves at each autosave tick of the server, and on stop', async () => {
        const written: StoredPack[] = [];
        const files: PlayerStoreFiles = { load: async () => [], save: async (stored) => void written.push(stored) };
        const handle = await startTestModule<undefined, ServerEvents>(
            playerStoreModule({ getLogger: () => logger }, files)
        );
        const store = handle.get(playerStoreToken);
        // Every microtask a save takes has run by then.
        const settled = () => new Promise((resolve) => setImmediate(resolve));
        const coins = () => written.map((stored) => stored.players.Steve?.coins);

        store.set(pack, 'Steve', 'coins', '12');
        handle.events.post('tick', new TickEvent(AUTO_SAVE_INTERVAL_TICKS + 1));
        await settled();
        expect(coins()).toEqual([]);

        handle.events.post('tick', new TickEvent(AUTO_SAVE_INTERVAL_TICKS * 2));
        await settled();
        expect(coins()).toEqual(['12']);

        store.set(pack, 'Steve', 'coins', '14');
        await handle.stop();
        expect(coins()).toEqual(['12', '14']);
    });
});
