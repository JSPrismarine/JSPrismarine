/**
 * What WorldEdit's config file may hold. Nothing here imports a module at run time, so the tests
 * and the docs build load it directly.
 */

/** The config file as WorldEdit reads it. */
export interface Config {
    /** The item the wand is made of. */
    readonly wand: string;
    /** The most blocks one command may cover. */
    readonly maxBlocks: number;
    /** How many edits each player can undo. */
    readonly history: number;
    /** What the file held that was left out, each a sentence without its full stop. */
    readonly problems: readonly string[];
}

/** The config of a server with no file. */
export const DEFAULT_CONFIG: Config = {
    wand: 'minecraft:wooden_axe',
    maxBlocks: 250_000,
    history: 10,
    problems: []
};

/** What each setting does, as the README's table says it. */
export const CONFIG_DOCS = {
    wand: 'The item the wand is made of.',
    maxBlocks: 'The most blocks one command may cover.',
    history: 'How many edits each player can undo. The server keeps them in memory until the scripts stop.'
} as const satisfies Readonly<Record<Exclude<keyof Config, 'problems'>, string>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether a value is a whole number of at least 1. */
const isCount = (value: unknown): value is number =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;

/**
 * Reads the config file's value, with the default for each setting it lacks or spells wrong.
 * @param value - The parsed file, or undefined while there is none.
 */
export const readConfig = (value: unknown): Config => {
    if (value === undefined) return DEFAULT_CONFIG;
    if (!isRecord(value)) return { ...DEFAULT_CONFIG, problems: ['the file is not a JSON object'] };
    const problems: string[] = [];
    let config = DEFAULT_CONFIG;
    const { wand } = value;
    if (typeof wand === 'string' && /^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(wand)) config = { ...config, wand };
    else if (wand !== undefined) problems.push('`wand` is not an item id such as `minecraft:wooden_axe`');
    for (const key of ['maxBlocks', 'history'] as const) {
        const count = value[key];
        if (isCount(count)) config = { ...config, [key]: count };
        else if (count !== undefined) problems.push(`\`${key}\` is not a whole number, 1 or more`);
    }
    return { ...config, problems };
};
