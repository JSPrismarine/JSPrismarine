/**
 * A finished terrain tile outside the process that built it, on the disk or in a shared store.
 *
 * A tile's block states are 196 KB of palette slots in the Overworld, and nearly all of it repeats:
 * down a column, stone holds the same slot a hundred times over. Written as runs, a tile takes
 * about a tenth of the bytes, and every copy, checksum and write it goes through costs a tenth too.
 */
import { deserialize, serialize } from 'node:v8';

import { isRecord } from '../../../utils/isRecord';
import { isOptionalFluidTickList } from './GenerationRegion';
import type { GenerationRegionPayload } from './GenerationRegion';

/** A tile with its block states as runs; see {@link packSlots}. */
export type PackedTile = Omit<GenerationRegionPayload, 'states'> & {
    /** `Uint32Array` of runs over the slots `states` would hold. */
    readonly stateRuns: ArrayBuffer;
};

/** The longest run one word can hold. */
const MAX_RUN = 0x1_0000;

/**
 * Writes palette slots as runs. A run is one word: the slot in the high half, and in the low half
 * how many more times it repeats.
 */
export const packSlots = (slots: Uint16Array): Uint32Array<ArrayBuffer> => {
    let runs = new Uint32Array(4096);
    let count = 0;
    let at = 0;
    while (at < slots.length) {
        const slot = slots[at]!;
        const limit = Math.min(slots.length, at + MAX_RUN);
        let end = at + 1;
        while (end < limit && slots[end] === slot) end++;

        if (count === runs.length) {
            const longer = new Uint32Array(runs.length * 2);
            longer.set(runs);
            runs = longer;
        }
        runs[count++] = (slot << 16) | (end - at - 1);
        at = end;
    }
    return runs.slice(0, count);
};

/**
 * Reads back what {@link packSlots} wrote, into shared memory.
 *
 * @returns The slots, or undefined when the runs do not add up to `length`.
 */
export const unpackSlots = (runs: Uint32Array, length: number): Uint16Array<SharedArrayBuffer> | undefined => {
    const slots = new Uint16Array(new SharedArrayBuffer(length * Uint16Array.BYTES_PER_ELEMENT));
    let at = 0;
    for (let index = 0; index < runs.length; index++) {
        const run = runs[index]!;
        const end = at + (run & 0xffff) + 1;
        if (end > length) return undefined;
        // An empty region is all zeros.
        const slot = run >>> 16;
        if (slot !== 0) slots.fill(slot, at, end);
        at = end;
    }
    return at === length ? slots : undefined;
};

/** A tile's bytes, which {@link tileFromBytes} reads back. */
export const tileToBytes = ({ states, ...tile }: GenerationRegionPayload): Buffer =>
    serialize({ ...tile, stateRuns: packSlots(new Uint16Array(states)).buffer } satisfies PackedTile);

/** Reads a tile from the bytes {@link tileToBytes} wrote, or undefined when they hold something else. */
export const tileFromBytes = (bytes: Uint8Array): GenerationRegionPayload | undefined => {
    const value: unknown = deserialize(bytes);
    if (!isPackedTile(value)) return undefined;
    const { stateRuns, ...tile } = value;
    const slots = unpackSlots(new Uint32Array(stateRuns), 16 * 16 * tile.height);
    return slots === undefined ? undefined : { ...tile, states: slots.buffer };
};

const isStringRecord = (value: unknown): value is Record<string, string> =>
    isRecord(value) && Object.values(value).every((entry) => typeof entry === 'string');

const isOptionalBuffer = (value: unknown): value is ArrayBuffer | undefined =>
    value === undefined || value instanceof ArrayBuffer;

/** Whether a value read back from bytes has the geometry, buffers and lists of a tile. */
const isPackedTile = (value: unknown): value is PackedTile =>
    isRecord(value) &&
    Number.isSafeInteger(value.chunkX) &&
    Number.isSafeInteger(value.chunkZ) &&
    Number.isSafeInteger(value.minY) &&
    typeof value.height === 'number' &&
    Number.isSafeInteger(value.height) &&
    value.height > 0 &&
    value.height <= 4096 &&
    value.radius === 0 &&
    Array.isArray(value.palette) &&
    value.palette.length >= 1 &&
    value.palette.length <= 65536 &&
    value.palette.every(
        (entry) =>
            isRecord(entry) &&
            isRecord(entry.java) &&
            typeof entry.java.name === 'string' &&
            isStringRecord(entry.java.properties)
    ) &&
    value.stateRuns instanceof ArrayBuffer &&
    value.stateRuns.byteLength % Uint32Array.BYTES_PER_ELEMENT === 0 &&
    value.highest instanceof ArrayBuffer &&
    value.highest.byteLength === 16 * 16 * Int32Array.BYTES_PER_ELEMENT &&
    isOptionalBuffer(value.frozenSurface) &&
    isOptionalBuffer(value.biomeSections) &&
    isOptionalBuffer(value.biomeSectionOffsets) &&
    (value.biomeSections === undefined) === (value.biomeSectionOffsets === undefined) &&
    isOptionalFluidTickList(value.fluidTicks) &&
    (value.biomeCells === undefined ||
        (isRecord(value.biomeCells) &&
            value.biomeCells.indices instanceof ArrayBuffer &&
            Array.isArray(value.biomeCells.palette) &&
            value.biomeCells.palette.every((biome) => typeof biome === 'string'))) &&
    Array.isArray(value.blockEntities) &&
    Array.isArray(value.entitySpawns);
