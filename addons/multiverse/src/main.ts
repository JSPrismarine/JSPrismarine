import type { CustomCommandOrigin, CustomCommandResult, Entity, Player } from '@minecraft/server';
import {
    CommandPermissionLevel,
    CustomCommandParamType,
    CustomCommandStatus,
    GameMode,
    system,
    world
} from '@minecraft/server';

import { deferOperation } from './deferred.ts';
import { loadServices, WORLDS_SERVICE, WORLDS_SERVICE_METHODS, WORLDS_SERVICE_VERSION } from './services.ts';
import type { Action, Config, GameModeName, World } from './worlds.ts';
import {
    ACTIONS,
    DEFAULT_WORLD,
    PLAYER_ACTIONS,
    arrivalGameMode,
    configFile,
    displayName,
    entryRefusal,
    gameModeToRemember,
    isAction,
    judgeHurt,
    migrateConfig,
    modify,
    readConfig,
    worldRules
} from './worlds.ts';

/** The members of `@jsprismarine/server` Multiverse needs, which JSPrismarine 0.25.0 has. */
type Jsprismarine = Pick<typeof import('@jsprismarine/server'), 'config' | 'levels'>;
type LevelInfo = import('@jsprismarine/server').LevelInfo;

const LOG = '[Multiverse]';
/** What `/mv` answers where the server has no levels to manage. */
const NEEDS_JSPRISMARINE = 'Multiverse manages the levels of a JSPrismarine server, 0.25.0 or newer.';

/**
 * The player's dynamic property that holds the game mode they were changed to in this level. The
 * server keeps a player's dynamic properties in their record of each level, so each level has its own.
 */
const GAME_MODE_PROPERTY = 'multiverse:gamemode';

/** Each game mode of the config file as the Script API names it. */
const GAME_MODE: Readonly<Record<GameModeName, GameMode>> = {
    survival: GameMode.Survival,
    creative: GameMode.Creative,
    adventure: GameMode.Adventure,
    spectator: GameMode.Spectator
};

/**
 * `@jsprismarine/server` once it has loaded. Undefined before then, on Bedrock Dedicated Server,
 * and on a JSPrismarine without `levels`, where `/mv` only says what it needs.
 */
let jsp: Jsprismarine | undefined;
/** The config file as last read, and the file's raw value for writes that keep the owner's other keys. */
let config: Config = readConfig(undefined);
let rawConfig: unknown;
/** The players who died in this level, by player id, until they respawn. */
const diedHere = new Set<string>();
/** The players this level's game mode was put on as they arrived, by player id, until they leave. */
const arrivedHere = new Set<string>();

/** The rules of this level, as the config file last set them. */
let rules: World = DEFAULT_WORLD;
/** The players on their way from the void to the spawn, by player id. */
const rescued = new Set<string>();
/** How often, in ticks, the players of a world without hunger are fed. */
const FEED_TICKS = 10;

/** Whether an entity is a player. */
const isPlayer = (entity: Entity | undefined): entity is Player => entity?.typeId === 'minecraft:player';

/** Whether a player may run the actions for operators, and enter hidden and full worlds. */
const isOperator = (player: Player): boolean => player.commandPermissionLevel >= CommandPermissionLevel.GameDirectors;

/** The online player in this level with a name. */
const playerNamed = (name: string): Player | undefined => world.getAllPlayers().find((player) => player.name === name);

/** The level a name or UUID names, attached or not. */
const levelNamed = (server: Jsprismarine, name: string): LevelInfo | undefined => {
    const wanted = name.toLowerCase();
    const levels = server.levels.list();
    return (
        levels.find((level) => level.attached && level.name.toLowerCase() === wanted) ??
        levels.find((level) => level.id === wanted || level.name.toLowerCase() === wanted)
    );
};

/** Puts a player in the game mode they were changed to in this level, or else in the level's. */
const applyGameMode = (server: Jsprismarine, player: Player): void => {
    const rules = worldRules(config, server.levels.current);
    const remembered = player.getDynamicProperty(GAME_MODE_PROPERTY);
    const mode = arrivalGameMode(rules, remembered);
    // A mode the level sets by now is no longer the player's own, so they follow the level again.
    if (remembered !== undefined && remembered === rules.gamemode) player.setDynamicProperty(GAME_MODE_PROPERTY);
    if (mode !== undefined && player.getGameMode() !== GAME_MODE[mode]) player.setGameMode(GAME_MODE[mode]);
};

/** Remembers a player's game mode in this level when it is not the level's, and forgets the last one when it is. */
const rememberGameMode = (server: Jsprismarine, player: Player, mode: string): void =>
    player.setDynamicProperty(GAME_MODE_PROPERTY, gameModeToRemember(worldRules(config, server.levels.current), mode));

/** Tells whoever ran a command how an operation that finished later went: a player in chat, the console in the log. */
const tell = (player: Player | undefined, message: string): void => {
    if (player?.isValid === true) player.sendMessage(message);
    else if (player === undefined) console.warn(`${LOG} ${message}`);
};

/**
 * Runs a level operation on the next tick, since a command's callback cannot change the world: not
 * at all when the player it acts on has left by then, and telling whoever ran the command when it
 * throws, as the command's own failure would have.
 */
const onTick = (caller: Caller, operation: () => void, player?: Player): void =>
    deferOperation(
        (callback) => system.run(callback),
        operation,
        (message) => tell(caller.player, `§c${message}`),
        player
    );

/** Takes an upgraded config value in, persists it, and then commits it to runtime state. */
const applyConfig = (
    server: Jsprismarine,
    migrated: { readonly value: unknown; readonly changed: boolean; readonly problems: readonly string[] }
): void => {
    // Persist before committing runtime state: if the write throws, `rawConfig` and `config`
    // keep their old values and a later reload retries the migration instead of applying
    // rules that never reached the file.
    if (migrated.changed) server.config.write(migrated.value);
    rawConfig = migrated.value;
    config = readConfig(migrated.value);
    rules = worldRules(config, server.levels.current);
    for (const problem of [...migrated.problems, ...config.problems])
        console.warn(`${LOG} addons/multiverse.config.json: ${problem}.`);
};

/** Takes a changed config file in, and puts the players here in this level's game mode when that changed. */
const changeConfig = (server: Jsprismarine, value: unknown): void => {
    const level = server.levels.current;
    const migrated = migrateConfig(
        value,
        (uuid): string | undefined => server.levels.list().find((each) => each.id === uuid)?.name
    );
    const before = worldRules(config, level).gamemode;
    if (worldRules(readConfig(migrated.value), level).gamemode === before) {
        applyConfig(server, migrated);
        return;
    }
    const players = world.getAllPlayers();
    // A mode changed in this tick has its event still to come, so it is remembered by the old rule first.
    for (const player of players)
        if (arrivedHere.has(player.id)) rememberGameMode(server, player, player.getGameMode());
    applyConfig(server, migrated);
    for (const player of players) applyGameMode(server, player);
};

/** Writes one world's rules, and takes the file in without waiting for its watch. */
const writeWorld = (server: Jsprismarine, level: LevelInfo, rules: World): void => {
    const file = configFile(rawConfig, new Map(config.worlds).set(level.name, rules));
    server.config.write(file);
    changeConfig(server, file);
};

const success = (message: string): CustomCommandResult => ({ status: CustomCommandStatus.Success, message });
const failure = (message: string): CustomCommandResult => ({ status: CustomCommandStatus.Failure, message });

/** Who ran a command: the player, if a player did, and whether they may run the operators' actions. */
interface Caller {
    readonly player?: Player;
    readonly operator: boolean;
}

/** The attached level a name or UUID names, when the caller may see it, or why not. */
const visibleLevel = (
    server: Jsprismarine,
    caller: Caller,
    name: string | undefined
): { readonly level: LevelInfo } | { readonly problem: string } => {
    if (name === undefined) return { problem: 'Name a world.' };
    const level = levelNamed(server, name);
    if (level === undefined || !level.attached || (worldRules(config, level).hidden && !caller.operator))
        return { problem: `There is no world ${name}. /mv list shows the worlds.` };
    return { level };
};

/** The names of the players in a level. */
const playersIn = ({ players }: LevelInfo): readonly string[] => players;

/** One line of `/mv list` and `/mv who` naming a level, with its alias. */
const levelLine = (level: LevelInfo): string => {
    const alias = worldRules(config, level).alias;
    return `${level.name}${alias === undefined ? '' : ` (${alias})`}`;
};

/** `/mv list`: every world the caller may see with its players, and for operators the hidden and unloaded ones. */
const listCommand = (server: Jsprismarine, caller: Caller): CustomCommandResult => {
    const levels = server.levels.list();
    const lines = levels
        .filter((level) => level.attached && (caller.operator || !worldRules(config, level).hidden))
        .map((level) => {
            const notes = [
                level.entry ? 'entry' : undefined,
                worldRules(config, level).hidden ? 'hidden' : undefined
            ].filter((note) => note !== undefined);
            return `${levelLine(level)}: ${playersIn(level).length} online${notes.length === 0 ? '' : ` §7[${notes.join(', ')}]§r`}`;
        });
    if (caller.operator) {
        const unloaded = levels.filter((level) => !level.attached).map((level) => level.name);
        if (unloaded.length > 0) lines.push(`§7Unloaded: ${unloaded.join(', ')}`);
    }
    return success(lines.join('\n'));
};

/** A rule as `/mv info` shows it. */
const onOff = (on: boolean): string => (on ? 'on' : 'off');

/** `/mv info <world>`: a world's rules, and its name, which the config file keys them by. */
const infoCommand = (server: Jsprismarine, caller: Caller, name: string | undefined): CustomCommandResult => {
    const found = visibleLevel(server, caller, name);
    if ('problem' in found) return failure(found.problem);
    const { level } = found;
    const rules = worldRules(config, level);
    const respawn =
        rules.respawnWorld === undefined
            ? undefined
            : server.levels.list().find((each) => each.name === rules.respawnWorld);
    return success(
        [
            `${levelLine(level)}: ${level.id}`,
            `Game mode: ${rules.gamemode ?? 'unchanged'}`,
            `Players: ${playersIn(level).length}${rules.playerLimit === undefined ? '' : ` of ${rules.playerLimit}`}`,
            `Respawn in: ${rules.respawnWorld === undefined ? 'the world' : (respawn?.name ?? rules.respawnWorld)}`,
            `Hidden: ${rules.hidden ? 'yes' : 'no'}`,
            `Damage: ${onOff(rules.damage)}, PvP: ${onOff(rules.damage && rules.pvp)}, hunger: ${onOff(rules.hunger)}`
        ].join('\n')
    );
};

/** Moves a player to a level's spawn, and tells them if the move failed. Settles once it is over. */
const sendTo = (server: Jsprismarine, player: Player, level: LevelInfo): Promise<void> =>
    server.levels.transfer(player, level.id, { toSpawn: true }).then(
        (landed) => {
            if (!landed) tell(player, `§cYou could not be moved to ${displayName(config, level)}.`);
        },
        (error: unknown) => tell(player, `§c${error instanceof Error ? error.message : String(error)}`)
    );

/**
 * `/mv tp <world> [player]`: sends the caller, or for an operator a named player in this world,
 * to a world's spawn.
 */
const tpCommand = (
    server: Jsprismarine,
    caller: Caller,
    name: string | undefined,
    target: string | undefined
): CustomCommandResult => {
    const found = visibleLevel(server, caller, name);
    if ('problem' in found) return failure(found.problem);
    const { level } = found;
    let player = caller.player;
    if (target !== undefined && target !== player?.name) {
        if (!caller.operator) return failure('Only an operator can send another player.');
        player = playerNamed(target);
        if (player === undefined)
            return failure(`No player named ${target} is in this world. /world tp moves a player from any world.`);
    }
    if (player === undefined) return failure('Name the player to send.');
    const refusal = entryRefusal(config, level, { operator: caller.operator, players: playersIn(level).length });
    if (refusal !== undefined) return failure(refusal);
    const sent = player;
    onTick(caller, () => void sendTo(server, sent, level), sent);
    return success(`Sending ${player.name} to ${displayName(config, level)}.`);
};

/** `/mv spawn`: sends the caller to the spawn of the world they are in. */
const spawnCommand = (server: Jsprismarine, caller: Caller): CustomCommandResult => {
    const player = caller.player;
    if (player === undefined) return failure('Only a player can go to a spawn.');
    const level = server.levels.current;
    onTick(caller, () => void sendTo(server, player, level), player);
    return success(`Sending you to the spawn of ${displayName(config, level)}.`);
};

/** `/mv who [world]`: the players in each world the caller may see, or in one. */
const whoCommand = (server: Jsprismarine, caller: Caller, name: string | undefined): CustomCommandResult => {
    let levels: readonly LevelInfo[];
    if (name === undefined) {
        levels = server.levels
            .list()
            .filter((level) => level.attached && (caller.operator || !worldRules(config, level).hidden));
    } else {
        const found = visibleLevel(server, caller, name);
        if ('problem' in found) return failure(found.problem);
        levels = [found.level];
    }
    return success(
        levels
            .map(
                (level) =>
                    `${levelLine(level)}: ${playersIn(level).length === 0 ? 'nobody' : playersIn(level).join(', ')}`
            )
            .join('\n')
    );
};

/** `/mv coords`: the caller's world, dimension and position. */
const coordsCommand = (server: Jsprismarine, caller: Caller): CustomCommandResult => {
    const player = caller.player;
    if (player === undefined) return failure('Only a player has a position.');
    const { x, y, z } = player.location;
    return success(
        `${levelLine(server.levels.current)}, ${player.dimension.id}: ${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}`
    );
};

/** `/mv create <name> [preset] [seed]`: creates a level, which opens once its spawn has generated. */
const createCommand = (
    server: Jsprismarine,
    caller: Caller,
    name: string | undefined,
    preset: string | undefined,
    seed: string | undefined
): CustomCommandResult => {
    if (name === undefined) return failure('Name the world to create.');
    onTick(caller, () =>
        server.levels
            .create(name, { ...(preset === undefined ? {} : { preset }), ...(seed === undefined ? {} : { seed }) })
            .then(
                (level) => tell(caller.player, `Created ${level.name}. /mv tp ${level.name} goes there.`),
                (error: unknown) => tell(caller.player, `§c${error instanceof Error ? error.message : String(error)}`)
            )
    );
    return success(`Creating ${name}.`);
};

/** `/mv load <world>`: attaches an unloaded level again. */
const loadCommand = (server: Jsprismarine, caller: Caller, name: string | undefined): CustomCommandResult => {
    if (name === undefined) return failure('Name the world to load.');
    onTick(caller, () =>
        server.levels.attach(name).then(
            (level) => tell(caller.player, `Loaded ${level.name}.`),
            (error: unknown) => tell(caller.player, `§c${error instanceof Error ? error.message : String(error)}`)
        )
    );
    return success(`Loading ${name}.`);
};

/** `/mv unload <world>`: saves a level, sends its players to the entry world and detaches it. Its files stay. */
const unloadCommand = (server: Jsprismarine, caller: Caller, name: string | undefined): CustomCommandResult => {
    if (name === undefined) return failure('Name the world to unload.');
    onTick(caller, () =>
        server.levels.detach(name).then(
            () => tell(caller.player, `Unloaded ${name}. Its files stay, and /mv load ${name} opens it again.`),
            (error: unknown) => tell(caller.player, `§c${error instanceof Error ? error.message : String(error)}`)
        )
    );
    return success(`Unloading ${name}.`);
};

/** `/mv setspawn`: makes the caller's position the spawn of the world they are in. */
const setspawnCommand = (server: Jsprismarine, caller: Caller): CustomCommandResult => {
    const player = caller.player;
    if (player === undefined) return failure('Only a player can set a spawn where they stand.');
    if (player.dimension.id !== 'minecraft:overworld')
        return failure("A world's spawn is in its Overworld. Stand there to set it.");
    const { x, y, z } = player.location;
    const spawn = { x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) };
    // A command's callback cannot change the world, so the spawn waits for the tick.
    system.run(() => world.setDefaultSpawnLocation(spawn));
    return success(
        `The spawn of ${displayName(config, server.levels.current)} is now ${spawn.x} ${spawn.y} ${spawn.z}.`
    );
};

/** `/mv modify <world> <property> <value>`: changes one rule of a world. */
const modifyCommand = (
    server: Jsprismarine,
    caller: Caller,
    name: string | undefined,
    property: string | undefined,
    value: string | undefined
): CustomCommandResult => {
    if (name === undefined || property === undefined || value === undefined)
        return failure('Usage: /mv modify <world> <property> <value>');
    const level = levelNamed(server, name);
    if (level === undefined) return failure(`There is no world ${name}. /mv list shows the worlds.`);
    const result = modify(worldRules(config, level), property, value, (each) => levelNamed(server, each));
    if (!result.ok) return failure(result.reason);
    system.run(() => writeWorld(server, level, result.world));
    return success(`Set ${property.toLowerCase()} of ${level.name} to ${value}.`);
};

/** Runs `/mv`. Anyone may run the {@link PLAYER_ACTIONS}; the rest are for operators and the console. */
const mv = (
    origin: CustomCommandOrigin,
    action: string,
    first?: string,
    second?: string,
    third?: string
): CustomCommandResult => {
    if (!isAction(action)) return failure(`Usage: /mv <${ACTIONS.join('|')}> ...`);
    const server = jsp;
    if (server === undefined) return failure(NEEDS_JSPRISMARINE);
    const source = origin.sourceEntity;
    const player = isPlayer(source) ? source : undefined;
    const caller: Caller = {
        ...(player === undefined ? {} : { player }),
        operator: player === undefined || isOperator(player)
    };
    if (!PLAYER_ACTIONS.includes(action) && !caller.operator) return failure(`Only an operator can run /mv ${action}.`);
    return run(server, caller, action, first, second, third);
};

/** Runs one action for a caller who may run it. */
const run = (
    server: Jsprismarine,
    caller: Caller,
    action: Action,
    first: string | undefined,
    second: string | undefined,
    third: string | undefined
): CustomCommandResult => {
    switch (action) {
        case 'list':
            return listCommand(server, caller);
        case 'info':
            return infoCommand(server, caller, first);
        case 'tp':
            return tpCommand(server, caller, first, second);
        case 'spawn':
            return spawnCommand(server, caller);
        case 'who':
            return whoCommand(server, caller, first);
        case 'coords':
            return coordsCommand(server, caller);
        case 'create':
            return createCommand(server, caller, first, second, third);
        case 'load':
            return loadCommand(server, caller, first);
        case 'unload':
            return unloadCommand(server, caller, first);
        case 'setspawn':
            return setspawnCommand(server, caller);
        case 'modify':
            return modifyCommand(server, caller, first, second, third);
    }
};

system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
    customCommandRegistry.registerEnum('jsp:mv_action', [...ACTIONS]);
    customCommandRegistry.registerCommand(
        {
            name: 'jsp:mv',
            description: 'Lists the worlds, moves between them, and for operators creates, loads and changes them.',
            permissionLevel: CommandPermissionLevel.Any,
            mandatoryParameters: [{ name: 'jsp:mv_action', type: CustomCommandParamType.Enum }],
            optionalParameters: [
                { name: 'world', type: CustomCommandParamType.String },
                { name: 'name', type: CustomCommandParamType.String },
                { name: 'value', type: CustomCommandParamType.String }
            ]
        },
        mv
    );
});

world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
    if (isPlayer(deadEntity)) diedHere.add(deadEntity.id);
});

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
    const server = jsp;
    if (server === undefined) return;
    // A player who joins the server or arrives from another level spawns here for the first time.
    if (initialSpawn) {
        applyGameMode(server, player);
        arrivedHere.add(player.id);
        return;
    }
    if (!diedHere.delete(player.id) || player.getSpawnPoint() !== undefined) return;
    const respawn = worldRules(config, server.levels.current).respawnWorld;
    const level = respawn === undefined ? undefined : server.levels.list().find((each) => each.name === respawn);
    if (level?.attached === true) void sendTo(server, player, level);
});

// `applyGameMode` raises this too, and what it sets is what is remembered already.
world.afterEvents.playerGameModeChange.subscribe(({ player, toGameMode }) => {
    if (jsp === undefined || !player.isValid) return;
    rememberGameMode(jsp, player, toGameMode);
});

/** Fills a player's hunger bar and the saturation under it, so neither ever shows a drop. */
const feed = (player: Player): void => {
    for (const id of ['minecraft:player.hunger', 'minecraft:player.saturation'] as const) {
        const bar = player.getComponent(id);
        if (bar !== undefined && bar.currentValue < bar.effectiveMax) bar.resetToMaxValue();
    }
    const exhaustion = player.getComponent('minecraft:player.exhaustion');
    if (exhaustion !== undefined && exhaustion.currentValue > 0) exhaustion.resetToMinValue();
};

// Canceled here, a blow never lands: no health, no push, no hurt animation and no sound.
world.beforeEvents.entityHurt.subscribe((event) => {
    if (rules.damage && rules.pvp) return;
    const { hurtEntity, damageSource } = event;
    const attacker = damageSource.damagingEntity;
    const verdict = judgeHurt(rules, {
        cause: damageSource.cause,
        onPlayer: isPlayer(hurtEntity),
        byOtherPlayer: isPlayer(attacker) && attacker.id !== hurtEntity.id
    });
    if (verdict === 'allow') return;
    event.cancel = true;
    const server = jsp;
    if (verdict !== 'rescue' || server === undefined || !isPlayer(hurtEntity) || rescued.has(hurtEntity.id)) return;
    rescued.add(hurtEntity.id);
    // A before-event cannot move anyone, so the player goes on the tick.
    system.run(() => {
        if (hurtEntity.isValid)
            void sendTo(server, hurtEntity, server.levels.current).then(() => rescued.delete(hurtEntity.id));
        else rescued.delete(hurtEntity.id);
    });
});

system.runInterval(() => {
    if (!rules.hunger) for (const player of world.getAllPlayers()) feed(player);
}, FEED_TICKS);

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
    rescued.delete(playerId);
    diedHere.delete(playerId);
    arrivedHere.delete(playerId);
});

/** Provides {@link WORLDS_SERVICE} where the server has a service registry. */
const provideService = async (server: Jsprismarine): Promise<void> => {
    const services = await loadServices();
    /** The attached level an argument names. */
    const attached = (name: unknown): LevelInfo | undefined => {
        const level = typeof name === 'string' ? levelNamed(server, name) : undefined;
        return level?.attached === true ? level : undefined;
    };
    services?.provide(WORLDS_SERVICE, {
        version: WORLDS_SERVICE_VERSION,
        methods: {
            refusal: (playerId, name) => {
                const level = attached(name);
                if (level === undefined) return `There is no world ${String(name)}.`;
                const player = world.getAllPlayers().find((each) => each.id === playerId);
                const operator = player !== undefined && isOperator(player);
                return entryRefusal(config, level, { operator, players: playersIn(level).length }) ?? null;
            },
            displayName: (name) => {
                const level = attached(name);
                return level === undefined ? null : displayName(config, level);
            }
        } satisfies Record<keyof typeof WORLDS_SERVICE_METHODS, (...args: unknown[]) => unknown>
    });
};

// Neither module is in the manifest, and both load with import(): Bedrock Dedicated Server refuses
// a pack that declares a module it does not know or imports one statically. There the imports
// reject, and `/mv` says what it needs.
import('@jsprismarine/server').then(
    (server) => {
        if (!('config' in server) || !('levels' in server)) return;
        jsp = server;
        applyConfig(
            server,
            migrateConfig(server.config.value, (uuid) => server.levels.list().find((level) => level.id === uuid)?.name)
        );
        server.config.afterEvents.change.subscribe(({ value }) => changeConfig(server, value));
        void provideService(server);
    },
    () => {}
);
import('@jsprismarine/placeholders').then(
    (placeholders) => {
        placeholders.register('multiverse', {
            keys: ['world', 'alias'],
            resolve: (key) => {
                // Every player a pack renders for is in the level the pack runs in.
                const level = jsp?.levels.current;
                if (level === undefined) return undefined;
                return key === 'world' ? level.name : displayName(config, level);
            }
        });
    },
    () => {}
);
