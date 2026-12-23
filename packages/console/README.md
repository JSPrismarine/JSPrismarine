# @jsprismarine/console

[![Join the Discord Server](https://img.shields.io/discord/704967868885762108?color=%237289DA&label=Discord)](https://discord.gg/kZZCDyCBbW)
[![npm](https://img.shields.io/npm/dt/@jsprismarine/console)](https://www.npmjs.com/package/@jsprismarine/console)

Terminal user interface for the JSPrismarine server console, built on [OpenTUI](https://opentui.com).

The server entry point in `@jsprismarine/server` imports this package lazily, and only when it has decided to run the UI: stdin and stdout are a terminal, `JSP_NO_TUI` and `--no-tui` are absent, and Node can load `node:ffi` (26.9 or newer, or 26.4 with `--experimental-ffi`). In every other situation the server uses its plain line console and this package is never loaded, so a Docker image or a hosting panel pays nothing for it. The UI talks to the server over the messages in `@jsprismarine/console-protocol`; nothing outside this package imports `@opentui/core`.

Requires Node.js 26.9 or later, or 26.4 and later started with `--experimental-ffi`: OpenTUI calls its native renderer through `node:ffi`, which shipped in 26.4 behind a flag and is on by default from 26.9. Older versions can't load the renderer, which is why the server falls back to the plain console instead of failing.

## Layout

Each component is a factory in its own file, `create<Name>(ctx, props)`, with a sibling `*.test.ts`. Logic that doesn't need a renderer (log windowing, history, completion, segment truncation) lives in plain modules with their own tests.

| Directory | Owns |
| --- | --- |
| `src/theme/` | Color roles resolved against the terminal's capabilities, styled `§` text, and Java text components with clicks |
| `src/log/` | Bounded log storage with filter-aware retention, windowed rendering, line formatting, and badges |
| `src/input/` | The input bar, command history, completion state, and the usage card for the command being typed |
| `src/status/` | The status bar, its segments, and toasts |
| `src/help/` | The help overlay generated from the key map |
| `src/keymap/` | The key map: every shortcut, bound and spelled for macOS or for Windows and Linux |
| `src/palette/` | The command palette (`⌘K` on macOS, `Ctrl+K` elsewhere) and the fuzzy matching that ranks its results |
| `src/tps/` | TPS history, the braille chart of the TPS page, and the details pane's bar graph |
| `src/app/` | Layout, breakpoints, focus, the title bar, side pane, activity line and crash card, and wiring; exports `startConsole` |

## Tests

From the repository root, `pnpm exec vitest run packages/console` runs this package's tests. They render into OpenTUI's test renderer, so they need a Node that loads `node:ffi` too.
