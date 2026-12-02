import type { MetricDefinition } from '../../../../server-benchmark/src/summary.mts';

/** How one server's median stands against JSPrismarine's on a figure. */
export interface MedianComparison {
    /** Theirs over ours, or null when either is zero and no factor can be stated. */
    readonly ratio: number | null;
    /** Null for a figure that only checks the servers did the same work. */
    readonly verdict: 'same' | 'ahead' | 'behind' | null;
    readonly ours: number;
    readonly theirs: number;
}

/** How close two medians may be, as a share, to count as even. */
export const EVEN_WITHIN = 0.05;

/**
 * Compares another server's median with JSPrismarine's. Within {@link EVEN_WITHIN} counts as even. A
 * zero on either side has no ratio but still says who did better, and two zeros are even.
 *
 * @param ours - JSPrismarine's median.
 * @param theirs - The other server's median.
 * @param better - Which way the figure favors, from its metric definition.
 */
export function compareMedians(ours: number, theirs: number, better: MetricDefinition['better']): MedianComparison {
    const ratio = ours === 0 || theirs === 0 ? null : theirs / ours;
    const same = ratio === null ? ours === theirs : Math.abs(ratio - 1) < EVEN_WITHIN;
    const ahead = better === 'higher' ? ours > theirs : ours < theirs;
    const verdict = same ? 'same' : better === 'neither' ? null : ahead ? 'ahead' : 'behind';
    return { ratio, verdict, ours, theirs };
}
