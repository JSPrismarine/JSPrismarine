/**
 * Packing a section's palette indices into Bedrock's 32 bit words, for its persistent form and
 * for the network.
 *
 * Plain functions over typed arrays, with no registry behind them, so a generation worker packs a
 * section it built and `BlockStorage` packs one a player changed with the same code, and the two
 * produce the same bytes by construction.
 *
 * A typed array read past its end is `undefined`, which compiled code has to allow for wherever the
 * value is used. The walks over all 4096 blocks turn such a read into an integer once, with `| 0`.
 */
import { isRecord } from '../../utils/isRecord';

/** How many blocks one sub chunk holds. */
export const BLOCKS_PER_SUBCHUNK = 4096;

/**
 * How many times this thread walked a section's 4096 indices to pack them, persistent or network,
 * so a test can count the work a step costs rather than time it.
 */
export const packingWalks = { count: 0 };

/** The index widths Bedrock's storage encodings allow. */
export const VALID_BITS_PER_BLOCK: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 8, 16];

/** The widths shared by Bedrock's persistent and network storage encodings. */
export const bitsForPaletteSize = (paletteSize: number): number => {
    if (paletteSize <= 1) return 0;
    const needed = Math.ceil(Math.log2(paletteSize));
    return VALID_BITS_PER_BLOCK.find((bits) => bits >= needed) ?? 16;
};

/**
 * How many indices one 32 bit word holds at each width, read from a table because every block read
 * decodes one index, and a float division per decode was most of what it cost.
 */
export const INDICES_PER_WORD = Uint8Array.from({ length: 17 }, (_, bits) => (bits === 0 ? 0 : Math.floor(32 / bits)));
/** The mask of one index at each width, read from a table for the same reason. */
export const INDEX_MASK = Uint32Array.from({ length: 17 }, (_, bits) => (1 << bits) - 1);

/**
 * The palette index of one block in packed words.
 * @param words - The packed words.
 * @param bitsPerBlock - Their width; a width of 0 holds index 0 everywhere.
 * @param index - The block's XZY linear index.
 */
export const paletteIndexAt = (words: ArrayLike<number>, bitsPerBlock: number, index: number): number => {
    if (bitsPerBlock === 0) return 0;
    const perWord = INDICES_PER_WORD[bitsPerBlock]!;
    const wordIndex = (index / perWord) | 0;
    return (words[wordIndex]! >>> ((index - wordIndex * perWord) * bitsPerBlock)) & INDEX_MASK[bitsPerBlock]!;
};

/** How many words hold a section's indices at a width, the last of them part full at 3, 5 and 6 bits. */
export const wordCountOf = (bitsPerBlock: number): number =>
    bitsPerBlock === 0 ? 0 : Math.ceil(BLOCKS_PER_SUBCHUNK / INDICES_PER_WORD[bitsPerBlock]!);

/** Packs XZY-ordered palette indices into Bedrock's non-crossing 32 bit word slots. */
export const packIndices = (indices: ArrayLike<number>, bitsPerBlock: number): Uint32Array<ArrayBuffer> => {
    const words = new Uint32Array(wordCountOf(bitsPerBlock));
    if (bitsPerBlock === 0) return words;
    packingWalks.count++;
    const perWord = INDICES_PER_WORD[bitsPerBlock]! | 0;
    for (let at = 0, index = 0; at < words.length; at++) {
        const end = Math.min(index + perWord, BLOCKS_PER_SUBCHUNK) | 0;
        let word = 0;
        for (let shift = 0; index < end; index++, shift += bitsPerBlock) word |= indices[index]! << shift;
        words[at] = word;
    }
    return words;
};

/** A section's indices packed at the width its palette needs, and the one index it repeats, if it does. */
export interface PackedIndices {
    readonly bitsPerBlock: number;
    readonly words: Uint32Array<ArrayBuffer>;
    /** The palette index every block holds, or null for a section of more than one. */
    readonly uniformIndex: number | null;
}

/**
 * Packs a section's indices at the width its palette needs, and finds whether every block holds
 * one index. A mixed section answers that at its first block of another kind.
 * @param indices - The 4096 palette indices, in XZY order.
 * @param paletteLength - How many entries the palette holds, unused ones included.
 */
export const packPaletteIndices = (indices: ArrayLike<number>, paletteLength: number): PackedIndices => {
    const bitsPerBlock = bitsForPaletteSize(paletteLength);
    const words = packIndices(indices, bitsPerBlock);
    if (bitsPerBlock === 0) return { bitsPerBlock, words, uniformIndex: 0 };

    const first = indices[0]!;
    let alike = 1;
    while (alike < BLOCKS_PER_SUBCHUNK && indices[alike] === first) alike++;
    return { bitsPerBlock, words, uniformIndex: alike === BLOCKS_PER_SUBCHUNK ? first : null };
};

/** What one walk over a section's packed words finds out about the palette indices in them. */
export interface IndexTally {
    /** How many blocks hold each index the width can write, those past the palette's end included. */
    readonly counts: Uint16Array;
    /** The indices the blocks hold, in order of first appearance. */
    readonly order: number[];
}

/**
 * Counts the blocks of each palette index in packed words. Blocks run up a column, so a word is
 * often repeated by the words after it; a run of equal words is decoded once.
 * @param words - The packed words.
 * @param bitsPerBlock - Their width.
 */
export const tallyIndices = (words: Uint32Array, bitsPerBlock: number): IndexTally => {
    const counts = new Uint16Array(1 << bitsPerBlock);
    if (bitsPerBlock === 0) {
        counts[0] = BLOCKS_PER_SUBCHUNK;
        return { counts, order: [0] };
    }

    packingWalks.count++;
    const order: number[] = [];
    const perWord = INDICES_PER_WORD[bitsPerBlock]! | 0;
    const mask = INDEX_MASK[bitsPerBlock]! | 0;
    const wordCount = wordCountOf(bitsPerBlock);
    const fullWords = (BLOCKS_PER_SUBCHUNK / perWord) | 0;
    for (let at = 0; at < wordCount;) {
        let word = words[at]! | 0;
        let next = at + 1;
        while (next < fullWords && (words[next]! | 0) === word) next++;
        const run = next - at;
        // The spare slots of a part full last word belong to no block.
        const held = at < fullWords ? perWord : BLOCKS_PER_SUBCHUNK - fullWords * perWord;
        for (let slot = 0; slot < held; slot++) {
            const paletteIndex = word & mask;
            const counted = counts[paletteIndex]! | 0;
            if (counted === 0) order.push(paletteIndex);
            counts[paletteIndex] = counted + run;
            word >>= bitsPerBlock;
        }
        at = next;
    }
    return { counts, order };
};

/** A section as the network writes it: only the palette entries its blocks use. */
export interface NetworkIndices<Words extends Uint32Array = Uint32Array> {
    readonly bitsPerBlock: number;
    /** The persistent palette index of each network palette entry, in order of first appearance. */
    readonly order: readonly number[];
    /** The packed words, the persistent ones themselves when the two forms agree. */
    readonly words: Words | Uint32Array<ArrayBuffer>;
}

/**
 * A section's network form: its palette compacted to the entries its blocks use, in order of
 * first appearance, which is how Bedrock Dedicated Server and the client's own encoder lay it out.
 *
 * When that is the persistent palette already, the persistent words are reused rather than packed
 * again.
 * @param packed - The persistent form: its palette length, width and words.
 * @param order - The order {@link tallyIndices} found in those words.
 */
export const networkIndicesOf = <Words extends Uint32Array>(
    packed: { readonly paletteLength: number; readonly bitsPerBlock: number; readonly words: Words },
    order: readonly number[]
): NetworkIndices<Words> => {
    const bitsPerBlock = bitsForPaletteSize(order.length);
    if (
        order.length === packed.paletteLength &&
        bitsPerBlock === packed.bitsPerBlock &&
        order.every((persistent, compact) => persistent === compact)
    ) {
        return { bitsPerBlock, order, words: packed.words };
    }

    if (bitsPerBlock === 0) return { bitsPerBlock, order, words: new Uint32Array() };

    const compactOf = new Uint16Array(1 << packed.bitsPerBlock);
    for (let compact = 0; compact < order.length; compact++) compactOf[order[compact]!] = compact;
    if (bitsPerBlock !== packed.bitsPerBlock) {
        const indices = new Uint16Array(BLOCKS_PER_SUBCHUNK);
        for (let index = 0; index < BLOCKS_PER_SUBCHUNK; index++) {
            indices[index] = compactOf[paletteIndexAt(packed.words, packed.bitsPerBlock, index)]!;
        }
        return { bitsPerBlock, order, words: packIndices(indices, bitsPerBlock) };
    }

    // The same width, so each word is renumbered in place, and a repeated one is copied.
    packingWalks.count++;
    const words = new Uint32Array(wordCountOf(bitsPerBlock));
    const perWord = INDICES_PER_WORD[bitsPerBlock]! | 0;
    const mask = INDEX_MASK[bitsPerBlock]! | 0;
    const fullWords = (BLOCKS_PER_SUBCHUNK / perWord) | 0;
    let previous = 0;
    let word = 0;
    for (let at = 0; at < words.length; at++) {
        const source = packed.words[at]! | 0;
        if (at === 0 || at === fullWords || source !== previous) {
            const held = at < fullWords ? perWord : BLOCKS_PER_SUBCHUNK - fullWords * perWord;
            word = 0;
            for (let slot = 0, shift = 0; slot < held; slot++, shift += bitsPerBlock) {
                word |= (compactOf[(source >> shift) & mask]! | 0) << shift;
            }
            previous = source;
        }
        words[at] = word;
    }
    return { bitsPerBlock, order, words };
};

/**
 * A section's storage, packed where it was built: its persistent words, its network form, how
 * many of its blocks are not air, and the index it repeats, if it does. Every field is plain data,
 * so it crosses from a generation worker to the server thread, which only wraps it.
 */
export interface PackedStorage {
    readonly bitsPerBlock: number;
    readonly words: Uint32Array<ArrayBuffer>;
    readonly uniformIndex: number | null;
    /** How many blocks hold a palette index other than air's. */
    readonly nonAir: number;
    readonly network: NetworkIndices<Uint32Array<ArrayBuffer>>;
}

/**
 * The storage of a section already packed at the width its palette needs.
 * @param packed - The section: its palette length, width and words.
 * @param tally - What {@link tallyIndices} counted in those words.
 * @param isAir - Whether a palette index is air's.
 */
export const storageOf = (
    packed: {
        readonly paletteLength: number;
        readonly bitsPerBlock: number;
        readonly words: Uint32Array<ArrayBuffer>;
    },
    { counts, order }: IndexTally,
    isAir: (paletteIndex: number) => boolean
): PackedStorage => {
    let nonAir = 0;
    for (const paletteIndex of order) if (!isAir(paletteIndex)) nonAir += counts[paletteIndex]!;
    return {
        bitsPerBlock: packed.bitsPerBlock,
        words: packed.words,
        uniformIndex: order.length === 1 ? order[0]! : null,
        nonAir,
        network: networkIndicesOf(packed, order)
    };
};

/**
 * Packs a section built as plain indices, as `BlockStorage.pack` and its network serializer would.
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

/**
 * Clears the bits of packed words that belong to no block: the top of every word at a width that
 * does not divide 32, and the slots of the last word past the last block. This server writes them
 * as 0, and another program that saved the section may have left anything there.
 */
export const clearSpareBits = (words: Uint32Array, bitsPerBlock: number): void => {
    const perWord = INDICES_PER_WORD[bitsPerBlock]!;
    const used = perWord * bitsPerBlock;
    if (used === 32) return;

    const mask = (1 << used) - 1;
    for (let at = 0; at < words.length; at++) words[at] = words[at]! & mask;
    const held = BLOCKS_PER_SUBCHUNK % perWord;
    if (held > 0) words[words.length - 1] = words[words.length - 1]! & ((1 << (held * bitsPerBlock)) - 1);
};

/** The indices packed words hold, one per block in XZY order. */
export const unpackIndices = (words: Uint32Array, bitsPerBlock: number): Uint16Array<ArrayBuffer> => {
    const indices = new Uint16Array(BLOCKS_PER_SUBCHUNK);
    for (let index = 0; index < BLOCKS_PER_SUBCHUNK; index++) {
        indices[index] = paletteIndexAt(words, bitsPerBlock, index);
    }
    return indices;
};

/** The buffers a packed storage owns, once each, so a worker moves them rather than copying. */
export const packedStorageBuffers = (storage: PackedStorage): ArrayBuffer[] =>
    storage.network.words === storage.words
        ? [storage.words.buffer]
        : [storage.words.buffer, storage.network.words.buffer];

/** Whether a value that crossed a thread boundary is a packed storage. */
export const isPackedStorage = (value: unknown): value is PackedStorage =>
    isRecord(value) &&
    typeof value.bitsPerBlock === 'number' &&
    value.words instanceof Uint32Array &&
    (value.uniformIndex === null || typeof value.uniformIndex === 'number') &&
    typeof value.nonAir === 'number' &&
    isRecord(value.network) &&
    typeof value.network.bitsPerBlock === 'number' &&
    Array.isArray(value.network.order) &&
    value.network.order.every((entry) => typeof entry === 'number') &&
    value.network.words instanceof Uint32Array;
