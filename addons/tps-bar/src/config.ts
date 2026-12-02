/**
 * The addon's config file, `addons/tps-bar.config.json` beside the addon's folder. Nothing here
 * imports a module at run time, so tests and the docs build read it too.
 */

/** Whether a player who never ran `/tpsbar` sees the TPS bar, when the file does not say. */
export const DEFAULT_SHOW_TPS_BAR = false;

/** What the addon reads from its config file. */
export interface Config {
    /** Whether a player who never ran `/tpsbar` sees the TPS bar. */
    readonly showTpsBarByDefault: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The config a file's parsed value gives, with the default for each key it lacks or sets to
 * something else.
 * @param value - The file's parsed JSON, or undefined without a file.
 * @returns The config.
 */
export const readConfig = (value: unknown): Config => {
    const show = isRecord(value) ? value.showTpsBarByDefault : undefined;
    return { showTpsBarByDefault: typeof show === 'boolean' ? show : DEFAULT_SHOW_TPS_BAR };
};

/**
 * The file to write so every key the addon reads is in it, or undefined when it already is. Keys
 * the owner added stay.
 * @param value - The file's parsed JSON, or undefined without a file.
 * @returns The file with the missing keys at their defaults, or undefined when none is missing.
 */
export const completedConfig = (value: unknown): Record<string, unknown> | undefined => {
    if (isRecord(value) && typeof value.showTpsBarByDefault === 'boolean') return undefined;
    return { ...(isRecord(value) ? value : {}), showTpsBarByDefault: readConfig(value).showTpsBarByDefault };
};
