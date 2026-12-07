/**
 * Packing a section's palette indices into Bedrock's 32 bit words, for its persistent form and
 * for the network.
 *
 * Plain functions over typed arrays, with no registry behind them, so a generation worker packs a
 * section it built and `BlockStorage` packs one a player changed with the same code, and the two
 * produce the same bytes by construction.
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
const VALID_BITS_PER_BLOCK = [0, 1, 2, 3, 4, 5, 6, 8, 16];

/** The widths shared by Bedrock's persistent and network storage encodings. */
export const bitsForPaletteSize = (paletteSize: number): number => {
    if (paletteSize <= 1) return 0;
    const needed = Math.ceil(Math.log2(paletteSize));
    return VALID_BITS_PER_BLOCK.find((bits) => bits >= needed) ?? 16;
};

/**
 * How many indices one 32 bit word holds at each width, read from a table because a random tick
 * decodes a few indices out of each of tens of thousands of sections every tick, and a float
 * division per decode was most of what it cost.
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

/** Packs XZY-ordered palette indices into Bedrock's non-crossing 32 bit word slots. */
export const packIndices = (indices: ArrayLike<number>, bitsPerBlock: number): Uint32Array<ArrayBuffer> => {
    if (bitsPerBlock === 0) return new Uint32Array();
    packingWalks.count++;
    const blocksPerWord = Math.floor(32 / bitsPerBlock);
    const words = new Uint32Array(Math.ceil(BLOCKS_PER_SUBCHUNK / blocksPerWord));
    for (let index = 0; index < BLOCKS_PER_SUBCHUNK; index++) {
        const word = Math.floor(index / blocksPerWord);
        const slot = index % blocksPerWord;
        words[word] = words[word]! | (indices[index]! << (slot * bitsPerBlock));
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
 * Packs a section's indices at the width its palette needs, finding in the same pass whether
 * every block holds one index, so finishing a section costs one walk of its blocks.
 * @param indices - The 4096 palette indices, in XZY order.
 * @param paletteLength - How many entries the palette holds, unused ones included.
 */
export const packPaletteIndices = (indices: ArrayLike<number>, paletteLength: number): PackedIndices => {
    const bitsPerBlock = bitsForPaletteSize(paletteLength);
    if (bitsPerBlock === 0) return { bitsPerBlock, words: new Uint32Array(), uniformIndex: 0 };
    packingWalks.count++;

    const blocksPerWord = Math.floor(32 / bitsPerBlock);
    const words = new Uint32Array(Math.ceil(BLOCKS_PER_SUBCHUNK / blocksPerWord));
    const first = indices[0]!;
    let uniform = true;
    for (let index = 0; index < BLOCKS_PER_SUBCHUNK; index++) {
        const paletteIndex = indices[index]!;
        if (paletteIndex !== first) uniform = false;
        const word = Math.floor(index / blocksPerWord);
        const slot = index % blocksPerWord;
        words[word] = words[word]! | (paletteIndex << (slot * bitsPerBlock));
    }
    return { bitsPerBlock, words, uniformIndex: uniform ? first : null };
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
 * @param indexAt - The persistent palette index of a block, by its XZY linear index.
 * @param packed - The persistent form: its palette length, width and words.
 */
export const networkIndicesOf = <Words extends Uint32Array>(
    indexAt: (index: number) => number,
    packed: { readonly paletteLength: number; readonly bitsPerBlock: number; readonly words: Words }
): NetworkIndices<Words> => {
    packingWalks.count++;
    const compactIndices = new Uint16Array(BLOCKS_PER_SUBCHUNK);
    const order: number[] = [];
    const compactByPersistent = new Map<number, number>();
    let keepsOrder = true;

    for (let position = 0; position < BLOCKS_PER_SUBCHUNK; position++) {
        const persistent = indexAt(position);
        let compact = compactByPersistent.get(persistent);
        if (compact === undefined) {
            compact = order.length;
            compactByPersistent.set(persistent, compact);
            order.push(persistent);
            if (compact !== persistent) keepsOrder = false;
        }
        compactIndices[position] = compact;
    }

    const bitsPerBlock = bitsForPaletteSize(order.length);
    const words =
        keepsOrder && order.length === packed.paletteLength && bitsPerBlock === packed.bitsPerBlock
            ? packed.words
            : packIndices(compactIndices, bitsPerBlock);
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
 * Packs a section built as plain indices, as `BlockStorage.pack` and its network serializer would.
 * @param indices - The 4096 palette indices, in XZY order.
 * @param paletteLength - How many entries the palette holds, unused ones included.
 * @param airIndex - Air's palette index, or -1 for a palette without air.
 */
export const packStorage = (indices: ArrayLike<number>, paletteLength: number, airIndex: number): PackedStorage => {
    const packed = packPaletteIndices(indices, paletteLength);
    let nonAir = 0;
    for (let index = 0; index < BLOCKS_PER_SUBCHUNK; index++) if (indices[index] !== airIndex) nonAir++;
    const network =
        packed.bitsPerBlock === 0
            ? { bitsPerBlock: 0, order: [0], words: packed.words }
            : networkIndicesOf((index) => indices[index]!, { paletteLength, ...packed });
    return { ...packed, nonAir, network };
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
