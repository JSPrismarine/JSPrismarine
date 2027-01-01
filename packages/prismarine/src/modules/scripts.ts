import type { Module } from '@jsprismarine/kernel';
import PrimitiveShapesPacket from '@jsprismarine/protocol/bedrock/packet/PrimitiveShapesPacket';

import type { ScriptComponentSink } from '@jsprismarine/script-host/host/world';

import { customDimensionData } from '../editions/bedrock/customDimensionData';
import ScriptErrorEvent from '../events/other/ScriptErrorEvent';
import type Server from '../Server';
import type { Level } from '../world/Level';
import { dataDrivenScreensOf } from '../scripting/DataDrivenScreens';
import { primitiveShapes } from '../scripting/debugShapes';
import { levelScriptAccess } from '../scripting/levelScriptAccess';
import { levelEntitySystems } from '../scripting/entities/levelEntitySystems';
import { levelWorldSystem } from '../scripting/worldsystem/levelWorldSystem';
import { levelPlayerActions } from '../scripting/scriptPlayerActions';
import { levelEntityEvents } from '../scripting/scriptEntityEvents';
import { levelWorldEvents } from '../scripting/events/worldEvents';
import { levelActors } from '../scripting/levelActors';
import { levelSimulatedPlayers } from '../scripting/levelSimulatedPlayers';
import { AddonConfigFiles } from '../scripting/addonConfig';
import { scriptAdminServer } from '../scripting/adminServer';
import { scriptServerMembers } from '../scripting/serverMembers';
import { LevelScripts } from '../scripting/LevelScripts';
import { scriptRandomSeed } from '../scripting/scriptRandomSeed';
import { withCwd } from '../utils/cwd';
import { contentToken, playerStoreToken, worldsToken } from './tokens';
import { OVERWORLD_STEM_ID } from '@jsprismarine/worldgen';

/**
 * BDS's `config/` folder for the server's scripts: in the server directory, which `JSP_DIR`
 * names, beside `config.json`.
 */
export const scriptConfigDirectory = (): string => withCwd('config');

/**
 * Runs the behavior pack scripts of every level the server loads, the ones it loads at startup and
 * each one attached later, each level in a runtime of its own ([ADR 0020](../../../../docs/adr/0020-scripts-run-in-quickjs-on-the-world-thread.md)):
 * the world packs `content-world-packs` names and the installed addons, those that have a script
 * module, with BDS's `config/` folder beside the server. The content build is the server's, so
 * every level loads the same packs.
 *
 * It starts once the worlds have loaded, so the version 2 packs' early execution and the
 * version 1 packs run back to back before the first tick that flushes them, in the order BDS
 * runs them around a world load. `script-debugger-auto-attach` attaches the VS Code debugger to
 * the default level's runtime just before that, unless the server replays a session. Stopping it
 * sends the scripts `system.beforeEvents.shutdown`.
 *
 * @param server - The server whose levels run the scripts.
 * @returns The module to register on the kernel.
 */
export const scriptsModule = (server: Server): Module => {
    /** The levels whose scripts this module started, which it stops. */
    const started = new Set<Level>();
    /** Takes the module off the level lifecycle events. */
    let unsubscribe: (() => void) | undefined;
    /** Starts a level's scripts, from the server's current pack list. */
    const startFor = async (level: Level): Promise<void> => {
        const worlds = server.getWorldManager();
        started.add(level);
        await server.getScriptSlot(level).start(server.getWorldPackDirectories(), (directories) =>
            startLevelScripts(server, level, directories, {
                // One debugger, on one port, so it attaches to the default level's runtime.
                autoAttach: level === worlds.getEntryLevel()
            })
        );
    };
    const stopFor = (level: Level): void => {
        if (!started.delete(level)) return;
        server.getScriptSlot(level).stop();
    };
    return {
        id: 'prismarine:scripts',
        // The player store stops after the scripts, so it saves what they wrote as they stopped.
        dependencies: [contentToken, worldsToken, playerStoreToken],
        register: () => {},
        start: async () => {
            // One after another, in load order: each level's early execution and first run happen
            // before the next level's, as each Bedrock world's would on its own server.
            for (const level of server.getWorldManager().getLevels()) await startFor(level);
            // A level attached later starts its scripts as it attaches, and a detaching one stops
            // them before its players move out.
            const events = server.getKernel().events;
            const stops = [
                events.on('levelAttached', (event) => startFor(event.getLevel())),
                events.on('levelDetaching', (event) => stopFor(event.getLevel()))
            ];
            unsubscribe = () => {
                for (const stop of stops) stop();
            };
        },
        stop: () => {
            unsubscribe?.();
            unsubscribe = undefined;
            for (const level of [...started]) stopFor(level);
        }
    };
};

/**
 * Loads and starts a level's scripts from a list of behavior pack folders. The
 * `prismarine:scripts` module runs it at startup through the level's script slot, and a reload
 * whose pack list changed runs it again in place of the scripts it closed.
 *
 * @param level - The level whose runtime runs the scripts.
 * @param packDirectories - The world's behavior packs; those with a script module run.
 * @param options - `autoAttach` attaches the debugger as `script-debugger-auto-attach` asks
 *   before the scripts start, which BDS does once, at level load.
 * @returns The running scripts, or undefined when no pack has a script module.
 */
export const startLevelScripts = async (
    server: Server,
    level: Level,
    packDirectories: readonly string[],
    options: { readonly autoAttach: boolean }
): Promise<LevelScripts | undefined> => {
    // The runtime flushes in the tick of its level's Overworld, so a level without one runs none.
    const overworld = level.loadedWorld(OVERWORLD_STEM_ID);
    if (overworld === undefined) {
        server
            .getLogger()
            .warn(`Level ${level.name} has no Overworld loaded, so its behavior pack scripts do not run.`);
        return undefined;
    }
    const actors = levelActors(server, level);
    /** The wire's id of one of the level's dimensions, by its Bedrock name. */
    const dimensionId = (name: string): number | undefined =>
        [...level.getStems().keys()]
            .map((stem) => level.dimensionTypeOf(stem))
            .find((type) => type.bedrockName === name)?.bedrockId;
    const scripts = await LevelScripts.load({
        packDirectories,
        configDirectory: scriptConfigDirectory(),
        sources: {
            dimensions: () =>
                [...level.getStems().keys()].map((dimension) => level.dimensionTypeOf(dimension).bedrockName),
            registerCustomDimension: (typeId) => level.registerScriptDimension(typeId),
            settleCustomDimensions: (registered) => settleScriptDimensions(server, level, registered),
            players: () =>
                server
                    .getSessionManager()
                    .getSessions()
                    .filter((session) => session.getWorld().getLevel() === level)
                    .map((session) => ({
                        id: String(session.getRuntimeId()),
                        name: session.identity.name,
                        // The session joins before `World.addPlayer` puts its entity in the store.
                        spawned: actors.actorOf(String(session.getRuntimeId())) !== undefined,
                        sendMessage: (message) =>
                            void session
                                .sendMessage(
                                    typeof message === 'string'
                                        ? { message, kind: 'packLine' }
                                        : { message: JSON.stringify(message), kind: 'rawText' }
                                )
                                .catch((error: unknown) => server.getLogger().error(error)),
                        sendText: (text) => session.released(session.sendText(text)),
                        // Each edition's presenter shows the form its own way: Java's as a dialog.
                        showForm: (formId, json) => session.released(session.presenter.showForm(formId, json)),
                        closeForms: () => session.released(session.presenter.closeForms()),
                        screens: dataDrivenScreensOf(session),
                        drawDebugShapes: (changes) =>
                            session.released(
                                session.send(
                                    new PrimitiveShapesPacket({ shapes: primitiveShapes(changes, dimensionId) })
                                )
                            ),
                        transfer: (target) => {
                            // A NetherNet transfer's packet is not captured yet, so only an address moves the player.
                            if (!('hostname' in target)) return;
                            session.released(session.presenter.transfer(target.hostname, target.port));
                        }
                    })),
            weather: level.getWeather(),
            chat: server.getChatManager(),
            clock: () => server.getAdmittedClock(),
            jobSlice: () => server.getAdmittedJobSlice(),
            http: server.getScriptHttp(),
            entitySystems: levelEntitySystems(server, level),
            access: {
                ...levelScriptAccess(server, level),
                simulatedPlayers: levelSimulatedPlayers(server, level),
                worldSystem: levelWorldSystem(server, level)
            },
            onPlayerLeaving: (listener) =>
                server
                    .getKernel()
                    .events.on('playerDespawn', (event) => listener(String(event.getSession().runtimeId))),
            commands: (commands) => {
                // A command's dimension names its level only outside the default level.
                const name = level === server.getWorldManager().getEntryLevel() ? undefined : level.name;
                server.getCommandManager().setScriptCommands(commands, name);
                return () => server.getCommandManager().setScriptCommands(undefined, name);
            },
            components: (sink) => bindScriptComponents(server, level, sink),
            entityEvents: levelEntityEvents(server, level),
            playerActions: levelPlayerActions(server, level),
            worldEvents: levelWorldEvents(server, level)
        },
        members: scriptServerMembers(server, level),
        admin: scriptAdminServer(server),
        addonConfig: new AddonConfigFiles({ log: { warn: (message) => server.getLogger().warn(message) } }),
        maxPlayers: server.getConfig().getMaxPlayers(),
        randomSeed: scriptRandomSeed(
            level.getScriptRandomSeed() ?? server.getConfig().getScriptRandomSeed(),
            overworld.getSeed(),
            // Read at each draw, so a source a test or a replay put in place is the one drawn from.
            () => server.getRandom()()
        ),
        watchdog: server.getConfig().getScriptWatchdog(),
        experiments: level.getExperiments(),
        log: {
            info: (message) => server.getLogger().info(message),
            warn: (message) => server.getLogger().warn(message),
            verbose: (message) => server.getLogger().verbose(message),
            error: (message) => {
                server.getLogger().error(message);
                server.getKernel().events.post('scriptError', new ScriptErrorEvent(level, message));
            }
        },
        onShutdown: () => void server.shutdown(),
        debugger: { settings: server.getConfig().getScriptDebugger(), replay: server.isReplay() }
    });
    if (scripts === undefined) return undefined;
    // BDS attaches the debugger at level load, before any script runs, so a breakpoint on a
    // pack's first line stops it.
    if (options.autoAttach) await scripts.debugger.autoAttach();
    scripts.start(overworld);
    return scripts;
};

/**
 * Ends one run's registrations of custom dimensions, the first run's or a reload's. The players
 * already in the level hear of the dimensions the run added, since a client learns a level's
 * custom dimensions as it joins, and the console says which dimensions the run dropped, or kept
 * because players are in them.
 */
const settleScriptDimensions = (server: Server, level: Level, registered: readonly string[]): void => {
    const { added, removed, kept } = level.settleScriptDimensions(registered);
    const logger = server.getLogger();
    for (const typeId of removed)
        logger.info(`Removed the ${typeId} dimension of level ${level.name}: no script registered it.`);
    for (const typeId of kept) {
        logger.warn(
            `No script registered the ${typeId} dimension of level ${level.name}, but players are in it, so it stays until a reload while it is empty.`
        );
    }
    if (added.length === 0) return;
    const packet = customDimensionData(level);
    if (packet === undefined) return;
    for (const session of server.getSessionManager().getSessions()) {
        if (session.getWorld().getLevel() === level) session.released(session.send(packet));
    }
};

/**
 * Sends the custom component hooks of a level's blocks and items to the scripts' sink: the ones
 * the content's adapter behavior raises, and `onPlace` and `onBreak` from every block write of
 * the level's worlds. A block with `minecraft:tick` ticks through the server's scheduled ticks.
 * @returns A function that stops it.
 */
const bindScriptComponents = (server: Server, level: Level, sink: ScriptComponentSink): (() => void) => {
    const content = server.getContent();
    const bridge = content.scriptComponents;
    if (bridge === undefined) return () => {};
    const actors = levelActors(server, level);
    const stops: (() => void)[] = [
        bridge.bind(sink, {
            name: level.name,
            isDefault: level === server.getWorldManager().getEntryLevel(),
            ownsEntity: (runtimeId) => actors.actorOf(runtimeId) !== undefined,
            scheduler: (block, min, max) => {
                const actions = content.world.blockWorld.at(block.dimension, level.name);
                const spread = max > min ? (actions.randomInt?.(max - min + 1) ?? 0) : 0;
                actions.scheduleTick(block, min + spread);
            }
        })
    ];
    // Every world, including a Nether or End the level builds on its first visit, after this.
    stops.push(
        level.eachWorld((world) =>
            stops.push(world.onBlockWritten(bridge.blockWrites(world.getDimension().name, level.name)))
        )
    );
    return () => {
        for (const stop of stops) stop();
    };
};
