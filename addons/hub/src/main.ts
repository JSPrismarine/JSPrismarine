import type { CustomCommandOrigin, CustomCommandResult, Entity, Player } from '@minecraft/server';
import {
    CommandPermissionLevel,
    CustomCommandParamType,
    CustomCommandStatus,
    ItemLockMode,
    ItemStack,
    system,
    world
} from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';

import { SEEN_PROPERTY, sendsToLobby } from './arrival.ts';
import type { DestinationAction } from './commands.ts';
import { DESTINATION_ACTIONS, DESTINATION_PERMISSION, isDestinationAction, runDestinationCommand } from './commands.ts';
import type { Config } from './config.ts';
import { DEFAULT_CONFIG, readConfig } from './config.ts';
import type { AddonDestination, Destination } from './destinations.ts';
import { readRegistration, resolveDestinations, visibleTo } from './destinations.ts';
import { HUB_SERVICE, HUB_SERVICE_VERSION, loadServices } from './services.ts';

/** The members of `@jsprismarine/server` the hub needs. */
type Jsprismarine = Pick<typeof import('@jsprismarine/server'), 'config' | 'levels' | 'permissions'>;
type LevelInfo = import('@jsprismarine/server').LevelInfo;

const LOG = '[Hub]';
/** What the hub answers where the server has no levels to move between. */
const NEEDS_JSPRISMARINE = 'The hub moves players between the levels of a JSPrismarine server.';
/** The selector's title. */
const SELECTOR_TITLE = 'Destinations';

/** `@jsprismarine/server` once it has loaded. Undefined before then and on Bedrock Dedicated Server. */
let jsp: Jsprismarine | undefined;
/** The config file as last read, and its raw value for writes that keep the owner's other keys. */
let config: Config = DEFAULT_CONFIG;
let rawConfig: unknown;
/** The problems the content log has reported, so each is reported once until it is fixed. */
let reported = new Set<string>();
/** The destinations other packs registered, by id, in the order they registered. */
const registered = new Map<string, AddonDestination>();

/** Whether an entity is a player. */
const isPlayer = (entity: Entity | undefined): entity is Player => entity?.typeId === 'minecraft:player';

/** Whether a level is the one a name or UUID names. */
const names = (level: LevelInfo, name: string): boolean =>
    level.id === name.toLowerCase() || level.name.toLowerCase() === name.toLowerCase();

/** The attached level a name or UUID names. */
const attachedLevel = (server: Jsprismarine, name: string): LevelInfo | undefined =>
    server.levels.list().find((level) => level.attached && names(level, name));

/** The lobby: the level the config names when it is attached, or the one players join. */
const lobbyLevel = (server: Jsprismarine): LevelInfo | undefined => {
    if (config.lobby !== undefined) {
        const named = attachedLevel(server, config.lobby);
        if (named !== undefined) return named;
        report(
            `\`lobby\` names ${config.lobby}, which is not an attached level, so the level players join is the lobby`
        );
    }
    return server.levels.list().find((level) => level.entry);
};

/** Reports a problem in the content log once, until the file changes. */
const report = (problem: string): void => {
    if (reported.has(problem)) return;
    reported.add(problem);
    console.warn(`${LOG} addons/hub.config.json: ${problem}.`);
};

/** Takes the config file's value in and reports what it left out. */
const applyConfig = (value: unknown): void => {
    rawConfig = value;
    config = readConfig(value, config);
    reported = new Set();
    for (const problem of config.problems) report(problem);
};

/** Every destination, from every source. */
const destinations = (server: Jsprismarine): readonly Destination[] =>
    resolveDestinations(config, lobbyLevel(server)?.id ?? '', registered.values());

/** Tells a player something, if they are still here. */
const tell = (player: Player, message: string): void => {
    if (player.isValid) player.sendMessage(message);
};

/** Moves a player to a destination, and tells them if it did not work. */
const travel = (server: Jsprismarine, player: Player, destination: Destination): void => {
    const { target } = destination;
    if ('travel' in target) {
        try {
            target.travel(player.id);
        } catch (error) {
            tell(player, `§c${destination.name} is not available right now.`);
            console.warn(
                `${LOG} ${destination.id}'s travel failed: ${error instanceof Error ? error.message : String(error)}`
            );
        }
        return;
    }
    const level = attachedLevel(server, target.level);
    if (level === undefined) {
        tell(player, `§c${destination.name} is not open right now.`);
        return;
    }
    server.levels.transfer(player, level.id, { toSpawn: target.toSpawn }).then(
        (landed) => {
            if (!landed) tell(player, `§cYou could not be moved to ${destination.name}.`);
        },
        (error: unknown) => tell(player, `§c${error instanceof Error ? error.message : String(error)}`)
    );
};

/** The destinations a player may pick here. */
const choicesFor = (server: Jsprismarine, player: Player): readonly Destination[] => {
    const here = server.levels.current;
    return visibleTo(destinations(server), {
        id: player.id,
        has: (node) => server.permissions.has(player, node),
        isHere: (level) => names(here, level)
    });
};

/** Opens the selector for a player, and moves them where they pick. */
const openSelector = (server: Jsprismarine, player: Player): void => {
    const choices = choicesFor(server, player);
    if (choices.length === 0) {
        tell(player, 'There is nowhere to go from here yet.');
        return;
    }
    const form = new ActionFormData().title(SELECTOR_TITLE).body('Where to?');
    for (const choice of choices) {
        const text = choice.description === undefined ? choice.name : `${choice.name}\n§7${choice.description}`;
        form.button(text, choice.icon);
    }
    form.show(player).then(
        (response) => {
            if (response.canceled || response.selection === undefined) return;
            const choice = choices[response.selection];
            if (choice !== undefined && player.isValid) travel(server, player, choice);
        },
        (error: unknown) =>
            console.warn(`${LOG} The selector failed: ${error instanceof Error ? error.message : String(error)}`)
    );
};

/** Whether an item is the selector item. */
const isSelector = (item: ItemStack | undefined): boolean =>
    config.selector !== undefined && item?.typeId === config.selector.item && item.nameTag === config.selector.name;

/** Gives a player the selector item, unless they have it. */
const giveSelector = (player: Player): void => {
    const selector = config.selector;
    const container = player.getComponent('minecraft:inventory')?.container;
    if (selector === undefined || container === undefined) return;
    for (let slot = 0; slot < container.size; slot++) if (isSelector(container.getItem(slot))) return;
    const item = new ItemStack(selector.item, 1);
    item.nameTag = selector.name;
    item.lockMode = ItemLockMode.inventory;
    item.keepOnDeath = true;
    if (container.getItem(selector.slot) === undefined) container.setItem(selector.slot, item);
    else container.addItem(item);
};

const success = (message: string): CustomCommandResult => ({ status: CustomCommandStatus.Success, message });
const failure = (message: string): CustomCommandResult => ({ status: CustomCommandStatus.Failure, message });

/** `/hub destination <action> ...`: changes the config file's destinations, for a caller allowed to. */
const destinationCommand = (
    server: Jsprismarine,
    player: Player | undefined,
    action: DestinationAction,
    first: string | undefined,
    second: string | undefined,
    third: string | undefined
): CustomCommandResult => {
    if (player !== undefined && !server.permissions.has(player, DESTINATION_PERMISSION))
        return failure(`Changing the destinations needs ${DESTINATION_PERMISSION}.`);
    const outcome = runDestinationCommand(
        { config, raw: rawConfig, destinations: destinations(server) },
        action,
        first,
        second,
        third
    );
    if (!outcome.ok) return failure(outcome.message);
    const file = outcome.file;
    if (file !== undefined) {
        // A command's callback cannot change the world, so the write waits for the tick. The hub
        // takes the file in at once rather than waiting for the watch to report it.
        system.run(() => {
            server.config.write(file);
            applyConfig(file);
        });
    }
    return success(outcome.message);
};

/** Runs `/hub`: the selector for a player, or with `destination`, the changes to the destinations. */
const hub = (
    origin: CustomCommandOrigin,
    section?: string,
    action?: string,
    first?: string,
    second?: string,
    third?: string
): CustomCommandResult => {
    const server = jsp;
    if (server === undefined) return failure(NEEDS_JSPRISMARINE);
    const source = origin.sourceEntity;
    const player = isPlayer(source) ? source : undefined;
    if (section === undefined) {
        if (player === undefined) return failure('Only a player can open the selector.');
        // A command's callback cannot show a form, so it opens on the tick.
        system.run(() => openSelector(server, player));
        return success('');
    }
    if (!isDestinationAction(action)) return failure(`Usage: /hub destination <${DESTINATION_ACTIONS.join('|')}> ...`);
    return destinationCommand(server, player, action, first, second, third);
};

/** Registers a pack's destination, or throws why it cannot, which the caller sees. */
const register = (definition: unknown, travelCallback?: unknown, canVisit?: unknown): void => {
    const read = readRegistration(definition, travelCallback, canVisit);
    if (!('ok' in read)) throw new TypeError(read.problem);
    registered.set(read.destination.id, read.destination);
};

/** Each destination as plain data, for a pack that lists them. */
const listed = (server: Jsprismarine): readonly Record<string, unknown>[] =>
    destinations(server).map(({ id, source, name, description, icon, order, hidden, overridden }) => ({
        id,
        source,
        name,
        ...(description === undefined ? {} : { description }),
        ...(icon === undefined ? {} : { icon }),
        order,
        hidden,
        overridden
    }));

/** Provides {@link HUB_SERVICE} where the server has a service registry. */
const provideService = async (server: Jsprismarine): Promise<void> => {
    const services = await loadServices();
    services?.provide(HUB_SERVICE, {
        version: HUB_SERVICE_VERSION,
        methods: {
            register,
            unregister: (id) => typeof id === 'string' && registered.delete(id),
            list: () => listed(server),
            open: (playerId) => {
                const player = world.getAllPlayers().find((each) => each.id === playerId);
                if (player === undefined) return false;
                openSelector(server, player);
                return true;
            }
        }
    });
};

/** What the hub does when a player appears in this level, by logging in or arriving from another. */
const arrive = (server: Jsprismarine, player: Player): void => {
    const here = server.levels.current;
    const lobby = lobbyLevel(server);
    const firstTimeInEntry = here.entry && player.getDynamicProperty(SEEN_PROPERTY) !== true;
    if (here.entry) player.setDynamicProperty(SEEN_PROPERTY, true);
    const inLobby = lobby !== undefined && lobby.id === here.id;
    if (inLobby) giveSelector(player);
    if (lobby === undefined) return;
    const toLobby = sendsToLobby({
        inLobby,
        inEntry: here.entry,
        firstTimeInEntry,
        cause: server.levels.arrivalOf(player).cause,
        alwaysStartInLobby: config.alwaysStartInLobby
    });
    if (!toLobby) return;
    server.levels.transfer(player, lobby.id, { toSpawn: true }).then(
        (landed) => {
            if (!landed) console.warn(`${LOG} ${player.name} could not be moved to the lobby, ${lobby.name}.`);
        },
        (error: unknown) => console.warn(`${LOG} ${error instanceof Error ? error.message : String(error)}`)
    );
};

system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
    customCommandRegistry.registerEnum('jsp:hub_section', ['destination']);
    customCommandRegistry.registerEnum('jsp:hub_action', [...DESTINATION_ACTIONS]);
    customCommandRegistry.registerCommand(
        {
            name: 'jsp:hub',
            description: 'Opens the destination selector. Operators also change the destinations.',
            permissionLevel: CommandPermissionLevel.Any,
            optionalParameters: [
                { name: 'jsp:hub_section', type: CustomCommandParamType.Enum },
                { name: 'jsp:hub_action', type: CustomCommandParamType.Enum },
                { name: 'id', type: CustomCommandParamType.String },
                { name: 'field', type: CustomCommandParamType.String },
                { name: 'value', type: CustomCommandParamType.String }
            ]
        },
        hub
    );
});

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
    if (jsp !== undefined && initialSpawn) arrive(jsp, player);
});

world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
    if (jsp !== undefined && isSelector(itemStack)) openSelector(jsp, source);
});

/** Gives the selector to the players who were in the lobby before the scripts started, as after a reload. */
const adoptPlayers = (server: Jsprismarine): void => {
    if (lobbyLevel(server)?.id !== server.levels.current.id) return;
    for (const player of world.getAllPlayers()) giveSelector(player);
};

// Neither JSPrismarine module is in the manifest, and both load with import(): Bedrock Dedicated
// Server refuses a pack that declares a module it does not know or imports one statically. There
// the import rejects, and `/hub` says what it needs.
const loaded = import('@jsprismarine/server').then(
    (server): Jsprismarine | undefined => {
        if (!('config' in server) || !('levels' in server) || !('permissions' in server)) return undefined;
        jsp = server;
        applyConfig(server.config.value);
        server.config.afterEvents.change.subscribe(({ value }) => applyConfig(value));
        void provideService(server);
        return server;
    },
    () => undefined
);

world.afterEvents.worldLoad.subscribe(() => {
    void loaded.then((server) => {
        if (server !== undefined) adoptPlayers(server);
    });
});
