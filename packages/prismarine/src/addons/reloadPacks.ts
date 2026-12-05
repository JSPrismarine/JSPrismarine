/**
 * What Bedrock's `/reload` does on this server, which the console command and the management
 * protocol's `jsprismarine:packs/reload` both run.
 */
import type Server from '../Server';
import { messageOf } from './addonPack';

/** The part of the server a reload reaches. */
export type ReloadPacksServer = Pick<
    Server,
    'getAddons' | 'getCommandManager' | 'getLogger' | 'getPermissionManager' | 'reloadScripts'
>;

/** How a reload went. */
export interface PacksReloaded {
    /** The addons that could not be installed or removed, as `addon sync` lists them. */
    readonly failedAddons: readonly string[];
    /** Why the addons could not sync at all, when they could not; the scripts reloaded anyway. */
    readonly syncError?: string;
}

/**
 * Reloads the behavior packs: the functions compile again from their files, the addons sync, so a
 * pack dropped into or taken out of `addons/` counts, and the sync starts the scripts over. The
 * permission files are read again with them. A sync that fails to read its files still leaves the
 * scripts reloaded.
 *
 * @param server - The server to reload.
 * @returns What the sync could not do, once the scripts and the permissions have reloaded.
 */
export const reloadPacks = async (server: ReloadPacksServer): Promise<PacksReloaded> => {
    server.getCommandManager().reloadFunctions();
    const scripts = server
        .getAddons()
        .sync({ reload: 'always' })
        .then(
            (failedAddons): PacksReloaded => ({ failedAddons }),
            async (error: unknown): Promise<PacksReloaded> => {
                const syncError = messageOf(error);
                server.getLogger().error(`Could not sync the addons: ${syncError}`);
                await server.reloadScripts();
                return { failedAddons: [], syncError };
            }
        );
    const [reloaded] = await Promise.all([scripts, server.getPermissionManager().reload()]);
    return reloaded;
};
