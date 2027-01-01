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
import { BOUNDS_TICKS, BoundsGuard } from './bounds.ts';
import type { DestinationAction, Outcome } from './commands.ts';
import { DESTINATION_ACTIONS, DESTINATION_PERMISSION, isDestinationAction, runDestinationCommand } from './commands.ts';
import type { Config } from './config.ts';
import { DEFAULT_CONFIG, readConfig } from './config.ts';
import type { AddonDestination, Destination } from './destinations.ts';
import { readRegistration, resolveDestinations, sameTarget, visibleTo } from './destinations.ts';
import { arrangeInventory, readLayout } from './inventory.ts';
import { isRecord } from './isRecord.ts';
import type { LevelCommandState, LevelSection } from './levelCommands.ts';
import { LEVEL_COMMANDS, LEVEL_PERMISSIONS, runLevelCommand } from './levelCommands.ts';
import type { LevelSettings } from './levels.ts';
import { settingsFor } from './levels.ts';
import type { Services } from './services.ts';
import {
    HUB_SERVICE,
    HUB_SERVICE_VERSION,
    loadServices,
    SELECTION_SERVICE,
    SELECTION_SERVICE_RANGE
} from './services.ts';

/** The members of `@jsprismarine/server` the hub needs. */
type Jsprismarine = Pick<typeof import('@jsprismarine/server'), 'config' | 'levels' | 'permissions' | 'playerStore'>;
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
/** `@jsprismarine/services` once it has loaded, where the server has it. */
let services: Services | undefined;
/** What the config says about this level, until the config changes. */
let here: LevelSettings | undefined;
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
    here = undefined;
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
            if (choice === undefined || !player.isValid) return;
            // The form stayed open for a while: the player may have lost a node, the pack may now
            // refuse them, or the destination may be gone. Only what they may pick now counts.
            const current = choicesFor(server, player).find((each) => each.id === choice.id);
            if (current === undefined) tell(player, `§c${choice.name} is not open to you right now.`);
            // Nor does a destination that leads somewhere else now than when the player picked it.
            else if (!sameTarget(current.target, choice.target))
                tell(player, `§c${choice.name} changed while the selector was open. Open it again.`);
            else travel(server, player, current);
        },
        (error: unknown) =>
            console.warn(`${LOG} The selector failed: ${error instanceof Error ? error.message : String(error)}`)
    );
};

/**
 * The lore line that marks an item the hub made, so a selector the config has since renamed,
 * changed or turned off is found and taken back, and an item of the player's own never is.
 */
const SELECTOR_MARK = '§7Opens the destination selector';

/** Whether the hub made an item as a selector, under any config. */
const isHubSelector = (item: ItemStack | undefined): item is ItemStack =>
    item !== undefined && item.getLore().includes(SELECTOR_MARK);

/** Whether an item is the selector the config describes now. */
const isSelector = (item: ItemStack | undefined): boolean =>
    config.selector !== undefined &&
    isHubSelector(item) &&
    item.typeId === config.selector.item &&
    item.nameTag === config.selector.name;

/**
 * Gives a player in the lobby the selector the config describes, unless they have it, and takes
 * back any selector the hub made under an earlier config.
 */
const giveSelector = (player: Player): void => {
    const selector = config.selector;
    const container = player.getComponent('minecraft:inventory')?.container;
    if (container === undefined) return;
    let held = false;
    for (let slot = 0; slot < container.size; slot++) {
        const item = container.getItem(slot);
        if (!isHubSelector(item)) continue;
        if (isSelector(item) && !held) held = true;
        else container.setItem(slot, undefined);
    }
    if (selector === undefined || held) {
        waitingForRoom.delete(player.id);
        return;
    }
    let item: ItemStack;
    try {
        item = new ItemStack(selector.item, 1);
    } catch {
        // The file's item id is spelled right but names no item the server has.
        report(`\`selector.item\` names ${selector.item}, which is not an item, so the lobby gives no selector`);
        return;
    }
    item.nameTag = selector.name;
    item.setLore([SELECTOR_MARK]);
    item.lockMode = ItemLockMode.inventory;
    item.keepOnDeath = true;
    if (container.getItem(selector.slot) === undefined) container.setItem(selector.slot, item);
    else if (container.addItem(item) !== undefined) {
        // A full inventory: nothing of the player's is moved, and the selector waits for room.
        if (!waitingForRoom.has(player.id)) tell(player, 'Make room in your inventory for the destination selector.');
        waitingForRoom.add(player.id);
        return;
    }
    waitingForRoom.delete(player.id);
};

/** The players in the lobby whose inventory was full when the selector was due, by entity id. */
const waitingForRoom = new Set<string>();

/** How often, in ticks, the hub tries again to give the selector to a player who had no room. */
const ROOM_RETRY_TICKS = 40;

/** Brings every player in the lobby's selector in line with the config, after the config changed. */
const refreshSelectors = (server: Jsprismarine): void => {
    if (!isLobby(server)) {
        // A level the config no longer makes the lobby gives no selector, even to a player who was
        // waiting for room in it.
        waitingForRoom.clear();
        return;
    }
    for (const player of world.getAllPlayers()) giveSelector(player);
};

/** Whether this level is the lobby, as the config names it now. */
const isLobby = (server: Jsprismarine): boolean => lobbyLevel(server)?.id === server.levels.current.id;

/** What the config says about this level. */
const settingsHere = (server: Jsprismarine): LevelSettings =>
    (here ??= settingsFor(config.levels, server.levels.current, isLobby(server)));

/** The player store key that holds the level a player was last seen in, by UUID. */
const LAST_LEVEL_KEY = 'level';

/**
 * The level a player was in before this one, and what it shares with this one, or undefined for a
 * player who was last seen here. Every arrival is remembered, so a level that starts to clear on
 * leaving knows the players already in it.
 *
 * A login can come from another level too, when the one they logged out in is closed. They then
 * hold what they held here when they left, so that level is not named and shares nothing.
 */
const cameFrom = (
    server: Jsprismarine,
    player: Player
): { readonly level?: LevelInfo; readonly shared: readonly string[] } | undefined => {
    const { playerStore, levels } = server;
    const current = levels.current.id;
    const last = playerStore.get(player, LAST_LEVEL_KEY);
    if (last !== current) playerStore.set(player, LAST_LEVEL_KEY, current);
    if (last === undefined || last === current) return undefined;
    if (levels.arrivalOf(player).cause !== 'transfer') return { shared: [] };
    const level = levels.list().find(({ id }) => id === last);
    return level === undefined ? undefined : { level, shared: levels.sharedParts(level.id, current) };
};

/** Gives an arriving player this level's items, and empties what they should not bring or keep. */
const arrangeArrival = (server: Jsprismarine, player: Player): void => {
    const from = cameFrom(server, player);
    arrangeInventory(
        player,
        {
            here: settingsHere(server).inventory,
            from:
                from?.level === undefined
                    ? undefined
                    : settingsFor(config.levels, from.level, lobbyLevel(server)?.id === from.level.id).inventory,
            moved: from !== undefined,
            shared: from?.shared ?? []
        },
        report
    );
};

/** Gives a player who died here this level's items again, and clears nothing. */
const arrangeRespawn = (server: Jsprismarine, player: Player): void => {
    const { inventory } = settingsHere(server);
    if (inventory === undefined) return;
    arrangeInventory(
        player,
        { here: { ...inventory, clearOnArrival: false }, from: undefined, moved: false, shared: [] },
        report
    );
};

const success = (message: string): CustomCommandResult => ({ status: CustomCommandStatus.Success, message });
const failure = (message: string): CustomCommandResult => ({ status: CustomCommandStatus.Failure, message });

/** Tells whoever ran a command how it went once it finished: a player in chat, the console in the log. */
const answer = (player: Player | undefined, message: string): void => {
    if (player === undefined) console.warn(`${LOG} ${message}`);
    else tell(player, message);
};

/**
 * Runs a command that changes the config file, on the next tick, since a command's callback cannot
 * change the world. It runs against the file as it is then: every level's hub writes the same file,
 * and an editor may have saved it since this level last read it. The caller hears the outcome once
 * the file is written, or that it could not be.
 */
const changeFile = (server: Jsprismarine, player: Player | undefined, run: () => Outcome): CustomCommandResult => {
    system.run(() => {
        // Every level's scripts run on the world thread, one task at a time, so nothing writes the
        // file between this read and the write below.
        applyConfig(server.config.value);
        const outcome = run();
        if (!outcome.ok || outcome.file === undefined) {
            answer(player, outcome.ok ? outcome.message : `§c${outcome.message}`);
            return;
        }
        try {
            server.config.write(outcome.file);
        } catch (error) {
            answer(
                player,
                `§caddons/hub.config.json could not be written, so nothing changed: ${error instanceof Error ? error.message : String(error)}`
            );
            return;
        }
        applyConfig(outcome.file);
        refreshSelectors(server);
        answer(player, outcome.message);
    });
    return success('');
};

/**
 * `/hub destination <action> ...`: changes the config file's destinations, for a caller allowed
 * to. `list` answers at once.
 */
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
    if (action === 'list') {
        const listed = runDestinationCommand(
            { config, raw: rawConfig, destinations: destinations(server) },
            action,
            first,
            second,
            third
        );
        return listed.ok ? success(listed.message) : failure(listed.message);
    }
    return changeFile(server, player, () =>
        runDestinationCommand(
            { config, raw: rawConfig, destinations: destinations(server) },
            action,
            first,
            second,
            third
        )
    );
};

/** WorldEdit's selections, or undefined where no pack provides them. */
const worldEdit = (): ReturnType<Services['get']> | undefined => {
    try {
        return services?.get(SELECTION_SERVICE, SELECTION_SERVICE_RANGE);
    } catch {
        return undefined;
    }
};

/** The box a player selected with WorldEdit, or why there is none. */
const selectionOf = (player: Player | undefined): ReturnType<LevelCommandState['selection']> => {
    if (player === undefined) return { problem: 'Only a player can select an area.' };
    const selected: unknown = worldEdit()?.call('get', player.id);
    if (!isRecord(selected)) return { problem: 'Select the area with WorldEdit first.' };
    const { dimension, min, max } = selected;
    const corner = (value: unknown) => {
        if (!isRecord(value)) return undefined;
        const { x, y, z } = value;
        return typeof x === 'number' && typeof y === 'number' && typeof z === 'number' ? { x, y, z } : undefined;
    };
    const [low, high] = [corner(min), corner(max)];
    return typeof dimension !== 'string' || low === undefined || high === undefined
        ? { problem: 'WorldEdit answered with something that is not a box.' }
        : { dimension, min: low, max: high };
};

/** `/hub bounds` and `/hub inventory`: changes the settings of this level, for a caller allowed to. */
const levelCommand = (
    server: Jsprismarine,
    player: Player | undefined,
    section: LevelSection,
    action: string | undefined,
    value: string | undefined
): CustomCommandResult => {
    const permission = LEVEL_PERMISSIONS[section];
    if (player !== undefined && !server.permissions.has(player, permission))
        return failure(`Changing the ${section} of a level needs ${permission}.`);
    return changeFile(server, player, () =>
        runLevelCommand(
            section,
            {
                config,
                raw: rawConfig,
                level: server.levels.current,
                isLobby: isLobby(server),
                settings: settingsHere(server),
                selection: () => selectionOf(player),
                layout: () => (player === undefined ? undefined : readLayout(player, isHubSelector))
            },
            action,
            value
        )
    );
};

/** The sections `/hub` has on this server. */
const offered = new Set<string>(Object.keys(LEVEL_COMMANDS));

/** Whether a word names a section of a level's settings that `/hub` has here. */
const isLevelSection = (value: string): value is LevelSection => offered.has(value);

/** Runs `/hub`: the selector for a player, or with a section, the changes to the config file. */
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
    if (isLevelSection(section)) return levelCommand(server, player, section, action, first);
    if (section !== 'destination') return failure(`Usage: /hub <${['destination', ...offered].join('|')}> ...`);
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
    services = await loadServices();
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
    const level = server.levels.current;
    const lobby = lobbyLevel(server);
    const firstTimeInEntry = level.entry && player.getDynamicProperty(SEEN_PROPERTY) !== true;
    if (level.entry) player.setDynamicProperty(SEEN_PROPERTY, true);
    const inLobby = lobby !== undefined && lobby.id === level.id;
    arrangeArrival(server, player);
    if (inLobby) giveSelector(player);
    if (lobby === undefined) return;
    const toLobby = sendsToLobby({
        inLobby,
        inEntry: level.entry,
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
    // Every pack has run by now, so WorldEdit has provided its selections if it is installed. Bounds
    // are an area, which nobody can select without it: the config file is where they are set then.
    if (worldEdit() === undefined) offered.delete('bounds');
    const sections = [...offered].filter(isLevelSection);
    customCommandRegistry.registerEnum('jsp:hub_section', ['destination', ...sections]);
    customCommandRegistry.registerEnum('jsp:hub_action', [
        ...new Set([...DESTINATION_ACTIONS, ...sections.flatMap((section) => Object.keys(LEVEL_COMMANDS[section]))])
    ]);
    customCommandRegistry.registerCommand(
        {
            name: 'jsp:hub',
            description:
                'Opens the destination selector. Operators also change the destinations, and the inventory and bounds of a level.',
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
    if (jsp === undefined) return;
    if (initialSpawn) arrive(jsp, player);
    else arrangeRespawn(jsp, player);
});

const guard = new BoundsGuard({
    toSpawn: async (player) => {
        const server = jsp;
        if (server === undefined) return false;
        try {
            return await server.levels.transfer(player, server.levels.current.id, { toSpawn: true });
        } catch (error) {
            report(`a player could not be brought back: ${error instanceof Error ? error.message : String(error)}`);
            return false;
        }
    },
    report
});
system.runInterval(() => {
    if (jsp === undefined) return;
    const { bounds } = settingsHere(jsp);
    if (bounds !== undefined) guard.check(world.getAllPlayers(), bounds);
}, BOUNDS_TICKS);

system.runInterval(() => {
    // The lobby can change without the config, as when the level it names is attached.
    here = undefined;
    const server = jsp;
    if (waitingForRoom.size === 0 || server === undefined) return;
    if (!isLobby(server)) {
        waitingForRoom.clear();
        return;
    }
    for (const player of world.getAllPlayers()) if (waitingForRoom.has(player.id)) giveSelector(player);
}, ROOM_RETRY_TICKS);

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
    waitingForRoom.delete(playerId);
});

world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
    if (jsp !== undefined && isSelector(itemStack)) openSelector(jsp, source);
});

// Neither JSPrismarine module is in the manifest, and both load with import(): Bedrock Dedicated
// Server refuses a pack that declares a module it does not know or imports one statically. There
// the import rejects, and `/hub` says what it needs.
const loaded = import('@jsprismarine/server').then(
    (server): Jsprismarine | undefined => {
        if (!('config' in server) || !('levels' in server) || !('permissions' in server) || !('playerStore' in server))
            return undefined;
        jsp = server;
        applyConfig(server.config.value);
        // The file as it is now, not the event's value: a delayed event can arrive after a command
        // wrote a newer file, and its value would put the older one back.
        server.config.afterEvents.change.subscribe(() => {
            applyConfig(server.config.value);
            refreshSelectors(server);
        });
        void provideService(server);
        return server;
    },
    () => undefined
);

world.afterEvents.worldLoad.subscribe(() => {
    void loaded.then((server) => {
        if (server === undefined) return;
        // The players here before the scripts started, as after a reload or the hub's install.
        for (const player of world.getAllPlayers()) cameFrom(server, player);
        refreshSelectors(server);
    });
});
