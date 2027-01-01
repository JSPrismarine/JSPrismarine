/**
 * What the members of `@jsprismarine/server` that reach the running server read and show: the
 * embedder's side of `performance`, `getPing`, `bossBars`, `playerList` and `serverList`, the
 * boss bars the packs show, the player list names and the server list changes they make.
 */
import { ScriptHostErrors } from '@jsprismarine/errors/script-host';

import type { ScriptEngine } from '../ScriptEngine';
import { isRecord } from '../isRecord';
import type { ScriptValue } from '../values';
import { ScriptHandle } from '../values';
import type {
    JsprismarineBossBarColor,
    JsprismarineLevelArrivalCause,
    JsprismarinePlayerEdition,
    JsprismarineServerListOrder
} from './jsprismarineServer';
import type { JSPRISMARINE_SERVER } from './jsprismarineServer';
import { JSPRISMARINE_TYPES, SERVER_ICON_PIXEL_BYTES } from './jsprismarineServer';

/** The properties the `performance` member of `@jsprismarine/server` declares. */
export type PerformanceProperties = (typeof JSPRISMARINE_SERVER)['performance']['properties'];

/** How fast the server ticks, with a value for each property `performance` declares. */
export type ScriptPerformance = {
    readonly [Key in keyof PerformanceProperties]: PerformanceProperties[Key]['type'] extends 'numbers'
        ? readonly number[]
        : number;
};

/** What one boss bar shows. */
export interface ScriptBossBarState {
    readonly text: string;
    /** From 0 to 1. */
    readonly progress: number;
    readonly color: JsprismarineBossBarColor;
}

/** What a permission change touched: a group by name, or a user by the name their record shows and their entity id while online. */
export type ScriptPermissionsTarget = { readonly group: string } | { readonly name: string; readonly player?: string };

/** A permission change. `target` is absent after the files were read again, which may have changed anything. */
export interface ScriptPermissionsChange {
    readonly target?: ScriptPermissionsTarget;
}

/**
 * What `permissions` in `@jsprismarine/server` reads and writes of the server's permission files.
 * Players are named by their entity ids and groups by their names. A write persists on the
 * server's own schedule; a bad argument throws before anything is written.
 */
export interface ScriptPermissionMembers {
    has(player: string, node: string): boolean;
    /** The groups the player holds directly, heaviest first. */
    groupsOf(player: string): readonly string[];
    primaryGroupOf(player: string): string;
    metaOf(player: string, key: string): string | undefined;
    /** The weight of the player's primary group. */
    weightOf(player: string): number;
    /** @throws For a malformed node or expiry, or a player who left. */
    grant(player: string, node: string, expires?: string): void;
    revoke(player: string, node: string): void;
    /** @throws For a malformed node or expiry, or a group the file lacks. */
    grantToGroup(group: string, node: string, expires?: string): void;
    revokeFromGroup(group: string, node: string): void;
    /** @throws For a malformed expiry, a group the file lacks, or a player who left. */
    addToGroup(player: string, group: string, expires?: string): void;
    removeFromGroup(player: string, group: string): void;
    /** Hears of every change, however it was made. @returns A function that stops listening. */
    onChange(listener: (change: ScriptPermissionsChange) => void): () => void;
}

/** What a server list shows of the server, as `serverList` in `@jsprismarine/server` reads it. */
export interface ScriptServerListStatus {
    readonly motd: string;
    /** The second name, below the MOTD. */
    readonly levelName: string;
    readonly onlinePlayers: number;
    readonly maxPlayers: number;
    /** The MOTD pinned over every pack's, while there is one. */
    readonly pinnedMotd?: string;
    /** The icon as a PNG data URL, absent while there is none. */
    readonly icon?: string;
}

/** MOTDs each client gets in turn, one per refresh of its server list. */
export interface ScriptServerListRotation {
    /** At least one MOTD. */
    readonly motds: readonly string[];
    readonly order: JsprismarineServerListOrder;
}

/**
 * An icon a pack gives the server list: a PNG file's bytes, or 64 by 64 RGBA pixels from the top
 * left. The embedder checks the PNG's size.
 */
export type ScriptServerIcon = { readonly png: Uint8Array } | { readonly pixels: Uint8Array };

/** What a pack changes of the server list: its fields, where the MOTD may also be a rotation, and a `null` icon shows none. */
export type ScriptServerListChanges = Partial<
    Omit<ScriptServerListStatus, 'motd' | 'pinnedMotd' | 'icon'> & {
        readonly motd: string | ScriptServerListRotation;
        readonly icon: ScriptServerIcon | null;
    }
>;

/**
 * What `serverList` in `@jsprismarine/server` reads and changes of the status every transport
 * advertises. Each change belongs to an owner, one pack's scripts, and the owner that changed a
 * field last shows.
 */
export interface ScriptServerListMembers {
    /** What the list shows now, with the first MOTD of a rotation. */
    current(): ScriptServerListStatus;
    /**
     * Layers an owner's changes over the status, merged with its earlier ones.
     * @throws {TypeError} For an icon that is not a 64 by 64 PNG.
     */
    update(owner: object, fields: ScriptServerListChanges): void;
    /** Takes every change an owner made back. */
    reset(owner: object): void;
    /** Shows a MOTD over every owner's, with no owner of its own, or takes it out when undefined. */
    pinMotd(motd: string | undefined): void;
}

/** One level, as `levels` in `@jsprismarine/server` gives it. */
export interface ScriptLevelInfo {
    readonly id: string;
    readonly name: string;
    readonly attached: boolean;
    /** Whether players join the server in it. */
    readonly entry: boolean;
    /** The names of the players in it. */
    readonly players: readonly string[];
}

/** A place in a level `levels.transfer` sends a player to. */
export interface ScriptLevelPlace {
    /** Where the player's feet go. */
    readonly location: { readonly x: number; readonly y: number; readonly z: number };
    /** The dimension, as the Script API names it. The Overworld when left out. */
    readonly dimension?: string;
    /** Pitch as `x` and yaw as `y`. */
    readonly rotation?: { readonly x: number; readonly y: number };
}

/**
 * What `levels` in `@jsprismarine/server` reads and changes of the server's levels, for the
 * runtime of one level. A level is named by its name or its UUID, and players by their entity ids.
 * The operations that take a while answer a promise, which rejects with a message for a script.
 */
export interface ScriptLevelMembers {
    /** The level the runtime's packs run in. */
    current(): ScriptLevelInfo;
    /** Every level, the attached ones first. */
    list(): readonly ScriptLevelInfo[];
    /** The level a player is in, or undefined for a player who left. */
    levelOf(player: string): ScriptLevelInfo | undefined;
    /** How a player came to be in their level, or undefined for a player who left. */
    arrivalOf(player: string): JsprismarineLevelArrivalCause | undefined;
    /** The parts of a player's record two levels share. @throws For a level the server does not know. */
    sharedParts(level: string, other: string): readonly string[];
    /** Moves a player to an attached level, to `place` when given. @returns Whether the move landed. */
    transfer(player: string, level: string, toSpawn: boolean, place?: ScriptLevelPlace): Promise<boolean>;
    create(name: string, preset: string | undefined, seed: string | undefined): Promise<ScriptLevelInfo>;
    attach(level: string): Promise<ScriptLevelInfo>;
    detach(level: string): Promise<void>;
    /** Deletes a level `levels.json` records, and its files, detaching it first when it is attached. */
    delete(level: string): Promise<void>;
}

/** A player who joined the server, as `players.find` in `@jsprismarine/server` gives them. */
export interface ScriptKnownPlayer {
    /** The id that stays the same from one login to the next: the subject in the form `/perms` reads. */
    readonly key: string;
    readonly name: string;
    /** Absent for a player without a verified Xbox Live account. */
    readonly xuid?: string;
    readonly uuid: string;
    readonly edition: JsprismarinePlayerEdition;
}

/** An online player's account, client and connection, as `players.identity` gives them. */
export interface ScriptPlayerIdentity {
    readonly key: string;
    readonly name: string;
    /** The XUID the login carried, absent when it carried none. */
    readonly xuid?: string;
    readonly uuid: string;
    readonly edition: JsprismarinePlayerEdition;
    readonly protocolVersion: number;
    /** Absent when the client reported no game version. */
    readonly clientVersion?: string;
    /** The `BuildPlatform` name of the client's operating system, absent when the server knows none. */
    readonly deviceOs?: string;
    readonly address: string;
    readonly port: number;
}

/**
 * What `players` in `@jsprismarine/server` reads of the server's players: the accounts, clients
 * and connections of the online ones, by entity id, and the accounts of every player who joined.
 */
export interface ScriptPlayerMembers {
    /** An online player's identity, or undefined for a player who left. */
    identity(player: string): ScriptPlayerIdentity | undefined;
    /**
     * Keeps an online player from moving, dropping or swapping what they hold, or lets them again.
     * The server lets go of a lock as the player moves to another level.
     */
    setInventoryLocked(player: string, locked: boolean): void;
    /** A player who joined, by key, name, XUID or UUID, or undefined for one the server does not know. */
    find(query: string): ScriptKnownPlayer | undefined;
}

/** The pack whose scripts called `playerStore`, as the host knows it from the manifest it loaded. */
export interface ScriptStorePack {
    /** The header UUID, which files the pack's entries. */
    readonly uuid: string;
    /** The header name. */
    readonly name: string;
}

/**
 * What `playerStore` in `@jsprismarine/server` reads and writes: the JSON entries a pack keeps
 * about an online player, the same in every level. Values travel as JSON text, which the module
 * checked and wrote in the pack's context. The pack is always the caller, filled in by the host.
 */
export interface ScriptPlayerStoreMembers {
    /** The JSON text of an entry, or undefined when there is none. */
    get(pack: ScriptStorePack, player: string, key: string): string | undefined;
    /** Keeps an entry. Throws when the server's limits refuse it, and then writes nothing. */
    set(pack: ScriptStorePack, player: string, key: string, json: string): void;
    /** Removes an entry. @returns Whether there was one. */
    delete(pack: ScriptStorePack, player: string, key: string): boolean;
    /** The keys of the pack's entries for the player. */
    keys(pack: ScriptStorePack, player: string): readonly string[];
}

/**
 * The custom gamerules the scripts of a level register and read, per world. Each level keeps its
 * own values. A rule must be registered before it is read or written.
 */
export interface ScriptCustomGameRuleMembers {
    registerBoolean(name: string, defaultValue: boolean): void;
    registerInteger(name: string, defaultValue: number, min: number | undefined, max: number | undefined): void;
    /** The rule's current value. @throws When the rule is not registered. */
    get(name: string): boolean | number;
    /** Sets the rule's value. @throws When the rule is not registered or the value is not valid. */
    set(name: string, value: boolean | number): void;
    isRegistered(name: string): boolean;
}

/**
 * What `@jsprismarine/server`'s members that reach the running server read and show. Players are
 * named by their entity ids, as `ScriptWorld.players` lists them. Boss bars are named by an id
 * the runtime gives each bar, which no other bar of the runtime has, a reload included.
 */
export interface JsprismarineServerMembers {
    /** The permission files. Without it the module leaves `permissions` out, as an older server would. */
    readonly permissions?: ScriptPermissionMembers;
    /** The server's levels. Without it the module leaves `levels` out. */
    readonly levels?: ScriptLevelMembers;
    /** Who the players are. Without it the module leaves `players` out. */
    readonly players?: ScriptPlayerMembers;
    /** The entries packs keep per player. Without it the module leaves `playerStore` out. */
    readonly playerStore?: ScriptPlayerStoreMembers;
    /** What a server list shows. Without it the module leaves `serverList` out. */
    readonly serverList?: ScriptServerListMembers;
    /** Custom gamerules for the level this runtime runs in. */
    readonly customGameRules?: ScriptCustomGameRuleMembers;
    /** How fast the server ticks right now. */
    performance(): ScriptPerformance;
    /** A player's round trip time in milliseconds, or undefined while there is no sample. */
    ping(player: string): number | undefined;
    /** Puts a new bar on a player's screen, in front of the bars they already see. */
    showBossBar(player: string, bar: number, state: ScriptBossBarState): void;
    /** Changes what a bar on a player's screen shows, where it is. */
    updateBossBar(player: string, bar: number, state: ScriptBossBarState): void;
    /** Takes a bar off a player's screen. */
    hideBossBar(player: string, bar: number): void;
    /** Changes the name every client's player list shows for a player. */
    setPlayerListName(player: string, name: string): void;
    /** Gives a player's player list entry its login name back. */
    resetPlayerListName(player: string): void;
}

/** The owner of the namespaces the server registers, such as `perms`, which outlive a reload. */
export const SERVER_PLACEHOLDER_OWNER = { name: 'JSPrismarine' };

/** What a bar shows when the pack shows it without a property. */
const DEFAULT_BAR: ScriptBossBarState = { text: '', progress: 1, color: 'pink' };

const BAR_COLORS: readonly string[] = JSPRISMARINE_TYPES.BossBarColor.values;

const isBarColor = (value: unknown): value is JsprismarineBossBarColor =>
    typeof value === 'string' && BAR_COLORS.includes(value);

/** Reads one property of a pack's object, freeing the handle a property that is an object gives. */
const readProperty = (engine: ScriptEngine, object: ScriptHandle, key: string): ScriptValue => {
    const value = engine.get(object, key);
    if (value instanceof ScriptHandle) engine.free(value);
    return value;
};

/**
 * The properties a pack passed as `BossBarOptions`, checked. A property it leaves out is absent.
 * @param member - The member the pack called, which an error names.
 * @throws {TypeError} When the options are not an object, or a property is not of its type.
 */
export const bossBarOptions = (
    engine: ScriptEngine,
    value: ScriptValue,
    member: string
): Partial<ScriptBossBarState> => {
    if (value === undefined) return {};
    if (!(value instanceof ScriptHandle)) {
        throw new ScriptHostErrors.JspModuleArgument({ member, expected: 'an object', argument: 'options' });
    }
    const text = readProperty(engine, value, 'text');
    if (text !== undefined && typeof text !== 'string') {
        throw new ScriptHostErrors.JspModuleArgument({ member, expected: 'a string', argument: 'text' });
    }
    const progress = readProperty(engine, value, 'progress');
    if (progress !== undefined && (typeof progress !== 'number' || !Number.isFinite(progress))) {
        throw new ScriptHostErrors.JspModuleArgument({ member, expected: 'a finite number', argument: 'progress' });
    }
    const color = readProperty(engine, value, 'color');
    if (color !== undefined && !isBarColor(color)) {
        throw new ScriptHostErrors.JspModuleArgument({
            member,
            expected: `one of ${BAR_COLORS.join(', ')}`,
            argument: 'color'
        });
    }
    return {
        ...(text === undefined ? {} : { text }),
        ...(progress === undefined ? {} : { progress: Math.min(1, Math.max(0, progress)) }),
        ...(color === undefined ? {} : { color })
    };
};

/** The smallest and largest count a server list carries: Java Edition's status and Bedrock's LAN view read 32-bit integers. */
const MIN_COUNT = -2_147_483_648;
const MAX_COUNT = 2_147_483_647;

const LIST_ORDERS: readonly string[] = JSPRISMARINE_TYPES.ServerListOrder.values;

const isListOrder = (value: unknown): value is JsprismarineServerListOrder =>
    typeof value === 'string' && LIST_ORDERS.includes(value);

/** Whether a value is a name the list can carry. RakNet's pong separates its fields with `;`, so one in a name would shift every field after it. */
export const isListName = (value: unknown): value is string => typeof value === 'string' && !value.includes(';');

/**
 * The rotation a pack passed as its `motd`, checked.
 * @throws JspModuleArgument for an empty or malformed list of MOTDs, or an order the module does not name.
 */
const serverListRotation = (engine: ScriptEngine, value: ScriptHandle, member: string): ScriptServerListRotation => {
    const refuse = () =>
        new ScriptHostErrors.JspModuleArgument({
            member,
            expected: 'a list of at least one string without `;`',
            argument: 'motd.motds'
        });
    const list = engine.get(value, 'motds');
    if (!(list instanceof ScriptHandle)) throw refuse();
    const motds: string[] = [];
    try {
        const length = readProperty(engine, list, 'length');
        if (typeof length !== 'number' || !Number.isInteger(length) || length < 1) throw refuse();
        for (let index = 0; index < length; index++) {
            const motd = readProperty(engine, list, String(index));
            if (!isListName(motd)) throw refuse();
            motds.push(motd);
        }
    } finally {
        engine.free(list);
    }
    const order = readProperty(engine, value, 'order') ?? 'in-order';
    if (!isListOrder(order)) {
        throw new ScriptHostErrors.JspModuleArgument({
            member,
            expected: `one of ${LIST_ORDERS.join(', ')}`,
            argument: 'motd.order'
        });
    }
    return { motds, order };
};

/** Whether a value is an object whose named fields are all finite numbers. */
const hasNumbers = <Key extends string>(value: unknown, keys: readonly Key[]): value is Readonly<Record<Key, number>> =>
    isRecord(value) && keys.every((key) => Number.isFinite(value[key]));

/**
 * The place `levels.transfer` options name, checked.
 * @param json - The place as the module wrote it, or undefined when the options name none.
 * @throws JspModuleArgument for a coordinate that is not a finite number or a dimension that is
 *   not a string.
 */
export const levelPlaceOption = (json: ScriptValue, member: string): ScriptLevelPlace | undefined => {
    if (typeof json !== 'string') return undefined;
    const place: unknown = JSON.parse(json);
    if (!isRecord(place)) return undefined;
    const { location, dimension, rotation } = place;
    if (!hasNumbers(location, ['x', 'y', 'z']))
        throw new ScriptHostErrors.JspModuleArgument({
            member,
            expected: 'an object of finite numbers x, y and z',
            argument: 'location'
        });
    if (dimension !== undefined && typeof dimension !== 'string')
        throw new ScriptHostErrors.JspModuleArgument({ member, expected: 'a string', argument: 'dimension' });
    if (rotation !== undefined && !hasNumbers(rotation, ['x', 'y']))
        throw new ScriptHostErrors.JspModuleArgument({
            member,
            expected: 'an object of finite numbers x and y',
            argument: 'rotation'
        });
    return {
        location,
        ...(dimension === undefined ? {} : { dimension }),
        ...(rotation === undefined ? {} : { rotation })
    };
};

/** The start of the only URL an icon may be given as. */
const PNG_DATA_URL = 'data:image/png;base64,';

/** The icon `serverList.update` options ask for, or undefined when they leave it out. */
const serverIconOption = (icon: ScriptValue, pixels: ScriptValue, member: string): ScriptServerListChanges['icon'] => {
    if (icon === undefined || icon === null) return icon;
    if (typeof pixels === 'string' && pixels.length === SERVER_ICON_PIXEL_BYTES * 2)
        return { pixels: Buffer.from(pixels, 'hex') };
    if (typeof icon === 'string' && icon.startsWith(PNG_DATA_URL))
        return { png: Buffer.from(icon.slice(PNG_DATA_URL.length), 'base64') };
    throw new ScriptHostErrors.JspModuleArgument({
        member,
        expected: `a \`${PNG_DATA_URL}\` URL, a Uint8Array of ${SERVER_ICON_PIXEL_BYTES} bytes or null`,
        argument: 'icon'
    });
};

/**
 * The changes a pack's `serverList.update` options ask for, checked.
 * @param image - The options' `icon`, which the module read once, and the bytes of one given as a
 *   `Uint8Array`, in hexadecimal, as the module read them in the pack's context. Those are empty
 *   for an array of another length.
 * @throws JspModuleArgument for options that are not an object, a name that is not a string or
 *   holds a `;`, a malformed rotation, a count that is not a whole number from {@link MIN_COUNT}
 *   to {@link MAX_COUNT}, or an icon of another form.
 */
export const serverListOptions = (
    engine: ScriptEngine,
    value: ScriptValue,
    member: string,
    { icon: givenIcon, pixels }: { readonly icon: ScriptValue; readonly pixels: ScriptValue }
): ScriptServerListChanges => {
    if (!(value instanceof ScriptHandle)) {
        throw new ScriptHostErrors.JspModuleArgument({ member, expected: 'an object', argument: 'options' });
    }
    const checkedName = (text: unknown, argument: 'motd' | 'levelName'): string | undefined => {
        if (text === undefined || isListName(text)) return text;
        throw new ScriptHostErrors.JspModuleArgument({ member, expected: 'a string without `;`', argument });
    };
    const motdOf = (): string | ScriptServerListRotation | undefined => {
        const text = engine.get(value, 'motd');
        if (!(text instanceof ScriptHandle)) return checkedName(text, 'motd');
        try {
            return serverListRotation(engine, text, member);
        } finally {
            engine.free(text);
        }
    };
    const count = (key: 'onlinePlayers' | 'maxPlayers'): number | undefined => {
        const number = readProperty(engine, value, key);
        if (number === undefined) return undefined;
        if (typeof number !== 'number' || !Number.isInteger(number) || number < MIN_COUNT || number > MAX_COUNT) {
            throw new ScriptHostErrors.JspModuleArgument({
                member,
                expected: `a whole number from ${MIN_COUNT} to ${MAX_COUNT}`,
                argument: key
            });
        }
        return number;
    };
    const motd = motdOf();
    const levelName = checkedName(readProperty(engine, value, 'levelName'), 'levelName');
    const onlinePlayers = count('onlinePlayers');
    const maxPlayers = count('maxPlayers');
    const icon = serverIconOption(givenIcon, pixels, member);
    return {
        ...(motd === undefined ? {} : { motd }),
        ...(levelName === undefined ? {} : { levelName }),
        ...(onlinePlayers === undefined ? {} : { onlinePlayers }),
        ...(maxPlayers === undefined ? {} : { maxPlayers }),
        ...(icon === undefined ? {} : { icon })
    };
};

/** One bar a pack showed. */
interface ShownBar {
    readonly player: string;
    state: ScriptBossBarState;
}

/**
 * The boss bars the packs of one runtime show. The packs' scripts stop together, on a reload or a
 * shutdown, so the runtime takes every bar down then, and a player's bars when they leave.
 */
export class ScriptBossBars {
    private readonly members: JsprismarineServerMembers;
    private readonly bars = new Map<number, ShownBar>();
    /** The next bar's id. A bar that never showed has id 0, which no bar is given. */
    private nextId = 1;

    public constructor(members: JsprismarineServerMembers) {
        this.members = members;
    }

    /**
     * Shows a bar to a player.
     * @param present - Whether the player is still in the world. A bar for one who left never shows.
     * @returns The bar's id, or 0 for a bar that did not show.
     */
    public show(player: string, present: boolean, options: Partial<ScriptBossBarState>): number {
        if (!present) return 0;
        const id = this.nextId++;
        const state = { ...DEFAULT_BAR, ...options };
        this.bars.set(id, { player, state });
        this.members.showBossBar(player, id, state);
        return id;
    }

    /** Changes what a bar shows. A bar that is gone is left alone. */
    public update(id: number, options: Partial<ScriptBossBarState>): void {
        const bar = this.bars.get(id);
        if (bar === undefined) return;
        bar.state = { ...bar.state, ...options };
        this.members.updateBossBar(bar.player, id, bar.state);
    }

    /** Takes a bar down. A bar that is gone is left alone. */
    public hide(id: number): void {
        const bar = this.bars.get(id);
        if (bar === undefined) return;
        this.bars.delete(id);
        this.members.hideBossBar(bar.player, id);
    }

    /** Whether a bar is still shown. */
    public isShown(id: number): boolean {
        return this.bars.has(id);
    }

    /** Takes down every bar on a player's screen, as they leave. */
    public playerLeft(player: string): void {
        for (const [id, bar] of this.bars) if (bar.player === player) this.hide(id);
    }

    /** Takes down every bar, as the scripts stop. */
    public hideAll(): void {
        for (const id of [...this.bars.keys()]) this.hide(id);
    }
}

/**
 * The player list names the packs of one runtime set. The packs' scripts stop together, on a
 * reload or a shutdown, so the runtime gives every name back then. A player who leaves takes
 * their entry with them, and a rejoin builds a new one from the login name.
 */
export class ScriptPlayerListNames {
    private readonly members: JsprismarineServerMembers;
    /** The players whose entry shows a name a pack set. */
    private readonly named = new Set<string>();

    public constructor(members: JsprismarineServerMembers) {
        this.members = members;
    }

    /**
     * Shows a name for a player.
     * @param present - Whether the player is still in the world. One who left has no entry to rename.
     */
    public set(player: string, present: boolean, name: string): void {
        if (!present) return;
        this.named.add(player);
        this.members.setPlayerListName(player, name);
    }

    /** Gives a player their login name back. A player whose name no pack set is left alone. */
    public reset(player: string): void {
        if (!this.named.delete(player)) return;
        this.members.resetPlayerListName(player);
    }

    /** Forgets a player's name as they leave, since their entry goes with them. */
    public playerLeft(player: string): void {
        this.named.delete(player);
    }

    /** Gives every player their login name back, as the scripts stop. */
    public resetAll(): void {
        for (const player of [...this.named]) this.reset(player);
    }
}

/**
 * The inventories the packs of one runtime lock. One stays locked while any pack locks it. The
 * packs' scripts stop together, on a reload or a shutdown, so the runtime lets go of every lock then.
 */
export class ScriptInventoryLocks {
    private readonly members: ScriptPlayerMembers;
    /** The packs that lock each player's inventory, by player. */
    private readonly locks = new Map<string, Set<object>>();

    public constructor(members: ScriptPlayerMembers) {
        this.members = members;
    }

    /** Locks a player's inventory for a pack, or lets go of the pack's lock. */
    public set(owner: object, player: string, locked: boolean): void {
        const owners = this.locks.get(player) ?? new Set();
        const wasLocked = owners.size > 0;
        if (locked) owners.add(owner);
        else owners.delete(owner);
        if (owners.size > 0) this.locks.set(player, owners);
        else this.locks.delete(player);
        if (owners.size > 0 !== wasLocked) this.members.setInventoryLocked(player, owners.size > 0);
    }

    /** Forgets a player's locks as they leave the level, since the server lets go of them then. */
    public playerLeft(player: string): void {
        this.locks.delete(player);
    }

    /** Lets go of every lock, as the scripts stop. */
    public resetAll(): void {
        for (const player of this.locks.keys()) this.members.setInventoryLocked(player, false);
        this.locks.clear();
    }
}

/**
 * The server list changes the packs of one runtime made, each pack its own owner. The packs'
 * scripts stop together, on a reload or a shutdown, so the runtime takes every change back then.
 */
export class ScriptServerList {
    private readonly members: ScriptServerListMembers;
    /** The packs whose changes the list shows. */
    private readonly owners = new Set<object>();

    public constructor(members: ScriptServerListMembers) {
        this.members = members;
    }

    /** What the list shows now. */
    public current(): ScriptServerListStatus {
        return this.members.current();
    }

    /** Layers a pack's changes over the list. */
    public update(owner: object, fields: ScriptServerListChanges): void {
        this.members.update(owner, fields);
        this.owners.add(owner);
    }

    /** Shows a MOTD over every pack's in every level, or takes it out when undefined. */
    public pinMotd(motd: string | undefined): void {
        this.members.pinMotd(motd);
    }

    /** Takes a pack's changes back. A pack that changed nothing is left alone. */
    public reset(owner: object): void {
        if (!this.owners.delete(owner)) return;
        this.members.reset(owner);
    }

    /** Takes every pack's changes back, as the scripts stop. */
    public resetAll(): void {
        for (const owner of [...this.owners]) this.reset(owner);
    }
}
