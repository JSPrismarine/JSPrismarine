/**
 * The palette and packed index words of one mixed biome section, which the disk and the network
 * form share. They differ only in the header bit and in how the palette entries are written.
 */
import { isRecord } from '../../utils/isRecord';
import {
    BLOCKS_PER_SUBCHUNK,
    bitsForPaletteSize,
    packIndices,
    tallyIndices,
    unpackIndices,
    wordCountOf
} from './paletteIndices';

/** The widest biome id a packed section can hold. */
export const MAX_BIOME_ID = 0xffff;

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

/**
 * Whether a section of several biomes is packed exactly as {@link packBiomePalette} packs it: at
 * the width its palette needs, with each biome in the palette once, in the order the blocks first
 * use them. One that is can be saved and sent as it stands.
 * @param packed - The section, with the bits that belong to no block clear.
 */
export const isPackedInOrder = ({ palette, bitsPerBlock, words }: PackedBiomePalette): boolean => {
    if (palette.length < 2 || bitsPerBlock !== bitsForPaletteSize(palette.length)) return false;
    if (new Set(palette).size !== palette.length) return false;
    if (palette.some((biome) => biome < 0 || biome > MAX_BIOME_ID)) return false;

    const { order } = tallyIndices(words, bitsPerBlock);
    return order.length === palette.length && order.every((index, place) => index === place);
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
