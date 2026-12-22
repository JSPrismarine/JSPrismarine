/**
 * A server for the management module to run against: the real config, allow list, ban list,
 * operators, game rules and addons, read from and written to a temporary server directory, with
 * online players a test adds by hand. It has one level, the entry level, and counts the reloads
 * of the functions, scripts and permissions a pack reload asks for. The parity suite's
 * `management.api` family runs on it too.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { KernelEventBus } from '@jsprismarine/kernel';
import { Logger } from '@jsprismarine/logger';
import type { Module, ServiceToken } from '@jsprismarine/kernel';
import { vi } from 'vitest';
import { WebSocket } from 'ws';

import { AddonManager } from '../addons/AddonManager';
import AllowList from '../allowlist/AllowList';
import BanManager from '../ban/BanManager';
import { Config } from '../config/Config';
import type PlayerDisconnectEvent from '../events/player/PlayerDisconnectEvent';
import PlayerSpawnEvent from '../events/player/PlayerSpawnEvent';
import GameRuleChangedEvent from '../events/other/GameRuleChangedEvent';
import type { ServerEvents } from '../events/ServerEvents';
import type { ManagementModuleServer } from '../modules/management';
import { managementModule } from '../modules/management';
import type { ManagementService } from '../modules/tokens';
import { managementToken } from '../modules/tokens';
import { PermissionManager } from '../permission/PermissionManager';
import type PlayerSession from '../player/PlayerSession';
import { toBedrockText } from '@jsprismarine/text/bedrock';
import type { SessionMessage } from '../player/PlayerSession';
import type SessionManager from '../SessionManager';
import type Server from '../Server';
import { identityNamed } from '../testing/sessionIdentity.test.helper';
import { stub } from '../testing/stub.test.helper';
import { testKernel } from '../testing/kernel.test.helper';
import GameRuleManager from '../world/GameRuleManager';
import type { Level } from '../world/Level';
import type { World } from '../world/World';
import type WorldManager from '../world/WorldManager';

/** One player a test put online, and what the server did to them. */
export interface FixturePlayer {
    readonly session: PlayerSession;
    /** The reason they were kicked, once they are. */
    kickedWith(): string | undefined;
    /** Every message the server sent them; an action bar line is recorded as a `system` one. */
    readonly messages: SessionMessage[];
}

/** A running management module and the server it manages. */
export interface ManagementFixture {
    readonly server: ManagementModuleServer;
    readonly events: KernelEventBus<ServerEvents>;
    readonly directory: string;
    /** The port the management server listens on. */
    port(): number;
    /** The secret it was started with, as the config holds it once the start generated it. */
    secret(): string;
    /** Puts a player online, as a join that spawns them does. */
    join(name: string, uuid: string): FixturePlayer;
    /** How many times the server was asked to stop. */
    stops(): number;
    /** How many times the worlds were saved. */
    saves(): number;
    /** What a pack reload reloaded, in order: `functions`, `scripts` and `permissions`. */
    reloads(): readonly string[];
    /** The entry level, the fixture's only one. */
    readonly level: Level;
    /** Runs the first tick, after which the server counts as started. */
    tick(): void;
    /** Stops the module, as a server shutting down does, leaving the clients connected until it closes them. */
    stop(): Promise<void>;
    /** Opens a management client with the secret, and records every frame it gets. */
    connect(): Promise<ManagementClient>;
    close(): Promise<void>;
}

/** A connected management client. */
export interface ManagementClient {
    /** Calls a method, and settles with the whole response. */
    call(method: string, params?: unknown): Promise<Record<string, unknown>>;
    /** Every notification received so far. */
    readonly notifications: { readonly method: string; readonly params?: readonly unknown[] }[];
    close(): void;
    /** Drops the connection at once, without a closing handshake. */
    terminate(): void;
}

/**
 * Opens a management client on a listener on this machine with the secret as a bearer token, and
 * records every frame it gets.
 * @param port - The port the management server listens on, on `127.0.0.1`.
 * @param secret - The management secret.
 */
export const connectManagementClient = async (port: number, secret: string): Promise<ManagementClient> => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}`, { headers: { Authorization: `Bearer ${secret}` } });
    const notifications: ManagementClient['notifications'] = [];
    const pending = new Map<number, (response: Record<string, unknown>) => void>();
    let next = 1;
    socket.on('message', (data) => {
        // Parsed JSON from the server under test.
        const frame = JSON.parse(data.toString()) as Record<string, unknown>;
        if (typeof frame.id === 'number') pending.get(frame.id)?.(frame);
        else if (typeof frame.method === 'string') {
            notifications.push({
                method: frame.method,
                ...(Array.isArray(frame.params) ? { params: frame.params } : {})
            });
        }
    });
    await new Promise<void>((resolve, reject) => {
        socket.once('open', () => resolve());
        socket.once('error', reject);
    });
    return {
        notifications,
        call: (method, params) =>
            new Promise((resolve) => {
                const id = next++;
                pending.set(id, resolve);
                socket.send(
                    JSON.stringify({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) })
                );
            }),
        close: () => socket.close(),
        terminate: () => socket.terminate()
    };
};

/**
 * Starts the management module on a fresh server directory.
 * @param settings - Config entries written over the defaults, such as `management-server-secret`.
 * @param options - `started: false` leaves the first tick to the test, so the server has not started.
 * @returns The fixture, with the module started.
 */
export const startManagementFixture = async (
    settings: Readonly<Record<string, unknown>> = {},
    { started = true }: { readonly started?: boolean } = {}
): Promise<ManagementFixture> => {
    const directory = mkdtempSync(path.join(tmpdir(), 'jsprismarine-management-'));
    writeFileSync(
        path.join(directory, 'config.json'),
        JSON.stringify({
            'management-server-enabled': true,
            'management-server-host': '127.0.0.1',
            'management-server-port': 0,
            'management-server-tls-enabled': false,
            ...settings
        })
    );
    vi.stubEnv('JSP_DIR', directory);

    const logger = new Logger('error');
    const config = new Config();
    await config.enable(logger);
    const events = new KernelEventBus<ServerEvents>();
    const kernel = testKernel(events);
    const online: PlayerSession[] = [];
    let stops = 0;
    let saves = 0;

    const sessionManager = stub<SessionManager>({
        getSessions: () => online,
        findSession: ({ name }) => online.find((session) => session.identity.name === name) ?? null
    });
    const base = stub<Server>({
        getLogger: () => logger,
        getConfig: () => config,
        getKernel: () => kernel,
        getSessionManager: () => sessionManager
    });
    const allowList = new AllowList(base);
    const bans = new BanManager(base);
    const permissions = new PermissionManager(base, { watch: false });
    await Promise.all([allowList.enable(), bans.enable(), permissions.enable()]);
    const reloads: string[] = [];
    const permissionsReload = permissions.reload.bind(permissions);
    Object.assign(permissions, {
        reload: async () => {
            reloads.push('permissions');
            await permissionsReload();
        }
    });
    const addons = new AddonManager({
        directory,
        serverVersion: '1.0.0',
        log: { info: () => {}, warn: () => {}, error: () => {} },
        reload: async () => {
            reloads.push('scripts');
        }
    });

    const level = stub<Level>({ id: '6f1c8a52-3b0e-4e6a-9d55-0d6f7f9a1b20', name: 'world' });
    const rules = new GameRuleManager(base, (name, value) => {
        events.post('gameRuleChanged', new GameRuleChangedEvent(level, name, value));
    });
    Object.assign(level, { getGameRuleManager: () => rules });
    const worlds = stub<WorldManager>({
        getEntryLevel: () => level,
        getLevels: () => [level],
        getRegisteredLevels: () => [],
        save: async () => {
            saves++;
        }
    });

    const server: ManagementModuleServer = stub<Server>({
        getLogger: () => logger,
        getConfig: () => config,
        getKernel: () => kernel,
        getSessionManager: () => sessionManager,
        getAllowList: () => allowList,
        getBanManager: () => bans,
        getPermissionManager: () => permissions,
        getWorldManager: () => worlds,
        getAddons: () => addons,
        getCommandManager: () =>
            stub<ReturnType<Server['getCommandManager']>>({
                reloadFunctions: () => {
                    reloads.push('functions');
                }
            }),
        reloadScripts: async () => {
            reloads.push('scripts');
        },
        shutdown: async () => {
            stops++;
            return true;
        }
    });

    const module: Module = managementModule(server);
    let service: ManagementService | undefined;
    const context = stub<Parameters<NonNullable<Module['start']>>[0]>({
        provide: <T>(token: ServiceToken<T>, provided: T) => {
            // The token's type parameter is erased at run time; the identity check ties it to the service.
            if (token === managementToken) service = provided as ManagementService;
        }
    });
    await module.register(context);
    try {
        await module.start?.(context);
    } catch (error: unknown) {
        await permissions.disable();
        vi.unstubAllEnvs();
        rmSync(directory, { recursive: true, force: true });
        throw error;
    }
    const port = (): number => service?.port() ?? 0;

    const clients: ManagementClient[] = [];
    const fixture: ManagementFixture = {
        server,
        events,
        directory,
        port,
        secret: () => config.getManagementServer().secret,
        join: (name, uuid) => {
            const messages: SessionMessage[] = [];
            let kicked: string | undefined;
            const session = stub<PlayerSession>({
                identity: identityNamed(name, uuid),
                runtimeId: BigInt(online.length + 1),
                getWorld: () => stub<World>({ getLevel: () => level }),
                // A kicked player leaves, as a disconnect on the real server says.
                kick: async (reason = '') => {
                    kicked = reason;
                    online.splice(online.indexOf(session), 1);
                    events.post('playerDisconnect', stub<PlayerDisconnectEvent>({ getSession: () => session }));
                },
                sendMessage: async (delivery) => {
                    messages.push(typeof delivery === 'string' ? { message: delivery } : delivery);
                },
                sendAvailableCommands: async () => {},
                announceSettings: async () => {},
                presenter: stub<PlayerSession['presenter']>({
                    showDifficulty: async () => {},
                    showTitle: async (title) => {
                        if (title.kind === 'actionbar')
                            messages.push({
                                message: typeof title.text === 'string' ? title.text : toBedrockText(title.text),
                                kind: 'system'
                            });
                    }
                })
            });
            online.push(session);
            events.post('playerSpawn', new PlayerSpawnEvent(session));
            return { session, messages, kickedWith: () => kicked };
        },
        stops: () => stops,
        stop: async () => {
            await module.stop?.(context);
        },
        saves: () => saves,
        reloads: () => reloads,
        level,
        tick: () => events.post('tick', stub<ServerEvents['tick'][0]>({})),
        connect: async () => {
            const client = await connectManagementClient(port(), config.getManagementServer().secret);
            clients.push(client);
            return client;
        },
        close: async () => {
            for (const client of clients) client.terminate();
            await module.stop?.(context);
            await new Promise<void>((resolve) => setImmediate(resolve));
            await permissions.disable();
            vi.unstubAllEnvs();
            rmSync(directory, { recursive: true, force: true });
        }
    };
    if (started) fixture.tick();
    return fixture;
};

/** Takes a fixture player offline, as a disconnect does. */
export const leave = async (player: FixturePlayer): Promise<void> => {
    await player.session.kick();
};
