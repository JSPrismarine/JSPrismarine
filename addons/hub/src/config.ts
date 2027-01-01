/**
 * What the hub's config file may hold, read without the engine: the lobby, how logins start, the
 * selector item, and the destinations the owner defines or overrides. Nothing here imports a module
 * at run time, so the tests and the docs build load it directly.
 */

import { isRecord } from './isRecord.ts';
import type { LevelSettings } from './levels.ts';
import { readLevels } from './levels.ts';

/** A destination the config file defines: an id of its own, without a `:`. */
export const CONFIG_ID = /^[a-z][a-z0-9_-]{0,63}$/;

/** {@link CONFIG_ID} in words, for the error messages and the README. */
export const CONFIG_ID_RULE = '1 to 64 lowercase letters, digits, `_` and `-`, starting with a letter';

/** A part of an addon's destination id: the placeholder name rule the service registry uses. */
const ID_PART = '[a-z][a-z0-9_]*';

/** A destination an addon registers: `namespace:name`, which a config entry can only override. */
export const ADDON_ID = new RegExp(`^${ID_PART}:${ID_PART}$`);

/** The namespace the hub keeps for itself. Its one destination is the lobby. */
export const HUB_NAMESPACE = 'hub';

/** The lobby's destination, which a config entry overrides as it does an addon's. */
export const LOBBY_ID = `${HUB_NAMESPACE}:lobby`;

/** The fields any config entry may set, the ones an override changes on an addon's destination. */
export const SHARED_FIELDS = ['name', 'description', 'icon', 'permission', 'order', 'hidden'] as const;

/** The fields only a destination the config file defines has: where it leads. */
export const TARGET_FIELDS = ['level', 'toSpawn'] as const;

/** Where a destination sorts when nothing gives it an order. */
export const DEFAULT_ORDER = 0;

/** What each field of a config entry does, as the README's tables say it. */
export const FIELD_DOCS = {
    name: "The text on the selector's button. A destination of the file's own needs one.",
    description: 'A second line under the name.',
    icon: 'A texture path for the button, such as `textures/items/compass`.',
    permission:
        "A node a player must hold to see and use the destination, spelled as `permissions.json` spells one, such as `hub.staff` or `rpg.*`. On an override it adds to the addon's own.",
    order: `Where it sorts. Lower comes first, and \`${DEFAULT_ORDER}\` when left out.`,
    hidden: '`true` leaves it out of the selector.',
    level: 'The level it leads to, by name or UUID. Needed.',
    toSpawn: "`true` sends the player to the level's spawn. Otherwise they go back to where they last were there."
} as const satisfies Readonly<Record<(typeof SHARED_FIELDS)[number] | (typeof TARGET_FIELDS)[number], string>>;

/** A field any config entry may set: one of {@link SHARED_FIELDS}. */
export type SharedField = (typeof SHARED_FIELDS)[number];
/** A field only a destination of the config file's own has: one of {@link TARGET_FIELDS}. */
export type TargetField = (typeof TARGET_FIELDS)[number];
/** Any field a config entry may hold, as the file spells it. */
export type Field = SharedField | TargetField;

/** What any entry sets: on its own destination, or over an addon's. A field left out keeps its value. */
export interface Presentation {
    /** The name on the selector's button. */
    readonly name?: string;
    /** A line under the name. */
    readonly description?: string;
    /** A texture path for the button, such as `textures/items/compass`. */
    readonly icon?: string;
    /** A node a player must hold to see and use the destination. */
    readonly permission?: string;
    /** Where the destination sorts: lower first. */
    readonly order?: number;
    /** Whether the selector leaves the destination out. */
    readonly hidden?: boolean;
}

/** A destination the config file defines. */
export interface ConfigDestination extends Presentation {
    readonly kind: 'destination';
    readonly name: string;
    /** The level it leads to, by name or UUID. */
    readonly level: string;
    /** Whether a player arrives at the level's spawn rather than where they last were there. */
    readonly toSpawn?: boolean;
}

/** A config entry that changes an addon's destination, or the lobby's. */
export interface ConfigOverride extends Presentation {
    readonly kind: 'override';
}

/** One entry under the file's `destinations`: a destination of the file's own, or an override of another. */
export type ConfigEntry = ConfigDestination | ConfigOverride;

/** The selector item: the item and the hotbar slot it goes in. */
export interface SelectorItem {
    /** The item's type id. */
    readonly item: string;
    /** The hotbar slot, 0 to 8. */
    readonly slot: number;
    /** The name the item shows. */
    readonly name: string;
}

/** The config file as the hub reads it. */
export interface Config {
    /** The lobby, by level name or UUID. The level `level-name` names when left out. */
    readonly lobby?: string;
    /** Whether every login starts in the lobby, rather than where the player logged out. */
    readonly alwaysStartInLobby: boolean;
    /** The selector item, or `undefined` when the owner turned it off. */
    readonly selector: SelectorItem | undefined;
    /** Every entry, by id, in the file's order. */
    readonly destinations: ReadonlyMap<string, ConfigEntry>;
    /** The inventory and the bounds of single levels, by the key the file names each level with. */
    readonly levels: ReadonlyMap<string, LevelSettings>;
    /** What the file held that the hub left out, each a sentence without its full stop. */
    readonly problems: readonly string[];
}

/** The selector item a file without `selector` gets. */
export const DEFAULT_SELECTOR: SelectorItem = { item: 'minecraft:compass', slot: 4, name: 'Destinations' };

/** The config of a server with no file. */
export const DEFAULT_CONFIG: Config = {
    alwaysStartInLobby: false,
    selector: DEFAULT_SELECTOR,
    destinations: new Map(),
    levels: new Map(),
    problems: []
};

/** What each key of the config file does, as the README says it. */
export const CONFIG_DOCS = {
    lobby: 'The lobby, by level name or UUID. The `level-name` level when left out, or when the level named is not attached.',
    alwaysStartInLobby: `\`true\` sends every login outside the lobby to the lobby. \`${DEFAULT_CONFIG.alwaysStartInLobby}\` by default.`,
    selector: 'The item, the hotbar slot from 0 to 8 and the name of the selector item. `false` gives no item.',
    destinations: 'The destinations and overrides, by id.',
    levels: 'The inventory and the bounds of single levels ([below](#levels-in-the-config-file)).'
} as const satisfies Readonly<Record<Exclude<keyof Config, 'problems'>, string>>;

/** Whether a field is one of {@link SHARED_FIELDS} or {@link TARGET_FIELDS}. */
export const isField = (value: string): value is Field =>
    (SHARED_FIELDS as readonly string[]).includes(value) || (TARGET_FIELDS as readonly string[]).includes(value);

/** Whether an id names a destination the config file may define, as opposed to one it overrides. */
export const isConfigId = (id: string): boolean => CONFIG_ID.test(id);

/** Whether an id names an addon's destination, or the lobby's. */
export const isAddonId = (id: string): boolean => ADDON_ID.test(id);

/**
 * Whether a string is a node a player can be required to hold: the server's spelling of a node,
 * non-empty segments separated by dots with `*` alone or as the last segment, without the leading
 * `-` of a negation, which a player holds nothing of. The pack runs without the server's modules,
 * so this repeats `checkNode` in `packages/prismarine/src/permission/model.ts`; keep the two alike.
 */
export const isPermissionNode = (value: string): boolean => {
    const segments = value.split('.');
    return (
        value !== '' &&
        segments.every(
            (segment, index) => /^[^\s.*-][^\s.*]*$/.test(segment) || (segment === '*' && index === segments.length - 1)
        )
    );
};

/** Reads what any entry may set, naming each field it leaves out. */
const readPresentation = (where: string, value: Record<string, unknown>, problems: string[]): Presentation => {
    const presentation: { -readonly [Key in keyof Presentation]: Presentation[Key] } = {};
    const { name, description, icon, permission, order, hidden } = value;
    if (name !== undefined) {
        if (typeof name === 'string' && name.trim().length > 0) presentation.name = name;
        else problems.push(`${where}.name\` is not a name`);
    }
    if (description !== undefined) {
        if (typeof description === 'string') presentation.description = description;
        else problems.push(`${where}.description\` is not text`);
    }
    if (icon !== undefined) {
        if (typeof icon === 'string' && icon.length > 0) presentation.icon = icon;
        else problems.push(`${where}.icon\` is not a texture path`);
    }
    if (permission !== undefined) {
        if (typeof permission === 'string' && isPermissionNode(permission)) presentation.permission = permission;
        else problems.push(`${where}.permission\` is not a permission node`);
    }
    if (order !== undefined) {
        if (typeof order === 'number' && Number.isFinite(order)) presentation.order = order;
        else problems.push(`${where}.order\` is not a number`);
    }
    if (hidden !== undefined) {
        if (typeof hidden === 'boolean') presentation.hidden = hidden;
        else problems.push(`${where}.hidden\` is not true or false`);
    }
    return presentation;
};

/**
 * Reads one entry, or `undefined` when it cannot be used. An entry with a problem in a field
 * keeps the rest of its fields; one without what its kind needs is left out.
 */
const readEntry = (id: string, value: unknown, problems: string[]): ConfigEntry | undefined => {
    const where = `\`destinations.${id}`;
    if (!isConfigId(id) && !isAddonId(id)) {
        problems.push(
            `${where}\` is not an id: a destination of the file's own is ${CONFIG_ID_RULE}, and an override names an addon's destination as \`namespace:name\``
        );
        return undefined;
    }
    if (!isRecord(value)) {
        problems.push(`${where}\` is not an object`);
        return undefined;
    }
    const before = problems.length;
    const presentation = readPresentation(where, value, problems);
    // A permission the hub cannot read must not open the destination to everyone: a destination
    // of the file's own is left out, and an override hides the destination it restricts.
    const unreadablePermission = value.permission !== undefined && presentation.permission === undefined;
    if (isAddonId(id)) {
        for (const field of TARGET_FIELDS)
            if (value[field] !== undefined)
                problems.push(`${where}.${field}\` is left out: an override cannot change where a destination leads`);
        return { kind: 'override', ...presentation, ...(unreadablePermission ? { hidden: true } : {}) };
    }
    if (unreadablePermission) return undefined;
    const { level, toSpawn } = value;
    if (typeof level !== 'string' || level.trim().length === 0) {
        problems.push(`${where}.level\` is missing: a destination needs the level it leads to`);
        return undefined;
    }
    if (presentation.name === undefined) {
        // A name that failed to read was reported already.
        if (problems.length === before) problems.push(`${where}.name\` is missing`);
        return undefined;
    }
    let destination: ConfigDestination = { kind: 'destination', ...presentation, name: presentation.name, level };
    if (toSpawn !== undefined) {
        if (typeof toSpawn === 'boolean') destination = { ...destination, toSpawn };
        else problems.push(`${where}.toSpawn\` is not true or false`);
    }
    return destination;
};

/** Reads the selector item, or the default when the file has none. */
const readSelector = (value: unknown, problems: string[]): SelectorItem | undefined => {
    if (value === undefined) return DEFAULT_SELECTOR;
    if (value === false) return undefined;
    if (!isRecord(value)) {
        problems.push('`selector` is not an object or false');
        return DEFAULT_SELECTOR;
    }
    let selector = DEFAULT_SELECTOR;
    const { item, slot, name } = value;
    if (item !== undefined) {
        if (typeof item === 'string' && /^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(item)) selector = { ...selector, item };
        else problems.push('`selector.item` is not an item id such as `minecraft:compass`');
    }
    if (slot !== undefined) {
        if (typeof slot === 'number' && Number.isInteger(slot) && slot >= 0 && slot <= 8)
            selector = { ...selector, slot };
        else problems.push('`selector.slot` is not a hotbar slot from 0 to 8');
    }
    if (name !== undefined) {
        if (typeof name === 'string' && name.length > 0) selector = { ...selector, name };
        else problems.push('`selector.name` is not a name');
    }
    return selector;
};

/**
 * Reads the config file's value.
 * @param value - The parsed file, or `undefined` while there is none.
 * @param previous - The config last read. A setting or an entry that has a problem now keeps its
 * value from there, so a typo in the file does not change what works.
 */
export const readConfig = (value: unknown, previous: Config = DEFAULT_CONFIG): Config => {
    if (value === undefined) return DEFAULT_CONFIG;
    if (!isRecord(value)) return { ...previous, problems: ['the file is not a JSON object, so the last one stays'] };
    const problems: string[] = [];
    const { lobby, alwaysStartInLobby, selector, destinations, levels } = value;
    const selectorProblems = problems.length;
    const readSelectorItem = readSelector(selector, problems);
    let config: Config = {
        ...DEFAULT_CONFIG,
        selector: problems.length > selectorProblems ? previous.selector : readSelectorItem,
        levels: readLevels(levels, previous.levels, problems)
    };
    if (lobby !== undefined) {
        if (typeof lobby === 'string' && lobby.length > 0) config = { ...config, lobby };
        else {
            problems.push('`lobby` is not a level name or UUID, so the last one stays');
            if (previous.lobby !== undefined) config = { ...config, lobby: previous.lobby };
        }
    }
    if (alwaysStartInLobby !== undefined) {
        if (typeof alwaysStartInLobby === 'boolean') config = { ...config, alwaysStartInLobby };
        else {
            problems.push('`alwaysStartInLobby` is not true or false, so the last value stays');
            config = { ...config, alwaysStartInLobby: previous.alwaysStartInLobby };
        }
    }
    const entries = new Map<string, ConfigEntry>();
    if (destinations !== undefined && !isRecord(destinations)) {
        problems.push('`destinations` is not an object keyed by id, so the last ones stay');
        return { ...config, destinations: previous.destinations, problems };
    }
    for (const [id, entry] of Object.entries(destinations ?? {})) {
        const before = problems.length;
        const read = readEntry(id, entry, problems);
        const last = previous.destinations.get(id);
        // An entry with a problem keeps the value it had while it had none, unless the problem is
        // its permission: an unreadable permission stays closed, never the last, maybe open, value.
        const permissionUnreadable =
            isRecord(entry) &&
            entry.permission !== undefined &&
            (typeof entry.permission !== 'string' || !isPermissionNode(entry.permission));
        const kept = problems.length > before && last !== undefined && !permissionUnreadable ? last : read;
        if (kept !== undefined) entries.set(id, kept);
    }
    return { ...config, destinations: entries, problems };
};

/** One entry as the file spells it: its fields without the `kind` the hub reads it as. */
export const entryFile = (entry: ConfigEntry): Record<string, unknown> => {
    const { kind: _kind, ...fields } = entry;
    return fields;
};

/**
 * The file with some entries written or removed, keeping everything else as the owner wrote it:
 * their other keys, every other entry even one the hub could not read, the entries' order, and the
 * keys of a written entry the hub does not read, such as an owner's note.
 * @param raw - The file's value as last read.
 * @param changes - The entries to write by id, or `undefined` for one to remove.
 */
export const configFile = (
    raw: unknown,
    changes: ReadonlyMap<string, ConfigEntry | undefined>
): Record<string, unknown> => {
    const file = isRecord(raw) ? { ...raw } : {};
    const destinations: Record<string, unknown> = isRecord(file.destinations) ? { ...file.destinations } : {};
    for (const [id, entry] of changes) {
        if (entry === undefined) {
            delete destinations[id];
            continue;
        }
        const written = destinations[id];
        const kept: Record<string, unknown> = isRecord(written) ? { ...written } : {};
        // The fields the hub reads come from the entry, so a field it cleared stays cleared.
        for (const field of [...SHARED_FIELDS, ...TARGET_FIELDS]) delete kept[field];
        destinations[id] = { ...kept, ...entryFile(entry) };
    }
    file.destinations = destinations;
    return file;
};
