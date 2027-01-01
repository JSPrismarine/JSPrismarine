/**
 * What Multiverse decides on its own: what the config file may hold, and what `/mv modify`
 * changes. A world is one of the server's levels, and the file keys each world's rules by the
 * level's name. Nothing here imports a module at run time, so the tests and the docs build load
 * it directly.
 */

/** The game modes a world can put its players in, as the config file names them. */
export const GAME_MODES = ['survival', 'creative', 'adventure', 'spectator'] as const;
export type GameModeName = (typeof GAME_MODES)[number];

/** The words `/mv` takes first, in the order its enum lists them. */
export const ACTIONS = Object.freeze([
    'list',
    'info',
    'tp',
    'spawn',
    'who',
    'coords',
    'create',
    'load',
    'unload',
    'setspawn',
    'modify'
] as const);
export type Action = (typeof ACTIONS)[number];

/** The actions anyone may run. The others are for operators and the console. */
export const PLAYER_ACTIONS: readonly Action[] = ['list', 'info', 'tp', 'spawn', 'who', 'coords'];

/** The properties `/mv modify` sets, each with the values it takes. */
export const PROPERTIES = {
    alias: 'a name to show for the world, or none',
    gamemode: `${GAME_MODES.join(', ')} or none`,
    hidden: 'true or false',
    playerlimit: 'a whole number of players, or none',
    respawnworld: 'a world, or none',
    damage: 'true or false',
    pvp: 'true or false',
    hunger: 'true or false'
} as const;
export type Property = keyof typeof PROPERTIES;

/** One world's rules. */
export interface World {
    /** The name players see, in place of the level's name. */
    readonly alias?: string;
    /** The game mode a player is put in on arrival, unless theirs was changed in this world. */
    readonly gamemode?: GameModeName;
    /** Whether the world is left out of `/mv list` for players, and closed to them. */
    readonly hidden: boolean;
    /** How many players `/mv tp` lets in at once. */
    readonly playerLimit?: number;
    /** The name of the level a player who dies here respawns in, when they have no bed or anchor. */
    readonly respawnWorld?: string;
    /** Whether anything in the world takes damage. */
    readonly damage: boolean;
    /** Whether players can hurt each other. */
    readonly pvp: boolean;
    /** Whether players get hungry. */
    readonly hunger: boolean;
}

/** The rules that are on or off, by the name the config file gives each. */
const SWITCHES = ['hidden', 'damage', 'pvp', 'hunger'] as const satisfies readonly (Property & keyof World)[];

/** The config file as Multiverse reads it. */
export interface Config {
    /** Every world with rules, by level name, in the file's order. */
    readonly worlds: ReadonlyMap<string, World>;
    /** What the file held that Multiverse left out, each a sentence without its full stop. */
    readonly problems: readonly string[];
}

/** A level as Multiverse needs to know it. */
export interface LevelRef {
    readonly id: string;
    readonly name: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether a string is a UUID, the way the server writes a level's. */
export const isUuid = (value: string): boolean =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

/** Whether a value is one of {@link GAME_MODES}. */
export const isGameMode = (value: unknown): value is GameModeName =>
    typeof value === 'string' && (GAME_MODES as readonly string[]).includes(value);

/** Whether a value is one of {@link ACTIONS}. */
export const isAction = (value: unknown): value is Action =>
    typeof value === 'string' && (ACTIONS as readonly string[]).includes(value);

/** Whether a value is one of the {@link PROPERTIES}. */
export const isProperty = (value: string): value is Property => Object.hasOwn(PROPERTIES, value);

/** The rules of a world the file has none for. */
export const DEFAULT_WORLD: World = { hidden: false, damage: true, pvp: true, hunger: true };

/** The layout of `addons/multiverse.config.json` this release reads and writes. */
export const CONFIG_SCHEMA_VERSION = 1 as const;

/** Reads one world's rules, naming each field it leaves out. */
const readWorld = (id: string, value: Record<string, unknown>, problems: string[]): World => {
    const where = `\`worlds.${id}`;
    let world: World = DEFAULT_WORLD;
    const { alias, gamemode, playerLimit, respawnWorld } = value;
    if (alias !== undefined) {
        if (typeof alias === 'string' && alias.length > 0) world = { ...world, alias };
        else problems.push(`${where}.alias\` is not a name`);
    }
    if (gamemode !== undefined) {
        if (isGameMode(gamemode)) world = { ...world, gamemode };
        else problems.push(`${where}.gamemode\` is not one of ${GAME_MODES.join(', ')}`);
    }
    for (const rule of SWITCHES) {
        const on = value[rule];
        if (typeof on === 'boolean') world = { ...world, [rule]: on };
        else if (on !== undefined) problems.push(`${where}.${rule}\` is not true or false`);
    }
    if (playerLimit !== undefined) {
        if (typeof playerLimit === 'number' && Number.isInteger(playerLimit) && playerLimit >= 0)
            world = { ...world, playerLimit };
        else problems.push(`${where}.playerLimit\` is not a whole number, 0 or more`);
    }
    if (respawnWorld !== undefined) {
        if (typeof respawnWorld === 'string') world = { ...world, respawnWorld };
        else problems.push(`${where}.respawnWorld\` is not a level name`);
    }
    return world;
};

/**
 * Upgrades a config an older release wrote: its `worlds` were keyed by each level's UUID and its
 * `respawnWorld` held one. Converts both to level names with `nameOf`, and marks the file with
 * the current `schemaVersion`. A world whose UUID names no level is left out and named in
 * `problems`. A file already at the current version comes back unchanged.
 * @returns The value to store, whether it differs from `value`, and the problems the upgrade left out.
 */
export const migrateConfig = (
    value: unknown,
    nameOf: (uuid: string) => string | undefined
): { readonly value: unknown; readonly changed: boolean; readonly problems: readonly string[] } => {
    const problems: string[] = [];
    if (!isRecord(value)) return { value, changed: false, problems };
    const version = value.schemaVersion;
    if (typeof version === 'number' && Number.isInteger(version) && version >= CONFIG_SCHEMA_VERSION) {
        return { value, changed: false, problems };
    }
    const listed = value.worlds;
    if (!isRecord(listed)) {
        return { value: { ...value, schemaVersion: CONFIG_SCHEMA_VERSION }, changed: true, problems };
    }
    // A null prototype keeps a level named `__proto__` as an own property instead of replacing
    // the object's prototype, so no world is silently dropped by an inherited setter.
    const worlds: Record<string, unknown> = Object.create(null);
    let changed = true; // the rewrite adds `schemaVersion` even when no world key changes
    const names = new Set<string>();
    for (const [key, rules] of Object.entries(listed)) {
        const name = isUuid(key) ? nameOf(key.toLowerCase()) : key;
        if (name === undefined) {
            problems.push(`\`worlds.${key}\` names no level; its rules are left out`);
            changed = true;
            continue;
        }
        if (name !== key) changed = true;
        if (names.has(name)) {
            problems.push(
                `\`worlds.${key}\` and an earlier world both name the level ${name}; the first one's rules are kept`
            );
            changed = true;
            continue;
        }
        names.add(name);
        worlds[name] = migrateWorld(rules, nameOf);
    }
    return { value: { ...value, schemaVersion: CONFIG_SCHEMA_VERSION, worlds }, changed, problems };
};

/** Converts one old world's rules: its `respawnWorld` UUID to a level name. */
const migrateWorld = (rules: unknown, nameOf: (uuid: string) => string | undefined): unknown => {
    if (!isRecord(rules)) return rules;
    const { respawnWorld, ...rest } = rules;
    if (typeof respawnWorld === 'string' && isUuid(respawnWorld)) {
        const name = nameOf(respawnWorld.toLowerCase());
        if (name !== undefined) return { ...rest, respawnWorld: name };
    }
    return rules;
};

/**
 * Reads the config file's value. A world or a field of the wrong shape is left out and named in
 * `problems`, so a typo in one world does not take the others down.
 * @param value - The parsed file, or undefined when there is none.
 */
export const readConfig = (value: unknown): Config => {
    const problems: string[] = [];
    const worlds = new Map<string, World>();
    if (value === undefined) return { worlds, problems };
    if (!isRecord(value)) return { worlds, problems: ['the file is not a JSON object'] };
    const listed = value.worlds;
    if (listed === undefined) return { worlds, problems };
    if (!isRecord(listed)) return { worlds, problems: ['`worlds` is not an object'] };
    for (const [name, rules] of Object.entries(listed)) {
        if (!isRecord(rules)) problems.push(`\`worlds.${name}\` is not an object`);
        else worlds.set(name, readWorld(name, rules, problems));
    }
    return { worlds, problems };
};

/** The rules of a level: the file's, keyed by level name, or the defaults. */
export const worldRules = (config: Config, level: LevelRef): World => config.worlds.get(level.name) ?? DEFAULT_WORLD;

/**
 * The game mode to put a player in as they arrive in a world, or undefined to leave theirs alone.
 * @param world - The world's rules.
 * @param remembered - What the player's record in the world holds from {@link gameModeToRemember}.
 */
export const arrivalGameMode = (world: World, remembered: unknown): GameModeName | undefined =>
    world.gamemode !== undefined && isGameMode(remembered) ? remembered : world.gamemode;

/**
 * What to remember of a player whose game mode changed in a world: the new mode, or undefined to
 * forget the last one, when the new mode is the world's own or the world sets none.
 * @param world - The world's rules.
 * @param mode - The mode the player is in now, in any letter case.
 */
export const gameModeToRemember = (world: World, mode: string): GameModeName | undefined => {
    const name = mode.toLowerCase();
    return world.gamemode !== undefined && name !== world.gamemode && isGameMode(name) ? name : undefined;
};

/** A level's name as players see it: its alias, or its name. */
export const displayName = (config: Config, level: LevelRef): string => worldRules(config, level).alias ?? level.name;

/** The file's value for one world's rules, leaving out the defaults. */
const worldFile = (world: World): Record<string, unknown> => {
    const file: Record<string, unknown> = {};
    if (world.alias !== undefined) file.alias = world.alias;
    if (world.gamemode !== undefined) file.gamemode = world.gamemode;
    for (const rule of SWITCHES) if (world[rule] !== DEFAULT_WORLD[rule]) file[rule] = world[rule];
    if (world.playerLimit !== undefined) file.playerLimit = world.playerLimit;
    if (world.respawnWorld !== undefined) file.respawnWorld = world.respawnWorld;
    return file;
};

/**
 * The file to write for a set of worlds, keeping whatever else the owner put in it.
 * @param raw - The file as it is now.
 * @param worlds - Every world's rules, by level name, in order.
 */
export const configFile = (raw: unknown, worlds: ReadonlyMap<string, World>): Record<string, unknown> => {
    const base = isRecord(raw) ? raw : {};
    // Mark the serialized format so a later read does not treat UUID-shaped level names as legacy
    // UUID keys. A null prototype keeps a level named `__proto__` as an own property.
    const worldsFile: Record<string, unknown> = Object.create(null);
    for (const [name, world] of [...worlds]) worldsFile[name] = worldFile(world);
    return {
        ...base,
        schemaVersion: CONFIG_SCHEMA_VERSION,
        worlds: worldsFile
    };
};

/** What `/mv modify` asks for: the world's rules after the change, or why it is refused. */
export type Modification =
    { readonly ok: true; readonly world: World } | { readonly ok: false; readonly reason: string };

/**
 * Applies `/mv modify <world> <property> <value>` to a world's rules.
 * @param world - Its rules now.
 * @param property - The property, as typed.
 * @param value - The value, as typed. `none` clears a property that may be unset.
 * @param levelNamed - The level a name or UUID names, for `respawnworld`.
 */
export const modify = (
    world: World,
    property: string,
    value: string,
    levelNamed: (name: string) => LevelRef | undefined
): Modification => {
    const key = property.toLowerCase();
    if (!isProperty(key))
        return {
            ok: false,
            reason: `There is no property ${property}. Set one of ${Object.keys(PROPERTIES).join(', ')}.`
        };
    const refuse = (): Modification => ({ ok: false, reason: `${key} takes ${PROPERTIES[key]}.` });
    const none = value.toLowerCase() === 'none';
    switch (key) {
        case 'alias': {
            if (none) {
                const { alias: _cleared, ...rest } = world;
                return { ok: true, world: rest };
            }
            return value.length > 0 ? { ok: true, world: { ...world, alias: value } } : refuse();
        }
        case 'gamemode': {
            if (none) {
                const { gamemode: _cleared, ...rest } = world;
                return { ok: true, world: rest };
            }
            const mode = value.toLowerCase();
            return isGameMode(mode) ? { ok: true, world: { ...world, gamemode: mode } } : refuse();
        }
        case 'hidden':
        case 'damage':
        case 'pvp':
        case 'hunger': {
            const flag = value.toLowerCase();
            if (flag !== 'true' && flag !== 'false') return refuse();
            return { ok: true, world: { ...world, [key]: flag === 'true' } };
        }
        case 'playerlimit': {
            if (none) {
                const { playerLimit: _cleared, ...rest } = world;
                return { ok: true, world: rest };
            }
            const limit = Number(value);
            return /^\d+$/.test(value) && Number.isSafeInteger(limit)
                ? { ok: true, world: { ...world, playerLimit: limit } }
                : refuse();
        }
        case 'respawnworld': {
            if (none) {
                const { respawnWorld: _cleared, ...rest } = world;
                return { ok: true, world: rest };
            }
            const level = levelNamed(value);
            return level === undefined
                ? { ok: false, reason: `There is no world ${value}. /mv list shows the worlds.` }
                : { ok: true, world: { ...world, respawnWorld: level.name } };
        }
    }
};

/** A blow about to land, as {@link judgeHurt} weighs it. */
export interface Hurt {
    /** The Script API's name for what causes it, such as `fall`. */
    readonly cause: string;
    /** Whether it lands on a player. */
    readonly onPlayer: boolean;
    /** Whether another player is behind it, by hand or through a projectile. */
    readonly byOtherPlayer: boolean;
}

/**
 * What to do with a blow: let it land, cancel it, or cancel it and bring the player back to the
 * world's spawn.
 *
 * `/kill` lands whatever the rules say. With `damage` off the void still removes mobs, which
 * would otherwise fall forever, and a player in it goes back to the spawn for the same reason.
 * @param world - The rules of the world it lands in.
 */
export const judgeHurt = (world: World, hurt: Hurt): 'allow' | 'cancel' | 'rescue' => {
    if (hurt.cause === 'selfDestruct') return 'allow';
    if (!world.damage) {
        if (hurt.cause !== 'void') return 'cancel';
        return hurt.onPlayer ? 'rescue' : 'allow';
    }
    return !world.pvp && hurt.onPlayer && hurt.byOtherPlayer ? 'cancel' : 'allow';
};

/** Who asks to enter a world, and how full it is. */
export interface Visit {
    /** Whether the player may enter hidden and full worlds. */
    readonly operator: boolean;
    /** How many players are in the world now. */
    readonly players: number;
}

/**
 * Why a player may not enter a world, or undefined when they may.
 * @param config - The config file.
 * @param level - The world they go to.
 */
export const entryRefusal = (config: Config, level: LevelRef, { operator, players }: Visit): string | undefined => {
    if (operator) return undefined;
    const { hidden, playerLimit } = worldRules(config, level);
    if (hidden) return `There is no world ${level.name}. /mv list shows the worlds.`;
    return playerLimit !== undefined && players >= playerLimit
        ? `${displayName(config, level)} is full: ${playerLimit} players.`
        : undefined;
};
