import type Chunk from './Chunk';
import { tickableEpoch } from './Epoch';
import { TickableKind } from './TickableKind';

/** Every {@link TickableKind}. */
const KINDS = Object.values(TickableKind);

/**
 * Where in a list of chunks the ones stand that hold a block entity the world ticks.
 *
 * Most chunks hold none, so a pass over the hoppers of the simulated chunks goes to the chunks that
 * have one instead of asking every chunk on every tick. The positions are read again when the
 * caller hands in another list, and when {@link tickableEpoch} says that a chunk came to hold
 * its first block entity of a kind or lost its last.
 */
export class TickableChunkIndex {
    private chunks: readonly Chunk[] = [];
    private epoch = -1;
    /** The positions of the chunks that hold each kind, ascending, by the kind's place in {@link KINDS}. */
    private readonly positions: readonly number[][] = KINDS.map(() => []);

    /**
     * Goes through the chunks that hold a block entity of a kind.
     *
     * A chunk that comes to hold its first one during the pass is given if its turn is still to
     * come, as a pass over the whole list would give it.
     *
     * @param chunks - The chunks to look in. The index holds for a list until it is handed another
     *   one, so a caller hands in a new list rather than changing the one it used before.
     * @param kind - The kind of block entity.
     * @returns The chunks, in the order of the list.
     */
    public *holding(chunks: readonly Chunk[], kind: TickableKind): Generator<Chunk> {
        for (let at = this.next(chunks, kind, 0); at < chunks.length; at = this.next(chunks, kind, at + 1))
            yield chunks[at]!;
    }

    /** The position of the first chunk at or after `from` that holds the kind, or the list's length. */
    private next(chunks: readonly Chunk[], kind: TickableKind, from: number): number {
        if (this.chunks !== chunks || this.epoch !== tickableEpoch.current) this.index(chunks);

        const positions = this.positions[KINDS.indexOf(kind)]!;
        let low = 0;
        let high = positions.length;
        while (low < high) {
            const middle = (low + high) >>> 1;
            if (positions[middle]! < from) low = middle + 1;
            else high = middle;
        }
        return low < positions.length ? positions[low]! : chunks.length;
    }

    /** Reads which chunks of a list hold which kinds. */
    private index(chunks: readonly Chunk[]): void {
        this.chunks = chunks;
        this.epoch = tickableEpoch.current;
        for (const positions of this.positions) positions.length = 0;

        for (let at = 0; at < chunks.length; at++) {
            const held = chunks[at]!.tickableKinds();
            if (held === 0) continue;
            for (let place = 0; place < KINDS.length; place++)
                if ((held & KINDS[place]!) !== 0) this.positions[place]!.push(at);
        }
    }
}
