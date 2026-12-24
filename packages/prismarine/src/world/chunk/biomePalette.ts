/**
 * The palette and packed index words of one mixed biome section, which the disk and the network
 * form share. They differ only in the header bit and in how the palette entries are written.
 */
import { isRecord } from '../../utils/isRecord';
import { BLOCKS_PER_SUBCHUNK, bitsForPaletteSize, packIndices, unpackIndices, wordCountOf } from './paletteIndices';

/** A section's distinct biomes in first-seen order, and its indices packed into 32 bit words. */
export interface PackedBiomePalette {
    readonly palette: readonly number[];
    readonly bitsPerBlock: number;
    /** Empty when `bitsPerBlock` is zero. */
    readonly words: Uint32Array;
}

/**
 * Packs one section's 4096 biome ids, in XZY order with y fastest.
 *
 * Neighboring blocks almost always share a biome, so a run of equal ids reuses the previous
 * palette slot instead of looking it up again.
 */
export const packBiomePalette = (biomes: ArrayLike<number>): PackedBiomePalette => {
    const palette: number[] = [];
    const slotOf = new Map<number, number>();
    const indices = new Uint16Array(BLOCKS_PER_SUBCHUNK);
    let previous = Number.NaN;
    let previousSlot = 0;

    for (let position = 0; position < BLOCKS_PER_SUBCHUNK; position++) {
        const biome = biomes[position]!;
        if (biome !== previous) {
            let slot = slotOf.get(biome);
            if (slot === undefined) {
                slot = palette.push(biome) - 1;
                slotOf.set(biome, slot);
            }
            previous = biome;
            previousSlot = slot;
        }
        indices[position] = previousSlot;
    }

    const bitsPerBlock = bitsForPaletteSize(palette.length);
    return { palette, bitsPerBlock, words: packIndices(indices, bitsPerBlock) };
};

/** One biome id per block, in the order {@link packBiomePalette} takes them. */
export const unpackBiomePalette = ({ palette, bitsPerBlock, words }: PackedBiomePalette): Uint16Array<ArrayBuffer> => {
    const ids = unpackIndices(words, bitsPerBlock);
    for (let position = 0; position < ids.length; position++) ids[position] = palette[ids[position]!]!;
    return ids;
};

/** Whether a value that crossed a thread or process boundary is a packed biome section. */
export const isPackedBiomePalette = (value: unknown): value is PackedBiomePalette =>
    isRecord(value) &&
    Array.isArray(value.palette) &&
    value.palette.every((biome) => typeof biome === 'number') &&
    value.bitsPerBlock === bitsForPaletteSize(value.palette.length) &&
    value.words instanceof Uint32Array &&
    value.words.length === wordCountOf(value.bitsPerBlock);
