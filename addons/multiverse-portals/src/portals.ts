/**
 * What Multiverse-Portals decides on its own: what the config file may hold, how a command spells a
 * destination, and which portal a position is in. Nothing here imports a module at run time, so
 * the tests and the docs build load it directly.
 */

/** A position, or a block's. */
export interface Vec {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** Where a portal leads. */
export type Destination =
    /** A world's spawn, or an exact place in it. The world is named by its name, as Multiverse's rules are. */
    | {
          readonly world: string;
          readonly location?: Vec;
          /** The dimension `location` is in. The Overworld when left out. */
          readonly dimension?: string;
          /** Pitch as `x` and yaw as `y`. */
          readonly rotation?: { readonly x: number; readonly y: number };
      }
    /** The middle of another portal, by its name. */
    | { readonly portal: string };

/** One portal. */
export interface Portal {
    /** The name of the world it stands in. */
    readonly world: string;
    readonly dimension: string;
    /** The box of blocks that are the portal, both corners included. */
    readonly min: Vec;
    readonly max: Vec;
    /** Where it leads, or undefined for a portal nobody gave a destination yet. */
    readonly to?: Destination;
    /** A node a player must hold to go through. */
    readonly permission?: string;
}

/** The config file as the addon reads it. */
export interface Config {
    /** Every portal by name, in the file's order. */
    readonly portals: ReadonlyMap<string, Portal>;
    /** What the file held that was left out, each a sentence without its full stop. */
    readonly problems: readonly string[];
}

/** The actions of `/mvp`, with what each takes and does, as the usage lines and the README say it. */
export const ACTION_DOCS = {
    list: { usage: '', summary: 'Lists the portals of every world and where each leads.' },
    wand: { usage: '', summary: "Gives you WorldEdit's wand to select a box with." },
    create: {
        usage: '<name> [destination]',
        summary: 'Makes the box you selected a portal.'
    },
    to: { usage: '<name> <destination>', summary: 'Changes where a portal leads.' },
    resize: { usage: '<name>', summary: 'Moves a portal to the box you selected.' },
    select: { usage: '<name>', summary: 'Selects the box of a portal in the world you are in.' },
    permission: {
        usage: '<name> <node|none>',
        summary: 'Lets only holders of a permission node through, or everyone again.'
    },
    remove: { usage: '<name>', summary: 'Removes a portal. Its blocks stay.' }
} as const satisfies Readonly<Record<string, { readonly usage: string; readonly summary: string }>>;
/** One of the actions of `/mvp`. */
export type Action = keyof typeof ACTION_DOCS;

/** Whether a word is one of the actions. */
export const isAction = (value: string): value is Action => Object.hasOwn(ACTION_DOCS, value);

/** What a command takes for a destination, as the README's table says it. */
export const DESTINATION_DOCS = {
    '<world>': "The world's spawn, such as `arena`.",
    '<world>:<x>,<y>,<z>': "A position in the world's Overworld, such as `arena:0,64,-20`.",
    'p:<portal>': 'The middle of another portal, such as `p:lobby-gate`.',
    here: 'Where you stand now, facing the way you face. Run `/mvp to <name> here` in the world the portal should lead to.'
} as const;

/** The permission node `/mvp` needs. An operator holds every node. */
export const PERMISSION = 'multiverse.portals';

/** A portal's name. */
const NAME = /^[A-Za-z0-9_-]{1,64}$/;

/** {@link NAME} in words, for the messages and the README. */
export const NAME_RULE = '1 to 64 letters, digits, `_` and `-`';

/** Whether a text can name a portal. */
export const isName = (value: string): boolean => NAME.test(value);

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Reads a position, or undefined for a value that is not one. */
const readVec = (value: unknown): Vec | undefined => {
    if (!isRecord(value)) return undefined;
    const { x, y, z } = value;
    return isNumber(x) && isNumber(y) && isNumber(z) ? { x, y, z } : undefined;
};

/** Reads a portal's `to`, or undefined for one that leads nowhere the addon can read. */
const readDestination = (value: unknown): Destination | undefined => {
    if (!isRecord(value)) return undefined;
    const { world, portal, dimension, rotation } = value;
    if (typeof portal === 'string') return { portal };
    if (typeof world !== 'string') return undefined;
    if (value.location === undefined) return { world };
    const location = readVec(value.location);
    if (location === undefined || (dimension !== undefined && typeof dimension !== 'string')) return undefined;
    const facing =
        isRecord(rotation) && isNumber(rotation.x) && isNumber(rotation.y)
            ? { x: rotation.x, y: rotation.y }
            : undefined;
    return {
        world,
        location,
        ...(dimension === undefined ? {} : { dimension }),
        ...(facing === undefined ? {} : { rotation: facing })
    };
};

/**
 * Reads the config file's value. A portal of the wrong shape is left out and named in `problems`, so
 * a typo in one does not close the others.
 * @param value - The parsed file, or undefined while there is none.
 */
export const readConfig = (value: unknown): Config => {
    const portals = new Map<string, Portal>();
    const problems: string[] = [];
    if (value === undefined) return { portals, problems };
    if (!isRecord(value)) return { portals, problems: ['the file is not a JSON object'] };
    const listed = value.portals;
    if (listed === undefined) return { portals, problems };
    if (!isRecord(listed)) return { portals, problems: ['`portals` is not an object'] };
    for (const [name, entry] of Object.entries(listed)) {
        const where = `\`portals.${name}\``;
        if (!isName(name) || !isRecord(entry)) {
            problems.push(`${where} is not a portal: a name is ${NAME_RULE}, and it holds an object`);
            continue;
        }
        const { world, dimension, permission } = entry;
        const [min, max] = [readVec(entry.min), readVec(entry.max)];
        if (typeof world !== 'string' || typeof dimension !== 'string' || min === undefined || max === undefined) {
            problems.push(`${where} needs a \`world\`, a \`dimension\`, a \`min\` and a \`max\``);
            continue;
        }
        const axes = ['x', 'y', 'z'] as const;
        if (
            !axes.every((axis) => Number.isInteger(min[axis]) && Number.isInteger(max[axis]) && min[axis] <= max[axis])
        ) {
            problems.push(`${where} is not a box of blocks: \`min\` and \`max\` are whole numbers, \`min\` the lower`);
            continue;
        }
        // A permission that cannot be read must not open the portal to everyone.
        if (permission !== undefined && (typeof permission !== 'string' || permission === '')) {
            problems.push(`${where} is closed: its \`permission\` is not a permission node`);
            continue;
        }
        const to = readDestination(entry.to);
        if (to === undefined && entry.to !== undefined)
            problems.push(
                `${where} leads nowhere: its \`to\` has no \`world\` or \`portal\`, or a broken \`location\``
            );
        portals.set(name, {
            world,
            dimension,
            min,
            max,
            ...(to === undefined ? {} : { to }),
            ...(permission === undefined ? {} : { permission })
        });
    }
    return { portals, problems };
};

/**
 * The file with one portal written, or removed when it is undefined, keeping everything else as the
 * owner wrote it, portals the addon could not read included.
 */
export const configFile = (raw: unknown, name: string, portal: Portal | undefined): Record<string, unknown> => {
    const file = isRecord(raw) ? { ...raw } : {};
    // Without a prototype a portal named `__proto__` is an entry like any other.
    const portals: Record<string, unknown> = Object.create(null);
    if (isRecord(file.portals)) for (const [key, entry] of Object.entries(file.portals)) portals[key] = entry;
    if (portal === undefined) delete portals[name];
    else portals[name] = portal;
    return { ...file, portals };
};

/** What reading a destination needs beside its text. */
export interface DestinationScope {
    /** The world a name or UUID names. */
    readonly worldNamed: (name: string) => { readonly name: string } | undefined;
    readonly portals: ReadonlyMap<string, Portal>;
    /** Where whoever typed it stands, or undefined for the console. */
    readonly here: Destination | undefined;
}

/** Reads a destination as a command spells it, or says why it is none. */
export const parseDestination = (
    text: string,
    { worldNamed, portals, here }: DestinationScope
): { readonly to: Destination } | { readonly problem: string } => {
    if (text.toLowerCase() === 'here')
        return here === undefined ? { problem: 'Only a player stands somewhere.' } : { to: here };
    if (text.startsWith('p:')) {
        const portal = text.slice(2);
        return portals.has(portal) ? { to: { portal } } : { problem: `There is no portal ${portal}.` };
    }
    const [name = '', at, ...rest] = text.split(':');
    const world = worldNamed(name);
    if (world === undefined) return { problem: `There is no world ${name}. /mv list shows the worlds.` };
    if (at === undefined) return { to: { world: world.name } };
    const numbers = at.split(',').map((part) => (part.trim() === '' ? Number.NaN : Number(part)));
    const [x, y, z] = numbers;
    if (rest.length > 0 || numbers.length !== 3 || !isNumber(x) || !isNumber(y) || !isNumber(z))
        return { problem: `${at} is not a position such as 0,64,-20.` };
    return { to: { world: world.name, location: { x, y, z } } };
};

/** Whether a player stands in a portal, with any block from their feet to their head. */
export const isIn = ({ min, max }: Portal, feet: Vec, head: Vec): boolean => {
    const [x, y, z] = [Math.floor(feet.x), Math.floor(feet.y), Math.floor(feet.z)];
    return x >= min.x && x <= max.x && z >= min.z && z <= max.z && Math.floor(head.y) >= min.y && y <= max.y;
};

/** Where a player who comes out of a portal stands: the middle of its floor. */
export const exitOf = ({ min, max }: Portal): Vec => ({
    x: (min.x + max.x + 1) / 2,
    y: min.y,
    z: (min.z + max.z + 1) / 2
});

/** A trip with every name in it looked up. */
export interface Trip {
    readonly world: string;
    readonly place?: {
        readonly location: Vec;
        readonly dimension: string;
        readonly rotation?: { readonly x: number; readonly y: number };
    };
}

/** The trip a portal sends a player on, or undefined when it leads nowhere. */
export const tripOf = (portal: Portal, portals: ReadonlyMap<string, Portal>): Trip | undefined => {
    const { to } = portal;
    if (to === undefined) return undefined;
    if ('portal' in to) {
        const exit = portals.get(to.portal);
        return exit === undefined
            ? undefined
            : {
                  world: exit.world,
                  place: { location: exitOf(exit), dimension: exit.dimension }
              };
    }
    const { world, location, dimension, rotation } = to;
    if (location === undefined) return { world };
    return {
        world,
        place: {
            location,
            dimension: dimension ?? 'minecraft:overworld',
            ...(rotation === undefined ? {} : { rotation })
        }
    };
};
