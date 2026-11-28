import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { afterAll, describe, expect, it, vi } from 'vitest';

import { cfb8Fallback, createCfb8 } from './cfb8';

/** Feeds `data` through `update` in pieces of the given sizes, then the rest. */
const inPieces = (update: (data: Buffer) => Buffer, data: Buffer, sizes: readonly number[]): Buffer => {
    const out: Buffer[] = [];
    let at = 0;
    for (const size of sizes) {
        out.push(update(data.subarray(at, at + size)));
        at += size;
    }
    out.push(update(data.subarray(at)));
    return Buffer.concat(out);
};

describe('cfb8Fallback', () => {
    const key = randomBytes(16);
    const data = randomBytes(1000);
    // Node has CFB8 itself, so it says what the fallback must produce.
    const native = createCipheriv('aes-128-cfb8', key, key).update(data);

    it('encrypts as AES-128-CFB8 does, however the stream is split', () => {
        const cipher = cfb8Fallback('encrypt', key, key);

        expect(inPieces((piece) => cipher.update(piece), data, [1, 0, 15, 17, 300])).toStrictEqual(native);
    });

    it('encrypts as AES-128-CFB8 does under a key and register of their own', () => {
        // The FIPS-197 example key, with a separate register, so neither stands in for the other.
        const fipsKey = Buffer.from('000102030405060708090a0b0c0d0e0f', 'hex');
        const iv = randomBytes(16);

        expect(cfb8Fallback('encrypt', fipsKey, iv).update(data)).toStrictEqual(
            createCipheriv('aes-128-cfb8', fipsKey, iv).update(data)
        );
    });

    it('decrypts what AES-128-CFB8 encrypted, however the stream is split', () => {
        const cipher = cfb8Fallback('decrypt', key, key);

        expect(inPieces((piece) => cipher.update(piece), native, [3, 16, 0, 200])).toStrictEqual(data);
        expect(createDecipheriv('aes-128-cfb8', key, key).update(native)).toStrictEqual(data);
    });
});

describe('cfb8Fallback against the runtime cipher', () => {
    const key = randomBytes(16);
    const data = randomBytes(1000);
    // Every cipher `createCipheriv` makes shares this `update`, the ECB the fallback uses among them.
    const update = vi.spyOn(Object.getPrototypeOf(createCipheriv('aes-128-ecb', key, null)), 'update');

    afterAll(() => update.mockRestore());

    it('encrypts without calling the runtime cipher for each byte', () => {
        const cipher = cfb8Fallback('encrypt', key, key);
        update.mockClear();

        cipher.update(data);

        expect(update).not.toHaveBeenCalled();
    });

    it('decrypts with one runtime cipher call per piece, however long', () => {
        const cipher = cfb8Fallback('decrypt', key, key);
        update.mockClear();

        cipher.update(data);

        expect(update).toHaveBeenCalledOnce();
    });
});

describe('createCfb8', () => {
    it('makes a pair that round-trips a stream', () => {
        const secret = randomBytes(16);
        const data = randomBytes(64);

        expect(
            createCfb8('decrypt', secret, secret).update(createCfb8('encrypt', secret, secret).update(data))
        ).toStrictEqual(data);
    });
});
