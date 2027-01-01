/**
 * `/hub bounds` and `/hub inventory`: what each does to the settings of the level the player is in.
 * Like `/hub destination`, they change the config file the owner edits. Nothing here imports a
 * module at run time, so the tests and the docs build load it directly.
 */
import type { Outcome } from './commands.ts';
import type { Config } from './config.ts';
import { isRecord } from './isRecord.ts';
import type { Bounds, LayoutItem, LevelRef, LevelSettings } from './levels.ts';
import { DEFAULT_BOUNDS_DIMENSION, levelFile, writtenSetting } from './levels.ts';

/** The sections that change one level's settings, each with its actions. */
export const LEVEL_COMMANDS = {
    bounds: {
        set: {
            usage: '[axes]',
            summary:
                'Keeps players inside the area you selected with WorldEdit. `axes` names the axes to limit, such as `xz` for any height.'
        },
        show: { usage: '', summary: 'Shows the bounds of this level.' },
        clear: { usage: '', summary: 'Removes them.' }
    },
    inventory: {
        save: { usage: '', summary: 'Makes what you hold and wear now what every player gets in this level.' },
        clearonarrival: {
            usage: '<true|false>',
            summary: 'Whether players arrive in this level with nothing but those items.'
        },
        clearonleave: { usage: '<true|false>', summary: 'Whether what they hold here is gone once they leave.' },
        clear: { usage: '', summary: "Removes the level's items and both settings." }
    }
} as const satisfies Readonly<
    Record<string, Readonly<Record<string, { readonly usage: string; readonly summary: string }>>>
>;
/** One of the sections of {@link LEVEL_COMMANDS}. */
export type LevelSection = keyof typeof LEVEL_COMMANDS;

/** The permission node each section needs. An operator holds every node. */
export const LEVEL_PERMISSIONS: Readonly<Record<LevelSection, string>> = {
    bounds: 'hub.command.bounds',
    inventory: 'hub.command.inventory'
};

/** What a command acts on. */
export interface LevelCommandState {
    readonly config: Config;
    /** The file's value as last read, so a write keeps what the hub does not read. */
    readonly raw: unknown;
    readonly level: LevelRef;
    readonly isLobby: boolean;
    /** What the config says about the level now. */
    readonly settings: LevelSettings;
    /** The box the player selected with WorldEdit, or why there is none. */
    readonly selection: () =>
        | { readonly dimension: string; readonly min: Required<Bounds['min']>; readonly max: Required<Bounds['max']> }
        | { readonly problem: string };
    /** What the player holds and wears, or undefined for the console. */
    readonly layout: () => readonly LayoutItem[] | undefined;
}

const failed = (message: string): Outcome => ({ ok: false, message });

/** A usage line for a section. */
const usage = (section: LevelSection): string =>
    `Usage: /hub ${section} <${Object.keys(LEVEL_COMMANDS[section]).join('|')}> ...`;

/** A corner in words, with `any` for an axis without a limit. */
const cornerText = ({ x, y, z }: Bounds['min']): string => [x, y, z].map((limit) => limit ?? 'any').join(' ');

/** Runs one action of `/hub bounds`. */
const runBounds = (state: LevelCommandState, action: string | undefined, axes: string | undefined): Outcome => {
    const { raw, level, isLobby, settings } = state;
    switch (action) {
        case 'show': {
            const { bounds } = settings;
            return {
                ok: true,
                message:
                    bounds === undefined
                        ? `${level.name} has no bounds.`
                        : `${level.name} keeps players from ${cornerText(bounds.min)} to ${cornerText(bounds.max)} in ${bounds.dimension}.`
            };
        }
        case 'clear':
            return settings.bounds === undefined
                ? failed(`${level.name} has no bounds.`)
                : {
                      ok: true,
                      message: `Removed the bounds of ${level.name}.`,
                      file: levelFile(raw, level, isLobby, 'bounds', undefined)
                  };
        case 'set': {
            const limited = (axes ?? 'xyz').toLowerCase();
            if (!/^[xyz]{1,3}$/.test(limited)) return failed('The axes are any of x, y and z, such as xz.');
            const selected = state.selection();
            if ('problem' in selected) return failed(selected.problem);
            const corner = (from: Required<Bounds['min']>): Bounds['min'] => ({
                ...(limited.includes('x') ? { x: from.x } : {}),
                ...(limited.includes('y') ? { y: from.y } : {}),
                ...(limited.includes('z') ? { z: from.z } : {})
            });
            const bounds = {
                ...(selected.dimension === DEFAULT_BOUNDS_DIMENSION ? {} : { dimension: selected.dimension }),
                min: corner(selected.min),
                max: corner(selected.max)
            };
            return {
                ok: true,
                message: `${level.name} keeps players from ${cornerText(bounds.min)} to ${cornerText(bounds.max)}.`,
                file: levelFile(raw, level, isLobby, 'bounds', bounds)
            };
        }
        default:
            return failed(usage('bounds'));
    }
};

/** Runs one action of `/hub inventory`. */
const runInventory = (state: LevelCommandState, action: string | undefined, value: string | undefined): Outcome => {
    const { raw, level, isLobby, settings } = state;
    // What the owner wrote, not what the hub made of it, so nothing with a typo in it is lost.
    const written = writtenSetting(raw, level, isLobby, 'inventory');
    const now = isRecord(written) ? written : {};
    const write = (inventory: Record<string, unknown> | undefined, message: string): Outcome => ({
        ok: true,
        message,
        file: levelFile(raw, level, isLobby, 'inventory', inventory)
    });
    switch (action) {
        case 'save': {
            const items = state.layout();
            if (items === undefined) return failed('Only a player holds items to save.');
            return write(
                { ...now, items },
                `Players get these ${items.length} items when they arrive in ${level.name}.`
            );
        }
        case 'clearonarrival':
        case 'clearonleave': {
            if (value !== 'true' && value !== 'false') return failed(`Usage: /hub inventory ${action} <true|false>`);
            const key = action === 'clearonarrival' ? 'clearOnArrival' : 'clearOnLeave';
            return write({ ...now, [key]: value === 'true' }, `Set ${key} of ${level.name} to ${value}.`);
        }
        case 'clear':
            return settings.inventory === undefined
                ? failed(`${level.name} gives no items.`)
                : write(undefined, `${level.name} leaves inventories alone.`);
        default:
            return failed(usage('inventory'));
    }
};

/** Runs one action of a section for a caller allowed to. */
export const runLevelCommand = (
    section: LevelSection,
    state: LevelCommandState,
    action: string | undefined,
    value: string | undefined
): Outcome => (section === 'bounds' ? runBounds(state, action, value) : runInventory(state, action, value));
