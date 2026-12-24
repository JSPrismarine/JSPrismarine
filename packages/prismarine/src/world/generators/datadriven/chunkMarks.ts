/**
 * The positions of a finished chunk that the world still has to revisit, as the merge hands them
 * over.
 *
 * A chunk under the sea has hundreds of them, one for each water block beside air or a cave, so
 * they cross from the generation worker as numbers. Each number holds a position inside the chunk
 * and what the world does there: `y` from bit 10 up, `x` and `z` in the chunk at bits 6 and 2, and
 * the two uses in the lowest bits.
 */
import type Chunk from '../../chunk/Chunk';
import type { RegionFluidTick } from './GenerationRegion';

/** The fluid at the position is ticked. */
const TICK_FLUID = 1;
/** The block at the position is settled against its neighbors. */
const SETTLE_BLOCK = 2;

/**
 * Packs the fluid ticks and shape updates generation asked for inside one chunk, each position
 * once for either use, in the order each use was first asked for.
 *
 * The fill, a carver and a neighbor's patch can mark one position more than once; the world would
 * drop the repeats, and dropping them here keeps the lists the chunk carries short.
 * @param requested - What was asked for, every position inside the chunk.
 */
export const packChunkMarks = (requested: readonly RegionFluidTick[]): Int32Array<ArrayBuffer> => {
    const marked = new Map<number, number>();
    const marks: number[] = [];
    for (const { x, y, z, postProcess } of requested) {
        const position = (y << 10) | ((x & 0xf) << 6) | ((z & 0xf) << 2);
        const before = marked.get(position) ?? 0;
        const uses = before | TICK_FLUID | (postProcess === true ? SETTLE_BLOCK : 0);
        if (uses === before) continue;
        marked.set(position, uses);
        marks.push(position | (uses & ~before));
    }
    return Int32Array.from(marks);
};

/**
 * Hands a chunk the fluid ticks and shape updates packed by {@link packChunkMarks}.
 *
 * Java ticks a post-processing mark when the chunk becomes full and a feature's tick on the
 * world's next tick, so both fire as soon as the chunk is in a world; a mark also asks for the
 * block to be settled against its neighbors.
 * @param marks - The packed positions.
 * @param chunk - The chunk they were asked for in.
 */
export const recordChunkMarks = (marks: Int32Array, chunk: Chunk): void => {
    const originX = chunk.getX() * 16;
    const originZ = chunk.getZ() * 16;
    const ticks = chunk.getPendingFluidTicks();
    const shapes = chunk.getPendingShapeUpdates();
    for (let index = 0; index < marks.length; index++) {
        const mark = marks[index]!;
        const x = originX + ((mark >> 6) & 0xf);
        const y = mark >> 10;
        const z = originZ + ((mark >> 2) & 0xf);
        if ((mark & TICK_FLUID) !== 0) ticks.push({ x, y, z, delay: 0 });
        if ((mark & SETTLE_BLOCK) !== 0) shapes.push({ x, y, z });
    }
};
