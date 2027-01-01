---
title: Running JSPrismarine
description: Download the prebuilt server and run it, or run it from source with pnpm run dev to work on it.
group: Documents
category: Guides
outline: [2, 3]
---

# Running JSPrismarine

There are two ways to run JSPrismarine:

- **To host or play on a server, download the prebuilt server.** It is one file with everything
  inside, so you need no Node.js, pnpm, Java or checkout of this repository.
  See [Run the prebuilt server](#run-the-prebuilt-server).
- **To write add-ons or plugins, or to work on JSPrismarine itself, run it from source with
  `pnpm run dev`.** It rebuilds and restarts the server whenever you change a file.
  See [Run from source](#run-from-source), and [Extending JSPrismarine](extending.md) for what an
  add-on or a plugin can do.

The [console](#console) and [configuration](#configuration) work the same either way.

## Run the prebuilt server

Each release on GitHub ships the server as a standalone executable. Download it from the
[JSPrismarine releases](https://github.com/JSPrismarine/JSPrismarine/releases?q=jsprismarine%40&expanded=true):
releases tagged `jsprismarine@<version>` carry the executables. The ones marked _Pre-release_ are
nightly builds of `master`.

| Platform | File |
| --- | --- |
| Linux, x64 | `prismarine-linux-x64` |
| Linux, ARM64 | `prismarine-linux-arm64` |
| Linux with musl (Alpine), x64 or ARM64 | `prismarine-linux-x64-musl`, `prismarine-linux-arm64-musl` |
| macOS, Apple silicon | `prismarine-darwin-arm64`, or the app in `JSPrismarine-arm64.app.zip` |
| Windows, x64 | `prismarine-windows-x64.exe` |

Nightly pre-releases are built for fewer platforms: Linux x64, macOS on Apple silicon and Windows
x64. They follow changes to `master` on their own, and a maintainer can publish one at any time by
running the Executable workflow on `master` from the repository's Actions tab.

Put the file in the folder you want the server to live in, then run it from there:

```bash
# Linux and macOS: mark the download as executable once
chmod +x prismarine-linux-x64
./prismarine-linux-x64
```

```powershell
# Windows
.\prismarine-windows-x64.exe
```

The macOS builds are signed ad hoc, not notarized by Apple, so macOS refuses to open one a browser
downloaded. Clear the download flag once with `xattr -d com.apple.quarantine prismarine-darwin-arm64`
(or the app's name), or Control-click the app and choose **Open**. On Windows, SmartScreen may warn
about an unrecognized app; choose **More info**, then **Run anyway**.

The first start needs a network connection and takes a minute. The server unpacks the data it
carries (Mojang's Java Edition world generation data and this project's packs) into
`node_modules/.cache/jsprismarine/` in the folder it starts in. It then downloads the vanilla
behavior pack from Mojang's Bedrock Dedicated Server (about <!-- fact:bds.size -->102 MB<!-- /fact -->), checking its digest, because
Mojang's license does not allow shipping that pack inside the executable. The pack goes to your
user cache directory: <!-- fact:cache.windows -->`%LOCALAPPDATA%\JSPrismarine\Cache`<!-- /fact --> on Windows,
<!-- fact:cache.macos -->`~/Library/Caches/JSPrismarine`<!-- /fact --> on macOS and <!-- fact:cache.xdg -->`$XDG_CACHE_HOME/jsprismarine`<!-- /fact --> (or
<!-- fact:cache.linux -->`~/.cache/jsprismarine`<!-- /fact -->) elsewhere. A server started from any folder reuses it, and a build pinned
to a newer Bedrock Dedicated Server downloads that version once. On a machine that cannot reach
Mojang's servers, set `JSP_VANILLA_BEHAVIOR_PACK` to a copy of a Bedrock Dedicated Server
`behavior_packs` folder.

The server then creates `config.json`, its player lists and `worlds/` in the same folder and starts
listening on port <!-- fact:server.port -->19132<!-- /fact -->. Players add it in Minecraft under **Servers → Add Server** with your
machine's address. In a terminal, it opens the [terminal UI](#console); under a service manager,
in Docker or with `--no-tui`, it uses the plain line console.

To update, replace the executable with the newer one and start it again. Your `config.json`,
worlds and player lists stay as they are, and the server unpacks the new version's data on its
first start. The server tells you when a newer build is out; [Updates](updates.md) explains how it
checks and how to turn that off.

## Run from source

Run from source when you are building add-ons or plugins, or changing JSPrismarine: `pnpm run dev`
rebuilds the packages you edit and restarts the server with your changes. The steps below set up
a checkout.

### 1. Prerequisites

*   1.1 Node.js <!-- fact:node.minimum -->`26.4.0`<!-- /fact --> or newer and pnpm <!-- fact:pnpm.minimum -->`12`<!-- /fact --> or newer. The terminal UI loads `node:ffi` by default on
    Node 26.9 or newer. Node versions 26.4 through 26.8 require `--experimental-ffi`. If Node cannot
    load `node:ffi`, the server uses the plain line console (see [Console](#console)).

pnpm is the only supported package manager. Installs with npm or yarn fail
with a message pointing back to pnpm, and repository tooling runs one-off
tools through `pnpm dlx` (or `pnpx`) rather than `npx`.

*   1.2 A JDK 25 or newer, to run the default overworld. See
    [World generation data](#13-world-generation-data) below for what it is for and how to skip it.

The Bedrock item, block and creative menu tables ship in the repository as
captures of the pinned Bedrock Dedicated Server, so `pnpm install` generates
them without a download.

#### 1.3 World generation data

The default world preset, `minecraft:normal`, builds terrain from Mojang's published Java
Edition world generation data. That data is not shipped with this server; it comes from a
pinned Java Edition server jar that `pnpm run dev` fetches and runs Mojang's data generator
against, caching the result under `node_modules/.cache/jsprismarine/`.

This happens automatically the first time you run `pnpm run dev`, and takes a <!-- fact:java.size -->64 MB<!-- /fact --> download and
a couple of minutes. Afterwards the step compares a few file names and exits, so later runs are
instant and need no network.

`pnpm install` does not do this, so installing stays quick for anyone who only builds or tests
the repository. `pnpm run start` does not do it either; a checkout run that way arranges the cache
once, or points `JSP_VANILLA_DATAPACK` and `JSP_JAVA_REPORTS` at a copy produced elsewhere. The
[prebuilt server](#run-the-prebuilt-server) needs none of this: it carries the data inside. The
repository `Dockerfile` generates the data while it builds the image, using the JDK in its build
stage, and the build fails if the data cannot be produced.

Running the data generator needs a JDK 25 or newer. JSPrismarine looks at `JSP_JAVA_HOME`,
`JAVA_HOME`, the `java` on your `PATH` and, on macOS, `/usr/libexec/java_home`; set
`JSP_JAVA_HOME` if you have several and want to choose. Without a JDK, `pnpm run dev` stops with
a message instead of starting a broken world.

To run with no Java at all, set `preset` to `minecraft:flat` for your world in `jsp/config.json`
(see [Worlds](#worlds)). A flat world needs none of this data. It is also not Minecraft terrain,
so this is a deliberate choice rather than a fallback the server makes for you.

To arrange the cache by hand, or to refresh it:

```bash
    $ pnpm --filter @jsprismarine/bedrock-data run ensure:worldgen
```

`pnpm dev` also runs `ensure:bedrock-pack`, which downloads Mojang's Bedrock Dedicated Server archive
once so the server can read the vanilla behavior pack. Without it the server logs a warning and runs
with no mobs, no `/summon` and no dragon. Run it by hand with
`pnpm --filter @jsprismarine/bedrock-data run ensure:bedrock-pack`.

It then runs `ensure:native`, which downloads the NetherNet library build that
`packages/native-network/native/manifest.json` pins when the installed one is missing or older, as
after a `git pull` that moved the pin. Run it by hand with
`pnpm --filter @jsprismarine/native-network run ensure:native`.

### 2. Install dependencies

```bash
    # Install npm dependencies
    $ pnpm install
```

### 3. Running

```bash
    # Runs the server, rebuilds and restarts it on source changes, and opens the terminal UI
    $ pnpm run dev
```

`pnpm run dev` is the way to run a checkout, for add-on and plugin work as much as for work on the
server. It is `prismarine --watch`: it builds the server and its workspace packages once, then runs
the compiled entry next to `vite build --watch` for each package, so there is no TypeScript loader in
the server process or its workers. Editing a source file rebuilds that package, and the server restarts
when the bytes of its `dist` output or content pack data change. The watch builds' first pass rewrites
the output the start-up build wrote with the same bytes, so it restarts nothing. The watch builds log to
`node_modules/.cache/jsprismarine-dev-build.log` so they stay out of the terminal UI. It opens the
terminal UI described in the [Console](#console) section when it can, and falls back to the plain
line console otherwise.

#### Building the server yourself

You rarely need these: to host a server, [download the prebuilt one](#run-the-prebuilt-server).
They exist for checking a production build, for platforms the releases do not cover, and for
working on the packaging itself.

`pnpm run start` runs the compiled entry once, without the watcher, and does not build. Run
`pnpm run build` first, and again after each change.

The released executables are compiled with Bun by `.github/scripts/build-aot.mjs`, which the
release and nightly workflows run for each platform. That script needs the build metadata the
workflows set, so the workflows are the supported way to produce release builds.
The Linux x64 build also counts the code the AOT compiler cannot type, from Bun's `--explain`
report: the property accesses it has to look up by name, and each package's slow paths. It warns
when either is above what `scripts/aot-explain-baseline.json` allows. With `bun` on the PATH of a Linux x64 host, `node scripts/check-aot-explain.mts` runs the
same count locally, and `--update` lowers the baseline after a change removes slow paths.

`pnpm run package` builds a different executable locally: `dist/prismarine`, a Node single
executable application, with `scripts/package-sea.mts`. It needs Node 25.5 or newer, and a
checkout whose world generation cache is warm: run
`pnpm --filter @jsprismarine/bedrock-data run ensure:worldgen` and
`pnpm --filter @jsprismarine/bedrock-data run extract:structures` first, because the executable
carries that data inside it: the Java vanilla datapack, the biome parameter reports, the structure
templates, and this project's overlay packs. The build enables Node's SEA code cache for the main
entry. To build a comparison without it, save the first executable before running
`pnpm run package -- --no-code-cache`; the remaining packaging inputs stay the same. On first run it
provisions its data the way the prebuilt server does. It also carries the native networking library
and the script host's library for its platform, and writes them to `node_modules/.cache/jsprismarine/`
on first run, so NetherNet and behavior pack scripts work without a download, as the prebuilt
executables do. It uses the plain line console, and embeds its workers as SEA assets: the RakNet
socket worker, the LevelDB table builder, the default chunk worker and the generation pipelines, so
they run without importing modules from disk. If a terrain asset is missing or a custom pipeline is not embedded, the
server logs the reason and generates terrain on the server thread instead.

`pnpm run package:scriptc` is an experimental ahead-of-time build. It embeds no data and does
not provision any on first run yet, so its output needs a directory whose
`node_modules/.cache/jsprismarine/` was arranged by a checkout, or the `JSP_*` override
variables above.

#### Live debugging and profiling

Add `--devtools` to a development run to open Node's inspector and enable JSPrismarine timing
traces:

```bash
pnpm run dev -- --devtools
```

The server prints an HTTPS DevTools URL. Open it in Chrome, Edge, or an app webview that cannot
open Chrome's local `devtools://` URLs to set breakpoints, inspect live JavaScript objects, record
CPU profiles, and take heap snapshots. The inspector listens on `127.0.0.1`; it allows code
execution in the server process, so keep it on the local machine. When DevTools is enabled, the
Console also shows JSPrismarine logger records alongside JavaScript `console` calls.

For startup debugging, use `pnpm run dev -- --devtools-wait`. This enables DevTools and waits
before reading server configuration or constructing the server. Attach a debugger, set your
breakpoints, and resume startup. Static module imports have already run at this point. The
`jsprismarine` handle becomes available after the server is constructed. In watch mode, the host
keeps the printed frontend and inspector URLs stable and reconnects the open frontend to each new
server process. With `--devtools-wait`, each replacement process waits for the same frontend to
resume it.

The printed `JSPrismarine inspector:` WebSocket URL also accepts external Chrome DevTools
Protocol clients. Node's V8 debugger supports line and conditional breakpoints, function-call
breakpoints, stepping, exception pauses, scope inspection, and evaluation on paused call frames.
`Debugger.setInstrumentationBreakpoint` supports `beforeScriptExecution` and
`beforeScriptWithSourceMapExecution`. These pause before script execution; browser DOM, XHR,
and event-listener breakpoints do not apply to this Node server. A debugger client must enable
`Debugger`, install startup breakpoints, and send `Runtime.runIfWaitingForDebugger` to release
`--devtools-wait`. Use an external client so pausing the server does not also pause its debugger.
Source-map-aware clients can map TypeScript locations to the JavaScript executed by V8.

The DevTools Console exposes a `jsprismarine` handle to live server objects:

```javascript
jsprismarine.server.getTick()
jsprismarine.levels()
jsprismarine.worlds()
jsprismarine.entities('world')
jsprismarine.entityRuntime('minecraft:overworld').runtime
```

This uses the server's world and entity registries, so data-driven entities and their runtime
state remain inspectable through the same model the server runs. On graceful shutdown, the
server writes a Chrome trace to `jsp/profiles/` (or the configured `JSP_DIR/profiles/`). Import
the `.trace.json` file in DevTools' Performance panel to inspect tick phases, world update
phases, and event-loop delay. A forced process exit cannot save the trace.

The macOS app opens Terminal so the server can use its interactive console. Its config, world, and
log files are stored in `~/JSPrismarine`.

### 4. How the development server works

`pnpm run dev` runs the server from TypeScript source with `--watch`. No build step is needed:
every `@jsprismarine/*` package resolves straight to its `src/`, so an edit in any package takes
effect on the next restart.

The host process watches workspace package sources and data files under every directory in the
resolved content stack: the vanilla Bedrock pack, `packages/blocks/vanilla_overlay/`,
`packages/entities/vanilla_overlay/`, the Java vanilla datapack, and packs configured through
`content-world-packs` or `content-datapacks`.
Explicit `JSP_VANILLA_BEHAVIOR_PACK` and `JSP_VANILLA_DATAPACK` paths are included in that stack.
Pack JSON, `pack.mcmeta`, `.mcfunction`, and `.brarchive` changes share one debounce, so a batch of
edits causes one graceful server restart and rebuilds the registries from disk. Content registries
are built at startup and use positional IDs, so changing them in place would leave running clients
and entities with stale data. Because the console lives in the host and the server is a child
process, the console keeps working across restarts. If the server crashes while you are mid-edit,
the host stays up and starts the server again on your next change.
Changing a `bedrock-data` capture under `src/jsp/` or its generator regenerates the data before the restart.

#### Dropping packets to find a bad one

When a client fails to join through the server's fault, the server logs a
warning with a link that opens a pre-filled GitHub issue. The issue lists the
last packets the server sent the client. A Bedrock client reports this when a
handler throws, when the server cannot decode a packet, when the client sends a
`PacketViolationWarning`, when it leaves with a `Disconnect` reason that blames
the server's packets, or when it times out before it spawns. A Java client
reports it when a handler fails or when the client hangs up between its
configuration and loading the world. Each connection reports once.

When a client leaves during the join without a `Disconnect` or
`PacketViolationWarning`, the server log alone does not say which packet it
choked on. Set `JSP_DEBUG_DROP_PACKETS` to a comma-separated list of packet
class names and the server never sends those, logging a warning for each one
it withholds:

```bash
    $ JSP_DEBUG_DROP_PACKETS=LevelChunkPacket,CraftingDataPacket pnpm run dev
```

Drop one type at a time and watch whether the client's behavior changes. A
batch of several packets is dropped whole when any packet in it is named.

Once a packet type is implicated, `JSP_DEBUG_DUMP_PACKETS` takes the same
kind of list and writes each named packet's encoded bytes, header included,
to a file of its own under `JSP_DEBUG_DUMP_DIR` (default: a
`jsprismarine-packets` directory in the system temp directory). That is the
exact byte sequence the client was given, ready to decode against the
protocol documentation. A packet can be dumped and dropped at the same time.
The server creates the directory readable only by its own user and refuses to
dump into one that is a symbolic link, belongs to another user, or other users
can write to. Each file gets a random suffix and is created new, never
overwritten.

The variables are read when a connection is made, so they can also go in
`packages/server/.env.development.local`, which the server loads at startup.
Remove them when done; a server with packets missing is not one players can
use.

## Console

The `prismarine` entry point picks one of two console modes at startup.

The terminal UI (TUI) is used when stdin and stdout are a terminal, `TERM` is not `dumb`,
neither `CI` nor `JSP_NO_TUI` is set, `--no-tui` was not passed, and Node can load `node:ffi` (by
default on 26.9 or newer, or with `--experimental-ffi` on 26.4 through 26.8). The
UI draws a title bar whose tile names the server's state, the log, a side pane with the players,
TPS, tick time, memory, and uptime (in the status bar instead when the terminal is too narrow for
the pane), and an input line with history and command completion. In this mode the process you started is a host: it owns the
terminal and runs the server as a child process, so a crash or a `--watch` restart of the server
never leaves your terminal in a broken state. A Node with `node:ffi` is required because the renderer is
loaded through `node:ffi`, which arrived in that release.

The plain line console is used elsewhere, including in Docker, under systemd, in hosting panels
that feed stdin, over pipes, and in CI. In that mode, the server runs in-process and behaves like
a classic console program. Each line you write to stdin runs as a command, and each log record is
one plain line on stdout, so `docker logs` and panel log viewers show exactly what the log file
does. If Node cannot load `node:ffi`, the server prints one line naming the reason before startup.

You can force plain mode with the `--no-tui` flag or by setting `JSP_NO_TUI=1` in the
environment. The environment variable is the right choice for container images and service
units, since it applies even when someone runs the image with `-it`. The repository `Dockerfile`
sets it.

The remaining flags:

*   `--watch` restarts the server when a workspace source file or a loaded pack's data changes,
    and regenerates `bedrock-data` first when its captures or generator changed. When a loaded
    pack's script changes, it runs `/reload` instead, so the scripts start over and the world keeps
    running. `pnpm run dev` passes it for you. What the watcher last did (watching, a change,
    generating, restarting, a crash) shows on the TUI's activity line above the input rather than
    in the log.
*   `--headless` runs the server with no console at all: stdin is left alone and nothing is
    read from it. Use it when a wrapper owns the terminal and only the log file matters.
*   `--no-tui` forces the plain line console even on an interactive terminal.

### Keys in the terminal UI

Press `?` on an empty input line to open the help overlay, which lists every binding. `Ctrl+K`
(`⌘K` on macOS) opens the command palette, which finds server commands, online players and the
console's own actions by name. The keys you'll need first:

| Key | What it does |
| --- | --- |
| `Enter` | Run the typed command |
| `Up` / `Down` | Move through command history |
| `Tab` | Complete the command name |
| `Ctrl+C` | Clear the input line. Pressing it again on an empty line within two seconds stops the server; a press while the server is stopping kills it. |
| `PgUp` / `PgDn` | Scroll the log, even while you type. Scrolling up pauses following so new lines don't move what you're reading. |
| `End` | Jump to the newest line and resume following |
| `Ctrl+L` | Clear the visible log (the buffer is kept) |
| `?` | Help overlay, on an empty line |
| `Esc` | Close an overlay or cancel a search. With nothing open, it moves the keyboard between the command line and the log, where single letters such as `g` and `n` scroll and search. Typing any other character there starts a command. |

On macOS the console uses Command for its own shortcuts and shows modifiers as symbols: `⌘K` opens
the command palette and `⌘B` shows the details pane. Most macOS terminals keep Command shortcuts
such as `⌘K` and `⌘F` for themselves, so the Control form (`⌃K`, `⌃B`) works too. Keys that mean
the same thing in every terminal, such as `⌃C`, `⌃R` and `⌃L`, stay on Control.

When a log line carries a Java text component, the underlined parts answer a click. A
`suggest_command` click fills the command line, `run_command` runs the command as the console,
`open_url` opens an `http` or `https` page, and `copy_to_clipboard` copies the value. Shift-click
inserts the component's `insertion` text at the cursor, as a Java client does. Dragging still
selects log text.

## Configuration

New servers keep their settings in `config.json` in the working directory
(`jsp/` during development). The server creates it on first start, with every
setting preceded by a comment explaining it and a `$schema` URL for the
matching package version.

The file is yours to edit. The server only ever changes the key it is
writing: your comments, blank lines and the order of the keys stay as they
are. When a new version adds a setting, the server adds that key and its
comment to the end of your file and leaves the rest alone, so there is no
need to regenerate the file after an upgrade.

`config.json` and `permissions.json` also name their layout in `schemaVersion`,
<!-- fact:config.schemaVersion -->1<!-- /fact --> and <!-- fact:permissions.schemaVersion -->3<!-- /fact --> in this release. When a release changes the shape or the
defaults of one of them, the server upgrades the file when it starts. It runs
each change between the file's version and the current one in order, so a file
from any older release is brought up to date in one start. Before it writes
the result, it keeps the original beside the file under its old version, such
as <!-- fact:config.backupFile -->`config.json.v0.bak`<!-- /fact -->, and logs one line naming both versions. It never
overwrites an earlier backup: a second one of the same version is named
<!-- fact:config.secondBackupFile -->`config.json.v0-2.bak`<!-- /fact -->. A file already at the current version is not
rewritten. A change that cannot be made, such as a file that sets both `port`
and `server-port`, stops the server with an error and leaves the file as it
was. So does a file whose `schemaVersion` is not a whole number, or is newer
than the server knows, which means a newer server wrote it: update the server,
or restore a backup.

A setting whose value has the wrong JSON type, such as `"allow-list": "true"`
where `true` belongs, does not stop the server. The server uses that setting's
default, leaves the value in the file, and logs a warning as it starts that
names the setting, the type it found and the type it expected.

Older servers kept their settings in `config.yml` or `config.yaml`. The server
does not read those files and ignores them if they exist. Move any settings you
still need into `config.json` (where `//` comments are allowed).

`packet-full-flush-fragments` is an opt-in compression prototype. It stays off by default until
the server has been checked with retail Bedrock clients on Windows and Android.

### Every setting

A fresh server writes these <!-- fact:config.count -->72<!-- /fact --> settings, each with the comment below
above it. The list comes from the code that writes the file, so it matches what your version writes.

<!-- fact:config.table -->
| Setting                                   | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `schemaVersion`                           | The layout of this file. The server upgrades a file an older version wrote and keeps the original beside it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `log-level`                               | How much the console and the log file say: error, warn, info, verbose, debug or silly.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `server-port`                             | The port the server listens on, as Bedrock Dedicated Server's server-port: TCP for NetherNet signaling, and UDP for RakNet and NetherNet. Unless server-udp-ports is set, RakNet's IPv4 listener, NetherNet's players and Bedrock's query all use this one UDP port; RakNet's IPv6 listener uses server-portv6. Bedrock clients look for 19132.                                                                                                                                                                                                                                                                                                                                                              |
| `server-portv6`                           | The UDP port RakNet listens on for IPv6 clients when server-ip is 0.0.0.0. Bedrock clients look for 19133. It may equal server-port.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `server-ip`                               | The address to listen on. 0.0.0.0 accepts connections on every interface.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `level-name`                              | Which entry of `worlds` players join.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `worlds`                                  | Every world the server loads, by name, with its preset, provider and seed. Write the seed as a string; a 64-bit seed written as a number is rounded.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `max-players`                             | How many players may be online at once.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `gamemode`                                | The default game mode for new players: survival, creative, adventure or spectator.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `difficulty`                              | How dangerous the monsters are: peaceful, easy, normal or hard.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `difficulty-locked`                       | Whether the difficulty is locked, so a player's options screen cannot change it. /difficulty still can.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `motd`                                    | The message shown in the server list.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `view-distance`                           | How far players see, in chunks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `preload-radius`                          | How many chunks around spawn to generate before accepting players. 0 skips it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `chunk-workers`                           | How many worker threads to use for chunk generation. 0 keeps it on the server thread.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `chunk-host`                              | Where chunk generation workers run: process (the default) starts a separate low-priority generation process and falls back to threads when it cannot, in-process keeps them in the server process.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `terrain-cache-size-mb`                   | How many megabytes of generated terrain to keep on disk so it is not rebuilt after a restart. 0 turns the cache off.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `chunk-send-budget-ms`                    | How long each tick may spend sending chunks, out of its 50 ms.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `proximity-broadcast`                     | Whether positional packets only go to players near them. Turn off only to debug.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `server-authoritative-block-breaking`     | Whether the server times block breaking, as a Bedrock Dedicated Server does. Off leaves it to the client.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `education-features`                      | Whether Bedrock clients join with Education Edition features on, as the Education toggle in world settings does.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `fluid-replacement`                       | Which edition decides what flowing water and lava wash away: java follows Java's #minecraft:washed_away_by_fluids tag, keeps flowing fluids out of waterloggable blocks and lets a water source waterlog one, bedrock follows each block's Bedrock liquid reaction.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `console-command-dialect`                 | Which edition's command syntax the console reads: java for Java's commands and selectors, as a datapack writes them, or bedrock for Bedrock's, as a Bedrock Dedicated Server's console does.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `entity-tracking-hysteresis`              | Chunks past view distance before an entity leaves a player's screen.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `entity-tracking-interval`                | Ticks between entity visibility passes, at least 1.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `keep-alive-interval`                     | Seconds between the pings that check a client is still there, for both editions. 0 sends none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `keep-alive-timeout`                      | Seconds a client may leave a ping unanswered before it is disconnected, for both editions unless bedrock-keep-alive-timeout says otherwise. It is checked as each ping falls due, so it rounds up to whole keep-alive-intervals.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `protocol-window`                         | How many Bedrock releases to accept, counted back from the newest this server supports. 1 accepts the newest only. Upgrading the server moves the window with it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `protocol-content`                        | Which release in protocol-window the world's blocks, items and mobs come from: newest, or oldest so every accepted client has all of them. With newest and a wider window, older clients see a placeholder for what their release lacks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `allow-list`                              | Whether only the players in allowlist.json may join, as on Bedrock Dedicated Server.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `online-mode`                             | Whether players must be signed in: Bedrock players to Xbox Live, Java Edition players to the account Mojang's session server vouches for.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `xbox-achievements`                       | Whether Bedrock players, operators included, can earn Xbox achievements. On, every client is told cheats are off and every command is sent as one that is not a cheat, so operators keep their commands and the server still decides who may run each one. The server also tells each client when its player kills a mob, is killed by an entity or runs a command, which some achievements count. A player earns none while in creative mode, or in a world with experiments on; other players are not affected.                                                                                                                                                                                            |
| `enable-raknet`                           | Whether to accept clients over RakNet, the UDP transport Bedrock used before NetherNet.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `use-raknet-worker`                       | Whether RakNet networking runs in a worker thread.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `enable-nethernet`                        | Whether to accept clients over NetherNet, the WebRTC transport Bedrock Dedicated Server defaults to.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `java-enabled`                            | Whether Java Edition clients can join on java-port.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `java-port`                               | The TCP port Java Edition clients connect to. They look for 25565.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `java-secure-chat`                        | Whether Java Edition players' signed chat reaches other Java players with its signature, so their clients can verify it. With online-mode on, Java clients are also told the server enforces secure chat, and a client without a profile key cannot chat. Off, every line reaches a Java client as a system message.                                                                                                                                                                                                                                                                                                                                                                                         |
| `management-server-enabled`               | Whether to accept clients of Java Edition's Server Management Protocol, JSON-RPC over a WebSocket, which can list players, edit the allow list, bans and operators, and change settings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `management-server-host`                  | The address the management server listens on. Keep it on localhost unless TLS is on.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `management-server-port`                  | The TCP port the management server listens on; 0 picks a free port at every start.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `management-server-secret`                | The secret management clients send as a bearer token: 40 letters and digits. Empty, the server generates one and writes it here.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `management-server-allowed-origins`       | The Origin values a browser may connect to the management server from, such as https://panel.example. A browser with any other origin is refused.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `management-server-tls-enabled`           | Whether the management server serves wss:// with the keystore in management-server-tls-keystore. Off, it serves plain ws://.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `management-server-tls-keystore`          | The PKCS12 keystore the management server serves TLS with.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `management-server-tls-keystore-password` | The keystore password. The MINECRAFT_MANAGEMENT_TLS_KEYSTORE_PASSWORD environment variable takes its place when set.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `status-heartbeat-interval`               | How often, in seconds, the management server sends every client the server status; 0 sends none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `account-linking`                         | Whether a player can link their Java Edition and Xbox accounts with /link, so both play as one player with one record. Off, each account is its own player and links already made are kept but ignored.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `server-udp-ports`                        | The UDP ports NetherNet players use, as Bedrock Dedicated Server's server-udp-ports. A single port, such as 19489, written as a number or a string, puts every player on it. A range, such as 19400-19500, spreads players over its ports and reuses a port once every port has a player. Either can be a public:local mapping for a server behind NAT or port forwarding, such as 29489:19489 or 21200-21300:19400-19500, with the same number of ports on each side. Commas join entries whose local ports form one continuous range. Unset or empty, it is server-port, shared with RakNet. A port that is also server-port or server-portv6 is shared with RakNet. Ignored when enable-nethernet is off. |
| `enable-server-public-ip-lookup`          | Whether NetherNet looks up the public address, by asking a few free web services, once a player reaches none of the addresses it offered, and offers it beside them when that player tries again. It never replaces server-public-ip. Off, it offers only what server-public-ip and the player give it. Ignored when enable-nethernet is off.                                                                                                                                                                                                                                                                                                                                                                |
| `enable-lan-visibility`                   | Whether players on the local network see the server among their LAN games.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `enable-editor`                           | Whether Minecraft Bedrock Editor clients may connect. Editor sessions are still limited to operators.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `log-non-bedrock-signaling`               | Whether to log NetherNet signaling requests that are not from Bedrock clients - web crawlers, browsers opening TLS, and the like - which are answered but otherwise ignored. Off, such requests are answered but produce no warning.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `packet-compression-level`                | The zlib level for outgoing batches, from -1 (zlib's default) to 9.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `packet-compression-algorithm`            | The batch algorithm advertised to clients: zlib (default), snappy, or none. Other choices may use more bandwidth or differ in client support.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `packet-compression-threshold`            | The smallest Bedrock batch body or Java packet to compress, in bytes. 0 leaves everything uncompressed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `packet-full-flush-fragments`             | Prototype: reuse independently compressed packet fragments. Requires retail client validation.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `enable-query`                            | Whether to answer the GameSpy4 query protocol that server lists and status tools use.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `enable-process-title`                    | Whether to show the tick rate in the process title. Some terminals redraw slowly.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `enable-ticking`                          | Whether the world ticks. Off is only for tests, which step the ticks by hand with Server.advanceTick. Until one does, nothing a tick runs happens: no chunks go out, so a joining client never spawns.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `log-excluded-packets`                    | Packet class names kept out of the traffic log at the silly level.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `crafting-recipe-limit`                   | How many recipes to send: -1 for all, 0 for none, or a cap.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `texturepack-required`                    | Whether a player must take the installed addons' resource packs to join, as Bedrock Dedicated Server's texturepack-required. On, a player who declines them is disconnected. Off, a player may join without them.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `disable-client-vibrant-visuals`          | Whether to tell joining Bedrock players to use the next best graphics setting instead of Vibrant Visuals, as Bedrock Dedicated Server's disable-client-vibrant-visuals.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `java-resource-pack-url`                  | The base URL Java Edition clients download the converted resource pack from, for a server behind a CDN or a proxy that does not pass HTTP. Each pack is <base>/<sha1>.zip, named by the SHA-1 of its zip rather than by its file in cache/java-packs/, which is named by what it was converted from; the console names each file and the name to upload it under, beside the older ones. The server checks the URL when a player joins and when the packs change, at most once a minute, and offers a new pack once it serves it. Empty, the server serves the pack from its own Java port.                                                                                                                  |
| `java-resource-pack-merge`                | Addons to merge into one Java Edition resource pack each, rather than one pack per addon: a list of entries, each with addons, the glob patterns of the addon keys it takes, and optionally name, description and icon, a PNG path relative to the server folder, which the merged pack shows in the pack list. An addon joins the first entry that matches it.                                                                                                                                                                                                                                                                                                                                              |
| `stats`                                   | The services the server reports pseudonymous usage statistics to, one section each.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `updates`                                 | How the server checks for a newer JSPrismarine. A key left out follows the build: enabled (on unless the server runs from a checkout), channel (release, or nightly for a nightly build), source (owner/repo or an https URL) and interval (minutes between checks, 360 by default and at least 60). See https://jsprismarine.dev/guide/updates.                                                                                                                                                                                                                                                                                                                                                             |
| `content-strict`                          | Whether a pack that reports an error stops the server instead of loading short.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `content-world-packs`                     | Extra behavior pack directories this world loads, after the vanilla ones.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `content-datapacks`                       | Java datapack directories this world loads, after the vanilla one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `content-java-version`                    | The pinned Java release whose datapack, world generation and data version the server runs, with the blocks, items and mobs of the Bedrock release it pairs with. Empty runs the default release.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
<!-- /fact -->

The server also reads these <!-- fact:config.optionalCount -->16<!-- /fact --> settings, which a fresh file leaves out. Add one to
`config.json` to set it; left out, it keeps the default its description gives.

<!-- fact:config.optionalTable -->
| Setting                                       | What it does                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `player-data-groups`                          | Groups of levels whose players share parts of their record, by group name: each lists its levels and the parts they share, from inventory, armor, offhand, enderChest, health, hunger, experience, gamemode, abilities, spawnPoint and position. Every other part, and every level in no group, keeps a record of its own.                                                               |
| `bedrock-keep-alive-timeout`                  | Overrides keep-alive-timeout for Bedrock clients. Unset, it is keep-alive-timeout or 45, whichever is longer, since a phone stops a game it puts in the background, and a player who glances at a notification or another app should still be there when they come back.                                                                                                                 |
| `server-public-ip`                            | The address NetherNet advertises to players, as Bedrock Dedicated Server's server-public-ip: set it when the server is behind NAT, a firewall or port forwarding. A raw IPv4 or a raw or [bracketed] IPv6, with no port or hostname. Empty advertises the host's own addresses and, to a player joining by address, the address that player typed. Ignored when enable-nethernet is off. |
| `query-port`                                  | The UDP port query answers on for Java Edition, as a Java server's query.port: 25565 when unset. Query always answers for Bedrock on server-port, beside the game, whatever this says. With java-enabled off, this port answers for Bedrock too. Set it to server-port to answer on that port alone.                                                                                     |
| `script-watchdog-enable-shutdown`             | Whether a hang, a stack overflow or running out of memory in a behavior pack script shuts the server down, as Bedrock Dedicated Server's setting of the same name does.                                                                                                                                                                                                                  |
| `script-watchdog-hang-threshold`              | How long the behavior pack scripts of one tick may run before they are stopped, in milliseconds, as the Bedrock Dedicated Server setting of the same name. JSPrismarine counts work rather than time, so the same script stops at the same point on every machine.                                                                                                                       |
| `script-watchdog-memory-limit`                | How many megabytes the behavior pack scripts of one world may allocate together. Going over saves and shuts the server down. 0 sets no limit.                                                                                                                                                                                                                                            |
| `script-random-seed`                          | Where behavior pack scripts' Math.random starts. Unset, it starts somewhere new each time the scripts load, at startup and on /reload. world starts it from each level's seed, and any other value is a fixed seed, read as a world seed is, so the scripts draw the same numbers every time they load.                                                                                  |
| `allow-inbound-script-debugging`              | Whether /script debugger listen and script-debugger-auto-attach's listen mode may open a port for the VS Code script debugger to connect to, as Bedrock Dedicated Server's setting of the same name. Off by default.                                                                                                                                                                     |
| `allow-outbound-script-debugging`             | Whether /script debugger connect and script-debugger-auto-attach's connect mode may connect to a VS Code script debugger that listens, as Bedrock Dedicated Server's setting of the same name. Off by default.                                                                                                                                                                           |
| `force-inbound-debug-port`                    | The one port the script debugger listens on. Once it is set, /script debugger listen takes no port. Unset, auto-attach's listen mode uses 19144.                                                                                                                                                                                                                                         |
| `script-debugger-listen-address`              | The address the script debugger listens on, 127.0.0.1 when unset. An address other than loopback lets other machines debug the scripts, so it needs script-debugger-passcode.                                                                                                                                                                                                            |
| `script-debugger-auto-attach`                 | Whether the script debugger attaches when the default level's scripts load, before they start: disabled, connect (to the debugger at script-debugger-auto-attach-connect-address) or listen (on force-inbound-debug-port). Each mode needs its allow-*-script-debugging setting.                                                                                                         |
| `script-debugger-auto-attach-connect-address` | Where auto-attach's connect mode finds the debugger, as host:port, such as localhost:19144.                                                                                                                                                                                                                                                                                              |
| `script-debugger-auto-attach-timeout`         | How many seconds the server waits for an auto-attached debugger before the scripts start. 0 does not wait.                                                                                                                                                                                                                                                                               |
| `script-debugger-passcode`                    | The passcode the script debugger must send. VS Code asks the person attaching for it. Empty asks for none.                                                                                                                                                                                                                                                                               |
<!-- /fact -->

### Networking

Bedrock clients reach the server over two transports, and it runs both unless `enable-raknet` or
`enable-nethernet` turns one off:

| Transport | Ports | Used by |
| --- | --- | --- |
| RakNet | UDP `server-port` | Clients that join over Bedrock's UDP transport |
| RakNet over IPv6 | UDP `server-portv6`, when `server-ip` is `0.0.0.0` | Clients that reach the server over IPv6 |
| NetherNet | TCP `server-port` to set up the connection, then UDP `server-udp-ports` | Clients that join by address the way Bedrock Dedicated Server expects |
| LAN | UDP <!-- fact:nethernet.lanPort -->7551<!-- /fact -->, with `enable-lan-visibility` on | Players on your local network, who see the server among their LAN games |

A fresh `config.json` names `server-port` and `server-portv6`, 19132 and 19133, the ports
Bedrock clients look for, and `server-udp-ports` as 19132, the same port as `server-port`. A
config without `server-udp-ports` gains it with its own `server-port`. `query-port`, left out, is <!-- fact:server.queryPort -->25565<!-- /fact -->, as [Query](#query) describes:

| Set in the config | RakNet IPv4 | RakNet IPv6 | NetherNet signaling (TCP) | NetherNet UDP |
| --- | --- | --- | --- | --- |
| The defaults | `server-port` | `server-portv6` | `server-port` | `server-port`, shared with RakNet |
| `server-udp-ports` another port | `server-port` | `server-portv6` | `server-port` | `server-udp-ports` |

So with the defaults a firewall needs `server-port` open for UDP and TCP, and `server-portv6` for
UDP when IPv6 clients should reach the server. RakNet and NetherNet share the UDP port: the server
sorts each datagram by its first bytes and hands it to the transport it belongs to. The IPv6
listener takes IPv6 traffic only, so `server-portv6` may equal `server-port`. A server bound to
one IPv4 address through `server-ip` does not listen on IPv6 at all. A config from before this
release keeps the ports it names: its `port` is renamed `server-port` when the server loads it,
and a file that has both is refused.

Every transport that is on must be able to listen. When another program holds `server-port`,
`server-portv6` or the TCP side of `server-port` that NetherNet signals on, the server does not
start, and its error names the transport, the port and the cause. Turn the transport off with
`enable-raknet` or `enable-nethernet`, or free the port. The LAN port is different: only one
program on a machine can hold it, and when another server or a game already holds it, the server
starts anyway and logs that it is not visible on the local network.

The LAN port answers only addresses on your own network, such as `192.168.x.x` and `10.x.x.x`,
and ignores the rest of the internet even when the port is open to it. In online mode a player
joining by address proves the Xbox key their login names, but a player joining a LAN game has no
way to, so the server checks their login's Xbox signature and lets them in without that proof.

`server-udp-ports` moves NetherNet's UDP elsewhere, as Bedrock Dedicated Server's setting does: one
port every player shares, or a range players are spread over. Behind NAT or port forwarding, a
`public:local` mapping and `server-public-ip` tell players the address and ports to reach, and the
server adds them to every answer beside its own interface addresses. A value Bedrock Dedicated
Server refuses stops the start with its message.

A player who joins by address also gets the address they typed in the answer, when the server's own
addresses do not include it. So a server in a container or behind port forwarding takes joins
without `server-public-ip`, as long as the UDP port is forwarded like the TCP one: with the
defaults, the same public port for both. The server takes the address from the request's `Host`
header and resolves a hostname through DNS. Set `server-public-ip` when players reach signaling
through a proxy on another address, and when the log warns that a join was offered no public
address.

When a player reaches none of the addresses an answer offered, the server looks up its public
address by asking a few free web services in turn, once, and logs the address it found. That
player's next join gets the address beside the others, never in place of `server-public-ip`, and
the log warns when the services report another address than the one `server-public-ip` names.
Players whose joins connect never get it. When every service fails, the log warns and joins are
answered as before. Set `enable-server-public-ip-lookup` to `false` to stop the lookup. A server
bound to a loopback address skips it.

NetherNet runs on a native library that the server's package downloads when it is installed. Where
it cannot load, the server does not start with NetherNet on, and its error says how to fix it;
`"enable-nethernet": false` runs the server on RakNet alone.

The first time NetherNet starts, the server writes its identity key to
<!-- fact:nethernet.identityFile -->`nethernet-identity.pem`<!-- /fact --> in its data directory.
Clients remember the key, and one that meets a different key asks the player to trust the server
again, so keep the file with your worlds when you move or rebuild the server.

### Java Edition

With `java-enabled` on, as it is by default, the server also listens for Java Edition clients on TCP
`java-port`, <!-- fact:server.javaPort -->25565<!-- /fact --> by default. A Java client's server
list then shows the server with its MOTD, the Java release it speaks and the count of players of
both editions, the same count a Bedrock client sees.

A Java Edition player can join and play. With `online-mode` on,
the server asks Mojang's session server whether the player owns their account, as a vanilla server
does, and refuses one it cannot verify; with it off, a player is known by the UUID their name gives,
and the connection is not encrypted, as on a vanilla server. The server configures the client as
vanilla 26.3 does, with the same registries and tags; a client without vanilla's own data pack of
that release, which those registries come from, is turned away with a message that names the pack.
The ban list, the allow list and `max-players` turn a Java player away as they do a Bedrock one,
with vanilla's own message for each. The player then joins as a player like any other: the
server's `playerSpawn` event fires for them, everyone is told they joined and left, their record is
saved and loaded under their own name, they come back in the world and dimension they left, they
stand at the default world's spawn when they are new, and they are sent the world around them out
to `view-distance`, nearest first and paced as a Bedrock player's chunks are, with the blocks and
biomes a Java client knows and the light the server's light engine keeps. As they walk, the chunks
they come into view of follow. Their chat reaches every player and the console, and other
players' chat, the server's messages and command output reach them; their commands run as any
player's do. Players of both editions see a Java player's own skin and cape: Java players from
the signed profile Mojang's session server returned, with the cape and outer layers that player's
skin settings show, and Bedrock players from the skin and cape images the server fetches from
Mojang's texture server as the player joins. A player in offline mode has no signed skin and is
shown with a default one, and so is a player whose skin the texture server does not return in
time, to Bedrock players. Java players see the players and mobs around them,
which come and go from their tab list and screen as Bedrock players' do, and move as
the server moves them, with their equipment and whether they crouch, sprint, swim, glide, sleep or
burn. A Java player's own sprinting, sneaking, jumps and elytra glides count as a Bedrock
player's do: other players see them crouch, sprint and glide, a jump tires them, a firework rocket
they use in flight boosts the glide, and scripts hear their jump and sneak buttons. A Java player can break and place blocks, hit mobs and players, use the item in hand on
nothing or on a mob, as a Bedrock player can, set their inventory in creative mode, and has a
health bar the server keeps current, a death screen and a respawn. They go to the Nether and the
End through portals and commands, and respawn in the dimension their spawn point is in. They see
their own experience and status effects, but cannot yet move items in a survival inventory.
[The Java multiprotocol plan](../plans/java-multiprotocol.md) tracks that work.

To show an icon beside the server in a Java client's server list, put a
<!-- fact:server.iconSize -->64 by 64<!-- /fact --> pixel PNG named
<!-- fact:server.iconFile -->`server-icon.png`<!-- /fact --> in the server's folder, beside
`config.json`, as on a vanilla Java server, and restart. The server logs a file it cannot use and
shows no icon. Bedrock's server list has no icons. An addon can change the icon while the server
runs ([Change what the server list shows](jsprismarine-module.md#change-what-the-server-list-shows)).

When another program holds `java-port`, the server does not start, and its error names the port.
Free it, change `java-port`, or set `java-enabled` to `false`.

The `JSP_JAVA_PORT` environment variable takes the place of `java-port` without changing
`config.json`, as when several servers run on one machine. `0` lets the operating system choose a
free port.

### The management protocol

With `management-server-enabled` on, the server accepts clients of Java Edition's
[Server Management Protocol](https://minecraft.wiki/w/Minecraft_Server_Management_Protocol):
JSON-RPC over a WebSocket, which panels, bots and scripts written for a vanilla Java server use to
list players, edit the allow list, bans and operators, send messages, save, stop and change
settings. The settings carry the names of Java's `server.properties` keys:

- `management-server-host` and `management-server-port` say where it listens. The port is `0` by
  default, which picks a free port at every start and logs it; set one for clients to find.
- `management-server-secret` is what a client sends, as `Authorization: Bearer <secret>`, or, from
  a browser, as the WebSocket subprotocol `minecraft-v1,<secret>`. Left empty, the server
  generates 40 letters and digits on its next start and writes them into `config.json`.
- `management-server-allowed-origins` lists the pages a browser may connect from, such as
  `https://panel.example`. A browser from any other origin is refused.
- `management-server-tls-enabled` is on by default, as on Java, and then the server needs a PKCS12
  keystore in `management-server-tls-keystore`, with its password in
  `management-server-tls-keystore-password` or the `MINECRAFT_MANAGEMENT_TLS_KEYSTORE_PASSWORD`
  environment variable. Without one it does not start. Turn TLS off only for a server that listens
  on `localhost`.
- `status-heartbeat-interval` sends every client the server status every so many seconds; `0`, the
  default, sends none.

A client can ask what this server answers with `rpc.discover`, which lists the methods and
notifications it implements. Players are named by name and UUID, as on Java; a Bedrock player's
UUID is the one their login carries. These parts of the protocol are not there yet:
[IP bans](https://github.com/JSPrismarine/JSPrismarine/issues/3817), operators who are offline
and operator levels ([#3818](https://github.com/JSPrismarine/JSPrismarine/issues/3818)), most
server settings ([#3819](https://github.com/JSPrismarine/JSPrismarine/issues/3819)), notifications
for changes made from the console or by a command
([#3820](https://github.com/JSPrismarine/JSPrismarine/issues/3820)), and a ban's source and expiry
([#3821](https://github.com/JSPrismarine/JSPrismarine/issues/3821)).

#### JSPrismarine's own methods

Beside Java's methods, the management server answers methods of its own in the `jsprismarine:`
namespace, for the server's packs, addons, levels and log. Spell their names in full: a name
without a namespace means `minecraft:`. `rpc.discover` lists them after Java's, with their
schemas, and a Java client calls only the methods it knows, so it works as before. There is no
method that runs a console command.

<!-- fact:management.jsprismarineMethods.table -->
| Method                        | Parameter                | Result             | What it does                                                                                                                         |
| ----------------------------- | ------------------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `jsprismarine:packs/reload`   | none                     | `reload_result`    | Reload the behavior packs as /reload does: sync the addons, compile the functions, restart the scripts and read the permission files |
| `jsprismarine:addons`         | none                     | list of `addon`    | Get every addon addons.json or addons.lock.json names                                                                                |
| `jsprismarine:addons/install` | `addon`: `addon_install` | list of `addon`    | Install an addon from an index, a URL or a path, as addon install does                                                               |
| `jsprismarine:addons/remove`  | `key`: string            | list of `addon`    | Remove an installed addon by its key, as addon remove does                                                                           |
| `jsprismarine:levels`         | none                     | list of `level`    | Get every level, the attached ones first                                                                                             |
| `jsprismarine:levels/create`  | `level`: `new_level`     | `level`            | Create a level, record it in levels.json and attach it                                                                               |
| `jsprismarine:levels/attach`  | `level`: string          | `level`            | Attach a detached level by its name or UUID                                                                                          |
| `jsprismarine:levels/detach`  | `level`: string          | `level`            | Detach an attached level by its name or UUID, moving its players to the entry level                                                  |
| `jsprismarine:levels/delete`  | `level`: string          | `level`            | Delete a level levels.json records, and its files, detaching it first                                                                |
| `jsprismarine:logs`           | `count`: integer         | list of `log_line` | Get the newest log lines since the management server started, oldest first                                                           |
<!-- /fact -->

The server also sends these notifications. The level ones go out for every level that attaches or
detaches, whether a management client, the console or a script asked:

<!-- fact:management.jsprismarineNotifications.table -->
| Notification                                | Parameter               | When                                   |
| ------------------------------------------- | ----------------------- | -------------------------------------- |
| `jsprismarine:notification/scripts/error`   | `error`: `script_error` | A behavior pack script logged an error |
| `jsprismarine:notification/levels/attached` | `level`: `level`        | A level attached                       |
| `jsprismarine:notification/levels/detached` | `level`: `level`        | A level detached                       |
<!-- /fact -->

A parameter is checked against its schema first, and one that does not match gets error -32602,
`Invalid params`. When the server refuses what a method asks, such as installing an addon twice or
deleting the entry level, the client gets error -32000, `Server error`, whose `data` starts with the
code of the error the server threw, as in `PRISMARINE_ADDON_NOT_INSTALLED: no addon is installed as
shop`. The [error reference](../errors/README.md) lists the codes.

`jsprismarine:logs` reads the newest records logged since the management server started, up to
<!-- fact:management.logCapacity -->1000<!-- /fact --> of them, each with its level, time, namespace
and message. A count above that is refused.

These methods need the same secret as Java's. Anyone who holds it can install an addon, which runs
the addon's scripts, as the console's `addon` command can, so keep the secret as you keep console
access.

### Linked accounts

With `account-linking` on, as it is by default, a player who owns both editions can link their
Java Edition account and their Xbox account, so both play as one player: one saved record, one set
of permissions, one set of [pack entries](jsprismarine-module.md#keep-data-about-a-player-in-every-level)
and one live session, so a login on the second edition replaces the first, which
is told it logged in from another location, as vanilla tells a second login of one account. Type
`/link` on one edition to get a short code, then, within five minutes, `/link <code>` on the other.
The account that asked for the code leads: from its next login, the other account plays as it, by
its name. The other account's own record stays saved, and `/unlink` on either side brings it back
from the next login. A ban of either account keeps the linked account out, and an allow list entry
for either account lets it in.

Only accounts a sign-in vouched for can link, so linking needs `online-mode` on. The links are kept
in `account-links.json` beside the ban list. With `account-linking` off, `/link` and `/unlink` say
so, each account is its own player, and the links already made are kept but ignored.

`permissions.json` grants `jsprismarine.command.link` and `jsprismarine.command.unlink` to every
player: a fresh file has them, and an existing one gains them when it is upgraded to version 3, as
[Permissions](#permissions) describes.

Players of both editions may share a name without linking: a Java Edition player and a Bedrock
player called Steve can both play, and each keeps a record of their own. This holds with
`online-mode` off too, where a Java player's record is filed under the UUID vanilla derives from
the name. An `offline` entry in `permissions.json`, `ops.json` or `banned-players.json` still
names the player by name alone, so it covers the Steve of either edition.

### Query

With `enable-query` on, which is the default, the server answers the GameSpy4 query protocol
that server lists and status tools use to read its MOTD, world, player count and player names. A
tool asks for a challenge token first and gets a status reply only by sending that token back, so
a forged source address cannot turn the server into an amplifier.

A basic stat carries what a server list shows: the MOTD, the world, and the online and maximum
player counts. A full stat adds the edition as `game_id`, the Minecraft version of that edition,
the software and its version as `server_engine`, the installed addons as `plugins`, `whitelist` as
`on` or `off` with the allow list, and the names of the players online. Both stats report
`server-public-ip` as the host address when it is set, and the address the server is bound to
otherwise. `plugins` reads as Spigot and PocketMine-MP write it, the software, then a
colon and each addon's name and version, such as `JSPrismarine v1.0.0: warps 1.2.0; tps-bar 0.3.0`.
With no addons installed it is the software alone.

Query answers in two places, as Bedrock and Java servers each do:

- On `server-port`, beside the game, for Bedrock: `game_id` is `MINECRAFTPE` and the version is
  the Bedrock release the server advertises. A firewall needs nothing more for it.
- On `query-port`, <!-- fact:server.queryPort -->25565<!-- /fact --> unless the config sets it, for Java Edition while `java-enabled` is on:
  `game_id` is `MINECRAFT`, the version is the Java release, and `hostport` is `java-port`. With
  `java-enabled` off, this port answers for Bedrock too. A vanilla Java server answers query on
  the port its players join, so status tools look there; keep `query-port` equal to `java-port`
  and open it for UDP in the firewall.

`query-port` gets a socket of its own, bound to `server-ip`; when another program holds that port,
the server starts anyway and logs that query is unavailable there. Set it to `server-port` to
answer only beside the game.

### Worlds

Each entry under `worlds` is one world: its `seed`, the `provider` that stores it on disk and
the `preset` that says which dimensions it has and how each one generates. The server loads
every entry; `level-name` picks the one players join. The preset is a Java
`worldgen/world_preset` id. `minecraft:normal`, the default, is the Overworld, the Nether and
the End with vanilla terrain; `minecraft:flat` is a superflat Overworld that needs no Java data;
`minecraft:large_biomes` and `minecraft:amplified` are the other two vanilla presets.
[dimensions.md](../data-driven/dimensions.md) describes every key and what is behind them.

```json
{
    "worlds": {
        "world": { "preset": "minecraft:normal", "provider": "LevelDB", "seed": "8475011743740320021" }
    }
}
```

`dimensions` changes one dimension at a time without giving up the rest of the preset. Each key
is a Java dimension id, and its entry may set the dimension's `type`, its `generator` or when
it loads. A key you leave out comes from the preset, and an id the preset doesn't have adds a
dimension. This world keeps the Nether and the End from `minecraft:normal` but makes its
Overworld flat, with the same `generator` object a Java datapack writes in a `dimension` file:

```json
{
    "worlds": {
        "world": {
            "seed": "8475011743740320021",
            "provider": "LevelDB",
            "preset": "minecraft:normal",
            "dimensions": {
                "minecraft:overworld": {
                    "generator": {
                        "type": "minecraft:flat",
                        "settings": {
                            "biome": "minecraft:plains",
                            "layers": [
                                { "block": "minecraft:bedrock", "height": 1 },
                                { "block": "minecraft:grass_block", "height": 3 }
                            ]
                        }
                    }
                },
                "minecraft:the_end": { "load": "eager" }
            }
        }
    }
}
```

`load` is `lazy` by default, which builds a dimension the first time something enters it, so a
server nobody takes to the End never pays for it. A lazy dimension skips the spawn search and the
start-region generation an eager one does; the first traveler loads the chunks they arrive in.
`eager` builds it at startup instead, which moves that cost to the start and uses more memory
while the server runs. The Overworld of the world players join is always built at startup. A
player who logged out in a lazy dimension comes back there on the next login, and the server
builds it then if nobody has visited since the boot.

A `generator` may be any of four kinds. `minecraft:noise` is vanilla terrain and needs the Java
data from [section 1.3](#13-world-generation-data); `minecraft:flat`, `jsprismarine:void` (empty
chunks) and `minecraft:debug` (every block state on a grid) need none of it. Without that data,
only `minecraft:normal` and `minecraft:flat` exist as presets, each with the Overworld alone. A
`type` other than the vanilla three has to come from a datapack in the server's pack stack, such
as one listed under `content-datapacks`, and adding an id the preset lacks needs both `type` and
`generator`. Each `type` backs one dimension per world: two dimensions naming the same type stop
the server with an error.

A world remembers the dimensions it was generated with. Changing `preset` or a `generator` for
an existing world does nothing to its terrain: the server keeps the saved stems and logs one
line per dimension where the config disagrees. Start a new world folder for new terrain.

Older configs spelled the same thing as `generator: "Overworld"` or `generator: "Flat"`, with
flat layers under `layers` as `{ "block", "size" }`. The config schema no longer lists either
key, so an editor flags them, but the server still reads both: `Overworld` is
`preset: "minecraft:normal"`, `Flat` is `preset: "minecraft:flat"`, and `layers` becomes a
`minecraft:flat` generator for `minecraft:overworld` with each layer's `size` written as
`height`. It logs once per world that the keys are deprecated and writes the new spelling back
to the file, so you only see the message and the editor's marks until the next start. Any other
`generator` name stops the server with an error, as it did before.

### Managing worlds while the server runs

`/world` creates and manages worlds without a restart. A world it creates is recorded in
`levels.json`, beside `config.json`, and never in the config; the server loads it again at the
next start.

| Command | What it does |
| --- | --- |
| `/world list` | Lists the attached worlds with their players, and the detached ones with their UUIDs. |
| `/world create <name> [preset] [seed]` | Creates a world and attaches it. The preset defaults to <!-- fact:world.createdPreset -->`minecraft:normal`<!-- /fact -->, and the seed to a random one. |
| `/world attach <name>` | Attaches a detached world again, by name or by UUID when detached worlds share a name. |
| `/world detach <name>` | Moves the world's players to the world `level-name` names, then saves and closes it. Its files stay. |
| `/world tp <name> [players]` | Moves you, or the players a selector names, to a world. |

Each subcommand needs its own permission node, `jsprismarine.command.world.<subcommand>`, which
the bare `jsprismarine.command.world` and an operator's status cover; the console may run every
one. A world in the config's `worlds` stays attached as long as the config names it: to detach
it, remove it from the config and restart.

No command deletes a world yet. A script deletes one created while the server ran, with its
files, through `levels.delete` ([the `@jsprismarine/server`
module](jsprismarine-module.md#manage-levels)).

Each world keeps its own player records, so a player moving between worlds leaves their
inventory, health, experience and game mode behind and picks up what they had in the other
world, or starts fresh there. `player-data-groups` lets a group of worlds share parts of the
record; [dimensions.md](../data-driven/dimensions.md#the-runtime-model) covers it. A pack keeps what
should follow a player into every world in
[`playerStore`](jsprismarine-module.md#keep-data-about-a-player-in-every-level).

### World seeds

Write a world's `seed` as a string, as the examples above do.

A Minecraft seed is a 64-bit integer and a JSON number is a double, which is
exact only below 2^53. Written as a number, `8475011743740320021` is read back
as `8475011743740319744` and generates a different world. A number still works
and is exact for seeds below 2^53.

The string is read the way Java reads the text in its world creation box: a
value that parses as a 64-bit integer is that integer, and anything else is
its `String.hashCode`, so `"glacier"` is seed 108181935 here and in Java. An
absent or empty seed is 0.

The same applies to the JSON files beside it (`banned-players.json`,
`ops.json`, and `permissions.json`) and player data: the server changes the
entry it means to and leaves your comments in place. These files may hold
`//` and `/* */` comments and trailing commas. On startup, the server imports
an older world's `level.json` once into its provider and removes the file after
the migration succeeds.

### Permissions

`permissions.json` holds two sections, `groups` and `users`. Every player holds the `default`
group, and every operator holds `operator` as well, so a fresh file is enough to run a server: it
lets every player <!-- fact:commands.defaults -->run `/help`, `/link`, `/list`, `/me`, `/plugins`, `/tps`, `/unlink` and `/version`<!-- /fact -->, and gives
operators <!-- fact:permissions.operatorNode -->`*`<!-- /fact -->, which is every node. A file with a rank looks like this:

<!-- fact:permissions.example -->
```jsonc
{
    "schemaVersion": 3,
    "groups": {
        "default": { "weight": 0, "parents": [], "nodes": [{ "node": "minecraft.command.help" }], "meta": {} },
        "vip": {
            "weight": 10,
            "parents": ["default"],
            "nodes": [{ "node": "minecraft.command.me" }, { "node": "-minecraft.command.kick" }],
            "meta": { "prefix": "§6[VIP]§r " }
        },
        "staff": {
            "weight": 50,
            "parents": ["vip"],
            "nodes": [{ "node": "minecraft.command.*" }],
            "meta": { "prefix": "§c[Staff]§r ", "level": "1" }
        },
        "operator": { "weight": 100, "parents": [], "nodes": [{ "node": "*" }], "meta": {} }
    },
    "users": {
        "xbox": {
            "2535428842768200": {
                "name": "Steve",
                "groups": [{ "group": "staff" }, { "group": "vip", "expires": "2027-01-01T00:00:00.000Z" }],
                "nodes": [{ "node": "minecraft.command.kick" }],
                "meta": {}
            }
        },
        "java": {},
        "offline": { "Alex": { "name": "Alex", "groups": [], "nodes": [], "meta": { "suffix": " ✦" } } }
    }
}
```
<!-- /fact -->

**Groups.** A group has a `weight`, `parents`, `nodes` and `meta`. A heavier group decides
before a lighter one, and a group's parents are read after its own nodes, depth first, with the
group's own weight. The built-in groups, <!-- fact:permissions.builtInGroups -->`default` and `operator`<!-- /fact -->, are always
present and cannot be deleted; a fresh file writes `default` at weight <!-- fact:permissions.defaultWeight -->0<!-- /fact --> and `operator` at weight
<!-- fact:permissions.operatorWeight -->100<!-- /fact -->, a file without one reads as if it had a fresh file's, and you may change their nodes,
weights and meta like any other group's. A group cannot be its own ancestor: `/perms group <group>
parent add` refuses the parent that would close the cycle, and the server drops such a parent
from a hand-edited file with a log line.

**Users.** A user has `groups`, the memberships they hold directly, and `nodes` and `meta` of
their own, which decide before any group's. Users are filed under one section per platform,
<!-- fact:permissions.kinds -->`xbox`, `java` and `offline`<!-- /fact -->: `xbox` by the XUID of an account the server verified against Xbox Live,
`offline` by the name a player typed on a server with `online-mode` off, and `java` by a Mojang
profile UUID once a Java transport exists. These are the keys `ops.json` and `banned-players.json` use too, and a save from
Bedrock Dedicated Server names the same XUIDs. An offline `Steve` is never the Xbox account named
`Steve`. The `name` on a user is the name last seen and is only there for reading the file.

**Nodes.** A node is `scope.name` for one command or feature, `scope.*` for a whole scope, or `*`
for everything; a leading `-` takes the node away instead. A bare `scope.name` also covers
`scope.name.*`, and `scope.*` covers `scope` itself as well as everything under it. The [command reference](commands.md) lists each command's node. A check walks the
player's own nodes, then one tier per group they hold directly, from the heaviest down, groups of
equal weight in name order. A group's tier is its own nodes followed by its parents' depth first,
so an inherited node decides with the weight of the group that inherits it. The first tier that
names the query decides it. Within a tier a specific node beats a wildcard, a longer scope beats a
shorter one, and a negation beats a grant of the same specificity, whatever the groups in the tier
are called, so a group that grants a node and inherits a parent that denies it is denied. A denial
in a lighter group never overrides a grant in a heavier one, and name order only orders separate
tiers of equal weight, so a grant and a denial at equal weight resolve by the groups' names. An
operator holds every node through `operator`, less what a node of their own or a heavier group
takes away. In the example, a player in `vip` alone is refused `/kick` by `vip`'s
`-minecraft.command.kick`. Steve may kick because his own node decides before any group. Without
it, `staff` would refuse him too: its tier holds its own `minecraft.command.*` and, inherited from
`vip`, `-minecraft.command.kick`, and the specific negation beats the wildcard within the tier,
whatever `staff` weighs.

**Meta.** `meta` is a map of strings that packs and the server read: `prefix` and `suffix` for a
chat format or a tab list, <!-- fact:permissions.levelMeta -->`level`<!-- /fact --> for the command level, and anything else a pack
names. Meta resolves in the same order as nodes, first value wins. `level` is read as a whole
number from <!-- fact:permissions.levelRange -->0 to 4<!-- /fact -->, Java's command levels, and sets the level a player runs
commands at; an operator runs at <!-- fact:permissions.operatorLevel -->4<!-- /fact --> whatever their groups say. A player at level 1 sees and runs the commands that need cheats without
being an operator.

**Expiry.** A node or a membership may carry `expires`, an ISO 8601 instant with a time zone such
as `2027-01-01T00:00:00Z`. From that instant the server skips the entry and sends every connected
player their command list and abilities again, and the next write that touches the same record
drops the entry from the file; an entry whose `expires` is not such an instant grants nothing. In
the example, Steve's `vip` membership ends at the start of 2027.

**Editing.** `/perms` edits the file from the console or from a player who holds its nodes; the
[command reference](commands.md#permissions) lists its subcommands, and a behavior pack reads
and writes the same data through
[`permissions` in `@jsprismarine/server`](jsprismarine-module.md#read-and-change-permissions).
You may also edit the file by hand: the server reads it again on `/reload`, on `/perms reload`,
when it changes on disk and before a write that finds it changed, and its own writes change one
record at a time so your comments stay. A write goes to a temporary file that replaces
`permissions.json` only once it is complete, and changes what the server holds only after that, so
a write that fails leaves both as they were. A write that succeeds sends every player it reaches
their command list and abilities again.

**Migration.** A file is upgraded at start as [Configuration](#configuration) describes. A file
written before `schemaVersion` existed, with `defaultPermissions`, `defaultOperatorPermissions`
and `players`, is version <!-- fact:permissions.unversioned -->1<!-- /fact -->, and migrates at the next start: the first list becomes the
`default` group's nodes, the second the `operator` group's, and each `players` entry waits under
`pending` with its UUID as `legacyUuid` until a login with that UUID claims it, which files the
user under their platform and drops the UUID. An old file without a valid `defaultPermissions`
list gives `default` nothing, as the old server read it; one without valid operator defaults gives
`operator` `*`. The old file stays beside the new one as
<!-- fact:permissions.backupFile -->`permissions.json.v1.bak`<!-- /fact -->, and the server logs each waiting entry at startup so you
see who has not returned. Version 3 gives the `default` group of an existing file
<!-- fact:permissions.version3Nodes -->`jsprismarine.command.link` and `jsprismarine.command.unlink`<!-- /fact -->, after its own nodes, unless the group already names
them, granted or negated; no other group changes, and a fresh file has them already. A file the
server cannot upgrade stops the server with an error and is left as it is; one that appears while
the server runs refuses every write and is reported the same way.

### Operators and bans

An entry in `ops.json` or `banned-players.json` names a player by `kind` and `id`, the same
platforms and keys as `users` above. An operator entry written before this, keyed by a login
`uuid`, waits in the file until a login with that UUID claims it, which rewrites the entry with
its `kind` and `id`; the server logs each waiting entry at startup. A ban matches a login by its
`name`, and by its `kind` and `id` as well once it has them, so a ban written before this keeps
matching the name it was written for; the first login it turns away adds the account's `kind` and
`id` to the entry, and the name match stays. `/ban` on a player who is online writes their name
and account. On a name nobody online holds, it writes the account that joined under the name when
[the user cache](#the-user-cache) holds exactly one, and the name alone when it holds none or
several, such as an Xbox `Steve` and a Java `Steve`. `/pardon` lifts
every ban on a name.

`/op` and `/deop` take a selector or a name. A name that matches nobody online is looked up in the
user cache, so a player can be made an operator, or stop being one, while they are away. A name
more than one account joined under, such as an Xbox `Steve` and a Java `Steve`, is refused; name one
in the qualified form `/perms` takes, such as `/op xbox:2535428842768200`. An account linked to
another plays as that account, so a name or key of the linked account changes the operator status
and permissions of the account it is linked to.

### The user cache

`usercache.json` holds the accounts that have joined, as Java's does, so a
command that names a player who is offline can find their account. Each entry has the `name` the
account last joined with, its `kind` and `id`, the login `uuid`, and `expiresOn`, written as
`yyyy-MM-dd HH:mm:ss Z`. A login that is let in writes its entry with an expiry <!-- fact:userCache.expiry -->a month<!-- /fact --> away, and a
lookup that finds a lapsed entry drops it. A name is matched without regard to case. One account of
each kind keeps a name: when another Xbox account joins as `Steve`, the earlier one's entry goes.
The file keeps the <!-- fact:userCache.limit -->1000<!-- /fact --> entries used most recently, most recent first. The server owns the file and
rewrites it whole, so an edit made while it runs is lost.

### The allow list

With `allow-list` on, only the players in `allowlist.json` may join; anybody else is turned away
with "You are not invited to this server.", or a Java player with vanilla's "You are not
white-listed on this server!" The file is Bedrock Dedicated Server's: a list of
entries, each with a `name`, a `xuid` or both, and `ignoresPlayerLimit`. A name matches exactly,
case and all, and a xuid matches the signed-in account. The server writes an empty file on its
first start. A behavior pack script with `@minecraft/server-admin` reads and changes the list
through `dedicatedServer.allowList`, and each change is written to the file at once. A listed
player whose entry has `ignoresPlayerLimit` set joins a full server.

`/allowlist`, or Java's `/whitelist`, manages the list from the console, with Bedrock Dedicated
Server's verbs and replies:

| Command                    | What it does                                                                   |
| -------------------------- | ------------------------------------------------------------------------------ |
| `/allowlist add <name>`    | Adds the name; a name already listed is refused.                               |
| `/allowlist remove <name>` | Takes the name off; a name not listed is refused.                              |
| `/allowlist list`          | Prints the list as a line of JSON behind `###* `, as BDS's console does.       |
| `/allowlist on`            | Turns the list on until the server stops; `allow-list` says what it starts as. |
| `/allowlist off`           | Turns it off until the server stops.                                           |
| `/allowlist reload`        | Reads `allowlist.json` again.                                                  |

`/allowlist on` is refused while `online-mode` is off, as on BDS: an offline login only claims a
name, so anybody could join under a listed one.

The published `@jsprismarine/prismarine` package includes Draft 7 JSON
Schemas under `schemas/`. Each reference uses the exact package version that
wrote the file, served from UNPKG, so a standalone server or binary does not
need a separate npm install to make the schema available. Object files such as
`config.json`, `permissions.json`, and fallback player data contain
a `$schema` property. The root of `ops.json`, `banned-players.json` and `usercache.json` is an array, so those
files instead start with a `JSPrismarine schema` comment holding the versioned
URL. To validate those arrays in VS Code, map the file names in
`settings.json` and replace the URL placeholders with each file's exact URL:

```json
{
    "json.schemas": [
        { "fileMatch": ["ops.json"], "url": "<copy the JSPrismarine schema URL from ops.json>" },
        {
            "fileMatch": ["banned-players.json"],
            "url": "<copy the JSPrismarine schema URL from banned-players.json>"
        },
        { "fileMatch": ["usercache.json"], "url": "<copy the JSPrismarine schema URL from usercache.json>" }
    ]
}
```

The schemas allow comments and trailing commas in editors that support JSONC.

A file that does not parse stops the server with an error naming the file
rather than being replaced by the defaults, so a typo costs a restart, not
the config.
