/**
 * The icon a server list shows beside the server: a 64 by 64 PNG, which Java Edition's multiplayer
 * screen reads from the status response as a data URL. Bedrock's server list shows no icon for a
 * server, so only the Java transport sends it.
 */
import fs from 'node:fs';

import type { RgbaImage } from '@jsprismarine/java-packs/image';
import { decodePng, encodePng, isPng } from '@jsprismarine/java-packs/image';

/** The file in the server's data directory that holds its icon, named as a vanilla Java server names it. */
export const SERVER_ICON_FILE = 'server-icon.png';

/** The width and height of an icon in pixels. A Java client drops an icon of any other size. */
export const SERVER_ICON_SIZE = 64;

/**
 * The most bytes an icon may have. Its base64 shares the status response's 32,767 characters with
 * the MOTD, and a client hangs up on a longer one. Uncompressed RGBA pixels fit.
 */
export const SERVER_ICON_MAX_BYTES = 20_000;

/** What a Java client expects in front of the icon's base64. */
const DATA_URL_PREFIX = 'data:image/png;base64,';

/** Where a PNG's width and height start: after the signature and the `IHDR` chunk's length and type. */
const DIMENSIONS_OFFSET = 16;

/** An icon as a status response carries it, or why an image is not one, without its full stop. */
export type ServerIcon = { readonly url: string } | { readonly problem: string };

/**
 * Makes an icon of a PNG file's bytes.
 * @param png - The file's bytes.
 * @returns The icon, or a problem for bytes that are no PNG or a PNG of another size or too many bytes.
 */
export const serverIconOf = (png: Uint8Array): ServerIcon => {
    if (!isPng(png) || png.byteLength < DIMENSIONS_OFFSET + 8) return { problem: 'it is not a PNG' };
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    const width = view.getUint32(DIMENSIONS_OFFSET);
    const height = view.getUint32(DIMENSIONS_OFFSET + 4);
    if (width !== SERVER_ICON_SIZE || height !== SERVER_ICON_SIZE)
        return { problem: `it is ${width}x${height} pixels, not ${SERVER_ICON_SIZE}x${SERVER_ICON_SIZE}` };
    if (png.byteLength > SERVER_ICON_MAX_BYTES)
        return { problem: `it is ${png.byteLength} bytes, more than ${SERVER_ICON_MAX_BYTES}` };
    try {
        const image = decodePng(png);
        if (!image.ok) return { problem: `it cannot be read: ${image.reason}` };
    } catch (error) {
        // A damaged chunk, such as a header cut short, throws from the reads inside the decoder.
        return { problem: `it cannot be read: ${error instanceof Error ? error.message : String(error)}` };
    }
    return { url: `${DATA_URL_PREFIX}${Buffer.from(png).toString('base64')}` };
};

/**
 * Makes an icon of drawn pixels.
 * @param pixels - {@link SERVER_ICON_SIZE} rows of as many RGBA pixels, the top row first.
 */
export const serverIconOfPixels = (pixels: RgbaImage['pixels']): ServerIcon =>
    serverIconOf(encodePng({ width: SERVER_ICON_SIZE, height: SERVER_ICON_SIZE, pixels }));

/**
 * Reads the server's icon file.
 * @returns The icon, a problem for a file that is not one, or undefined when there is no file.
 */
export const readServerIcon = (file: string): ServerIcon | undefined => {
    let png: Buffer;
    try {
        png = fs.readFileSync(file);
    } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined;
        return { problem: error instanceof Error ? error.message : String(error) };
    }
    return serverIconOf(png);
};
