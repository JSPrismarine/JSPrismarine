import { describe, expect, it } from 'vitest';

import { METRICS } from '../server-benchmark/src/summary.mts';
import { benchmarkDataset, benchmarkJson } from './benchmarkFiles.mts';
import { pageUrl } from './sections.mts';
import { pageGraph, structuredSite } from './structuredData.mts';
import { readBenchmarkPage } from './site/benchmarks.data.mts';

describe('benchmarkJson', () => {
    const page = readBenchmarkPage();
    if (page === null) throw new Error('The repository holds no benchmark results to build the data from.');
    const json = benchmarkJson(page, { siteUrl: 'https://example.test/', repositoryUrl: 'https://example.test/repo' });

    it('explains every figure it has rows for, with the words the page uses and a unit', () => {
        expect(json.metrics.map(({ id }) => id)).toEqual(METRICS.map(({ id }) => id));
        for (const metric of json.metrics) {
            expect(metric.label).not.toBe('');
            expect(metric.explain).not.toBe('');
            expect(metric.unit).not.toBe('');
        }
        const described = new Set(json.metrics.map(({ id }) => id));
        expect(json.rows.every((row) => described.has(row.metric))).toBe(true);
    });

    it('gives a row for every figure of every server in every world the run measured', () => {
        expect(json.rows).toHaveLength(page.summary.cells.length * METRICS.length);
    });

    it('names the JSPrismarine build, its source file and where the CSV is', () => {
        expect(json.jsprismarine?.commit).toMatch(/^[0-9a-f]{40}$/);
        expect(json.source.url).toBe(`https://example.test/repo/blob/master/${page.file}`);
        expect(json.csv).toBe('https://example.test/benchmarks.csv');
    });
});

describe('benchmarkDataset', () => {
    const page = readBenchmarkPage();
    if (page === null) throw new Error('The repository holds no benchmark results to build the dataset from.');
    const siteUrl = 'https://example.test/';
    const dataset = benchmarkDataset(page, { siteUrl });

    it('offers the CSV and the JSON, and names every figure with its unit', () => {
        expect(dataset.distribution).toEqual([
            { '@type': 'DataDownload', encodingFormat: 'text/csv', contentUrl: 'https://example.test/benchmarks.csv' },
            {
                '@type': 'DataDownload',
                encodingFormat: 'application/json',
                contentUrl: 'https://example.test/benchmarks.json'
            }
        ]);
        expect(dataset.variableMeasured).toHaveLength(METRICS.length);
        expect(dataset.dateModified).toBe(page.results.startedAt);
    });

    it("joins the page's graph, which the page's node says it is about", () => {
        const site = structuredSite({
            siteUrl,
            site: { title: 'JSPrismarine', description: 'A server', lang: 'en-US', head: [], themeConfig: {} }
        });
        const url = pageUrl('benchmarks.md', siteUrl);
        const graph = pageGraph(
            {
                relativePath: 'benchmarks.md',
                url,
                title: 'Benchmarks',
                description: 'Figures',
                jsonLd: { main: { about: { '@id': '#dataset' } }, graph: [dataset] }
            },
            site
        );
        const node = graph?.find((entry) => entry['@type'] === 'Dataset');

        expect(node?.['@id']).toBe(`${url}#dataset`);
        expect(node?.creator).toEqual({ '@id': `${siteUrl}#organization` });
        expect(graph?.find((entry) => entry['@id'] === url)?.about).toEqual({ '@id': `${url}#dataset` });
    });
});
