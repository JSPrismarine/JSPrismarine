import type { CustomCommandOrigin, CustomCommandResult } from '@minecraft/server';
import { CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, system } from '@minecraft/server';

import type { Config, TemplateValue } from './motd.ts';
import { ACTIONS, COUNTS, countOf, FramePicker, framesOf, LINES, lineOf, readConfig, withChanges } from './motd.ts';

/**
 * `@jsprismarine/server`, with the members the addon needs, and `@jsprismarine/placeholders`
 * beside it.
 */
interface Api {
    readonly jsp: Pick<typeof import('@jsprismarine/server'), 'config' | 'levels' | 'serverList'>;
    readonly placeholders: typeof import('@jsprismarine/placeholders');
}

type ServerListRotation = import('@jsprismarine/server').ServerListRotation;

/** What the addon tells the server list: each field a template or a count of the config sets. */
interface Shown {
    /** The MOTD, or the ones each client gets in turn as it refreshes. */
    motd?: string | ServerListRotation;
    levelName?: string;
    onlinePlayers?: number;
    maxPlayers?: number;
}

const LOG = '[MOTD]';
/** What `/motd` answers where the module, or a member it needs, is missing. */
const NEEDS_JSPRISMARINE = 'The MOTD addon needs JSPrismarine 0.30.4 or newer, and this server is not one.';

/**
 * The modules once they have loaded. Undefined before then, on Bedrock Dedicated Server, and on a
 * JSPrismarine without `serverList.pinMotd`.
 */
let api: Api | undefined;
/** The config file as last read, and the file's raw value for writes that keep the owner's other keys. */
let config = readConfig(undefined);
let rawConfig: unknown;
/** What picks the frame of each line that moves on the interval. */
const pickers = { motd: new FramePicker(), levelName: new FramePicker() };
/** What the server list was last told, so a render that changes nothing sends nothing. */
let sent: Shown = {};
/** The tick of the next render on the interval. */
let nextRefresh = 0;
/** The tick at which an animation in a template next changes its text. */
let due: number | undefined;
/** The count fields already named on the console for rendering no number, so each is named once. */
const warnedCounts = new Set<string>();
/** Whether the console was told once that nothing provides the `server` placeholders. */
let warnedPlaceholders = false;

/** The earlier of two ticks, either of which may be absent. */
const earliest = (a: number | undefined, b: number | undefined): number | undefined =>
    a === undefined ? b : b === undefined ? a : Math.min(a, b);

/** Renders every field the config sets: the text of each line, and each count. */
const renderAll = ({ placeholders }: Api): { readonly shown: Shown; readonly nextChangeTick: number | undefined } => {
    const shown: Shown = {};
    let nextChangeTick: number | undefined;
    /** Renders one template, for no player, as the server list is for nobody. */
    const render = (template: TemplateValue): string => {
        const rendered = placeholders.render(template);
        nextChangeTick = earliest(nextChangeTick, rendered.nextChangeTick);
        return rendered.text;
    };
    for (const key of LINES) {
        const line = config[key];
        if (line === undefined) continue;
        const frames = framesOf(line);
        if (key === 'motd' && config.rotation === 'refresh' && frames.length > 1) {
            shown.motd = { motds: frames.map((frame) => lineOf(render(frame))), order: config.order };
            continue;
        }
        const picked = pickers[key].pick(frames.length, system.currentTick, config.frameInterval, config.order);
        const frame = frames[picked.index];
        if (frame === undefined) continue;
        nextChangeTick = earliest(nextChangeTick, picked.nextChangeTick);
        shown[key] = lineOf(render(frame));
    }
    for (const key of COUNTS) {
        const count = config[key];
        if (count === undefined) continue;
        if (typeof count === 'number') {
            shown[key] = count;
            continue;
        }
        const text = render(count);
        const value = countOf(text);
        if (value !== undefined) {
            shown[key] = value;
            warnedCounts.delete(key);
        } else if (!warnedCounts.has(key)) {
            warnedCounts.add(key);
            console.warn(`${LOG} \`${key}\` rendered to "${text}", which is not a count, so the list keeps its own.`);
        }
    }
    return { shown, nextChangeTick };
};

/**
 * Tells the server list what the config renders to now, when it changed. A field the config no
 * longer sets goes back to the server's own, which only a reset gives, so the fields still set are
 * sent again after it.
 */
const send = (loaded: Api, shown: Shown): void => {
    if (JSON.stringify(shown) === JSON.stringify(sent)) return;
    const dropped = Object.keys(sent).some((key) => !(key in shown));
    sent = shown;
    if (dropped) loaded.jsp.serverList.reset();
    if (Object.keys(shown).length > 0) loaded.jsp.serverList.update(shown);
};

/**
 * Renders and sends, and plans the next render. Each level runs its own copy of the addon, and the
 * server list shows whichever changed it last, so only the copy in the level players join in does.
 */
const refresh = (loaded: Api): void => {
    const active = config.enabled && loaded.jsp.levels.current.entry;
    const { shown, nextChangeTick } = active ? renderAll(loaded) : { shown: {}, nextChangeTick: undefined };
    due = nextChangeTick;
    send(loaded, shown);
};

/** Each tick: a render when the interval or an animation says one is due. */
const step = (loaded: Api): void => {
    const tick = system.currentTick;
    if (!warnedPlaceholders) {
        warnedPlaceholders = true;
        if (!loaded.placeholders.namespaces().some(({ namespace }) => namespace === 'server')) {
            console.warn(
                `${LOG} Nothing provides {server:...} placeholders, so they stay as written. Run \`addon install standard-placeholders\`.`
            );
        }
    }
    if (tick >= nextRefresh) {
        nextRefresh = tick + config.interval;
        refresh(loaded);
    } else if (due !== undefined && due <= tick) {
        refresh(loaded);
    }
};

/** Takes the config file's value in, says what it left out, and renders again at the next tick. */
const applyConfig = (value: unknown): void => {
    rawConfig = value;
    config = readConfig(value);
    for (const problem of config.problems) console.warn(`${LOG} addons/motd.config.json: ${problem}.`);
    nextRefresh = 0;
};

/** Writes the config with some fields changed, and takes it in without waiting for the file watch. */
const writeConfig = ({ jsp }: Api, changes: Partial<Pick<Config, 'motd' | 'enabled'>>): void => {
    const file = withChanges(rawConfig, changes);
    jsp.config.write(file);
    applyConfig(file);
};

const success = (message: string): CustomCommandResult => ({ status: CustomCommandStatus.Success, message });
const failure = (message: string): CustomCommandResult => ({ status: CustomCommandStatus.Failure, message });

/** `/motd show`: what the server list shows now, and what the template renders to. */
const showCommand = (loaded: Api): CustomCommandResult => {
    const { motd, levelName, onlinePlayers, maxPlayers } = loaded.jsp.serverList;
    const lines = [`The server list shows: ${motd} (${levelName}), ${onlinePlayers}/${maxPlayers} players.`];
    lines.push(
        config.motd === undefined
            ? 'No MOTD template is set.'
            : `The MOTD template is ${typeof config.motd === 'string' ? config.motd : JSON.stringify(config.motd)}`
    );
    if (Array.isArray(config.motd)) {
        lines.push(`Its templates take turns ${config.order} on each ${config.rotation}.`);
    }
    if (loaded.jsp.serverList.pinnedMotd !== undefined) {
        lines.push('A temporary MOTD shows over it, until /motd temp clear or a restart.');
    }
    if (!config.enabled) lines.push('The addon is disabled, so the list shows nothing of its config.');
    return success(lines.join('\n'));
};

/**
 * `/motd temp`: pins or unpins a MOTD over everything else. The server holds it rather than this
 * script or the config file: each level runs its own copy of the addon, and only the server can
 * keep the notice over all of them. Its template renders once, as it is set.
 */
const tempCommand = ({ jsp, placeholders }: Api, action?: string, text?: string): CustomCommandResult => {
    if (action === 'set' && text !== undefined) {
        system.run(() => jsp.serverList.pinMotd(lineOf(placeholders.render(text).text)));
        return success('Temporary MOTD set, until /motd temp clear or a restart.');
    }
    if (action === 'clear') {
        if (jsp.serverList.pinnedMotd === undefined) return failure('No temporary MOTD is set.');
        system.run(() => jsp.serverList.unpinMotd());
        return success('Temporary MOTD cleared.');
    }
    return failure('Usage: /motd temp set <text>, or /motd temp clear');
};

/** Runs `/motd`. */
const motd = (_origin: CustomCommandOrigin, action: string, value?: string, text?: string): CustomCommandResult => {
    const loaded = api;
    if (loaded === undefined) return failure(NEEDS_JSPRISMARINE);
    switch (action) {
        case 'show':
            return showCommand(loaded);
        case 'set':
            if (value === undefined) return failure('Usage: /motd set <template>');
            // A command runs where the world cannot be changed, so the write waits for the tick.
            system.run(() => writeConfig(loaded, { motd: value }));
            return success(
                config.enabled ? 'MOTD template set.' : 'MOTD template set. Run /motd enable to show it in the list.'
            );
        case 'temp':
            return tempCommand(loaded, value, text);
        case 'enable':
            system.run(() => writeConfig(loaded, { enabled: true }));
            return success('MOTD addon enabled.');
        case 'disable':
            system.run(() => writeConfig(loaded, { enabled: false }));
            return success("MOTD addon disabled, so the list shows the server's own values.");
        default:
            return failure(`Usage: /motd <${ACTIONS.join('|')}> ...`);
    }
};

system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
    customCommandRegistry.registerEnum('jsp:motd_action', [...ACTIONS]);
    customCommandRegistry.registerCommand(
        {
            name: 'jsp:motd',
            description: 'Shows, sets, enables or disables the MOTD the server list renders from a template.',
            permissionLevel: CommandPermissionLevel.GameDirectors,
            mandatoryParameters: [{ name: 'jsp:motd_action', type: CustomCommandParamType.Enum }],
            optionalParameters: [
                { name: 'value', type: CustomCommandParamType.String },
                { name: 'text', type: CustomCommandParamType.String }
            ]
        },
        motd
    );
});

// Neither module is in the manifest, and both load with import(): Bedrock Dedicated Server refuses
// a pack that declares a module it does not know or imports one statically. There an import
// rejects and the server list is untouched.
Promise.all([import('@jsprismarine/server'), import('@jsprismarine/placeholders')]).then(
    ([jsp, placeholders]) => {
        if (!('serverList' in jsp && 'pinMotd' in jsp.serverList && 'config' in jsp && 'levels' in jsp)) return;
        const loaded: Api = { jsp, placeholders };
        api = loaded;
        applyConfig(jsp.config.value);
        jsp.config.afterEvents.change.subscribe(({ value }) => applyConfig(value));
        system.runInterval(() => step(loaded), 1);
    },
    () => {}
);
