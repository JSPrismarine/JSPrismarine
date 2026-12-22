/**
 * The pings that check a client of either edition is still there. Each edition sends its own ping,
 * Java's `Clientbound Keep Alive` and Bedrock's `NetworkStackLatency`, and hears its own answer;
 * the timing and the verdict are the same for both. A client that leaves a ping unanswered for the
 * timeout is disconnected. With the timeout at its default of one interval, that is a ping still
 * unanswered when the next one is due, as vanilla Java disconnects it.
 */

/**
 * Runs `run` every `ms` milliseconds until the returned function is called; the real timer unless
 * a test gives its own.
 */
export type KeepAliveTimer = (run: () => void, ms: number) => () => void;

const realTimer: KeepAliveTimer = (run, ms) => {
    const timer = setInterval(run, ms);
    // A ping alone never holds the process open.
    timer.unref();
    return () => clearInterval(timer);
};

/** What a keep-alive does for one connection. */
export interface KeepAliveOptions {
    /** The time between pings, in milliseconds. */
    readonly intervalMs: number;
    /**
     * How long a ping may go unanswered before the client is disconnected, in milliseconds; one
     * interval when left out. It is checked as each ping falls due, so it rounds up to a whole number
     * of intervals, and no new ping goes out while one is unanswered.
     */
    readonly timeoutMs?: number;
    /**
     * Sends the edition's ping, which carries `id`. A ping that waits behind other packets returns
     * a promise for when it left; the client's time to answer starts then.
     */
    ping(id: bigint): Promise<void> | void;
    /** Disconnects the client, which left a ping unanswered for the timeout. */
    timedOut(): void;
    /** The id each ping carries; the time it is sent, in milliseconds, unless a test gives another. */
    readonly idOf?: () => bigint;
    readonly timer?: KeepAliveTimer;
    /**
     * Where the time between a ping and its answer goes, for an edition whose answer names the ping
     * it answers. Left out, nothing is measured.
     */
    readonly roundTrip?: RoundTripTime;
    /** The time in milliseconds the round trip is measured by; the monotonic clock unless a test gives its own. */
    readonly now?: () => number;
}

/**
 * A connection's round trip time, smoothed over the keep-alive answers as vanilla Java smooths a
 * player's latency: each answer moves the estimate a quarter of the way to the new sample. The
 * first sample is taken whole, where vanilla starts from 0 and climbs to it over several answers.
 * @javaSee ServerCommonPacketListenerImpl.handleKeepAlive
 */
export class RoundTripTime {
    private estimate: number | undefined;

    /** Takes one ping's round trip, in milliseconds. */
    public sample(ms: number): void {
        this.estimate = this.estimate === undefined ? ms : (this.estimate * 3 + ms) / 4;
    }

    /** The smoothed round trip in milliseconds, or undefined before the first answer. */
    public milliseconds(): number | undefined {
        return this.estimate;
    }
}

/** One connection's pings. */
export class KeepAlive {
    private cancel: (() => void) | undefined;
    private awaiting: bigint | undefined;
    /** When the ping in `awaiting` left, by `now`. */
    private sentAt = 0;
    /** How many times a ping fell due while the one in `awaiting` went unanswered. */
    private missed = 0;
    /** Whether the ping in `awaiting` still waits to leave, so the client cannot answer it yet. */
    private queued = false;

    public constructor(private readonly options: KeepAliveOptions) {}

    /** Starts pinging, one interval from now. Does nothing for an interval of 0, or once started. */
    public start(): void {
        if (this.options.intervalMs <= 0 || this.cancel !== undefined) return;
        const idOf = this.options.idOf ?? (() => BigInt(Date.now()));
        const timeoutMs = this.options.timeoutMs ?? this.options.intervalMs;
        this.cancel = (this.options.timer ?? realTimer)(() => {
            if (this.queued) return;
            if (this.awaiting !== undefined) {
                // Counted in intervals rather than read off a clock, so the verdict follows the
                // timer that drives it, which a test fires by hand.
                this.missed += 1;
                if (this.missed * this.options.intervalMs < timeoutMs) return;
                this.stop();
                this.options.timedOut();
                return;
            }
            this.missed = 0;
            this.awaiting = idOf();
            this.sentAt = this.now();
            const leaving = this.options.ping(this.awaiting);
            if (leaving === undefined) return;
            this.queued = true;
            const left = (): void => this.pingLeft();
            // A ping that could not be sent is left unanswered, and times out like any other.
            leaving.then(left, left);
        }, this.options.intervalMs);
    }

    /** Starts the client's time to answer a ping that waited to leave. */
    private pingLeft(): void {
        this.queued = false;
        this.sentAt = this.now();
        // It left partway through an interval, and the rest of that one does not count.
        this.missed = -1;
    }

    /**
     * Takes the client's answer.
     * @param id - The id the answer carries, which must be the one the ping carried; undefined for
     *   an edition whose answer is not reliably the id sent, as Bedrock's is not, where any answer
     *   counts.
     */
    public answered(id?: bigint): void {
        if (id !== undefined && id === this.awaiting) this.options.roundTrip?.sample(this.now() - this.sentAt);
        if (id === undefined || id === this.awaiting) this.awaiting = undefined;
    }

    private now(): number {
        return this.options.now?.() ?? performance.now();
    }

    /** Stops pinging, as the connection closes. */
    public stop(): void {
        this.cancel?.();
        this.cancel = undefined;
    }
}
