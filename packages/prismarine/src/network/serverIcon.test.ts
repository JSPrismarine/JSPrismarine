import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { decodePng, encodePng } from '@jsprismarine/java-packs/image';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    readServerIcon,
    SERVER_ICON_FILE,
    SERVER_ICON_MAX_BYTES,
    SERVER_ICON_SIZE,
    serverIconOf,
    serverIconOfPixels
} from './serverIcon';

const image = (size: number) => encodePng({ width: size, height: size, pixels: new Uint8Array(size * size * 4) });

describe('the server icon', () => {
    let folder: string;
    beforeEach(() => {
        folder = fs.mkdtempSync(path.join(tmpdir(), 'jsp-icon-'));
    });
    afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

    it('is the file as a data URL', () => {
        const file = path.join(folder, SERVER_ICON_FILE);
        const png = image(SERVER_ICON_SIZE);
        fs.writeFileSync(file, png);

        expect(readServerIcon(file)).toEqual({
            url: `data:image/png;base64,${Buffer.from(png).toString('base64')}`
        });
    });

    it('is none without a file', () => {
        expect(readServerIcon(path.join(folder, SERVER_ICON_FILE))).toBeUndefined();
    });

    it('says why an image is not an icon', () => {
        expect(serverIconOf(image(32))).toEqual({ problem: 'it is 32x32 pixels, not 64x64' });
        expect(serverIconOf(Buffer.from('GIF89a'))).toEqual({ problem: 'it is not a PNG' });
        const padded = new Uint8Array(SERVER_ICON_MAX_BYTES + 1);
        padded.set(image(64));
        expect(serverIconOf(padded)).toEqual({ problem: 'it is 20001 bytes, more than 20000' });
        // Cut off after the size, with no picture in it.
        expect(serverIconOf(image(64).subarray(0, 33))).toEqual({
            problem: expect.stringContaining('it cannot be read')
        });
        // A header chunk that says it holds 4 bytes, from which no height can be read.
        const short = Uint8Array.from(image(64));
        short[11] = 4;
        expect(serverIconOf(short)).toEqual({ problem: expect.stringContaining('it cannot be read') });
        // The signature alone has no size to read.
        expect(serverIconOf(image(64).subarray(0, 10))).toEqual({ problem: 'it is not a PNG' });
    });

    it('encodes drawn pixels', () => {
        // Another color in each pixel, so a swapped channel or a turned picture shows.
        const pixels = Uint8Array.from({ length: SERVER_ICON_SIZE * SERVER_ICON_SIZE * 4 }, (_, index) => {
            const pixel = index >> 2;
            return [pixel % SERVER_ICON_SIZE, Math.floor(pixel / SERVER_ICON_SIZE), 200, 255][index & 3]!;
        });
        const icon = serverIconOfPixels(pixels);
        const url = 'url' in icon ? icon.url : icon.problem;
        expect(url).toMatch(/^data:image\/png;base64,/);
        expect(decodePng(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'))).toEqual({
            ok: true,
            width: 64,
            height: 64,
            pixels
        });
    });
});
