import { describe, expect, it } from 'vitest';

import { readBenchmarkPage } from '../../benchmarks.data.mts';
import { FORMAT } from '../theme/benchmarkCopy.ts';
import { benchmarkHeadline } from './benchmarkHeadline.ts';

describe('benchmarkHeadline', () => {
    it("is JSPrismarine's memory with every player on in the flat world, as the page prints it", () => {
        const page = readBenchmarkPage();
        if (page === null) throw new Error('The repository holds no benchmark results to build the card from.');
        const flat = page.results.scenarios.find(({ id }) => id === 'flat')!;
        const memory = page.summary.cells.find(
            (cell) => cell.scenario === 'flat' && cell.server.startsWith('jsprismarine-')
        )!.metrics.idleRssMiB.median!;

        expect(benchmarkHeadline()).toEqual({
            value: FORMAT.idleRssMiB(memory),
            label: `memory with ${flat.bots} players`
        });
    });
});
