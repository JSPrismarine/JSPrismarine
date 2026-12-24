import { describe, expect, it } from 'vitest';

import { BLOCKS_PER_SUBCHUNK, packIndices, paletteIndexAt } from './paletteIndices';

/** Every index of a section packed at a width, read back one block at a time. */
const readBack = (indices: Uint16Array, bitsPerBlock: number): Uint16Array => {
    const words = packIndices(indices, bitsPerBlock);
    return indices.map((_, index) => paletteIndexAt(words, bitsPerBlock, index));
};

describe('paletteIndexAt', () => {
    it.each(Array.from({ length: 16 }, (_, width) => width + 1))('reads what was packed at %i bits', (bitsPerBlock) => {
        const highest = 2 ** bitsPerBlock - 1;
        const scattered = Uint16Array.from(
            { length: BLOCKS_PER_SUBCHUNK },
            (_, index) => (Math.imul(index + 1, 0x9e3779b1) >>> 9) & highest
        );
        const full = new Uint16Array(BLOCKS_PER_SUBCHUNK).fill(highest);

        expect(readBack(scattered, bitsPerBlock)).toEqual(scattered);
        expect(readBack(full, bitsPerBlock)).toEqual(full);
    });

    it('answers the only index there is at a width of 0, which has no words', () => {
        expect(paletteIndexAt(new Uint32Array(), 0, BLOCKS_PER_SUBCHUNK - 1)).toBe(0);
    });
});
