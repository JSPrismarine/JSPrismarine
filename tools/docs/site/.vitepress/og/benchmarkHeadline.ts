/**
 * The benchmark card's figure, apart from the rest of the card context: that module reads the
 * site's menus, which need the staged guide pages, and the docs check runs the tests beside the
 * staging, so a test of the figure must not wait on it.
 */
import { readBenchmarkPage } from '../../benchmarks.data.mts';
import { FORMAT } from '../theme/benchmarkCopy.ts';
import type { CardContext } from './cardContent.ts';

/**
 * The benchmark card's figure: JSPrismarine's memory with every player connected in the flat world.
 * Memory is counted, the same on any machine, so the card moves only when the code does; a CPU or
 * wall clock figure would move with whichever runner GitHub assigned.
 */
export function benchmarkHeadline(): CardContext['benchmark'] {
    const page = readBenchmarkPage();
    const scenario = page?.results.scenarios.find(({ id }) => id === 'flat');
    if (page === null || scenario === undefined) return undefined;
    const median = page.summary.cells.find(
        (cell) => cell.scenario === 'flat' && cell.server.startsWith('jsprismarine-')
    )?.metrics.idleRssMiB.median;
    if (median == null) return undefined;
    return { value: FORMAT.idleRssMiB(median), label: `memory with ${scenario.bots} players` };
}
