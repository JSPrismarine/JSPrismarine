/**
 * Which blocks of a section take random ticks, one bit a block, so a random tick's draw asks for a
 * bit instead of decoding a palette index and looking up the block it names.
 *
 * The block at XZY linear index `i` is bit `i & 31` of word `i >> 5`, which is how the draws of
 * `@jsprismarine/engine-systems` read a section's `ticking`.
 */
import { BLOCKS_PER_SUBCHUNK, INDEX_MASK, INDICES_PER_WORD } from './paletteIndices';

/** How many words a mask holds, 32 blocks to each. */
export const RANDOM_TICK_MASK_WORDS = BLOCKS_PER_SUBCHUNK / 32;

/** Records in a mask whether the block at `index` takes random ticks. */
export const markRandomTick = (mask: Uint32Array, index: number, ticks: boolean): void => {
    const word = index >> 5;
    const bit = 1 << (index & 31);
    mask[word] = ticks ? mask[word]! | bit : mask[word]! & ~bit;
};

/**
 * Fills a mask from a section whose indices are not packed.
 * @param mask - The mask to fill, whatever it held before.
 * @param indices - The 4096 palette indices, in XZY order.
 * @param ticks - For each palette index, 1 when the block it names takes random ticks.
 */
export const fillRandomTickMask = (mask: Uint32Array, indices: Uint8Array | Uint16Array, ticks: Uint8Array): void => {
    mask.fill(0);
    for (let index = 0; index < BLOCKS_PER_SUBCHUNK; index++)
        if (ticks[indices[index]!] === 1) markRandomTick(mask, index, true);
};

/**
 * Fills a mask from a section's packed words, which decodes a word that repeats without a block
 * that ticks once: blocks run up a column, so most of a section's words are such repeats.
 * @param mask - The mask to fill, whatever it held before.
 * @param words - The packed words.
 * @param bitsPerBlock - Their width; a width of 0 holds index 0 everywhere.
 * @param ticks - For each palette index, 1 when the block it names takes random ticks.
 */
export const fillPackedRandomTickMask = (
    mask: Uint32Array,
    words: Uint32Array,
    bitsPerBlock: number,
    ticks: Uint8Array
): void => {
    if (bitsPerBlock === 0) {
        mask.fill(ticks[0] === 1 ? 0xffffffff : 0);
        return;
    }

    mask.fill(0);
    const perWord = INDICES_PER_WORD[bitsPerBlock]!;
    const indexMask = INDEX_MASK[bitsPerBlock]!;
    let quietWord = -1;
    for (let at = 0, first = 0; first < BLOCKS_PER_SUBCHUNK; at++, first += perWord) {
        const word = words[at]!;
        if (word === quietWord) continue;

        const end = Math.min(first + perWord, BLOCKS_PER_SUBCHUNK);
        let marked = false;
        for (let index = first, rest = word; index < end; index++, rest >>>= bitsPerBlock) {
            if (ticks[rest & indexMask] !== 1) continue;
            markRandomTick(mask, index, true);
            marked = true;
        }
        if (!marked) quietWord = word;
    }
};
