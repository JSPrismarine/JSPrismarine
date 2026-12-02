import type { BossBar, BossBarOptions } from '@jsprismarine/server';
import type { CustomCommandOrigin, CustomCommandResult, Entity, Player } from '@minecraft/server';
import { CommandPermissionLevel, CustomCommandStatus, system, world } from '@minecraft/server';

import { barOptions } from './bar.ts';
import { compassBarOptions } from './compass.ts';
import { ramBarOptions } from './ram.ts';

/** The members of `@jsprismarine/server` the bars need, which JSPrismarine 0.23.0 added. */
type Jsprismarine = Pick<typeof import('@jsprismarine/server'), 'bossBars' | 'getPing' | 'performance'>;

/** One of the bars a player turns on with a command of its own. */
interface BarKind {
    /** The command, without its namespace. */
    readonly command: string;
    readonly description: string;
    /** The bar's name in the command's answers, such as `TPS bar`. */
    readonly title: string;
    /** The player dynamic property that says the player turned the bar on. */
    readonly property: string;
    /** Ticks between two redraws. */
    readonly refreshTicks: number;
    /** Why the bar cannot be shown on a server without what it needs. */
    readonly unavailable: string;
    /** Whether the server gives what the bar shows. */
    supported(server: Jsprismarine): boolean;
    /** What the bar shows the player now. */
    options(server: Jsprismarine, player: Player): BossBarOptions;
}

const BARS: readonly BarKind[] = [
    {
        command: 'tpsbar',
        description: "Shows or hides a bar with the server's TPS, MSPT and your ping.",
        title: 'TPS bar',
        property: 'jsp:tpsbar',
        // Once a second at 20 TPS.
        refreshTicks: 20,
        unavailable: 'The TPS bar needs JSPrismarine 0.23.0 or newer, and this server is not one.',
        supported: () => true,
        options: (server, player) => barOptions(server.performance, server.getPing(player))
    },
    {
        command: 'rambar',
        description: "Shows or hides a bar with the memory the server's heap uses.",
        title: 'RAM bar',
        property: 'jsp:rambar',
        refreshTicks: 20,
        unavailable: "The RAM bar needs a JSPrismarine that reports its heap's memory, and this server is not one.",
        supported: (server) => 'heapUsedBytes' in server.performance,
        options: (server) => ramBarOptions(server.performance)
    },
    {
        command: 'compass',
        description: 'Shows or hides a bar with the directions around where you face.',
        title: 'Compass',
        property: 'jsp:compass',
        // Four times a second, so the strip follows the player's turning.
        refreshTicks: 5,
        unavailable: 'The compass needs JSPrismarine 0.23.0 or newer, and this server is not one.',
        supported: () => true,
        options: (_server, player) => compassBarOptions(player.getRotation().y)
    }
];

/**
 * `@jsprismarine/server` once it has loaded, when it has the members the bars need. Undefined
 * before then, on Bedrock Dedicated Server, and on a JSPrismarine older than 0.23.0.
 */
let jsp: Jsprismarine | undefined;
/** The bar of each kind each player sees, by kind and then player id. */
const bars = new Map<BarKind, Map<string, BossBar>>(BARS.map((kind) => [kind, new Map()]));
/**
 * The choice each player's last command made, by kind and then player id, until the tick applies
 * it. A second command in the same tick reads it, so two commands turn the bar back to where it was.
 */
const pending = new Map<BarKind, Map<string, boolean>>(BARS.map((kind) => [kind, new Map()]));

/** Whether a command's source is a player. */
const isPlayer = (entity: Entity | undefined): entity is Player => entity?.typeId === 'minecraft:player';

/** Whether the player turned the bar on. */
const isEnabled = (kind: BarKind, player: Player): boolean => player.getDynamicProperty(kind.property) === true;

/** The bars of one kind, by player id. */
const barsOf = (kind: BarKind): Map<string, BossBar> => bars.get(kind) ?? new Map();

/** Shows the bar to the player, or redraws the one they have. */
const draw = (server: Jsprismarine, kind: BarKind, player: Player): void => {
    const options = kind.options(server, player);
    const shown = barsOf(kind);
    const bar = shown.get(player.id);
    if (bar?.isValid) bar.update(options);
    else shown.set(player.id, server.bossBars.show(player, options));
};

/** Takes the player's bar down. */
const hide = (kind: BarKind, player: Player): void => {
    const shown = barsOf(kind);
    shown.get(player.id)?.hide();
    shown.delete(player.id);
};

/** Redraws the bar of every player who has it on, and forgets the bars of players who left. */
const refresh = (server: Jsprismarine, kind: BarKind): void => {
    const shown = barsOf(kind);
    for (const [id, bar] of shown) if (!bar.isValid) shown.delete(id);
    for (const player of world.getAllPlayers()) if (isEnabled(kind, player)) draw(server, kind, player);
};

/** Runs the bar's command: turns the bar on or off for the player who ran it, and remembers the choice. */
const toggle = (kind: BarKind, origin: CustomCommandOrigin): CustomCommandResult => {
    const player = origin.sourceEntity;
    if (!isPlayer(player)) {
        return { status: CustomCommandStatus.Failure, message: `Only a player can turn on the ${kind.title}.` };
    }
    const loaded = jsp;
    if (loaded === undefined || !kind.supported(loaded)) {
        return { status: CustomCommandStatus.Failure, message: kind.unavailable };
    }
    const choices = pending.get(kind) ?? new Map<string, boolean>();
    const on = !(choices.get(player.id) ?? isEnabled(kind, player));
    choices.set(player.id, on);
    // A command's callback cannot change the world, so the change waits for the tick.
    system.run(() => {
        if (choices.get(player.id) === on) choices.delete(player.id);
        if (!player.isValid) return;
        player.setDynamicProperty(kind.property, on ? true : undefined);
        if (on) draw(loaded, kind, player);
        else hide(kind, player);
    });
    return { status: CustomCommandStatus.Success, message: `${kind.title} ${on ? 'on' : 'off'}.` };
};

system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
    for (const kind of BARS) {
        customCommandRegistry.registerCommand(
            {
                name: `jsp:${kind.command}`,
                description: kind.description,
                permissionLevel: CommandPermissionLevel.GameDirectors
            },
            (origin) => toggle(kind, origin)
        );
    }
});

// Not in the manifest, and loaded with import(): Bedrock Dedicated Server refuses a pack that
// declares the module or imports it statically. There the import rejects and the bars stay off.
import('@jsprismarine/server').then(
    (module) => {
        if (!('bossBars' in module) || !('performance' in module) || !('getPing' in module)) return;
        jsp = module;
        for (const kind of BARS) {
            if (kind.supported(module)) system.runInterval(() => refresh(module, kind), kind.refreshTicks);
        }
    },
    () => {}
);
