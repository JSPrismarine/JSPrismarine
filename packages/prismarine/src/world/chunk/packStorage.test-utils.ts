import type { PackedStorage } from './paletteIndices';
import { bitsForPaletteSize, packIndices, storageOf, tallyIndices } from './paletteIndices';

/**
 * Packs a section given as plain indices the way a generation worker hands one over, block by block
 * where the worker goes through a table per section.
 * @param indices - The 4096 palette indices, in XZY order.
 * @param paletteLength - How many entries the palette holds, unused ones included.
 * @param airIndex - Air's palette index, or -1 for a palette without air.
 */
export const packStorage = (indices: ArrayLike<number>, paletteLength: number, airIndex: number): PackedStorage => {
    const bitsPerBlock = bitsForPaletteSize(paletteLength);
    const words = packIndices(indices, bitsPerBlock);
    return storageOf(
        { paletteLength, bitsPerBlock, words },
        tallyIndices(words, bitsPerBlock),
        (paletteIndex) => paletteIndex === airIndex
    );
};
