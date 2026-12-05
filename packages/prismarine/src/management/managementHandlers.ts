/**
 * The server's answers to Server Management Protocol methods: each method mapped onto the manager
 * that owns its data.
 *
 * A player is named the way MSMP names one, by name and UUID. A Bedrock player's UUID is the one
 * their login carries. A player in a request is found online by UUID or name; a name alone also
 * works for the lists that key by name (the allow list and the ban list), so a client can list a
 * player who has never joined.
 */
import { JAVA_GAME_RULES } from '@jsprismarine/commands/gamerules';
import type { GameRule } from '@jsprismarine/commands/gamerules';
import { ManagementProtocolErrors } from '@jsprismarine/errors/management-protocol';
import type { Handlers, ServerNotifications } from '@jsprismarine/management-protocol/ManagementServer';
import type {
    Difficulty as MsmpDifficulty,
    GameType,
    Message,
    Operator,
    Player,
    ServerState,
    TypedGameRule,
    UserBan
} from '@jsprismarine/management-protocol/mojangApi';
import { getGametypeId } from '@jsprismarine/minecraft';
import { NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import { ENGLISH } from '@jsprismarine/protocol/java/versions/newest';

import type { AllowListEntry } from '../allowlist/AllowList';
import { DIFFICULTIES, difficultyName } from '../config/Config';
import type PlayerSession from '../player/PlayerSession';
import { playerStoreToken } from '../modules/tokens';
import type Server from '../Server';
import type GameRuleManager from '../world/GameRuleManager';
import { changeDifficulty } from '../world/difficultyChange';

/** The part of the server the handlers act on. */
export type ManagementServerSlice = Pick<
    Server,
    | 'getAllowList'
    | 'getBanManager'
    | 'getConfig'
    | 'getKernel'
    | 'getPermissionManager'
    | 'getSessionManager'
    | 'getWorldManager'
    | 'shutdown'
>;

/** Sends a notification to every management client. */
export type Notify = <K extends keyof ServerNotifications>(name: K, params: ServerNotifications[K]) => void;

/** The operator level the server gives every operator; it has no other. */
const OPERATOR_LEVEL = 4;

/** The player a session is, as MSMP names one. */
export const playerOf = (session: PlayerSession): Required<Player> => ({
    id: session.identity.uuid,
    name: session.identity.name
});

/** The online session a request's player names: by UUID when it has one, or else by name. */
const sessionOf = (server: ManagementServerSlice, player: Player): PlayerSession | undefined =>
    server
        .getSessionManager()
        .getSessions()
        .find(({ identity }) =>
            player.id !== undefined ? identity.uuid === player.id : identity.name === player.name
        );

/** The name a request's player is listed under: theirs when online, or the name the request gives. */
const nameOf = (server: ManagementServerSlice, player: Player): string | undefined =>
    sessionOf(server, player)?.identity.name ?? player.name;

/** The text of a message: its literal, or else its translation key. */
const textOf = (message: Message | undefined): string | undefined => message?.literal ?? message?.translatable;

/** What Java kicks a player with when a request gives no message. */
const KICKED = ENGLISH['multiplayer.disconnect.kicked'];
/** What Java kicks a banned player with. */
const BANNED = ENGLISH['multiplayer.disconnect.banned'];

const allowListPlayer = (server: ManagementServerSlice, entry: AllowListEntry): Player => {
    const online = server
        .getSessionManager()
        .getSessions()
        .find(
            ({ identity }) =>
                (entry.xuid !== undefined && identity.xuid === entry.xuid) ||
                (entry.name !== undefined && identity.name === entry.name)
        );
    if (online !== undefined) return playerOf(online);
    return entry.name === undefined ? {} : { name: entry.name };
};

/** The allow list entry a request's player becomes, or undefined for a player it cannot name. */
const allowListEntryOf = (server: ManagementServerSlice, player: Player): AllowListEntry | undefined => {
    const session = sessionOf(server, player);
    if (session !== undefined) {
        const { name, xuid } = session.identity;
        return { name, ...(xuid === '' ? {} : { xuid }), ignoresPlayerLimit: false };
    }
    return player.name === undefined ? undefined : { name: player.name, ignoresPlayerLimit: false };
};

/** The rule of the server's game rules a Java rule is stored under, by any of its names. */
const storedRule = (rules: GameRuleManager, rule: GameRule) =>
    [...(rule.bedrockName === undefined ? [] : [rule.bedrockName]), ...rule.legacyNames].flatMap((name) => {
        const entry = rules.findGameRule(name);
        return entry === undefined ? [] : [{ name, value: entry[0], editable: entry[1] }];
    })[0];

const typedRule = (rule: GameRule, value: boolean | number): TypedGameRule => ({
    key: rule.name,
    type: rule.type,
    value: rule.type === 'boolean' ? value === true || value === 1 : Number(value)
});

/**
 * The Java rule a rule of the server's game rules is, by the name the level stores it under.
 * @param name - The rule's name, as `gameRuleChanged` gives it.
 * @param value - Its value.
 * @returns The rule as MSMP types it, or undefined for a rule Java does not have.
 */
export const javaGameRuleOf = (name: string, value: boolean | number): TypedGameRule | undefined => {
    const lower = name.toLowerCase();
    const rule = JAVA_GAME_RULES.find(
        (candidate) =>
            candidate.bedrockName === lower || candidate.legacyNames.some((legacy) => legacy.toLowerCase() === lower)
    );
    return rule === undefined ? undefined : typedRule(rule, value);
};

/** Java's game rules that the entry level holds, each with the name the level stores it under. */
const levelRules = (server: ManagementServerSlice) => {
    const rules = server.getWorldManager().getEntryLevel().getGameRuleManager();
    return {
        rules,
        held: JAVA_GAME_RULES.flatMap((rule) => {
            const stored = storedRule(rules, rule);
            return stored === undefined ? [] : [{ rule, stored }];
        })
    };
};

/** The game rule value a request asks for, in the rule's type, or what is wrong with it. */
const ruleValue = (rule: GameRule, value: unknown): boolean | number => {
    if (rule.type === 'boolean' && typeof value === 'boolean') return value;
    if (rule.type === 'integer') {
        const number = typeof value === 'string' ? Number(value) : value;
        if (typeof number === 'number' && Number.isInteger(number)) return number;
    }
    throw new ManagementProtocolErrors.InvalidParams({
        method: 'minecraft:gamerules/update',
        reason: `${rule.name} takes ${rule.type === 'boolean' ? 'a boolean' : 'an integer'}, not ${JSON.stringify(value)}`
    });
};

/** The game mode the config names, as MSMP spells it. */
const gameTypeOf = (configured: string): GameType => {
    const lower = configured.toLowerCase();
    return lower === 'creative' || lower === 'adventure' || lower === 'spectator' ? lower : 'survival';
};

/**
 * The server's handlers.
 *
 * @param server - The server the handlers act on.
 * @param notify - Where the notifications a change causes go.
 * @returns Every method the server implements.
 */
export const managementHandlers = (server: ManagementServerSlice, notify: Notify): Handlers => {
    const sessions = () => server.getSessionManager().getSessions();
    const allowList = () => server.getAllowList();
    const bans = () => server.getBanManager();
    const permissions = () => server.getPermissionManager();

    const listAllowed = () =>
        allowList()
            .getEntries()
            .map((entry) => allowListPlayer(server, entry));
    const addAllowed = (players: readonly Player[]) => {
        for (const player of players) {
            const entry = allowListEntryOf(server, player);
            if (entry !== undefined && allowList().add(entry)) {
                notify('minecraft:notification/allowlist/added', { player: allowListPlayer(server, entry) });
            }
        }
    };
    const removeAllowed = (players: readonly Player[]) => {
        for (const player of players) {
            const name = nameOf(server, player);
            const xuid = sessionOf(server, player)?.identity.xuid;
            const shown = player.id === undefined && name !== undefined ? { name } : player;
            if (allowList().remove({ ...(name === undefined ? {} : { name }), ...(xuid ? { xuid } : {}) })) {
                notify('minecraft:notification/allowlist/removed', { player: shown });
            }
        }
    };

    const listBans = (): UserBan[] =>
        bans()
            .getBans()
            .map(({ name, reason }) => ({ player: { name }, ...(reason === '' ? {} : { reason }) }));
    const addBans = async (added: readonly UserBan[]) => {
        for (const ban of added) {
            if (ban.player === undefined) continue;
            const session = sessionOf(server, ban.player);
            const name = session?.identity.name ?? ban.player.name;
            if (name === undefined) continue;
            await bans().setBanned(
                { name, ...(session === undefined ? {} : { subject: session.identity.subject }) },
                ban.reason ?? ''
            );
            if (session !== undefined) await session.kick(ban.reason ?? BANNED);
            notify('minecraft:notification/bans/added', {
                player: { player: session === undefined ? { name } : playerOf(session), reason: ban.reason }
            });
        }
    };
    const removeBans = async (players: readonly Player[]) => {
        for (const player of players) {
            const name = nameOf(server, player);
            if (name === undefined || !bans().isNamedBanned(name)) continue;
            await bans().setUnbanned(name);
            notify('minecraft:notification/bans/removed', { player: { name } });
        }
    };

    const operatorOf = (session: PlayerSession): Operator => ({
        player: playerOf(session),
        permissionLevel: OPERATOR_LEVEL,
        bypassesPlayerLimit: false
    });
    const listOperators = () =>
        sessions()
            .filter((session) => permissions().isOp(session.identity.subject))
            .map(operatorOf);
    const setOperator = async (player: Player | undefined, op: boolean) => {
        const session = player === undefined ? undefined : sessionOf(server, player);
        if (session === undefined || permissions().isOp(session.identity.subject) === op) return;
        const sent = permissions().setOpNow(session, op);
        if (sent === undefined) return;
        await sent;
        notify(op ? 'minecraft:notification/operators/added' : 'minecraft:notification/operators/removed', {
            player: operatorOf(session)
        });
    };

    // Java leaves `players` out when nobody is online.
    const status = (): ServerState => {
        const players = sessions().map(playerOf);
        return {
            started: true,
            ...(players.length === 0 ? {} : { players }),
            version: { name: NEWEST_JAVA_RELEASE.minecraftVersion, protocol: NEWEST_JAVA_RELEASE.protocolVersion }
        };
    };

    const setDifficulty = async (difficulty: MsmpDifficulty): Promise<MsmpDifficulty> => {
        const wanted = DIFFICULTIES[difficulty]!;
        await changeDifficulty(server.getConfig(), sessions(), wanted, true);
        return difficulty;
    };
    const difficulty = (): MsmpDifficulty => {
        const name = difficultyName(server.getConfig().getDifficulty());
        return name === 'peaceful' || name === 'easy' || name === 'hard' ? name : 'normal';
    };

    return {
        'minecraft:players': () => sessions().map(playerOf),
        'minecraft:players/kick': async ({ kick }) => {
            const kicked: Player[] = [];
            for (const { player, message } of kick) {
                const session = player === undefined ? undefined : sessionOf(server, player);
                if (player === undefined || session === undefined) continue;
                await session.kick(textOf(message) ?? KICKED);
                // Java answers with the player as the request named them.
                kicked.push(player);
            }
            return kicked;
        },

        'minecraft:allowlist': listAllowed,
        'minecraft:allowlist/add': ({ add }) => {
            addAllowed(add);
            return listAllowed();
        },
        'minecraft:allowlist/remove': ({ remove }) => {
            removeAllowed(remove);
            return listAllowed();
        },
        'minecraft:allowlist/set': ({ players }) => {
            const kept = new Set(players.flatMap((player) => nameOf(server, player) ?? []));
            removeAllowed(listAllowed().filter((player) => player.name === undefined || !kept.has(player.name)));
            addAllowed(players);
            return listAllowed();
        },
        'minecraft:allowlist/clear': () => {
            removeAllowed(listAllowed());
            return listAllowed();
        },

        'minecraft:bans': listBans,
        'minecraft:bans/add': async ({ add }) => {
            await addBans(add);
            return listBans();
        },
        'minecraft:bans/remove': async ({ remove }) => {
            await removeBans(remove);
            return listBans();
        },
        'minecraft:bans/set': async ({ bans: wanted }) => {
            const kept = new Set(
                wanted.flatMap((ban) => (ban.player === undefined ? [] : (nameOf(server, ban.player) ?? [])))
            );
            await removeBans(
                listBans().flatMap((ban) =>
                    ban.player?.name !== undefined && !kept.has(ban.player.name) ? [ban.player] : []
                )
            );
            await addBans(wanted);
            return listBans();
        },
        'minecraft:bans/clear': async () => {
            await removeBans(listBans().flatMap((ban) => ban.player ?? []));
            return listBans();
        },

        'minecraft:operators': listOperators,
        'minecraft:operators/add': async ({ add }) => {
            for (const operator of add) await setOperator(operator.player, true);
            return listOperators();
        },
        'minecraft:operators/remove': async ({ remove }) => {
            for (const player of remove) await setOperator(player, false);
            return listOperators();
        },

        'minecraft:server/status': status,
        'minecraft:server/save': async () => {
            notify('minecraft:notification/server/saving', {});
            await Promise.all([server.getWorldManager().save(), server.getKernel().get(playerStoreToken).save()]);
            notify('minecraft:notification/server/saved', {});
            return true;
        },
        'minecraft:server/stop': () => {
            void server.shutdown();
            return true;
        },
        // True once there is a message and someone it is meant for, whether or not they are online,
        // as Java answers.
        'minecraft:server/system_message': async ({ message }) => {
            const text = textOf(message.message);
            if (text === undefined || message.receivingPlayers?.length === 0) return false;
            const receivers =
                message.receivingPlayers === undefined
                    ? sessions()
                    : message.receivingPlayers.flatMap((player) => sessionOf(server, player) ?? []);
            await Promise.all(
                receivers.map((session) =>
                    // An overlay message is Java's action bar, which a title instruction shows.
                    message.overlay
                        ? session.presenter.showTitle({ kind: 'actionbar', text })
                        : session.sendMessage({
                              message: text,
                              kind: message.message?.translatable === undefined ? 'raw' : 'translation',
                              parameters: message.message?.translatableParams ?? [],
                              needsTranslation: message.message?.literal === undefined
                          })
                )
            );
            return true;
        },

        'minecraft:serversettings/difficulty': difficulty,
        'minecraft:serversettings/difficulty/set': ({ difficulty: wanted }) => setDifficulty(wanted),
        'minecraft:serversettings/game_mode': () => gameTypeOf(server.getConfig().getGamemode()),
        'minecraft:serversettings/game_mode/set': async ({ mode }) => {
            await server.getConfig().setGamemode(getGametypeId(mode), true);
            return mode;
        },
        'minecraft:serversettings/motd': () => server.getConfig().getMotd(),
        'minecraft:serversettings/motd/set': ({ message }) => {
            server.getConfig().setMotd(message, true);
            return message;
        },
        'minecraft:serversettings/max_players': () => server.getConfig().getMaxPlayers(),
        'minecraft:serversettings/view_distance': () => server.getConfig().getViewDistance(),
        'minecraft:serversettings/use_allowlist': () => allowList().isEnabled(),
        'minecraft:serversettings/use_allowlist/set': ({ use }) => {
            allowList().setEnabled(use);
            return use;
        },

        'minecraft:gamerules': () => levelRules(server).held.map(({ rule, stored }) => typedRule(rule, stored.value)),
        'minecraft:gamerules/update': ({ gamerule }) => {
            const { rules, held } = levelRules(server);
            const found = held.find(
                ({ rule }) => rule.name === gamerule.key || rule.legacyNames.includes(gamerule.key ?? '')
            );
            if (found === undefined) {
                throw new ManagementProtocolErrors.InvalidParams({
                    method: 'minecraft:gamerules/update',
                    reason: `${gamerule.key} is no game rule of this server`
                });
            }
            const value = ruleValue(found.rule, gamerule.value);
            // The level's `gameRuleChanged` event sends the notification, as it does for a command.
            rules.setGameRule(found.stored.name, value, found.stored.editable);
            return typedRule(found.rule, value);
        }
    };
};
