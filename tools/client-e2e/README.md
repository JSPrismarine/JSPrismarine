# @jsprismarine/client-e2e

End-to-end client verification. The harness boots a disposable JSPrismarine server from this
checkout's sources, joins it with [cinnabar](https://github.com/cinnabar-mc/cinnabar), a real
rendering Bedrock client driven headlessly over MCP, and asserts on what the client simulates and
renders. It complements `packages/client/tools/bringup-probe.mjs`: the probe proves our protocol
bot reaches spawn, while this harness proves a real third-party client plays, and it produces
screenshots and recordings as evidence.

## Prerequisites

- `cargo`, `go`, and `make` on `PATH` (the pinned client is Rust with a Go protocol core).
- `ffmpeg` on `PATH` for recordings; screenshots work without it.
- Network access on the first run: it clones the pin and fetches the vanilla asset pack.
- macOS, Windows, or Linux. Linux also needs `libwayland-dev` and `libudev-dev`.

## Commands

```bash
# Clone and build the latest pinned client (slow once, then a no-op).
pnpm --filter @jsprismarine/client-e2e run ensure

# Select a protocol explicitly when testing a particular server version.
pnpm --filter @jsprismarine/client-e2e run ensure -- --protocol 2193

# Name a transport; the build is the protocol's one either way.
pnpm --filter @jsprismarine/client-e2e run ensure -- --protocol 2225 --transport nethernet

# Run every scenario, or a selection. Independent suites run two at a time by default.
pnpm run e2e:client
pnpm run e2e:client movement chat
pnpm run e2e:client:dist spawn movement
JSP_E2E_FULL_FLUSH_FRAGMENTS=1 pnpm run e2e:client:dist spawn movement
pnpm run e2e:client -- --protocol 2193 movement chat
pnpm run e2e:client -- --compression-algorithm zlib movement chat
pnpm run e2e:client -- --protocol 2225 --transport nethernet spawn
pnpm run e2e:client -- --concurrency 1 --record --artifacts /tmp/evidence
# Also run the scenarios the build skips, to check whether it still needs its skips.
pnpm run e2e:client -- --protocol <protocol> --run-skipped <scenario>
```

`--compression-algorithm` selects the algorithm the scratch server advertises: `snappy` (the
default), `zlib`, or `none`.

`--transport` picks the one transport the scratch server runs, from those the protocol's
`cinnabar.json` entry lists; the runner refuses any other and names the ones it has. Without it, a
run uses the first one listed. Cinnabar has no transport setting: like the game, it probes the
address for NetherNet signaling on the TCP side of the port and falls back to RakNet.
`--transport nethernet` runs against a server with RakNet off, and the boot fails if the port still
answers a RakNet ping. `--transport raknet` turns the server's NetherNet off, so the probe finds
nothing and the client falls back.
A NetherNet join by address shows the game's "Trust this server?" prompt for the server's
self-signed identity; the harness accepts it.

The scratch server runs RakNet on a worker thread, so a tick that overruns its budget does not
stop it answering the client's keepalives and acknowledgements, and the client keeps its session
through a stall. `--no-raknet-worker` runs it on the game thread instead.

The scratch server's `keep-alive-interval` is 0, which sends no pings, unless a scenario sets
`serverOptions.keepAliveInterval`, as the `keep-alive` scenario does.

The gameplay scenarios run in four suites, each on a server and client of its own and a fresh
world, so CI can play them on four runners at once. `resource-pack-download` gets a server of its
own, since the resource pack it installs is required and every client joining that server
downloads it, and so do `kick`, `keep-alive` and the noise-world `explorer-map`. The runner resets
the player, inventory, drops, and controls between scenarios, then stops each server and removes
its temporary data. Two suites run at once by default; use `--concurrency 1` when
debugging or when passing `--port`. `--record` writes a separate `run.mp4` under each scenario's
artifact directory and leaves the recorded client at full quality. Every other headless client
saves cheap video settings before it launches (muted, frame-capped, short render distance,
reduced render resolution, expensive effects off), so it takes as little of the machine as it can
from the server. Scenarios assert on client state, not pixels, so failure screenshots are blurrier
but the verdicts are the same.

`pnpm run e2e:client:dist` selects the built `Server.js` entry and the workspace's
`jsprismarine:dist` exports. Build it first with `pnpm run server:build`.

The runner prints the artifacts directory (screenshots, recordings, a combined server log, a
server and client log per suite, and the log of each additional client a scenario started, in that
scenario's directory) and exits non-zero when any scenario fails. The root `pnpm run e2e:client`
command also collects V8 coverage from the server processes and writes an LCOV report to
`coverage/client-e2e/lcov.info`. Each server writes a coverage file every <!-- fact:e2e.coverageIntervalSeconds -->10<!-- /fact --> seconds, and each
file repeats the server's whole source map cache, so a full run leaves about a hundred files of
about 35 MB each. `.c8rc.json` sets `merge-async`, so the report reads and merges them one at a
time rather than holding every one in memory at once.

In CI, `.github/workflows/ci.yml` builds a matrix of every declared transport of every
released BDS protocol in `packages/bedrock-data/sources.json`, listed by `src/pin-matrix.mts`, and runs the full
suite with the runner's default compression (`snappy`) on `ubuntu-latest` for each one, with the client
rendering through Mesa's software Vulkan driver on a virtual X display. The job runs as many suites
at once as the runner's cores and memory allow. CI does not play the suite with `zlib` or `none`;
a change to negotiating those is checked by hand with `--compression-algorithm`. A pull request
plays only the newest protocol over RakNet; a push to `master` and a manual run play every pin, and a push skips a pin the merged pull request passed in every shard.
Each pin is played in four shards on runners of their own, or in one when a pull request runs only
some scenarios. `--shard <index>/<total>` picks the suites one shard plays: whole suites, the
heaviest first, each to the shard with the least so far (`src/shard.mts`). A suite weighs the
seconds an earlier run recorded for it in its `suite-times.json`, passed with `--suite-times`, and
its scenario count without one; CI reads the times from the last full run on master. Each shard's
job uploads evidence and an LCOV report to Codecov.

A run that collects coverage also writes `scenario-coverage.json` to its artifacts: for each server
source file, the line ranges of the functions each scenario ran, read from V8 coverage snapshots the
server takes right before and right after every scenario (`src/scenario-coverage.mts`). Code that
ran outside every scenario, at boot, between scenarios or in another process, belongs to all of
them. A CI run of every scenario keeps the map as an artifact for 30 days. A preceding job
builds each pinned commit that has no cached build, once however many runs use it. It restores
cargo's compiled dependencies from the closest earlier build, its own protocol's first and then any
other, so a pin bump compiles only the crates that changed, and it links with `mold`. GitHub
Actions saves each finished build, the checkout, the stamp and the binaries the e2e jobs restore,
as one entry per commit, outside its workspace. A build on `master` of the latest protocol also
saves cargo's intermediate directory, which only the next build reads, and a build on `master`
deletes the entries of commits `cinnabar.json` no longer pins. The runner also writes a table of
passed, failed and skipped scenarios to the job summary.

`--retry` runs each failed scenario once more, on a server and client of its own, and CI passes it.
A scenario that passes the second time passes the run, and the job summary and a warning annotation
name it as flaky.

A pull request runs only the scenarios its changes can affect, which `src/select.mts` decides from
the changed files. Every scenario boots the whole server, so a change to anything the server can
load runs them all. A pull request that changes only tests, benchmarks, Markdown or a package the
server does not depend on runs none, and one that changes only files under `src/scenarios/` runs
the scenarios those files define. When the base commit's push run kept a scenario coverage map for
every shard of the pin a pull request plays, a change to server source runs only the scenarios that
ran the functions it touches: each changed line goes to the innermost function around it, or to the
module's top level when no function holds it. A change to code that ran outside every scenario, to
anything that is not server source, or with no map, still runs them all. A selection of more than 15
scenarios plays in four shards. A push to `master` and a manual run keep every scenario.

A pull request narrows this further with `--policy shared`. Most of what a scenario checks is what
the server sends, and the loopback scenarios under `packages/client/src/scenarios/` check that on
every pull request through the unit tests, with `@jsprismarine/client` joined to an in-process
server. They share the server's packet codecs and transports, so a bug in those is the same on both
ends of the pipe, and only cinnabar sees it. A pull request therefore plays cinnabar only when it
changes code the server shares with `@jsprismarine/client`, this harness or its pins, the
workspace's own files such as the lockfile or `ci.yml`, a scenario file, or server source that the
coverage map places in a scenario. Any other server change waits for the merge group, which plays
every scenario on every pin before the change lands. The `Client E2E` label on a pull request
skips the selection and plays every scenario; add it, then push or re-run the workflow.

## Where a scenario belongs

Write a loopback scenario in `packages/client/src/scenarios/` when the check is about what the
server decides and sends: chat, commands, titles, teleports, health, actors appearing and going,
blocks changing, dimensions, joins and kicks. `startLoopbackServer` in
`packages/client/src/testing/loopbackServer.test-utils.ts` boots a stepped flat-world server and
joins clients to it, and `ClientWorld` keeps what each client was sent. These run in the unit
tests, on a fake clock, in every pull request the change reaches.

Write a cinnabar scenario here only when the check needs a real client: what it renders, a screen
or a click on one, its own movement physics and prediction, or its handling of the wire itself.

## Version pin

`cinnabar.json` gives each wire protocol one cinnabar commit, its build, in `commit`, and lists the
transports that build runs over in `transports`. Bedrock 1.26.60 joins over NetherNet only, and the
project drops RakNet the same way, for newer protocols only: an older protocol's entry lists
`raknet`, and a protocol whose build speaks both lists both. A newly brought-up protocol gets
`"transports": ["nethernet"]`. `pnpm exec vitest run tools/client-e2e` checks the file's shape.

A build belongs to its commit. Its checkout and its Cargo and Go outputs live in one directory named
by the commit's first 12 characters, `$XDG_CACHE_HOME/jsprismarine/cinnabar/<commit>/`, falling
back to `~/.cache/jsprismarine/cinnabar/<commit>/`: the checkout in `repo/`, Cargo's final artifacts
in `target/` and its intermediates in `build/`. Every protocol, transport and worktree that pins the
commit uses that one build, and CI caches it under one key. A commit with no build yet starts from a
copy of a finished build, one of the same commit from an older cache layout if there is one, else
the most recent (a clone on APFS, so it costs no extra disk), so a pin bump compiles only the crates
that changed. When `sccache` is installed, Rust outputs are also reused across builds and
worktrees; on macOS, install it with `brew install sccache`. Its local cache is shared at
`<cache-root>/sccache` and is capped at sccache's 10 GB default. Set `JSP_CINNABAR_CACHE_DIR` to
change the cache root, or set `JSP_CINNABAR_PATH` to use an existing checkout directly (offline, or
while testing a different client commit).

A preview protocol, one whose `sources.json` pin sets `"preview": true`, has no entry here. cinnabar
speaks only released versions, so the matrix leaves previews out, `ensure` and the runner refuse
one, and the server's preview support is checked with `@jsprismarine/client` through
`pnpm run bringup --protocol <n>`. When the preview's release ships, the protocol becomes a release
and gets its pin like any other.

A release can ship before cinnabar has a build that speaks it. Its protocol then goes under
`pending` instead of `versions`, with the reason and the number of the issue that tracks the pin:

```json
"pending": {
    "<protocol>": { "reason": "cinnabar has no build that speaks this release yet", "issue": <issue number> }
}
```

The matrix leaves a pending protocol out and `ensure` refuses it, naming the issue, so
`pnpm run bringup --protocol <n>` checks it until the entry moves to `versions`. The runner still
widens the server's `protocol-window` across every release newer than the client's, pending ones
included, so the server accepts the pinned build. The shape check fails a released protocol that is
neither pinned nor pending, and one that is both. Reading the file fails on a pending entry for a
protocol this checkout does not serve or that is a preview.

Moving a pin is one edit to `commit`. `ensure` cross-checks the build's Bedrock target
(`assets/bedrock-target.json` in the checkout) against the protocol and the protocols this checkout
serves, and the matrix fails if a newly supported protocol has no pin. Every skip written for the
old commit then fails validation until someone re-checks it, as the next section describes.

## Skipping a scenario on a build

Some pins cannot move: an older protocol keeps the last cinnabar commit that speaks it, even when a
later commit fixes a client bug a scenario runs into. `src/pin-skips.mts` lists the scenarios such a
build skips. The runner does not run them on that build, prints a line for each with its reason and
references, and counts them as skipped, never as passed, in the run's summary and the job summary.
`--retry` does not retry them. `--run-skipped` runs them anyway.

A skip is acceptable only when the pinned client is wrong and the pin cannot move to a commit that
fixes it. It is not the answer to a server bug, which gets fixed, or to a flaky scenario, which gets
made deterministic; `--retry` already reports flakiness. Before adding one, show that the server is
right: a packet log of what the client sends, a unit test of the server side, or another client
build that passes the scenario.

To add a skip, append an entry to `src/pin-skips.mts`:

- `scenario`: the scenario's name. Split a scenario first when only part of it fails, so the rest
  keeps running on that build, the way `glass-bottle-filling` started as a round of
  `liquid-containers`.
- `commit`: the full commit of the failing build, as `cinnabar.json` pins it.
- `reason.client`: what the client does wrong, such as the input it mishandles or the packet it
  sends or leaves out.
- `reason.server`: why the server is not at fault, with the evidence.
- `references`: https links to the JSPrismarine issue that tracks the skip, the client's fix and
  any upstream report.
- `fixedIn`: the cinnabar commit that fixes the client, once one exists.

`src/skips.test.mts` and the runner reject an entry whose scenario or commit is not in use, whose
reason halves are under the minimum length `src/skips.mts` sets or hold a placeholder, or that has no
https reference. The runner also rejects a skip whose build already contains its `fixedIn` commit,
which it reads from the checkout's history. The messages say what to add.

To remove a skip, run the scenario on the build with `--run-skipped`. The runner says when a skipped
scenario passed. Delete the entry once it passes reliably, or when the pin moves: a moved pin fails
validation until the skip is deleted or re-checked and set to the new commit.

## Interactive driving

`.mcp.json` at the repository root registers the pinned `cinnabar-mcp` controller, and
`.cursor/mcp.json` registers the same server for Cursor, so an agent session can drive the
client directly: launch, join a local server, send input, read `state`, and capture screenshots
or recordings. The [client-e2e skill](../../.agents/skills/client-e2e/SKILL.md) holds the
workflow and its rules.

## Java Edition

`pnpm run e2e:java [scenario...]` runs the Java Edition scenarios in `src/java-scenarios`: a
scratch server with `java-enabled` on, and the real Java client at the server's pinned release,
driven headless. [HeadlessMC](https://github.com/3arthqu4ke/headlessmc) launches it on Fabric
with LWJGL patched to render nothing, under an offline account, which HeadlessMC allows for
headless automated runs, and [HMC-Specifics](https://github.com/3arthqu4ke/hmc-specifics) gives
its console the commands a scenario sends, such as `connect localhost <port>` and `msg <text>`.

`headlessmc.json` pins the launcher, the Fabric loader build and the HMC-Specifics jar for each
Java release, each download checked against its SHA-256. The launcher, the client, its libraries
and Fabric go under `node_modules/.cache/jsprismarine/headlessmc`, apart from any Minecraft
install on the machine, and the first run downloads them. A run needs a JDK of exactly the
release the client names, 25 for 26.3, found as the other Java tools find one: `JSP_JAVA_HOME`,
`JAVA_HOME`, `PATH` or macOS's `java_home`.

## NetherNet's UDP ports

`--udp-ports` picks where NetherNet's UDP goes, so one transport's run covers each layout
`server-udp-ports` has: `shared` (the default: unset, on the server port beside RakNet), `single`
(one other port), `range` (three other ports) and `range-with-server-port` (three ports starting at
the server port). `--public-ip <address>` sets `server-public-ip`.

```bash
pnpm run e2e:client -- --protocol 2225 --transport nethernet --udp-ports range-with-server-port
```

## Adding a scenario

Add a file under `src/scenarios/` exporting a `Scenario` (see `src/scenario.mts`) and register it
in the compatible suite in `src/suites.mts`. A scenario receives its suite's server (console commands, log
matching), its in-world client (input, state, captures), and an artifacts directory. Scenarios in
one suite run sequentially with a reset between them; separate suites can run concurrently, so keep
files inside the provided artifacts directory and avoid shared mutable state. A scenario that starts
additional clients waits until no scenario in another suite has any: on CI's software renderer, a
fresh client's loading screen runs past its join budget when another one loads beside it. Assert
with `node:assert/strict` and throw to fail; the runner joins the client before the first scenario.
A scenario that needs its server set up differently says so in `serverOptions`: `files` writes files
into the server's folder before it boots, such as an `.mcpack` under `addons/` that installs on
startup, and `config` writes config entries over the harness's own. Both apply to the whole suite.
