/**
 * Chunk inhabited time, transcribed from Java's `ServerChunkCache.tickChunks`.
 *
 * Every tick the world runs, each loaded chunk a player ticket simulates and a player is close
 * enough to for spawning (`ChunkMap.anyPlayerCloseEnoughForSpawning`) counts one tick more
 * (`ServerChunkCache.tickSpawningChunk` calls `LevelChunk.incrementInhabitedTime`). Regional
 * difficulty reads the count where a mob spawns, so a chunk players live in grows harder.
 *
 * @javaSee ServerChunkCache.tickChunks()V
 */

/**
 * `ChunkMap.playerIsCloseEnoughForSpawning`: a player within 128 blocks of the chunk's middle block
 * column, measured on x and z (`euclideanDistanceSquared < 16384`).
 */
export const SPAWNING_REACH = 128;

/** One player as the count reads it: where it stands, and whether it is a spectator, which never counts. */
export interface InhabitingPlayer {
    readonly x: number;
    readonly z: number;
    readonly spectator: boolean;
}

/** A chunk whose inhabited time the count advances. */
export interface InhabitedChunk {
    getX(): number;
    getZ(): number;
    incrementInhabitedTime(): void;
}

/**
 * Counts the inhabited time of the chunks a world simulates.
 *
 * The world hands in the same list for as long as the chunks in it stay the same, so the middle of
 * each chunk is worked out once per list.
 */
export class InhabitedTime {
    private chunks: readonly InhabitedChunk[] = [];
    private middlesX = new Float64Array(0);
    private middlesZ = new Float64Array(0);

    /**
     * Counts one tick of inhabited time in each chunk a player is close enough to for spawning.
     *
     * @param chunks - The chunks the world simulates this tick. The middles hold for a list until
     *   another one comes in, so a caller hands in a new list rather than changing the last one.
     * @param players - The world's players.
     */
    public tick(chunks: readonly InhabitedChunk[], players: readonly InhabitingPlayer[]): void {
        const counting = players.filter((player) => !player.spectator);
        if (counting.length === 0) return;
        if (chunks !== this.chunks) this.readMiddles(chunks);

        for (let index = 0; index < chunks.length; index += 1) {
            const middleX = this.middlesX[index]!;
            const middleZ = this.middlesZ[index]!;
            for (let next = 0; next < counting.length; next += 1) {
                const player = counting[next]!;
                const dx = middleX - player.x;
                const dz = middleZ - player.z;
                if (dx * dx + dz * dz < SPAWNING_REACH * SPAWNING_REACH) {
                    chunks[index]!.incrementInhabitedTime();
                    break;
                }
            }
        }
    }

    private readMiddles(chunks: readonly InhabitedChunk[]): void {
        this.chunks = chunks;
        this.middlesX = Float64Array.from(chunks, (chunk) => chunk.getX() * 16 + 8);
        this.middlesZ = Float64Array.from(chunks, (chunk) => chunk.getZ() * 16 + 8);
    }
}
