/**
 * The form a feature pass's patches take across a worker or process boundary.
 *
 * A pass writes several thousand blocks. As objects, the structured clone would walk each one and
 * rebuild it on the other side; as the arrays the pass collected them in, they are a few buffers.
 */
import { isRecord } from '../../../utils/isRecord';
import type { RegionBlock, RegionBlockPosition, RegionChunkPatch } from './GenerationRegion';
import { isOptionalFluidTickList, PackedBlockWrites } from './GenerationRegion';
import { PrismarineGenerationErrors } from '@jsprismarine/errors/prismarine/generation';

/** One chunk's patch, packed. */
export interface PackedRegionChunkPatch extends Omit<RegionChunkPatch, 'blocks' | 'structureBlocks'> {
    /** The distinct blocks the writes place. */
    readonly palette: readonly RegionBlock[];
    /** `Uint32Array` of each write's position within the chunk, in write order, as `packWritePosition` packs it. */
    readonly writePositions: ArrayBuffer;
    /** `Uint16Array` of each write's slot in {@link palette}. */
    readonly writeBlocks: ArrayBuffer;
    /** `Int32Array` of x, y and z for each structure block. */
    readonly structureBlocks: ArrayBuffer;
}

const packPositions = (positions: readonly RegionBlockPosition[]): Int32Array<ArrayBuffer> => {
    const packed = new Int32Array(positions.length * 3);
    for (const [index, { x, y, z }] of positions.entries()) {
        packed[index * 3] = x;
        packed[index * 3 + 1] = y;
        packed[index * 3 + 2] = z;
    }
    return packed;
};

const unpackPositions = (buffer: ArrayBuffer): RegionBlockPosition[] => {
    const packed = new Int32Array(buffer);
    const positions: RegionBlockPosition[] = [];
    for (let index = 0; index < packed.length; index += 3) {
        positions.push({ x: packed[index]!, y: packed[index + 1]!, z: packed[index + 2]! });
    }
    return positions;
};

/** A typed array's own buffer when the array covers all of it, or a copy of just its bytes. */
const wholeBuffer = (array: Uint16Array | Uint32Array): ArrayBuffer =>
    array.byteOffset === 0 && array.byteLength === array.buffer.byteLength && array.buffer instanceof ArrayBuffer
        ? array.buffer
        : array.slice().buffer;

/**
 * Packs the patches a feature pass returns, or the patches a merge task carries back to a worker.
 *
 * @returns The packed patches, and the buffers a thread that is done with the patches can move
 *   rather than copy. They are the patches' own arrays, so a thread that still reads the patches,
 *   as one that may have to merge again does, lets the boundary clone them instead.
 */
export const packFeaturePatches = (
    patches: readonly RegionChunkPatch[]
): { readonly payload: PackedRegionChunkPatch[]; readonly transferList: ArrayBuffer[] } => {
    const transferList: ArrayBuffer[] = [];
    const payload = patches.map(({ blocks, structureBlocks, ...rest }): PackedRegionChunkPatch => {
        const writePositions = wholeBuffer(blocks.positions);
        const writeBlocks = wholeBuffer(blocks.slots);
        const structurePositions = packPositions(structureBlocks).buffer;
        transferList.push(writePositions, writeBlocks, structurePositions);
        return {
            ...rest,
            palette: blocks.palette,
            writePositions,
            writeBlocks,
            structureBlocks: structurePositions
        };
    });
    return { payload, transferList };
};

/** Whether a value that crossed a thread or process boundary is one packed patch. */
export const isPackedPatch = (patch: unknown): patch is PackedRegionChunkPatch =>
    isRecord(patch) &&
    typeof patch.chunkX === 'number' &&
    typeof patch.chunkZ === 'number' &&
    Array.isArray(patch.palette) &&
    patch.writePositions instanceof ArrayBuffer &&
    patch.writeBlocks instanceof ArrayBuffer &&
    patch.structureBlocks instanceof ArrayBuffer &&
    patch.writePositions.byteLength === patch.writeBlocks.byteLength * 2 &&
    patch.writePositions.byteLength % 4 === 0 &&
    Array.isArray(patch.blockEntityRemovals) &&
    Array.isArray(patch.blockEntities) &&
    Array.isArray(patch.entitySpawns) &&
    isOptionalFluidTickList(patch.fluidTicks);

/**
 * Rebuilds the patches a feature worker packed.
 * @param value - The worker's payload, which crossed a boundary the compiler cannot follow.
 * @throws TypeError when the payload is not a packed patch list, or a write names a block the
 *   palette does not hold.
 */
export const unpackFeaturePatches = (value: unknown): RegionChunkPatch[] => {
    if (!Array.isArray(value) || !value.every(isPackedPatch)) {
        throw new PrismarineGenerationErrors.InvalidFeaturePatchList();
    }

    return value.map(({ palette, writePositions, writeBlocks, structureBlocks, ...rest }) => ({
        ...rest,
        blocks: new PackedBlockWrites(
            palette,
            rest.chunkX,
            rest.chunkZ,
            new Uint32Array(writePositions),
            new Uint16Array(writeBlocks)
        ),
        structureBlocks: unpackPositions(structureBlocks)
    }));
};
