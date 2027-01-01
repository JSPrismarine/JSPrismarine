/**
 * What `@jsprismarine/server`'s `performance`, `getPing`, `bossBars`, `playerList`, `serverList`
 * and `players` reach of the server: its ticker's figures, a player's round trip time from their
 * transport, boss bars on a player's own screen, the name a player's entry shows in every
 * client's player list, the status every transport advertises in a server list, and who the
 * players are.
 */
import { getHeapStatistics } from 'node:v8';

import { PrismarineServerErrors } from '@jsprismarine/errors/prismarine/server';
import { BuildPlatform } from '@jsprismarine/minecraft';
import { BossBarColor } from '@jsprismarine/protocol/bedrock/packet/BossEventPacket';
import type {
    JsprismarineServerMembers,
    ScriptBossBarState,
    ScriptCustomGameRuleMembers,
    ScriptKnownPlayer,
    ScriptLevelInfo,
    ScriptLevelMembers,
    ScriptLevelPlace,
    ScriptPermissionMembers,
    ScriptPlayerIdentity,
    ScriptPlayerMembers,
    ScriptPlayerStoreMembers,
    ScriptServerListMembers
} from '@jsprismarine/script-host/host/jsprismarineMembers';
import type { JsprismarineBossBarColor } from '@jsprismarine/script-host/host/jsprismarineServer';

import { qualifiedSubject, splitQualified } from '../command/qualifiedSubject';
import type { AccountLinks } from '../identity/AccountLinks';
import { parseSubject, sameSubject } from '../identity/Subject';
import type { CachedUser, UserCache } from '../identity/UserCache';
import { accountLinksToken, playerStoreToken, userCacheToken } from '../modules/tokens';
import { isJavaLogin, playerKeyOf } from '../playerIdentity';
import type { PlayerStore } from '../playerStore/PlayerStore';
import { BossBar } from '../player/BossBar';
import type PlayerSession from '../player/PlayerSession';
import type { PermissionManager } from '../permission/PermissionManager';
import { checkExpiry, checkNode } from '../permission/model';
import type { ServerStatus } from '../network/ServerStatus';
import { serverIconOf, serverIconOfPixels } from '../network/serverIcon';
import type Server from '../Server';
import type { Level } from '../world/Level';
import type { LevelSummary } from '../world/levelSummaries';
import { attachedSummary, createLevelWithDefaults, levelSummaries } from '../world/levelSummaries';
import type { LevelPlace } from '../world/levelTransfer';
import { transferToLevel } from '../world/levelTransfer';
import { sharedParts } from '../world/playerDataGroups';
import { PrismarineWorldErrors } from '@jsprismarine/errors/prismarine/world';

/** The wire's color of each color a script names. */
const BAR_COLORS: Readonly<Record<JsprismarineBossBarColor, BossBarColor>> = {
    pink: BossBarColor.Pink,
    blue: BossBarColor.Blue,
    red: BossBarColor.Red,
    green: BossBarColor.Green,
    yellow: BossBarColor.Yellow,
    purple: BossBarColor.Purple,
    rebeccaPurple: BossBarColor.RebeccaPurple,
    white: BossBarColor.White
};

/** One script bar on one player's screen, which has a network bar of its own. */
interface ScriptBar {
    readonly session: PlayerSession;
    readonly bar: BossBar;
    /** What the network bar shows. */
    drawn: ScriptBossBarState;
    /**
     * Whether a send failed, so the client may not show what `drawn` says. The next draw sends the
     * whole bar again rather than the fields that changed.
     */
    stale: boolean;
    /**
     * Once the script hid the bar, whether the Remove that takes it away is on its way or failed.
     * The bar stays until a Remove arrives, so it can be sent again.
     */
    removal?: 'sending' | 'failed';
}

/** How many times a bar's Remove is sent in a row before it waits for the next hide. */
const REMOVE_ATTEMPTS = 3;

/**
 * The boss bars the scripts show, per player. Each script bar is a network bar of its own that
 * belongs to no entity, so a player sees every bar the scripts show them at once: a Java client
 * keys each by its UUID, and the Bedrock presenter binds each to a client-only actor.
 */
export class ScriptBossBarScreens {
    /** Each player's bars, by the entity id the scripts know the player by, then by bar id. */
    private readonly screens = new Map<string, Map<number, ScriptBar>>();
    private readonly sessionOf: (player: string) => PlayerSession | undefined;

    /** @param sessionOf - The session of a player, by the entity id the scripts know them by. */
    public constructor(sessionOf: (player: string) => PlayerSession | undefined) {
        this.sessionOf = sessionOf;
    }

    /** Puts a bar on the player's screen. A player without a session sees nothing. */
    public show(player: string, id: number, state: ScriptBossBarState): void {
        const session = this.sessionOf(player);
        if (session === undefined) return;
        let screen = this.screens.get(player);
        if (screen === undefined) this.screens.set(player, (screen = new Map()));
        const bar = new BossBar({ name: state.text, color: BAR_COLORS[state.color] });
        const shown: ScriptBar = { session, bar, drawn: state, stale: false };
        screen.set(id, shown);
        // Both run now: the bar has no subscriber yet when its fill is set, and has the player before
        // anything else the scripts do this tick reaches it.
        const filled = bar.setPercent(state.progress);
        this.deliver(shown, [filled, bar.addPlayer(session)]);
    }

    /** Changes what a bar shows. */
    public update(player: string, id: number, state: ScriptBossBarState): void {
        const shown = this.screens.get(player)?.get(id);
        if (shown === undefined || shown.removal !== undefined) return;
        this.draw(shown, state);
    }

    /** Takes a bar away. Hiding again after its last Remove failed sends it again. */
    public hide(player: string, id: number): void {
        const shown = this.screens.get(player)?.get(id);
        if (shown === undefined || shown.removal === 'sending') return;
        this.remove(player, id, shown);
    }

    /**
     * Takes a bar off the player's screen. A Remove that fails goes again while the player is
     * connected, up to {@link REMOVE_ATTEMPTS} times.
     */
    private remove(player: string, id: number, shown: ScriptBar, attempt = 1): void {
        const { session, bar } = shown;
        shown.removal = 'sending';
        const forget = () => {
            const screen = this.screens.get(player);
            if (screen?.get(id) !== shown) return;
            screen.delete(id);
            if (screen.size === 0) this.screens.delete(player);
        };
        // A Remove goes only to a subscribed player, and one that failed has unsubscribed them, so
        // they subscribe again first. The Add that sends follows the failed Remove, so it is shown
        // for no longer than it takes the Remove after it to arrive.
        const sends = Promise.all([bar.addPlayer(session), bar.removePlayer(session)]);
        session.released(
            sends.then(forget, (error: unknown) => {
                if (!session.isConnected()) forget();
                else if (attempt < REMOVE_ATTEMPTS) this.remove(player, id, shown, attempt + 1);
                else shown.removal = 'failed';
                throw error;
            })
        );
    }

    /**
     * Makes a bar show a script's state. Each field is sent only when it changed, unless a send
     * failed since the last draw: then the bar goes to the player again whole.
     */
    private draw(shown: ScriptBar, state: ScriptBossBarState): void {
        const { session, bar, drawn } = shown;
        shown.drawn = state;
        if (shown.stale) {
            shown.stale = false;
            // Without the player subscribed these only set the bar; the Add carries all of it.
            const removed = bar.removePlayer(session);
            void bar.setName(state.text);
            void bar.setPercent(state.progress);
            void bar.setColor(BAR_COLORS[state.color]);
            this.deliver(shown, [removed, bar.addPlayer(session)]);
            return;
        }
        this.deliver(shown, [
            state.text === drawn.text ? undefined : bar.setName(state.text),
            state.progress === drawn.progress ? undefined : bar.setPercent(state.progress),
            state.color === drawn.color ? undefined : bar.setColor(BAR_COLORS[state.color])
        ]);
    }

    /** Hands a draw's sends to the session, and marks the bar stale when one fails. */
    private deliver(shown: ScriptBar, sends: readonly (Promise<void> | undefined)[]): void {
        shown.session.released(
            Promise.all(sends).then(
                () => undefined,
                (error: unknown) => {
                    shown.stale = true;
                    throw error;
                }
            )
        );
    }
}

/**
 * `permissions` of `@jsprismarine/server` over the permission manager. A bad argument throws the
 * manager's own error before anything is written; a write then persists on the manager's queue,
 * and a failed write is logged by the manager, not thrown to the script.
 * @param permissions - The server's permission manager.
 * @param sessionOf - The session of a player, by the entity id the scripts know them by.
 * @param sessions - Every online session, for naming the player a change touched.
 */
export const scriptPermissionMembers = (
    permissions: PermissionManager,
    sessionOf: (player: string) => PlayerSession | undefined,
    sessions: () => readonly PlayerSession[],
    links?: () => Pick<AccountLinks, 'resolve'>
): ScriptPermissionMembers => {
    /** The identity of an online player. @throws PlayerNotFound for one who left. */
    const identityOf = (player: string) => {
        const session = sessionOf(player);
        if (session === undefined) throw new PrismarineServerErrors.PlayerNotFound({ username: player });
        return links ? links().resolve(session.identity) : session.identity;
    };
    /** @throws PermissionGroupNotFound when the file has no such group. */
    const checkGroup = (group: string): string => {
        if (permissions.groupOf(group) === undefined)
            throw new PrismarineServerErrors.PermissionGroupNotFound({ group });
        return group;
    };
    /** Checks what a write takes before it is queued, so the script hears of a bad argument at the call. */
    const checked = (node: string, expires: string | undefined): string | undefined => {
        checkNode(node);
        return expires === undefined ? undefined : checkExpiry(expires, Date.now());
    };
    /** Hands a write to the manager's queue; the manager logs a failure, so nothing is left to hear. */
    const queued = (write: Promise<unknown>): void => void write.catch(() => {});
    return {
        has: (player, node) => permissions.has(identityOf(player), node),
        groupsOf: (player) => permissions.groupsOf(identityOf(player)),
        primaryGroupOf: (player) => permissions.primaryGroupOf(identityOf(player)),
        metaOf: (player, key) => permissions.metaOf(identityOf(player), key),
        weightOf: (player) => permissions.groupOf(permissions.primaryGroupOf(identityOf(player)))?.weight ?? 0,
        grant: (player, node, expires) => {
            const identity = identityOf(player);
            queued(permissions.grantUser(identity, node, checked(node, expires)));
        },
        revoke: (player, node) => queued(permissions.revokeUser(identityOf(player), node)),
        grantToGroup: (group, node, expires) => {
            checkGroup(group);
            queued(permissions.grantGroup(group, node, checked(node, expires)));
        },
        revokeFromGroup: (group, node) => queued(permissions.revokeGroup(checkGroup(group), node)),
        addToGroup: (player, group, expires) => {
            const identity = identityOf(player);
            checkGroup(group);
            const until = expires === undefined ? undefined : checkExpiry(expires, Date.now());
            queued(permissions.addToGroup(identity, group, until));
        },
        removeFromGroup: (player, group) => queued(permissions.removeFromGroup(identityOf(player), group)),
        onChange: (listener) =>
            permissions.onChange(({ subject, name, group }) => {
                if (group !== undefined) {
                    listener({ target: { group } });
                    return;
                }
                if (subject === undefined) {
                    listener({});
                    return;
                }
                const session = sessions().find((candidate) => sameSubject(candidate.identity.subject, subject));
                listener({
                    target: {
                        name: name ?? permissions.userOf(subject)?.name ?? session?.identity.name ?? '',
                        ...(session === undefined ? {} : { player: String(session.getRuntimeId()) })
                    }
                });
            })
    };
};

/**
 * `serverList` of `@jsprismarine/server` over the status every transport advertises. Each pack's
 * scripts are an owner of their own, and a change shows on every transport at once.
 * @param status - The server's status.
 */
export const scriptServerListMembers = (status: ServerStatus): ScriptServerListMembers => ({
    current: () => {
        const { motd, levelName, onlinePlayers, maxPlayers, icon } = status.current();
        const pinnedMotd = status.getPinnedMotd();
        return {
            motd,
            levelName,
            onlinePlayers,
            maxPlayers,
            ...(pinnedMotd === undefined ? {} : { pinnedMotd }),
            ...(icon === undefined ? {} : { icon })
        };
    },
    update: (owner, { icon, ...fields }) => {
        if (icon === undefined) {
            status.override(owner, fields);
            return;
        }
        if (icon === null) {
            status.override(owner, { ...fields, icon: undefined });
            return;
        }
        const made = 'pixels' in icon ? serverIconOfPixels(icon.pixels) : serverIconOf(icon.png);
        if ('problem' in made) throw new PrismarineServerErrors.ServerIconInvalid({ problem: made.problem });
        status.override(owner, { ...fields, icon: made.url });
    },
    reset: (owner) => status.clear(owner),
    pinMotd: (motd) => status.pinMotd(motd)
});

/** A script's place in a level as a move takes it, with the dimension as the level's stems name it. */
const levelPlaceOf = (level: Level, { location, dimension, rotation }: ScriptLevelPlace): LevelPlace => ({
    feet: location,
    ...(dimension === undefined
        ? {}
        : {
              stem:
                  [...level.getStems().keys()].find(
                      (stem) => stem === dimension || level.dimensionTypeOf(stem).bedrockName === dimension
                  ) ?? dimension
          }),
    ...(rotation === undefined ? {} : { facing: { yaw: rotation.y, pitch: rotation.x } })
});

/**
 * `levels` of `@jsprismarine/server` over the world manager, for the runtime of one level.
 * @param server - The server whose levels they read and change.
 * @param level - The level the runtime's packs run in.
 * @param sessionOf - The session of a player, by the entity id the scripts know them by.
 */
export const scriptLevelMembers = (
    server: Server,
    level: Level,
    sessionOf: (player: string) => PlayerSession | undefined
): ScriptLevelMembers => {
    const manager = () => server.getWorldManager();
    const infoOf = ({ sessions, ...summary }: LevelSummary): ScriptLevelInfo => ({
        ...summary,
        players: sessions.map((session) => session.identity.name)
    });
    const attachedInfo = (attached: Level) => infoOf(attachedSummary(server, attached));
    return {
        current: () => attachedInfo(level),
        list: () => levelSummaries(server).map(infoOf),
        levelOf: (player) => {
            const session = sessionOf(player);
            return session === undefined ? undefined : attachedInfo(session.getWorld().getLevel());
        },
        arrivalOf: (player) => {
            const session = sessionOf(player);
            return session === undefined ? undefined : manager().arrivalOf(session);
        },
        sharedParts: (name, other) => {
            const [from, to] = [name, other].map((each) => {
                const wanted = each.toLowerCase();
                const known = levelSummaries(server);
                const isNamed = (candidate: LevelSummary) => candidate.name.toLowerCase() === wanted;
                const found =
                    known.find((candidate) => candidate.attached && isNamed(candidate)) ??
                    known.find((candidate) => candidate.id.toLowerCase() === wanted || isNamed(candidate));
                if (found === undefined) throw new PrismarineWorldErrors.LevelNotKnown({ name: each });
                return found.name;
            });
            return [...sharedParts(server.getConfig().getPlayerDataGroups(), from!, to!)];
        },
        transfer: async (player, name, toSpawn, place) => {
            const target = manager().getLevel(name) ?? manager().getLevelById(name);
            if (target === undefined) throw new PrismarineWorldErrors.LevelNotAttached({ name });
            const session = sessionOf(player);
            if (session === undefined) return false;
            return transferToLevel(server, session, target, {
                toSpawn,
                place: place === undefined ? undefined : levelPlaceOf(target, place)
            });
        },
        create: async (name, preset, seed) => attachedInfo(await createLevelWithDefaults(server, name, preset, seed)),
        attach: async (name) => attachedInfo(await manager().attachLevel(name)),
        detach: (name) => manager().detachLevel(name),
        delete: async (name) => {
            await manager().deleteLevel(name);
        }
    };
};

/**
 * What `players.identity` of `@jsprismarine/server` gives of an online player. A field the server
 * does not know is left out: the game version a client did not report, and the operating system
 * of a Java or simulated player, whose client sends none.
 */
export const scriptPlayerIdentity = (session: PlayerSession): ScriptPlayerIdentity => {
    const { identity, presenter } = session;
    const connection = session.getConnection();
    const address = connection.getAddress();
    const device = presenter.edition === 'bedrock' && !session.isSimulated() ? session.getPlayer().device : null;
    const os = device === null || device.os === BuildPlatform.UNKNOWN ? undefined : BuildPlatform[device.os];
    return {
        key: qualifiedSubject(identity.subject),
        name: identity.name,
        ...(identity.xuid === '' ? {} : { xuid: identity.xuid }),
        uuid: identity.uuid,
        edition: presenter.edition,
        protocolVersion: connection.getProtocolVersion(),
        ...(device?.gameVersion === undefined ? {} : { clientVersion: device.gameVersion }),
        ...(os === undefined ? {} : { deviceOs: os }),
        address: address.getAddress(),
        port: address.getPort()
    };
};

/**
 * `players` of `@jsprismarine/server`: an online player's identity, and the accounts the user
 * cache keeps of every player who joined. A cached account linked to another is answered as the
 * account it plays as, with that account's key, as its logins are.
 * @param sessionOf - The session of a player, by the entity id the scripts know them by.
 * @param users - The user cache.
 * @param links - The account links.
 * @param level - The level the runtime's packs run in, whose players alone they lock.
 */
export const scriptPlayerMembers = (
    sessionOf: (player: string) => PlayerSession | undefined,
    users: () => Pick<UserCache, 'named' | 'of' | 'withId'>,
    links: () => Pick<AccountLinks, 'resolve'>,
    level: Level
): ScriptPlayerMembers => {
    /** The cached accounts a query names: a key first, as `/perms` reads one, then an id or a name. */
    const cachedBy = (query: string): CachedUser[] => {
        const cache = users();
        const split = splitQualified(query);
        const subject = split === undefined ? undefined : parseSubject(split.kind, split.name);
        const keyed = subject === undefined ? undefined : cache.of(subject);
        return keyed === undefined ? [...cache.withId(query), ...cache.named(query)] : [keyed];
    };
    return {
        identity: (player) => {
            const session = sessionOf(player);
            return session === undefined ? undefined : scriptPlayerIdentity(session);
        },
        setInventoryLocked: (player, locked) => {
            const session = sessionOf(player);
            // Another level's packs decide for a player who moved there.
            if (session?.getWorld().getLevel() === level) session.inventoryLocked = locked;
        },
        find: (query): ScriptKnownPlayer | undefined => {
            // An entry lapses a fixed time after its account last joined, so the latest expiry joined last.
            const user = cachedBy(query).reduce<CachedUser | undefined>(
                (latest, each) => (latest === undefined || each.expiresAt > latest.expiresAt ? each : latest),
                undefined
            );
            if (user === undefined) return undefined;
            const login = {
                name: user.name,
                xuid: user.subject.kind === 'xbox' ? user.subject.xuid : '',
                uuid: user.uuid,
                subject: user.subject
            };
            const player = links().resolve(login);
            return {
                key: qualifiedSubject(player.subject),
                name: player.name,
                ...(player.subject.kind === 'xbox' ? { xuid: player.subject.xuid } : {}),
                uuid: player.uuid,
                edition: isJavaLogin(login) ? 'java' : 'bedrock'
            };
        }
    };
};

/**
 * `playerStore` of `@jsprismarine/server` over the server's player store. A player's entries are
 * filed under the key their saved record is (`playerKeyOf`), from the identity their login
 * resolved to, so a linked account reads and writes the entries of the account it plays as.
 * @param sessionOf - The session of a player, by the entity id the scripts know them by.
 * @param store - The player store.
 */
export const scriptPlayerStoreMembers = (
    sessionOf: (player: string) => PlayerSession | undefined,
    store: () => Pick<PlayerStore, 'get' | 'set' | 'delete' | 'keys'>
): ScriptPlayerStoreMembers => {
    /** The record key of an online player. @throws PlayerNotFound for one who left. */
    const keyOf = (player: string): string => {
        const session = sessionOf(player);
        if (session === undefined) throw new PrismarineServerErrors.PlayerNotFound({ username: player });
        return playerKeyOf(session.identity);
    };
    return {
        get: (pack, player, key) => store().get(pack, keyOf(player), key),
        set: (pack, player, key, json) => store().set(pack, keyOf(player), key, json),
        delete: (pack, player, key) => store().delete(pack, keyOf(player), key),
        keys: (pack, player) => store().keys(pack, keyOf(player))
    };
};

/**
 * The members of `@jsprismarine/server` that reach a running server.
 * @param server - The server whose ticker, sessions and transports they read.
 * @param level - The level the runtime's packs run in.
 */
/**
 * `gameRules` of `@jsprismarine/server`: custom gamerules registered by addons for this level.
 * Values are stored per world.
 */
export const scriptCustomGameRuleMembers = (level: Level): ScriptCustomGameRuleMembers => {
    const store = () => level.getScriptSettings().customGameRules;
    return {
        registerBoolean: (name, defaultValue) => {
            store().register(name, { type: 'boolean', default: defaultValue });
        },
        registerInteger: (name, defaultValue, min, max) => {
            const definition = {
                type: 'integer' as const,
                default: Math.trunc(defaultValue),
                ...(min === undefined ? {} : { min: Math.trunc(min) }),
                ...(max === undefined ? {} : { max: Math.trunc(max) })
            };
            store().register(name, definition);
        },
        get: (name) => store().get(name),
        set: (name, value) => {
            store().set(name, value);
        },
        isRegistered: (name) => store().isRegistered(name)
    };
};

/**
 * `server` of `@jsprismarine/server` over one level: permissions, levels, players, the player
 * store, the server list, custom game rules, performance figures, pings, boss bars and player
 * list names.
 * @param server - The server the members read and change.
 * @param level - The level the runtime's packs run in.
 */
export const scriptServerMembers = (server: Server, level: Level): JsprismarineServerMembers => {
    const sessionOf = (player: string): PlayerSession | undefined =>
        server
            .getSessionManager()
            .getSessions()
            .find((session) => String(session.getRuntimeId()) === player);
    const screens = new ScriptBossBarScreens(sessionOf);
    return {
        permissions: scriptPermissionMembers(
            server.getPermissionManager(),
            sessionOf,
            () => server.getSessionManager().getSessions(),
            () => server.getKernel().get(accountLinksToken)
        ),
        levels: scriptLevelMembers(server, level, sessionOf),
        players: scriptPlayerMembers(
            sessionOf,
            () => server.getKernel().get(userCacheToken),
            () => server.getKernel().get(accountLinksToken),
            level
        ),
        playerStore: scriptPlayerStoreMembers(sessionOf, () => server.getKernel().get(playerStoreToken)),
        serverList: scriptServerListMembers(server.getServerStatus()),
        customGameRules: scriptCustomGameRuleMembers(level),
        // Getters, since a script reads one property at a time and the heap's figures cost more to read.
        performance: () => ({
            get tps() {
                return server.getTPS();
            },
            get tpsAverages() {
                return server.getTPSAverages();
            },
            get lastTickMs() {
                return server.getLastTickMs();
            },
            get averageTickMs() {
                return server.getTickMs();
            },
            get heapUsedBytes() {
                return getHeapStatistics().used_heap_size;
            },
            get heapAllocatedBytes() {
                return getHeapStatistics().total_heap_size;
            },
            get heapLimitBytes() {
                return getHeapStatistics().heap_size_limit;
            }
        }),
        ping: (player) => sessionOf(player)?.getConnection().getRoundTripTime(),
        showBossBar: (player, id, state) => screens.show(player, id, state),
        updateBossBar: (player, id, state) => screens.update(player, id, state),
        hideBossBar: (player, id) => screens.hide(player, id),
        setPlayerListName: (player, name) => {
            const session = sessionOf(player);
            session?.released(session.setPlayerListName(name));
        },
        resetPlayerListName: (player) => {
            const session = sessionOf(player);
            session?.released(session.setPlayerListName());
        }
    };
};
