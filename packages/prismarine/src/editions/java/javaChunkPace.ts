/**
 * How fast a Java Edition client is sent its chunks, as vanilla's `PlayerChunkSender` paces them.
 *
 * The client says after each batch how many chunks a tick it can take, measured from how long it
 * spent on the batches before. The server keeps a quota that grows by that many each tick, up to
 * one tick's worth, and sends no new batch while too many wait for an answer: one until the first
 * answer comes, ten after.
 * @javaSource PlayerChunkSender.sendNextChunks
 * @javaSource PlayerChunkSender.onChunkBatchReceivedByClient
 */
export class JavaChunkPace {
    /** The fewest and the most chunks a tick a client may ask for. */
    public static readonly MIN_CHUNKS_PER_TICK = 0.01;
    public static readonly MAX_CHUNKS_PER_TICK = 64;
    /** The rate a client starts at, before it has answered a batch. */
    public static readonly START_CHUNKS_PER_TICK = 9;
    /** How many batches may wait for an answer once the client answered one. */
    public static readonly MAX_UNACKNOWLEDGED_BATCHES = 10;

    private desiredChunksPerTick = JavaChunkPace.START_CHUNKS_PER_TICK;
    private maxUnacknowledgedBatches = 1;
    private unacknowledgedBatches = 0;
    private batchQuota = 0;

    /** Grows the quota by a tick's worth, unless too many batches wait for an answer. */
    public tick(): void {
        if (this.unacknowledgedBatches >= this.maxUnacknowledgedBatches) return;
        this.batchQuota = Math.min(this.batchQuota + this.desiredChunksPerTick, Math.max(1, this.desiredChunksPerTick));
    }

    /** Whether one more chunk may go out now. */
    public admits(): boolean {
        return this.unacknowledgedBatches < this.maxUnacknowledgedBatches && this.batchQuota >= 1;
    }

    /** Spends a chunk of the quota on a chunk queued to go out. */
    public claim(): void {
        this.batchQuota -= 1;
    }

    /** Counts a batch sent, which waits for the client's answer. */
    public batchSent(): void {
        this.unacknowledgedBatches += 1;
    }

    /**
     * Takes the client's answer to a batch, and the rate it asks for from now on.
     * @param chunksPerTick - The rate the client measured, which a bad value cannot push past the bounds.
     */
    public acknowledged(chunksPerTick: number): void {
        this.unacknowledgedBatches = Math.max(0, this.unacknowledgedBatches - 1);
        this.desiredChunksPerTick = Number.isNaN(chunksPerTick)
            ? JavaChunkPace.MIN_CHUNKS_PER_TICK
            : Math.min(Math.max(chunksPerTick, JavaChunkPace.MIN_CHUNKS_PER_TICK), JavaChunkPace.MAX_CHUNKS_PER_TICK);
        if (this.unacknowledgedBatches === 0) this.batchQuota = 1;
        this.maxUnacknowledgedBatches = JavaChunkPace.MAX_UNACKNOWLEDGED_BATCHES;
    }
}
