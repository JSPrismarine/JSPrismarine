import type { CommandInfo, ServerMessage, SupervisorEvent } from '@jsprismarine/console-protocol';
import { isLogLevel, LOG_LEVELS } from '@jsprismarine/logger';
import type { LogLevel } from '@jsprismarine/logger';
import { BoxRenderable, CliRenderEvents, MouseButton } from '@opentui/core';
import type { KeyEvent, MouseEvent, Selection } from '@opentui/core';

import { createConsoleClipboard } from '../clipboard';
import type { ConsoleClipboard } from '../clipboard';
import { createHelpOverlay } from '../help/helpOverlay';
import { createCommandPalette } from '../palette/commandPalette';
import { paletteItems } from '../palette/paletteItems';
import type { PaletteItem } from '../palette/paletteItems';
import { createInputBar } from '../input/inputBar';
import type { CompletionResult } from '../input/inputBar';
import type { CommandHistory } from '../input/history';
import type { InterruptKind } from '../input/keys';
import { COMMAND_CATALOG, keyPlatformFor, resolveCommand } from '../keymap/catalog';
import type { CommandId, KeyPlatform } from '../keymap/catalog';
import type { LogStore } from '../log/logStore';
import { createLogView } from '../log/logView';
import type { LogView } from '../log/logView';
import type { SourceLocation } from '../log/sourceLocation';
import { handleTextClick } from '../click';
import type { TextClick } from '../theme/component';
import { HELP_SEGMENT, createStatusBar } from '../status/statusBar';
import { createDropdown } from '../status/dropdown';
import { formatMemory, formatPlayers, formatTickMs, formatTps, formatUptime, stateSegment } from '../status/segments';
import type { Segment, SegmentBounds, ServerState } from '../status/segments';
import type { DropdownOption } from '../status/dropdown';
import { createToastStack } from '../status/toasts';
import { DEFAULT_TICK_RATE, displayTps, tickTone, tpsTone } from '../tps/plotGraph';
import { pruneSamples } from '../tps/tpsHistory';
import type { TpsSample } from '../tps/tpsHistory';
import { createTpsPage } from '../tps/tpsPage';
import type { ConsoleContext } from '../context';
import { createActivityLine } from './activityLine';
import { commandIndex, usageFor } from '../input/commandUsage';
import { createUsageCard } from '../input/usageCard';
import { createCrashCard } from './crashCard';
import { parseCrash } from './crashReport';
import type { Crash } from './crashReport';
import { INITIAL_DEV_STATE, exitText, reduceDevState } from './devState';
import type { DevState } from './devState';
import { SIDE_PANE_RESIZER_WIDTH, SIDE_PANE_WIDTH, computeLayout } from './layout';
import type { Layout } from './layout';
import { bootStepLabel, createSidePane } from './sidePane';
import type { BootStep } from './sidePane';
import { createTitleBar } from './titleBar';

/** Shared objects the app and its components read. */
export interface AppContext extends ConsoleContext {
    store: LogStore;
    history: CommandHistory;
    /** Clock in epoch milliseconds; defaults to `Date.now`. */
    now?: () => number;
    /** The clipboard copies go to and pastes come from; defaults to the system clipboard. */
    clipboard?: ConsoleClipboard;
    /** How the console spells keys; defaults to the convention of the operating system it runs on. */
    keyPlatform?: KeyPlatform;
}

/** What the server answered to a command line. */
export interface CommandOutcome {
    ok: boolean;
    error?: string;
}

/** Supervisor controls the app triggers from the keyboard. */
export interface AppActions {
    /** Only called after a `supervisor.watching` event with `canRestart: true`. */
    restart(): void;
    stop(): void;
    forceStop(): void;
}

/** Callbacks and labels the host passes to the app. */
export interface AppProps {
    /** Runs a command line on the server. The app shows a toast when the outcome is not ok. */
    onCommand(line: string): Promise<CommandOutcome>;
    /** Completes the text before `cursor` on the server. */
    onComplete(line: string, cursor: number): Promise<CompletionResult>;
    /** Asks the server for its commands with their descriptions and forms. */
    onCommands?(): Promise<readonly CommandInfo[]>;
    /** Opens a source location in the host's configured editor. */
    openSourceLocation?(location: SourceLocation): Promise<void>;
    /** Opens an `http` or `https` URL from a clickable log line. */
    openUrl?(url: string): Promise<void>;
    actions: AppActions;
    serverName?: string;
    version?: string;
}

/** The composed console. Messages and events are pushed in; everything else happens on keys. */
export interface App {
    /** Routes a server message to the store, the status bar, or the side pane. */
    applyServerMessage(message: ServerMessage): void;
    /** Routes a supervisor event to the state tile, the activity line, or the store. */
    applySupervisorEvent(event: SupervisorEvent): void;
    /** Grays the input while the server cannot take commands. */
    setDisabled(flag: boolean): void;
    /** Gives the input line keyboard focus. */
    focus(): void;
    /** Unsubscribes from the renderer and destroys every renderable. */
    dispose(): void;
}

/** Whether a key types one printable character with no modifier beyond Shift. */
const isTypedCharacter = (key: KeyEvent): boolean =>
    !key.ctrl &&
    !key.meta &&
    !key.super &&
    [...key.sequence].length === 1 &&
    key.sequence >= ' ' &&
    key.sequence !== '\u007F';

/** The level filter cycle for Ctrl+F; `undefined` shows every level. */
const LEVEL_CYCLE: readonly (LogLevel | undefined)[] = ['error', 'warn', 'info', undefined];

/** The level filter the console starts with, as the UX note recommends. */
const DEFAULT_LEVEL: LogLevel = 'info';

/** The level filter as the footer names it: the levels it lets through. */
/** Lines of stderr and error logs the console keeps per generation for the crash card. */
const CRASH_LINES = 400;

const levelFilterLabel = (level: LogLevel | undefined): string => {
    if (level === undefined) return 'all levels';
    return level === 'error' ? 'errors only' : `${level} and up`;
};

interface Metrics {
    tps?: number;
    tickMs?: number;
    tickRate?: number;
    players?: { online: number; max: number };
    playerNames?: readonly string[];
    rssBytes?: number;
    uptimeMs?: number;
}

/** Readings the side pane graph draws. */
const PANE_HISTORY_LIMIT = 30;

/**
 * Builds the console tree and wires its components together.
 *
 * The tree is a column: the title bar, a row with the log pane (toasts float over it) and the
 * side pane, the input bar, and the status bar, with the help overlay above everything. The
 * layout follows the terminal size on every resize. Every handler the renderer calls is
 * wrapped so a thrown error becomes a toast and a raw stderr line in the store instead of
 * ending the host.
 */
export function createApp(ctx: AppContext, props: AppProps): App {
    const { renderer, theme, store, history } = ctx;
    const now = ctx.now ?? Date.now;
    const clipboard = ctx.clipboard ?? createConsoleClipboard(renderer);
    const ownsClipboard = ctx.clipboard === undefined;
    const keyPlatform = ctx.keyPlatform ?? keyPlatformFor();
    const components = { renderer, theme };

    let disposed = false;
    let state: ServerState = 'starting';
    let dev: DevState = INITIAL_DEV_STATE;
    let metrics: Metrics = {};
    let server: { version: string; pid: number } | undefined;
    let levelFilter: LogLevel | undefined = DEFAULT_LEVEL;
    let namespaceFilter: string | undefined;
    let namespaceFilterExact = false;
    let search: string | undefined;
    let wrap = true;
    let inputFocused = true;
    let sidePanePreference: boolean | undefined;
    let sidePaneWidth = SIDE_PANE_WIDTH;
    let tpsSamples: TpsSample[] = [];
    /** Whether the input line had focus before the TPS page took it, so closing hands it back. */
    let inputFocusedBeforeTps = true;
    let resizingSidePane = false;
    let resizeStartX = 0;
    let resizeStartWidth = SIDE_PANE_WIDTH;
    /** Whether the host said a restart request will be acted on; only a watching host does. */
    let canRestart = false;
    /** Names the server completes an empty line with; `/name` lines go to the server when `name` is one. */
    let commandNames: ReadonlySet<string> = new Set();
    /** The server's commands with their descriptions and forms, once it has sent them. */
    let commandReference: readonly CommandInfo[] = [];
    /** Counts the requests for the command list, so an older answer never replaces a newer one. */
    let commandsRequest = 0;
    /** The request whose answer the command list holds now. */
    let commandsAnswered = 0;
    /** The first request sent to the server that said hello last; answers to earlier ones are a previous server's. */
    let commandsServerStart = 0;
    let commandsByName: ReadonlyMap<string, CommandInfo> = new Map();
    let layout: Layout = computeLayout(renderer.terminalWidth, renderer.terminalHeight, { sidePaneWidth });
    let jumpCursor = 0;
    /** Whether the command line is off because no server is linked. */
    let disabled = false;

    store.setLevelFilter(levelFilter);

    const root = new BoxRenderable(renderer, {
        id: 'app',
        width: '100%',
        height: '100%',
        flexDirection: 'column',
        backgroundColor: theme.background
    });
    const main = new BoxRenderable(renderer, {
        id: 'app-main',
        width: '100%',
        flexGrow: 1,
        flexShrink: 1,
        flexDirection: 'row'
    });
    const logColumn = new BoxRenderable(renderer, {
        id: 'app-log',
        flexGrow: 1,
        flexShrink: 1,
        flexDirection: 'column',
        overflow: 'hidden'
    });

    const toasts = createToastStack(components);
    const titleBar = createTitleBar(components, { serverName: props.serverName, version: props.version });
    const activityLine = createActivityLine(components);
    const sidePane = createSidePane(components, {
        onClose() {
            sidePanePreference = false;
            applyLayout();
        },
        onOpenTps() {
            guard(openTps)();
        }
    });
    const sidePaneResizer = new BoxRenderable(renderer, {
        id: 'side-pane-resizer',
        position: 'absolute',
        width: SIDE_PANE_RESIZER_WIDTH,
        height: '100%',
        border: ['left'],
        borderColor: theme.border,
        visible: false,
        onMouseDown(event: MouseEvent) {
            if (event.button !== MouseButton.LEFT) return;
            event.preventDefault();
            resizingSidePane = true;
            resizeStartX = event.x;
            resizeStartWidth = layout.sidePaneWidth;
        },
        onMouseDrag(event: MouseEvent) {
            if (!resizingSidePane) return;
            sidePaneWidth = resizeStartWidth + resizeStartX - event.x;
            applyLayout();
            sidePaneWidth = layout.sidePaneWidth;
        },
        onMouseDragEnd() {
            resizingSidePane = false;
        },
        onMouseOver() {
            sidePaneResizer.borderColor = theme.borderFocused;
            renderer.setMousePointer('col-resize');
            renderer.requestRender();
        },
        onMouseOut() {
            if (resizingSidePane) return;
            sidePaneResizer.borderColor = theme.border;
            renderer.setMousePointer('default');
            renderer.requestRender();
        }
    });
    const statusBar = createStatusBar(components);
    const tpsPage = createTpsPage(components, {
        onClose() {
            guard(closeTps)();
        }
    });
    const help = createHelpOverlay(components, { catalog: COMMAND_CATALOG, keyPlatform });
    const palette = createCommandPalette(components, { onChoose: (item) => guard(choosePaletteItem)(item) });
    const dropdown = createDropdown(components);

    root.onMouseDown = (event: MouseEvent): void => {
        if (event.button !== MouseButton.LEFT) return;
        let inStatusBar = false;
        for (let target = event.target; target !== null; target = target.parent) {
            if (target === statusBar.renderable) {
                inStatusBar = true;
                break;
            }
        }
        if (inStatusBar && event.defaultPrevented) return;
        const contains = (renderable: BoxRenderable): boolean =>
            event.x >= renderable.x &&
            event.x < renderable.x + renderable.width &&
            event.y >= renderable.y &&
            event.y < renderable.y + renderable.height;
        if (layout.sidePane === 'overlay' && !contains(sidePane.renderable) && !contains(sidePaneResizer)) {
            sidePanePreference = false;
            applyLayout();
        }
        if (dropdown.isOpen && !contains(dropdown.renderable)) dropdown.close();
        if (help.isVisible && !contains(help.renderable)) help.hide();
        if (palette.isOpen && !contains(palette.renderable)) palette.close();
    };

    /** Turns an exception from a handler into a toast and a raw stderr line. */
    const report = (error: unknown): void => {
        const message = error instanceof Error ? error.message : String(error);
        try {
            toasts.push({ tone: 'danger', text: `console error: ${message}`, sticky: true });
            const lines = (error instanceof Error && error.stack ? error.stack : message).split('\n');
            for (const line of lines) store.appendRaw('stderr', `console: ${line}`, store.generation);
        } catch {
            // The toast stack or the store failed too; there is nothing left to show it in.
        }
    };

    const guard =
        <Args extends unknown[]>(fn: (...args: Args) => void) =>
        (...args: Args): void => {
            if (disposed) return;
            try {
                fn(...args);
            } catch (error) {
                report(error);
            }
        };

    const view: LogView = createLogView(components, {
        store,
        wrap,
        showNamespace: layout.showNamespace,
        levelStyle: layout.levelStyle,
        onFocus: focusLog,
        onOpenSourceLocation: (location) => openSourceLocation(location),
        onTextClick: (click, shift) => clickLogText(click, shift)
    });
    logColumn.add(view.renderable);
    const crashCard = createCrashCard(components);
    logColumn.add(crashCard.renderable);
    const usageCard = createUsageCard(components);
    logColumn.add(usageCard.renderable);
    /** What the current server generation printed to stderr or logged as errors, newest last. */
    let crashLines: string[] = [];
    /** The crash the card shows, while it shows one. */
    let crash: Crash | undefined;
    /** The steps of the server's current start, as it reports them. */
    let bootSteps: BootStep[] = [];

    const input = createInputBar(components, {
        history,
        now,
        keyPlatform,
        onSubmit: guard(submit),
        onComplete: props.onComplete,
        onInterrupt: guard(interrupt),
        onHint: guard((text: string | undefined) => statusBar.setHint(text)),
        serverStopping: () => state === 'stopping',
        onChange: guard(() => refreshUsage()),
        // An open palette owns the keyboard, so a paste belongs to its query, not the hidden line.
        onPaste: (text) => {
            if (!palette.isOpen) return false;
            palette.paste(text);
            return true;
        },
        onFocusChange: guard((focused: boolean) => {
            if (inputFocused === focused) return;
            inputFocused = focused;
            refreshUsage();
            refreshStatus();
        })
    });

    /** Shows the forms of the command on the line while the line has focus. */
    function refreshUsage(): void {
        usageCard.update(inputFocused ? usageFor(input.getValue(), commandsByName) : undefined);
    }

    function openPalette(): void {
        dropdown.close();
        help.hide();
        const commands = commandReference.length > 0 ? commandReference : [...commandNames].map((name) => ({ name }));
        palette.open(paletteItems(COMMAND_CATALOG, commands, metrics.playerNames ?? [], ['view.palette'], keyPlatform));
    }

    /** Runs a chosen console action, or puts a command or a player's name on the command line. */
    function choosePaletteItem(item: PaletteItem): void {
        if (item.kind === 'action') {
            run(item.id);
            return;
        }
        // The TPS page takes plain keys while it shows, so it has to go for the line to get them.
        tpsPage.hide();
        focusInput();
        if (item.kind === 'command') {
            input.setValue(`${item.name} `);
            return;
        }
        const line = input.getValue();
        input.setValue(line === '' || line.endsWith(' ') ? `${line}${item.name}` : `${line} ${item.name}`);
    }

    function focusInput(): void {
        inputFocused = true;
        input.focus();
        refreshUsage();
        refreshStatus();
    }

    function focusLog(): void {
        inputFocused = false;
        input.blur();
        refreshUsage();
        refreshStatus();
    }

    function toggleFocus(): void {
        if (inputFocused) focusLog();
        else focusInput();
    }

    logColumn.add(tpsPage.renderable);
    logColumn.add(toasts.renderable);
    main.add(logColumn);
    main.add(sidePane.renderable);
    main.add(sidePaneResizer);
    root.add(titleBar.renderable);
    root.add(main);
    root.add(activityLine.renderable);
    root.add(input.renderable);
    root.add(statusBar.renderable);
    root.add(help.renderable);
    root.add(palette.renderable);
    root.add(dropdown.renderable);
    renderer.root.add(root);

    function refreshStatus(): void {
        // The title bar's tile shows the state while the title bar is there.
        const left: Segment[] = layout.titleBar ? [] : [stateSegment(state)];
        // The details pane lists the start's steps; without it, the footer names the one running,
        // so a start that takes a while still shows what it is doing.
        const bootStep = bootSteps.findLast((step) => step.finishedAt === undefined);
        if (state === 'starting' && layout.sidePane !== 'inline' && bootStep !== undefined) {
            left.push({ id: 'boot-step', text: `${bootStepLabel(bootStep.id)}…`, tone: 'muted', priority: 99 });
        }
        left.push({
            id: 'error-count',
            text: `ERR ${store.errorCount}`,
            tone: 'danger',
            priority: 98,
            onActivate: store.errorCount > 0 ? () => showLevel('error') : undefined
        });
        left.push({
            id: 'warning-count',
            text: `WARN ${store.warningCount}`,
            tone: 'warning',
            priority: 97,
            onActivate: store.warningCount > 0 ? () => showLevel('warn') : undefined
        });
        // The inline side pane already shows the vitals; repeating them here filled the footer
        // with nothing new.
        const vitals = layout.sidePane !== 'inline';
        if (vitals && metrics.tps !== undefined) {
            left.push({
                id: 'tps',
                text: formatTps(metrics.tps),
                tone: tpsTone(metrics.tps, metrics.tickRate),
                priority: 90,
                onActivate: toggleTps
            });
        }
        if (vitals && metrics.players) {
            left.push({
                id: 'players',
                text: formatPlayers(metrics.players.online, metrics.players.max),
                tone: 'accent',
                priority: 80
            });
        }
        if (!layout.compactStatus) {
            if (vitals && metrics.tickMs !== undefined) {
                left.push({
                    id: 'tick',
                    text: formatTickMs(metrics.tickMs),
                    tone: tickTone(metrics.tickMs, metrics.tickRate) ?? 'muted',
                    priority: 50
                });
            }
            if (vitals && metrics.rssBytes !== undefined) {
                left.push({ id: 'memory', text: formatMemory(metrics.rssBytes), tone: 'muted', priority: 60 });
            }
            if (vitals && metrics.uptimeMs !== undefined) {
                left.push({ id: 'uptime', text: `up ${formatUptime(metrics.uptimeMs)}`, tone: 'muted', priority: 40 });
            }
        }
        statusBar.setLeft(left);
        const focusSegment: Segment = inputFocused
            ? { id: 'focus', text: 'Esc to scroll', tone: 'muted', priority: 10 }
            : { id: 'focus', text: 'Esc to type', tone: 'muted', priority: 10 };
        const helpSegment: Segment = {
            ...HELP_SEGMENT,
            tone: 'accent',
            priority: 110,
            onActivate: () => {
                dropdown.close();
                help.toggle();
            }
        };
        const detailsSegment: Segment = {
            id: 'details',
            text: layout.sidePane === 'overlay' ? '× details' : 'details',
            tone: 'accent',
            priority: 105,
            onActivate: () => {
                dropdown.close();
                help.hide();
                toggleSidePane();
            }
        };
        const filters: Segment[] = [
            {
                id: 'level-filter',
                text: levelFilterLabel(levelFilter),
                tone: 'accent',
                priority: 100,
                onActivate: (bounds) => openLevelDropdown(bounds)
            },
            {
                id: 'namespace-filter',
                text: namespaceFilter === undefined ? 'all sources' : `source ${namespaceFilter}`,
                tone: 'accent',
                priority: 90,
                onActivate: (bounds) => openNamespaceDropdown(bounds)
            }
        ];
        if (store.hiddenCount > 0) {
            filters.push({
                id: 'hidden-count',
                text: `${store.hiddenCount} hidden ×`,
                tone: 'accent',
                priority: 50,
                onActivate: (bounds) => openHiddenDropdown(bounds)
            });
        }
        const right = layout.sidePane === 'inline' ? filters : [detailsSegment, ...filters];
        statusBar.setRight(layout.compactStatus ? [...right, helpSegment] : [focusSegment, ...right, helpSegment]);
    }

    function openLevelDropdown(anchor: SegmentBounds): void {
        help.hide();
        const options: DropdownOption[] = [
            { label: 'All levels', value: 'all' },
            ...LOG_LEVELS.map((level) => ({ label: `${level} and more severe`, value: level }))
        ];
        dropdown.open({
            title: 'Log level',
            anchor,
            options,
            selectedValue: levelFilter ?? 'all',
            onSelect(value) {
                if (value !== 'all' && !isLogLevel(value)) return;
                levelFilter = value === 'all' ? undefined : value;
                store.setLevelFilter(levelFilter);
                refreshStatus();
            }
        });
    }

    function openNamespaceDropdown(anchor: SegmentBounds): void {
        help.hide();
        const namespaces = store.namespaces();
        const options: DropdownOption[] = [{ label: 'All namespaces', value: 'all' }];
        if (namespaceFilter !== undefined && !namespaceFilterExact) {
            options.push({ label: `Pattern: ${namespaceFilter}`, value: `pattern:${namespaceFilter}` });
        }
        for (const namespace of namespaces) {
            options.push({ label: namespace, value: `namespace:${namespace}` });
        }
        if (namespaceFilter !== undefined && namespaceFilterExact && !namespaces.includes(namespaceFilter)) {
            options.push({ label: `Current: ${namespaceFilter}`, value: `namespace:${namespaceFilter}` });
        }

        dropdown.open({
            title: 'Namespace',
            anchor,
            options,
            selectedValue:
                namespaceFilter === undefined
                    ? 'all'
                    : namespaceFilterExact
                      ? `namespace:${namespaceFilter}`
                      : `pattern:${namespaceFilter}`,
            onSelect(value) {
                if (value === 'all') {
                    namespaceFilter = undefined;
                    namespaceFilterExact = false;
                } else if (value.startsWith('pattern:')) {
                    namespaceFilter = value.slice('pattern:'.length);
                    namespaceFilterExact = false;
                } else if (value.startsWith('namespace:')) {
                    namespaceFilter = value.slice('namespace:'.length);
                    namespaceFilterExact = true;
                } else {
                    return;
                }
                store.setNamespaceFilter(namespaceFilter, namespaceFilterExact, namespaceFilterExact);
                refreshStatus();
            }
        });
    }

    function openHiddenDropdown(anchor: SegmentBounds): void {
        help.hide();
        const options: DropdownOption[] = [{ label: 'Show all logs', value: 'clear-all' }];
        if (levelFilter !== undefined) options.push({ label: 'Clear level filter', value: 'clear-level' });
        if (namespaceFilter !== undefined) options.push({ label: 'Clear namespace filter', value: 'clear-namespace' });

        dropdown.open({
            title: `${store.hiddenCount} hidden`,
            anchor,
            options,
            onSelect(value) {
                if (value === 'clear-all') {
                    clearFilters();
                    return;
                }
                if (value === 'clear-level') {
                    levelFilter = undefined;
                    store.setLevelFilter(undefined);
                } else if (value === 'clear-namespace') {
                    namespaceFilter = undefined;
                    namespaceFilterExact = false;
                    store.setNamespaceFilter(undefined);
                } else {
                    return;
                }
                refreshStatus();
            }
        });
    }

    function clearFilters(): void {
        dropdown.close();
        levelFilter = undefined;
        namespaceFilter = undefined;
        namespaceFilterExact = false;
        store.setLevelFilter(undefined);
        store.setNamespaceFilter(undefined);
        refreshStatus();
    }

    function refreshSidePane(): void {
        const paneSamples = tpsSamples.slice(-PANE_HISTORY_LIMIT);
        sidePane.update({
            state,
            players: metrics.players,
            playerNames: metrics.playerNames,
            tps: metrics.tps,
            tpsHistory: paneSamples.map((sample) => sample.tps),
            tpsRate:
                paneSamples.length === 0 ? metrics.tickRate : Math.max(...paneSamples.map((sample) => sample.rate)),
            tickMs: metrics.tickMs,
            tickRate: metrics.tickRate,
            server,
            uptimeMs: metrics.uptimeMs,
            rssBytes: metrics.rssBytes,
            dev,
            boot: bootSteps,
            now: now()
        });
    }

    function refreshTpsPage(): void {
        tpsPage.update({ samples: tpsSamples, now: now(), tickMs: metrics.tickMs });
    }

    /** Shows the TPS page and takes keyboard focus off the input so the page's keys are not typed. */
    function openTps(): void {
        if (tpsPage.isVisible) return;
        dropdown.close();
        help.hide();
        inputFocusedBeforeTps = inputFocused;
        focusLog();
        refreshTpsPage();
        tpsPage.show();
    }

    function closeTps(): void {
        if (!tpsPage.isVisible) return;
        tpsPage.hide();
        if (inputFocusedBeforeTps) focusInput();
    }

    function toggleTps(): void {
        if (tpsPage.isVisible) closeTps();
        else openTps();
    }

    function applyLayout(): void {
        const next = computeLayout(renderer.terminalWidth, renderer.terminalHeight, {
            sidePaneVisible: sidePanePreference,
            sidePaneWidth,
            activityLine: dev.activity !== undefined
        });
        const previous = layout;
        layout = next;

        titleBar.renderable.visible = next.titleBar;
        sidePane.setMode(next.sidePane, next.sidePaneWidth);
        tpsPage.setSize(next.logWidth, next.logHeight);
        sidePaneResizer.visible = next.sidePane !== 'hidden';
        sidePaneResizer.position = 'absolute';
        sidePaneResizer.width = SIDE_PANE_RESIZER_WIDTH;
        sidePaneResizer.height = '100%';
        sidePaneResizer.top = 0;
        if (next.sidePane === 'inline') {
            sidePaneResizer.left = next.logWidth;
            sidePaneResizer.right = undefined;
        } else if (next.sidePane === 'overlay') {
            sidePaneResizer.left = undefined;
            sidePaneResizer.right = next.sidePaneWidth - SIDE_PANE_RESIZER_WIDTH;
        } else {
            sidePaneResizer.left = undefined;
            sidePaneResizer.right = undefined;
        }
        sidePaneResizer.zIndex = next.sidePane === 'overlay' ? 6 : undefined;
        if (next.levelStyle !== previous.levelStyle) view.setLevelStyle(next.levelStyle);
        if (next.showNamespace !== previous.showNamespace) view.setShowNamespace(next.showNamespace);
        refreshStatus();
        refreshSidePane();
    }

    /** Says why the command line is off: the server is on its way, or it is down. */
    function refreshInputHint(): void {
        input.setDisabled(disabled, state === 'starting' ? 'the server is starting' : undefined);
    }

    function setState(next: ServerState): void {
        state = next;
        if (disabled) refreshInputHint();
        titleBar.setState(next);
        refreshStatus();
        refreshSidePane();
    }

    function setDev(next: DevState): void {
        const lineAppears = (dev.activity === undefined) !== (next.activity === undefined);
        dev = next;
        activityLine.update(next.activity, next.watchRoot);
        // The line takes a row from the log, so the layout follows when it comes or goes.
        if (lineAppears) applyLayout();
        else refreshSidePane();
    }

    function setSearch(query: string | undefined): void {
        search = query;
        store.setSearch(query);
        view.setSearchHighlight(query);
        refreshStatus();
    }

    /** Scrolls the visible record at `index` into view and remembers it for the next jump. */
    function scrollToIndex(index: number): void {
        view.scrollTo(index);
        jumpCursor = index;
    }

    function jumpToLevel(level: LogLevel): void {
        const total = store.visible().length;
        const from = jumpCursor > 0 && jumpCursor < total ? jumpCursor : total;
        const index = store.nextOfLevel(from, level, -1);
        if (index === undefined) {
            jumpCursor = total;
            toasts.push({ tone: 'muted', text: `no earlier ${level === 'warn' ? 'warnings' : 'errors'}` });
            return;
        }
        scrollToIndex(index);
    }

    function showLevel(level: LogLevel): void {
        dropdown.close();
        help.hide();
        levelFilter = level;
        namespaceFilter = undefined;
        namespaceFilterExact = false;
        search = undefined;
        store.setLevelFilter(level);
        store.setNamespaceFilter(undefined);
        store.setSearch(undefined);
        view.setSearchHighlight(undefined);
        jumpCursor = store.visible().length;
        refreshStatus();
        focusLog();
        jumpToLevel(level);
    }

    function jumpToMatch(direction: 1 | -1): void {
        if (search === undefined) {
            toasts.push({ tone: 'muted', text: 'no search; type /text to search' });
            return;
        }
        const index = store.nextMatch(jumpCursor, direction);
        if (index === undefined) {
            toasts.push({ tone: 'muted', text: `no matches for "${search}"` });
            return;
        }
        scrollToIndex(index);
    }

    function cycleLevelFilter(): void {
        const next = LEVEL_CYCLE[(LEVEL_CYCLE.indexOf(levelFilter) + 1) % LEVEL_CYCLE.length];
        levelFilter = next;
        store.setLevelFilter(next);
        refreshStatus();
        toasts.push({ tone: 'muted', text: `showing ${next ?? 'all'} ${next ? 'and above' : 'levels'}` });
    }

    function toggleSidePane(): void {
        sidePanePreference = layout.sidePane === 'hidden';
        applyLayout();
    }

    /** Asks the server which command names it knows, so `/name` can be told apart from a search. */
    function learnCommandNames(newServer = false): void {
        const request = ++commandsRequest;
        if (newServer) commandsServerStart = request;
        // A previous server's list, or an older one than the list already shown, is stale. An
        // older answer from the same server is still the best list there is when it is the
        // first back: the ask sent at hello can answer late, after the one sent at running.
        const current = (): boolean => request >= commandsServerStart && request > commandsAnswered;
        if (props.onCommands !== undefined) {
            props.onCommands().then(
                guard((commands: readonly CommandInfo[]) => {
                    if (!current()) return;
                    commandsAnswered = request;
                    commandReference = commands;
                    commandsByName = commandIndex(commands);
                    commandNames = new Set(commandsByName.keys());
                    refreshUsage();
                }),
                () => {
                    // Without the reference the palette lists no commands and no usage shows;
                    // the next hello asks again.
                }
            );
            return;
        }
        props.onComplete('', 0).then(
            guard((result: CompletionResult) => {
                if (!current()) return;
                commandsAnswered = request;
                commandNames = new Set(result.completions);
            }),
            () => {
                // Without names every `/` line stays local; the next hello asks again.
            }
        );
    }

    /**
     * Handles a `/` line locally: `/` clears the search, `/ns:pattern` filters namespaces, and
     * `/text` searches. Returns false when the line is a server command, which includes
     * `/name ...` for every `name` the server completes.
     */
    function localCommand(line: string): boolean {
        if (!line.startsWith('/')) return false;
        const body = line.slice(1).trim();
        if (body === '') {
            setSearch(undefined);
            focusLog();
            return true;
        }
        if (commandNames.has(body.split(/\s+/, 1)[0] ?? '')) return false;
        const namespace = /^(!?)ns:(.*)$/.exec(body);
        if (namespace) {
            const [, invert, pattern] = namespace;
            namespaceFilter = pattern === '' ? undefined : `${invert}${pattern}`;
            namespaceFilterExact = false;
            store.setNamespaceFilter(namespaceFilter);
            refreshStatus();
            focusLog();
            return true;
        }
        setSearch(body);
        const last = store.nextMatch(store.visible().length, -1);
        if (last === undefined) toasts.push({ tone: 'muted', text: `no matches for "${body}"` });
        else scrollToIndex(last);
        focusLog();
        return true;
    }

    function submit(line: string): void {
        if (localCommand(line)) return;
        props.onCommand(line).then(
            guard((outcome: CommandOutcome) => {
                if (!outcome.ok) {
                    const message = outcome.error ?? `command failed: ${line}`;
                    store.appendLocal('error', 'Console', message, now());
                    refreshStatus();
                    toasts.push({ tone: 'danger', text: message });
                }
            }),
            guard((error: unknown) => {
                const message = error instanceof Error ? error.message : String(error);
                store.appendLocal('error', 'Console', `${line}: ${message}`, now());
                refreshStatus();
                toasts.push({ tone: 'danger', text: message });
            })
        );
    }

    function interrupt(kind: InterruptKind): void {
        switch (kind) {
            case 'clear':
                return;
            case 'stop':
                toasts.push({ tone: 'warning', text: 'stopping the server' });
                props.actions.stop();
                return;
            case 'force':
                toasts.push({ tone: 'danger', text: 'forcing the server to stop' });
                props.actions.forceStop();
                return;
        }
    }

    /** The text selected in the log, or else in the command line. */
    function selectedText(): string {
        const fromLog = view.getSelectedText();
        return fromLog === '' ? input.getSelectedText() : fromLog;
    }

    function openSourceLocation(location: SourceLocation): void {
        if (props.openSourceLocation === undefined) {
            toasts.push({ tone: 'muted', text: 'set VISUAL or EDITOR to open source locations' });
            return;
        }
        void props.openSourceLocation(location).catch(report);
    }

    function clickLogText(click: TextClick, shift: boolean): void {
        void handleTextClick(click.click, click.insertion, shift, {
            openUrl: async (url) => {
                if (props.openUrl === undefined) {
                    toasts.push({ tone: 'muted', text: url });
                    return;
                }
                await props.openUrl(url);
            },
            runCommand: (command) => submit(command),
            suggestCommand: (command) => {
                input.setValue(command);
                focusInput();
            },
            copy: async (text) => {
                const copied = await clipboard.copy(text);
                toasts.push({
                    tone: copied ? 'ok' : 'danger',
                    text: copied ? 'copied' : 'could not copy'
                });
            },
            insert: (text) => {
                input.paste(text);
                focusInput();
            }
        }).catch(report);
    }

    /** Keeps the tail of what the server says about errors, for the crash card. */
    function rememberCrashLines(lines: readonly string[]): void {
        crashLines.push(...lines);
        if (crashLines.length > CRASH_LINES) crashLines = crashLines.slice(-CRASH_LINES);
    }

    /** Runs a crash card key: `r` restarts, `o` opens the first frame that names a file, `c` copies. */
    function crashCardKey(name: string): boolean {
        if (crash === undefined) return false;
        switch (name) {
            case 'r':
                run('server.restart');
                return true;
            case 'o': {
                const location = crash.frames.find((frame) => frame.location !== undefined)?.location;
                if (location !== undefined) openSourceLocation(location);
                return location !== undefined;
            }
            case 'c': {
                if (crash.trace === '') return false;
                void clipboard.copy(crash.trace).then(
                    guard((copied: boolean) => {
                        toasts.push(
                            copied
                                ? { tone: 'muted', text: 'copied the trace to the clipboard' }
                                : {
                                      tone: 'warning',
                                      text: 'could not reach the clipboard; copy from your terminal instead'
                                  }
                        );
                    })
                );
                return true;
            }
            default:
                return false;
        }
    }

    function copySelection(): void {
        const text = selectedText();
        if (text === '') {
            toasts.push({ tone: 'muted', text: 'select text to copy' });
            return;
        }
        void clipboard.copy(text).then(
            guard((copied: boolean) => {
                toasts.push(
                    copied
                        ? { tone: 'muted', text: 'copied selection to clipboard' }
                        : { tone: 'warning', text: 'could not reach the clipboard; copy from your terminal instead' }
                );
            })
        );
    }

    /** Pastes the clipboard text for terminals that deliver Cmd+V as a key instead of a paste. */
    function pasteFromClipboard(): void {
        void clipboard.read().then(
            guard((text: string | undefined) => {
                if (text === undefined || text === '') {
                    toasts.push({ tone: 'muted', text: 'the clipboard has no text to paste' });
                    return;
                }
                if (palette.isOpen) {
                    palette.paste(text);
                    return;
                }
                focusInput();
                input.paste(text);
            })
        );
    }

    function toggleWrap(): void {
        wrap = !wrap;
        view.setWrap(wrap);
        toasts.push({ tone: 'muted', text: wrap ? 'wrapping long lines' : 'truncating long lines' });
    }

    function run(id: CommandId): void {
        switch (id) {
            case 'input.historySearch': {
                focusInput();
                const match = history.search(input.getValue());
                if (match === undefined) toasts.push({ tone: 'muted', text: 'no history entry matches' });
                else input.setValue(match);
                return;
            }
            case 'log.pageUp':
                view.pageUp();
                return;
            case 'log.pageDown':
                view.pageDown();
                return;
            case 'log.copySelection':
                copySelection();
                return;
            case 'input.paste':
                pasteFromClipboard();
                return;
            case 'log.top':
                view.toTop();
                return;
            case 'log.bottom':
                view.toBottom();
                return;
            case 'log.search':
                focusInput();
                input.setValue('/');
                return;
            case 'log.searchNext':
                jumpToMatch(1);
                return;
            case 'log.searchPrev':
                jumpToMatch(-1);
                return;
            case 'log.nextError':
                jumpToLevel('error');
                return;
            case 'log.nextWarning':
                jumpToLevel('warn');
                return;
            case 'log.toggleWrap':
                toggleWrap();
                return;
            case 'log.clearView':
                view.clearView();
                return;
            case 'log.filter':
                cycleLevelFilter();
                return;
            case 'view.toggleSidePane':
                toggleSidePane();
                return;
            case 'view.tpsGraph':
                toggleTps();
                return;
            case 'view.help':
                help.toggle();
                return;
            case 'view.toggleFocus':
                toggleFocus();
                return;
            case 'view.palette':
                if (palette.isOpen) palette.close();
                else openPalette();
                return;
            case 'server.restart':
                if (canRestart) props.actions.restart();
                else toasts.push({ tone: 'muted', text: 'restart is only available with --watch' });
                return;
            case 'server.stop':
                props.actions.stop();
                return;
        }
    }

    function escape(): boolean {
        if (palette.isOpen) {
            palette.close();
            return true;
        }
        // The card covers the newest log lines; Esc puts it away until the next crash.
        if (crashCard.isVisible) {
            crashCard.hide();
            return true;
        }
        if (dropdown.isOpen) {
            dropdown.close();
            return true;
        }
        if (tpsPage.isVisible) {
            closeTps();
            return true;
        }
        if (inputFocused && input.isCompleting()) return false;
        if (help.isVisible) {
            help.hide();
            return true;
        }
        if (search !== undefined) {
            setSearch(undefined);
            return true;
        }
        if (layout.sidePane === 'overlay') {
            toggleSidePane();
            return true;
        }
        toasts.clear();
        run('view.toggleFocus');
        return true;
    }

    /**
     * Runs before the input bar's handler. The catalog receives keys only while the log has
     * focus, so shortcut letters remain available to the command editor.
     */
    const onKey = guard((key: KeyEvent) => {
        if (key.name === 'escape' && !key.ctrl && !key.meta && !key.shift) {
            if (escape()) key.preventDefault();
            return;
        }
        if (dropdown.isOpen) {
            key.preventDefault();
            dropdown.handleKeyPress(key);
            return;
        }
        if (help.isVisible) {
            key.preventDefault();
            help.handleKeyPress(key);
            return;
        }
        // The palette key closes the palette as it opened it and a paste shortcut pastes into its query;
        // every other key edits the query.
        const paletteCommand = palette.isOpen ? resolveCommand(key, { inputFocused: false }) : undefined;
        if (palette.isOpen && paletteCommand !== 'view.palette' && paletteCommand !== 'input.paste') {
            key.preventDefault();
            palette.handleKeyPress(key);
            return;
        }
        if (tpsPage.isVisible && !key.ctrl && !key.meta && !key.super) {
            key.preventDefault();
            tpsPage.handleKeyPress(key);
            return;
        }
        // The crash card's keys work while it shows, unless the user is typing a line.
        if (crashCard.isVisible && !key.ctrl && !key.meta && !key.super && input.getValue() === '') {
            if (crashCardKey(key.name)) {
                key.preventDefault();
                return;
            }
        }
        // Ctrl+C copies a selection in the log. Without one it means what it means in every
        // terminal, so it clears the line or stops the server, as it does on the command line.
        if (!inputFocused && key.ctrl && !key.shift && !key.meta && !key.super && key.name === 'c') {
            key.preventDefault();
            if (selectedText() === '') input.handleKey(key);
            else run('log.copySelection');
            return;
        }
        // The placeholder offers `?` for help, so an empty line opens the overlay rather than typing it.
        if (
            inputFocused &&
            input.getValue() === '' &&
            !input.isCompleting() &&
            resolveCommand(key, { inputFocused: false }) === 'view.help'
        ) {
            key.preventDefault();
            run('view.help');
            return;
        }
        const id = resolveCommand(key, { inputFocused });
        if (id !== undefined) {
            key.preventDefault();
            run(id);
            return;
        }
        // A character no shortcut takes starts a command, so typing works without pressing Esc first.
        if (!inputFocused && isTypedCharacter(key)) {
            key.preventDefault();
            focusInput();
            input.paste(key.sequence);
        }
    });
    const onResize = guard(applyLayout);

    renderer.keyInput.on('keypress', onKey);
    /**
     * Copies a finished mouse selection of log text at once. With mouse reporting on, the terminal's
     * own selection is unavailable and many terminals keep Cmd+C for it, so the app cannot count on
     * ever seeing the key. Pressing anything else, such as a tab, a status bar item, or a notice,
     * can also finish a selection and must not touch the clipboard. Cmd+C still copies whatever is
     * selected.
     */
    let copiedSelection: Selection | undefined;
    const onSelection = guard((selection: Selection) => {
        // A press that ends without moving finishes the same selection again; copy each one once.
        if (selection === copiedSelection) return;
        copiedSelection = selection;
        if (view.isLogSelection(selection) && selectedText() !== '') copySelection();
    });

    renderer.on(CliRenderEvents.RESIZE, onResize);
    renderer.on(CliRenderEvents.SELECTION, onSelection);
    applyLayout();
    refreshSidePane();

    function applyServerMessage(message: ServerMessage): void {
        switch (message.type) {
            case 'hello':
                // A hello opens every start, so the steps of the last one are done with.
                bootSteps = [];
                server = { version: message.serverVersion, pid: message.pid };
                tpsSamples = [];
                refreshSidePane();
                refreshTpsPage();
                learnCommandNames(true);
                return;
            case 'log': {
                const { seq, level, namespace, at, message: text, formatted, component } = message;
                store.append({ seq, level, namespace, at, message: text, formatted, component });
                if (level === 'error') rememberCrashLines(text.split('\n'));
                refreshStatus();
                return;
            }
            case 'log.dropped':
                store.appendDropped(message.count);
                return;
            case 'status':
                metrics = {
                    tps: displayTps(message.tps, message.tickRate),
                    tickRate: message.tickRate,
                    tickMs: message.tickMs,
                    players: { online: message.players, max: message.maxPlayers },
                    playerNames: message.playerNames,
                    rssBytes: message.rssBytes,
                    uptimeMs: message.uptimeMs
                };
                tpsSamples.push({
                    at: now(),
                    tps: displayTps(message.tps, message.tickRate),
                    rate: message.tickRate ?? DEFAULT_TICK_RATE
                });
                pruneSamples(tpsSamples, now());
                refreshStatus();
                refreshSidePane();
                refreshTpsPage();
                return;
            case 'boot': {
                const step = bootSteps.find(
                    (candidate) => candidate.id === message.step && candidate.finishedAt === undefined
                );
                if (message.state === 'started' && step !== undefined) step.finishedAt = now();
                else if (message.state === 'starting') bootSteps.push({ id: message.step, startedAt: now() });
                refreshSidePane();
                refreshStatus();
                return;
            }
            case 'lifecycle':
                setState(message.state);
                // The list asked for at hello can come back short when commands register later in
                // the start, or not at all on a slow start; a running server has all of them.
                if (message.state === 'running') learnCommandNames();
                return;
            case 'command.result':
            case 'complete.result':
            case 'commands.result':
            // The host acts on it; the supervisor's state shows the restart.
            case 'restart':
                return;
        }
    }

    function applySupervisorEvent(event: SupervisorEvent): void {
        if (event.type === 'supervisor.output') {
            const lines = event.text.split(/\r?\n/);
            if (lines.at(-1) === '') lines.pop();
            for (const line of lines) store.appendRaw(event.stream, line, store.generation);
            if (event.stream === 'stderr') rememberCrashLines(lines);
            return;
        }
        if (event.type === 'supervisor.watching') canRestart = event.canRestart === true;
        if (event.type === 'supervisor.state') {
            if (event.state === 'starting' && event.generation > 1) {
                store.startGeneration('server restarted', now());
                metrics = {};
                tpsSamples = [];
                refreshSidePane();
                refreshTpsPage();
            }
            state = event.state;
            titleBar.setState(state);
            if (disabled) refreshInputHint();
            // The footer carries the state while the title bar is hidden.
            refreshStatus();
            if (event.state === 'starting') {
                crashLines = [];
                crash = undefined;
                crashCard.hide();
            }
            if (event.state === 'crashed') {
                crash = parseCrash(crashLines);
                crashCard.show({
                    crash,
                    exit: exitText(event.code, event.signal),
                    at: now(),
                    canRestart,
                    canOpen: props.openSourceLocation !== undefined
                });
            }
        }
        setDev(reduceDevState(dev, event, now()));
    }

    return {
        applyServerMessage: guard(applyServerMessage),
        applySupervisorEvent: guard(applySupervisorEvent),
        setDisabled(flag) {
            disabled = flag;
            refreshInputHint();
        },
        focus() {
            focusInput();
        },
        dispose() {
            if (disposed) return;
            disposed = true;
            renderer.keyInput.off('keypress', onKey);
            renderer.off(CliRenderEvents.RESIZE, onResize);
            renderer.off(CliRenderEvents.SELECTION, onSelection);
            if (ownsClipboard) void clipboard.dispose();
            view.dispose();
            input.dispose();
            statusBar.dispose();
            dropdown.dispose();
            toasts.dispose();
            help.dispose();
            palette.dispose();
            crashCard.dispose();
            usageCard.dispose();
            tpsPage.dispose();
            sidePane.dispose();
            titleBar.dispose();
            activityLine.dispose();
            renderer.root.remove(root);
            root.destroyRecursively();
        }
    };
}
