import { readFileSync } from 'node:fs';
import path from 'node:path';

import { behaviorProgress } from '../../../../../packages/parity/src/dashboard/trackerProgress.ts';
import { loadProject } from '../../../project.mts';
import contributorList from '../../contributors.data.mts';
import { readBenchmarkPage } from '../../benchmarks.data.mts';
import { readTrackerIndex } from '../../parity.data.mts';
import { FORMAT } from '../theme/benchmarkCopy.ts';
import { megaMenus } from '../menus.mts';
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

/**
 * What the cards read from the repository: the project's facts, the error catalog, the parity score,
 * the contributor count and the staged pages.
 *
 * @param pages - Every page of the site, by source file, as VitePress lists them.
 */
export async function loadCardContext(srcDir: string, pages: readonly string[]): Promise<CardContext> {
    // The config bundler would follow this module's other loaders into the server's packages, which load
    // only under a TypeScript loader. Through a URL it cannot follow, Node loads the module as it is.
    const { errorCount, loadErrors }: typeof import('../../../code-data.mts') = await import(
        /* @vite-ignore */ new URL('../../../code-data.mts', import.meta.url).href
    );
    const errors = await loadErrors();
    const tracker = readTrackerIndex();
    // The same list the contributors page shows, which GitHub serves at build time.
    const { contributors } = await contributorList.load();
    return {
        project: loadProject(),
        menus: megaMenus,
        // A split domain's modules count too, under their page's path, such as `prismarine/world`.
        errorCounts: new Map(
            errors.flatMap((domain) => [
                [domain.domain, errorCount(domain)],
                ...domain.groups
                    .filter(({ module }) => module !== '')
                    .map(({ module, errors }): [string, number] => [`${domain.domain}/${module}`, errors.length])
            ])
        ),
        pages,
        // The parity page's headline: the gameplay systems count, or the behavior score for an
        // index staged before the count was written.
        parity: tracker ? (tracker.systems ?? behaviorProgress(tracker.families)) : undefined,
        benchmark: benchmarkHeadline(),
        contributors: contributors.length || undefined,
        source: (relativePath) => readFileSync(path.join(srcDir, relativePath), 'utf8')
    };
}
