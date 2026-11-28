import fs from 'node:fs';

import { ManagementProtocolErrors } from '@jsprismarine/errors/management-protocol';
import type { Module } from '@jsprismarine/kernel';
import type { Handlers } from '@jsprismarine/management-protocol/ManagementServer';
import { ManagementServer } from '@jsprismarine/management-protocol/ManagementServer';
import type { Notifications } from '@jsprismarine/management-protocol/mojangApi';
import { generateSecret, isValidSecret } from '@jsprismarine/management-protocol/secret';

import type { ManagementServerSlice, Notify } from '../management/managementHandlers';
import { javaGameRuleOf, managementHandlers, playerOf } from '../management/managementHandlers';
import type Server from '../Server';
import { withCwd } from '../utils/cwd';
import { managementToken } from './tokens';

/** The part of the server the management module reads. */
export type ManagementModuleServer = ManagementServerSlice & Pick<Server, 'getKernel' | 'getLogger'>;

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
    'minecraft:notification/gamerules/updated'
] as const satisfies readonly (keyof Notifications)[];

/**
 * Serves Java Edition's Server Management Protocol when `management-server-enabled` is on: a
 * WebSocket on `management-server-host` and `management-server-port` that answers JSON-RPC with
 * the handlers of {@link managementHandlers}, and tells its clients when players join and leave,
 * the lists change, the server saves or stops, and every `status-heartbeat-interval` seconds.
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
