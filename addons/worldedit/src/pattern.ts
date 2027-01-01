/**
 * What an edit places and what it replaces, as a command spells them: a pattern such as
 * `70%stone,30%andesite`, and a mask such as `dirt,grass_block` or `!air`. Nothing here imports a
 * module at run time, so the tests load it directly.
 */

/** A block as a pattern or mask names it, with the states it sets. */
export interface BlockSpec {
    /** The block's id, with its namespace. */
    readonly id: string;
    readonly states: Readonly<Record<string, string | number | boolean>>;
}

/** One block of a pattern and its share of it. */
export interface PatternEntry {
    readonly block: BlockSpec;
    /** More than 0, measured against the sum of every entry's. */
    readonly weight: number;
}

/** A parsed value, or why the text is not one. */
export type Parsed<T> = { readonly value: T } | { readonly problem: string };

/** The id, then the states in brackets when there are any. */
const BLOCK = /^([a-z0-9_.-]+(?::[a-z0-9_./-]+)?)(?:\[([^\]]*)\])?$/;

/** The largest share, which keeps the sum of any pattern a number. */
const MAX_SHARE = 1_000_000;

/** Splits at the commas outside brackets. */
const split = (text: string): readonly string[] => {
    const parts: string[] = [];
    let start = 0;
    let inside = false;
    for (let at = 0; at < text.length; at++) {
        if (text[at] === '[') inside = true;
        else if (text[at] === ']') inside = false;
        else if (text[at] === ',' && !inside) {
            parts.push(text.slice(start, at).trim());
            start = at + 1;
        }
    }
    return [...parts, text.slice(start).trim()];
};

/** A state's value as written: true or false, a whole number, or a word. */
const stateValue = (text: string): string | number | boolean => {
    if (text === 'true' || text === 'false') return text === 'true';
    return /^-?\d+$/.test(text) ? Number(text) : text;
};

/** Reads one block, such as `stone` or `minecraft:oak_log[pillar_axis=x]`. */
export const parseBlock = (text: string): Parsed<BlockSpec> => {
    const match = BLOCK.exec(text.toLowerCase());
    if (match === null) return { problem: `${text === '' ? 'Nothing' : text} is not a block such as stone.` };
    const [, name = '', written] = match;
    const states: Record<string, string | number | boolean> = {};
    for (const pair of written === undefined || written.trim() === '' ? [] : written.split(',')) {
        const [state, value, ...rest] = pair.split('=').map((part) => part.trim());
        // `__proto__` names no state, and an object would drop it without a word.
        if (!state || state === '__proto__' || !value || rest.length > 0)
            return { problem: `${pair.trim()} is not a block state such as pillar_axis=x.` };
        states[state] = stateValue(value);
    }
    return { value: { id: name.includes(':') ? name : `minecraft:${name}`, states } };
};

/** Reads a pattern: blocks between commas, each with an optional share such as `70%` in front. */
export const parsePattern = (text: string): Parsed<readonly PatternEntry[]> => {
    const entries: PatternEntry[] = [];
    for (const part of split(text)) {
        const share = /^(\d+(?:\.\d+)?)%(.*)$/.exec(part);
        const weight = share === null ? 1 : Number(share[1]);
        if (!(weight > 0 && weight <= MAX_SHARE)) return { problem: `${part} has no share a pattern can use.` };
        const block = parseBlock(share === null ? part : (share[2] ?? ''));
        if ('problem' in block) return block;
        entries.push({ block: block.value, weight });
    }
    return { value: entries };
};

/** The entry of a pattern a roll from 0 up to 1 lands on. */
export const pick = <Entry extends { readonly weight: number }>(
    entries: readonly Entry[],
    roll: number
): Entry | undefined => {
    let left = roll * entries.reduce((sum, { weight }) => sum + weight, 0);
    for (const entry of entries) {
        left -= entry.weight;
        if (left < 0) return entry;
    }
    return entries.at(-1);
};

/** Which blocks an edit replaces. */
export interface Mask {
    readonly blocks: readonly BlockSpec[];
    /** Whether it takes every block but the ones it names. */
    readonly inverted: boolean;
}

/** The mask of every block but air. */
export const EXISTING = '#existing';

/** Reads a mask: blocks between commas, with `!` in front every block but those, or {@link EXISTING}. */
export const parseMask = (text: string): Parsed<Mask> => {
    if (text === EXISTING) return parseMask('!air');
    const inverted = text.startsWith('!');
    const blocks: BlockSpec[] = [];
    for (const part of split(inverted ? text.slice(1) : text)) {
        const block = parseBlock(part);
        if ('problem' in block) return block;
        blocks.push(block.value);
    }
    return { value: { blocks, inverted } };
};
