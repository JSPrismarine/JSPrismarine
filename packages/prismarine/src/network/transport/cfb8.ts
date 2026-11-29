/**
 * AES in CFB8 mode, the stream cipher Java Edition encrypts a connection with once its login has
 * agreed on a secret.
 *
 * Node has CFB8 and is used as is. Bun has no `aes-128-cfb8`, so under Bun the native networking
 * library runs it, in the TLS library it links, with the CPU's AES instructions. AES in
 * JavaScript costs a few hundred operations for every byte a Java player is sent, which every
 * chunk paid, and Bun's AOT executable runs that loop no faster. The JavaScript CFB8 below stays
 * for a machine with no native build, and for a build published before the native cipher. No
 * maintained package offers CFB8: `jose` covers the JOSE algorithms only, and `@noble/ciphers`
 * and `node-forge` have CFB with whole-block segments alone. `aes-js`, which
 * `minecraft-protocol` falls back to, has had no release since 2018.
 */
import type { Cipheriv } from 'node:crypto';
import { createCipheriv, createDecipheriv } from 'node:crypto';

import { Cfb8 } from '@jsprismarine/native-network';

/** One direction of an encrypted stream: bytes in, the same number of bytes out, in order. */
export interface StreamCipher {
    update(data: Buffer): Buffer;
    /** Frees what the cipher holds outside the JavaScript heap, when it holds anything. */
    close?(): void;
}

/** CFB8 feeds back one byte at a time through a register one AES block wide. */
const BLOCK = 16;

/** Multiplies by x in GF(2^8) modulo AES's polynomial x^8 + x^4 + x^3 + x + 1. */
const xtime = (byte: number): number => ((byte << 1) ^ (byte & 0x80 ? 0x1b : 0)) & 0xff;

/** Rotates a byte left. */
const rotl8 = (byte: number, shift: number): number => ((byte << shift) | (byte >> (8 - shift))) & 0xff;

/**
 * AES's S-box and its four encryption round tables, derived from the field rather than typed in.
 * `TE0[x]` is the MixColumns column `(2s, s, s, 3s)` of `s = SBOX[x]`, big-endian; `TE1` to `TE3`
 * are it rotated a byte at a time, so a round is sixteen lookups and XORs.
 */
const { SBOX, TE0, TE1, TE2, TE3 } = (() => {
    const sbox = new Uint8Array(256);
    // Walk the field with generator 3 and its inverse 3^-1 together, so `q` is always 1/p.
    let p = 1;
    let q = 1;
    do {
        p = p ^ xtime(p);
        q ^= q << 1;
        q ^= q << 2;
        q ^= q << 4;
        q &= 0xff;
        if (q & 0x80) q ^= 0x09;
        sbox[p] = q ^ rotl8(q, 1) ^ rotl8(q, 2) ^ rotl8(q, 3) ^ rotl8(q, 4) ^ 0x63;
    } while (p !== 1);
    // Zero has no inverse; the affine transform alone maps it to 0x63.
    sbox[0] = 0x63;

    const te = [new Int32Array(256), new Int32Array(256), new Int32Array(256), new Int32Array(256)] as const;
    for (let x = 0; x < 256; x++) {
        const s = sbox[x]!;
        const s2 = xtime(s);
        let word = (s2 << 24) | (s << 16) | (s << 8) | (s2 ^ s);
        for (const table of te) {
            table[x] = word;
            word = (word >>> 8) | (word << 24);
        }
    }
    return { SBOX: sbox, TE0: te[0], TE1: te[1], TE2: te[2], TE3: te[3] };
})();

/**
 * AES-128's round keys: forty-four big-endian words, four for each of the eleven rounds.
 * @param key - The sixteen-byte key.
 * @returns The expanded key.
 */
const expandKey = (key: Uint8Array): Int32Array => {
    const words = new Int32Array(44);
    for (let i = 0; i < 4; i++)
        words[i] = (key[4 * i]! << 24) | (key[4 * i + 1]! << 16) | (key[4 * i + 2]! << 8) | key[4 * i + 3]!;
    let rcon = 1;
    for (let i = 4; i < 44; i++) {
        let word = words[i - 1]!;
        if (i % 4 === 0) {
            // RotWord, SubWord, then the round constant on the top byte.
            word =
                ((SBOX[(word >>> 16) & 0xff]! ^ rcon) << 24) |
                (SBOX[(word >>> 8) & 0xff]! << 16) |
                (SBOX[word & 0xff]! << 8) |
                SBOX[word >>> 24]!;
            rcon = xtime(rcon);
        }
        words[i] = words[i - 4]! ^ word;
    }
    return words;
};

/**
 * The first byte of AES-128's encryption of the block `s0..s3`, which is all CFB8 uses. The last
 * round has no MixColumns, so its first byte needs only the S-box of the first column's top byte.
 * @param keys - The round keys from {@link expandKey}.
 * @param s0 - The block's first big-endian word.
 * @param s1 - Its second.
 * @param s2 - Its third.
 * @param s3 - Its fourth.
 * @returns The keystream byte.
 */
const firstEncryptedByte = (keys: Int32Array, s0: number, s1: number, s2: number, s3: number): number => {
    s0 ^= keys[0]!;
    s1 ^= keys[1]!;
    s2 ^= keys[2]!;
    s3 ^= keys[3]!;
    for (let k = 4; k < 40; k += 4) {
        const t0 = TE0[s0 >>> 24]! ^ TE1[(s1 >>> 16) & 0xff]! ^ TE2[(s2 >>> 8) & 0xff]! ^ TE3[s3 & 0xff]! ^ keys[k]!;
        const t1 =
            TE0[s1 >>> 24]! ^ TE1[(s2 >>> 16) & 0xff]! ^ TE2[(s3 >>> 8) & 0xff]! ^ TE3[s0 & 0xff]! ^ keys[k + 1]!;
        const t2 =
            TE0[s2 >>> 24]! ^ TE1[(s3 >>> 16) & 0xff]! ^ TE2[(s0 >>> 8) & 0xff]! ^ TE3[s1 & 0xff]! ^ keys[k + 2]!;
        const t3 =
            TE0[s3 >>> 24]! ^ TE1[(s0 >>> 16) & 0xff]! ^ TE2[(s1 >>> 8) & 0xff]! ^ TE3[s2 & 0xff]! ^ keys[k + 3]!;
        s0 = t0;
        s1 = t1;
        s2 = t2;
        s3 = t3;
    }
    return SBOX[s0 >>> 24]! ^ (keys[40]! >>> 24);
};

/**
 * CFB8 for a runtime without `aes-128-cfb8`, such as Bun. Each output byte is the input byte XORed
 * with the first byte of the AES encryption of the register, which then shifts in the ciphertext
 * byte.
 *
 * Decryption knows every ciphertext byte up front, so it hands the runtime's AES-ECB one register
 * per byte in a single call. Encryption learns each ciphertext byte only as it makes it, so it needs
 * one AES block per byte, one after another. It runs AES here instead of calling the runtime's ECB
 * for each byte: that call, and the buffer it returns, cost more than the block itself, and every
 * chunk the server sends paid it per byte, which slowed a Bun server with Java players on it.
 * @param direction - Which way the stream goes.
 * @param key - The AES-128 key.
 * @param iv - The sixteen-byte initial register.
 * @returns The cipher.
 */
export const cfb8Fallback = (direction: 'encrypt' | 'decrypt', key: Buffer, iv: Buffer): StreamCipher => {
    if (direction === 'decrypt') {
        const ecb: Cipheriv = createCipheriv('aes-128-ecb', key, null);
        ecb.setAutoPadding(false);
        let register = Buffer.from(iv);
        return {
            update: (data) => {
                const history = Buffer.concat([register, data]);
                const registers = Buffer.allocUnsafe(data.byteLength * BLOCK);
                for (let i = 0; i < data.byteLength; i++) history.copy(registers, i * BLOCK, i, i + BLOCK);
                const keystream = ecb.update(registers);
                const out = Buffer.allocUnsafe(data.byteLength);
                for (let i = 0; i < data.byteLength; i++) out[i] = data[i]! ^ keystream[i * BLOCK]!;
                register = history.subarray(history.byteLength - BLOCK);
                return out;
            }
        };
    }
    const keys = expandKey(key);
    // The register as four big-endian words, shifted a byte left for each byte encrypted.
    let r0 = iv.readInt32BE(0);
    let r1 = iv.readInt32BE(4);
    let r2 = iv.readInt32BE(8);
    let r3 = iv.readInt32BE(12);
    return {
        update: (data) => {
            const out = Buffer.allocUnsafe(data.byteLength);
            for (let i = 0; i < data.byteLength; i++) {
                const byte = (data[i]! ^ firstEncryptedByte(keys, r0, r1, r2, r3)) & 0xff;
                out[i] = byte;
                r0 = (r0 << 8) | (r1 >>> 24);
                r1 = (r1 << 8) | (r2 >>> 24);
                r2 = (r2 << 8) | (r3 >>> 24);
                r3 = (r3 << 8) | byte;
            }
            return out;
        }
    };
};

/**
 * AES-128 in CFB8 mode for a runtime that has none, such as Bun: the native library's when a
 * build of it for this machine has the cipher, else {@link cfb8Fallback}.
 * @param direction - Which way the stream goes.
 * @param key - The AES-128 key.
 * @param iv - The sixteen-byte initial register.
 * @returns The cipher.
 */
export const cfb8WithoutRuntime = (direction: 'encrypt' | 'decrypt', key: Buffer, iv: Buffer): StreamCipher =>
    Cfb8.create(direction, key, iv) ?? cfb8Fallback(direction, key, iv);

/**
 * AES-128 in CFB8 mode: the runtime's own when it has one, as Node does, else
 * {@link cfb8WithoutRuntime}.
 * @param direction - Which way the stream goes.
 * @param key - The AES-128 key.
 * @param iv - The sixteen-byte initial register.
 * @returns The cipher.
 */
export const createCfb8 = (direction: 'encrypt' | 'decrypt', key: Buffer, iv: Buffer): StreamCipher => {
    try {
        return direction === 'encrypt'
            ? createCipheriv('aes-128-cfb8', key, iv)
            : createDecipheriv('aes-128-cfb8', key, iv);
    } catch {
        // Bun has no CFB8 and throws "Unknown cipher".
        return cfb8WithoutRuntime(direction, key, iv);
    }
};
