import type BinaryStream from '@jsprismarine/binaryutils';

import { BlockRuntimeIds } from '../../../block/state/BlockRuntimeIds';
import BlockStorage from '../../chunk/BlockStorage';
import type { ReadonlyBlockStorage } from '../../chunk/BlockStorage';
import {
    BLOCKS_PER_SUBCHUNK,
    VALID_BITS_PER_BLOCK,
    bitsForPaletteSize,
    clearSpareBits,
    packIndices,
    storageOf,
    tallyIndices,
    unpackIndices,
    wordCountOf
} from '../../chunk/paletteIndices';
import { decodePaletteEntry, encodePaletteEntry, paletteEntryBytes } from './PersistentPalette';
import { PrismarineWorldErrors } from '@jsprismarine/errors/prismarine/world';

/**
 * A sub chunk's 4096 blocks, in the form a Bedrock world stores them.
 *
 * The bit packing is the same as the network form - a header byte, then 32 bit words each holding
 * as many palette indices as fit whole, in XZY order - but two things differ, and both are the
 * kind of difference that produces a file the game opens and then rejects:
 *
 * - the header's low bit is 0, meaning the palette is persistent rather than runtime ids;
 * - the palette count is a fixed width little endian int32, not a varint, and each entry is an
 *   NBT compound rather than a number.
 *
 * A `bitsPerBlock` of 0 is also legal here and means the whole sub chunk is one block, with no
 * word data at all - the network form has no such case.
 */

/** Every block's palette index, for a storage that does not hold them packed at the width it is saved at. */
const indicesOf = (storage: ReadonlyBlockStorage): Uint16Array => {
    const indices = new Uint16Array(BLOCKS_PER_SUBCHUNK);
    for (let index = 0; index < BLOCKS_PER_SUBCHUNK; index++) indices[index] = storage.getPaletteIndexAtIndex(index);
    return indices;
};

export const encodePersistentStorage = (storage: ReadonlyBlockStorage, stream: BinaryStream): void => {
    const palette = storage.getPalette();
    const bitsPerBlock = bitsForPaletteSize(palette.length);
    stream.reserveMore(
        palette.reduce(
            (bytes, runtimeId) => bytes + paletteEntryBytes(runtimeId).byteLength,
            1 + wordCountOf(bitsPerBlock) * 4 + 4
        )
    );

    // Low bit 0: this palette is NBT, not runtime ids.
    stream.writeByte(bitsPerBlock << 1);

    if (bitsPerBlock > 0) {
        // A finalized section already holds its indices in this layout.
        stream.writeWordsLE(storage.getPackedIndexWords(bitsPerBlock) ?? packIndices(indicesOf(storage), bitsPerBlock));
    }

    // Fixed width, unlike the network form's varint.
    stream.writeIntLE(palette.length);
    for (const runtimeId of palette) encodePaletteEntry(runtimeId, stream);
};

/**
 * Reads a sub chunk's storage back, ready for a client: the words are taken over as they were
 * saved, and one walk over them checks every index, counts the blocks that are not air and finds
 * the network form.
 */
export const decodePersistentStorage = (stream: BinaryStream): BlockStorage => {
    const header = stream.readByte();
    if ((header & 1) !== 0) {
        throw new PrismarineWorldErrors.RuntimeIdStorageOnDisk();
    }

    const savedBits = header >> 1;
    if (!VALID_BITS_PER_BLOCK.includes(savedBits)) {
        throw new PrismarineWorldErrors.InvalidSubChunkWidth({ bitsPerBlock: savedBits });
    }

    const savedWords = stream.readWordsLE(wordCountOf(savedBits));
    clearSpareBits(savedWords, savedBits);

    const paletteSize = stream.readIntLE();
    if (paletteSize <= 0) throw new PrismarineWorldErrors.InvalidSubChunkPaletteSize({ paletteSize });

    const palette = Array.from({ length: paletteSize }, () => decodePaletteEntry(stream));

    const tally = tallyIndices(savedWords, savedBits);
    if (tally.order.some((paletteIndex) => paletteIndex >= paletteSize)) {
        const indices = unpackIndices(savedWords, savedBits);
        const index = indices.findIndex((paletteIndex) => paletteIndex >= paletteSize);
        throw new PrismarineWorldErrors.SavedBlockOutOfPalette({ index, paletteIndex: indices[index]!, paletteSize });
    }

    // This server writes the width the palette needs; another program's section can be wider.
    const bitsPerBlock = bitsForPaletteSize(paletteSize);
    const words =
        savedBits === bitsPerBlock ? savedWords : packIndices(unpackIndices(savedWords, savedBits), bitsPerBlock);

    const air = BlockRuntimeIds.getByName('minecraft:air');
    return BlockStorage.fromPacked(
        storageOf({ paletteLength: paletteSize, bitsPerBlock, words }, tally, (entry) => palette[entry] === air),
        palette
    );
};
