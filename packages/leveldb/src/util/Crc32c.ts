/**
 * CRC-32C (Castagnoli), the checksum LevelDB puts on every log record and every table block.
 *
 * Reflected algorithm, polynomial 0x1edc6f41, which as a reversed constant is 0x82f63b78. This is
 * a different polynomial from the CRC-32 in zlib and gzip - using that one produces a database the
 * game opens and then reports as corrupt, one block at a time.
 */

const POLYNOMIAL = 0x82f63b78;

/**
 * Four tables of 256 entries, one after another. Entry `n` of the first is what byte `n` adds to a
 * checksum, and of each later one what it adds once one more byte has followed it, so four bytes
 * are folded in with four lookups that do not wait for each other.
 */
const TABLES = (() => {
    const tables = new Int32Array(4 * 256);
    for (let byte = 0; byte < 256; byte++) {
        let crc = byte;
        for (let bit = 0; bit < 8; bit++) {
            crc = crc & 1 ? (crc >>> 1) ^ POLYNOMIAL : crc >>> 1;
        }

        tables[byte] = crc;
    }

    for (let entry = 256; entry < tables.length; entry++) {
        const before = tables[entry - 256]!;
        tables[entry] = (before >>> 8) ^ tables[before & 0xff]!;
    }

    return tables;
})();

/** The running checksum, so a block's data and its compression byte can be covered in one value. */
export const crc32cUpdate = (data: Buffer, previous = 0): number => {
    const length = data.byteLength;
    const whole = length - (length % 4);
    let crc = ~previous;
    let at = 0;

    // `| 0` makes each table read an int32 once, where compiled code would check it at every use.
    for (; at < whole; at += 4) {
        crc ^= data[at]! | (data[at + 1]! << 8) | (data[at + 2]! << 16) | (data[at + 3]! << 24);
        crc =
            (TABLES[768 | (crc & 0xff)]! | 0) ^
            (TABLES[512 | ((crc >>> 8) & 0xff)]! | 0) ^
            (TABLES[256 | ((crc >>> 16) & 0xff)]! | 0) ^
            (TABLES[crc >>> 24]! | 0);
    }
    for (; at < length; at++) crc = (crc >>> 8) ^ (TABLES[(crc ^ data[at]!) & 0xff]! | 0);

    return ~crc >>> 0;
};

export const crc32c = (data: Buffer): number => crc32cUpdate(data);

/**
 * LevelDB never stores a raw CRC. It rotates and offsets it first, so that a checksum computed
 * over a buffer that itself contains a checksum cannot collide trivially.
 */
const MASK_DELTA = 0xa282ead8;

export const mask = (crc: number): number => (((crc >>> 15) | (crc << 17)) + MASK_DELTA) >>> 0;

export const unmask = (masked: number): number => {
    const rotated = (masked - MASK_DELTA) >>> 0;
    return ((rotated >>> 17) | (rotated << 15)) >>> 0;
};
