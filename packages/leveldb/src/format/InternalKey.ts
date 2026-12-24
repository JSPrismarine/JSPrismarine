import { compareBytewise, compareRanges, findShortSuccessor, findShortestSeparator } from '../util/Comparator';
import { LeveldbErrors } from '@jsprismarine/errors/leveldb';

/**
 * What a key looks like once it is inside a table or a memtable: the user's key followed by an
 * 8 byte trailer packing the sequence number and the entry type.
 *
 * The ordering is the part that has to be exactly right. User keys ascend, but for one user key
 * the trailers *descend*, so the newest write sorts first and a lookup can stop at the first hit.
 * Reverse that and the game's own binary search inside a block silently lands on a stale value -
 * no error, just old terrain.
 */

export const ValueType = {
    Deletion: 0,
    Value: 1
} as const;

/** One of the values of {@link ValueType}. */
export type ValueType = (typeof ValueType)[keyof typeof ValueType];

/** The sequence number and type behind the user key, as one little endian 64 bit integer. */
const TRAILER_LENGTH = 8;

/** Sorts before every real entry for a user key, so a seek lands on that key's newest version. */
export const MAX_SEQUENCE = (1n << 56n) - 1n;

export interface ParsedInternalKey {
    userKey: Buffer;
    sequence: bigint;
    type: ValueType;
}

export const encodeInternalKey = (userKey: Buffer, sequence: bigint, type: ValueType): Buffer => {
    const encoded = Buffer.allocUnsafe(userKey.byteLength + 8);
    userKey.copy(encoded, 0);
    encoded.writeBigUInt64LE((BigInt.asUintN(56, sequence) << 8n) | BigInt(type), userKey.byteLength);
    return encoded;
};

export const parseInternalKey = (key: Buffer): ParsedInternalKey => {
    if (key.byteLength < 8) {
        throw new LeveldbErrors.InternalKeyTooShort({ byteLength: key.byteLength });
    }

    const trailer = key.readBigUInt64LE(key.byteLength - 8);
    const type = Number(trailer & 0xffn);

    if (type !== ValueType.Deletion && type !== ValueType.Value) {
        throw new LeveldbErrors.UnknownInternalKeyType({ type });
    }

    return { userKey: key.subarray(0, key.byteLength - 8), sequence: trailer >> 8n, type };
};

/** The user key an internal key was built from, without validating the trailer. */
export const extractUserKey = (key: Buffer): Buffer => key.subarray(0, key.byteLength - 8);

/** The order of an internal key's user key against another user key, without taking it out first. */
export const compareUserKey = (key: Buffer, userKey: Buffer): number =>
    compareRanges(key, 0, key.byteLength - TRAILER_LENGTH, userKey, 0, userKey.byteLength);

/**
 * The order of the internal keys that two byte ranges hold.
 * @throws {InternalKeyTooShort} When a range has no room for a trailer.
 */
export const compareInternalKeyRanges = (
    a: Buffer,
    aStart: number,
    aEnd: number,
    b: Buffer,
    bStart: number,
    bEnd: number
): number => {
    const shorter = Math.min(aEnd - aStart, bEnd - bStart);
    if (shorter < TRAILER_LENGTH) throw new LeveldbErrors.InternalKeyTooShort({ byteLength: shorter });

    const byUserKey = compareRanges(a, aStart, aEnd - TRAILER_LENGTH, b, bStart, bEnd - TRAILER_LENGTH);
    if (byUserKey !== 0) return byUserKey;

    // Descending, so the newest sequence for a user key comes first, and from the last byte, which
    // is the trailer's highest.
    for (let back = 1; back <= TRAILER_LENGTH; back++) {
        const difference = (b[bEnd - back]! | 0) - (a[aEnd - back]! | 0);
        if (difference !== 0) return difference;
    }
    return 0;
};

export const compareInternalKeys = (a: Buffer, b: Buffer): number =>
    compareInternalKeyRanges(a, 0, a.byteLength, b, 0, b.byteLength);

/** The key to seek with when looking up a user key: its newest possible version. */
export const lookupKey = (userKey: Buffer, sequence: bigint): Buffer =>
    encodeInternalKey(userKey, sequence, ValueType.Value);

/**
 * The key a point lookup seeks with: it sorts before every version of a user key, whatever their
 * sequences and types, so the seek lands on the newest. Every trailer bit is set, which spares a
 * lookup the BigInt arithmetic of {@link lookupKey}.
 */
export const newestKey = (userKey: Buffer): Buffer => {
    const encoded = Buffer.allocUnsafe(userKey.byteLength + TRAILER_LENGTH);
    userKey.copy(encoded, 0);
    encoded.fill(0xff, userKey.byteLength);
    return encoded;
};

/**
 * The separator and successor a table's index block uses, shortened over the *user key* and then
 * given a fresh trailer.
 *
 * Shortening the raw bytes instead would be silently wrong: the result's last eight bytes are no
 * longer a sequence and type, so comparing it as an internal key reads a garbage trailer. Point
 * lookups then land in the wrong block and report a key that is right there as missing, while a
 * full scan - which never compares index keys - keeps working.
 */
export const findShortestInternalSeparator = (start: Buffer, limit: Buffer): Buffer => {
    const startUser = extractUserKey(start);
    const shortened = findShortestSeparator(startUser, extractUserKey(limit));

    if (shortened.byteLength < startUser.byteLength) {
        // A shorter user key with the largest possible trailer still sorts before every real
        // entry for that key, which is what an index separator has to do.
        return encodeInternalKey(shortened, MAX_SEQUENCE, ValueType.Value);
    }

    return start;
};

export const findShortInternalSuccessor = (key: Buffer): Buffer => {
    const userKey = extractUserKey(key);
    const shortened = findShortSuccessor(userKey);

    if (shortened.byteLength < userKey.byteLength || compareBytewise(shortened, userKey) > 0) {
        return encodeInternalKey(shortened, MAX_SEQUENCE, ValueType.Value);
    }

    return key;
};
