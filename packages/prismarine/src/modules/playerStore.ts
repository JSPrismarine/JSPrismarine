import type { Module } from '@jsprismarine/kernel';

import type { ServerEvents } from '../events/ServerEvents';
import type { PlayerStoreFiles } from '../playerStore/PlayerStore';
import { PlayerStore } from '../playerStore/PlayerStore';
import { PLAYER_STORE_DIRECTORY, playerStoreFiles } from '../playerStore/playerStoreFiles';
import type Server from '../Server';
import { withCwd } from '../utils/cwd';
import { AUTO_SAVE_INTERVAL_TICKS } from '../world/LevelSave';
import { playerStoreToken } from './tokens';

/**
 * Provides the server's {@link PlayerStore} as `prismarine:player-store`. Starting the module
 * reads `player-store/`. The store is written on the server's save cycle: at every
 * {@link AUTO_SAVE_INTERVAL_TICKS} of the server's tick, the interval each level autosaves at,
 * and when the module stops, which is after the scripts stop, since the scripts module depends
 * on it.
 * @param server - The slice of the server the module reports a failed write to.
 * @param files - Where the entries are kept: `player-store/` in the server's directory unless a test gives another.
 * @returns The module to register on the kernel.
 */
export const playerStoreModule = (
    server: Pick<Server, 'getLogger'>,
    files: PlayerStoreFiles = playerStoreFiles(withCwd(PLAYER_STORE_DIRECTORY))
): Module<undefined, ServerEvents> => {
    const store = new PlayerStore(files);
    const save = async (): Promise<void> => {
        try {
            await store.save();
        } catch (error: unknown) {
            // The packs that failed stay changed, so the next save writes them again.
            server.getLogger().error(`Failed to write ${PLAYER_STORE_DIRECTORY}/: ${error}`);
        }
    };
    return {
        id: 'prismarine:player-store',
        register: (ctx) => {
            ctx.provide(playerStoreToken, store);
        },
        start: async (ctx) => {
            await store.load();
            ctx.events.on('tick', (event) => {
                if (event.getTick() % AUTO_SAVE_INTERVAL_TICKS === 0) void save();
            });
        },
        stop: () => save()
    };
};
