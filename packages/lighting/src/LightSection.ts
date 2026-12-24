import { LightingErrors } from '@jsprismarine/errors/lighting';

/** The edge length of a chunk section in blocks. */
export const SECTION_SIZE = 16;

/** The number of blocks in a chunk section. */
export const SECTION_VOLUME = SECTION_SIZE * SECTION_SIZE * SECTION_SIZE;

/** The highest level either light layer can hold. */
export const MAX_LIGHT_LEVEL = 15;

const BYTE_LENGTH = SECTION_VOLUME / 2;

const indexOf = (x: number, y: number, z: number): number => {
    if (x < 0 || x >= SECTION_SIZE || y < 0 || y >= SECTION_SIZE || z < 0 || z >= SECTION_SIZE) {
        throw new LightingErrors.LightOutsideSection({ x, z, y });
    }

    return (x << 8) | (z << 4) | y;
};

/** How many of a section's packed levels are above 0, counted eight levels at a time. */
const countLit = (levels: Uint8Array): number => {
    const words = new Uint32Array(levels.buffer, levels.byteOffset, levels.byteLength / 4);
    let lit = 0;
    for (let at = 0; at < words.length; at++) {
        const word = words[at]!;
        // The lowest bit of each level's four says whether any of them is set, and the product adds
        // the eight of them up in the highest four bits.
        const set = (word | (word >>> 1) | (word >>> 2) | (word >>> 3)) & 0x11111111;
        lit += Math.imul(set, 0x11111111) >>> 28;
    }
    return lit;
};

/**
 * One light layer of one chunk section, 16 by 16 by 16 levels of 0 to 15 packed two per byte.
 *
 * The 4096 levels take 2048 bytes, so a world with both layers resident costs 4 KiB per section
 * rather than the 8 KiB a plain `Uint8Array` pair would. Cells are addressed in the same order the
 * server's block storage uses, `x` major then `z` then `y`, so a section walk touches both arrays
 * in step.
 *
 * Levels are server-internal. See the package README: the Bedrock client renders light it computes
 * itself and the protocol carries none.
 */
export class LightSection {
    private readonly levels = new Uint8Array(BYTE_LENGTH);
    private litBlocks = 0;

    /** The size of the packed backing store in bytes, 2048 for the 4096 cells. */
    public get byteLength(): number {
        return this.levels.byteLength;
    }

    /**
     * The light level at a position inside the section.
     * @param {number} x - Section-local x, 0 to 15.
     * @param {number} y - Section-local y, 0 to 15.
     * @param {number} z - Section-local z, 0 to 15.
     * @returns {number} The level, 0 to 15.
     * @throws {RangeError} When a coordinate falls outside the section.
     */
    public get(x: number, y: number, z: number): number {
        const index = indexOf(x, y, z);
        const byte = this.levels[index >> 1]!;

        return (index & 1) === 0 ? byte & 0xf : byte >> 4;
    }

    /**
     * The light level at a cell index, with no bounds check, for a caller that walks every cell.
     * @param {number} index - `(x << 8) | (z << 4) | y`, 0 to 4095.
     * @returns {number} The level, 0 to 15.
     */
    public getAtIndex(index: number): number {
        const byte = this.levels[index >> 1]!;

        return (index & 1) === 0 ? byte & 0xf : byte >> 4;
    }

    /**
     * The directions in which the cell beside one may be darker than a level: a bit each, from the
     * lowest west, east, north, south, down and up. A cell beside one in another section counts as
     * darker, since only its own section knows it.
     * @param {number} index - The cell, as {@link LightSection.getAtIndex} counts it.
     * @param {number} level - The level to compare with, 0 to 15.
     */
    public darkerAround(index: number, level: number): number {
        const { levels } = this;
        const byte = index >> 1;
        // Four of the neighbors stand in the same half of their byte, the ones below and above in the other.
        const half = (index & 1) << 2;
        const otherHalf = 4 - half;
        let darker = 0;
        if ((index & 0xf00) === 0x000 || ((levels[byte - 0x80]! >> half) & 0xf) < level) darker |= 1;
        if ((index & 0xf00) === 0xf00 || ((levels[byte + 0x80]! >> half) & 0xf) < level) darker |= 2;
        if ((index & 0x0f0) === 0x000 || ((levels[byte - 0x08]! >> half) & 0xf) < level) darker |= 4;
        if ((index & 0x0f0) === 0x0f0 || ((levels[byte + 0x08]! >> half) & 0xf) < level) darker |= 8;
        if ((index & 0x00f) === 0x000 || ((levels[(index - 1) >> 1]! >> otherHalf) & 0xf) < level) darker |= 16;
        if ((index & 0x00f) === 0x00f || ((levels[(index + 1) >> 1]! >> otherHalf) & 0xf) < level) darker |= 32;
        return darker;
    }

    /**
     * A section holding levels another section exported with {@link LightSection.toBytes}, as a
     * generation worker hands a chunk's first light to the server thread.
     * @param bytes - The packed levels, two cells per byte; copied.
     * @throws {RangeError} When the buffer is not one section's levels.
     */
    public static fromBytes(bytes: Uint8Array): LightSection {
        if (bytes.byteLength !== BYTE_LENGTH) {
            throw new LightingErrors.InvalidSectionLight({ byteLength: bytes.byteLength, expected: BYTE_LENGTH });
        }
        const section = new LightSection();
        section.levels.set(bytes);
        section.litBlocks = countLit(section.levels);
        return section;
    }

    /** A copy of the packed levels, two cells per byte, which {@link LightSection.fromBytes} reads back. */
    public toBytes(): Uint8Array<ArrayBuffer> {
        return this.levels.slice();
    }

    /** Whether every cell is dark, for border passes that need only re-seed lit sections. */
    public isEmpty(): boolean {
        return this.litBlocks === 0;
    }

    /**
     * Writes the light level at a position inside the section.
     * @param {number} x - Section-local x, 0 to 15.
     * @param {number} y - Section-local y, 0 to 15.
     * @param {number} z - Section-local z, 0 to 15.
     * @param {number} level - The level to store, 0 to 15.
     * @throws {RangeError} When a coordinate falls outside the section or the level is not 0 to 15.
     */
    public set(x: number, y: number, z: number, level: number): void {
        if (level < 0 || level > MAX_LIGHT_LEVEL || !Number.isInteger(level)) {
            throw new LightingErrors.InvalidLightLevel({ level, maxLightLevel: MAX_LIGHT_LEVEL });
        }

        const index = indexOf(x, y, z);
        const byteIndex = index >> 1;
        const byte = this.levels[byteIndex]!;
        const previous = (index & 1) === 0 ? byte & 0xf : byte >> 4;

        if (previous === 0 && level > 0) this.litBlocks++;
        else if (previous > 0 && level === 0) this.litBlocks--;

        this.levels[byteIndex] = (index & 1) === 0 ? (byte & 0xf0) | level : (byte & 0x0f) | (level << 4);
    }
}
