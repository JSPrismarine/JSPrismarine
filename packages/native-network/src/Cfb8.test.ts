import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { NativeNetworkErrors } from '@jsprismarine/errors/native-network';

import { Cfb8 } from './Cfb8';
import { nativeLibraryAvailable } from './testing/native.test.helper';

/** Feeds `data` through `update` in pieces of the given sizes, then the rest. */
const inPieces = (cipher: Cfb8, data: Buffer, sizes: readonly number[]): Buffer => {
    const out: Buffer[] = [];
    let at = 0;
    for (const size of sizes) {
        out.push(cipher.update(data.subarray(at, at + size)));
        at += size;
    }
    out.push(cipher.update(data.subarray(at)));
    return Buffer.concat(out);
};

/** A cipher the test needs, which a library that predates the cipher cannot make. */
const created = (direction: 'encrypt' | 'decrypt', key: Buffer, iv: Buffer): Cfb8 => {
    const cipher = Cfb8.create(direction, key, iv);
    if (cipher === undefined) throw new Error('the native library has no CFB8 cipher');
    return cipher;
};

describe.runIf(nativeLibraryAvailable())('Cfb8', () => {
    const key = randomBytes(16);
    const iv = randomBytes(16);
    const data = randomBytes(5000);
    // Node.js has CFB8 itself, so it says what the native cipher must produce.
    const expected = createCipheriv('aes-128-cfb8', key, iv).update(data);

    it('is available from the library built for this machine', () => {
        expect(Cfb8.available()).toBe(true);
    });

    it('encrypts as AES-128-CFB8 does, however the stream is split', () => {
        const cipher = created('encrypt', key, iv);

        expect(inPieces(cipher, data, [1, 0, 15, 17, 300])).toStrictEqual(expected);
        cipher.close();
    });

    it('decrypts what AES-128-CFB8 encrypted, however the stream is split', () => {
        const cipher = created('decrypt', key, iv);

        expect(inPieces(cipher, expected, [3, 16, 0, 2000])).toStrictEqual(data);
        expect(createDecipheriv('aes-128-cfb8', key, iv).update(expected)).toStrictEqual(data);
        cipher.close();
    });

    it('leaves the bytes it is given as they were', () => {
        const cipher = created('encrypt', key, iv);
        const input = Buffer.from(data);

        cipher.update(input);

        expect(input).toStrictEqual(data);
        cipher.close();
    });

    it('refuses a key that is not sixteen bytes', () => {
        expect(() => Cfb8.create('encrypt', randomBytes(15), iv)).toThrow(NativeNetworkErrors.Cfb8Failed);
    });

    it('refuses an update once closed, and closes twice without failing', () => {
        const cipher = created('encrypt', key, iv);
        cipher.close();
        cipher.close();

        expect(() => cipher.update(data)).toThrow(NativeNetworkErrors.Cfb8Failed);
    });
});
