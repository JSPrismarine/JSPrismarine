import { KernelErrors } from '@jsprismarine/errors/kernel';
import type { Kernel, ServiceToken } from '@jsprismarine/kernel';
import { KernelEventBus } from '@jsprismarine/kernel';

import type { ServerEvents } from '../events/ServerEvents';
import { AccountLinks } from '../identity/AccountLinks';
import { UserCache } from '../identity/UserCache';
import { accountLinksToken, chatToken, playerStoreToken, userCacheToken } from '../modules/tokens';
import { ChatManager } from '../chat/ChatManager';
import { PlayerStore } from '../playerStore/PlayerStore';
import { stub } from './stub.test.helper';

/**
 * A kernel double whose only parts are its event bus, the account links, the user cache and an
 * empty player store that keeps nothing on disk, for a server double whose code raises the
 * server's events.
 * @param events - The bus, a fresh one by default. Pass one to listen on it.
 * @param links - The account links, by default none with linking off, so a login plays as the
 *   account it logged in with.
 * @param users - The user cache, by default an empty one that keeps nothing between tests.
 * @param chatManager - The chat manager, by default a real one so join/leave/send work in tests.
 * @returns The kernel double.
 */
export const testKernel = (
    events = new KernelEventBus<ServerEvents>(),
    links = new AccountLinks({ load: async () => [], save: async () => {} }, () => false),
    users = new UserCache({ load: async () => [], save: async () => {} }),
    chatManager: ChatManager = new ChatManager(events)
): Kernel<ServerEvents> => {
    const store = new PlayerStore({ load: async () => [], save: async () => {} });
    return stub<Kernel<ServerEvents>>({
        events,
        get: <T>(token: ServiceToken<T>): T => {
            // The token's type parameter is erased at run time; the identity check is what ties it to each service.
            if (token === chatToken) return chatManager as T;
            if (token === accountLinksToken) return links as T;
            if (token === userCacheToken) return users as T;
            if (token === playerStoreToken) return store as T;
            throw new KernelErrors.ServiceNotProvidedYet({ id: token.id });
        }
    });
};
