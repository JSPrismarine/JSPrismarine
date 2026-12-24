import type { BlockState } from '../../block/state/BlockState';
import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';

import type BinaryStream from '@jsprismarine/binaryutils';
import { RandomTickMask } from '@jsprismarine/engine-systems';
import { PrismarineWorldErrors } from '@jsprismarine/errors/prismarine/world';

import {
    BLOCKS_PER_SUBCHUNK,
    INDEX_MASK,
    INDICES_PER_WORD,
    paletteIndexAt,
    bitsForPaletteSize,
    networkIndicesOf,
    packIndices,
    packPaletteIndices,
    tallyIndices
} from './paletteIndices';
import type { PackedStorage } from './paletteIndices';
import { fillPackedRandomTickMask, fillRandomTickMask } from './randomTickMask';
import { BlockStateSchemas } from '../../block/state/BlockStateSchema';
import { takesRandomTicks } from '../randomTickSections';

/** Marks the one decoder path that has exclusive ownership of its index buffer. */
const OWNED_INDICES = Symbol('BlockStorage owned indices');

/** The contents a block storage starts from: palette indices and the palette they index. */
export interface BlockStorageData {
    /** One palette index per block, in XZY order. Copied, so the caller may reuse its buffer. */
    blocks?: ArrayLike<number>;
    palette?: number[];
    [OWNED_INDICES]?: true;
}

const MAX_BYTE_INDEX_PALETTE_SIZE = 256;

interface PackedNetworkStorage {
    readonly bitsPerBlock: number;
    readonly palette: readonly number[];
    readonly words: Uint32Array;
}

interface InternedUniformStorage {
    readonly blocks: Uint8Array;
    readonly palette: number[];
    readonly paletteIndex: Map<number, number>;
    readonly packedWords: Uint32Array;
    readonly packedBitsPerBlock: number;
}

const EMPTY_BLOCKS = new Uint8Array();

/**
 * The widest palette a `Uint16Array` of indices can address.
 *
 * Far beyond anything a real sub chunk holds - the whole server knows 22079 block states - so
 * reaching it means a decoder has been handed something that is not a sub chunk.
 */
const MAX_PALETTE_SIZE = 65536;

/**
 * Writes a network storage's palette. A zero-bit storage is one runtime id with no count before
 * it: the client takes a count there for the id, and every byte after it, the next layer and
 * the block entities included, is then misread. Every other width writes the count first.
 * @param stream - Where the storage is being written.
 * @param bitsPerBlock - The storage's index width.
 * @param palette - The runtime ids; a zero-bit storage writes only the first.
 * @throws {RangeError} When a zero-bit storage has no runtime id.
 */
const writeNetworkPalette = (stream: BinaryStream, bitsPerBlock: number, palette: readonly number[]): void => {
    if (bitsPerBlock === 0) {
        const [runtimeId] = palette;
        if (runtimeId === undefined) throw new PrismarineWorldErrors.EmptySingleBlockStorage();
        stream.writeVarInt(runtimeId);
        return;
    }
    stream.writeVarInt(palette.length);
    for (const runtimeId of palette) stream.writeVarInt(runtimeId);
};

/**
 * Counts the block writes and storage swaps under one chunk.
 *
 * {@link BlockStorage.writeEpoch} moves on a write anywhere in the process, so a fluid flowing in
 * one chunk made every other chunk sum its section revisions again. A chunk hands its counter to
 * each sub chunk it holds, which hands it to each storage, and reads its own count instead.
 */
export class BlockWriteCounter {
    /** Writes and swaps counted so far. */
    public count = 0;
    /**
     * Set once a sub chunk or storage was handed a second counter. Writes then reach only the
     * last counter, so neither can vouch for its chunk and both fall back to the revisions.
     */
    public shared = false;

    /** The counter an object holds after being handed `next`, marking both shared when it held another. */
    public static attach(current: BlockWriteCounter | undefined, next: BlockWriteCounter): BlockWriteCounter {
        if (current !== undefined && current !== next) {
            current.shared = true;
            next.shared = true;
        }
        return next;
    }
}

/**
 * A block storage that can be read and not written.
 *
 * What a chunk hands out once it is in a world: a write has to go through the chunk, so the save
 * cut hears of it before it lands (ADR 0018). A list of what may be read rather than of what may
 * not, so a mutator added to {@link BlockStorage} later stays out of it.
 */
export type ReadonlyBlockStorage = Pick<
    BlockStorage,
    | 'getBlock'
    | 'getRevision'
    | 'getRuntimeId'
    | 'getIndexStorageByteLength'
    | 'getRetainedIndexStorageByteLength'
    | 'getPalette'
    | 'getPaletteIndexAt'
    | 'getPaletteIndexAtIndex'
    | 'getPackedIndexWords'
    | 'fillColumnTops'
    | 'networkSerialize'
    | 'isEmpty'
>;

export default class BlockStorage implements ReadonlyBlockStorage {
    /**
     * Counts every block write and storage swap in this process. A chunk whose last block
     * revision was read at the current value cannot have changed since, so it skips summing its
     * sections.
     */
    public static writeEpoch = 0;

    /**
     * Counts what makes a list of the sections that take random ticks wrong: a section asked
     * whether it does gets its first palette entry that does or another storage, or a chunk asked
     * for its sections gets another sub chunk. A list made at the current value misses none, and
     * none ever leaves it, since a palette only grows. A chunk nobody asked yet counts nothing as
     * it is filled.
     */
    public static randomTickEpoch = 0;

    /** Identical uniform palette/index states share one immutable backing. */
    private static readonly internedUniformStorages = new Map<string, WeakRef<InternedUniformStorage>>();
    private static readonly internedUniformStorageFinalizer = new FinalizationRegistry<{
        readonly key: string;
        readonly reference: WeakRef<InternedUniformStorage>;
    }>(({ key, reference }) => {
        if (BlockStorage.internedUniformStorages.get(key) === reference) {
            BlockStorage.internedUniformStorages.delete(key);
        }
    });

    /**
     * One palette index per block, in XZY order.
     *
     * Eight bit indices cover the palettes used by almost every section. The storage widens to
     * sixteen bits when an insertion needs a 257th palette entry.
     */
    private blocks: Uint8Array | Uint16Array;
    private palette: number[];
    private nonAirBlocks: number;
    private readonly airRuntimeId: number;
    private revision = 0;
    /** The counter of the chunk this storage sits in, once it is in one. */
    private writeCounter: BlockWriteCounter | undefined;
    /** Present after a generated or loaded section is finalized into Bedrock's packed layout. */
    private packedWords: Uint32Array | undefined;
    private packedBitsPerBlock = 0;
    /** Reused by each client after finalization, until a block mutation changes the palette or indices. */
    private packedNetworkStorage: PackedNetworkStorage | undefined;

    /**
     * Where each runtime id sits in {@link palette}.
     *
     * The palette stays an array because `networkSerialize` writes it in order; this is the
     * reverse lookup, so placing a block is one hash lookup rather than the two linear
     * scans - `includes` then `indexOf` - it used to cost. World generation places roughly
     * 18000 blocks per chunk, so that difference is most of the generator's time.
     */
    private paletteIndex: Map<number, number>;
    /** This wrapper points at immutable interned fields until its first write. */
    private hasSharedUniformStorage = false;
    /**
     * Set when the storage was packed where it was built, which found whether it is uniform, and
     * cleared by its first write, so {@link pack} does not walk it again to find out.
     */
    private uniformityKnown = false;
    /** Keeps the weakly interned backing alive for as long as this wrapper uses it. */
    private internedUniformStorage: InternedUniformStorage | undefined;
    /** Whether a palette entry takes random ticks, once {@link hasRandomTicks} was asked. */
    private randomTicking: boolean | undefined;
    /** The blocks that take random ticks, once {@link getRandomTickMask} was asked. */
    private randomTickMask: RandomTickMask | undefined;
    /** The block schema revision both answers hold for. */
    private randomTickRevision = -1;

    public constructor({ blocks, palette, [OWNED_INDICES]: ownsIndices }: BlockStorageData) {
        this.airRuntimeId = BlockRuntimeIds.getByName('minecraft:air');
        this.palette = palette ?? [this.airRuntimeId];
        const useByteIndices = this.palette.length <= MAX_BYTE_INDEX_PALETTE_SIZE;
        if (
            ownsIndices &&
            blocks?.length === BLOCKS_PER_SUBCHUNK &&
            ((useByteIndices && blocks instanceof Uint8Array) || (!useByteIndices && blocks instanceof Uint16Array))
        ) {
            this.blocks = blocks;
        } else {
            this.blocks = useByteIndices ? new Uint8Array(BLOCKS_PER_SUBCHUNK) : new Uint16Array(BLOCKS_PER_SUBCHUNK);
            if (blocks) this.blocks.set(blocks);
        }
        this.paletteIndex = new Map(this.palette.map((runtimeId, index) => [runtimeId, index]));

        if (this.palette.length === 1) {
            this.nonAirBlocks = this.palette[0] === this.airRuntimeId ? 0 : BLOCKS_PER_SUBCHUNK;
        } else {
            this.nonAirBlocks = 0;
            // An index loop: JavaScriptCore runs `for...of` over a typed array through its iterator.
            const blocks = this.blocks;
            for (let slot = 0; slot < blocks.length; slot++) {
                if (this.palette[blocks[slot]!] !== this.airRuntimeId) this.nonAirBlocks++;
            }
        }
    }

    /**
     * Builds a storage from an index buffer that a decoder exclusively owns.
     *
     * @internal The caller must not read or write `blocks` after this call.
     * @param blocks - The 4096 palette slots, in XZY order.
     * @param palette - Runtime ids in the order those slots refer to.
     */
    public static fromOwnedIndices(blocks: Uint8Array | Uint16Array, palette: number[]): BlockStorage {
        return new BlockStorage({ blocks, palette, [OWNED_INDICES]: true });
    }

    /**
     * Wraps a section that was packed where it was built, as a generation worker hands it over.
     * Nothing is copied or walked: the words become this storage's, and its network form is
     * ready for the first client that is sent the section.
     *
     * @internal The caller must not use `packed`'s buffers after this call.
     * @param packed - The packed indices, their network form, and how many blocks are not air.
     * @param palette - The runtime ids the indices refer to.
     */
    public static fromPacked(packed: PackedStorage, palette: number[]): BlockStorage {
        const storage = new BlockStorage({ palette: [palette[0]!] });
        storage.palette = palette;
        storage.paletteIndex = new Map(palette.map((runtimeId, index) => [runtimeId, index]));
        storage.blocks = EMPTY_BLOCKS;
        storage.packedBitsPerBlock = packed.bitsPerBlock;
        storage.packedWords = packed.words;
        storage.nonAirBlocks = packed.nonAir;
        storage.uniformityKnown = true;
        if (packed.uniformIndex !== null) {
            storage.useInternedUniformStorage(palette[packed.uniformIndex]!, packed.uniformIndex, packed.words);
        }
        // After the interning, which clears it: the network form is this wrapper's own.
        storage.packedNetworkStorage = {
            bitsPerBlock: packed.network.bitsPerBlock,
            palette: storage.networkPaletteOf(packed.network.order),
            words: packed.network.words
        };
        return storage;
    }

    private static getIndex(bx: number, by: number, bz: number): number {
        bx = bx & 0x0f;
        bz = bz & 0x0f;
        by = by & 0x0f;
        return ((bx << 8) + (bz << 4)) | by;
    }

    public getBlock(bx: number, by: number, bz: number): BlockState {
        const paletteIndex = this.getPaletteIndexAtIndex(BlockStorage.getIndex(bx, by, bz));
        const runtimeId = this.palette[paletteIndex]!;
        const state = BlockRuntimeIds.getState(runtimeId);
        if (!state) {
            throw new PrismarineWorldErrors.UnknownRuntimeId({ runtimeId });
        }

        return state;
    }

    /** The number of writes made through this storage's mutable block API. */
    public getRevision(): number {
        return this.revision;
    }

    /** Counts this storage's later writes on its chunk's counter. */
    public attachWriteCounter(counter: BlockWriteCounter): void {
        this.writeCounter = BlockWriteCounter.attach(this.writeCounter, counter);
    }

    /**
     * The runtime id at a position, without resolving it to a state.
     *
     * Decoration inspects a great many blocks just to ask "is this stone?", and going
     * through {@link getBlock} would cost a reverse index lookup and a BlockState for each.
     */
    public getRuntimeId(bx: number, by: number, bz: number): number {
        return this.palette[this.getPaletteIndexAtIndex(BlockStorage.getIndex(bx, by, bz))]!;
    }

    public setBlock(bx: number, by: number, bz: number, runtimeId: number): void {
        const slot = BlockStorage.getIndex(bx, by, bz);
        const previous = this.palette[this.getPaletteIndexAtIndex(slot)]!;
        this.detachSharedUniformStorage();
        // Adding the 257th state may replace the byte array, so resolve the slot before indexing it.
        const paletteIndex = this.getOrAddPaletteIndex(runtimeId);
        if (this.packedWords === undefined) this.blocks[slot] = paletteIndex;
        else this.setPackedIndex(slot, paletteIndex);
        if (this.randomTickMask !== undefined) this.randomTickMask.mark(slot, takesRandomTicks(runtimeId));

        if (previous === this.airRuntimeId && runtimeId !== this.airRuntimeId) this.nonAirBlocks++;
        else if (previous !== this.airRuntimeId && runtimeId === this.airRuntimeId) this.nonAirBlocks--;
        this.revision++;
        this.uniformityKnown = false;
        BlockStorage.writeEpoch++;
        if (this.writeCounter !== undefined) this.writeCounter.count++;
        this.packedNetworkStorage = undefined;
    }

    /**
     * Finalizes generation-time byte or word indices into Bedrock's packed section layout.
     *
     * @internal Called when a provider returns a completed chunk; repeated calls are free.
     */
    public pack(): void {
        // An interned section was found uniform when it was packed, and one packed by a generation
        // worker was found uniform or not there; nothing has written either since.
        if (this.hasSharedUniformStorage || this.uniformityKnown) return;
        if (this.packedWords !== undefined) {
            const uniformPaletteIndex = this.uniformPaletteIndex();
            if (uniformPaletteIndex !== null) {
                this.useInternedUniformStorage(
                    this.palette[uniformPaletteIndex]!,
                    uniformPaletteIndex,
                    this.packedWords
                );
            }
            return;
        }

        const packed = packPaletteIndices(this.blocks, this.palette.length);
        this.packedBitsPerBlock = packed.bitsPerBlock;
        this.packedWords = packed.words;
        this.blocks = EMPTY_BLOCKS;
        this.packedNetworkStorage = undefined;
        if (packed.uniformIndex !== null) {
            this.useInternedUniformStorage(this.palette[packed.uniformIndex]!, packed.uniformIndex, packed.words);
        }
    }

    /** Finds one repeated palette slot; exact indices keep persistent bytes unchanged. */
    private uniformPaletteIndex(): number | null {
        if (this.palette.length === 1) return 0;

        const firstPaletteIndex = this.getPaletteIndexAtIndex(0);
        for (let index = 1; index < BLOCKS_PER_SUBCHUNK; index++) {
            if (this.getPaletteIndexAtIndex(index) !== firstPaletteIndex) return null;
        }

        return firstPaletteIndex;
    }

    /** Points this wrapper at the canonical immutable data for an identical uniform section. */
    private useInternedUniformStorage(runtimeId: number, paletteIndex: number, packedWords: Uint32Array): void {
        // Unused palette entries and the repeated index are part of the persistent bytes, so they
        // belong in the key even when every index resolves to the same runtime id.
        const internKey = `${paletteIndex}:${this.palette.join(',')}`;
        let shared = BlockStorage.internedUniformStorages.get(internKey)?.deref();
        if (shared === undefined) {
            const palette = [...this.palette];
            Object.freeze(palette);
            const packedBitsPerBlock = bitsForPaletteSize(palette.length);
            shared = {
                blocks: EMPTY_BLOCKS,
                palette,
                paletteIndex: new Map(palette.map((entry, index) => [entry, index])),
                packedWords,
                packedBitsPerBlock
            };
            const reference = new WeakRef(shared);
            BlockStorage.internedUniformStorages.set(internKey, reference);
            BlockStorage.internedUniformStorageFinalizer.register(shared, { key: internKey, reference });
        }

        this.internedUniformStorage = shared;
        this.blocks = shared.blocks;
        this.palette = shared.palette;
        this.paletteIndex = shared.paletteIndex;
        this.packedWords = shared.packedWords;
        this.packedBitsPerBlock = shared.packedBitsPerBlock;
        this.packedNetworkStorage = undefined;
        this.nonAirBlocks = runtimeId === this.airRuntimeId ? 0 : BLOCKS_PER_SUBCHUNK;
        this.hasSharedUniformStorage = true;
    }

    /** Clones all mutable fields before exposing a write through any public mutation path. */
    private detachSharedUniformStorage(): void {
        if (!this.hasSharedUniformStorage) return;

        this.blocks = this.blocks.slice();
        this.palette = [...this.palette];
        this.paletteIndex = new Map(this.paletteIndex);
        this.packedWords = this.packedWords?.slice();
        this.packedNetworkStorage = undefined;
        this.internedUniformStorage = undefined;
        this.hasSharedUniformStorage = false;
    }

    /**
     * The byte length of the section's active index representation, for profiling.
     *
     * @internal
     */
    public getIndexStorageByteLength(): number {
        return this.packedWords?.byteLength ?? this.blocks.byteLength;
    }

    /**
     * Retained index and cached network-word bytes held by this storage, for storage profiling.
     *
     * Multiple storages may share these buffers after uniform section interning, so aggregate
     * measurements must deduplicate their backing buffer identities.
     * @internal
     */
    public getRetainedIndexStorageByteLength(): number {
        const networkWords = this.packedNetworkStorage?.words;
        const extraNetworkBytes =
            networkWords !== undefined && networkWords !== this.packedWords ? networkWords.byteLength : 0;
        return this.getIndexStorageByteLength() + extraNetworkBytes;
    }

    /**
     * The palette itself, in order. Read only - the disk codec writes one NBT compound per entry
     * and needs them in exactly the order the packed indices refer to.
     */
    public getPalette(): readonly number[] {
        return this.palette;
    }

    /**
     * The palette slot a position holds, rather than the runtime id it resolves to.
     *
     * The disk format stores these indices directly, so going through {@link getRuntimeId} and
     * looking the id back up would be a round trip through the palette for every one of the 4096
     * blocks, and would silently collapse duplicate entries a foreign world happens to contain.
     */
    public getPaletteIndexAt(bx: number, by: number, bz: number): number {
        return this.getPaletteIndexAtIndex(BlockStorage.getIndex(bx, by, bz));
    }

    /**
     * Reads a palette slot by its XZY linear index, for internal storage codecs.
     *
     * @internal The index follows the same XZY layout as the persistent format.
     * @param index - The slot in the 4096-entry storage buffer.
     * @returns The palette index at that slot.
     */
    public getPaletteIndexAtIndex(index: number): number {
        if (this.packedWords === undefined) return this.blocks[index]!;
        return paletteIndexAt(this.packedWords, this.packedBitsPerBlock, index);
    }

    /**
     * The palette indices already packed at a width, which is the persistent form's word data
     * when the width is the one the palette needs.
     *
     * @internal For the disk codec, which writes the words before it returns: they are this
     *   storage's own, and a later write changes them.
     * @param bitsPerBlock - The width the caller writes.
     * @returns The words, or undefined when the storage is not packed at that width.
     */
    public getPackedIndexWords(bitsPerBlock: number): ArrayLike<number> | undefined {
        if (this.packedWords === undefined || this.packedBitsPerBlock !== bitsPerBlock) return undefined;
        return this.packedWords;
    }

    /**
     * Whether any palette entry takes random ticks, one whose last block was replaced included.
     */
    public hasRandomTicks(): boolean {
        const revision = BlockStateSchemas.getRevision();
        if (this.randomTicking === undefined || this.randomTickRevision !== revision) {
            this.randomTickRevision = revision;
            this.randomTicking = this.palette.some((runtimeId) => takesRandomTicks(runtimeId));
            if (this.randomTickMask !== undefined) this.fillRandomTicks(this.randomTickMask);
        }
        return this.randomTicking;
    }

    /**
     * Which blocks take random ticks, by their XZY linear index.
     *
     * The mask stays this storage's own and follows its writes, so a random tick that keeps it
     * sees the blocks an earlier one in the same pass placed. The first call builds it.
     */
    public getRandomTickMask(): RandomTickMask {
        this.hasRandomTicks();
        if (this.randomTickMask === undefined) {
            this.randomTickMask = new RandomTickMask();
            this.fillRandomTicks(this.randomTickMask);
        }
        return this.randomTickMask;
    }

    private fillRandomTicks(mask: RandomTickMask): void {
        const ticks = new Uint8Array(this.palette.length);
        for (let index = 0; index < ticks.length; index++)
            ticks[index] = takesRandomTicks(this.palette[index]!) ? 1 : 0;
        if (this.packedWords === undefined) fillRandomTickMask(mask, this.blocks, ticks);
        else fillPackedRandomTickMask(mask, this.packedWords, this.packedBitsPerBlock, ticks);
    }

    /**
     * Finds the highest block other than air of each column that has none yet, for a chunk that
     * asks its sections from the top down.
     * @param tops - One past each column's highest block, indexed `x * 16 + z`; 0 where none is
     *   known, which is where this looks.
     * @param floor - The height of this section's lowest layer, in the units of `tops`.
     * @returns How many columns it filled in.
     */
    public fillColumnTops(tops: Uint16Array, floor: number): number {
        if (this.isEmpty()) return 0;

        let filled = 0;
        for (let column = 0; column < tops.length; column++) {
            if (tops[column] !== 0) continue;
            for (let y = 15; y >= 0; y--) {
                if (this.palette[this.getPaletteIndexAtIndex((column << 4) | y)] === this.airRuntimeId) continue;
                tops[column] = floor + y + 1;
                filled++;
                break;
            }
        }
        return filled;
    }

    /** The palette slot for a runtime id, appending it if this storage has not seen it. */
    private getOrAddPaletteIndex(runtimeId: number): number {
        const existing = this.paletteIndex.get(runtimeId);
        if (existing !== undefined) return existing;

        if (this.palette.length >= MAX_PALETTE_SIZE) {
            throw new PrismarineWorldErrors.SubChunkPaletteFull({ maxPaletteSize: MAX_PALETTE_SIZE });
        }

        const index = this.palette.push(runtimeId) - 1;
        this.paletteIndex.set(runtimeId, index);
        if (this.randomTicking === false && takesRandomTicks(runtimeId)) {
            this.randomTicking = true;
            BlockStorage.randomTickEpoch++;
        }

        if (this.packedWords !== undefined) {
            const nextWidth = bitsForPaletteSize(this.palette.length);
            if (nextWidth > this.packedBitsPerBlock) this.repackPackedIndices(nextWidth);
            return index;
        }

        if (this.palette.length === MAX_BYTE_INDEX_PALETTE_SIZE + 1 && this.blocks instanceof Uint8Array) {
            // Index 256 does not fit in a byte, so widen before publishing the new palette slot.
            const widened = new Uint16Array(BLOCKS_PER_SUBCHUNK);
            widened.set(this.blocks);
            this.blocks = widened;
        }

        return index;
    }

    private setPackedIndex(index: number, paletteIndex: number): void {
        const bits = this.packedBitsPerBlock;
        if (bits === 0) return;
        const perWord = INDICES_PER_WORD[bits]!;
        const wordIndex = (index / perWord) | 0;
        const shift = (index - wordIndex * perWord) * bits;
        const mask = INDEX_MASK[bits]! << shift;
        this.packedWords![wordIndex] = (this.packedWords![wordIndex]! & ~mask) | (paletteIndex << shift);
    }

    /** Re-packs only when a newly appended palette slot needs a wider index. */
    private repackPackedIndices(nextWidth: number): void {
        const indices = new Uint16Array(BLOCKS_PER_SUBCHUNK);
        for (let index = 0; index < BLOCKS_PER_SUBCHUNK; index++) indices[index] = this.getPaletteIndexAtIndex(index);
        this.packedBitsPerBlock = nextWidth;
        this.packedWords = packIndices(indices, nextWidth);
    }

    /** Writes only palette states used by this section, with zero bits for a uniform section. */
    public networkSerialize(stream: BinaryStream): void {
        if (this.packedWords !== undefined) {
            const networkStorage = (this.packedNetworkStorage ??= this.packNetworkStorage());
            stream.writeByte((networkStorage.bitsPerBlock << 1) | 1);
            stream.writeWordsLE(networkStorage.words);
            writeNetworkPalette(stream, networkStorage.bitsPerBlock, networkStorage.palette);
            return;
        }

        const compactIndices = new Uint16Array(BLOCKS_PER_SUBCHUNK);
        const compactPalette: number[] = [];
        const indexByOriginal = new Map<number, number>();

        for (let position = 0; position < BLOCKS_PER_SUBCHUNK; position++) {
            const originalIndex = this.blocks[position]!;
            let compactIndex = indexByOriginal.get(originalIndex);
            if (compactIndex === undefined) {
                const runtimeId = this.palette[originalIndex];
                if (runtimeId === undefined) {
                    throw new PrismarineWorldErrors.BlockOutOfPalette({ originalIndex });
                }

                compactIndex = compactPalette.length;
                indexByOriginal.set(originalIndex, compactIndex);
                compactPalette.push(runtimeId);
            }

            compactIndices[position] = compactIndex;
        }

        // https://gist.github.com/Tomcc/a96af509e275b1af483b25c543cfbf37
        let bitsPerBlock = Math.ceil(Math.log2(compactPalette.length));

        switch (bitsPerBlock) {
            case 0:
                // Zero-bit storage has one palette entry and no packed words.
                stream.writeByte(1);
                writeNetworkPalette(stream, 0, compactPalette);
                return;
            case 1:
            case 2:
            case 3:
            case 4:
            case 5:
            case 6:
                break;
            case 7:
            case 8:
                bitsPerBlock = 8;
                break;
            default:
                bitsPerBlock = 16;
                break;
        }

        // 7 bit: storage type, 1 bit (shift to end): network format (always 1)
        stream.writeByte((bitsPerBlock << 1) | 1);
        const blocksPerWord = Math.floor(32 / bitsPerBlock);
        const wordsPerChunk = Math.ceil(4096 / blocksPerWord);

        // Encoding example
        // https://github.com/NiclasOlofsson/MiNET/blob/4acbccb6dedae066547f8486a2ace1c9d6db0084/src/MiNET/MiNET/Worlds/SubChunk.cs#L294
        let position = 0;
        for (let w = 0; w < wordsPerChunk; w++) {
            let word = 0;
            for (let block = 0; block < blocksPerWord; block++) {
                const state = compactIndices[position++]!;
                word |= state << (bitsPerBlock * block);
            }
            stream.writeIntLE(word);
        }

        // Write palette entries as runtime ids
        stream.writeVarInt(compactPalette.length);
        for (const val of compactPalette) {
            stream.writeVarInt(val);
        }
    }

    /** Caches compact network palette ordering and words for finalized storage. */
    private packNetworkStorage(): PackedNetworkStorage {
        if (this.packedBitsPerBlock === 0) {
            return { bitsPerBlock: 0, palette: this.palette, words: this.packedWords! };
        }

        const words = this.packedWords!;
        const bitsPerBlock = this.packedBitsPerBlock;
        const network = networkIndicesOf(
            { paletteLength: this.palette.length, bitsPerBlock, words },
            tallyIndices(words, bitsPerBlock).order
        );
        return {
            bitsPerBlock: network.bitsPerBlock,
            palette: this.networkPaletteOf(network.order),
            words: network.words
        };
    }

    /** The runtime ids of a network palette, from the persistent palette slots it lists. */
    private networkPaletteOf(order: ArrayLike<number>): number[] {
        const palette = new Array<number>(order.length);
        for (let entry = 0; entry < order.length; entry++) {
            const runtimeId = this.palette[order[entry]!];
            if (runtimeId === undefined)
                throw new PrismarineWorldErrors.BlockOutOfPalette({ originalIndex: order[entry]! });
            palette[entry] = runtimeId;
        }
        return palette;
    }

    public static networkDeserialize(stream: BinaryStream): BlockStorage {
        const bitsPerBlock = stream.readByte() >> 1;
        // A zero-bit storage is its one runtime id, with no words and no palette count.
        if (bitsPerBlock === 0) return new BlockStorage({ palette: [stream.readVarInt()] });

        const blocksPerWord = Math.floor(32 / bitsPerBlock);
        const wordsPerChunk = Math.ceil(4096 / blocksPerWord);

        const words: number[] = new Array(wordsPerChunk);
        for (let w = 0; w < wordsPerChunk; w++) {
            words[w] = stream.readIntLE();
        }

        const paletteCount = stream.readVarInt();
        const palette: number[] = new Array(paletteCount);
        for (let i = 0; i < paletteCount; i++) {
            palette[i] = stream.readVarInt();
        }

        // Encoding example
        // https://github.com/kennyvv/Alex/blob/dcca0d697bbb25637a8bcfa93830f8a762c463af/src/Alex/Worlds/Multiplayer/Bedrock/ChunkProcessor.cs#L367

        let positon = 0;
        const storage = new BlockStorage({ palette });
        for (let w = 0; w < wordsPerChunk; w++) {
            const word = words[w]!;
            for (let block = 0; block < blocksPerWord; block++) {
                const state = (word >> ((positon % blocksPerWord) * bitsPerBlock)) & ((1 << bitsPerBlock) - 1);

                const x = (positon >> 8) & 0xf;
                const y = positon & 0xf;
                const z = (positon >> 4) & 0xf;

                const translated = palette[state]!;
                storage.setBlock(x, y, z, translated);
                positon++;
            }
        }
        return storage;
    }

    public isEmpty(): boolean {
        // Removed states stay in a palette, so count live non-air blocks instead of trusting its size.
        return this.nonAirBlocks === 0;
    }
}
