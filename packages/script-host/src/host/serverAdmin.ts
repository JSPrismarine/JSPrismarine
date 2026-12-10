/**
 * The behavior of `@minecraft/server-admin` for one pack: `variables` and `secrets`, which read the
 * pack's `config/<script module uuid>/variables.json` and `secrets.json` ({@link readScriptConfig}),
 * `SecretString`, `transferPlayer`, `opPlayer`, `deopPlayer`, `kickPlayer`, and
 * `dedicatedServer`'s allow list, `stopServer` and reloads. The level storage and the async join
 * event are present and throw `NotImplementedError`
 * ([ADR 0022](../../../../docs/adr/0022-the-script-api-surface-is-generated.md)).
 *
 * The `admin-server` scenario recorded `dedicatedServer`: its reloads return nothing, and
 * `reloadCDNConfig` has nothing to read on a server without a CDN config. It recorded the
 * operator functions too: a second `opPlayer` throws, a second `deopPlayer` does not, and a
 * simulated player stays in the world when kicked. And it recorded the allow list: a name matches
 * exactly, adding a listed player changes nothing, removing one who is not listed throws, and an
 * entry with neither a name nor a xuid is refused.
 *
 * The `admin-config` scenario of the parity suite's `scripting.admin` family recorded what the
 * pinned Bedrock Dedicated Server does: `variables.get` returns a copy whose object keys are in
 * byte order, `secrets.get` returns a new `SecretString` each time, and a script never reads a
 * secret's text, which only an HTTP header sends.
 */
import { ScriptHostErrors } from '@jsprismarine/errors/script-host';

import { ScriptApiError } from '../errors';
import { isRecord } from '../isRecord';
import type { ScriptApiImplementations, ScriptCall } from '../shape/implementations';
import type { ScriptValue } from '../values';
import { ScriptHandle } from '../values';
import type { FormPlayer } from './minecraftServerUi';
import type { ScriptModuleConfig } from './pack';
import { COMMON } from './serverObjects';
import type {
    ScriptAdminServer,
    ScriptAllowList,
    ScriptAllowListPlayer,
    ScriptTransferTarget,
    ScriptWorld
} from './world';

/** The module the implementations here belong to. */
export const SERVER_ADMIN = '@minecraft/server-admin';

/** The tags of the objects this module's members make. */
export const ADMIN_TAG = {
    /** A `SecretString`; its state is {@link secretState} of its text. */
    secret: 40,
    /** `dedicatedServer.allowList`. */
    allowList: 45
} as const;

/** What one pack's `@minecraft/server-admin` reaches of the runtime and the world. */
export interface AdminPackHost {
    /** What the pack's `config/` folder says about its script module, as last read. */
    config(): ScriptModuleConfig;
    readonly world: ScriptWorld;
    /** The server `dedicatedServer` reaches. Without it, `stopServer` and `reloadPermissions` do nothing. */
    readonly server?: ScriptAdminServer;
    /** Reads every pack's `config/` folder again. */
    reloadScriptingConfig(): void;
    /** Makes an instance of one of this module's classes, which the caller frees or releases. */
    create(className: string, tag: number, state: string): ScriptHandle;
    /**
     * Makes a value in the pack's realm from JSON text, with the realm's own `JSON.parse` as it
     * was before any of the pack's code ran. A handle it returns belongs to the caller.
     */
    parse(json: string): ScriptValue;
    /**
     * The player a `Player` argument stands for, by the entity its object carries, or undefined
     * for a value that is not one of the host's players.
     */
    player(value: ScriptValue): FormPlayer | undefined;
}

/** The state of a `SecretString`, which only the host reads. */
export const secretState = (text: string): string => JSON.stringify({ secret: text });

/**
 * The text of a `SecretString`, from its state.
 * @returns Undefined for a state no `SecretString` carries.
 */
export const secretText = (state: string): string | undefined => {
    if (state === '') return undefined;
    // The host wrote every state with JSON.stringify.
    const parsed: unknown = JSON.parse(state);
    return isRecord(parsed) && typeof parsed.secret === 'string' ? parsed.secret : undefined;
};

/** A JSON value with each object's keys in byte order, as BDS's JSON values keep them. */
const sortedJson = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(sortedJson);
    if (!isRecord(value)) return value;
    const keys = Object.keys(value).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return Object.fromEntries(keys.map((key) => [key, sortedJson(value[key])]));
};

/** A JSON primitive as the engine takes it: a string, a number, a boolean or null. */
const primitive = (value: unknown): ScriptValue =>
    typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? value : null;

/** The type `transferPlayer`'s options take, as BDS names it in its conversion error. */
const TRANSFER_OPTIONS = 'TransferPlayerIpPortOptions | TransferPlayerNetherNetOptions';

/**
 * Reads `transferPlayer`'s options, which BDS converts as a whole: an object with a hostname and a
 * port in range, or one with a NetherNet id, and nothing else.
 * @throws {TypeError} BDS's conversion error for anything else.
 */
const transferTarget = (call: ScriptCall): ScriptTransferTarget => {
    const json = call.stringify(call.args[1]);
    // The binding wrote it with the engine's JSON.stringify.
    const options: unknown = json === undefined ? undefined : JSON.parse(json);
    if (isRecord(options)) {
        const { hostname, port, netherNetId } = options;
        if (typeof hostname === 'string' && Number.isInteger(port) && typeof port === 'number') {
            if (port >= 0 && port <= 0xffff) return { hostname, port };
        } else if (typeof netherNetId === 'string') {
            return { netherNetId };
        }
    }
    throw new ScriptHostErrors.ArgumentVariantConversionFailed({ ...call.argument(1), expected: TRANSFER_OPTIONS });
};

/**
 * Registers the behavior of one pack's `@minecraft/server-admin` on its implementations.
 * @param implementations - The pack's implementations, which `@minecraft/server`'s are on too.
 */
export const serverAdminImplementations = (
    implementations: ScriptApiImplementations,
    host: AdminPackHost
): ScriptApiImplementations => {
    /** The player a function's first argument names, with BDS's error for anything else. */
    const playerArgument = (call: ScriptCall): FormPlayer => {
        const player = host.player(call.args[0]);
        if (player === undefined) {
            throw new ScriptApiError(
                COMMON,
                'InvalidArgumentError',
                'Invalid type passed to argument [0]. Expected type: Player'
            );
        }
        return player;
    };

    /** The allow list, or BDS's error when the server has none to reach. */
    const allowList = (): ScriptAllowList => {
        const list = host.server?.allowList;
        if (list === undefined) throw new ScriptHostErrors.NotAnObject({ what: 'The allow list' });
        return list;
    };
    /**
     * Who an allow list member's first argument names: a player in the world, or an
     * `AllowListEntryNameInfo` with a name, a xuid or both.
     */
    const listedPlayer = (call: ScriptCall): ScriptAllowListPlayer => {
        const player = host.player(call.args[0]);
        if (player !== undefined) {
            const found = player.present ? allowList().playerOf(player.id) : undefined;
            if (found !== undefined) return found;
        }
        const json = player === undefined ? call.stringify(call.args[0]) : undefined;
        // The engine wrote it with its own JSON.stringify.
        const details: unknown = json === undefined ? undefined : JSON.parse(json);
        const text = (value: unknown): string | undefined =>
            typeof value === 'string' && value.length > 0 ? value : undefined;
        const name = isRecord(details) ? text(details.name) : undefined;
        const xuid = isRecord(details) ? text(details.xuid) : undefined;
        if (name === undefined && xuid === undefined) {
            throw new ScriptApiError(
                COMMON,
                'InvalidArgumentError',
                'Invalid value passed to argument [0]. Missing or empty: Entry data must contain a name and/or a xuid'
            );
        }
        return { ...(name === undefined ? {} : { name }), ...(xuid === undefined ? {} : { xuid }) };
    };

    return (
        implementations
            .implement(SERVER_ADMIN, 'ServerVariables', 'get', (call) => {
                const name = String(call.args[0]);
                const { variables } = host.config();
                if (!Object.hasOwn(variables, name)) return undefined;
                const value = variables[name];
                if (value === null || typeof value !== 'object') return primitive(value);
                const parsed = host.parse(JSON.stringify(sortedJson(value)));
                return parsed instanceof ScriptHandle ? call.engine.release(parsed) : parsed;
            })
            .implement(SERVER_ADMIN, 'ServerVariables', 'names', {
                get: () => JSON.stringify(Object.keys(host.config().variables))
            })
            .implement(SERVER_ADMIN, 'ServerSecrets', 'get', (call) => {
                const name = String(call.args[0]);
                const { secrets } = host.config();
                const text = Object.hasOwn(secrets, name) ? secrets[name] : undefined;
                if (text === undefined) return undefined;
                return call.engine.release(host.create('SecretString', ADMIN_TAG.secret, secretState(text)));
            })
            .implement(SERVER_ADMIN, 'ServerSecrets', 'names', {
                get: () => JSON.stringify(Object.keys(host.config().secrets))
            })
            .implement(SERVER_ADMIN, 'DedicatedServerUtils', 'stopServer', () => {
                host.server?.stopServer();
                return undefined;
            })
            .implement(SERVER_ADMIN, 'DedicatedServerUtils', 'reloadPermissions', () => {
                host.server?.reloadPermissions();
                return undefined;
            })
            .implement(SERVER_ADMIN, 'DedicatedServerUtils', 'reloadScriptingConfig', () => {
                host.reloadScriptingConfig();
                return undefined;
            })
            // A server without a CDN config has nothing to read again.
            .implement(SERVER_ADMIN, 'DedicatedServerUtils', 'reloadCDNConfig', () => undefined)
            .implement(SERVER_ADMIN, 'DedicatedServerUtils', 'allowList', {
                get: (call) => call.engine.release(host.create('AllowList', ADMIN_TAG.allowList, ''))
            })
            .implement(SERVER_ADMIN, 'AllowList', 'enabled', {
                get: () => allowList().enabled(),
                set: (call) => {
                    allowList().setEnabled(call.args[0] === true);
                    return undefined;
                }
            })
            .implement(SERVER_ADMIN, 'AllowList', 'entries', {
                get: (call) => {
                    const entries = allowList()
                        .entries()
                        .map((entry) => ({
                            ...(entry.name === undefined ? {} : { name: entry.name }),
                            ...(entry.xuid === undefined ? {} : { xuid: entry.xuid }),
                            ignoresPlayerLimit: entry.ignoresPlayerLimit
                        }));
                    const parsed = host.parse(JSON.stringify(entries));
                    return parsed instanceof ScriptHandle ? call.engine.release(parsed) : parsed;
                }
            })
            .implement(SERVER_ADMIN, 'AllowList', 'contains', (call) => allowList().contains(listedPlayer(call)), {
                converts: ['playerDetails']
            })
            .implement(
                SERVER_ADMIN,
                'AllowList',
                'add',
                (call) => {
                    allowList().add({ ...listedPlayer(call), ignoresPlayerLimit: call.args[1] === true });
                    return undefined;
                },
                { converts: ['playerDetails'] }
            )
            .implement(
                SERVER_ADMIN,
                'AllowList',
                'remove',
                (call) => {
                    const player = listedPlayer(call);
                    if (!allowList().remove(player)) {
                        throw new ScriptApiError(
                            SERVER_ADMIN,
                            'AllowListModificationError',
                            `Unable to remove player '${player.name ?? player.xuid}' from allow list`
                        );
                    }
                    return undefined;
                },
                { converts: ['playerDetails'] }
            )
            .implement(SERVER_ADMIN, 'AllowList', 'clear', () => {
                allowList().clear();
                return undefined;
            })
            .implement(SERVER_ADMIN, 'AllowList', 'reloadFile', () => {
                allowList().reload();
                return undefined;
            })
            .implement(
                SERVER_ADMIN,
                '',
                'opPlayer',
                (call) => {
                    const player = playerArgument(call);
                    if (!player.present || host.server === undefined) return undefined;
                    if (host.server.isOperator(player.id)) {
                        throw new ScriptApiError(
                            SERVER_ADMIN,
                            'PlayerAlreadyOpError',
                            'Player already has op permissions'
                        );
                    }
                    host.server.setOperator(player.id, true);
                    return undefined;
                },
                { converts: ['player'] }
            )
            .implement(
                SERVER_ADMIN,
                '',
                'deopPlayer',
                (call) => {
                    const player = playerArgument(call);
                    if (player.present) host.server?.setOperator(player.id, false);
                    return undefined;
                },
                { converts: ['player'] }
            )
            .implement(
                SERVER_ADMIN,
                '',
                'kickPlayer',
                (call) => {
                    const player = playerArgument(call);
                    const reason = call.args[1];
                    if (player.present) host.server?.kick(player.id, typeof reason === 'string' ? reason : undefined);
                    return undefined;
                },
                { converts: ['player'] }
            )
            .implement(SERVER_ADMIN, 'SecretString', 'constructor', (call) => secretState(String(call.args[0])))
            .implement(
                SERVER_ADMIN,
                '',
                'transferPlayer',
                (call) => {
                    const player = host.player(call.args[0]);
                    if (player === undefined) {
                        throw new ScriptApiError(
                            COMMON,
                            'InvalidArgumentError',
                            'Invalid type passed to argument [0]. Expected type: Player'
                        );
                    }
                    const target = transferTarget(call);
                    if (player.present) host.world.transferPlayer?.(player.id, target);
                    return undefined;
                },
                { converts: ['player', 'options'] }
            )
    );
};
