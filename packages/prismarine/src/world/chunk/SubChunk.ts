import type BinaryStream from '@jsprismarine/binaryutils';
import { RandomTickMask } from '@jsprismarine/engine-systems';
import { Vector3 } from '@jsprismarine/math';
import type { BlockState } from '../../block/state/BlockState';
import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import BlockStorage, { BlockWriteCounter } from './BlockStorage';
import type { ReadonlyBlockStorage } from './BlockStorage';
import { blockWriteEpoch, randomTickEpoch } from './Epoch';
import { PrismarineWorldErrors } from '@jsprismarine/errors/prismarine/world';

/**
 * 1 is the original single-layer form, 8 adds a layer count, 9 adds the sub chunk's own index.
 * The server writes 8 on the wire and 9 on disk, and reads all three from either.
 */
export type SubChunkVersion = 1 | 8 | 9;

/**
 * Narrows a version byte read from disk or the wire to the sub chunk formats this server reads.
 */
export const isSubChunkVersion = (version: number): version is SubChunkVersion =>
    version === 1 || version === 8 || version === 9;

/**
 * A sub chunk that can be read and not written, which is what a chunk hands out.
 *
 * A write goes through the chunk, which tells a save cut holding this sub chunk before the write
 * lands (ADR 0018). Its storages are read-only too, since a write to one is a write to the sub
 * chunk.
 */
export interface ReadonlySubChunk extends Pick<
    SubChunk,
    | 'getRevision'
    | 'isEmpty'
    | 'getBlock'
    | 'getBlockRuntimeId'
    | 'getBlockStorage'
    | 'getRandomTickMask'
    | 'networkSerialize'
> {
    readonly sourceVersion: SubChunkVersion;
    getStorages(): readonly ReadonlyBlockStorage[];
}

export default class SubChunk implements ReadonlySubChunk {
    private storages: Array<BlockStorage | undefined> = [];
    private readonly storageOrder: number[] = [];
    /** The counter of the chunk this sub chunk sits in, once it is in one. */
    private writeCounter: BlockWriteCounter | undefined;
    /** Whether {@link getRandomTickMask} was asked, so somebody may still hold what it answered. */
    private randomTicksAsked = false;

    /**
     * The version this sub chunk was read from, so writing it back does not silently upgrade it.
     * Defaults to what the disk format uses, since a freshly generated sub chunk has no source.
     */
    public sourceVersion: SubChunkVersion = 9;

    public constructor(storages: Map<number, BlockStorage> = new Map()) {
        for (const [index, storage] of storages) this.setStorage(index, storage);
    }

    public getRevision(): number {
        // Storage objects are exposed by getStorages(), so their own write revisions must
        // participate in the section revision used by serialization caches.
        let revision = 0;
        for (const index of this.storageOrder) revision += this.storages[index]!.getRevision();
        return revision;
    }

    /**
     * Returns if the SubChunk is all air (basically empty).
     */
    public isEmpty(): boolean {
        for (const index of this.storageOrder) {
            const storage = this.storages[index]!;
            if (!storage.isEmpty()) return false;
        }
        return true;
    }

    /** Counts writes to this sub chunk's storages, and storage swaps, on its chunk's counter. */
    public attachWriteCounter(counter: BlockWriteCounter): void {
        this.writeCounter = BlockWriteCounter.attach(this.writeCounter, counter);
        for (const index of this.storageOrder) this.storages[index]!.attachWriteCounter(counter);
    }

    private setStorage(index: number, storage: BlockStorage): void {
        if (this.storages[index] === undefined) this.storageOrder.push(index);
        this.storages[index] = storage;
        blockWriteEpoch.advance();
        if (this.randomTicksAsked) randomTickEpoch.advance();
        if (this.writeCounter !== undefined) {
            storage.attachWriteCounter(this.writeCounter);
            this.writeCounter.count++;
            if (this.randomTicksAsked) this.writeCounter.randomTickChanges++;
        }
    }

    private getOrCreateStorage(index: number): BlockStorage {
        for (let i = 0; i <= index; i++) {
            if (this.storages[i] === undefined) this.setStorage(i, new BlockStorage({}));
        }

        return this.storages[index]!;
    }

    /**
     * One layer's storage, without the array {@link getStorages} builds.
     *
     * @param layer - The block storage layer: 0 for blocks, 1 for what a waterlogged block holds.
     * @returns The storage, or undefined when the layer is empty.
     */
    public getBlockStorage(layer = 0): ReadonlyBlockStorage | undefined {
        return this.storages[layer];
    }

    public getStorages(): BlockStorage[] {
        return this.storageOrder.map((index) => this.storages[index]!);
    }

    /**
     * Which of the section's blocks take random ticks, or undefined when a random tick skips the
     * section: Java's `LevelChunkSection.isRandomlyTicking`, over Bedrock's two block layers.
     *
     * Both layers count. A waterlogged position keeps its water in the second one, and a palette
     * entry of either that takes random ticks makes the section worth drawing for, though a draw
     * only ever ticks a block of the first.
     *
     * @returns The first layer's mask, live as {@link BlockStorage.getRandomTickMask} describes.
     * @javaSource LevelChunkSection.isRandomlyTicking
     */
    public getRandomTickMask(): RandomTickMask | undefined {
        this.randomTicksAsked = true;
        for (const index of this.storageOrder) {
            if (!this.storages[index]!.hasRandomTicks()) continue;
            return this.storages[0]?.getRandomTickMask() ?? new RandomTickMask();
        }
        return undefined;
    }

    /**
     * Returns the legacy block id in the given position.
     *
     * @param bx - block x
     * @param by - block y
     * @param bz - block z
     * @param layer - block storage layer
     */
    public getBlock(bx: Vector3 | number, by: number = 0, bz: number = 0, layer: number = 0): BlockState {
        if (bx instanceof Vector3) {
            return this.getBlock(bx.getX(), bx.getY(), bx.getZ(), layer);
        }

        const storage = this.storages[layer];
        if (storage) return storage.getBlock(bx, by, bz);

        // An absent layer is all air; allocating it on a read changes the serialized layer count.
        const air = BlockRuntimeIds.getState(BlockRuntimeIds.getByName('minecraft:air'));
        if (!air) throw new PrismarineWorldErrors.AirNotRegistered();
        return air;
    }

    /**
     * Gets the runtime Id of a block in the given storage layer.
     *
     * @param bx - block x
     * @param by - block y
     * @param bz - block z
     * @param layer - block storage layer
     * @returns The block's runtime Id, or air's when the layer is empty.
     */
    public getBlockRuntimeId(bx: number, by: number, bz: number, layer = 0): number {
        return this.storages[layer]?.getRuntimeId(bx, by, bz) ?? BlockRuntimeIds.getByName('minecraft:air');
    }

    public setBlock(bx: number, by: number, bz: number, runtimeId: number, layer: number): void {
        this.getOrCreateStorage(layer).setBlock(bx, by, bz, runtimeId);
    }

    public networkSerialize(stream: BinaryStream): void {
        // SubChunk version
        stream.writeByte(8);
        // Layer count
        stream.writeByte(this.storageOrder.length);
        for (const index of this.storageOrder) this.storages[index]!.networkSerialize(stream);
    }

    public static networkDeserialize(stream: BinaryStream): SubChunk {
        const subChunk = new SubChunk();

        // The version byte was being skipped, so its value - 8 - was read as the layer count and
        // every deserialisation ran off the end of the stream.
        const version = stream.readByte();
        if (!isSubChunkVersion(version)) {
            throw new PrismarineWorldErrors.UnsupportedSubChunkVersion({ version });
        }

        subChunk.sourceVersion = version;
        const layerCount = version === 1 ? 1 : stream.readByte();

        // Version 9 names its own sub chunk y as a signed byte after the layer count. A sender
        // writes the column in order from the floor, so the position already says which sub
        // chunk this is; the byte is consumed so the layers that follow are read from the right
        // place, which they were not before.
        if (version === 9) stream.readSignedByte();

        for (let i = 0; i < layerCount; i++) {
            subChunk.setStorage(i, BlockStorage.networkDeserialize(stream));
        }

        return subChunk;
    }
}
