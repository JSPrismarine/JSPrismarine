/**
 * The Bedrock half of the capture job: boots the pinned Bedrock Dedicated Server, asks it
 * everything it will answer, and writes the goldens under `src/jsp/v<protocol>/`.
 *
 * This is step 4 of [the pipeline](../../../../docs/plans/data-driven-vanilla.md), the one that
 * runs on a version bump and weekly rather than on every build. `dump:java` is its Java
 * counterpart; it writes `src/jsp/java/<release>/`, keyed by Java Edition release rather than
 * Bedrock protocol version.
 *
 * The passes, each a fresh world in the same staged server:
 *
 * - `dump` runs the dump behavior pack and writes one JSON file per Script API table into
 *   `src/jsp/v<protocol>/bedrock/`;
 * - `refworld` generates the reference region with a fixed seed and reduces the save to
 *   `src/jsp/v<protocol>/reference_world.json`, which `packages/parity/` compares a generator
 *   against;
 * - `packets` logs a client in and records what the server sends every joining client, which
 *   is `packages/client/tools/capture-server-data.mjs`;
 * - `palette` runs the two halves of the block palette capture and writes
 *   `packages/minecraft/datagen/snapshot/v<protocol>/block-palette.json`;
 * - `commands` types the lines in `commands.ts` at the console and records how the server
 *   answers each, in `src/jsp/v<protocol>/command_answers.json`;
 * - `exchanges` drives a client through every exchange scenario in
 *   `packages/client/src/exchanges/scenarios.ts` and records what the server sent in answer, in
 *   `src/jsp/v<protocol>/exchanges/`, which `packages/parity/` replays JSPrismarine against.
 *
 * ```sh
 * pnpm --filter @jsprismarine/bedrock-data run dump:bedrock
 * pnpm --filter @jsprismarine/bedrock-data run dump:bedrock --pass refworld
 * pnpm --filter @jsprismarine/bedrock-data run dump:bedrock --protocol 2225
 * ```
 *
 * `sources.json` pins one server per Bedrock protocol version. `--protocol <n>` captures a
 * version other than its `defaultProtocolVersion`; the server for that version has to be in
 * the cache already, which `fetch:sources --protocol <n>` puts there.
 *
 * Mojang publishes the server for Linux x86-64 and Windows, and `sources.json` pins the Linux
 * zip. On a Linux x86-64 host the capture starts it directly; anywhere else it starts the same
 * staged copy inside a Linux x86-64 container, which `runner.ts` selects and explains. The
 * server is a proprietary binary either way: it is copied into a run directory of this job's
 * own, started from outside it with every path passed as an argument, and the extracted archive
 * is never written to.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

import { bedrockServerPath } from '../fetch/bds.ts';
import { bdsDescriptor, loadBdsData, selectBdsVersion } from '../fetch/manifest.ts';
import { PASSES, dumpArgs, selectPasses } from './cli.ts';
import type { Pass } from './cli.ts';
import { COMMAND_PROBES, readCommandAnswer } from './commands.ts';
import type { CommandAnswer } from './commands.ts';
import { describePending, sessionVerdict, VERIFY_INTERVAL_MS } from './completion.ts';
import type { PendingChunk } from './completion.ts';
import { hostNodeArgs } from './host.ts';
import { DUMP_EXPERIMENTS, writeDumpPack } from './pack.ts';
import { renderLevelDat } from './levelDat.ts';
import { spawnProbe } from './probe.ts';
import { assertComplete, collectDumpTables } from './protocol.ts';
import { blockBounds, REFERENCE_DIMENSION, REFERENCE_REGION, REFERENCE_SEED, tileRegion } from './region.ts';
import type { ReferenceRegion } from './region.ts';
import { waitForPortToClear } from './lingering.ts';
import { launcherForHost } from './runner.ts';
import type { ServerLauncher } from './runner.ts';
import { READY_LINE, stageServer, startServer } from './server.ts';
import type { StagedServer } from './server.ts';
import { readPendingChunks, readReferenceWorld } from './world.ts';

const packageDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const repositoryRoot = resolve(packageDirectory, '../..');
const cacheRoot = join(repositoryRoot, 'node_modules/.cache/jsprismarine');
const jspRoot = join(packageDirectory, 'src/jsp');

/**
 * How long each stage may take on a native run before the job gives up and says which one
 * stalled. {@link TIMEOUTS} is this, stretched by whatever the chosen runner costs.
 */
const NATIVE_TIMEOUTS = {
    /** From spawn to the engine accepting commands. */
    boot: 180_000,
    /** The dump pack walking every registry. */
    dump: 900_000,
    /** Generating the reference region, which has no published throughput figure. */
    reference: 2_400_000,
    /** A clean shutdown, after which the process is killed. */
    stop: 120_000
};

const { values } = parseArgs({
    args: dumpArgs(process.argv.slice(2)),
    options: {
        pass: { type: 'string', multiple: true },
        /** Copy the server archive again even when the run directory already holds one. */
        force: { type: 'boolean', default: false },
        /** Which pinned server to capture. Defaults to the manifest's `defaultProtocolVersion`. */
        protocol: { type: 'string' },
        /** Where the capture writes. Defaults to the captured version's `src/jsp/v<protocol>`. */
        out: { type: 'string' }
    }
});

const requested = selectPasses(values.pass);

// ---------------------------------------------------------------------------
// The pinned server
// ---------------------------------------------------------------------------

const launcher: ServerLauncher = launcherForHost(spawnProbe);

/** The stage budgets for this run, sized for the runner that was chosen. */
const TIMEOUTS = {
    boot: NATIVE_TIMEOUTS.boot * launcher.timeoutScale,
    dump: NATIVE_TIMEOUTS.dump * launcher.timeoutScale,
    reference: NATIVE_TIMEOUTS.reference * launcher.timeoutScale,
    stop: NATIVE_TIMEOUTS.stop * launcher.timeoutScale
};

// `--rm` covers an ordinary exit; a Ctrl+C kills the CLI and leaves the container behind.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
        launcher.cleanup();
        process.exit(130);
    });
}

const bdsData = await loadBdsData(join(packageDirectory, 'sources.json'));
const requestedProtocol = values.protocol === undefined ? undefined : Number(values.protocol);
if (requestedProtocol !== undefined && !Number.isInteger(requestedProtocol))
    throw new Error('--protocol needs a Bedrock protocol version, such as --protocol 2193');
const { protocolVersion, version: pinnedServer } = selectBdsVersion(bdsData, requestedProtocol);
const bds = bdsDescriptor(bdsData, protocolVersion);

// One directory per protocol version, so a capture of a second version lands beside the
// first rather than overwriting it. `utils/build.js` re-exports one of them unversioned.
const outDirectory = values.out === undefined ? join(jspRoot, `v${protocolVersion}`) : resolve(values.out);

const unpacked = await bedrockServerPath(protocolVersion);

if (!existsSync(join(unpacked, 'bedrock_server'))) {
    throw new Error(
        `${unpacked} holds no bedrock_server. Run ` +
            '`pnpm --filter @jsprismarine/bedrock-data run fetch:sources ' +
            `--protocol ${protocolVersion}\` first, or set ` +
            `${bds.envOverride} to an unpacked server of version ${pinnedServer.serverVersion}.`
    );
}

const runRoot = join(cacheRoot, 'bds-run', bds.version);
await mkdir(outDirectory, { recursive: true });

/** `Pass 2 of 5`, read off the pass list so a new pass renumbers the rest. */
const passLabel = (pass: Pass): string => `Pass ${PASSES.indexOf(pass) + 1} of ${PASSES.length}`;

const writeJson = async (path: string, value: unknown, indent = 0): Promise<void> => {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, `${JSON.stringify(value, undefined, indent)}\n`);
    console.log(`Wrote ${path}`);
};

/**
 * Flushes every loaded chunk to the world database and reports which chunks of the given tiles
 * the save does not hold fully generated, while the server keeps running.
 *
 * `save hold` starts the flush, `save query` answers once the files are consistent on disk, the
 * database is read while the engine is not writing it, and `save resume` lets it write again.
 */
const flushAndVerify = async (
    server: ReturnType<typeof startServer>,
    databasePath: string,
    tiles: readonly ReferenceRegion[]
): Promise<PendingChunk[]> => {
    const from = server.lines.length;
    server.send('save hold');
    const deadline = Date.now() + TIMEOUTS.stop;
    for (;;) {
        const at = server.lines.length;
        server.send('save query');
        try {
            await server.waitForLine((line) => line.includes('Data saved'), 'the held save to finish', 2_000, at);
            break;
        } catch (error) {
            if (Date.now() >= deadline) throw error;
        }
    }
    try {
        return await readPendingChunks(databasePath, tiles);
    } finally {
        server.send('save resume');
        await server.waitForLine(
            (line) => line.includes('Changes to the world are resumed'),
            'the save to resume',
            TIMEOUTS.stop,
            from
        );
    }
};

/** Boots the staged server, waits for a marker, stops it cleanly and returns its output. */
const capture = async (
    staged: StagedServer,
    marker: (line: string) => boolean,
    what: string,
    timeoutMs: number
): Promise<string[]> => {
    const server = startServer({
        // Nothing connects to the server in these passes; they drive it over its console alone.
        ...launcher.launch(staged.root),
        cwd: staged.root,
        onLine: (line) => {
            // Progress, not the rows: those are read off the collected lines afterwards.
            if (
                !line.includes('DUMP ') ||
                line.includes('DUMP begin') ||
                line.includes('DUMP end') ||
                line.includes('DUMP errors {"table":"reference-tiles"')
            ) {
                console.log(`  ${line}`);
            }
        }
    });

    try {
        await server.waitForLine((line) => line.includes(READY_LINE), 'the ready line', TIMEOUTS.boot);
        await server.waitForLine(marker, what, timeoutMs);
        // A killed server never writes its world, so the stop is part of every pass.
        const status = await server.stop(TIMEOUTS.stop);
        if (status !== 0) console.warn(`The server exited with status ${status} after ${what}.`);
        return [...server.lines];
    } finally {
        // A stop that timed out kills the CLI rather than the container it started.
        launcher.cleanup();
    }
};

// ---------------------------------------------------------------------------
// Pass: the Script API tables
// ---------------------------------------------------------------------------

const runDumpPass = async (): Promise<void> => {
    console.log(`${passLabel('dump')}: the dump pack`);
    const staged = await stageServer({
        unpacked,
        root: runRoot,
        force: values.force,
        levelName: 'jsp-dump',
        // The dump pack spawns and reads blocks, which needs the world generated beside it.
        properties: { 'level-seed': REFERENCE_SEED, 'view-distance': '4' }
    });
    await writeDumpPack(staged.root, staged.worldDirectory, 'dump');
    // `server.properties` has no key for an experiment, so the world starts from a `level.dat`
    // that has the Beta APIs on; the seed still comes from `level-seed`.
    await writeFile(
        join(staged.worldDirectory, 'level.dat'),
        renderLevelDat({ experiments: DUMP_EXPERIMENTS, generator: 1 })
    );

    const lines = await capture(staged, (line) => line.includes('DUMP end '), 'the dump pack to finish', TIMEOUTS.dump);
    const dumped = collectDumpTables(lines);
    const summary = assertComplete(dumped);

    for (const [table, rows] of [...dumped.tables].sort(([a], [b]) => (a < b ? -1 : 1))) {
        await writeJson(join(outDirectory, 'bedrock', `${table}.json`), {
            $comment: [
                `The \`${table}\` table of the Bedrock capture, one row per entry as the engine`,
                'reported it. Written by `pnpm --filter @jsprismarine/bedrock-data run dump:bedrock`',
                'from the Script API of the pinned Bedrock Dedicated Server; never edit by hand.'
            ],
            minecraftVersion: pinnedServer.serverVersion,
            rows
        });
    }
    console.log(`  ${summary.rows} rows, ${summary.errors} entries the engine refused.`);
};

// ---------------------------------------------------------------------------
// Pass: the reference world
// ---------------------------------------------------------------------------

/**
 * Generates the reference region and returns only once every chunk of it is fully generated on
 * disk, booting the server again as often as that takes.
 *
 * The completion signal is the saved database and nothing else. `createTickingArea` resolves on
 * registration, `dimension.getBlock` answers for chunks the generator has barely started on, and
 * a running engine serializes loaded chunks on its own slow cadence, so no live signal can be
 * trusted. What can be trusted: a clean stop writes every loaded chunk, and each chunk's
 * finalized-state record says whether generation and population finished. So this pass creates
 * the ticking areas over the console — the command's limit is ten areas of a hundred chunks,
 * enough for the whole region at once, where the Script API's per-pack budget is not — polls a
 * flushed save for a progress lower bound, stops the server once that stops moving, verifies the
 * save offline, and boots another session for whatever is left. Ticking areas persist in the
 * world, so a later session resumes exactly where the save ended.
 */
const generateReferenceRegion = async (staged: StagedServer): Promise<void> => {
    const tiles = tileRegion(REFERENCE_REGION);
    const total = REFERENCE_REGION.chunksX * REFERENCE_REGION.chunksZ;
    const databasePath = join(staged.worldDirectory, 'db');
    const started = Date.now();

    for (let session = 1; ; session++) {
        console.log(`  Session ${session}: generating the reference region`);
        const server = startServer({
            ...launcher.launch(staged.root),
            cwd: staged.root,
            onLine: (line) => console.log(`  ${line}`)
        });
        try {
            await server.waitForLine((line) => line.includes(READY_LINE), 'the ready line', TIMEOUTS.boot);
            for (const [index, tile] of tiles.entries()) {
                const { from, to } = blockBounds(tile);
                // Session 1 creates the areas; later sessions re-send and the engine refuses
                // the duplicate names, which costs a log line each and nothing else.
                server.send(`tickingarea add ${from[0]} 0 ${from[1]} ${to[0]} 0 ${to[1]} jsp-ref-${index}`);
            }

            let lastPending = Number.POSITIVE_INFINITY;
            let stagnant = 0;
            for (;;) {
                await delay(VERIFY_INTERVAL_MS);
                const pending = await flushAndVerify(server, databasePath, tiles);
                stagnant = pending.length < lastPending ? 0 : stagnant + 1;
                lastPending = pending.length;
                const verdict = sessionVerdict(pending.length, Date.now() - started, TIMEOUTS.reference, stagnant);
                if (verdict === 'wait') {
                    console.log(`  ${describePending(pending, total)}`);
                    continue;
                }
                if (verdict === 'timeout') {
                    throw new Error(`The reference region never finished: ${describePending(pending, total)}`);
                }
                break;
            }
        } finally {
            // The stop is the signal that can be trusted: a clean exit writes every loaded chunk.
            const status = await server.stop(TIMEOUTS.stop);
            if (status !== 0) console.warn(`The server exited with status ${status} while generating.`);
            launcher.cleanup();
        }

        // The exact check, against the closed database the next boot would read.
        const pending = await readPendingChunks(databasePath, tiles);
        if (pending.length === 0) {
            console.log(`  ${total} of ${total} chunks fully generated and saved.`);
            return;
        }
        if (Date.now() - started >= TIMEOUTS.reference) {
            throw new Error(`The reference region never finished: ${describePending(pending, total)}`);
        }
        console.log(`  ${describePending(pending, total)}; booting another session`);
    }
};

const runReferenceWorldPass = async (): Promise<void> => {
    console.log(`${passLabel('refworld')}: the reference world`);
    const staged = await stageServer({
        unpacked,
        root: runRoot,
        force: false,
        levelName: 'jsp-reference',
        properties: {
            'level-seed': REFERENCE_SEED,
            // With client-side generation on, a server leaves chunks to the client and saves
            // nothing, which is the opposite of what this pass is for.
            'client-side-chunk-generation-enabled': 'false',
            'view-distance': '12',
            'tick-distance': '4'
        }
    });

    await generateReferenceRegion(staged);

    const golden = await readReferenceWorld(join(staged.worldDirectory, 'db'), {
        minecraftVersion: pinnedServer.serverVersion,
        seed: REFERENCE_SEED,
        dimension: REFERENCE_DIMENSION
    });
    await writeJson(join(outDirectory, 'reference_world.json'), golden);
    console.log(`  ${golden.chunks.length} chunks, ${golden.samples.length} kept whole.`);
};

// ---------------------------------------------------------------------------
// Pass: the block palette
// ---------------------------------------------------------------------------

/**
 * Captures `packages/minecraft/datagen/snapshot/v<protocol>/block-palette.json`.
 *
 * Two server runs, because neither source alone is the answer: a saved world knows which
 * properties the network carries for a block, and only the game knows which values each of
 * them accepts. `README-palette.md` has the reasoning.
 *
 * The two runs used to need a human to re-point the pack manifest between them. `pack.ts`
 * writes the manifest per pass, so here they are just two calls.
 */
const runPalettePass = async (): Promise<void> => {
    console.log(`${passLabel('palette')}: the block palette`);
    const datagen = join(repositoryRoot, 'packages/minecraft/datagen');
    const scratch = join(runRoot, 'palette');
    const statesFile = join(scratch, 'states.json');
    const domainsFile = join(scratch, 'domains.jsonl');

    const runScript = (script: string, args: string[]): void => {
        const result = spawnSync(process.execPath, hostNodeArgs(join(datagen, script), args), {
            cwd: repositoryRoot,
            stdio: 'inherit'
        });
        if (result.status !== 0) throw new Error(`${script} exited with status ${result.status}`);
    };

    // First run: place one of every block type, so the save carries their network states.
    const placed = await stageServer({
        unpacked,
        root: runRoot,
        force: false,
        levelName: 'jsp-palette-place',
        properties: { 'level-seed': REFERENCE_SEED, 'view-distance': '4' }
    });
    // Staging deletes a run directory that holds no copy of this archive yet, so the scratch
    // directory is made after it rather than before.
    await mkdir(scratch, { recursive: true });
    await writeDumpPack(placed.root, placed.worldDirectory, 'place');
    const placeLines = await capture(
        placed,
        (line) => line.includes('PALETTE PLACED '),
        'every block type to be placed',
        TIMEOUTS.dump
    );
    const area = placeLines.find((line) => line.includes('PALETTE AREA '))?.trim();
    if (area !== undefined) console.log(`  ${area}`);
    const summary = placeLines.find((line) => line.includes('PALETTE PLACED '))?.trim();
    console.log(`  ${summary ?? 'PALETTE PLACED (not reported)'}`);

    // The save is only written by a clean stop, which `capture` does, so the db is readable now.
    runScript('extract-block-palette.mjs', [join(placed.worldDirectory, 'db'), statesFile]);

    // Second run: ask the game which values each property accepts, block by block.
    const described = await stageServer({
        unpacked,
        root: runRoot,
        force: false,
        levelName: 'jsp-palette-domains',
        properties: { 'level-seed': REFERENCE_SEED, 'view-distance': '4' }
    });
    await writeDumpPack(described.root, described.worldDirectory, 'domains');
    const domainLines = await capture(
        described,
        (line) => line.includes('PALETTE END'),
        'the game to describe every block type',
        TIMEOUTS.dump
    );

    const blocks = domainLines
        .filter((line) => line.includes('PALETTE BLOCK '))
        .map((line) => line.slice(line.indexOf('PALETTE BLOCK ') + 'PALETTE BLOCK '.length).trim());
    if (blocks.length === 0) throw new Error('The domains pass logged no PALETTE BLOCK lines.');
    await writeFile(domainsFile, `${blocks.join('\n')}\n`);
    console.log(`  ${blocks.length} block types described.`);

    // The merge resolves its own output directory from `datagen/manifest.json`, by the
    // Minecraft version, and refuses a version that manifest does not declare.
    runScript('merge-block-palette.mjs', [
        statesFile,
        domainsFile,
        pinnedServer.minecraftVersion,
        `bedrock-server-${pinnedServer.serverVersion}`
    ]);
};

// ---------------------------------------------------------------------------
// Pass: what the server sends a joining client
// ---------------------------------------------------------------------------

const runPacketPass = async (): Promise<void> => {
    console.log(`${passLabel('packets')}: the packet capture`);
    const tool = join(repositoryRoot, 'packages/client/tools/capture-server-data.mjs');
    if (!existsSync(join(repositoryRoot, 'packages/client/dist/index.js'))) {
        throw new Error('The capture client is not built. Run `pnpm run build` first.');
    }

    const staged = await stageServer({
        unpacked,
        root: runRoot,
        force: false,
        levelName: 'jsp-packets',
        // Nothing in this pass depends on the world; the client leaves before it is spawned.
        properties: { 'level-seed': REFERENCE_SEED, 'view-distance': '4' }
    });

    const server = startServer({
        // The only pass whose client has to reach the server, so the only one that publishes ports.
        ...launcher.launch(staged.root, { clientConnects: true }),
        cwd: staged.root,
        onLine: (line) => console.log(`  ${line}`)
    });
    try {
        await server.waitForLine((line) => line.includes(READY_LINE), 'the ready line', TIMEOUTS.boot);
        const captured = spawnSync(
            process.execPath,
            hostNodeArgs(tool, [
                '--out',
                outDirectory,
                '--extended',
                join(outDirectory, 'packets'),
                '--wire',
                join(outDirectory, 'wire'),
                '--server',
                `bedrock-server-${pinnedServer.serverVersion}`,
                // The server refuses a login at any version but its own, so the client is
                // told which one it is dialling rather than defaulting to its own.
                '--protocol',
                String(protocolVersion),
                '--network',
                staged.transport
            ]),
            { cwd: repositoryRoot, stdio: 'inherit' }
        );
        if (captured.status !== 0) throw new Error(`The capture client exited with status ${captured.status}`);
    } finally {
        await server.stop(TIMEOUTS.stop);
        launcher.cleanup();
    }
};

// ---------------------------------------------------------------------------
// Pass: what the server sends in answer to what a client does
// ---------------------------------------------------------------------------

/** The port the exchange capture's server listens on, clear of the default one. */
const EXCHANGE_PORT = 29152;

/** The line a NetherNet server prints once it listens for clients' signaling. */
const LISTENING_LINE = 'Accepting clients on';

/** How long a boot waits for the last run's connections to leave TIME_WAIT, which lasts 60 seconds. */
const PORT_CLEAR_MS = 120_000;

/** How long a scenario's console command may go unanswered before the capture fails. */
const EXCHANGE_COMMAND_MS = 5000;

/** A console line the server prints on its own, which never answers a command. */
const SERVER_EVENT = /^(?:Player (?:connected|Spawned|disconnected)|Running AutoCompaction)/;

const runExchangePass = async (): Promise<void> => {
    console.log(`${passLabel('exchanges')}: the exchange capture`);
    const tool = join(repositoryRoot, 'packages/client/tools/capture-exchanges.mts');
    const staged = await stageServer({
        unpacked,
        root: runRoot,
        force: false,
        levelName: 'jsp-exchanges',
        // Off the default port, as the scripting capture stages its server, so a JSPrismarine
        // server somebody has running on 19132 does not stop the capture.
        properties: {
            'level-type': 'FLAT',
            'view-distance': '4',
            'server-port': String(EXCHANGE_PORT),
            'server-portv6': String(EXCHANGE_PORT + 1)
        }
    });

    // A server started while its last run's signaling connections linger in TIME_WAIT on the port
    // prints its ready line but never listens, and refuses every client, so a boot waits them out:
    // after a restart, and after an earlier capture on the same port.
    const boot = async () => {
        const lingered = await waitForPortToClear(EXCHANGE_PORT, { timeoutMs: PORT_CLEAR_MS });
        if (lingered !== undefined && lingered > 0) {
            console.log(`  waited for ${lingered} connections in TIME_WAIT on port ${EXCHANGE_PORT} to clear`);
        }
        const started = startServer({
            ...launcher.launch(staged.root, { clientConnects: true, serverPort: EXCHANGE_PORT }),
            cwd: staged.root,
            onLine: (line) => console.log(`  ${line}`)
        });
        try {
            await started.waitForLine((line) => line.includes(READY_LINE), 'the ready line', TIMEOUTS.boot);
            if (staged.transport === 'nethernet' && !started.lines.some((line) => line.includes(LISTENING_LINE))) {
                throw new Error(
                    `The server started without "${LISTENING_LINE}" on port ${EXCHANGE_PORT}, so no client can join it`
                );
            }
        } catch (error) {
            // Nobody holds the handle yet, so the server that never came up is stopped here.
            await started.stop(TIMEOUTS.stop);
            throw error;
        }
        return started;
    };
    let server: Awaited<ReturnType<typeof boot>> | undefined;
    // Stops the server, which saves the world, and starts it again on the same world, for a
    // scenario about what a server keeps across a restart. Answered once the new server is ready.
    const restart = async (): Promise<void> => {
        await server?.stop(TIMEOUTS.stop);
        launcher.cleanup();
        server = await boot();
    };
    // Types a line at the console and waits for its answer: the next log line the server did not
    // print on its own. Every command a scenario sends prints one once it has run, so a scenario
    // step after it meets the world the command left. One that never answers fails the capture,
    // rather than letting the scenario run on a world the command did not change.
    const answer = async (line: string): Promise<void> => {
        if (server === undefined) throw new Error('The exchange capture asked for a command before the server started');
        const from = server.lines.length;
        server.send(line);
        await server.waitForLine(
            (candidate) => {
                const answered = readCommandAnswer(line, candidate);
                return answered !== undefined && !SERVER_EVENT.test(answered.message);
            },
            `an answer to ${line}`,
            EXCHANGE_COMMAND_MS * launcher.timeoutScale,
            from
        );
    };
    try {
        server = await boot();

        const child = spawn(
            process.execPath,
            hostNodeArgs(tool, [
                '--out',
                join(outDirectory, 'exchanges'),
                '--server',
                pinnedServer.serverVersion,
                '--protocol',
                String(protocolVersion),
                '--port',
                String(EXCHANGE_PORT),
                '--network',
                staged.transport
            ]),
            { cwd: repositoryRoot, stdio: ['inherit', 'inherit', 'inherit', 'ipc'] }
        );
        let unanswered: unknown;
        child.on('message', (message: unknown) => {
            if (typeof message !== 'object' || message === null || !('id' in message)) return;
            const { id } = message;
            const request =
                'restart' in message ? restart() : 'command' in message ? answer(String(message.command)) : undefined;
            void request?.then(
                () => child.send({ answered: id }),
                (error: unknown) => {
                    unanswered ??= error;
                    child.kill();
                }
            );
        });
        const status = await new Promise<number | null>((resolveExit) => child.on('exit', resolveExit));
        if (unanswered !== undefined) throw unanswered;
        if (status !== 0) throw new Error(`The exchange capture client exited with status ${status}`);

        // Editor exchanges: same server but in editor mode, captured as part of normal bootstrapping.
        await server?.stop(TIMEOUTS.stop);
        launcher.cleanup();
        const editorStaged = await stageServer({
            unpacked,
            root: runRoot,
            force: false,
            levelName: 'jsp-exchanges-editor',
            properties: {
                'level-type': 'FLAT',
                'view-distance': '4',
                'server-port': String(EXCHANGE_PORT),
                'server-portv6': String(EXCHANGE_PORT + 1)
            }
        });
        const editorBoot = async () => {
            const lingered = await waitForPortToClear(EXCHANGE_PORT, { timeoutMs: PORT_CLEAR_MS });
            if (lingered !== undefined && lingered > 0) {
                console.log(`  waited for ${lingered} connections in TIME_WAIT on port ${EXCHANGE_PORT} to clear`);
            }
            const started = startServer({
                ...launcher.launch(editorStaged.root, {
                    clientConnects: true,
                    serverPort: EXCHANGE_PORT,
                    serverArgs: ['Editor=true']
                }),
                cwd: editorStaged.root,
                onLine: (line) => console.log(`  ${line}`)
            });
            try {
                await started.waitForLine((line) => line.includes(READY_LINE), 'the ready line', TIMEOUTS.boot);
                if (
                    editorStaged.transport === 'nethernet' &&
                    !started.lines.some((line) => line.includes(LISTENING_LINE))
                ) {
                    throw new Error(
                        `The server started without "${LISTENING_LINE}" on port ${EXCHANGE_PORT}, so no client can join it`
                    );
                }
            } catch (error) {
                await started.stop(TIMEOUTS.stop);
                throw error;
            }
            return started;
        };
        server = await editorBoot();
        const editorChild = spawn(
            process.execPath,
            hostNodeArgs(tool, [
                '--out',
                join(outDirectory, 'exchanges'),
                '--server',
                pinnedServer.serverVersion,
                '--protocol',
                String(protocolVersion),
                '--port',
                String(EXCHANGE_PORT),
                '--network',
                editorStaged.transport,
                '--editor'
            ]),
            { cwd: repositoryRoot, stdio: ['inherit', 'inherit', 'inherit', 'ipc'] }
        );
        let editorUnanswered: unknown;
        editorChild.on('message', (message: unknown) => {
            if (typeof message !== 'object' || message === null || !('id' in message)) return;
            const { id } = message;
            const request =
                'restart' in message ? restart() : 'command' in message ? answer(String(message.command)) : undefined;
            void request?.then(
                () => editorChild.send({ answered: id }),
                (error: unknown) => {
                    editorUnanswered ??= error;
                    editorChild.kill();
                }
            );
        });
        const editorStatus = await new Promise<number | null>((resolveExit) => editorChild.on('exit', resolveExit));
        if (editorUnanswered !== undefined) throw editorUnanswered;
        if (editorStatus !== 0) {
            console.warn(
                `  editor exchange capture exited with status ${editorStatus}; editor bootstrap was not captured`
            );
        }
    } finally {
        await server?.stop(TIMEOUTS.stop);
        launcher.cleanup();
    }
};

// ---------------------------------------------------------------------------
// Pass: how the console answers command lines
// ---------------------------------------------------------------------------

/** How long the console may take to answer one command line. */
const ANSWER_TIMEOUT_MS = 30_000;

/**
 * Captures `command_answers.json`: each line in {@link COMMAND_PROBES} typed at the console, with
 * the line the server answered it with. A flat world, since no probe needs terrain.
 */
const runCommandPass = async (): Promise<void> => {
    console.log(`${passLabel('commands')}: the command answers`);
    const staged = await stageServer({
        unpacked,
        root: runRoot,
        force: false,
        levelName: 'jsp-commands',
        properties: { 'level-type': 'FLAT', 'view-distance': '4' }
    });

    const server = startServer({
        ...launcher.launch(staged.root),
        cwd: staged.root,
        onLine: (line) => console.log(`  ${line}`)
    });
    const answers: CommandAnswer[] = [];
    try {
        await server.waitForLine((line) => line.includes(READY_LINE), 'the ready line', TIMEOUTS.boot);
        // The server prints warning banners as `ERROR` lines just after the ready line. They are
        // out by the time it answers `list`, so no probe mistakes one for its answer.
        const warmUp = server.lines.length;
        server.send('list');
        await server.waitForLine(
            (line) => line.includes('players online'),
            'an answer to list',
            ANSWER_TIMEOUT_MS * launcher.timeoutScale,
            warmUp
        );
        for (const command of COMMAND_PROBES) {
            const from = server.lines.length;
            server.send(command);
            const line = await server.waitForLine(
                (candidate) => readCommandAnswer(command, candidate) !== undefined,
                `an answer to ${command}`,
                ANSWER_TIMEOUT_MS * launcher.timeoutScale,
                from
            );
            const answer = readCommandAnswer(command, line);
            if (answer !== undefined) answers.push(answer);
        }
    } finally {
        await server.stop(TIMEOUTS.stop);
        launcher.cleanup();
    }

    await writeJson(
        join(outDirectory, 'command_answers.json'),
        { server: pinnedServer.serverVersion, leading: 'console', answers },
        4
    );
};

// ---------------------------------------------------------------------------
// The run
// ---------------------------------------------------------------------------

const passes: Record<Pass, () => Promise<void>> = {
    dump: runDumpPass,
    refworld: runReferenceWorldPass,
    packets: runPacketPass,
    palette: runPalettePass,
    commands: runCommandPass,
    exchanges: runExchangePass
};

console.log(
    `Capturing Bedrock Dedicated Server ${pinnedServer.serverVersion} ` +
        `(Minecraft ${pinnedServer.minecraftVersion}, protocol ${protocolVersion}) from ${unpacked}, ` +
        `running ${launcher.description}`
);
// Before any staging, so a missing image is reported as itself rather than as a pass that stalled.
launcher.ensureImage();
for (const pass of requested) await passes[pass]();
console.log(`Capture complete. Review the diff under ${outDirectory} before committing it.`);
