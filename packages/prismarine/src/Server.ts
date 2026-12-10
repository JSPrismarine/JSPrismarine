import { randomInt as cryptoRandomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { defaultProtocolVersion, javaBedrockPair, javaServerCacheFolder } from '@jsprismarine/bedrock-data/sources';
import type { EventListener } from '@jsprismarine/kernel';
import { Kernel } from '@jsprismarine/kernel';
import { DisconnectReason } from '@jsprismarine/minecraft';
import type { JavaProtocol } from '@jsprismarine/protocol/java/versions/javaRelease';
import type { RakNetListenerLike } from '@jsprismarine/raknet';
import Console from './Console';
import { ConsoleSender } from './command/ConsoleSender';
import { registerContentBlockSchemas } from './block/state/BlockStateSchema';
import SessionManager from './SessionManager';
import { ShutdownLifecycle } from './ShutdownLifecycle';
import type AllowList from './allowlist/AllowList';
import type BanManager from './ban/BanManager';
import type { Random } from './utils/Random';
import { seededRandom } from '@jsprismarine/predicates';
import type { SeededRandomState, StatefulRandomSource } from '@jsprismarine/predicates';
import type { LootSequencesState } from '@jsprismarine/loot';
import type { ChatManager } from './chat/ChatManager';
import { loadJavaEnglish } from './advancement/javaEnglish';
import type { JavaEnglish } from './advancement/javaEnglish';
import { lootBuildReport, lootSummary, lootWarning } from './content/lootReport';
import { buildServerContent } from './content/ServerContent';
import type { ServerContent } from './content/ServerContent';
import { readContentSettings } from './content/settings';
import { javaServedReleases } from './editions/java/javaServedReleases';
import { codecForProtocol } from './network/codec/CodecRegistry';
import { resolveProtocolPolicy } from './network/codec/ProtocolPolicy';
import type { ProtocolPolicy } from './network/codec/ProtocolPolicy';
import { NOTHING_WITHHELD, contentMissingAt, withheldNames } from './content/withheldContent';
import type { WithheldContent } from './content/withheldContent';
import type { ProtocolCodec } from '@jsprismarine/protocol';
import type { ContentSettings } from './content/settings';
import { serverWorldSource } from './content/world/serverSource';
import { EntityRuntimes } from './entity/data/live';
import type { LiveEntityRuntime } from './entity/data/live';
import type { StorePlayers } from './entity/data/storePlayers';
import type { ServerWorldHandle } from './content/world/serverSource';
import { CommandManager } from './command/CommandManager';
import { CreativeInventory } from './inventory/CreativeInventory';
import { joinContentPayloads } from './editions/bedrock/contentPayloads';
import { WorldReplicators } from './network/NetworkWorldReplicator';
import { PacketLogFilter } from './network/PacketLogFilter';
import PacketHandlerRegistry from './network/PacketHandlerRegistry';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import { broadcastSharedBatches } from './network/MinecraftSession';
import type { PermissionManager } from './permission/PermissionManager';
import { allowListModule } from './modules/allowList';
import { bansModule } from './modules/bans';
import { managementModule } from './modules/management';
import { accountLinksModule } from './modules/accountLinks';
import { userCacheModule } from './modules/userCache';
import { playerStoreModule } from './modules/playerStore';
import { commandsModule, loadFunctionsModule } from './modules/commands';
import { contentModule } from './modules/content';
import { packetHandlersModule } from './modules/packetHandlers';
import { networkModule, ServerNetworking } from './modules/network';
import type { Intent, IntentKind } from './input/Intent';
import type PlayerSession from './player/PlayerSession';
import type { ServerStatus } from './network/ServerStatus';
import type { InboundPacketRecorder } from './network/InboundPacketTrace';
import type { ScriptHttpTransport } from './scripting/ScriptHttpInputs';
import { ScriptHttpInputs } from './scripting/ScriptHttpInputs';
import type { OutboundPacketRecorder } from './network/OutboundPacketTrace';
import type { Transport } from './network/transport/Transport';
import { permissionsModule } from './modules/permissions';
import { socialModule } from './modules/social';
import { statsModule, statsProvidersModule } from './modules/stats';
import { updatesModule } from './modules/updates';
import { serverBStatsProvider } from './stats/bstats/serverBStats';
import { serverMetrics } from './stats/serverMetrics';
import type { StatsProvider } from './stats/StatsProvider';
import { scriptsModule, startLevelScripts } from './modules/scripts';
import { AddonManager } from './addons/AddonManager';
import { PluginRegistry, addonPluginSource } from './plugins/PluginRegistry';
import { ServedResourcePacks } from './resourcePacks/ServedResourcePacks';
import { JavaResourcePacks } from './resourcePacks/JavaResourcePacks';
import { JAVA_CONTENT_FILE_NAME, JavaContentAssignments } from './editions/java/JavaContentAssignments';
import { customBlockStatesOf, JavaCustomBlocks } from './editions/java/JavaCustomBlocks';
import { JavaCustomItems } from './editions/java/JavaCustomItems';
import { javaItemTranslation } from './editions/java/editionTranslation';
import { JAVA_PACK_CACHE_DIRECTORY } from './resourcePacks/javaPackCache';
import { cwd } from './utils/cwd';
import type { LevelScripts } from './scripting/LevelScripts';
import { ScriptSlot } from './scripting/ScriptSlot';
import { worldsModule } from './modules/worlds';
import { DEFAULT_TICK_RATE, ServerTicker, tickerModule } from './modules/ticker';
import type { TickRecorder } from './profiling/TickRecorder';
import type { TickControl } from './modules/ticker';
import { allowListToken, bansToken, chatToken, permissionsToken } from './modules/tokens';
import type { ServerEventName, ServerEvents } from './events/ServerEvents';
import Timer from './utils/Timer';
import { worldSeedOf } from './utils/Seed';
import { attachProfiler, ServerProfiler } from './profiling/ServerProfiler';
import { finishStartupPhase, startStartupPhase } from './profiling/startupPhase';
import ChunkScheduler from './world/ChunkScheduler';
import { GenerationStopped } from './world/Generator';
import { RespawnRequests } from './world/RespawnRequests';
import { WorldMessages } from './world/WorldMessages';
import { ChunkCompletionQueue } from './world/ChunkCompletionQueue';
import { GenerationGovernorDriver } from './world/GenerationGovernorDriver';
import { DimensionTravel } from './world/portal/DimensionTravel';
import type { Level } from './world/Level';
import WorldManager from './world/WorldManager';
import type { RandomSequencesState } from './command/host/randomSequences';

import type { Config } from './config/Config';
import type { RemoteConsole } from './console/RemoteConsole';

import type { Logger } from '@jsprismarine/logger';
import { errorMessage } from './utils/errorMessage';
import { serverVersion, softwareLabel } from './version';
import type { ProtocolProvider } from './protocolProviders';
import { bedrockProtocolProvider, describeProtocolProviders, javaProtocolProvider } from './protocolProviders';
import { PrismarineServerErrors } from '@jsprismarine/errors/prismarine/server';

/** The active random streams held by a server at one replay boundary. */
export interface ServerReplayRandomState {
    /** Version of this aggregate state shape. */
    readonly version: 1;
    /** General server chance source used by weather, loot fallbacks, and command selection. */
    readonly server: SeededRandomState;
    /** Per-dimension streams supplied to data-driven content behaviors. */
    readonly contentWorlds: readonly (readonly [dimension: string, state: SeededRandomState])[];
    /** Named and unkeyed Java loot-table streams. */
    readonly javaLoot: LootSequencesState;
    /** Named and unkeyed Bedrock equipment-loot streams. */
    readonly bedrockLoot: LootSequencesState;
    /** `/random` command sequence streams. */
    readonly commandSequences: RandomSequencesState;
}

/**
 * JSPrismarine's main server class.
 * @public
 */
export default class Server {
    /**
     * The network front door, run by the `prismarine:network` module.
     * Constructed here so the listener is reachable (and still undefined)
     * before the kernel starts; {@link Server.bootstrap} starts it and
     * {@link Server.shutdown} kills it, since the bind address and port only
     * arrive with `bootstrap(ip, port)`.
     */
    private readonly networking: ServerNetworking;
    private readonly logger: Logger;
    private readonly config: Config;
    private readonly profiler: ServerProfiler | undefined;
    private packetLogFilter: PacketLogFilter | null = null;
    private readonly console: Console | undefined;
    private remoteConsole: RemoteConsole | undefined;
    private readonly consoleSender: ConsoleSender;
    private readonly packetHandlerRegistry: PacketHandlerRegistry;
    private readonly sessionManager = new SessionManager();
    private readonly commandManager: CommandManager;
    private readonly worldManager: WorldManager;
    /** How long the last tick took, read once per input step; see {@link Server.getAdmittedJobSlice}. */
    private readonly tickTime: () => number;
    private admittedJobSlice = { periodMs: 1000 / DEFAULT_TICK_RATE, lastTickMs: 0 };
    /** The wall clock an input step reads once, for script `Date`s; see {@link Server.getAdmittedClock}. */
    private readonly wallClock: () => number;
    private admittedClock: number;
    /**
     * Each level's behavior pack scripts and the pack folders they came from, by level UUID, while
     * the `prismarine:scripts` module runs them; see {@link Server.reloadScripts}.
     */
    private readonly scriptSlots = new Map<string, ScriptSlot<LevelScripts>>();
    /** The server's addons, made on first use; see {@link Server.getAddons}. */
    private addons: AddonManager | undefined;
    /** The server's kinds of extension, made on first use; see {@link Server.getPlugins}. */
    private plugins: PluginRegistry | undefined;
    private resourcePacks: ServedResourcePacks | undefined;
    private javaResourcePacks: JavaResourcePacks | undefined;
    private javaContentAssignments: JavaContentAssignments | undefined;
    private javaCustomItems: JavaCustomItems | undefined;
    private javaCustomBlocks: JavaCustomBlocks | undefined;
    /** The first read of `java-content.json`, which every update waits for. */
    private javaContentLoaded: Promise<void> | undefined;
    /** The content settings the last content build read; see {@link Server.getContentSettings}. */
    private contentSettings: ContentSettings | undefined;

    /**
     * The module kernel the managers run on, built once in the constructor.
     * `Server.enable` starts it between the config and the console, and
     * {@link Server.disable} stops it, so every manager starts in dependency
     * order and stops in reverse. A kernel restarts cleanly, so the same
     * instance, and the managers its modules hold, carries through
     * {@link Server.reload}'s disable-then-enable cycle.
     */
    private readonly kernel: Kernel<ServerEvents>;

    /**
     * Feeds chunks to players a slice at a time.
     *
     * Server wide rather than per player on purpose: the budget it enforces has to be
     * shared, or ten players joining would each claim a full slice and the tick would
     * overrun by tenfold.
     */
    private readonly chunkScheduler: ChunkScheduler = new ChunkScheduler(undefined, (error, coord) => {
        // Reported rather than thrown: see the comment on the scheduler's own catch. The
        // logger is read when the failure happens, not when this closure is built.
        // A stopping generator refuses every chunk still queued, and a stopping server has
        // nobody to send them to; `stop` logged a warning and a stack trace for each one.
        if (error instanceof GenerationStopped) return;
        const reason = errorMessage(error);
        this.logger.warn(
            coord
                ? `Failed to send chunk §b${coord.x}, ${coord.z}§r: ${reason}`
                : `Failed to flush a chunk batch: ${reason}`
        );
        this.logger.error(error);
    });
    /** Budgets background chunk promotion and lighting independently from network sends. */
    private readonly chunkCompletionQueue: ChunkCompletionQueue;
    /** Respawn searches deaths filed, whose answers the next input step applies. */
    private readonly respawnRequests = new RespawnRequests((error) => this.logger.error(error));
    private readonly worldMessages = new WorldMessages((error) => this.logger.error(error));
    /** The behavior pack scripts' HTTP requests, whose results each input step admits. */
    private readonly scriptHttp: ScriptHttpInputs;
    /**
     * The network's view of each world: who is watching it, and what they are told.
     *
     * Held here rather than on the `World` itself, which knows the players in it and nothing
     * about their connections - see {@link WorldChangeSink}.
     */
    private readonly worldReplicators = new WorldReplicators(this);
    /** Portal and End travel for every level: what a portal contact resolves and transfers through. */
    private readonly dimensionTravel = new DimensionTravel(this);

    /**
     * This server's creative menu.
     *
     * Owned here rather than kept in a static, so two servers in one process each serve
     * their own content build. Built on the first read, after content is available.
     */
    private readonly creativeInventory = new CreativeInventory(() => this.getContent());

    /**
     * The source of chance for anything that rolls - see {@link Server.getRandom}.
     *
     * The default keeps a seeded Mulberry32 stream so its continuation can be captured. A plugin
     * callback keeps the existing draw contract, but replay capture rejects it unless restored
     * from a recorded built-in state.
     */
    private randomSource: StatefulRandomSource = seededRandom(cryptoRandomInt(0, 0x1_0000_0000));
    private randomStateAvailable = true;
    private random: Random = () => this.randomSource.nextFloat();

    /**
     * Every content registry built from the pack stack.
     *
     * Undefined only before {@link Server.enableContent} has run, which is why the field is
     * private and {@link Server.getContent} throws rather than handing out `undefined`.
     */
    private content: ServerContent | undefined;
    /** Java's English strings, read the first time an advancement is announced. */
    private javaEnglish: JavaEnglish | undefined;

    /**
     * The world the content acts through, kept beside the content it was built for.
     *
     * The adapters are inside `ServerContent.world` as the nine projected interfaces, which is
     * all a content package may see. The interaction path needs one thing those do not expose:
     * the item actor port, which it tells what an interaction landed on.
     */
    private contentWorld: ServerWorldHandle | undefined;

    /**
     * Which client protocols the server accepts and which release its content comes from, read
     * with the content settings because `protocol-content` decides what the build leaves out.
     * The newest release only until {@link Server.enableContent} reads the file.
     */
    private protocolPolicy: ProtocolPolicy = resolveProtocolPolicy();

    /** The vanilla content the build left out because `protocol-content` asked for an older release's. */
    private withheld: WithheldContent = NOTHING_WITHHELD;

    /**
     * The data-driven entity runtimes, one per world: each dimension of each level.
     *
     * Filled by the content world source as it assembles each world's adapter, and read
     * by that `World` to tick it. A world gains its runtime the first time anything asks
     * for its adapter, so the map is empty until then.
     */
    private entityRuntimes = new EntityRuntimes();

    /**
     * The stopping flag, the interrupt holds, and the force exit a repeated
     * shutdown request means — see {@link ShutdownLifecycle}. The ordered
     * teardown itself stays in {@link Server.shutdown}.
     * @internal
     */
    private readonly lifecycle = new ShutdownLifecycle();

    /**
     * The tick loop, run by the `prismarine:ticker` module. Constructed here so
     * its counters ({@link Server.getTick}, {@link Server.getTPS},
     * {@link Server.getTickMs}) read before the kernel starts.
     * @internal
     */
    private readonly ticker: ServerTicker;
    /** Limits background generation when ticks run late; only present when generation runs in its own process. */
    private generationGovernor: GenerationGovernorDriver | undefined;

    /**
     * If the server is headless.
     * @internal
     */
    private readonly headless: boolean;

    /** Whether this server replays a recorded session; see {@link Server.isReplay}. */
    private readonly replay: boolean;

    /** The editions this server speaks; see {@link Server.getProtocolProviders}. */
    private readonly protocolProviders: readonly ProtocolProvider[];

    /**
     * Creates a new server instance.
     * @param {object} options - The options.
     * @param {LoggerBuilder} options.logger - The logger.
     * @param {Config} options.config - The config.
     * @param {boolean} [options.profile] - Record server phase and event-loop timings.
     * @param {InboundPacketRecorder} [options.inboundPacketRecorder] - Opt-in sink for accepted inbound packet bytes,
     *   which may include login identity data.
     * @param {OutboundPacketRecorder} [options.outboundPacketRecorder] - Opt-in sink for encoded clientbound packets.
     * @param [options.transport] - A transport to listen on instead of the ones the config
     *   enables, such as an in-process loopback a replay harness drives. `bootstrap` then binds no
     *   socket. Its connections draw their IDs from a `ConnectionIds` of its own.
     * @param [options.chunkAdmissionBudget] - The most chunk completions one input step admits,
     *   `CHUNK_ADMISSION_BUDGET_PER_TICK` by default. A replay harness changes it to show that a
     *   recorded trace, not the budget, decides what a replay admits.
     * @param options.onStopCommandComplete - Called once the shutdown a `/stop` started has
     *   finished and the command's feedback has settled, delivered or not. `stopped` is false when
     *   the shutdown failed, such as when a world could not be saved.
     * @param [options.tickClock] - The clock the tick loop schedules and times its phases by,
     *   `performance.now` by default. Nothing a tick simulates reads it.
     * @param {StatsProvider[]} [options.statsProviders] - Stats providers to run beside the
     *   built-in bStats one, started after it on every kernel start and stopped before it.
     * @param [options.protocolProviders] - Editions the embedder speaks beside the built-in ones,
     *   which every version surface lists after them.
     * @param [options.wallClock] - The wall clock each input step admits once for behavior pack
     *   scripts, `Date.now` by default. A replay harness gives one that returns the recorded values.
     * @param [options.tickTime] - How long the last tick took, which each input step admits once to
     *   size the scripts' job slice, the ticker's measurement by default. A replay harness gives one
     *   that returns the recorded values, as it does for `wallClock`.
     * @param [options.replay] - Whether the server replays a recorded session. A replay never opens
     *   the script debugger's socket, whatever the config says.
     * @param [options.scriptHttpTransport] - What sends the scripts' `@minecraft/server-net`
     *   requests, the host's network by default. A test gives one that answers without it.
     * @returns {Server} The server instance.
     */
    public constructor({
        logger,
        config,
        headless = false,
        profile = false,
        inboundPacketRecorder,
        outboundPacketRecorder,
        transport,
        chunkAdmissionBudget,
        onStopCommandComplete,
        tickClock,
        statsProviders = [],
        protocolProviders = [],
        wallClock = Date.now,
        tickTime,
        replay = false,
        scriptHttpTransport
    }: {
        logger: Logger;
        config: Config;
        headless?: boolean;
        profile?: boolean;
        inboundPacketRecorder?: InboundPacketRecorder;
        outboundPacketRecorder?: OutboundPacketRecorder;
        transport?: Transport;
        chunkAdmissionBudget?: number;
        onStopCommandComplete?: (stopped: boolean) => void;
        tickClock?: () => number;
        statsProviders?: readonly StatsProvider[];
        protocolProviders?: readonly ProtocolProvider[];
        wallClock?: () => number;
        tickTime?: () => number;
        replay?: boolean;
        scriptHttpTransport?: ScriptHttpTransport;
    }) {
        this.kernel = new Kernel<ServerEvents>({
            logger,
            // Read when a module starts: the host attaches the remote console after construction.
            onStart: ({ id, state }) => this.remoteConsole?.reportBoot(id, state)
        });
        this.wallClock = wallClock;
        this.admittedClock = wallClock();
        this.tickTime = tickTime ?? (() => this.ticker.getLastTickMs());
        this.scriptHttp = new ScriptHttpInputs(scriptHttpTransport);

        this.chunkCompletionQueue = new ChunkCompletionQueue(undefined, {
            tick: () => this.getTick(),
            ...(chunkAdmissionBudget === undefined ? {} : { budget: chunkAdmissionBudget })
        });

        this.headless = headless;
        this.replay = replay;
        this.networking = new ServerNetworking(this, inboundPacketRecorder, outboundPacketRecorder, transport);

        // Bedrock always; Java when it is switched on; then the embedder's.
        this.protocolProviders = [
            bedrockProtocolProvider,
            ...(config.getJavaEnabled() ? [javaProtocolProvider] : []),
            ...protocolProviders
        ];
        logger.info(
            `Starting ${softwareLabel(true)} for Minecraft:${describeProtocolProviders(this.protocolProviders, true)
                .map((edition) => `\n  ${edition}`)
                .join('')}`
        );

        this.logger = logger;
        this.config = config;
        this.chunkScheduler.setDepth(Math.max(1, config.getChunkWorkers()) * 2);
        this.profiler = profile ? new ServerProfiler() : undefined;
        if (this.profiler) {
            attachProfiler(this, this.profiler);
            attachProfiler(this.chunkCompletionQueue, this.profiler);
        }
        this.packetHandlerRegistry = new PacketHandlerRegistry(this);
        this.worldManager = new WorldManager(this);
        this.consoleSender = new ConsoleSender(this);
        if (!this.headless) this.console = new Console(this);
        this.commandManager = new CommandManager(this, onStopCommandComplete);
        this.ticker = new ServerTicker(
            {
                events: this.kernel.events,
                // Packets first, then the chunks that became ready since the last step, so every world
                // sees them from its first update. A chunk an input-lane handler waits for enters at
                // once, because the step cannot finish without it. Portal trips come after the chunks, so
                // a trip whose arrival chunks this step admitted lands in it.
                admitInputs: () => {
                    // The one wall clock reading a tick admits, which script `Date`s read (ADR 0021).
                    this.admittedClock = this.wallClock();
                    // And how long the last tick took, which sizes the scripts' job slice.
                    this.admittedJobSlice = {
                        periodMs: 1000 / this.ticker.getTickRate(),
                        lastTickMs: this.tickTime()
                    };
                    return (
                        this.networking.admitInputs() +
                        this.chunkCompletionQueue.admissions.admit(this.getTick()) +
                        this.respawnRequests.admit() +
                        this.dimensionTravel.admit() +
                        this.worldMessages.admit() +
                        this.scriptHttp.admit(this.getTick())
                    );
                },
                pollNetwork: () => this.networking.pollInbound(),
                // The levels, not the worlds: a level advances its clock once and ticks each of its worlds.
                getWorlds: () => this.worldManager.getLevels(),
                tickFunctions: () => this.commandManager.tickFunctions(),
                getChunkScheduler: () => this.chunkScheduler,
                getChunkCompletionQueue: () => this.chunkCompletionQueue,
                getChunkSendBudgetMs: () => this.config.getChunkSendBudgetMs(),
                isTickingEnabled: () => this.config.getEnableTicking(),
                isProcessTitleEnabled: () => this.config.getEnableProcessTitle(),
                isHeadless: () => this.headless,
                isStopping: () => this.lifecycle.isStopping(),
                getProfileOwner: () => this,
                getLogger: () => this.logger
            },
            tickClock
        );
        if (config.getChunkHost() === 'process' && config.getChunkWorkers() > 0) {
            this.generationGovernor = new GenerationGovernorDriver({
                recorder: this.ticker.recorder,
                workers: config.getChunkWorkers(),
                // Pools start on first use, and the default world may not exist yet.
                control: () => {
                    try {
                        return this.worldManager.getEntryWorld()?.getGenerator().generationControl?.();
                    } catch {
                        return undefined;
                    }
                }
            });
            this.generationGovernor.start();
        }
        this.registerModules(this.kernel, statsProviders);
    }

    /**
     * Registers every manager module on the kernel.
     *
     * The kernel starts providers before their dependents and keeps
     * registration order among modules with no dependency edge between them.
     * One place relies on that order rather than on an edge: the commands start
     * before the worlds, because the console takes commands while the start
     * region is still generating, and neither module uses the other.
     *
     * The stats registry comes first so any module can depend on `statsToken`, and the stats
     * providers last: they depend on the registry, so among these modules they start after every
     * other one, including any that registers a metric in its `start()`, and stop first.
     * @param statsProviders - The embedder's providers, run after the built-in bStats one.
     * @internal
     */
    private registerModules(kernel: Kernel<ServerEvents>, statsProviders: readonly StatsProvider[]): void {
        kernel.register(
            statsModule({
                metrics: serverMetrics({
                    config: this.config,
                    networking: this.networking,
                    sessions: this.sessionManager
                })
            })
        );
        kernel.register(
            contentModule(this, {
                build: async () => {
                    // The addons a lock names but `addons/` lacks install first, so the content
                    // build and the scripts load them with the rest of the packs.
                    await this.getAddons().sync({ reload: false });
                    // Zipped now rather than on the first join, which would wait for it.
                    this.getResourcePacks()
                        .packs()
                        .catch((error: unknown) => this.logger.error(error));
                    const startedAt = startStartupPhase();
                    this.enableContent();
                    finishStartupPhase('content-build', startedAt);
                    // Converted for Java clients now too, from the cache when it holds this stack,
                    // once the custom items it draws are known and assigned.
                    if (this.config.getJavaEnabled())
                        this.updateJavaContent()
                            .then(() => this.getJavaResourcePacks().current())
                            .catch((error: unknown) => this.logger.error(error));
                    // Built before a player arrives, so the report of what the content
                    // build invented reads as a startup line and a build that cannot
                    // produce payloads says so here rather than on the first join.
                    joinContentPayloads(this.content, this.logger);
                },
                close: () => this.entityRuntimes.closeAll()
            })
        );
        kernel.register(packetHandlersModule(this.packetHandlerRegistry));
        kernel.register(permissionsModule(this));
        kernel.register(bansModule(this));
        kernel.register(allowListModule(this));
        kernel.register(accountLinksModule(this));
        kernel.register(userCacheModule(this));
        kernel.register(playerStoreModule(this));
        kernel.register(socialModule(this));
        kernel.register(tickerModule(this.ticker));
        kernel.register(networkModule(this.networking));
        kernel.register(commandsModule(this.commandManager));
        kernel.register(worldsModule(this.worldManager, this.chunkScheduler));
        kernel.register(loadFunctionsModule(this.commandManager));
        kernel.register(statsProvidersModule({ providers: [serverBStatsProvider(this.config), ...statsProviders] }));
        kernel.register(
            updatesModule({
                settings: () => this.config.getUpdateSettings(),
                players: () => this.sessionManager.getSessions()
            })
        );
        kernel.register(scriptsModule(this));
        kernel.register(managementModule(this));
    }

    /**
     * Enables the server.
     * @returns {Promise<void>} A promise that resolves when the server is enabled.
     * @internal
     */
    private async enable(): Promise<void> {
        await this.config.enable(this.logger);
        // Output needs only stdout, so attach it before anything logs.
        this.logger.setConsole(this.console);
        await this.logger.enable();
        for (const problem of this.config.getProblems()) this.logger.warn(problem);
        // Everything between the config and the console is a kernel module; see `buildKernel`.
        try {
            await this.kernel.start();
        } catch (error: unknown) {
            // A shutdown during startup stops the kernel under it, which cancels the world
            // preload. That is the shutdown working, not a failed start.
            if (this.lifecycle.isStopping()) return;
            throw error;
        }

        // The console reads commands as soon as it is enabled, and piped input is already
        // waiting, so it comes last: commands need the registry and the default world.
        await this.console?.enable();
    }

    /**
     * Builds the content registries from the pack stack.
     *
     * The build is what blocks, items, entities, recipes, loot and spawning are, so a failure
     * stops the server rather than leaving it running on nothing. `content-strict` decides the
     * softer half: whether a single pack that reports an error also fails the build, or whether
     * the stack loads short and writes the error into the content report.
     * @internal
     */
    private enableContent(): void {
        const settings = readContentSettings();
        // The release the pack stack loads, so the blocks and items follow the same Bedrock drop as
        // its vanilla behavior pack.
        const paired = javaBedrockPair(settings.javaVersion ?? javaServerCacheFolder);
        this.protocolPolicy = resolveProtocolPolicy(settings.protocols, undefined, paired?.protocol);
        const newest = this.protocolPolicy.releases[0]!;
        this.withheld =
            this.protocolPolicy.content === newest ? NOTHING_WITHHELD : contentMissingAt(this.protocolPolicy.content);
        this.logProtocolPolicy();
        this.contentSettings = settings;
        this.content = undefined;
        this.contentWorld = undefined;
        // A fresh registry per build: the runtimes hold a closure over the content that is
        // about to be replaced, and an entity driven by the old one would read the old types.
        this.entityRuntimes = new EntityRuntimes();

        const seed = this.worldSeed();
        const timer = new Timer();
        this.contentWorld = serverWorldSource({
            // By dimension rather than by name: the content packages address a world as
            // `minecraft:overworld`, and the default level has one world per dimension. A world
            // of another level passes its level, as `getEntityRuntime` does. A dimension still
            // lazy answers undefined, as one nobody has entered holds nothing. A world still
            // preparing its start region answers, since what that generation spawns reads it.
            worldFor: (dimension, level) => this.worldManager.getContentWorldByDimension(dimension, level),
            content: () => {
                if (!this.content) throw new PrismarineServerErrors.ContentWorldReadBeforeContent();
                return this.content;
            },
            seed,
            seedOf: (level) => worldSeedOf(this.config.getWorlds()[level]?.seed),
            difficulty: () => this.config.getDifficulty(),
            entityRuntimes: this.entityRuntimes,
            // The configured name rather than the world manager's default `Level`: the default
            // level's worlds are built, and ask for their runtimes, before the manager records
            // which level is the default.
            defaultLevel: () => this.config.getLevelName()
        });

        try {
            this.content = buildServerContent({
                strict: settings.strict,
                seed,
                world: this.contentWorld,
                withheld: this.withheld,
                packs: {
                    ...(settings.javaVersion === undefined ? {} : { javaVersion: settings.javaVersion }),
                    worldPacks: this.getWorldPackDirectories().map((path) => ({ kind: 'directory', path })),
                    pluginPacks: settings.datapacks.map((path) => ({ kind: 'datapack', path }))
                }
            });
        } catch (error: unknown) {
            this.logger.error(error);
            throw new PrismarineServerErrors.ContentBuildFailed({
                cause: error
            });
        }

        // A world pack's own blocks need a state schema, or none of their states has a runtime id.
        registerContentBlockSchemas(this.content.blocks.types);

        const errors = this.content.diagnostics.filter((diagnostic) => diagnostic.severity === 'error').length;
        this.logger.info(
            `Loaded §e${this.content.blocks.types.size}§r blocks, §e${this.content.items.registry.size}§r items and §e${this.content.entities.registry.size}§r entities from the pack stack in §e${timer.stop()} ms`
        );

        // The build compiles both loot registries whole, so what a table could
        // not be read for is known now rather than at the first chest.
        const loot = lootBuildReport(this.content);
        this.logger.info(lootSummary(loot));
        const unapplied = lootWarning(loot);
        if (unapplied !== undefined) this.logger.warn(unapplied);

        if (errors > 0) this.logger.warn(`The pack stack reported §c${errors}§r error(s); see the content report`);

        // A pack that is not on disk costs the server its content without stopping it, so say so
        // rather than let it run with no mobs, a `/summon` that refuses every type and an End
        // without a dragon.
        for (const diagnostic of this.content.diagnostics) {
            if (diagnostic.code === 'pack.missing') this.logger.warn(diagnostic.message);
        }
    }

    /** Says which releases the server accepts, and that a window was clamped if it was. */
    private logProtocolPolicy(): void {
        const policy = this.protocolPolicy;
        const named = (codec: ProtocolCodec): string => `${codec.minecraftVersions.at(-1)} (${codec.protocolVersion})`;
        // Nothing withheld means the world holds all of its own tables, which come from the default
        // capture rather than from the newest release the server accepts.
        const content =
            this.withheld === NOTHING_WITHHELD
                ? (codecForProtocol(defaultProtocolVersion) ?? policy.content)
                : policy.content;
        this.logger.info(
            `Accepting Bedrock §e${policy.releases.map(named).join('§r, §e')}§r, with the content of §e${named(content)}§r`
        );
        if (policy.clampedFrom !== undefined) {
            this.logger.warn(
                `protocol-window asks for ${policy.clampedFrom} releases and this build supports ${policy.releases.length}; accepting those`
            );
        }

        const withheld = withheldNames(this.withheld);
        if (withheld.length > 0) {
            this.logger.info(`Leaving out what ${named(policy.content)} lacks: ${withheld.join(', ')}`);
        }
        // Content newer than the oldest accepted release reaches its players as placeholders.
        const oldest = policy.releases.at(-1)!;
        const substituted =
            oldest.protocolVersion >= policy.content.protocolVersion
                ? []
                : withheldNames(contentMissingAt(oldest)).filter((name) => !withheld.includes(name));
        if (substituted.length > 0) {
            this.logger.warn(
                `Players on ${named(oldest)} see a placeholder for ${substituted.join(', ')}; set protocol-content to oldest to leave them out`
            );
        }
    }

    /**
     * The default world's seed, read from the config rather than from the world.
     *
     * The content build runs before any world loads, and a `World` takes its seed from this
     * same entry, so the two agree.
     * @returns {bigint} The seed, and zero when the default world has no entry.
     * @internal
     */
    private worldSeed(): bigint {
        return worldSeedOf(this.config.getWorlds()[this.config.getLevelName()]?.seed);
    }

    /**
     * Disables the server.
     * @returns {Promise<void>} A promise that resolves when the server is disabled.
     * @internal
     */
    private async disable(): Promise<void> {
        // The modules stop in reverse start order: the worlds drain their chunk deliveries
        // and close, and the content's entity runtimes close after them, because a closing
        // world saves through its dimension's runtime.
        await this.kernel.stop();
        await this.config.disable();
        await this.logger.disable();
    }

    /**
     * What every transport advertises in a server list: the MOTD, the second name and the player
     * counts, which RakNet's pong, NetherNet, the LAN, the query protocol and Java Edition's
     * status all read. It exists before the server listens.
     * @returns The status, which an owner changes with `override` and takes back with `clear`.
     */
    public getServerStatus(): ServerStatus {
        return this.networking.getServerStatus();
    }

    public getMetadata() {
        const serverName = this.networking.getServerName();
        if (!serverName) throw new PrismarineServerErrors.ServerIsNotStarted();
        return serverName;
    }

    /**
     * Reloads the server.
     * @remarks This method is equivalent to calling `Server#disable` and `Server#enable`. It is
     * unsupported and should ideally be completely avoided.
     * @returns A promise that resolves when the server is reloaded.
     */
    public async reload(): Promise<void> {
        await this.disable();
        await this.enable();
    }

    /**
     * Starts the server.
     * @param serverIp - Optional bind address. Defaults to the configured server IP.
     * @param port - Optional bind port. Defaults to the configured server port.
     * @returns {Promise<void>} A promise that resolves when the server is started.
     * @throws {Error} When an enabled transport cannot listen; the message names it, its port and the cause.
     */
    public async bootstrap(serverIp?: string, port?: number): Promise<void> {
        await this.remoteConsole?.enable();
        // The world does not tick before every transport listens, as it did not when the
        // listeners bound without being waited for.
        this.ticker.hold();
        await this.enable();
        // Shut down while it was starting: there is nothing to listen for.
        if (this.lifecycle.isStopping()) return;

        const bindAddress = serverIp ?? this.config.getServerIp();
        const bindPort = port ?? this.config.getServerPort();

        await this.networking.start(bindAddress, bindPort);
        this.ticker.release();

        const javaPort = this.config.getJavaEnabled() ? ` and Java Edition on port §b${this.config.getJavaPort()}` : '';
        this.logger.info(`JSPrismarine is now listening on port §b${bindPort}§r${javaPort}`);
        this.remoteConsole?.markRunning();
    }

    /**
     * Attaches the remote console a host process talks to. Call it before {@link bootstrap}:
     * the server enables it as it starts, reports `running` once it listens, reports
     * `stopping` as {@link shutdown} begins, and disables it last, so the final messages
     * leave the channel before the process exits.
     */
    public attachRemoteConsole(remote: RemoteConsole): void {
        this.remoteConsole = remote;
    }

    /**
     * Asks the host process to restart this server in a new process. Only a server a host runs
     * can restart: one embedded in another program has nothing to start it again.
     * @returns Whether a host took the request.
     */
    public requestRestart(): boolean {
        return this.remoteConsole?.requestRestart() ?? false;
    }

    /**
     * Registers something to undo the moment a shutdown begins.
     *
     * For what the callers give up and why, see `ShutdownLifecycle.releaseOnShutdown`.
     * A release runs once, synchronously, before the shutdown awaits anything - which is the
     * whole point, as the teardown below may not get another turn of the event loop for
     * seconds.
     * @param release - Gives up whatever is keeping the kernel from killing this process.
     */
    public releaseOnShutdown(release: () => void): void {
        this.lifecycle.releaseOnShutdown(release);
    }

    /**
     * Kills the server asynchronously.
     *
     * Asking again while a shutdown runs returns that shutdown's outcome. Only a repeat request
     * with `force` exits at once - see `ShutdownLifecycle.forceExit`. The other callers that can
     * ask twice, such as a management client, a script watchdog or a crash during the save,
     * would otherwise kill the process in the middle of the world save. A repeat request with
     * `crash` makes the exit code 1 and forces the exit if the shutdown has not finished by
     * `CRASH_SHUTDOWN_DEADLINE_MS` - see `ShutdownLifecycle.recordCrash`.
     * @param {object} [options] - The options.
     * @param {boolean} [options.crash] - If the server should crash.
     * @param {boolean} [options.stayAlive] - If we should let the process stay alive.
     * @param {boolean} [options.force] - If a request made while a shutdown runs should exit the
     *   process at once. Pass it only for an operator interrupting a shutdown.
     * @returns {Promise<boolean>} Settles when the server is killed: true when every step of the
     *   shutdown finished, false when one failed. Without `stayAlive` the process exits first,
     *   with code 1 on a failure.
     */
    public shutdown(options?: { crash?: boolean; stayAlive?: boolean; force?: boolean }): Promise<boolean> {
        if (!this.lifecycle.beginShutdown()) {
            if (options?.force) this.lifecycle.forceExit(options);
            else if (options?.crash) this.lifecycle.recordCrash(options);
            return this.stopping ?? Promise.resolve(false);
        }
        this.stopping = this.stop(options);
        return this.stopping;
    }

    /** The shutdown {@link Server.shutdown} started, once one has. */
    private stopping: Promise<boolean> | undefined;

    /** The body of {@link Server.shutdown}, run once. */
    private async stop(options?: { crash?: boolean; stayAlive?: boolean }): Promise<boolean> {
        // Every step is inside the one failure boundary, so a release or a console that throws
        // ends in a failed outcome rather than a rejection.
        try {
            this.remoteConsole?.markStopping();
            // Before the first await, so the escape is armed even if everything below has to wait
            // for an event loop that is busy generating terrain.
            this.lifecycle.releaseHolds();

            this.logger.info(
                options?.stayAlive ? 'Stopping server' : 'Stopping server, interrupt again to exit immediately'
            );
            await this.console?.disable();

            // Before any teardown awaits: a tick still in flight sees `stopping` and
            // stops rescheduling, and the pending timer dies here rather than firing
            // into a server mid-teardown. The kernel stops the ticker module again
            // inside `disable()`, which is a no-op by then.
            this.ticker.stop();
            this.generationGovernor?.close();

            // No tick will apply what is still held for the input step, so apply it here: a player
            // whose connection closed during the last tick is torn down and saved like the rest,
            // rather than left in its world with nobody to remove it. Then the world messages those
            // inputs filed, such as a default game type for the players of another world, so the
            // records the kicks save hold what the inputs did. Drained, not admitted once: a
            // message for a player who changed world in those inputs files itself again for the
            // world they are in now, and no later step would apply it.
            this.networking.admitInputs(Number.POSITIVE_INFINITY);
            this.worldMessages.drain();
            // No script will read an answer now.
            this.scriptHttp.close();

            // Kick all online players. `kickAllPlayers` would send the `KICKED` code, and a
            // client told the server shut down shows that code instead.
            await Promise.all(
                this.sessionManager
                    .getSessions()
                    .map((session) => session.kick('Server closed.', DisconnectReason.SHUTDOWN))
            );

            // Disable all managers.
            await this.disable();

            try {
                const profileFile = await this.profiler?.save();
                if (profileFile) process.stderr.write(`JSPrismarine trace saved to ${profileFile}\n`);
            } catch (error: unknown) {
                process.stderr.write(`JSPrismarine trace could not be saved: ${errorMessage(error)}\n`);
            }

            // The listener might not have started if we kill the server really early.
            this.networking.kill();

            // Finally, remove all listeners.
            this.removeAllListeners();

            // Last, after the logger has closed: `process.exit` discards IPC writes still
            // queued, and this waits for them.
            await this.remoteConsole?.disable();

            // Logger is no longer available.
            console.debug('Server stopped, Goodbye!\n');

            this.lifecycle.finishShutdown();
            if (!options?.stayAlive) process.exit(options?.crash || this.lifecycle.hasCrashed() ? 1 : 0);
            return true;
        } catch (error: unknown) {
            console.error(error);
            try {
                await this.remoteConsole?.disable();
            } catch (closing: unknown) {
                console.error(closing);
            }
            this.lifecycle.finishShutdown();
            if (!options?.stayAlive) process.exit(1);
            return false;
        }
    }

    /**
     * Sends a packet to every player on the server, in every world.
     *
     * The genuinely global channel: the player list, the command tree, a shutdown notice -
     * things that are about the server rather than about a place in it. Anything that happens
     * somewhere belongs on `World.broadcastAround`, which only reaches the players near it.
     * @param dataPacket - The packet to send.
     */
    public async broadcastPacket<T extends NetworkPacket<unknown>>(dataPacket: T): Promise<void> {
        const audience = this.sessionManager.getSessions();
        if (audience.length === 0) return;

        // Compressed once per protocol codec rather than once per player: within a codec the
        // bytes are identical, across codecs a changed packet layout is not.
        broadcastSharedBatches(
            audience.map((session) => session.getConnection()),
            dataPacket,
            this.config.getPacketCompressionLevel(),
            (error) => this.logger.error(error)
        );
    }

    /**
     * Returns the server version, the one the startup log prints.
     * @returns {string} The server version, without a leading `v`.
     * @example
     * ```typescript
     * console.log(server.getVersion());
     * ```
     */
    public getVersion(): string {
        return serverVersion();
    }

    /**
     * The module kernel the server runs on: the supported way to resolve the
     * services the manager modules provide. Resolve a service with a token from
     * `modules/tokens`, e.g. `server.getKernel().get(bansToken)`.
     * @returns {Kernel} The kernel.
     */
    public getKernel(): Kernel<ServerEvents> {
        return this.kernel;
    }

    /**
     * Subscribes to a server event, on the kernel's event bus. Listeners run in the order they
     * subscribed, and the same function subscribes to an event once. A listener that throws or
     * rejects is logged and stops nothing.
     * @param id - The event; see {@link ServerEvents}.
     * @param callback - Called with the event object each time the event is raised.
     * @returns The server, for chaining.
     */
    public on<K extends ServerEventName>(id: K, callback: EventListener<ServerEvents[K]>): this {
        this.kernel.events.on(id, callback);
        return this;
    }

    /**
     * Subscribes to the next occurrence of a server event only. See {@link Server.on}.
     * @param id - The event.
     * @param callback - Called with the event object once.
     * @returns The server, for chaining.
     */
    public once<K extends ServerEventName>(id: K, callback: EventListener<ServerEvents[K]>): this {
        this.kernel.events.once(id, callback);
        return this;
    }

    /**
     * Removes a listener that {@link Server.on} or {@link Server.once} subscribed.
     * @param id - The event.
     * @param callback - The listener as it was subscribed.
     * @returns The server, for chaining.
     */
    public removeListener<K extends ServerEventName>(id: K, callback: EventListener<ServerEvents[K]>): this {
        this.kernel.events.off(id, callback);
        return this;
    }

    /**
     * Removes the listeners {@link Server.on} and {@link Server.once} subscribed, to one event or to
     * all of them. The server's own modules keep theirs.
     * @param id - The event, or every event when omitted.
     * @returns The server, for chaining.
     */
    public removeAllListeners(id?: ServerEventName): this {
        this.kernel.events.removeAll(id);
        return this;
    }

    /**
     * Whether a server event has at least one listener.
     * @param id - The event.
     * @returns Whether anything listens for it.
     */
    public hasListeners(id: ServerEventName): boolean {
        return this.kernel.events.hasListeners(id);
    }

    /**
     * Returns the command manager.
     * @returns {CommandManager} The command manager.
     */
    public getCommandManager(): CommandManager {
        return this.commandManager;
    }

    /**
     * Returns the player manager.
     * @returns {SessionManager} The player manager.
     */
    public getSessionManager(): SessionManager {
        return this.sessionManager;
    }

    /**
     * Returns the world manager.
     * @returns {WorldManager} The world manager.
     */
    public getChunkScheduler(): ChunkScheduler {
        return this.chunkScheduler;
    }

    /** The bounded queue for worker-result translation and background chunk lighting. */
    public getChunkCompletionQueue(): ChunkCompletionQueue {
        return this.chunkCompletionQueue;
    }

    /**
     * The per-world replicators: what turns something happening in a world into packets.
     * @returns {WorldReplicators} The registry, which builds one per world on first use.
     */
    public getWorldReplicators(): WorldReplicators {
        return this.worldReplicators;
    }

    /**
     * The behavior pack scripts' `@minecraft/server-net` requests: a replay harness records what
     * each input step admits with `setRecorder` and replays it with `replay`.
     */
    public getScriptHttp(): ScriptHttpInputs {
        return this.scriptHttp;
    }

    /**
     * The wall clock the last input step admitted, in milliseconds since the epoch. Inside a tick
     * nothing reads the clock itself; behavior pack scripts read this through `Date`.
     */
    public getAdmittedClock(): number {
        return this.admittedClock;
    }

    /**
     * A tick's period at the current tick rate and how long the last tick took, in milliseconds,
     * as the last input step admitted them. The behavior pack scripts' jobs get what the rest of
     * that tick leaves of the period, as BDS gives them a time slice from its frame-time estimates.
     */
    public getAdmittedJobSlice(): { readonly periodMs: number; readonly lastTickMs: number } {
        return this.admittedJobSlice;
    }

    /**
     * The Java Edition releases a client may join with, newest first: the preview alone when the
     * content runs the preview `content-java-version` names, and the releases otherwise.
     */
    public getJavaReleases(): readonly JavaProtocol[] {
        return javaServedReleases(this.content?.javaTarget.release ?? this.contentSettings?.javaVersion);
    }

    /**
     * The content settings the content build read, such as the world pack directories.
     * @throws {Error} Before the content has been built.
     */
    public getContentSettings(): ContentSettings {
        if (this.contentSettings === undefined) throw new PrismarineServerErrors.ContentSettingsReadBeforeBuild();
        return this.contentSettings;
    }

    /**
     * Whether this server replays a recorded session. Debugger traffic is not an input a replay
     * can repeat, so a replay never attaches the script debugger
     * ([ADR 0021](../../../docs/adr/0021-the-script-watchdog-counts-steps.md)).
     */
    public isReplay(): boolean {
        return this.replay;
    }

    /**
     * A level's behavior pack scripts, while they run.
     * @param level - The level; left out, the default level.
     */
    public getScripts(level?: Level): LevelScripts | undefined {
        const id = (level ?? this.getWorldManager().getEntryLevel()).id;
        return this.scriptSlots.get(id)?.current;
    }

    /**
     * A level's scripts and the pack folders they came from, which the `prismarine:scripts` module
     * starts and stops.
     * @param level - The level; left out, the default level.
     * @internal
     */
    public getScriptSlot(level: Level = this.getWorldManager().getEntryLevel()): ScriptSlot<LevelScripts> {
        let slot = this.scriptSlots.get(level.id);
        if (slot === undefined) {
            slot = new ScriptSlot<LevelScripts>();
            this.scriptSlots.set(level.id, slot);
        }
        return slot;
    }

    /**
     * Reloads every level's behavior pack scripts, as Bedrock's `/reload` does: each pack
     * gets `system.beforeEvents.shutdown`, then runs again from its top level. It reads the pack
     * list again first, so an addon installed or removed since joins or leaves; when the list
     * changed, the scripts close and load again from the new one. Reloads run one at a time.
     * Before the scripts module has started, it does nothing.
     *
     * @param options - `restart` closes and loads the scripts even when the list is the same,
     *   which reads each pack's manifest again; an addon replaced in place needs it.
     */
    public async reloadScripts(options: { readonly restart?: boolean } = {}): Promise<void> {
        const reloads = this.getWorldManager()
            .getLevels()
            .map((level) =>
                this.getScriptSlot(level).reload(
                    () => this.getWorldPackDirectories(),
                    (packs) => startLevelScripts(this, level, packs, { autoAttach: false }),
                    options
                )
            );
        if ((await Promise.all(reloads)).includes(true)) this.logger.info('Script files have been reloaded.');
    }

    /**
     * The server's addons: what `addons.json` and `addons.lock.json` beside `config.json` record,
     * installed under `addons/`. The console's `addon` command runs through it.
     */
    public getAddons(): AddonManager {
        this.addons ??= new AddonManager({
            directory: cwd(),
            cwd: process.cwd(),
            serverVersion: serverVersion(),
            log: {
                info: (message) => this.logger.info(message),
                warn: (message) => this.logger.warn(message),
                error: (message) => this.logger.error(message)
            },
            // An update replaces an addon's folder in place, so the manifests are read again; a
            // `/reload` that changed no addon reloads the scripts in place, as it always has.
            reload: async (options) => {
                await this.reloadScripts(options);
                // A Java player takes a changed pack while they play; a Bedrock one when they next join.
                await this.updateJavaContent()
                    .then(() => this.networking.updateJavaResourcePacks())
                    .catch((error: unknown) => this.logger.error(error));
            },
            importWorld: ({ key, member, files }) =>
                this.worldManager.importLevel({
                    fallbackName: member === '' ? key : member.replace(/\.[^.]*$|\/$/, ''),
                    files
                })
        });
        return this.addons;
    }

    /**
     * The extensions the server runs, by kind, which `/plugins` and query report. It starts with
     * the installed addons; a loader for another kind registers its own source.
     */
    public getPlugins(): PluginRegistry {
        if (this.plugins === undefined) {
            this.plugins = new PluginRegistry();
            this.plugins.register(addonPluginSource(() => this.getAddons()));
        }
        return this.plugins;
    }

    /**
     * The behavior pack folders the default world loads: the ones `content-world-packs` names,
     * then each installed addon's, as {@link AddonManager.packDirectories} orders them.
     * @throws {Error} Before the content has been built.
     */
    public getWorldPackDirectories(): readonly string[] {
        return [...this.getContentSettings().worldPacks, ...this.getAddons().packDirectories()];
    }

    /** `java-content.json`, which the custom items' and blocks' assignments are kept in. */
    private getJavaContentAssignments(): JavaContentAssignments {
        this.javaContentAssignments ??= new JavaContentAssignments(
            path.join(cwd(), JAVA_CONTENT_FILE_NAME),
            this.logger
        );
        return this.javaContentAssignments;
    }

    /**
     * The custom items as Java clients see them, assigned their base items and model keys in
     * `java-content.json`, which {@link updateJavaContent} reads first.
     */
    public getJavaCustomItems(): JavaCustomItems {
        if (this.javaCustomItems === undefined) {
            const javaItems = javaItemTranslation();
            this.javaCustomItems = new JavaCustomItems(
                this.getJavaContentAssignments(),
                (identifier) => javaItems.toJava(identifier) !== undefined
            );
        }
        return this.javaCustomItems;
    }

    /**
     * The custom block states as Java clients see them, each a vanilla state it borrows, assigned in
     * `java-content.json`, which {@link updateJavaContent} reads first.
     */
    public getJavaCustomBlocks(): JavaCustomBlocks {
        this.javaCustomBlocks ??= new JavaCustomBlocks(this.getJavaContentAssignments());
        return this.javaCustomBlocks;
    }

    /**
     * Assigns the content's custom blocks and items that have no assignment yet, reading
     * `java-content.json` the first time, so the Java pack, the chunks and the stacks all draw them.
     * The console says how many custom block states found no state to borrow.
     */
    public async updateJavaContent(): Promise<void> {
        this.javaContentLoaded ??= this.getJavaContentAssignments().load();
        await this.javaContentLoaded;
        const content = this.getContent();
        const blocks = this.getJavaCustomBlocks();
        await blocks.update(customBlockStatesOf(content.blocks.types.values()));
        if (blocks.unplacedBlocks > 0)
            this.logger.warn(
                `${blocks.unplacedBlocks} custom blocks (${blocks.unplacedStates} states) found too few spare Java block states to borrow, so Java players see them as stone`
            );
        await this.getJavaCustomItems().update(content.items.types.values(), (identifier) =>
            blocks.blockModelOf(identifier)
        );
    }

    /**
     * The installed addons' resource packs converted for Java clients, built when they change and
     * kept under {@link JAVA_PACK_CACHE_DIRECTORY}.
     */
    public getJavaResourcePacks(): JavaResourcePacks {
        this.javaResourcePacks ??= new JavaResourcePacks({
            bedrock: () => this.getResourcePacks().packs(),
            items: () => this.getJavaCustomItems().models(),
            blocks: () => this.getJavaCustomBlocks().borrowedBlocks(),
            merges: () => this.config.getJavaResourcePackMerge(),
            readIcon: async (file) => new Uint8Array(await readFile(path.resolve(cwd(), file))),
            target: {
                release: this.getJavaReleases()[0]!.minecraftVersion,
                format: this.getJavaReleases()[0]!.resourcePackFormat
            },
            cacheDirectory: path.join(cwd(), ...JAVA_PACK_CACHE_DIRECTORY.split('/')),
            log: {
                info: (message) => this.logger.info(message),
                debug: (message) => this.logger.debug(message),
                warn: (message) => this.logger.warn(message)
            }
        });
        return this.javaResourcePacks;
    }

    /** The installed addons' resource packs, as the server sends them to Bedrock clients. */
    public getResourcePacks(): ServedResourcePacks {
        this.resourcePacks ??= new ServedResourcePacks(() => this.getAddons().resourcePacks(), {
            addonPacks: () => this.getAddons().hasAddonPacks(),
            worldFolder: () => this.getWorldManager().getEntryLevelFolder(),
            warn: (message) => this.logger.warn(message)
        });
        return this.resourcePacks;
    }

    public getWorldManager(): WorldManager {
        return this.worldManager;
    }

    /**
     * The portal travel service: where a trip through a portal lands and how an entity moves there.
     * @returns {DimensionTravel} The one instance shared by every world.
     */
    public getDimensionTravel(): DimensionTravel {
        return this.dimensionTravel;
    }

    /**
     * Returns this server's creative menu.
     * @returns {CreativeInventory} The menu, built from this server's own registries.
     */
    public getCreativeInventory(): CreativeInventory {
        return this.creativeInventory;
    }

    /**
     * Every content registry built from the pack stack.
     *
     * @returns {ServerContent} The content.
     * @throws When read before `Server.enable` has built it.
     */
    public getContent(): ServerContent {
        if (!this.content) throw new PrismarineServerErrors.ContentReadTooEarly();
        return this.content;
    }

    /**
     * Which client protocols the server accepts and which release its content comes from.
     *
     * @returns {ProtocolPolicy} The policy `protocol-window` and `protocol-content` resolve to.
     */
    public getProtocolPolicy(): ProtocolPolicy {
        return this.protocolPolicy;
    }

    /**
     * The vanilla content left out of this server's world, because `protocol-content` is
     * `oldest` and the oldest accepted release lacks it.
     *
     * @returns {WithheldContent} The identifiers, empty when the world holds the newest content.
     */
    public getWithheldContent(): WithheldContent {
        return this.withheld;
    }

    /**
     * Java Edition's English strings, which name what a Bedrock client has no string for.
     *
     * @returns {JavaEnglish} Translation key to text, empty when the cache has no strings.
     */
    public getJavaEnglish(): JavaEnglish {
        return (this.javaEnglish ??= loadJavaEnglish());
    }

    /**
     * The world the content acts through, for the interaction path.
     *
     * @returns {ServerWorldHandle} The handle.
     * @throws When read before `Server.enable` has built it.
     */
    public getContentWorld(): ServerWorldHandle {
        if (!this.contentWorld) throw new PrismarineServerErrors.ContentWorldReadTooEarly();
        return this.contentWorld;
    }

    /**
     * Whether {@link Server.getEntityRuntime} can answer, which it can once the pack stack is
     * built: it builds a dimension's runtime on first ask.
     * @returns {boolean} Whether the content world exists.
     */
    public hasEntityRuntime(): boolean {
        return this.contentWorld !== undefined;
    }

    /**
     * The data-driven entities of one world.
     *
     * Asking builds the world's content adapter if nothing has yet, so a world that
     * loads after the content was built still gets a runtime.
     *
     * Each level's dimension has its own: the runtime holds the store whose change log carries
     * the world's block writes, and two levels each have an Overworld.
     * @param {string} dimension - The namespaced dimension identifier.
     * @param {string} [level] - The `worlds.<name>` level, left out for the default level.
     * @returns {LiveEntityRuntime} The runtime for that world.
     */
    public getEntityRuntime(dimension: string, level?: string): LiveEntityRuntime {
        const world = this.getContentWorld();
        world.at(dimension, level);
        const runtime = world.entitiesAt(dimension, level);
        if (!runtime) throw new PrismarineServerErrors.NoEntityRuntime({ dimension });
        return runtime;
    }

    /**
     * The server's store players, by entity id, which every world's entity runtime shows and
     * runs. A player is filed when its entity first enters a store and forgotten when it leaves the
     * server.
     * @returns {StorePlayers} The store players.
     */
    public getStorePlayers(): StorePlayers {
        return this.entityRuntimes.players;
    }

    /**
     * Invalidates cached block reads held by one world's entity runtime.
     * @param dimension - The namespaced dimension identifier.
     * @param level - The world's level, or undefined for the default level.
     * @param chunkX - The changed chunk's x coordinate; omit both coordinates to clear all chunks.
     * @param chunkZ - The changed chunk's z coordinate.
     * @internal
     */
    public invalidateEntityBlockCaches(
        dimension: string,
        level: string | undefined,
        chunkX?: number,
        chunkZ?: number
    ): void {
        this.contentWorld?.entitiesAt(dimension, level)?.runtime.invalidateBlockCaches(chunkX, chunkZ);
    }

    /**
     * Replaces the content registries.
     *
     * For a test and for a plugin that composes its own stack. Hands over a whole build, not
     * a patch: a registry's numeric ids are positional, so a half-replaced content set would
     * leave the flattened tables indexed against a palette that no longer matches.
     * @param content - The build to run on from here.
     */
    public setContent(content: ServerContent): void {
        this.content = content;
        // The compiled functions came from the stack this build replaces, so
        // they go with it rather than outliving the pack that declared them.
        this.commandManager.setFunctionContent();
    }

    /**
     * Returns the logger.
     * @returns {LoggerBuilder} The logger.
     * @example
     * ```typescript
     * // Normal log:
     * server.getLogger().info('Hello, world!');
     * // Debug log:
     * server.getLogger().debug('Hello, world!');
     * // Error log:
     * server.getLogger().error(new Error('Hello World'));
     * ```
     */
    public getLogger(): Logger {
        return this.logger;
    }

    /**
     * Where anything that rolls for something gets its chance from.
     *
     * One source, reachable, rather than a `Math.random()` at each site: a drop table that is
     * handed its randomness can be rolled ten thousand times in a test and checked against the
     * odds it claims, and a plugin that wants a seeded server has somewhere to say so.
     * @returns {Random} the source of chance.
     */
    public getRandom(): Random {
        return this.random;
    }

    /** Captures every stateful random stream the server keeps between ticks. */
    public getReplayRandomState(): ServerReplayRandomState {
        if (!this.randomStateAvailable) {
            throw new PrismarineServerErrors.ConfiguredRandomNotSavable();
        }
        const content = this.getContent();
        const world = this.getContentWorld();
        return {
            version: 1,
            server: this.randomSource.saveState(),
            contentWorlds: world.saveRandomStates(),
            javaLoot: content.loot.saveRandomState(),
            bedrockLoot: content.equipmentLoot.saveRandomState(),
            commandSequences: this.commandManager.saveRandomSequenceState()
        };
    }

    /** Restores the saved random streams without changing any draw sites or their order. */
    public restoreReplayRandomState(state: unknown): void {
        if (
            typeof state !== 'object' ||
            state === null ||
            !('version' in state) ||
            !('server' in state) ||
            !('contentWorlds' in state) ||
            !('javaLoot' in state) ||
            !('bedrockLoot' in state) ||
            !('commandSequences' in state) ||
            state.version !== 1
        ) {
            throw new PrismarineServerErrors.InvalidServerReplayRandomState();
        }

        const content = this.getContent();
        const world = this.getContentWorld();
        const serverRandom = seededRandom(0);
        serverRandom.restoreState(state.server);
        content.loot.restoreRandomState(state.javaLoot);
        content.equipmentLoot.restoreRandomState(state.bedrockLoot);
        this.commandManager.restoreRandomSequenceState(state.commandSequences);
        world.restoreRandomStates(state.contentWorlds);
        this.randomSource = serverRandom;
        this.randomStateAvailable = true;
        this.random = () => this.randomSource.nextFloat();
    }

    /**
     * Replaces the source of chance.
     * @param {Random} random - what to roll with from now on.
     */
    public setRandom(random: Random): void {
        this.random = random;
        this.randomStateAvailable = false;
    }

    /**
     * Returns the packet registry.
     * @returns {PacketHandlerRegistry} The packet registry.
     */
    public getPacketHandlerRegistry(): PacketHandlerRegistry {
        return this.packetHandlerRegistry;
    }

    /**
     * Returns the raknet instance.
     * @returns {RakNetListener | undefined} The raknet instance.
     */
    public getRaknet(): RakNetListenerLike | undefined {
        return this.networking.getListener();
    }

    /**
     * The changes one world sends another, which the input step applies in the world each names.
     * @returns {WorldMessages} The messages.
     */
    public getWorldMessages(): WorldMessages {
        return this.worldMessages;
    }

    /**
     * The respawn searches deaths filed, whose answers the next input step applies.
     * @returns {RespawnRequests} The requests.
     */
    public getRespawnRequests(): RespawnRequests {
        return this.respawnRequests;
    }

    /**
     * Runs an intent the server makes on a player's behalf as the player's client's own, such as
     * the break of a block mined for a client that never reports one: an input intent applies in
     * the next input step, behind the inputs the client sent first.
     * @param session - The player's session.
     * @param intent - The intent.
     * @returns Settles once the intent was applied.
     */
    public holdIntent(session: PlayerSession, intent: Intent<IntentKind>): Promise<void> {
        return this.networking.holdIntent(session, intent);
    }

    /**
     * Returns the chat manager.
     * @returns {ChatManager} The chat manager.
     * @deprecated Resolve it through the kernel instead: `server.getKernel().get(chatToken)`,
     * with `chatToken` from `@jsprismarine/prismarine/modules/tokens`.
     */
    public getChatManager(): ChatManager {
        return this.kernel.get(chatToken);
    }

    /**
     * Returns the config.
     * @returns {Config} The config.
     * @example
     * ```typescript
     * console.log(server.getConfig().getMaxPlayers()); // 20
     * ```
     */
    public getConfig(): Config {
        return this.config;
    }

    /**
     * The editions this server speaks, which every version surface lists: Bedrock, Java when
     * `java-enabled` is on, then any the embedder passed as `protocolProviders`.
     * @returns The providers, in that order.
     */
    public getProtocolProviders(): readonly ProtocolProvider[] {
        return this.protocolProviders;
    }

    /**
     * Which packets the traffic log leaves out, from `log-excluded-packets`.
     *
     * Built once and kept: this is consulted for every packet in and out, and rebuilding the
     * set each time would put a config read on the hot path.
     * @returns {PacketLogFilter} the filter.
     */
    public getPacketLogFilter(): PacketLogFilter {
        this.packetLogFilter ??= new PacketLogFilter(this.config.getLogExcludedPackets());

        return this.packetLogFilter;
    }

    /**
     * Returns the console instance.
     * @returns {Console | undefined} The console instance.
     */
    public getConsole() {
        return this.console;
    }

    /**
     * Returns the sender the server speaks as in chat and command feedback.
     *
     * Unlike {@link getConsole}, this is present on a headless server too.
     */
    public getConsoleSender(): ConsoleSender {
        return this.consoleSender;
    }

    /**
     * Returns the permission manager.
     * @returns {PermissionManager} The permission manager.
     * @deprecated Resolve it through the kernel instead: `server.getKernel().get(permissionsToken)`,
     * with `permissionsToken` from `@jsprismarine/prismarine/modules/tokens`.
     */
    public getPermissionManager(): PermissionManager {
        return this.kernel.get(permissionsToken);
    }

    /**
     * Returns the ban manager.
     * @returns {BanManager} The ban manager.
     * @deprecated Resolve it through the kernel instead: `server.getKernel().get(bansToken)`,
     * with `bansToken` from `@jsprismarine/prismarine/modules/tokens`.
     */
    public getBanManager(): BanManager {
        return this.kernel.get(bansToken);
    }

    /** The allow list, which `allowlist.json` and the `allow-list` setting hold. */
    public getAllowList(): AllowList {
        return this.kernel.get(allowListToken);
    }

    /**
     * Returns this Prismarine instance.
     * @returns {Server} The Prismarine instance.
     */
    public getServer(): Server {
        return this;
    }

    /**
     * Returns the current Tick.
     * @returns {number} The current Tick.
     */
    public getTick(): number {
        return this.ticker.getTick();
    }

    /**
     * Returns the current TPS.
     * @returns {number} The current TPS.
     */
    public getTPS(): number {
        return this.ticker.getTPS();
    }

    /** The TPS averaged over the last 1, 5 and 15 minutes, the figures `/tps` reports. */
    public getTPSAverages(): number[] {
        return this.ticker.getTPSAverages();
    }

    /**
     * Returns how long a tick's work has been taking, in milliseconds, as a moving average
     * over the most recent ticks. It leaves out the sleep between ticks, so a healthy server
     * reads well under the 50 ms period. Zero until the first tick completes.
     */
    public getTickMs(): number {
        return this.ticker.getTickMs();
    }

    /**
     * Returns how long the last tick's work took, in milliseconds, without the sleep before the
     * next tick. Zero until the first tick completes.
     */
    public getLastTickMs(): number {
        return this.ticker.getLastTickMs();
    }

    /** The background generation limit the governor currently asks for, when it is running. */
    public getGenerationLimit(): number | undefined {
        return this.generationGovernor?.active;
    }

    /** The recent ticks' duration, lateness and phases. */
    public getTickRecorder(): TickRecorder {
        return this.ticker.recorder;
    }

    /**
     * Runs one tick now, for a harness that drives a server started with ticking disabled.
     *
     * Each call is exactly one tick, run to its end before this returns, so a replay takes the
     * same steps on any host. Activate {@link Server.getChunkCompletionQueue} first, or inputs and
     * finished chunks are applied when they arrive. See {@link ServerTicker.advance}.
     * @throws {Error} When the tick loop is running.
     */
    public advanceTick(): void {
        this.ticker.advance();
    }

    /** The handle `/tick` uses to change the tick rate, freeze the world, step it and sprint. */
    public getTickControl(): TickControl {
        return this.ticker;
    }
}

// A named export too, so the package root, which is this module, can be imported as `{ Server }`.
export { Server };
