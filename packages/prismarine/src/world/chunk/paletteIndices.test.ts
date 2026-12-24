import { describe, expect, it } from 'vitest';

import {
    BLOCKS_PER_SUBCHUNK,
    bitsForPaletteSize,
    networkIndicesOf,
    packIndices,
    packPaletteIndices,
    paletteIndexAt,
    tallyIndices
} from './paletteIndices';
import { packStorage } from './packStorage.test-utils';

/** Bedrock's packing written out block by block, for the word walks to be compared with. */
const packPlainly = (indices: ArrayLike<number>, bitsPerBlock: number): Uint32Array => {
    if (bitsPerBlock === 0) return new Uint32Array();
    const perWord = Math.floor(32 / bitsPerBlock);
    const words = new Uint32Array(Math.ceil(BLOCKS_PER_SUBCHUNK / perWord));
    for (let index = 0; index < BLOCKS_PER_SUBCHUNK; index++) {
        const word = Math.floor(index / perWord);
        words[word] = words[word]! + indices[index]! * 2 ** ((index % perWord) * bitsPerBlock);
    }
    return words;
};

/** The palette entries in order of first appearance, and the blocks renumbered to match. */
const compactPlainly = (indices: Uint16Array): { order: number[]; compact: Uint16Array } => {
    const order = [...new Set(indices)];
    return { order, compact: indices.map((index) => order.indexOf(index)) };
};

/** A repeatable stream of numbers below `bound`. */
const numbersBelow = (bound: number): (() => number) => {
    let state = 12345;
    return () => {
        state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
        return (state >>> 8) % bound;
    };
};

/** Every width, one palette below and at each bound, with an entry that no block uses at the end. */
const PALETTE_SIZES = [1, 2, 3, 4, 5, 8, 9, 16, 17, 32, 33, 64, 65, 256, 257, 300];

/** Sections of a palette: every entry scattered, whole columns alike, one block apart, and one entry alone. */
const sectionsOf = (paletteSize: number): Uint16Array[] => {
    const used = Math.max(1, paletteSize - 1);
    const next = numbersBelow(used);
    const scattered = Uint16Array.from({ length: BLOCKS_PER_SUBCHUNK }, next);
    const columns = new Uint16Array(BLOCKS_PER_SUBCHUNK);
    for (let column = 0; column < 256; column++) columns.fill(next(), column * 16, column * 16 + 16);
    const lastApart = new Uint16Array(BLOCKS_PER_SUBCHUNK).fill(used - 1);
    lastApart[BLOCKS_PER_SUBCHUNK - 1] = 0;
    return [scattered, columns, lastApart, new Uint16Array(BLOCKS_PER_SUBCHUNK).fill(paletteSize - 1)];
};

describe('packing palette indices', () => {
    it.each(PALETTE_SIZES)('packs a palette of %i as a block by block packing does', (paletteSize) => {
        for (const indices of sectionsOf(paletteSize)) {
            const bitsPerBlock = bitsForPaletteSize(paletteSize);
            const expected = packPlainly(indices, bitsPerBlock);
            const uniform = indices.every((index) => index === indices[0]);

            expect(packIndices(indices, bitsPerBlock)).toStrictEqual(expected);
            expect(packPaletteIndices(indices, paletteSize)).toStrictEqual({
                bitsPerBlock,
                words: expected,
                uniformIndex: uniform ? indices[0] : null
            });
        }
    });

    it.each(PALETTE_SIZES)('counts and compacts a palette of %i as a block by block walk does', (paletteSize) => {
        for (const indices of sectionsOf(paletteSize)) {
            const { order, compact } = compactPlainly(indices);
            const bitsPerBlock = bitsForPaletteSize(paletteSize);
            const words = packIndices(indices, bitsPerBlock);
            const tally = tallyIndices(words, bitsPerBlock);

            expect(tally.order).toStrictEqual(order);
            for (let entry = 0; entry < paletteSize; entry++) {
                expect(tally.counts[entry]).toBe(indices.filter((index) => index === entry).length);
            }

            const networkBits = bitsForPaletteSize(order.length);
            const network = networkIndicesOf({ paletteLength: paletteSize, bitsPerBlock, words }, order);
            expect(network).toStrictEqual({
                bitsPerBlock: networkBits,
                order,
                words: packPlainly(compact, networkBits)
            });
            expect(packStorage(indices, paletteSize, 0)).toStrictEqual({
                bitsPerBlock,
                words,
                uniformIndex: order.length === 1 ? order[0] : null,
                nonAir: indices.filter((index) => index !== 0).length,
                network
            });
        }
    });

    it('reuses the words when the palette is in order of first appearance already', () => {
        const indices = Uint16Array.from({ length: BLOCKS_PER_SUBCHUNK }, (_, index) => index % 5);
        const words = packIndices(indices, 3);
        const packed = { paletteLength: 5, bitsPerBlock: 3, words };

        expect(networkIndicesOf(packed, tallyIndices(words, 3).order).words).toBe(words);
        // An entry no block uses is not sent, which leaves the widths and the words alike here, but
        // not the palette.
        const spare = networkIndicesOf({ ...packed, paletteLength: 6 }, tallyIndices(words, 3).order);
        expect(spare.words).toStrictEqual(words);
        expect(spare.order).toStrictEqual([0, 1, 2, 3, 4]);
    });

    it('takes nothing from the spare slots of a part full last word', () => {
        // Ten indices of three bits a word leave the last word six blocks and four spare slots.
        const indices = Uint16Array.from({ length: BLOCKS_PER_SUBCHUNK }, (_, index) => (index % 4) + 1);
        const clean = packIndices(indices, 3);
        const words = clean.slice();
        words[words.length - 1] = words[words.length - 1]! | (0b101_111_110_111 << 18);

        const tally = tallyIndices(words, 3);
        expect(tally).toStrictEqual(tallyIndices(clean, 3));
        expect(tally.order).toStrictEqual([1, 2, 3, 4]);
        expect(networkIndicesOf({ paletteLength: 5, bitsPerBlock: 3, words }, tally.order).words).toStrictEqual(
            packPlainly(
                indices.map((index) => index - 1),
                2
            )
        );
    });

    it('counts an index past the end of the palette, for a reader to refuse', () => {
        const indices = new Uint16Array(BLOCKS_PER_SUBCHUNK);
        indices[100] = 3;
        const words = packIndices(indices, 2);

        expect(paletteIndexAt(words, 2, 100)).toBe(3);
        expect(tallyIndices(words, 2).order).toStrictEqual([0, 3]);
        expect(tallyIndices(words, 2).counts[3]).toBe(1);
    });
});
