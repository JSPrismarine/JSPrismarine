import type { CustomCommandOrigin, CustomCommandResult, Entity, Player } from '@minecraft/server';
import { CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, system, world } from '@minecraft/server';

import type { Action, Config, Destination, Portal, Trip, Vec } from './portals.ts';
import {
    ACTION_DOCS,
    configFile,
    isAction,
    isIn,
    isName,
    NAME_RULE,
    parseDestination,
    PERMISSION,
    readConfig,
    tripOf
} from './portals.ts';
import type { Services } from './services.ts';
import { loadServices, refusalFrom, SELECTION_SERVICE, WORLDS_SERVICE } from './services.ts';

/** The members of `@jsprismarine/server` the portals need. */
type Jsprismarine = Pick<typeof import('@jsprismarine/server'), 'config' | 'levels' | 'permissions'>;
type LevelInfo = import('@jsprismarine/server').LevelInfo;

const LOG = '[Multiverse-Portals]';
/** What `/mvp` answers where the server has no worlds to lead to. */
const NEEDS_JSPRISMARINE = 'Portals lead between the worlds of a JSPrismarine server.';
/** What a command that needs a box answers before there is one. */
const NO_BOX = 'Select a box with WorldEdit first. /mvp wand gives you its wand.';
/** How often, in ticks, the addon looks where the players are. */
const LOOK_TICKS = 2;

/** `@jsprismarine/server` once it has loaded. Undefined before then and on Bedrock Dedicated Server. */
let jsp: Jsprismarine | undefined;
let services: Services | undefined;
let config: Config = readConfig(undefined);
let rawConfig: unknown;
/** The portals that stand in this world, by name. */
let portalsHere: ReadonlyMap<string, Portal> = new Map();
/**
 * Where each player was at the last look, by entity id: the dimension, and the portal when they
 * stood in one. A player who just arrived is absent, or was in another dimension: whoever arrives
 * inside a portal has to leave it before it takes them.
 */
const standing = new Map<string, { readonly dimension: string; readonly portal: string | undefined }>();
/** The players on a trip, by entity id. */
const traveling = new Set<string>();

const success = (message: string): CustomCommandResult => ({ status: CustomCommandStatus.Success, message });
const failure = (message: string): CustomCommandResult => ({ status: CustomCommandStatus.Failure, message });
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Whether an entity is a player. */
const isPlayer = (entity: Entity | undefined): entity is Player => entity?.typeId === 'minecraft:player';

/** Tells a player something, if they are still here. */
const tell = (player: Player, message: string): void => {
    if (player.isValid) player.sendMessage(message);
};

/** Takes the config file's value in and says what it left out. */
const applyConfig = (server: Jsprismarine, value: unknown): void => {
    rawConfig = value;
    config = readConfig(value);
    const { name } = server.levels.current;
    portalsHere = new Map([...config.portals].filter(([, portal]) => portal.world === name));
    for (const problem of config.problems) console.warn(`${LOG} addons/multiverse-portals.config.json: ${problem}.`);
};

/** The level a name or UUID names, an attached one first. */
const levelNamed = (server: Jsprismarine, name: string): LevelInfo | undefined => {
    const wanted = name.toLowerCase();
    const matches = server.levels.list().filter((each) => each.id === wanted || each.name.toLowerCase() === wanted);
    return matches.find((each) => each.attached) ?? matches[0];
};

/** Sends a player where a portal leads. Settles once they are there, or could not go. */
const send = async (server: Jsprismarine, player: Player, { world: name, place }: Trip): Promise<void> => {
    if (name === server.levels.current.name && place !== undefined) {
        const { location, dimension, rotation } = place;
        player.teleport(location, {
            dimension: world.getDimension(dimension),
            ...(rotation === undefined ? {} : { rotation })
        });
        // The place may be in another portal, which must not send them on.
        standing.delete(player.id);
        return;
    }
    const landed = await server.levels.transfer(player, name, place ?? { toSpawn: true });
    if (!landed) tell(player, '§cThe portal could not take you there. Try again.');
    // The spawn of this world may be in another portal too.
    else if (name === server.levels.current.name) standing.delete(player.id);
};

/** Takes a player who stepped into a portal through it, or tells them why it does not. */
const enter = (server: Jsprismarine, player: Player, name: string, portal: Portal): void => {
    const trip = tripOf(portal, config.portals);
    if (trip === undefined) {
        tell(player, '§cThis portal leads nowhere yet.');
        return;
    }
    if (portal.permission !== undefined && !server.permissions.has(player, portal.permission)) {
        tell(player, '§cThis portal is not open to you.');
        return;
    }
    const level = server.levels.list().find((each) => each.attached && each.name === trip.world);
    if (level === undefined) {
        tell(player, '§cThe world behind this portal is closed right now.');
        return;
    }
    const refusal =
        level.id === server.levels.current.id
            ? undefined
            : refusalFrom(services, player.id, level.id, (error) =>
                  console.warn(`${LOG} ${name}: ${WORLDS_SERVICE.id} failed: ${messageOf(error)}`)
              );
    if (refusal !== undefined) {
        tell(player, `§c${refusal}`);
        return;
    }
    traveling.add(player.id);
    void send(server, player, trip)
        .catch((error: unknown) => {
            tell(player, '§cThe portal could not take you there.');
            console.warn(`${LOG} ${name}: ${messageOf(error)}`);
        })
        .finally(() => traveling.delete(player.id));
};

/** Looks at every player once, and sends the ones who stepped into a portal since the last look. */
const look = (server: Jsprismarine): void => {
    for (const player of world.getAllPlayers()) {
        if (traveling.has(player.id)) continue;
        const { id, location } = player;
        const dimension = player.dimension.id;
        const head = player.getHeadLocation();
        const found = [...portalsHere].find(
            ([, portal]) => portal.dimension === dimension && isIn(portal, location, head)
        );
        const last = standing.get(id);
        standing.set(id, { dimension, portal: found?.[0] });
        if (last?.dimension === dimension && found !== undefined && found[0] !== last.portal)
            enter(server, player, found[0], found[1]);
    }
};

/** A destination in words, with the worlds' names. */
const destinationText = (to: Destination | undefined): string => {
    if (to === undefined) return 'nowhere';
    if ('portal' in to) return `the portal ${to.portal}`;
    if (to.location === undefined) return `the spawn of ${to.world}`;
    const { x, y, z } = to.location;
    return `${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)} in ${to.world}`;
};

/** `/mvp list`. */
const listCommand = (): CustomCommandResult =>
    config.portals.size === 0
        ? success('There are no portals. Select a box with WorldEdit, then run /mvp create <name> <destination>.')
        : success(
              [...config.portals]
                  .map(([name, portal]) => {
                      const node = portal.permission === undefined ? '' : ` §7[needs ${portal.permission}]§r`;
                      return `${name} in ${portal.world} leads to ${destinationText(portal.to)}${node}`;
                  })
                  .join('\n')
          );

/** A box another pack answered with, or undefined for anything else. */
const boxOf = (value: unknown): { readonly dimension: string; readonly min: Vec; readonly max: Vec } | undefined => {
    const portal = readConfig({ portals: { selected: { world: '', ...Object(value) } } }).portals.get('selected');
    return portal === undefined ? undefined : { dimension: portal.dimension, min: portal.min, max: portal.max };
};

/** WorldEdit's selections, or undefined where no pack provides them. */
const worldEdit = (): ReturnType<Services['get']> | undefined => {
    try {
        return services?.get(SELECTION_SERVICE.id, SELECTION_SERVICE.range);
    } catch {
        return undefined;
    }
};

/** The box a player selected with WorldEdit, in the form a portal keeps it. */
const chosenBox = (server: Jsprismarine, player: Player): Pick<Portal, 'world' | 'dimension' | 'min' | 'max'> => {
    const box = boxOf(worldEdit()?.call('get', player.id));
    if (box === undefined) throw new Error(NO_BOX);
    return { world: server.levels.current.name, ...box };
};

/** What a command did to one portal: the line to answer with and the portal to write, if any. */
interface Change {
    readonly message: string;
    readonly name: string;
    readonly portal: Portal | undefined;
}

/** The change an action makes to the portals. @throws With the line to answer when it makes none. */
const changeFor = (
    server: Jsprismarine,
    player: Player,
    action: Exclude<Action, 'list' | 'wand' | 'select'>,
    name: string,
    value: string | undefined
): Change => {
    const portal = config.portals.get(name);
    const destination = (text: string): Destination => {
        const { x, y } = player.getRotation();
        const parsed = parseDestination(text, {
            worldNamed: (each) => levelNamed(server, each),
            portals: config.portals,
            here: {
                world: server.levels.current.name,
                location: player.location,
                dimension: player.dimension.id,
                rotation: { x, y }
            }
        });
        if ('problem' in parsed) throw new Error(parsed.problem);
        return parsed.to;
    };
    if (action === 'create') {
        if (!isName(name)) throw new Error(`${name} is not a name for a portal: use ${NAME_RULE}.`);
        if (portal !== undefined) throw new Error(`There is a portal ${name} already.`);
        const to = value === undefined ? undefined : destination(value);
        const made = { ...chosenBox(server, player), ...(to === undefined ? {} : { to }) };
        return {
            name,
            portal: made,
            message:
                to === undefined
                    ? `Created ${name}. Give it a destination with /mvp to ${name} <destination>.`
                    : `Created ${name}, which leads to ${destinationText(to)}.`
        };
    }
    if (portal === undefined) throw new Error(`There is no portal ${name}. /mvp list shows them.`);
    switch (action) {
        case 'remove':
            return { name, portal: undefined, message: `Removed ${name}.` };
        case 'resize':
            return { name, portal: { ...portal, ...chosenBox(server, player) }, message: `Moved ${name}.` };
        case 'to': {
            if (value === undefined) throw new Error(usageOf(action));
            const to = destination(value);
            return {
                name,
                portal: { ...portal, to },
                message: `${name} leads to ${destinationText(to)}.`
            };
        }
        case 'permission': {
            if (value === undefined || value === '') throw new Error(usageOf(action));
            const { permission: _last, ...open } = portal;
            return value.toLowerCase() === 'none'
                ? { name, portal: open, message: `${name} is open to everyone.` }
                : { name, portal: { ...open, permission: value }, message: `${name} needs ${value}.` };
        }
    }
};

/** The line a command answers when it lacks what it takes. */
const usageOf = (action: Action): string => `Usage: /mvp ${action} ${ACTION_DOCS[action].usage}`.trimEnd();

/** Runs the actions that act on the world or the file, on the tick, where both can change. */
const runOnTick = (
    server: Jsprismarine,
    player: Player,
    action: Exclude<Action, 'list'>,
    name: string,
    value: string | undefined
): void => {
    if (action === 'wand') {
        if (worldEdit()?.call('wand', player.id) !== true) throw new Error('Make room in your inventory for the wand.');
        tell(player, 'Hit a block for the first corner and use the wand on one for the second.');
        return;
    }
    // Every world's portals write the same file, so it may have changed since this one read it.
    applyConfig(server, server.config.value);
    if (action === 'select') {
        const portal = portalsHere.get(name);
        if (portal === undefined) throw new Error(`There is no portal ${name} in this world.`);
        worldEdit()?.call('set', player.id, portal.dimension, portal.min, portal.max);
        tell(player, `Selected ${name}.`);
        return;
    }
    const change = changeFor(server, player, action, name, value);
    const file = configFile(rawConfig, change.name, change.portal);
    server.config.write(file);
    applyConfig(server, file);
    // Whoever made the portal may stand in it, and should not be taken along.
    standing.clear();
    tell(player, change.message);
};

/** Runs `/mvp`. */
const mvp = (origin: CustomCommandOrigin, action: string, name?: string, value?: string): CustomCommandResult => {
    const server = jsp;
    if (server === undefined) return failure(NEEDS_JSPRISMARINE);
    const source = origin.sourceEntity;
    const player = isPlayer(source) ? source : undefined;
    if (player !== undefined && !server.permissions.has(player, PERMISSION))
        return failure(`Changing the portals needs ${PERMISSION}.`);
    if (!isAction(action)) return failure(`Usage: /mvp <${Object.keys(ACTION_DOCS).join('|')}> ...`);
    if (action === 'list') return listCommand();
    if (player === undefined) return failure('Only a player can select a box or stand somewhere.');
    if (name === undefined && action !== 'wand') return failure(usageOf(action));
    system.run(() => {
        if (!player.isValid) return;
        try {
            runOnTick(server, player, action, name ?? '', value);
        } catch (error) {
            tell(player, `§c${messageOf(error)}`);
        }
    });
    return success('');
};

system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
    // Every pack has run by now, so WorldEdit has provided its selections if it is installed. A
    // portal is a box, which nobody can select without it: the config file makes them then.
    if (worldEdit() === undefined) return;
    customCommandRegistry.registerEnum('jsp:mvp_action', Object.keys(ACTION_DOCS));
    customCommandRegistry.registerCommand(
        {
            name: 'jsp:mvp',
            description: 'Creates portals between worlds, and changes where they lead and who they let through.',
            permissionLevel: CommandPermissionLevel.Any,
            mandatoryParameters: [{ name: 'jsp:mvp_action', type: CustomCommandParamType.Enum }],
            optionalParameters: [
                { name: 'name', type: CustomCommandParamType.String },
                { name: 'value', type: CustomCommandParamType.String }
            ]
        },
        mvp
    );
});

system.runInterval(() => {
    if (jsp !== undefined && portalsHere.size > 0) look(jsp);
}, LOOK_TICKS);

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
    standing.delete(playerId);
});

// Neither module is in the manifest, and both load with import(): Bedrock Dedicated Server refuses
// a pack that declares a module it does not know or imports one statically. There the imports
// reject, and the addon does nothing.
import('@jsprismarine/server').then(
    (server) => {
        if (!('config' in server) || !('levels' in server) || !('permissions' in server)) return;
        jsp = server;
        applyConfig(server, server.config.value);
        server.config.afterEvents.change.subscribe(({ value }) => applyConfig(server, value));
    },
    () => {}
);
void loadServices().then((loaded) => {
    services = loaded;
});
