import type { ConsoleMessage, MessageLink, ServerMessage } from '@jsprismarine/console-protocol';
import { isServerMessage, subprocessLink } from '@jsprismarine/console-protocol';
import type { ChildProcess } from 'node:child_process';
import { spawn } from 'node:child_process';
import type { Readable } from 'node:stream';

/** A line of the child's stdout or stderr, without its line terminator. */
export type OutputListener = (stream: 'stdout' | 'stderr', text: string) => void;

/**
 * How the child ended. `code` is 1 and `signal` null when the process could not be spawned at
 * all, so a failed spawn reads like a crash.
 */
export type ExitListener = (code: number | null, signal: NodeJS.Signals | null) => void;

/**
 * How to reach this program again in a new process: the Node flags and the script argument
 * that go before the user's own arguments.
 */
export interface Launch {
    /** The executable to run; defaults to `process.execPath`. */
    execPath?: string;
    /** Node flags, such as `--import tsx` in development. */
    execArgv: readonly string[];
    /** The script to run, or nothing when the executable is the program itself. */
    scriptArgs: readonly string[];
}

/** The timer functions {@link spawnServerChild} schedules its escalation with. */
export type Timers = Pick<typeof globalThis, 'setTimeout' | 'clearTimeout'>;

/** Options for {@link spawnServerChild}. */
export interface ServerChildOptions {
    /** The user's command-line arguments, forwarded ahead of `--role server`. */
    userArgs: readonly string[];
    /** Defaults to {@link currentLaunch}. */
    launch?: Launch;
    /** Defaults to the host's working directory. */
    cwd?: string;
    /** Defaults to the host's environment. */
    env?: NodeJS.ProcessEnv;
    /**
     * How long {@link ServerChild.stop} waits after the `shutdown` message before SIGTERM, unless
     * the child has reported that it is stopping by then; defaults to 1000.
     */
    shutdownGraceMs?: number;
    /**
     * How long {@link ServerChild.stop} waits after SIGTERM, or on Windows after the `shutdown`
     * message, before SIGKILL, unless the child has reported that it is stopping by then;
     * defaults to 10000.
     */
    killGraceMs?: number;
    /**
     * How long {@link ServerChild.stop} lets a child that has reported that it is stopping save
     * its world before SIGKILL, counted from the timer that found it stopping; defaults to
     * 300000, five minutes.
     */
    savingGraceMs?: number;
    /** Defaults to the global timers. */
    timers?: Timers;
    /** Defaults to `process.platform`; tests pass `win32` to exercise the Windows stop path. */
    platform?: NodeJS.Platform;
}

/** One generation of the server process, as the supervisor sees it. */
export interface ServerChild {
    /** Undefined when the spawn itself failed. */
    readonly pid: number | undefined;
    /** The IPC link to this child. It closes when the child exits. */
    readonly link: MessageLink<ServerMessage, ConsoleMessage>;
    /** Receives each line the child writes to its stdout or stderr. */
    onOutput(listener: OutputListener): () => void;
    /** Receives the exit code and signal once the child is gone. */
    onExit(listener: ExitListener): () => void;
    /**
     * Asks the child to stop: first the `shutdown` message, then SIGTERM after the shutdown
     * grace period, then SIGKILL after the kill grace period. A child that has reported
     * `lifecycle stopping` when a timer fires gets neither signal, because a server hands its
     * termination signals back to the kernel once its shutdown starts and either signal would
     * end its world save. It gets the saving grace period to finish instead, and SIGKILL after
     * that; {@link ServerChild.kill} ends it sooner. On Windows `kill('SIGTERM')` terminates the process outright, so there
     * the message alone gets the whole kill grace period before SIGKILL. Calling it again has no
     * effect.
     */
    stop(): void;
    /** Kills the child outright with SIGKILL. */
    kill(): void;
}

/**
 * Works out how to spawn this program again. Under Node the child runs the same script with
 * the same Node flags. In a single-executable application the binary is the program: there is
 * no script argument, Node flags are baked into the executable, and the child reads its
 * arguments from `process.argv.slice(2)` just like a script would.
 */
export const currentLaunch = async (): Promise<Launch> => {
    // Bun's compiled binaries are the program the same way a single executable is, and Bun
    // implements no `node:sea`, so awaiting that import there rejects instead of answering.
    const bunMain = (globalThis as { Bun?: { main?: string } }).Bun?.main;
    if (bunMain !== undefined) {
        // `/$bunfs/` on POSIX, `B:\~BUN\` on Windows.
        const compiled = bunMain.includes('/$bunfs/') || bunMain.includes('~BUN');
        if (compiled) return { execArgv: [], scriptArgs: [] };
    } else {
        const { isSea } = await import('node:sea');
        if (isSea()) return { execArgv: [], scriptArgs: [] };
    }
    const script = process.argv[1];
    return { execArgv: process.execArgv, scriptArgs: script === undefined ? [] : [script] };
};

const forwardLines = (stream: Readable | null, emit: (text: string) => void): void => {
    if (!stream) return;
    let rest = '';
    stream.setEncoding('utf8');
    stream.on('data', (chunk: string) => {
        const lines = (rest + chunk).split('\n');
        rest = lines.pop() ?? '';
        for (const line of lines) emit(line.endsWith('\r') ? line.slice(0, -1) : line);
    });
    stream.on('end', () => {
        if (rest.length > 0) emit(rest);
        rest = '';
    });
};

/**
 * Spawns one server child with `--role server` appended to the user's arguments and an IPC
 * channel for the console protocol. Stdin is closed so only the host ever reads the terminal;
 * stdout and stderr are piped and surface line by line through {@link ServerChild.onOutput}.
 */
export const spawnServerChild = async (options: ServerChildOptions): Promise<ServerChild> => {
    const launch = options.launch ?? (await currentLaunch());
    const timers = options.timers ?? globalThis;
    const shutdownGraceMs = options.shutdownGraceMs ?? 1000;
    const killGraceMs = options.killGraceMs ?? 10_000;
    const savingGraceMs = options.savingGraceMs ?? 5 * 60_000;
    const platform = options.platform ?? process.platform;

    const child: ChildProcess = spawn(
        launch.execPath ?? process.execPath,
        [...launch.execArgv, ...launch.scriptArgs, ...options.userArgs, '--role', 'server'],
        {
            cwd: options.cwd,
            env: options.env ?? process.env,
            stdio: ['ignore', 'pipe', 'pipe', 'ipc']
        }
    );
    const link = subprocessLink<ServerMessage, ConsoleMessage>(child, { validate: isServerMessage });

    const outputListeners = new Set<OutputListener>();
    const exitListeners = new Set<ExitListener>();
    let alive = true;
    let stopping = false;
    /** Whether the child reported `lifecycle stopping`, by itself or in answer to {@link ServerChild.stop}. */
    let childStopping = false;
    let termTimer: ReturnType<typeof setTimeout> | undefined;
    let killTimer: ReturnType<typeof setTimeout> | undefined;

    link.onMessage((message) => {
        if (message.type === 'lifecycle' && message.state === 'stopping') childStopping = true;
    });

    forwardLines(child.stdout, (text) => {
        for (const listener of outputListeners) listener('stdout', text);
    });
    forwardLines(child.stderr, (text) => {
        for (const listener of outputListeners) listener('stderr', text);
    });

    // 'close' rather than 'exit': a process that ran emits both, but one that could not be
    // spawned (ENOENT, EAGAIN, EMFILE) emits only 'error' and 'close'. Node reports a failed
    // spawn with a negative errno as the code, which becomes 1 here so it reads as a crash.
    child.on('close', (code, signal) => {
        alive = false;
        timers.clearTimeout(termTimer);
        timers.clearTimeout(killTimer);
        const exitCode = code === null || code >= 0 ? code : 1;
        for (const listener of exitListeners) listener(exitCode, signal);
    });
    // Without a listener a failed spawn or a failed IPC write would be thrown asynchronously;
    // 'close' is where the supervisor learns about both.
    child.on('error', () => {});

    const kill = (): void => {
        if (alive) child.kill('SIGKILL');
    };

    return {
        pid: child.pid,
        link,
        onOutput(listener) {
            outputListeners.add(listener);
            return () => {
                outputListeners.delete(listener);
            };
        },
        onExit(listener) {
            exitListeners.add(listener);
            return () => {
                exitListeners.delete(listener);
            };
        },
        stop() {
            if (!alive || stopping) return;
            stopping = true;
            const asked = link.send({ type: 'shutdown', v: 1 });
            // A child that has reported `stopping` is saving its world: it gets the saving grace
            // period instead of either signal, and a second interrupt, which calls `kill`, ends
            // it sooner.
            const spareSaving = (): void => {
                killTimer = timers.setTimeout(kill, savingGraceMs);
            };
            const killUnlessSaving = (): void => {
                if (childStopping) spareSaving();
                else kill();
            };
            const term = (): void => {
                if (childStopping) return spareSaving();
                if (alive) child.kill('SIGTERM');
                killTimer = timers.setTimeout(killUnlessSaving, killGraceMs);
            };
            if (!asked) term();
            else if (platform === 'win32') killTimer = timers.setTimeout(killUnlessSaving, killGraceMs);
            else termTimer = timers.setTimeout(term, shutdownGraceMs);
        },
        kill
    };
};
