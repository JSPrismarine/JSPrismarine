/**
 * Which blocks take random ticks, and so which sub chunks are worth drawing positions for.
 *
 * Java's `ServerLevel.tickChunk` asks each section `LevelChunkSection.isRandomlyTicking`, which
 * answers from how many of its blocks and fluids take random ticks. A section of nothing but
 * stone and deepslate is skipped outright, and only the sections that survive consume draws.
 * `SubChunk.getRandomTickMask` asks the section's palette the same here.
 *
 * It has to be exact rather than merely cheap. The draw state is one counter shared across the
 * whole world, so a section that should have been skipped does not merely waste three reads - it
 * steps the counter three times and shifts every position drawn after it, for every chunk, for
 * the rest of the game. Getting the set of sections right is what makes the ticked-position
 * sequence Java's.
 *
 * It is not exact for a section that lost its last ticking block. Java's counts are back at zero
 * there, while a palette keeps an entry after the last block using it is replaced, so a section
 * that held one sapling keeps answering yes. The draws it costs land on blocks that take no tick
 * and are discarded, but they step the counter.
 *
 * @javaSee ServerLevel.tickChunk
 */
import { isRandomlyTicking } from '@jsprismarine/engine-systems';

import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import { BlockStateSchemas } from '../block/state/BlockStateSchema';

/**
 * What each runtime id this world has met answers, keyed by the id itself.
 *
 * The question is asked of every palette entry of a section a player comes near, and of every
 * block written to such a section after, and answering it from the mapping table costs a reverse
 * index lookup and a property lookup. Both are the same for a given id forever, so they are worth
 * remembering. Cleared when a plugin changes the block catalog, the same revision check
 * {@link BlockRuntimeIds} makes for its own caches.
 */
let answers = new Map<number, boolean>();
let answeredRevision = -1;

/**
 * Whether the block a chunk palette entry names takes random ticks.
 *
 * @param runtimeId - A runtime id out of a sub chunk's palette.
 * @returns False for an id this server has no state for, which cannot be ticked either way.
 */
export const takesRandomTicks = (runtimeId: number): boolean => {
    const revision = BlockStateSchemas.getRevision();
    if (answeredRevision !== revision) {
        answeredRevision = revision;
        answers = new Map();
    }

    const remembered = answers.get(runtimeId);
    if (remembered !== undefined) return remembered;

    // Asked in Bedrock's own spelling, which the random tick overrides are keyed by. Java's word for
    // pitcher_crop's upper_block_bit 0 is "lower", which matches none of them.
    const state = BlockRuntimeIds.getState(runtimeId);
    const answer = state !== null && isRandomlyTicking({ name: state.name, states: state.properties });
    answers.set(runtimeId, answer);
    return answer;
};
