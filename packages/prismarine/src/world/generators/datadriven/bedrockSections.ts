/**
 * The block pass of a chunk's Bedrock translation: from a region's center column of palette slots
 * to per-section block indices and palettes.
 *
 * Split from the rest of the translation so it can run in a generation worker. It reads no tables:
 * the server thread translates each region palette slot to a runtime id first, which is a few dozen
 * lookups, and hands the ids over. What is left is the walk over every block of every section,
 * about a hundred thousand steps a chunk, and that is the part worth moving off the server thread.
 * The same function runs on the server thread when there is no worker, so both paths produce the
 * same bytes by construction.
 */

import type { PackedStorage } from '../../chunk/paletteIndices';
import {
    bitsForPaletteSize,
    INDICES_PER_WORD,
    isPackedStorage,
    packedStorageBuffers
} from '../../chunk/paletteIndices';

/** Blocks in one 16 by 16 by 16 section. */
export const BLOCKS_PER_SECTION = 4096;
const SECTION_HEIGHT = 16;

/** Layer 1's palette: air, then water. */
const WATER_LAYER_PALETTE_SIZE = 2;

/** What the block pass reads. Every field is plain data, so it crosses a thread or a process. */
export interface BedrockSectionsInput {
    readonly kind: 'bedrock-sections';
    /** The center chunk's palette slot of every block, column by column, each column `height` long. */
    readonly slots: Uint16Array;
    /** The highest block of each of the 256 columns, or `minY - 1` for an empty column. */
    readonly columnTops: Int32Array;
    /** The Bedrock runtime id of each region palette slot, already mapped to air when unknown. */
    readonly runtimeIds: Int32Array;
    /** 1 for a palette slot whose Java state is waterlogged, which Bedrock keeps in layer 1. */
    readonly waterSlots: Uint8Array;
    readonly air: number;
    readonly minY: number;
    readonly height: number;
}

/** One section that holds anything besides air. */
export interface BedrockSection {
    /** The section index, `y >> 4`. */
    readonly section: number;
    /**
     * Indices into {@link palette}, in Bedrock's x, z, y order, packed as `BlockStorage` keeps
     * them, so the server thread wraps the section rather than walking it.
     */
    readonly blocks: PackedStorage;
    /** Runtime ids, air first, in order of first appearance. */
    readonly palette: Int32Array<ArrayBuffer>;
    /**
     * Layer 1, indexing air (0) and water (1): 1 where the block is waterlogged. Absent when
     * nothing in the section is.
     */
    readonly water?: PackedStorage;
}

/** Marks a region slot no block of the section has named yet. */
const UNSEEN = 0xffff;

/**
 * Packs a section's blocks, each as the palette index a table gives its region slot.
 * @param indexOf - The palette index of each region slot the section holds.
 * @param air - The palette index of the air above each column's top.
 */
const packSlots = (
    { slots, columnTops, minY, height }: BedrockSectionsInput,
    sectionMinY: number,
    indexOf: Uint16Array,
    air: number,
    bitsPerBlock: number
): Uint32Array<ArrayBuffer> => {
    if (bitsPerBlock === 0) return new Uint32Array();
    const perWord = INDICES_PER_WORD[bitsPerBlock]!;
    const words = new Uint32Array(Math.ceil(BLOCKS_PER_SECTION / perWord));
    const usedBits = perWord * bitsPerBlock;
    let at = 0;
    let word = 0;
    let shift = 0;
    for (let column = 0; column < 256; column++) {
        const from = column * height + sectionMinY - minY;
        const held = columnTops[column]! - sectionMinY + 1;
        for (let y = 0; y < SECTION_HEIGHT; y++) {
            word |= (y < held ? indexOf[slots[from + y]!]! : air) << shift;
            shift += bitsPerBlock;
            if (shift === usedBits) {
                words[at++] = word;
                word = 0;
                shift = 0;
            }
        }
    }
    if (shift > 0) words[at] = word;
    return words;
};

/** What a walk over one section's blocks finds out about one of its layers. */
interface Layer {
    /** The palette index of each region slot the section holds, air's 0. */
    readonly indexOf: Uint16Array;
    readonly paletteLength: number;
    /** How many of the section's blocks are not air. */
    readonly nonAir: number;
    /** How many palette entries besides air the walk met before the first air, for a layer that holds air. */
    readonly beforeAir: number;
}

/**
 * Packs one layer in both of its forms. The network lists the entries in the order the blocks name
 * them, which is the persistent order with air moved from the front to where it first appears, or
 * left out where the section holds none.
 */
const packLayer = (input: BedrockSectionsInput, sectionMinY: number, layer: Layer): PackedStorage => {
    const { indexOf, paletteLength, nonAir } = layer;
    const bitsPerBlock = bitsForPaletteSize(paletteLength);
    const words = packSlots(input, sectionMinY, indexOf, 0, bitsPerBlock);
    const hasAir = nonAir < BLOCKS_PER_SECTION;
    const beforeAir = hasAir ? layer.beforeAir : paletteLength - 1;

    const order: number[] = [];
    for (let index = 1; index <= beforeAir; index++) order.push(index);
    if (hasAir) order.push(0);
    for (let index = beforeAir + 1; index < paletteLength; index++) order.push(index);

    // Two entries and no air is one block throughout; more entries are as many different blocks.
    const uniformIndex = !hasAir && paletteLength === 2 ? 1 : null;
    if (beforeAir === 0) return { bitsPerBlock, words, uniformIndex, nonAir, network: { bitsPerBlock, order, words } };

    const networkIndexOf = new Uint16Array(indexOf.length);
    for (let slot = 0; slot < indexOf.length; slot++) {
        const index = indexOf[slot]!;
        if (index === 0) networkIndexOf[slot] = beforeAir;
        else networkIndexOf[slot] = index <= beforeAir ? index - 1 : index;
    }
    const networkBits = bitsForPaletteSize(order.length);
    const networkWords = packSlots(input, sectionMinY, networkIndexOf, beforeAir, networkBits);
    return {
        bitsPerBlock,
        words,
        uniformIndex,
        nonAir,
        network: { bitsPerBlock: networkBits, order, words: networkWords }
    };
};

/**
 * Builds every non-empty section.
 *
 * Within a section, a runtime id gets a palette entry the first time a block with it is visited,
 * visiting x, then z, then y, which is what `BlockStorage.setBlock` would have produced. Two region
 * slots that translate to the same runtime id share an entry. A section whose palette never grows
 * past air is left out.
 */
export const buildBedrockSections = (input: BedrockSectionsInput): BedrockSection[] => {
    const { slots, columnTops, runtimeIds, waterSlots, air, minY, height } = input;
    let top = minY - 1;
    for (let column = 0; column < 256; column++) {
        if (columnTops[column]! > top) top = columnTops[column]!;
    }

    const sections: BedrockSection[] = [];
    const waterOf = Uint16Array.from(waterSlots);
    const indexOf = new Uint16Array(runtimeIds.length);
    for (let section = minY >> 4; section <= top >> 4; section++) {
        const sectionMinY = section * SECTION_HEIGHT;
        const palette = [air];
        indexOf.fill(UNSEEN);
        let nonAir = 0;
        let beforeAir = -1;
        let waterlogged = 0;
        let beforeDry = -1;

        // Blocks run up a column, so most repeat the slot below them, whose answers still hold.
        let previous = -1;
        let isBlock = 0;
        let isWater = 0;
        for (let column = 0; column < 256; column++) {
            const from = column * height + sectionMinY - minY;
            const held = Math.min(columnTops[column]! - sectionMinY + 1, SECTION_HEIGHT);
            for (let cell = from; cell < from + held; cell++) {
                const slot = slots[cell]!;
                if (slot !== previous) {
                    previous = slot;
                    let index = indexOf[slot]!;
                    if (index === UNSEEN) {
                        const runtimeId = runtimeIds[slot]!;
                        index = palette.indexOf(runtimeId);
                        if (index === -1) index = palette.push(runtimeId) - 1;
                        indexOf[slot] = index;
                    }
                    isBlock = index === 0 ? 0 : 1;
                    isWater = waterOf[slot]!;
                    if (index === 0 && beforeAir < 0) beforeAir = palette.length - 1;
                    if (isWater === 0 && beforeDry < 0) beforeDry = waterlogged === 0 ? 0 : 1;
                }
                nonAir += isBlock;
                waterlogged += isWater;
            }
            if (held < SECTION_HEIGHT) {
                if (beforeAir < 0) beforeAir = palette.length - 1;
                if (beforeDry < 0) beforeDry = waterlogged === 0 ? 0 : 1;
            }
        }

        if (palette.length === 1) continue;
        sections.push({
            section,
            blocks: packLayer(input, sectionMinY, { indexOf, paletteLength: palette.length, nonAir, beforeAir }),
            palette: Int32Array.from(palette),
            ...(waterlogged === 0
                ? {}
                : {
                      water: packLayer(input, sectionMinY, {
                          indexOf: waterOf,
                          paletteLength: WATER_LAYER_PALETTE_SIZE,
                          nonAir: waterlogged,
                          beforeAir: beforeDry
                      })
                  })
        });
    }

    return sections;
};

/** Every buffer the sections own, each once, so a worker moves them rather than copying. */
export const sectionBuffers = (sections: readonly BedrockSection[]): ArrayBuffer[] =>
    sections.flatMap((section) => [
        ...packedStorageBuffers(section.blocks),
        section.palette.buffer,
        ...(section.water === undefined ? [] : packedStorageBuffers(section.water))
    ]);

/** Whether a task input asks for the block pass. Checked at the worker boundary. */
export const isBedrockSectionsInput = (value: unknown): value is BedrockSectionsInput =>
    typeof value === 'object' &&
    value !== null &&
    'kind' in value &&
    value.kind === 'bedrock-sections' &&
    'slots' in value &&
    value.slots instanceof Uint16Array &&
    'columnTops' in value &&
    value.columnTops instanceof Int32Array &&
    'runtimeIds' in value &&
    value.runtimeIds instanceof Int32Array &&
    'waterSlots' in value &&
    value.waterSlots instanceof Uint8Array &&
    'air' in value &&
    typeof value.air === 'number' &&
    'minY' in value &&
    typeof value.minY === 'number' &&
    'height' in value &&
    typeof value.height === 'number';

/** Whether a worker's answer is a list of sections. Checked when it arrives on the server thread. */
export const isBedrockSections = (value: unknown): value is BedrockSection[] =>
    Array.isArray(value) &&
    value.every(
        (section: unknown) =>
            typeof section === 'object' &&
            section !== null &&
            'section' in section &&
            typeof section.section === 'number' &&
            'blocks' in section &&
            isPackedStorage(section.blocks) &&
            'palette' in section &&
            section.palette instanceof Int32Array &&
            (!('water' in section) || isPackedStorage(section.water))
    );
