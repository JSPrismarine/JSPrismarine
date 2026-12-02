import type { Module } from '@jsprismarine/kernel';

import type Server from '../Server';
import { UserCache } from '../identity/UserCache';
import { USER_CACHE_FILE, userCacheFile } from '../identity/userCacheFile';
import { withCwd } from '../utils/cwd';
import { userCacheToken } from './tokens';

/**
 * Provides the server's {@link UserCache} as `prismarine:user-cache`. Starting the module reads
 * `usercache.json`; stopping it waits for the writes already started and lets go of the entries.
 * A login records itself through `loginRefusalOf` once it is let in.
 * @param server - The slice of the server the cache reports a failed write to.
 * @returns The module to register on the kernel.
 */
export const userCacheModule = (server: Pick<Server, 'getLogger'>): Module => {
    const cache = new UserCache(userCacheFile(withCwd(USER_CACHE_FILE)), {
        onSaveError: (error) => server.getLogger().error(`Failed to write ${USER_CACHE_FILE}: ${error}`)
    });
    return {
        id: 'prismarine:user-cache',
        register: (ctx) => {
            ctx.provide(userCacheToken, cache);
        },
        start: async () => {
            try {
                await cache.load();
            } catch (error: unknown) {
                // A cache that cannot be read starts empty and is rewritten by the next login.
                server.getLogger().warn(`Could not read ${USER_CACHE_FILE}, starting with an empty one: ${error}`);
            }
        },
        stop: () => cache.unload()
    };
};
