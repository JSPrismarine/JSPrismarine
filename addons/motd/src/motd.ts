/**
 * What the MOTD addon decides on its own: what the config file may hold, which frame of a list
 * shows now, and how a rendered count reads. Nothing here imports a module at
 * run time, so the tests and the docs build load it directly.
 */
import type { Template } from '@jsprismarine/placeholders';

/** A template as the file holds it: a shorthand string or a rawtext-style tree. */
export type TemplateValue = Template | string;

/** One line of the server list: a template, or a list of templates that take turns. */
export type LineValue = TemplateValue | readonly TemplateValue[];

/** A player count: a fixed number, or a template that renders to one. */
export type CountValue = number | string;

/**
 * What moves a list of MOTDs on: `interval` shows everyone the same one for `frameInterval`
 * ticks, and `refresh` gives each client another one every time it refreshes its server list.
 */
export const ROTATIONS = Object.freeze(['interval', 'refresh'] as const);
/** One of {@link ROTATIONS}. */
export type Rotation = (typeof ROTATIONS)[number];

/** Which template of a list comes next: the following one, or any other one. */
export const ORDERS = Object.freeze(['in-order', 'random'] as const);
/** One of {@link ORDERS}. */
export type Order = (typeof ORDERS)[number];

/** The config file as the addon reads it. */
export interface Config {
    /** Whether the addon changes the server list, which `/motd disable` turns off. */
    enabled: boolean;
    /** Ticks between two renders. */
    interval: number;
    /** Ticks each frame of a list of frames shows for. */
    frameInterval: number;
    /** What moves a list of MOTDs on. A list of second names always moves on the interval. */
    rotation: Rotation;
    /** Which template of a list comes next. */
    order: Order;
    /** The MOTD, or undefined to leave the server's own. */
    motd: LineValue | undefined;
    /** The second name, or undefined to leave the server's own. */
    levelName: LineValue | undefined;
    /** The online count to show, or undefined to leave the real one. */
    onlinePlayers: CountValue | undefined;
    /** The player limit to show, or undefined to leave `max-players`. */
    maxPlayers: CountValue | undefined;
    /** What the file held that the addon left out, each a sentence without its full stop. */
    readonly problems: string[];
}

/** The fields a template changes, in the order the config file lists them. */
export const LINES = Object.freeze(['motd', 'levelName'] as const);
/** The count fields, in the order the config file lists them. */
export const COUNTS = Object.freeze(['onlinePlayers', 'maxPlayers'] as const);

/** Ticks between two renders when the config names none: once a second at 20 TPS. */
export const DEFAULT_INTERVAL = 20;
/** Ticks each frame of a list shows for when the config names none: three seconds at 20 TPS. */
export const DEFAULT_FRAME_INTERVAL = 60;
/** What moves a list of MOTDs on when the config names nothing. */
export const DEFAULT_ROTATION: Rotation = 'interval';
/** Which template of a list comes next when the config names nothing. */
export const DEFAULT_ORDER: Order = 'in-order';
/** The smallest count the server list carries. */
export const MIN_COUNT = -2_147_483_648;
/** The largest count the server list carries. */
export const MAX_COUNT = 2_147_483_647;

/** The words `/motd` takes first, in the order its enum lists them. */
export const ACTIONS = Object.freeze(['show', 'set', 'temp', 'enable', 'disable']);

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether a value is a template: a shorthand string or a tree. The renderer checks the nodes. */
export const isTemplate = (value: unknown): value is TemplateValue => typeof value === 'string' || isRecord(value);

/** Whether a line is a list of frames rather than one template. */
const isFrames = (line: LineValue): line is readonly TemplateValue[] => Array.isArray(line);

/** Whether a value is a line: a template, or a list of at least one. */
export const isLine = (value: unknown): value is LineValue =>
    isTemplate(value) || (Array.isArray(value) && value.length > 0 && value.every(isTemplate));

/** Whether a value is a count: a whole number in range, or a template string. */
const isCount = (value: unknown): value is CountValue =>
    typeof value === 'string' ||
    (typeof value === 'number' && Number.isInteger(value) && value >= MIN_COUNT && value <= MAX_COUNT);

/** Whether a value is one of a list of words. */
const isOneOf = <Word extends string>(words: readonly Word[], value: unknown): value is Word =>
    words.some((word) => word === value);

/** Whether a value is a whole number of ticks, 1 or more. */
const isTicks = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1;

/**
 * Reads the config file's value. A field of the wrong shape is left out and named in `problems`,
 * so a typo in one field does not take the others down.
 * @param value - The parsed file, or undefined when there is none.
 */
export const readConfig = (value: unknown): Config => {
    const problems: string[] = [];
    const config: Config = {
        enabled: true,
        interval: DEFAULT_INTERVAL,
        frameInterval: DEFAULT_FRAME_INTERVAL,
        rotation: DEFAULT_ROTATION,
        order: DEFAULT_ORDER,
        motd: undefined,
        levelName: undefined,
        onlinePlayers: undefined,
        maxPlayers: undefined,
        problems
    };
    if (value === undefined) return config;
    if (!isRecord(value)) {
        problems.push('the file is not a JSON object');
        return config;
    }
    if (typeof value.enabled === 'boolean') config.enabled = value.enabled;
    else if (value.enabled !== undefined) problems.push('`enabled` is not true or false');
    for (const key of ['interval', 'frameInterval'] as const) {
        const ticks = value[key];
        if (ticks === undefined) continue;
        if (isTicks(ticks)) config[key] = ticks;
        else problems.push(`\`${key}\` is not a whole number of ticks, 1 or more`);
    }
    if (isOneOf(ROTATIONS, value.rotation)) config.rotation = value.rotation;
    else if (value.rotation !== undefined) problems.push(`\`rotation\` is not one of ${ROTATIONS.join(', ')}`);
    if (isOneOf(ORDERS, value.order)) config.order = value.order;
    else if (value.order !== undefined) problems.push(`\`order\` is not one of ${ORDERS.join(', ')}`);
    for (const key of LINES) {
        const line = value[key];
        if (line === undefined) continue;
        if (isLine(line)) config[key] = line;
        else problems.push(`\`${key}\` is not a template or a list of templates`);
    }
    for (const key of COUNTS) {
        const count = value[key];
        if (count === undefined) continue;
        if (isCount(count)) config[key] = count;
        else problems.push(`\`${key}\` is not a whole number from ${MIN_COUNT} to ${MAX_COUNT} or a template`);
    }
    return config;
};

/**
 * The file to write with some fields changed, keeping whatever else the owner put in it.
 * @param raw - The file as it is now.
 * @param changes - The fields a command changes, with their new values.
 * @returns The file's new value.
 */
export const withChanges = (
    raw: unknown,
    changes: Partial<Pick<Config, 'motd' | 'enabled'>>
): Record<string, unknown> => ({ ...(isRecord(raw) ? raw : {}), ...changes });

/**
 * The templates of a line: a list's frames, or the one template alone.
 * @param line - The line the config holds.
 */
export const framesOf = (line: LineValue): readonly TemplateValue[] => (isFrames(line) ? line : [line]);

/** Which frame of a list shows at a tick, and the tick at which another one does. */
export interface PickedFrame {
    readonly index: number;
    /** Undefined for a list of one, which never changes. */
    readonly nextChangeTick: number | undefined;
}

/**
 * Picks the frame of one line that shows now, each for the same number of ticks. It remembers the
 * frame it picked at random, so the line keeps it until its time is up.
 */
export class FramePicker {
    private readonly random: () => number;
    /** The turn the last random pick was for, and the frame it gave. */
    private step: number | undefined;
    private index = 0;

    /** @param random - Gives a number from 0 up to 1, for the `random` order. */
    constructor(random: () => number = Math.random) {
        this.random = random;
    }

    /**
     * The frame that shows at a tick. At random, the same frame never has two turns in a row.
     * @param count - How many frames the list has, 1 or more.
     * @param tick - The current tick.
     * @param frameInterval - Ticks each frame shows for.
     * @param order - Whether the frames take turns as listed or at random.
     */
    pick(count: number, tick: number, frameInterval: number, order: Order): PickedFrame {
        if (count < 2) return { index: 0, nextChangeTick: undefined };
        const step = Math.floor(tick / frameInterval);
        const nextChangeTick = (step + 1) * frameInterval;
        if (order === 'in-order') return { index: step % count, nextChangeTick };
        if (this.step === undefined || this.index >= count) {
            this.index = Math.floor(this.random() * count);
        } else if (this.step !== step) {
            const other = Math.floor(this.random() * (count - 1));
            this.index = other >= this.index ? other + 1 : other;
        }
        this.step = step;
        return { index: this.index, nextChangeTick };
    }
}

/**
 * A count a template rendered to, or undefined when the text is not a whole number in range.
 * @param text - The rendered text, which may carry spaces around the number.
 */
export const countOf = (text: string): number | undefined => {
    const trimmed = text.trim();
    if (!/^-?\d+$/.test(trimmed)) return undefined;
    const count = Number(trimmed);
    return count >= MIN_COUNT && count <= MAX_COUNT ? count : undefined;
};

/**
 * A rendered line as the server list takes it: a `;` the Bedrock ping cannot carry becomes `:`.
 * @param text - The rendered text.
 */
export const lineOf = (text: string): string => text.replaceAll(';', ':');
