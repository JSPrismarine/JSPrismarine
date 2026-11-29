import { probeJoin } from '@jsprismarine/nethernet';
import type { SignalingAddress } from '@jsprismarine/nethernet';

/** What {@link waitForSignaling} waits with. The defaults reach the real server on the real clock. */
export interface WaitForSignalingOptions {
    /** How long the port may refuse connections before the wait gives up. */
    readonly timeoutMs: number;
    /** How long to wait between attempts. */
    readonly intervalMs?: number;
    /** Sends one `GET /v1/join`. */
    readonly probe?: (address: SignalingAddress) => Promise<unknown>;
    readonly sleep?: (ms: number) => Promise<void>;
    readonly now?: () => number;
}

/** The socket errors a port gives before anything listens on it, or while a container's port proxy has nothing behind it. */
const NOT_LISTENING = new Set(['ECONNREFUSED', 'ECONNRESET']);

/** Whether a failed `fetch` failed because nothing accepted the connection yet. */
const notListening = (error: unknown): boolean => {
    const cause = error instanceof Error ? error.cause : undefined;
    return typeof cause === 'object' && cause !== null && 'code' in cause && NOT_LISTENING.has(String(cause.code));
};

/**
 * Waits until a NetherNet server's signaling endpoint answers `GET /v1/join`, whatever it answers.
 *
 * A Bedrock Dedicated Server prints its ready line before its signaling port accepts TCP
 * connections, so a client that joins on that line can meet `ECONNREFUSED`
 * ([#3949](https://github.com/JSPrismarine/JSPrismarine/issues/3949)).
 * @param address - The server's host and game port.
 * @param options - The time limit, and the probe and clock to use.
 * @throws {Error} The probe's last error, when it is not a refused connection or the time ran out.
 */
export const waitForSignaling = async (address: SignalingAddress, options: WaitForSignalingOptions): Promise<void> => {
    const {
        timeoutMs,
        intervalMs = 250,
        probe = probeJoin,
        sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
        now = Date.now
    } = options;
    const until = now() + timeoutMs;
    for (;;) {
        try {
            await probe(address);
            return;
        } catch (error) {
            if (!notListening(error) || now() >= until) throw error;
        }
        await sleep(intervalMs);
    }
};
