/**
 * The e2e runner: builds the pinned client if needed, then runs compatible scenarios in
 * disposable suites that each own one JSPrismarine server and headless cinnabar client.
 *
 * ```
 * pnpm --filter @jsprismarine/client-e2e run e2e                         # every scenario
 * pnpm --filter @jsprismarine/client-e2e run e2e movement                # a selection
 * pnpm --filter @jsprismarine/client-e2e run e2e --concurrency 2 --record # parallel suites, with recordings
 * pnpm --filter @jsprismarine/client-e2e run e2e --retry                 # failed scenarios run once more
 * pnpm --filter @jsprismarine/client-e2e run e2e --run-skipped           # also the scenarios pin-skips.mts skips
 * pnpm --filter @jsprismarine/client-e2e run e2e --shard 2/4             # the second of four shares of the suites
 * pnpm --filter @jsprismarine/client-e2e run e2e --shard 2/4 --suite-times times.json # shares of similar recorded time
 * pnpm --filter @jsprismarine/client-e2e run e2e --showcase              # record the README's clips (see showcase.mts)
 * pnpm --filter @jsprismarine/client-e2e run e2e --showcase --world-cache dir # reuse or save the showcase's world
 * ```
 *
 * Evidence lands in `--artifacts` (default: a fresh temporary directory, printed at the end).
 * Exits 0 only when the client joins and every selected scenario the build does not skip passes.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

import {
    buildCommit,
    buildName,
    containsCommit,
    ensureCinnabar,
    parseTransport,
    readManifest,
    releasedProtocols,
    repoRoot
} from './cinnabar.mts';
import { CinnabarClient } from './client.mts';
import { startServer, UDP_PORTS_LAYOUTS } from './jsp-server.mts';
import { createMutex } from './mutex.mts';
import type { ScenarioResult } from './retry.mts';
import { mergeRetries, retrySuites } from './retry.mts';
import { respawnFromDeathScreen, sleep, standAt, untilPlayersOnline } from './scenario.mts';
import { pinSkips } from './pin-skips.mts';
import type { ScenarioWindow } from './scenario-coverage.mts';
import { buildScenarioCoverageMap } from './scenario-coverage.mts';
import { parseShard, shardSuites, weightByTimes } from './shard.mts';
import { cachedChunkDelivery } from './scenarios/cached-chunk-delivery.mts';
import type { ScenarioSuite } from './suites.mts';
import { suites } from './suites.mts';
import { showcasePrepareSuite, showcaseSuites } from './showcase.mts';
import { runQueued } from './suite-queue.mts';
import { applySkips, describeSkip, skipProblems } from './skips.mts';

// pnpm forwards the literal `--` separators it was given; drop them so flags stay flags.
const argv = process.argv.slice(2).filter((argument) => argument !== '--');

const { values, positionals } = parseArgs({
    args: argv,
    options: {
        record: { type: 'boolean', default: false },
        showcase: { type: 'boolean', default: false },
        'world-cache': { type: 'string' },
        retry: { type: 'boolean', default: false },
        'run-skipped': { type: 'boolean', default: false },
        artifacts: { type: 'string' },
        port: { type: 'string' },
        protocol: { type: 'string' },
        transport: { type: 'string' },
        'udp-ports': { type: 'string', default: 'shared' },
        'public-ip': { type: 'string' },
        'compression-algorithm': { type: 'string', default: 'snappy' },
        'raknet-worker': { type: 'boolean', default: true },
        concurrency: { type: 'string', default: '2' },
        shard: { type: 'string' },
        'suite-times': { type: 'string' }
    },
    allowPositionals: true,
    allowNegative: true
});

/**
 * The suites this run chooses from. `--showcase` swaps the e2e suites for the showcase's, whose
 * scenarios record the README's clips themselves.
 */
const catalog = values.showcase ? showcaseSuites : suites;
if (values['world-cache'] !== undefined && !values.showcase) {
    console.error('--world-cache is for --showcase runs; the e2e suites always start from a fresh world');
    process.exit(2);
}
/**
 * The showcase's noise world, generated once and reused, since generating it is most of a
 * showcase run. With an empty or missing directory, the run first plays
 * {@link showcasePrepareSuite}, which generates every spot the clips use and changes nothing, and
 * saves that world there. Each showcase suite then starts from a copy, so the fixtures its
 * scenarios build never reach the saved world and a rerun builds them on the same ground.
 */
const worldCache = values['world-cache'];
const worldCached = (): boolean =>
    worldCache !== undefined && fs.existsSync(worldCache) && fs.readdirSync(worldCache).length > 0;
const prepareWorld = worldCache !== undefined && !worldCached();
if (worldCache !== undefined) {
    console.log(
        prepareWorld
            ? `showcase world: generating, then saving to ${worldCache}`
            : `showcase world: reusing ${worldCache}`
    );
}
/** The world a suite's server starts from or saves to, when the run keeps the showcase's world. */
const suiteWorld = (suite: ScenarioSuite): { from?: string; saveTo?: string } | undefined => {
    if (worldCache === undefined) return undefined;
    // By name: applySkips hands the runner copies of the suites.
    if (suite.name === showcasePrepareSuite.name) return { saveTo: worldCache };
    // A preparation that failed saved nothing; the suite then generates its world as it goes.
    return worldCached() ? { from: worldCache } : undefined;
};
const allScenarios = catalog.flatMap((suite) => suite.scenarios);

/**
 * Whether Mojang's world generation data is on this machine. The `worldgen-spawn` suite boots a
 * noise-generated Overworld from it, and its server dies at startup without it. The E2E jobs do
 * not fetch it, because that is a JDK, a 62 MB jar and a data generator run, so a default run
 * leaves the suite out here rather than failing every job on a missing prerequisite.
 */
const worldgenDataReady = await (async (): Promise<boolean> => {
    try {
        const cache = await import('../../../packages/bedrock-data/utils/java/worldgen-cache.ts');
        const { resolveJavaRelease } = await import('../../../packages/bedrock-data/utils/java/release.ts');
        const source = await resolveJavaRelease([]);
        return cache.worldgenCacheComplete(cache.worldgenCachePaths(source.version));
    } catch {
        return false;
    }
})();
// Every scenario on the noise-generated world needs Mojang's data; without it they are skipped.
const needsWorldgen = new Set(
    allScenarios.filter((scenario) => scenario.serverOptions?.worldgenSpawn === true).map((scenario) => scenario.name)
);
if (!positionals.length && !worldgenDataReady) {
    for (const name of needsWorldgen)
        console.log(`${name}: skipped, the Java world generation data is not fetched on this machine`);
}
const requestedNames = positionals.length
    ? positionals
    : allScenarios.map((scenario) => scenario.name).filter((name) => !needsWorldgen.has(name) || worldgenDataReady);
const availableNames = new Set(allScenarios.map((scenario) => scenario.name));
const unknownNames = requestedNames.filter((name) => !availableNames.has(name));
if (unknownNames.length > 0) {
    console.error(`unknown scenario(s) '${unknownNames.join(', ')}'; available: ${[...availableNames].join(', ')}`);
    process.exit(2);
}
if (new Set(requestedNames).size !== requestedNames.length) {
    throw new Error('each scenario can only be selected once in a run');
}
const requested = new Set(requestedNames);
const selectedSuitesOfEveryShard = catalog
    .map((suite) => ({ ...suite, scenarios: suite.scenarios.filter((scenario) => requested.has(scenario.name)) }))
    .filter((suite) => suite.scenarios.length > 0);
const shard = values.shard === undefined ? undefined : parseShard(values.shard);
if (typeof shard === 'string') throw new Error(shard);
/**
 * Seconds per suite from an earlier run's `suite-times.json`, so the shards come out close in
 * time rather than in scenario count. Without the file, the split goes by scenario count.
 */
const suiteTimes = ((): Map<string, number> => {
    if (values['suite-times'] === undefined) return new Map();
    // Parsed JSON boundary: the file is what this runner wrote at the end of an earlier run.
    const parsed: unknown = JSON.parse(fs.readFileSync(values['suite-times'], 'utf8'));
    if (typeof parsed !== 'object' || parsed === null) throw new Error('--suite-times must hold a JSON object');
    return new Map(
        Object.entries(parsed).flatMap(([name, time]) =>
            typeof time === 'number' && Number.isFinite(time) && time >= 0 ? [[name, time] as const] : []
        )
    );
})();
// CI runs a shard per runner; see shard.mts for how the suites are split.
const shardSuitesRequested =
    shard === undefined
        ? selectedSuitesOfEveryShard
        : shardSuites(selectedSuitesOfEveryShard, shard, weightByTimes(suiteTimes, catalog));
// The preparation runs first: noise-world suites run one at a time, in this order.
const requestedSuites = prepareWorld ? [showcasePrepareSuite, ...shardSuitesRequested] : shardSuitesRequested;
if (shard !== undefined) {
    const names = requestedSuites.map((suite) => suite.name).join(', ') || 'no suites';
    console.log(`shard ${shard.index}/${shard.total}: ${names}`);
}

const artifacts = path.resolve(values.artifacts ?? fs.mkdtempSync(path.join(os.tmpdir(), 'jsp-e2e-')));
fs.mkdirSync(artifacts, { recursive: true });
if (requestedSuites.length === 0) {
    // CI's coverage check reads this to tell a shard with nothing to play from a run that covered
    // nothing.
    fs.writeFileSync(path.join(artifacts, 'empty-shard'), '');
    process.exit(0);
}
const playerName = 'jsp-e2e';
const persistentGameplayScreens = new Set(['Gameplay', 'Crosshair', 'Hud']);
const protocolVersion = values.protocol === undefined ? undefined : Number(values.protocol);
if (protocolVersion !== undefined && (!Number.isSafeInteger(protocolVersion) || protocolVersion <= 0)) {
    throw new Error('--protocol must be a positive integer');
}
const udpPorts = UDP_PORTS_LAYOUTS.find((layout) => layout === values['udp-ports']);
if (udpPorts === undefined) {
    throw new Error(`--udp-ports must be one of ${UDP_PORTS_LAYOUTS.join(', ')}, not ${values['udp-ports']}`);
}
const compressionAlgorithm = (() => {
    switch (values['compression-algorithm']) {
        case 'zlib':
        case 'snappy':
        case 'none':
            return values['compression-algorithm'];
        default:
            throw new Error('--compression-algorithm must be zlib, snappy, or none');
    }
})();
const concurrency = Number(values.concurrency);
if (!Number.isSafeInteger(concurrency) || concurrency <= 0) {
    throw new Error('--concurrency must be a positive integer');
}
const requestedPort = values.port === undefined ? undefined : Number(values.port);
if (
    requestedPort !== undefined &&
    (!Number.isSafeInteger(requestedPort) || requestedPort < 1 || requestedPort > 65535)
) {
    throw new Error('--port must be an integer from 1 to 65535');
}
if (requestedPort !== undefined && concurrency > 1 && requestedSuites.length > 1) {
    throw new Error('--port can only be used with one suite at a time; use --concurrency 1');
}

/** Prints what is wrong with the declared skips and stops the run, or does nothing when they hold. */
const exitOnSkipProblems = (problems: readonly string[]): void => {
    if (problems.length === 0) return;
    console.error(`src/pin-skips.mts has ${problems.length} problem(s):`);
    for (const problem of problems) console.error(`  ${problem}`);
    process.exit(2);
};
const runSkipped = values['run-skipped'];
const skipContext = {
    // The skips name e2e scenarios, so they are checked against those even in a showcase run.
    scenarios: suites.flatMap((suite) => suite.scenarios.map((scenario) => scenario.name)),
    versions: readManifest().versions,
    // Running a stale skip is how its fix is confirmed before the skip is deleted, so neither
    // pass below may stop the run over one: a skip whose `fixedIn` is its own commit is stale to
    // the first pass already, before the build is known.
    allowStale: runSkipped
};
exitOnSkipProblems(skipProblems(pinSkips, skipContext));

console.log('ensuring the pinned cinnabar build (the first run clones and compiles it)...');
const cinnabar = ensureCinnabar(
    protocolVersion,
    values.transport === undefined ? undefined : parseTransport(values.transport)
);
const { transport } = cinnabar.pin;
// The server accepts the newest release alone unless its window says otherwise, so the window
// reaches back to the client's release through every newer one the server has, pinned in
// cinnabar.json or not.
const protocolWindow = releasedProtocols().filter((protocol) => protocol >= cinnabar.target.wireProtocol).length;
console.log(
    `client targets Bedrock ${cinnabar.target.gameVersion} (protocol ${cinnabar.target.wireProtocol}) over ${transport}`
);

// Only the checkout knows the build's history, so a skip whose build already has its fix is
// caught here, not in the unit tests. The build is the checkout's own commit, which a
// `JSP_CINNABAR_PATH` checkout need not share with the pin, so the skips are the ones for it.
const commit = buildCommit(cinnabar.pin, cinnabar.checkout);
exitOnSkipProblems(
    skipProblems(
        pinSkips.filter((skip) => skip.commit === commit),
        {
            ...skipContext,
            contains: (descendant, ancestor) => containsCommit(cinnabar.checkout, descendant, ancestor)
        }
    )
);
const { suites: selectedSuites, skipped } = applySkips(requestedSuites, pinSkips, commit, runSkipped);
for (const skip of skipped) {
    console.log(
        runSkipped
            ? `${skip.scenario}: running despite its skip on cinnabar ${buildName(commit)} (--run-skipped)`
            : `${skip.scenario}: skipped on cinnabar ${buildName(commit)} (protocol ${cinnabar.pin.protocol})`
    );
    for (const line of describeSkip(skip).split('\n')) console.log(`${skip.scenario}:   ${line}`);
}
const skippedCount = runSkipped ? 0 : skipped.length;

const serverLogs: string[] = new Array(selectedSuites.length);
/** The coverage snapshots each scenario ran between, when the run collects coverage. */
const coverageWindows: ScenarioWindow[] = [];

/**
 * Lets one scenario at a time, across every suite, run clients beside its suite's own.
 *
 * Each client renders on the CPU in CI, and a fresh one's loading screen is the costliest thing
 * it does. With two suites, two scenarios each bringing an observer in at once put four clients
 * on the runner's four cores, and both observers' loading screens ran past their two minutes on
 * protocol 2193, where one alone takes about eighty seconds. A scenario takes its turn before it
 * launches its first additional client and gives it back once they are closed, so the budgets
 * its joins get start when the runner has room for them.
 */
const additionalClientTurns = createMutex();

/**
 * The stone floor scenarios stand on at 0.5 64 0.5. Movement travels about twelve blocks in three
 * seconds; the floor runs under its full path so cleanup can respawn a player that finishes the
 * scenario away from the spawn pad.
 */
const scenarioFloor = 'fill -2 63 -2 2 63 20 minecraft:stone';

const resetBetweenScenarios = async (
    server: Awaited<ReturnType<typeof startServer>>,
    client: CinnabarClient,
    noiseWorld: boolean
): Promise<void> => {
    // Creative until the player stands on the floor again: a scenario can finish far from the spawn
    // pad, where the floor is not loaded and the pad is not there yet, and a survival player
    // teleported above nothing falls a hundred blocks to their death. It comes first, so a player
    // still falling when the scenario ends does not die on landing while the reset closes its
    // screens.
    server.command(`gamemode creative ${playerName}`);
    await client.input({ release_all: true });
    await client.waitForScreenAbsent('Loading', 30_000);
    for (let attempt = 0; ; attempt += 1) {
        const screens = (await client.state()).screens;
        const visibleScreens = Array.isArray(screens)
            ? screens.filter(
                  (screen): screen is string =>
                      typeof screen === 'string' && screen !== 'Loading' && !persistentGameplayScreens.has(screen)
              )
            : [];
        if (visibleScreens.length === 0) break;
        if (attempt >= 4) {
            throw new Error(`client UI did not close before reset: ${visibleScreens.join(', ')}`);
        }
        if (visibleScreens.some((screen) => screen.includes('Death'))) {
            // A player who died respawns, so the rest of the suite still runs.
            await respawnFromDeathScreen(client, server);
        } else {
            await client.input({ press: ['Escape'], press_frames: 3 });
            await client.input({ release_all: true });
            await sleep(100);
        }
    }

    const reset = `e2e-reset-${Date.now()}`;
    const resetComplete = server.waitForLine(new RegExp(reset), 15_000);
    server.command(`clear ${playerName}`);
    server.command('kill @e[type=item]');
    // A noise world has terrain of its own at the spawn, which can stand above y 64; there the
    // player goes onto the ground instead of onto the flat world's floor.
    server.command(
        noiseWorld
            ? `execute in minecraft:overworld run spreadplayers 0 0 0 1 false ${playerName}`
            : `execute in minecraft:overworld run teleport ${playerName} 0.5 64 0.5`
    );
    server.command(`say ${reset}`);
    await resetComplete;
    // A scenario starts with the suite's player alone on the server. The extra clients the last
    // one started are closed, but the server keeps their players until their sessions time out,
    // and duplicate-login counted the observer movement-fanout had left as one of its own.
    await untilPlayersOnline(server, 1);
    // A scenario starts with the first hotbar slot selected and no control held, whatever the
    // one before it left behind.
    await client.input({ release_all: true });
    await client.input({ hotbar: 1 });
    await client.input({ look: { yaw: 0, pitch: 0, frames: 0 } });
    await client.waitFor('in_world', 30_000);
    await client.waitForScreenAbsent('Loading', 30_000);
    await client.waitFor({ chunks_loaded: { radius: 2 } }, 60_000);

    // Only now does the fill land, since the chunks it writes to are loaded around the player.
    if (!noiseWorld) {
        server.command(scenarioFloor);
        await standAt({ server, client, playerName }, { x: 0.5, y: 64, z: 0.5 });
    }
    const { dimension } = await client.state();
    if (![0, 'minecraft:overworld', 'Overworld'].some((value) => value === dimension)) {
        throw new Error(`client did not return to the overworld; dimension ${String(dimension)}`);
    }
    server.command(`gamemode survival ${playerName}`);
    await client.armInput();
};

/**
 * What a failed scenario leaves behind in the CI log: the client's own view of itself and the
 * server's recent warnings. The artifacts hold the full logs, but a failure that is read from
 * the job page alone should still say whether the server complained and where the client was.
 */
const reportFailureContext = async (
    server: { lines: string[] },
    client: CinnabarClient,
    scenario: string
): Promise<void> => {
    try {
        const { screens, dimension, in_world, feet, health, chunks_loaded } = await client.state();
        console.error(
            `${scenario}: client ${JSON.stringify({ screens, dimension, in_world, feet, health, chunks_loaded })}`
        );
    } catch (error) {
        console.error(`${scenario}: client state unavailable (${String(error)})`);
    }

    const noteworthy = server.lines
        .filter((line) => /\b(WARN|ERROR)\b/.test(line) && !/PermissionManager|BanManager|Can't keep up/.test(line))
        .slice(-8);
    for (const line of noteworthy) console.error(`${scenario}: server: ${line.slice(0, 240)}`);
};

/**
 * What the server logs when a chunk can be neither read nor generated: `World` for a chunk a
 * ticket asked for, and the chunk scheduler for one on its way to a player. Neither logs a chunk
 * a stopping generator refused.
 */
const FAILED_CHUNK = /Failed to load .*chunk|Failed to send chunk|Failed to flush a chunk batch/;

/**
 * Fails a scenario whose server could not load a chunk while it ran. The client never receives
 * that chunk, and a scenario that does not stand in it would otherwise pass.
 *
 * @param lines - The server lines the scenario's run printed.
 * @throws When any of them reports a chunk that failed to load.
 */
const assertNoChunkFailures = (lines: readonly string[]): void => {
    const failed = lines.filter((line) => FAILED_CHUNK.test(line));
    if (failed.length === 0) return;
    throw new Error(`the server failed to load or send ${failed.length} chunk(s): ${failed.slice(0, 3).join('; ')}`);
};

/** Whether the client has fallen out of the world, back to a menu, as when the server drops it. */
const clientLeftTheWorld = async (client: CinnabarClient): Promise<boolean> => {
    try {
        const state = await client.state();
        const screens = Array.isArray(state.screens) ? state.screens : [];
        return (
            state.in_world !== true ||
            screens.some((screen) => typeof screen === 'string' && /^Menu/.test(screen) && !/Death/.test(screen))
        );
    } catch {
        return true;
    }
};

/** Whether a suite plays on the noise-generated world, whose server takes the runner's spare cores. */
const playsNoiseWorld = (suite: ScenarioSuite): boolean =>
    suite.scenarios.some((scenario) => scenario.serverOptions?.worldgenSpawn === true);

const runSuite = async (suite: ScenarioSuite, index: number): Promise<ScenarioResult[]> => {
    let server: Awaited<ReturnType<typeof startServer>> | undefined;
    let client: CinnabarClient | undefined;
    const results: ScenarioResult[] = [];
    const worldgenSuite = playsNoiseWorld(suite);

    try {
        server = await startServer({
            port: requestedPort,
            compressionAlgorithm,
            raknetWorker: values['raknet-worker'],
            transport,
            udpPorts,
            protocolWindow,
            ...(values['public-ip'] === undefined ? {} : { publicIp: values['public-ip'] }),
            profile: suite.scenarios.some((scenario) => scenario.serverOptions?.profile === true),
            ...(suite.scenarios.some((scenario) => scenario.serverOptions?.preloadRadius !== undefined)
                ? {
                      preloadRadius: Math.max(
                          ...suite.scenarios.map((scenario) => scenario.serverOptions?.preloadRadius ?? 0)
                      )
                  }
                : {}),
            ...(suite.scenarios.some((scenario) => scenario.serverOptions?.naturalCowSpawning === true)
                ? { naturalCowSpawning: true }
                : {}),
            ...(worldgenSuite ? { worldgenSpawn: true } : {}),
            ...(suiteWorld(suite) === undefined ? {} : { world: suiteWorld(suite) }),
            ...(suite.scenarios.some((scenario) => scenario.serverOptions?.secondLevel === true)
                ? { secondLevel: true }
                : {}),
            addons: [...new Set(suite.scenarios.flatMap((scenario) => scenario.serverOptions?.addons ?? []))],
            addonConfigs: Object.assign(
                {},
                ...suite.scenarios.map((scenario) => scenario.serverOptions?.addonConfigs ?? {})
            ),
            ...(suite.scenarios.some((scenario) => scenario.serverOptions?.keepAliveInterval !== undefined)
                ? {
                      keepAliveInterval: Math.min(
                          ...suite.scenarios.map((scenario) => scenario.serverOptions?.keepAliveInterval ?? Infinity)
                      )
                  }
                : {}),
            files: Object.assign({}, ...suite.scenarios.map((scenario) => scenario.serverOptions?.files ?? {})),
            config: Object.assign({}, ...suite.scenarios.map((scenario) => scenario.serverOptions?.config ?? {}))
        });
        const suiteServer = server;
        console.log(`${suite.name}: server listening on 127.0.0.1:${suiteServer.port}`);
        // Scenarios that count or kill one kind of mob expect only the ones they summoned. With
        // the vanilla behavior pack on disk the spawn cycle fills the flat world with animals,
        // and a pig that wandered in outlives every swing at the summoned one. Only the suite
        // that tests natural spawning keeps the cycle.
        if (!suite.scenarios.some((scenario) => scenario.serverOptions?.naturalCowSpawning === true)) {
            const spawningOff = suiteServer.waitForLine(/spawn_mobs = false/, 15_000);
            suiteServer.command('gamerule spawn_mobs false');
            await spawningOff;
        }
        /** Starts a client and launches it; joining is left to the caller. */
        const launchClient = async (): Promise<CinnabarClient> => {
            const launched = await CinnabarClient.start(cinnabar.checkout, cinnabar.binaries.mcp);
            await launched.launch({
                userRoot: path.join(suiteServer.dir, 'client-user-root'),
                clientBinary: cinnabar.clientBinary,
                displayName: playerName,
                // A showcase scenario records its own clip, and it needs the recorded quality.
                recorded: values.record || values.showcase
            });
            return launched;
        };
        client = await launchClient();

        // A suite that boots the Java noise Overworld generates real terrain and runs the climate
        // spawn search before the first join, which took a minute on a developer machine and
        // longer than two minutes on a CI runner.
        const joinBudgetMs = worldgenSuite ? 360_000 : 120_000;
        const joined = suiteServer.waitForLine(new RegExp(`${playerName} joined the game`), joinBudgetMs);
        const measureChunkJoin = suite.scenarios.some((scenario) => scenario.name === cachedChunkDelivery.name);
        const connectStarted = performance.now();
        await client.connect(suiteServer.port, transport === 'nethernet');
        let playerSpawnMs: number | undefined;
        let radius2ChunkReadyMs: number | undefined;
        if (measureChunkJoin) {
            const deadline = Date.now() + 120_000;
            while (playerSpawnMs === undefined || radius2ChunkReadyMs === undefined) {
                const state = await client.state();
                const elapsed = performance.now() - connectStarted;
                if (state.in_world === true) playerSpawnMs ??= elapsed;
                const chunks = state.chunks;
                if (
                    typeof chunks === 'object' &&
                    chunks !== null &&
                    'loaded_columns' in chunks &&
                    typeof chunks.loaded_columns === 'number' &&
                    chunks.loaded_columns >= 25
                ) {
                    radius2ChunkReadyMs ??= elapsed;
                }
                if (Date.now() >= deadline) {
                    throw new Error(
                        `timed out measuring join stages: in_world=${String(playerSpawnMs)}, ` +
                            `radius-2 chunks=${String(radius2ChunkReadyMs)}`
                    );
                }
                if (playerSpawnMs === undefined || radius2ChunkReadyMs === undefined) await sleep(20);
            }
            await client.waitFor('in_world', 120_000);
            await client.waitFor({ chunks_loaded: { radius: 2 } }, 120_000);
        } else {
            await client.waitFor('in_world', joinBudgetMs);
        }
        await client.waitForScreenAbsent('Loading', joinBudgetMs);
        await joined;
        // The reset after each scenario lays the floor the next one stands on, so the first
        // scenario needs it laid here. A noise world's spawn is far from the floor and has ground
        // of its own, and laying it there would generate terrain the join did not ask for.
        if (!worldgenSuite) {
            await client.waitFor({ chunks_loaded: { radius: 2 } }, joinBudgetMs);
            const floorLaid = suiteServer.waitForLine(/e2e-floor-laid/, 15_000);
            suiteServer.command(scenarioFloor);
            suiteServer.command('say e2e-floor-laid');
            await floorLaid;
        }
        await client.armInput();
        console.log(`${suite.name}: join ok`);

        for (const [scenarioIndex, scenario] of suite.scenarios.entries()) {
            const scenarioArtifacts = path.join(artifacts, scenario.name);
            fs.mkdirSync(scenarioArtifacts, { recursive: true });
            const scenarioClients: CinnabarClient[] = [];
            // One turn per scenario, shared by its additional clients, so two launched together
            // do not wait on each other.
            let additionalClientTurn: Promise<() => void> | undefined;
            const takeAdditionalClientTurn = (): Promise<() => void> =>
                (additionalClientTurn ??= additionalClientTurns.acquire());
            let recordingStarted = false;
            try {
                if (values.record) {
                    await client.recordStart(path.join(scenarioArtifacts, 'run.mp4'));
                    recordingStarted = true;
                }
                // Each additional client gets its own user root, so two clients may share a name.
                const launchClient = async (displayName: string): Promise<CinnabarClient> => {
                    if (!/^[a-zA-Z0-9_-]{1,16}$/.test(displayName)) {
                        throw new Error(
                            'additional client names must be 1 to 16 letters, numbers, underscores, or hyphens'
                        );
                    }
                    await takeAdditionalClientTurn();
                    const additional = await CinnabarClient.start(cinnabar.checkout, cinnabar.binaries.mcp);
                    scenarioClients.push(additional);
                    const root =
                        scenarioClients.length === 1 ? displayName : `${displayName}-${scenarioClients.length}`;
                    await additional.launch({
                        userRoot: path.join(suiteServer.dir, `client-user-root-${root}`),
                        clientBinary: cinnabar.clientBinary,
                        displayName,
                        recorded: false
                    });
                    return additional;
                };
                const connectClient = async (displayName: string): Promise<CinnabarClient> => {
                    const additional = await launchClient(displayName);
                    await additional.connect(suiteServer.port, transport === 'nethernet');
                    return additional;
                };
                const firstLine = suiteServer.lines.length;
                const coverageStart = await suiteServer.snapshotCoverage();
                try {
                    await scenario.run({
                        server: suiteServer,
                        client,
                        connectClient,
                        launchClient,
                        connect: (additional) => additional.connect(suiteServer.port, transport === 'nethernet'),
                        createClient: async (displayName) => {
                            // Before the join's budget starts, which a wait for the turn must not spend.
                            await takeAdditionalClientTurn();
                            const additionalJoined = suiteServer.waitForLine(
                                new RegExp(`${displayName} joined the game`),
                                120_000
                            );
                            const additional = await connectClient(displayName);
                            await additional.waitFor('in_world', 120_000);
                            await additional.waitForScreenAbsent('Loading', 120_000);
                            await additionalJoined;
                            return additional;
                        },
                        playerName,
                        ...(playerSpawnMs === undefined ? {} : { playerSpawnMs }),
                        ...(radius2ChunkReadyMs === undefined ? {} : { radius2ChunkReadyMs }),
                        artifacts: scenarioArtifacts,
                        log: (message) => console.log(`${scenario.name}: ${message}`)
                    });
                } finally {
                    const coverageEnd = await suiteServer.snapshotCoverage();
                    if (coverageStart !== undefined && coverageEnd !== undefined) {
                        coverageWindows.push({ scenario: scenario.name, start: coverageStart, end: coverageEnd });
                    }
                }
                assertNoChunkFailures(suiteServer.lines.slice(firstLine));
                results.push({ name: scenario.name, ok: true, note: scenario.description });
                console.log(`${scenario.name}: ok (${scenario.description})`);
            } catch (error) {
                const note = error instanceof Error ? error.message : String(error);
                console.error(`${scenario.name}: FAILED`);
                console.error(error);
                await reportFailureContext(suiteServer, client, scenario.name);
                results.push({ name: scenario.name, ok: false, note });
                await client.screenshot(path.join(scenarioArtifacts, 'failure.png')).catch(() => {});
            } finally {
                if (recordingStarted) {
                    const recording = await client.recordStop().catch(() => undefined);
                    if (recording) console.log(`${scenario.name}: recording ${String(recording.path)}`);
                }
                // The turn goes back however the cleanup ends, and only once every additional
                // client is closed: the next scenario to take it launches clients of its own. A
                // log copy that throws, such as onto an artifact folder that is no longer
                // writable, therefore costs that one log and nothing else.
                try {
                    for (const [clientIndex, additional] of scenarioClients.entries()) {
                        try {
                            additional.keepLog(
                                path.join(scenarioArtifacts, `additional-${clientIndex + 1}.client.log`)
                            );
                        } catch (error: unknown) {
                            console.warn(
                                `${scenario.name}: additional client ${clientIndex + 1}'s log was not kept: ${String(error)}`
                            );
                        }
                    }
                    for (const additional of scenarioClients.reverse()) {
                        await additional.close().catch((error: unknown) => {
                            console.warn(`${scenario.name}: additional client cleanup failed: ${String(error)}`);
                        });
                    }
                } finally {
                    if (additionalClientTurn !== undefined) (await additionalClientTurn)();
                }
            }

            if (scenarioIndex < suite.scenarios.length - 1) {
                try {
                    try {
                        await resetBetweenScenarios(server, client, worldgenSuite);
                    } catch (error) {
                        // A client the server dropped under load is not a failure of the next
                        // scenarios: bring a fresh one in and reset again. Any other reset failure
                        // is still a failure.
                        if (!(await clientLeftTheWorld(client))) throw error;
                        console.warn(`${suite.name}: the client left the world (${String(error)}); rejoining`);
                        await client.close().catch(() => {});
                        client = await launchClient();
                        const rejoined = suiteServer.waitForLine(new RegExp(`${playerName} joined the game`), 120_000);
                        await client.connect(suiteServer.port, transport === 'nethernet');
                        await client.waitFor('in_world', 120_000);
                        await client.waitForScreenAbsent('Loading', 120_000);
                        await rejoined;
                        await resetBetweenScenarios(server, client, worldgenSuite);
                    }
                } catch (error) {
                    const note = `suite reset failed: ${error instanceof Error ? error.message : String(error)}`;
                    console.error(`${suite.name}: ${note}`);
                    for (const remaining of suite.scenarios.slice(scenarioIndex + 1)) {
                        results.push({ name: remaining.name, ok: false, note: `not run because ${note}` });
                    }
                    break;
                }
            }
        }
    } catch (error) {
        const note = `suite setup failed: ${error instanceof Error ? error.message : String(error)}`;
        console.error(`${suite.name}: ${note}`);
        console.error(error);
        for (const scenario of suite.scenarios) {
            if (!results.some((result) => result.name === scenario.name))
                results.push({ name: scenario.name, ok: false, note });
        }
    } finally {
        client?.keepLog(path.join(artifacts, `${suite.name}.client.log`));
        await client?.close().catch((error: unknown) => {
            console.warn(`${suite.name}: client cleanup failed: ${String(error)}`);
        });
        if (server) {
            const captureProfile = suite.scenarios.some((scenario) => scenario.serverOptions?.profile === true);
            await server.stop().catch((error: unknown) => {
                console.warn(`${suite.name}: server cleanup failed: ${String(error)}`);
            });

            const log = `${server.lines.join('\n')}\n`;
            serverLogs[index] = `=== ${suite.name} ===\n${log}`;
            fs.writeFileSync(path.join(artifacts, `${suite.name}.server.log`), log);
            if (captureProfile) {
                const profileDirectory = path.join(server.dir, 'profiles');
                const profile = fs.existsSync(profileDirectory)
                    ? fs.readdirSync(profileDirectory).find((name) => name.endsWith('.trace.json'))
                    : undefined;
                if (profile === undefined) {
                    console.warn(`${suite.name}: no server timing trace was produced`);
                } else {
                    const source = path.join(profileDirectory, profile);
                    const saved = path.join(artifacts, `${suite.name}.trace.json`);
                    fs.copyFileSync(source, saved);
                    const trace = JSON.parse(fs.readFileSync(source, 'utf8')) as {
                        traceEvents: Array<{ args?: Record<string, number>; name?: string; ph?: string }>;
                    };
                    const samples = trace.traceEvents.filter(
                        (event) => event.ph === 'C' && event.name === 'Server.chunkCompletions.queue'
                    );
                    const latest = samples.at(-1)?.args;
                    if (latest !== undefined) {
                        console.log(
                            `${suite.name}: completion profile ${saved}; samples=${samples.length}, ` +
                                `worker results=${latest.workerResults}, worker CPU=${latest.workerResultCpuMs?.toFixed(2)} ms, ` +
                                `lighting=${latest.chunkLighting}, lighting CPU=${latest.chunkLightingCpuMs?.toFixed(2)} ms, ` +
                                `max queue age=${latest.maxQueueAgeMs?.toFixed(2)} ms, peak pending=${latest.peakPending}`
                        );
                    }
                }
                fs.rmSync(server.dir, { recursive: true, force: true });
            }
        }
    }

    return results;
};

/**
 * How long each suite took, boot and join included, in seconds. Written to `suite-times.json` for
 * the next run's `--suite-times`. A weight for splitting suites across runners, not a measurement
 * of anything: the same suite takes a different time on every runner.
 */
const suiteSeconds = new Map<string, number>();

/**
 * Runs suites `concurrency` at a time, one noise-world suite at most. `firstIndex` numbers their
 * server logs after earlier runs'.
 */
const runSuites = async (toRun: readonly ScenarioSuite[], firstIndex: number): Promise<ScenarioResult[]> => {
    const resultsBySuite = await runQueued(toRun, concurrency, playsNoiseWorld, async (suite, index) => {
        const started = performance.now();
        const suiteResults = await runSuite(suite, firstIndex + index);
        // The first run of a suite only: a retry plays a suite's failed scenarios alone.
        if (!suiteSeconds.has(suite.name)) suiteSeconds.set(suite.name, (performance.now() - started) / 1000);
        return suiteResults;
    });
    return resultsBySuite.flat();
};

const firstResults = await runSuites(selectedSuites, 0);
// `--retry` runs each failed scenario once more, on a fresh server and client. One that passes
// then is flaky, not broken: the run passes, and the summary and a warning name it.
const toRetry = values.retry ? retrySuites(selectedSuites, firstResults) : [];
if (toRetry.length > 0) {
    const names = toRetry.flatMap((suite) => suite.scenarios.map((scenario) => scenario.name));
    console.log(`retrying ${names.length} failed scenario(s): ${names.join(', ')}`);
}
const results = mergeRetries(firstResults, await runSuites(toRetry, selectedSuites.length));
for (const result of results) {
    if (!result.retried) continue;
    const message = `${result.name} failed, then passed when run again. ${result.note}`.replaceAll('\n', ' ');
    console.warn(process.env.GITHUB_ACTIONS ? `::warning title=Flaky client e2e scenario::${message}` : message);
}
const failures = results.filter((result) => !result.ok).length;
const passed = results.length - failures;
if (runSkipped) {
    for (const skip of skipped) {
        if (results.find((result) => result.name === skip.scenario)?.ok !== true) continue;
        console.log(
            `${skip.scenario}: passed on cinnabar ${buildName(commit)} despite its skip; ` +
                'delete the skip from src/pin-skips.mts if it passes reliably'
        );
    }
}
fs.writeFileSync(path.join(artifacts, 'server.log'), serverLogs.filter(Boolean).join('\n'));
fs.writeFileSync(
    path.join(artifacts, 'suite-times.json'),
    `${JSON.stringify(Object.fromEntries([...suiteSeconds].map(([name, seconds]) => [name, Math.round(seconds)])))}\n`
);
// Which server functions each scenario ran, so a later change can run only the scenarios it reaches.
if (process.env.NODE_V8_COVERAGE && coverageWindows.length > 0) {
    const map = buildScenarioCoverageMap(process.env.NODE_V8_COVERAGE, coverageWindows, repoRoot);
    fs.writeFileSync(path.join(artifacts, 'scenario-coverage.json'), `${JSON.stringify(map)}\n`);
    console.log(
        `scenario coverage: ${map.scenarios.length} scenarios across ${Object.keys(map.files).length} source files`
    );
}
// On GitHub Actions, put the verdicts on the run's summary page beside the uploaded artifacts.
if (process.env.GITHUB_STEP_SUMMARY) {
    const escape = (text: string): string => text.replaceAll('|', '\\|').replaceAll('\n', ' ');
    const rows = [
        ...results.map(
            (result) =>
                `| ${result.name} | ${result.retried ? 'pass on retry' : result.ok ? 'pass' : 'FAIL'} | ${escape(result.note)} |`
        ),
        ...(runSkipped ? [] : skipped).map(
            (skip) =>
                `| ${skip.scenario} | skipped | ${escape(`${skip.reason.client} ${skip.reason.server}`)} ` +
                `${skip.references.map((reference) => `[${escape(reference)}](${reference})`).join(', ')} |`
        )
    ];
    fs.appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        [
            `## Client e2e (cinnabar ${cinnabar.target.gameVersion}, protocol ${cinnabar.target.wireProtocol}, ${transport})`,
            '',
            `${passed} passed, ${failures} failed, ${skippedCount} skipped on cinnabar ${buildName(commit)}.`,
            '',
            '| scenario | result | note |',
            '| --- | --- | --- |',
            ...rows,
            ''
        ].join('\n')
    );
}
console.log(`artifacts: ${artifacts}`);
console.log(`e2e: ${passed} passed, ${failures} failed, ${skippedCount} skipped`);
process.exit(failures === 0 ? 0 : 1);
