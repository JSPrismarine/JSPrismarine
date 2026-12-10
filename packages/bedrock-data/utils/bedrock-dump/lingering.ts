/**
 * TCP connections a stopped server leaves behind on its port.
 *
 * A NetherNet server signals over HTTP on the TCP side of its game port. When it stops, the
 * connections it closes stay in `TIME_WAIT` on that port for a minute, and a Bedrock Dedicated
 * Server started on the same port before they clear never listens there: it prints its ready line
 * without the `Accepting clients on` line, and every client's signaling request is refused. The
 * exchange capture restarts its server mid-run, so it waits for them to clear first.
 */
import { readFile } from 'node:fs/promises';

/** The kernel's tables of IPv4 and IPv6 TCP sockets, on Linux. */
const TCP_TABLES = ['/proc/net/tcp', '/proc/net/tcp6'] as const;

/** `TIME_WAIT` in the `st` column of a kernel TCP table. */
const TIME_WAIT = '06';

/**
 * How many sockets in one of the kernel's TCP tables are in `TIME_WAIT` with `port` as their
 * local port.
 * @param table - The text of `/proc/net/tcp` or `/proc/net/tcp6`.
 */
export const timeWaitOn = (table: string, port: number): number =>
    table
        .split('\n')
        .slice(1)
        .map((row) => row.trim().split(/\s+/))
        .filter(([, local, , state]) => state === TIME_WAIT && Number.parseInt(local?.split(':')[1] ?? '', 16) === port)
        .length;

/**
 * How many sockets on this host are in `TIME_WAIT` on local port `port`, or undefined where the
 * kernel's tables cannot be read, as on macOS, whose capture runs the server in a container.
 */
export const lingeringOn = async (port: number): Promise<number | undefined> => {
    const tables = await Promise.all(TCP_TABLES.map((path) => readFile(path, 'utf8').catch(() => undefined)));
    if (tables.every((table) => table === undefined)) return undefined;
    return tables.reduce((count, table) => count + (table === undefined ? 0 : timeWaitOn(table, port)), 0);
};

/** What {@link waitForPortToClear} needs beyond the port. */
export interface PortClearOptions {
    /** How long to wait at most. The kernel holds a `TIME_WAIT` socket for 60 seconds. */
    readonly timeoutMs: number;
    readonly intervalMs?: number;
    /** Counts the lingering sockets; {@link lingeringOn} unless a test gives another. */
    readonly count?: (port: number) => Promise<number | undefined>;
    readonly sleep?: (ms: number) => Promise<void>;
    readonly now?: () => number;
}

/**
 * Waits until no socket lingers in `TIME_WAIT` on `port`, so a server started next can listen.
 * @returns How many lingered when it was called, or undefined where they cannot be counted.
 * @throws Error when some still linger after `timeoutMs`.
 */
export const waitForPortToClear = async (port: number, options: PortClearOptions): Promise<number | undefined> => {
    const {
        timeoutMs,
        intervalMs = 1000,
        count = lingeringOn,
        sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
        now = Date.now
    } = options;
    const first = await count(port);
    const until = now() + timeoutMs;
    for (let left = first; left !== undefined && left > 0; left = await count(port)) {
        if (now() >= until) {
            throw new Error(`${left} connections still linger in TIME_WAIT on port ${port} after ${timeoutMs} ms`);
        }
        await sleep(intervalMs);
    }
    return first;
};
