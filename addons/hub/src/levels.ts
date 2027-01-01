/**
 * What the config file says about single levels, under `levels`: the inventory a player gets there,
 * and the bounds they are kept in. Nothing here imports a module at run time, so the tests and the
 * docs build load it directly.
 */
import { isRecord } from './isRecord.ts';

/** The key under `levels` that stands for the lobby, whichever level it is. */
export const LOBBY_KEY = 'hub:lobby';

/** The dimension bounds are in when they name none. */
export const DEFAULT_BOUNDS_DIMENSION = 'minecraft:overworld';

/** The worn slots an item can go in, beside the numbered ones. */
export const WORN_SLOTS = ['head', 'chest', 'legs', 'feet', 'offhand'] as const;
/** One of the {@link WORN_SLOTS}. */
export type WornSlot = (typeof WORN_SLOTS)[number];

/** How many numbered slots a player's inventory has: the hotbar is 0 to 8, and the rest follow. */
export const SLOT_COUNT = 36;

/** How an item can be held in place. */
export const LOCKS = ['slot', 'inventory'] as const;
/** One of the {@link LOCKS}. */
export type Lock = (typeof LOCKS)[number];

/** One item of a layout. */
export interface LayoutItem {
    readonly slot: number | WornSlot;
    /** The item's type id. */
    readonly item: string;
    readonly amount: number;
    readonly name?: string;
    readonly lore?: readonly string[];
    readonly lock?: Lock;
    readonly keepOnDeath?: boolean;
    /** Each enchantment's level, by its id. */
    readonly enchantments?: Readonly<Record<string, number>>;
}

/** What a level does with the inventory of a player who comes and goes. */
export interface InventorySettings {
    /** Whether a player arrives with nothing but the items below. */
    readonly clearOnArrival: boolean;
    /** Whether what a player holds in the level is gone once they leave it for another. */
    readonly clearOnLeave: boolean;
    readonly items: readonly LayoutItem[];
}

/** A limit on each axis, for the ones it names. */
export type Corner = { readonly [Axis in 'x' | 'y' | 'z']?: number };

/** The area players stay in. */
export interface Bounds {
    readonly dimension: string;
    /** The lowest block on each axis that is inside. An axis left out has no limit that way. */
    readonly min: Corner;
    /** The highest block on each axis that is inside. */
    readonly max: Corner;
}

/** What the file says about one level. */
export interface LevelSettings {
    readonly inventory?: InventorySettings;
    readonly bounds?: Bounds;
}

/** What each field of an item does, as the README's table says it. */
export const ITEM_DOCS = {
    slot: `0 to ${SLOT_COUNT - 1}, where 0 to 8 is the hotbar, or ${WORN_SLOTS.map((slot) => `\`${slot}\``).join(', ')}. Needed.`,
    item: 'The item id, such as `minecraft:iron_sword`. Needed.',
    amount: 'How many. 1 when left out.',
    name: 'The name it shows.',
    lore: 'A list of lines under the name.',
    lock: '`slot` keeps it where it is, and `inventory` lets the player move it but not drop it.',
    keepOnDeath: '`true` keeps it through death.',
    enchantments: 'Levels by enchantment id, such as `{ "sharpness": 3 }`.'
} as const satisfies Readonly<Record<keyof LayoutItem, string>>;

const AXES = ['x', 'y', 'z'] as const;
const ITEM_ID = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;

const isWornSlot = (value: unknown): value is WornSlot => WORN_SLOTS.some((slot) => slot === value);
const isLock = (value: unknown): value is Lock => LOCKS.some((lock) => lock === value);
const isWhole = (value: unknown, min: number, max: number): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

/** Reads one item of a layout, or names why it is left out. */
const readItem = (where: string, value: unknown, problems: string[]): LayoutItem | undefined => {
    if (!isRecord(value)) {
        problems.push(`${where}\` is not an object`);
        return undefined;
    }
    const { slot, item, amount, name, lore, lock, keepOnDeath, enchantments } = value;
    if (!isWornSlot(slot) && !isWhole(slot, 0, SLOT_COUNT - 1)) {
        problems.push(`${where}.slot\` is not 0 to ${SLOT_COUNT - 1} or one of ${WORN_SLOTS.join(', ')}`);
        return undefined;
    }
    if (typeof item !== 'string' || !ITEM_ID.test(item)) {
        problems.push(`${where}.item\` is not an item id such as \`minecraft:compass\``);
        return undefined;
    }
    let read: LayoutItem = { slot, item, amount: 1 };
    if (isWhole(amount, 1, 64)) read = { ...read, amount };
    else if (amount !== undefined) problems.push(`${where}.amount\` is not 1 to 64`);
    if (typeof name === 'string' && name.length > 0) read = { ...read, name };
    else if (name !== undefined) problems.push(`${where}.name\` is not a name`);
    if (Array.isArray(lore) && lore.every((line) => typeof line === 'string')) read = { ...read, lore };
    else if (lore !== undefined) problems.push(`${where}.lore\` is not a list of lines`);
    if (isLock(lock)) read = { ...read, lock };
    else if (lock !== undefined) problems.push(`${where}.lock\` is not ${LOCKS.join(' or ')}`);
    if (typeof keepOnDeath === 'boolean') read = { ...read, keepOnDeath };
    else if (keepOnDeath !== undefined) problems.push(`${where}.keepOnDeath\` is not true or false`);
    if (isRecord(enchantments)) {
        const levels: Record<string, number> = {};
        for (const [id, level] of Object.entries(enchantments)) {
            if (isWhole(level, 1, 255)) levels[id] = level;
            else problems.push(`${where}.enchantments.${id}\` is not a level, 1 or more`);
        }
        read = { ...read, enchantments: levels };
    } else if (enchantments !== undefined) problems.push(`${where}.enchantments\` is not an object of levels`);
    return read;
};

/** Reads a level's `inventory`. */
const readInventory = (where: string, value: unknown, problems: string[]): InventorySettings | undefined => {
    if (!isRecord(value)) {
        problems.push(`${where}\` is not an object`);
        return undefined;
    }
    const flag = (key: 'clearOnArrival' | 'clearOnLeave'): boolean => {
        const on = value[key];
        if (typeof on === 'boolean') return on;
        if (on !== undefined) problems.push(`${where}.${key}\` is not true or false`);
        return false;
    };
    const settings = { clearOnArrival: flag('clearOnArrival'), clearOnLeave: flag('clearOnLeave') };
    const { items } = value;
    if (items !== undefined && !Array.isArray(items)) {
        problems.push(`${where}.items\` is not a list`);
        return { ...settings, items: [] };
    }
    const read: LayoutItem[] = [];
    for (const [index, entry] of (items ?? []).entries()) {
        const item = readItem(`${where}.items[${index}]`, entry, problems);
        if (item === undefined) continue;
        if (read.some(({ slot }) => slot === item.slot))
            problems.push(`${where}.items[${index}].slot\` has an item already`);
        else read.push(item);
    }
    return { ...settings, items: read };
};

/** Reads one corner of a level's `bounds`. */
const readCorner = (where: string, value: unknown, problems: string[]): Corner => {
    if (value === undefined) return {};
    if (!isRecord(value)) {
        problems.push(`${where}\` is not an object of x, y and z`);
        return {};
    }
    const corner: { [Axis in 'x' | 'y' | 'z']?: number } = {};
    for (const axis of AXES) {
        const limit = value[axis];
        if (typeof limit === 'number' && Number.isFinite(limit)) corner[axis] = Math.floor(limit);
        else if (limit !== undefined) problems.push(`${where}.${axis}\` is not a number`);
    }
    return corner;
};

/** Reads a level's `bounds`, or names why there are none to keep. */
const readBounds = (where: string, value: unknown, problems: string[]): Bounds | undefined => {
    if (!isRecord(value)) {
        problems.push(`${where}\` is not an object`);
        return undefined;
    }
    const before = problems.length;
    const min = readCorner(`${where}.min`, value.min, problems);
    const max = readCorner(`${where}.max`, value.max, problems);
    const { dimension } = value;
    if (dimension !== undefined && typeof dimension !== 'string')
        problems.push(`${where}.dimension\` is not a dimension such as \`${DEFAULT_BOUNDS_DIMENSION}\``);
    for (const axis of AXES) {
        const [low, high] = [min[axis], max[axis]];
        if (low !== undefined && high !== undefined && low > high)
            problems.push(`${where}.min.${axis}\` is above \`max.${axis}\`, which leaves no room`);
    }
    // Bounds with a typo could send everyone back to the spawn forever, so none are kept.
    if (problems.length > before) return undefined;
    return { dimension: typeof dimension === 'string' ? dimension : DEFAULT_BOUNDS_DIMENSION, min, max };
};

/** The settings that were read with a problem and no good value to fall back on, so some of them is missing. */
const partlyRead = new WeakSet<object>();

/**
 * Reads the file's `levels`.
 * @param value - The value under `levels`.
 * @param previous - The settings last read, from which a setting with a problem now keeps its value.
 */
export const readLevels = (
    value: unknown,
    previous: ReadonlyMap<string, LevelSettings>,
    problems: string[]
): ReadonlyMap<string, LevelSettings> => {
    if (value === undefined) return new Map();
    if (!isRecord(value)) {
        problems.push('`levels` is not an object keyed by level, so the last ones stay');
        return previous;
    }
    const levels = new Map<string, LevelSettings>();
    for (const [key, entry] of Object.entries(value)) {
        const where = `\`levels.${key}`;
        // A level goes by its name in any case, so an edit of the case alone keeps what it had.
        const last = previous.get(key) ?? [...previous].find(([each]) => each.toLowerCase() === key.toLowerCase())?.[1];
        let settings: LevelSettings = {};
        if (isRecord(entry)) {
            // Each setting keeps its own last good value, so a typo in one leaves the other free to change.
            // A setting that never read whole is no good value to keep.
            const read = <Setting extends object>(
                value: unknown,
                reader: (value: unknown) => Setting | undefined,
                kept: Setting | undefined
            ): Setting | undefined => {
                if (value === undefined) return undefined;
                const before = problems.length;
                const setting = reader(value);
                if (problems.length === before) return setting;
                if (kept !== undefined && !partlyRead.has(kept)) return kept;
                if (setting !== undefined) partlyRead.add(setting);
                return setting;
            };
            const inventory = read(
                entry.inventory,
                (value) => readInventory(`${where}.inventory`, value, problems),
                last?.inventory
            );
            const bounds = read(entry.bounds, (value) => readBounds(`${where}.bounds`, value, problems), last?.bounds);
            settings = {
                ...(inventory === undefined ? {} : { inventory }),
                ...(bounds === undefined ? {} : { bounds })
            };
        } else {
            problems.push(`${where}\` is not an object`);
            settings = last ?? {};
        }
        levels.set(key, settings);
    }
    return levels;
};

/** A level as its settings are looked up. */
export interface LevelRef {
    readonly id: string;
    readonly name: string;
}

/** The keys of `levels` that name a level: its name, its UUID, and for the lobby {@link LOBBY_KEY}. */
const keysFor = (levels: ReadonlyMap<string, unknown>, level: LevelRef, isLobby: boolean): readonly string[] =>
    [...levels.keys()].filter(
        (key) =>
            key.toLowerCase() === level.id ||
            key.toLowerCase() === level.name.toLowerCase() ||
            (isLobby && key === LOBBY_KEY)
    );

/** What the file says about a level. Where two keys name it, the first that has a setting gives it. */
export const settingsFor = (
    levels: ReadonlyMap<string, LevelSettings>,
    level: LevelRef,
    isLobby: boolean
): LevelSettings => {
    const named = keysFor(levels, level, isLobby).map((key) => levels.get(key));
    const inventory = named.find((settings) => settings?.inventory !== undefined)?.inventory;
    const bounds = named.find((settings) => settings?.bounds !== undefined)?.bounds;
    return { ...(inventory === undefined ? {} : { inventory }), ...(bounds === undefined ? {} : { bounds }) };
};

/** Whether a position is inside some bounds. A position is in the block its coordinates round down to. */
export const isInside = ({ min, max }: Bounds, at: Readonly<Record<'x' | 'y' | 'z', number>>): boolean =>
    AXES.every((axis) => {
        const block = Math.floor(at[axis]);
        return block >= (min[axis] ?? -Infinity) && block <= (max[axis] ?? Infinity);
    });

/** What the hub knows of the inventory a player arrives in a level with. */
export interface Carried {
    /** The settings of the level they arrive in. */
    readonly here: InventorySettings | undefined;
    /** The settings of the level a move brought them from, or undefined for a login. */
    readonly from: InventorySettings | undefined;
    /** Whether they were in another level since they were last here. */
    readonly moved: boolean;
    /** Whether the two levels share this part of the inventory, so they bring it along. */
    readonly shared: boolean;
}

/**
 * Whether a part of an arriving player's inventory is emptied before the level's items go in.
 *
 * `clearOnLeave` is settled on arrival, since a pack cannot touch a player on their way out. What
 * they hold came along from the level they left when the two share it, and otherwise is what they
 * held here when they last left.
 */
export const clearsOnArrival = ({ here, from, moved, shared }: Carried): boolean =>
    here?.clearOnArrival === true || (moved && (shared ? from : here)?.clearOnLeave === true);

/**
 * One setting of a level as the owner wrote it, whatever is wrong with it, or undefined when the
 * file has none. It comes from the key {@link levelFile} writes the setting to.
 */
export const writtenSetting = (
    raw: unknown,
    level: LevelRef,
    isLobby: boolean,
    setting: keyof LevelSettings
): unknown => {
    const levels = new Map(Object.entries(isRecord(raw) && isRecord(raw.levels) ? raw.levels : {}));
    for (const key of keysFor(levels, level, isLobby)) {
        const entry = levels.get(key);
        if (isRecord(entry) && entry[setting] !== undefined) return entry[setting];
    }
    return undefined;
};

/**
 * The file with one setting of a level written, or removed from every key that names the level when
 * `value` is undefined, keeping everything else as the owner wrote it.
 * @param isLobby - Whether the level is the lobby, which a new entry names as {@link LOBBY_KEY}.
 */
export const levelFile = (
    raw: unknown,
    level: LevelRef,
    isLobby: boolean,
    setting: keyof LevelSettings,
    value: unknown
): Record<string, unknown> => {
    const file = isRecord(raw) ? { ...raw } : {};
    // Without a prototype a level named `__proto__` is an entry like any other.
    const levels: Record<string, unknown> = Object.create(null);
    if (isRecord(file.levels)) for (const [key, entry] of Object.entries(file.levels)) levels[key] = entry;
    const named = keysFor(new Map(Object.keys(levels).map((key) => [key, {}])), level, isLobby);
    const holds = (key: string): boolean => {
        const entry = levels[key];
        return isRecord(entry) && entry[setting] !== undefined;
    };
    const without = (key: string): Record<string, unknown> => {
        const last = levels[key];
        const { [setting]: _removed, ...kept } = isRecord(last) ? last : {};
        return kept;
    };
    if (value === undefined) for (const key of named.filter(holds)) levels[key] = without(key);
    else {
        const key = named.find(holds) ?? named[0] ?? (isLobby ? LOBBY_KEY : level.name);
        levels[key] = { ...without(key), [setting]: value };
    }
    return { ...file, levels };
};
