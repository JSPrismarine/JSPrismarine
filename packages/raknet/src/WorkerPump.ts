import type SharedByteRing from './SharedByteRing';

/** The wait between two passes while there is work, which bounds how long a command waits for one. */
export const PUMP_INTERVAL_MS = 1;

/**
 * Reads what another thread writes to a ring, on a timer that runs only while there is something
 * to do.
 *
 * The writer wakes the reader when {@link SharedByteRing.claimWake} says nobody has yet. The wake
 * stays claimed while passes find work, so a burst of writes costs the writer one message, and a
 * thread nobody writes to does not run at all.
 */
export default class WorkerPump {
    private timer: NodeJS.Timeout | undefined;

    /**
     * @param ring - The ring the passes read, whose wake flag this hands back once it is idle.
     * @param work - One pass. Returns whether it found anything to do, or left something undone.
     */
    public constructor(
        private readonly ring: SharedByteRing,
        private readonly work: () => boolean
    ) {}

    /** Runs a pass at once, unless one is due already. */
    public wake(): void {
        if (this.timer === undefined) this.pass();
    }

    /** Has a pass run after the interval, for work that cannot finish now. */
    public retry(): void {
        this.timer ??= setTimeout(() => this.pass(), PUMP_INTERVAL_MS);
    }

    /** Drops the pass that is due. */
    public stop(): void {
        clearTimeout(this.timer);
        this.timer = undefined;
    }

    private pass(): void {
        this.timer = undefined;
        if (!this.work()) {
            this.ring.clearWake();
            // A record written after the pass read the ring found the wake still claimed, so its
            // writer left it for this thread to find.
            if (!this.work()) return;
            this.ring.claimWake();
        }
        this.retry();
    }
}
