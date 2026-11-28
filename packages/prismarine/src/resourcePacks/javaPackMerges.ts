/**
 * `java-resource-pack-merge`: the addons the owner merges into one Java pack each, by glob
 * patterns over their keys in `addons.json`, with the name, description and icon the merged pack
 * shows in a Java client's pack list.
 */
import { minimatch } from 'minimatch';

import { isRecord } from '../utils/isRecord';

/** One merge: the addons it takes, and how the merged pack names itself. */
export interface JavaPackMerge {
    /** Glob patterns, any of which an addon's key matches to join the merge. */
    readonly addons: readonly string[];
    /** The pack's name, the first line of its description; its addons' keys when absent. */
    readonly name?: string;
    /** The description's second line. */
    readonly description?: string;
    /** A PNG, by its path relative to the server's folder, which the pack list shows. */
    readonly icon?: string;
}

/** A string of a record, when it is one. */
const stringOf = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

/**
 * The merges a `java-resource-pack-merge` value lists, leaving out an entry that names no pattern.
 * @param value - The setting, as `config.json` holds it.
 */
export const javaPackMergesOf = (value: unknown): JavaPackMerge[] => {
    if (!Array.isArray(value)) return [];
    const merges: JavaPackMerge[] = [];
    for (const entry of value) {
        if (!isRecord(entry) || !Array.isArray(entry.addons)) continue;
        const addons = entry.addons.filter(
            (pattern): pattern is string => typeof pattern === 'string' && pattern !== ''
        );
        if (addons.length === 0) continue;
        const name = stringOf(entry.name);
        const description = stringOf(entry.description);
        const icon = stringOf(entry.icon);
        merges.push({
            addons,
            ...(name === undefined ? {} : { name }),
            ...(description === undefined ? {} : { description }),
            ...(icon === undefined ? {} : { icon })
        });
    }
    return merges;
};

/**
 * The merge an addon joins: the first whose patterns its key matches.
 * @param merges - The merges, in the setting's order.
 * @param key - The addon's key in `addons.json`.
 * @returns The merge's index, or undefined for an addon that gets a pack of its own.
 */
export const mergeIndexOf = (merges: readonly JavaPackMerge[], key: string): number | undefined => {
    const index = merges.findIndex(({ addons }) => addons.some((pattern) => minimatch(key, pattern)));
    return index === -1 ? undefined : index;
};
