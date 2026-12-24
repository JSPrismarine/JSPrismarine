/**
 * Fills the mask of a section's blocks that take random ticks from its palette indices, so a random
 * tick's draw asks for a bit instead of decoding an index and looking up the block it names.
 */
import type { RandomTickMask } from '@jsprismarine/engine-systems';

import { BLOCKS_PER_SUBCHUNK, INDEX_MASK, INDICES_PER_WORD } from './paletteIndices';

/**
 * Fills a mask from a section whose indices are not packed.
 * @param mask - The mask to fill, whatever it held before.
 * @param indices - The 4096 palette indices, in XZY order.
 * @param ticks - For each palette index, 1 when the block it names takes random ticks.
 */
export const fillRandomTickMask = (
    mask: RandomTickMask,
    indices: Uint8Array | Uint16Array,
    ticks: Uint8Array
): void => {
    mask.clear();
    for (let index = 0; index < BLOCKS_PER_SUBCHUNK; index++) if (ticks[indices[index]!] === 1) mask.mark(index, true);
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
    mask: RandomTickMask,
    words: Uint32Array,
    bitsPerBlock: number,
    ticks: Uint8Array
): void => {
    mask.clear();
    if (bitsPerBlock === 0) {
        if (ticks[0] === 1) for (let index = 0; index < BLOCKS_PER_SUBCHUNK; index++) mask.mark(index, true);
        return;
    }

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
            mask.mark(index, true);
            marked = true;
        }
        if (!marked) quietWord = word;
    }
};
