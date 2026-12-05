import fs from 'node:fs';

import { ManagementProtocolErrors } from '@jsprismarine/errors/management-protocol';
import type { Module } from '@jsprismarine/kernel';
import type { Handlers, ServerNotifications } from '@jsprismarine/management-protocol/ManagementServer';
import { ManagementServer } from '@jsprismarine/management-protocol/ManagementServer';
import { generateSecret, isValidSecret } from '@jsprismarine/management-protocol/secret';
import { RecentLogTransport } from '@jsprismarine/logger';

import type { ManagementServerSlice, Notify } from '../management/managementHandlers';
import { javaGameRuleOf, managementHandlers, playerOf } from '../management/managementHandlers';
import type { JsprismarineServerSlice } from '../management/jsprismarineHandlers';
import { jsprismarineHandlers, managedLevelOf } from '../management/jsprismarineHandlers';
import type Server from '../Server';
import { attachedSummary } from '../world/levelSummaries';
import { withCwd } from '../utils/cwd';
import { managementToken } from './tokens';

/** The part of the server the management module reads. */
export type ManagementModuleServer = ManagementServerSlice &
    JsprismarineServerSlice &
    Pick<Server, 'getKernel' | 'getLogger'>;

/** How many of the newest log records `jsprismarine:logs` keeps, which is also the most one call returns. */
export const RECENT_LOG_CAPACITY = 1000;

/** The notifications the server sends, which `rpc.discover` lists. */
const NOTIFICATIONS = [
    'minecraft:notification/server/started',
    'minecraft:notification/server/stopping',
    'minecraft:notification/server/saving',
    'minecraft:notification/server/saved',
    'minecraft:notification/server/status',
    'minecraft:notification/players/joined',
    'minecraft:notification/players/left',
    'minecraft:notification/operators/added',
    'minecraft:notification/operators/removed',
    'minecraft:notification/allowlist/added',
    'minecraft:notification/allowlist/removed',
    'minecraft:notification/bans/added',
    'minecraft:notification/bans/removed',
    'minecraft:notification/gamerules/updated',
    'jsprismarine:notification/scripts/error',
    'jsprismarine:notification/levels/attached',
    'jsprismarine:notification/levels/detached'
] as const satisfies readonly (keyof ServerNotifications)[];

/**
 * Serves Java Edition's Server Management Protocol when `management-server-enabled` is on: a
 * WebSocket on `management-server-host` and `management-server-port` that answers JSON-RPC with
 * the handlers of {@link managementHandlers}, and tells its clients when players join and leave,
 * the lists change, the server saves or stops, and every `status-heartbeat-interval` seconds.
 * It also answers JSPrismarine's own `jsprismarine:` methods, and tells clients when a script logs
 * an error and when a level attaches or detaches. While it runs it keeps the newest
 * {@link RECENT_LOG_CAPACITY} log records for `jsprismarine:logs`.
 *
 * A start that finds `management-server-secret` empty generates one and writes it to the config,
 * as Java's server does.
 *
 * @param server - The server the protocol manages.
 * @returns The module to register on the kernel.
 */
export const managementModule = (server: ManagementModuleServer): Module => {
    let listener: ManagementServer | undefined;
    let heartbeat: NodeJS.Timeout | undefined;
    const unsubscribe: (() => void)[] = [];
    let started = false;
    const logs = new RecentLogTransport({ capacity: RECENT_LOG_CAPACITY });

    const notify: Notify = (name, params) => listener?.notify(name, params);
    const config = () => server.getConfig();

    const restartHeartbeat = () => {
        clearInterval(heartbeat);
        heartbeat = undefined;
        const seconds = config().getManagementServer().statusHeartbeatInterval;
        if (seconds <= 0) return;
        heartbeat = setInterval(() => {
            const status = handlers['minecraft:server/status'];
            if (status === undefined) return;
            void Promise.resolve(status({})).then((state) =>
                notify('minecraft:notification/server/status', { status: { ...state, started } })
            );
        }, seconds * 1000);
        heartbeat.unref();
    };

    const baseHandlers = managementHandlers(server, notify);
    const handlers: Handlers = {
        ...baseHandlers,
        ...jsprismarineHandlers(server, logs),
        'minecraft:server/status': async () => ({
            ...(await baseHandlers['minecraft:server/status']?.({})),
            started
        }),
        'minecraft:serversettings/status_heartbeat_interval': () =>
            config().getManagementServer().statusHeartbeatInterval,
        'minecraft:serversettings/status_heartbeat_interval/set': async ({ seconds }) => {
            if (seconds < 0) {
                throw new ManagementProtocolErrors.InvalidParams({
                    method: 'minecraft:serversettings/status_heartbeat_interval/set',
                    reason: `seconds must be 0 or more, not ${seconds}`
                });
            }
            await config().setStatusHeartbeatInterval(seconds);
            restartHeartbeat();
            return seconds;
        }
    };

    return {
        id: 'prismarine:management',
        register: (ctx) => {
            ctx.provide(managementToken, { port: () => listener?.port });
        },
        start: async () => {
            const settings = config().getManagementServer();
            if (!settings.enabled) return;

            let { secret } = settings;
            if (secret === '') {
                secret = generateSecret();
                await config().setManagementServerSecret(secret);
                server.getLogger().info('Generated a management secret and wrote it to management-server-secret.');
            } else if (!isValidSecret(secret)) {
                throw new ManagementProtocolErrors.SecretInvalid({ length: secret.length });
            }

            let tls: { pfx: Buffer; passphrase: string } | undefined;
            if (settings.tlsEnabled) {
                const path = withCwd(settings.tlsKeystore);
                if (settings.tlsKeystore === '' || !fs.existsSync(path)) {
                    throw new ManagementProtocolErrors.TlsKeystoreMissing({ path: settings.tlsKeystore || '(none)' });
                }
                tls = { pfx: fs.readFileSync(path), passphrase: settings.tlsKeystorePassword };
            }

            const events = server.getKernel().events;
            unsubscribe.push(
                server.getLogger().addTransport(logs),
                events.on('scriptError', (event) => {
                    notify('jsprismarine:notification/scripts/error', {
                        error: { level: event.getLevel().name, message: event.getMessage() }
                    });
                }),
                events.on('levelAttached', (event) => {
                    notify('jsprismarine:notification/levels/attached', {
                        level: managedLevelOf(attachedSummary(server, event.getLevel()))
                    });
                }),
                events.on('levelDetached', (event) => {
                    const { id, name } = event.getLevel();
                    notify('jsprismarine:notification/levels/detached', {
                        level: managedLevelOf({ id, name, attached: false, entry: false, sessions: [] })
                    });
                }),
                events.on('playerSpawn', (event) => {
                    notify('minecraft:notification/players/joined', { player: playerOf(event.getSession()) });
                }),
                events.on('playerDisconnect', (event) => {
                    notify('minecraft:notification/players/left', { player: playerOf(event.getSession()) });
                }),
                events.on('gameRuleChanged', (event) => {
                    if (event.getLevel() !== server.getWorldManager().getEntryLevel()) return;
                    const gamerule = javaGameRuleOf(event.getRule(), event.getValue());
                    if (gamerule !== undefined) notify('minecraft:notification/gamerules/updated', { gamerule });
                }),
                // The first tick runs once every listener is bound, which is when Java says it started.
                events.once('tick', () => {
                    started = true;
                    notify('minecraft:notification/server/started', {});
                })
            );

            listener = await ManagementServer.listen({
                host: settings.host,
                port: settings.port,
                secret,
                allowedOrigins: settings.allowedOrigins,
                started: () => started,
                ...(tls === undefined ? {} : { tls }),
                handlers,
                notifications: NOTIFICATIONS,
                logger: server.getLogger()
            });
            restartHeartbeat();
        },
        stop: async () => {
            for (const stop of unsubscribe.splice(0)) stop();
            clearInterval(heartbeat);
            heartbeat = undefined;
            notify('minecraft:notification/server/stopping', {});
            await listener?.close();
            listener = undefined;
            started = false;
        }
    };
};
