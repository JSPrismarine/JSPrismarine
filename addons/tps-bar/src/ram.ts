/**
 * What the RAM bar shows of the server's JavaScript heap, as Purpur's RAM bar shows the Java heap
 * ([Purpur Bars](https://github.com/SerlithNetwork/PurpurBars), MIT). Nothing here imports a
 * module at run time, so the docs build reads the thresholds from this file too.
 */
import type { BossBarOptions, performance } from '@jsprismarine/server';

import { LABEL, LEVEL_BAR, LEVEL_TEXT } from './bar.ts';

/** The share of the heap limit in use below which the bar is green, and below which it is yellow. */
export const RAM_BAR_LEVELS = [0.5, 0.75];
/** The share of the heap limit in use below which the numbers are green, and below which they are gold. */
export const RAM_TEXT_LEVELS = [0.6, 0.85];

/** The unit letter of each power of 1024, from bytes up. */
const UNITS = ['B', 'K', 'M', 'G', 'T', 'P', 'E'] as const;

/**
 * Bytes as Purpur writes them: whole bytes, kibibytes and mebibytes without a fraction, and
 * gibibytes and up to one decimal place, such as `512M` or `3.9G`.
 * @param bytes - A count of bytes.
 * @returns The count with its unit letter.
 */
export const formatBytes = (bytes: number): string => {
    if (bytes < 1024) return `${Math.floor(bytes)}B`;
    const power = Math.min(Math.floor(Math.log2(bytes) / 10), UNITS.length - 1);
    const scaled = bytes / 1024 ** power;
    return power > 2 ? `${scaled.toFixed(1)}${UNITS[power]}` : `${Math.floor(scaled)}${UNITS[power]}`;
};

/** How many of the thresholds a share reaches, so 0 is the best level and 2 the worst. */
const levelOf = (levels: readonly number[], share: number): number => levels.filter((below) => share >= below).length;

/**
 * The boss bar options for the heap: what it holds out of the most it may grow to. The bar fills
 * with the share in use.
 * @param performance - `performance` from `@jsprismarine/server`, on a server that reports the heap.
 * @returns The text, progress and color to show.
 */
export const ramBarOptions = ({
    heapUsedBytes: used,
    heapLimitBytes: limit
}: Pick<typeof performance, 'heapUsedBytes' | 'heapLimitBytes'>): Required<BossBarOptions> => {
    const share = limit > 0 ? Math.min(Math.max(used / limit, 0), 1) : 0;
    const number = LEVEL_TEXT[levelOf(RAM_TEXT_LEVELS, share)];
    return {
        text:
            `${LABEL}RAM: ${number}${formatBytes(used)}${LABEL}/${number}${formatBytes(limit)} ` +
            `${LABEL}(${Math.floor(share * 100)}%)`,
        progress: share,
        color: LEVEL_BAR[levelOf(RAM_BAR_LEVELS, share)]
    };
};
