/**
 * The server's answers to JSPrismarine's own Server Management Protocol methods, the
 * `jsprismarine:` ones: its packs, addons, levels and recent log. Each calls the manager that
 * owns the data, as the console's commands do, and never runs a command line.
 */
import { isJSPrismarineError } from '@jsprismarine/errors/JSPrismarineError';
import { ManagementProtocolErrors } from '@jsprismarine/errors/management-protocol';
import type { Handlers } from '@jsprismarine/management-protocol/ManagementServer';
import type { ManagedAddon, ManagedLevel } from '@jsprismarine/management-protocol/jsprismarineApi';
import type { Player } from '@jsprismarine/management-protocol/mojangApi';
import type { RecentLogTransport } from '@jsprismarine/logger';

import type { InstalledAddon } from '../addons/AddonManager';
import { describeRequest, isSourceLock } from '../addons/addonFiles';
import type { ReloadPacksServer } from '../addons/reloadPacks';
import { reloadPacks } from '../addons/reloadPacks';
import type Server from '../Server';
import type { LevelSummary, LevelSummaryServer } from '../world/levelSummaries';
import { attachedSummary, createLevelWithDefaults, levelSummaries, recordedSummary } from '../world/levelSummaries';

/** The part of the server the handlers act on. */
export type JsprismarineServerSlice = ReloadPacksServer & LevelSummaryServer & Pick<Server, 'getAddons'>;

/** A level as the management protocol shows it, its players named as MSMP names one. */
export const managedLevelOf = ({ sessions, ...summary }: LevelSummary): ManagedLevel => ({
    ...summary,
    players: sessions.map(({ identity }): Required<Player> => ({ id: identity.uuid, name: identity.name }))
});

const managedAddonOf = ({ key, request, locked, packs }: InstalledAddon): ManagedAddon => {
    const deprecated = locked !== undefined && isSourceLock(locked) ? locked.deprecated : undefined;
    return {
        key,
        ...(locked === undefined ? {} : { version: locked.version }),
        ...(request === undefined ? {} : { from: describeRequest(key, request) }),
        installed: locked !== undefined,
        ...(deprecated === undefined ? {} : { deprecated }),
        packs: packs.map(({ summary }) => ({
            kind: summary.kind,
            name: summary.name,
            uuid: summary.uuid,
            version: summary.version
        }))
    };
};

/**
 * Runs an operation for a method, and answers a catalog error it throws, which is the server
 * refusing what was asked, with a server error whose data starts with the error's code, so a
 * client can tell the refusals apart. Any other error stays an internal error.
 */
const refusing = async <T>(method: string, operation: () => Promise<T>): Promise<T> => {
    try {
        return await operation();
    } catch (error: unknown) {
        if (!isJSPrismarineError(error)) throw error;
        throw new ManagementProtocolErrors.MethodFailed(
            { method, reason: `${error.code}: ${error.message}` },
            { cause: error }
        );
    }
};

/**
 * The server's handlers for the `jsprismarine:` methods.
 *
 * @param server - The server they act on.
 * @param logs - The ring `jsprismarine:logs` reads, whose capacity is the most it gives.
 * @returns Every `jsprismarine:` method the server implements.
 */
export const jsprismarineHandlers = (server: JsprismarineServerSlice, logs: RecentLogTransport): Handlers => {
    const levels = () => server.getWorldManager();
    const addons = async () => (await server.getAddons().list()).map(managedAddonOf);

    /** The level a name or UUID names now, before a change to it. */
    const loaded = (nameOrId: string) => levels().getLevel(nameOrId) ?? levels().getLevelById(nameOrId);

    return {
        'jsprismarine:packs/reload': () => refusing('jsprismarine:packs/reload', () => reloadPacks(server)),

        'jsprismarine:addons': addons,
        'jsprismarine:addons/install': ({ addon }) =>
            refusing('jsprismarine:addons/install', async () => {
                await server.getAddons().install(addon.spec, addon.as);
                return addons();
            }),
        'jsprismarine:addons/remove': ({ key }) =>
            refusing('jsprismarine:addons/remove', async () => {
                await server.getAddons().remove(key);
                return addons();
            }),

        'jsprismarine:levels': () => levelSummaries(server).map(managedLevelOf),
        'jsprismarine:levels/create': ({ level }) =>
            refusing('jsprismarine:levels/create', async () =>
                managedLevelOf(
                    attachedSummary(server, await createLevelWithDefaults(server, level.name, level.preset, level.seed))
                )
            ),
        'jsprismarine:levels/attach': ({ level }) =>
            refusing('jsprismarine:levels/attach', async () =>
                managedLevelOf(attachedSummary(server, await levels().attachLevel(level)))
            ),
        'jsprismarine:levels/detach': ({ level }) =>
            refusing('jsprismarine:levels/detach', async () => {
                const before = loaded(level);
                await levels().detachLevel(level);
                // A detach that did not throw found the attached level, which `before` is.
                return managedLevelOf({
                    id: before?.id ?? level,
                    name: before?.name ?? level,
                    attached: false,
                    entry: false,
                    sessions: []
                });
            }),
        'jsprismarine:levels/delete': ({ level }) =>
            refusing('jsprismarine:levels/delete', async () =>
                managedLevelOf(recordedSummary(await levels().deleteLevel(level)))
            ),

        'jsprismarine:logs': ({ count }) => {
            if (count < 1 || count > logs.capacity) {
                throw new ManagementProtocolErrors.InvalidParams({
                    method: 'jsprismarine:logs',
                    reason: `count must be from 1 to ${logs.capacity}, not ${count}`
                });
            }
            return logs.recent(count);
        }
    };
};
