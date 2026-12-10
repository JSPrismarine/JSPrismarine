import type { SupervisorState } from '@jsprismarine/console-protocol';
import type { ConsoleFrontend } from './frontends';
import type { Supervisor } from './Supervisor';

/**
 * How long the host waits for the child to finish its shutdown after a fatal error before it
 * kills the child. Long enough for a world save, short enough that a host whose own state is
 * already broken does not linger.
 */
export const FATAL_STOP_DEADLINE_MS = 60_000;

/** The supervisor states in which no child is running or being spawned, so none needs stopping. */
const NO_CHILD: ReadonlySet<SupervisorState> = new Set(['stopped', 'crashed', 'waiting']);

/** Options for {@link handleFatalErrors}. */
export interface FatalErrorOptions {
    /**
     * Stops the child the way an interrupt does, so it saves its world, and kills it with
     * `forceStop` if it has not exited by {@link FATAL_STOP_DEADLINE_MS}.
     */
    supervisor: Pick<Supervisor, 'stop' | 'forceStop' | 'onEvent' | 'state'>;
    /** Closed before the error is printed, so the message lands on a restored terminal. */
    ui: Pick<ConsoleFrontend, 'close'>;
    /** Defaults to `process.exit`. */
    exit?: (code: number) => void;
    /** Defaults to `process.stderr.write`. */
    stderr?: (text: string) => void;
}

/** Something that raises the fatal error events, normally `process`. */
export interface FatalErrorSource {
    on(event: 'uncaughtException', listener: (error: Error) => void): unknown;
    on(event: 'unhandledRejection', listener: (reason: unknown) => void): unknown;
    off(event: 'uncaughtException', listener: (error: Error) => void): unknown;
    off(event: 'unhandledRejection', listener: (reason: unknown) => void): unknown;
}

const describeError = (error: unknown): string =>
    error instanceof Error ? (error.stack ?? `${error.name}: ${error.message}`) : String(error);

/**
 * Gives the host a fatal path of its own. Without one an uncaught exception took Node's
 * default exit and left the child to notice the IPC disconnect and shut down on its own, with
 * no SIGTERM or SIGKILL behind it; a child stuck in shutdown became an orphan. The handler
 * asks the child to stop as an interrupt does, since a bug in the host, such as one in the
 * TUI, is no reason to throw away the world the child has not saved yet. It closes the
 * frontend on a best-effort basis, prints the error, and exits 1 once the child has exited.
 * A child still running after {@link FATAL_STOP_DEADLINE_MS} is killed. A second fatal error
 * while that runs is ignored.
 *
 * @returns A function that removes the handlers again.
 */
export const handleFatalErrors = (options: FatalErrorOptions, source: FatalErrorSource = process): (() => void) => {
    const exit = options.exit ?? ((code: number) => process.exit(code));
    const stderr = options.stderr ?? ((text: string) => process.stderr.write(text));
    const { supervisor } = options;
    let handled = false;

    const onFatal = (error: unknown): void => {
        if (handled) return;
        handled = true;
        let printed = false;
        const reported = options.ui
            .close()
            .catch(() => {})
            .then(() => {
                stderr(`${describeError(error)}\n`);
                printed = true;
            });

        if (NO_CHILD.has(supervisor.state)) {
            void reported.then(() => exit(1));
            return;
        }

        const deadline = setTimeout(() => supervisor.forceStop(), FATAL_STOP_DEADLINE_MS);
        const stopListening = supervisor.onEvent((event) => {
            if (event.type !== 'supervisor.state' || event.state !== 'stopped') return;
            clearTimeout(deadline);
            stopListening();
            // At once when the error is out: the supervisor's own exit, with the child's code,
            // follows this event a few microtasks later.
            if (printed) exit(1);
            else void reported.then(() => exit(1));
        });
        supervisor.stop();
    };

    source.on('uncaughtException', onFatal);
    source.on('unhandledRejection', onFatal);
    return () => {
        source.off('uncaughtException', onFatal);
        source.off('unhandledRejection', onFatal);
    };
};
