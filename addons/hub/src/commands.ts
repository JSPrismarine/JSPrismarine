/**
 * `/hub destination`: what each action does to the config file. A command changes the file the
 * owner edits, through `config.write`, so a command and an editor change the same thing and the
 * change outlives a restart. A command aimed at an addon's destination writes an override; it
 * never changes the addon. Nothing here imports a module at run time, so the tests load it directly.
 */
import type { Config, ConfigEntry, ConfigOverride, Field } from './config.ts';
import { CONFIG_ID_RULE, configFile, isAddonId, isConfigId, isField, isPermissionNode } from './config.ts';
import type { Destination } from './destinations.ts';
import { isRecord } from './isRecord.ts';

/** The words `/hub destination` takes, in the order its enum lists them. */
export const DESTINATION_ACTIONS = Object.freeze(['list', 'add', 'remove', 'edit', 'move', 'reset'] as const);
/** One of the {@link DESTINATION_ACTIONS} `/hub destination` takes. */
export type DestinationAction = (typeof DESTINATION_ACTIONS)[number];

/** The fields `/hub destination edit` sets, as the command spells them, each with what it takes. */
export const EDIT_FIELDS = {
    name: 'the name on the button',
    description: 'a line under the name, or none',
    icon: 'a texture path such as textures/items/compass, or none',
    permission: 'a node a player must hold, or none',
    order: 'a number; lower sorts first',
    hidden: 'true or false',
    level: "the level it leads to, by name or UUID (the config file's own destinations only)",
    tospawn: "true to arrive at the level's spawn (the config file's own destinations only)"
} as const;
/** A field `/hub destination edit` sets, as the command spells it: one of the keys of {@link EDIT_FIELDS}. */
export type EditField = keyof typeof EDIT_FIELDS;

/** What each `/hub destination` action takes after its name, and what it does, as the README says it. */
export const ACTION_DOCS = {
    list: {
        usage: '',
        summary:
            "Lists every destination in the selector's order: its id, where it leads, where it comes from, and whether an override applies. Overrides of destinations no addon registered come last."
    },
    add: {
        usage: '<id> <level> [name]',
        summary: `Adds a destination of the file's own. Its id is ${CONFIG_ID_RULE}. The name is the id unless you give one.`
    },
    remove: {
        usage: '<id>',
        summary: "Removes a destination of the file's own. An addon's destination is hidden with an override."
    },
    edit: {
        usage: '<id> <field> <value>',
        summary:
            "Changes one field. `none` clears a field that may be empty. On an addon's destination or the lobby it drops that field from the override, so the destination's own value shows again; a cleared `permission` leaves the addon's own node in force."
    },
    move: {
        usage: '<id> <position>',
        summary: 'Moves a destination to a place in the list, counting from 1, and writes the orders that change.'
    },
    reset: { usage: '<id>', summary: "Drops the override of an addon's destination." }
} as const satisfies Readonly<Record<DestinationAction, { readonly usage: string; readonly summary: string }>>;

/** The line a command answers when it lacks what it takes. */
const usage = (action: DestinationAction): string =>
    `Usage: /hub destination ${action} ${ACTION_DOCS[action].usage}`.trimEnd();

/** The permission node `/hub destination` needs. An operator holds every node. */
export const DESTINATION_PERMISSION = 'hub.command.destination';

/** Whether a value is one of {@link DESTINATION_ACTIONS}. */
export const isDestinationAction = (value: unknown): value is DestinationAction =>
    typeof value === 'string' && (DESTINATION_ACTIONS as readonly string[]).includes(value);

/** What a command did: the line to answer with, and the file to write when it changed it. */
export type Outcome =
    | { readonly ok: true; readonly message: string; readonly file?: Record<string, unknown> }
    | { readonly ok: false; readonly message: string };

/** What a command acts on. */
export interface CommandState {
    readonly config: Config;
    /** The file's value as last read, so a write keeps what the hub does not read. */
    readonly raw: unknown;
    /** Every destination, as the selector sorts them, hidden ones included. */
    readonly destinations: readonly Destination[];
}

const done = (message: string, file?: Record<string, unknown>): Outcome => ({
    ok: true,
    message,
    ...(file === undefined ? {} : { file })
});
const failed = (message: string): Outcome => ({ ok: false, message });

/** The file with one entry written, or removed when `entry` is undefined. */
const writing = (state: CommandState, id: string, entry: ConfigEntry | undefined): Record<string, unknown> =>
    configFile(state.raw, new Map([[id, entry]]));

/** The override an addon's destination, or the lobby's, has now: an empty one when it has none. */
const overrideOf = (state: CommandState, id: string): ConfigOverride => {
    const entry = state.config.destinations.get(id);
    return entry?.kind === 'override' ? entry : { kind: 'override' };
};

/** One line of `/hub destination list`. */
const listLine = (position: number, destination: Destination): string => {
    const where =
        'level' in destination.target
            ? `to ${destination.target.level}${destination.target.toSpawn ? ' spawn' : ''}`
            : 'by its addon';
    const notes = [
        destination.source === 'addon' ? 'addon' : destination.source,
        destination.overridden ? 'overridden' : undefined,
        destination.hidden ? 'hidden' : undefined,
        ...destination.permissions.map((node) => `needs ${node}`)
    ].filter((note) => note !== undefined);
    return `${position}. ${destination.name} §7(${destination.id}, ${where}) [${notes.join(', ')}]§r`;
};

/** `/hub destination list`: every destination in the selector's order, then overrides with nothing to apply to. */
const list = (state: CommandState): Outcome => {
    const lines = state.destinations.map((destination, index) => listLine(index + 1, destination));
    const known = new Set(state.destinations.map((destination) => destination.id));
    const orphans = [...state.config.destinations]
        .filter(([id, entry]) => entry.kind === 'override' && !known.has(id))
        .map(([id]) => id);
    if (orphans.length > 0) lines.push(`§7Overrides of destinations no addon registered: ${orphans.join(', ')}§r`);
    return done(lines.join('\n'));
};

/** `/hub destination add <id> <level> [name]`: a destination of the config file's own. */
const add = (
    state: CommandState,
    id: string | undefined,
    level: string | undefined,
    name: string | undefined
): Outcome => {
    if (id === undefined || level === undefined) return failed(usage('add'));
    if (!isConfigId(id))
        return failed(
            `${id} is not an id for a new destination: ${CONFIG_ID_RULE}, without a namespace. An id with a : is an addon's.`
        );
    if (state.config.destinations.has(id)) return failed(`There is a destination ${id} already.`);
    if (level.trim().length === 0) return failed('A destination needs the level it leads to.');
    if (name !== undefined && name.trim().length === 0) return failed('A destination needs a name that is not blank.');
    const entry: ConfigEntry = { kind: 'destination', name: name ?? id, level };
    return done(`Added ${id}, which leads to ${level}.`, writing(state, id, entry));
};

/**
 * `/hub destination remove <id>`: takes a destination of the config file out of it, and hides an
 * addon's with an override, since the addon registers it again on every start.
 */
const remove = (state: CommandState, id: string | undefined): Outcome => {
    if (id === undefined) return failed(usage('remove'));
    const entry = state.config.destinations.get(id);
    if (entry?.kind === 'destination') return done(`Removed ${id}.`, writing(state, id, undefined));
    if (!state.destinations.some((destination) => destination.id === id))
        return failed(`There is no destination ${id}. /hub destination list shows them.`);
    return done(
        `Hid ${id} with an override. /hub destination reset ${id} shows it again.`,
        writing(state, id, { ...overrideOf(state, id), hidden: true })
    );
};

/** `/hub destination reset <id>`: drops the override of an addon's destination. */
const reset = (state: CommandState, id: string | undefined): Outcome => {
    if (id === undefined) return failed(usage('reset'));
    if (state.config.destinations.get(id)?.kind !== 'override') return failed(`${id} has no override.`);
    return done(`Dropped the override of ${id}.`, writing(state, id, undefined));
};

/** Reads a command's value for a field, or says why it cannot. `none` clears a field that may be empty. */
const fieldValue = (
    field: Field,
    value: string
): { readonly value: string | number | boolean | undefined } | { readonly problem: string } => {
    const cleared = value.toLowerCase() === 'none';
    switch (field) {
        case 'name':
        case 'level':
            return value.trim().length === 0 ? { problem: `${field} is not empty.` } : { value };
        case 'description':
            return { value: cleared ? undefined : value };
        case 'icon':
            if (cleared) return { value: undefined };
            return value.length === 0 ? { problem: 'An icon is a texture path, or none.' } : { value };
        case 'permission':
            if (cleared) return { value: undefined };
            return isPermissionNode(value) ? { value } : { problem: `${value} is not a permission node.` };
        case 'order': {
            const order = Number(value);
            return value.trim().length > 0 && Number.isFinite(order)
                ? { value: order }
                : { problem: `${value} is not a number.` };
        }
        case 'hidden':
        case 'toSpawn':
            if (value === 'true' || value === 'false') return { value: value === 'true' };
            return { problem: `${field} is true or false.` };
    }
};

/** The config file's spelling of a field the command spells in lowercase. */
const fieldNamed = (name: string): Field | undefined => {
    const field = name.toLowerCase() === 'tospawn' ? 'toSpawn' : name.toLowerCase();
    return isField(field) ? field : undefined;
};

/** An entry with one field set, or left out when `value` is undefined. */
const withField = <Entry extends ConfigEntry>(
    entry: Entry,
    field: Field,
    value: string | number | boolean | undefined
): Entry => {
    const next: Record<string, unknown> = { ...entry };
    if (value === undefined) delete next[field];
    else next[field] = value;
    // The field was checked against the entry's kind before, so the shape still holds.
    return next as Entry;
};

/** `/hub destination edit <id> <field> <value>`: changes one field, with an override for an addon's destination. */
const edit = (
    state: CommandState,
    id: string | undefined,
    name: string | undefined,
    value: string | undefined
): Outcome => {
    if (id === undefined || name === undefined || value === undefined)
        return failed(`Usage: /hub destination edit <id> <${Object.keys(EDIT_FIELDS).join('|')}> <value>`);
    const field = fieldNamed(name);
    if (field === undefined)
        return failed(`${name} is not a field. The fields are ${Object.keys(EDIT_FIELDS).join(', ')}.`);
    const read = fieldValue(field, value);
    if ('problem' in read) return failed(read.problem);
    const entry = state.config.destinations.get(id);
    if (entry?.kind === 'destination') {
        if (field === 'name' && read.value === undefined) return failed('A destination needs a name.');
        return done(`Set ${name.toLowerCase()} of ${id}.`, writing(state, id, withField(entry, field, read.value)));
    }
    if (!state.destinations.some((destination) => destination.id === id) && !isAddonId(id))
        return failed(`There is no destination ${id}. /hub destination list shows them.`);
    if (field === 'level' || field === 'toSpawn')
        return failed(`${id} is an addon's destination, and an override cannot change where it leads.`);
    return done(
        `Set ${name.toLowerCase()} of ${id} with an override.`,
        writing(state, id, withField(overrideOf(state, id), field, read.value))
    );
};

/** How far apart `/hub destination move` puts the orders it renumbers. */
export const ORDER_STEP = 10;

/**
 * `/hub destination move <id> <position>`: puts a destination at a place in the list, counting
 * from 1, and renumbers the orders that have to change, writing an override for an addon's.
 */
const move = (state: CommandState, id: string | undefined, position: string | undefined): Outcome => {
    if (id === undefined || position === undefined) return failed(usage('move'));
    const index = Number(position) - 1;
    const { destinations } = state;
    if (!Number.isInteger(index) || index < 0 || index >= destinations.length)
        return failed(`The position is a whole number from 1 to ${destinations.length}.`);
    const moving = destinations.find((destination) => destination.id === id);
    if (moving === undefined) return failed(`There is no destination ${id}. /hub destination list shows them.`);
    const order = destinations.filter((destination) => destination !== moving);
    order.splice(index, 0, moving);
    const changes = new Map<string, ConfigEntry>();
    const written = isRecord(state.raw) && isRecord(state.raw.destinations) ? state.raw.destinations : {};
    order.forEach((destination, at) => {
        const wanted = (at + 1) * ORDER_STEP;
        // The file decides the order after a restart, so an order is only left alone when the file
        // already says it, or, for a destination the file has no entry for, when its own order is it.
        const entry = written[destination.id];
        const filed = isRecord(entry) ? entry.order === wanted : destination.order === wanted;
        if (filed) return;
        const base: ConfigEntry = state.config.destinations.get(destination.id) ?? { kind: 'override' };
        changes.set(destination.id, { ...base, order: wanted });
    });
    return done(`Moved ${id} to position ${index + 1}.`, configFile(state.raw, changes));
};

/**
 * Runs one `/hub destination` action for a caller allowed to.
 * @returns The answer, and the file to write when the action changed it.
 */
export const runDestinationCommand = (
    state: CommandState,
    action: DestinationAction,
    first: string | undefined,
    second: string | undefined,
    third: string | undefined
): Outcome => {
    switch (action) {
        case 'list':
            return list(state);
        case 'add':
            return add(state, first, second, third);
        case 'remove':
            return remove(state, first);
        case 'edit':
            return edit(state, first, second, third);
        case 'move':
            return move(state, first, second);
        case 'reset':
            return reset(state, first);
    }
};
