/**
 * The benchmark page's figures as files the build publishes beside it: `/benchmarks.csv`, a row per
 * world, server and figure, and `/benchmarks.json`, the same rows with what each figure means, the
 * builds that ran and the history. A person can open them in a spreadsheet, and a model can read the
 * numbers without scraping the page. `/llms.txt` and the page's Markdown copy link both.
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';

import { exportRows, toCsv } from '../server-benchmark/src/export.mts';
import { SERVER_IDS, jspBuild } from '../server-benchmark/src/results.mts';
import { BASELINE, METRICS } from '../server-benchmark/src/summary.mts';
import type { BenchmarkPageData } from './site/benchmarks.data.mts';
import type { JsonObject } from './structuredData.mts';
import { BENCHMARK_FILES, GROUPS, METRIC_TEXT, SCENARIO_TITLE } from './site/.vitepress/theme/benchmarkCopy.ts';

/** Bumped when a field of `/benchmarks.json` changes meaning, so a reader can tell. */
export const BENCHMARK_JSON_SCHEMA = 1;

/** `/benchmarks.json`: the newest run's figures, the words that explain them, and the history. */
export function benchmarkJson(
    page: BenchmarkPageData,
    { siteUrl, repositoryUrl }: { siteUrl: string; repositoryUrl: string }
) {
    const { results, summary } = page;
    const jsp = results.servers[BASELINE.nethernet] ?? results.servers[BASELINE.raknet];
    return {
        schema: BENCHMARK_JSON_SCHEMA,
        page: new URL('benchmarks', siteUrl).href,
        csv: new URL(BENCHMARK_FILES.csv.slice(1), siteUrl).href,
        source: { file: page.file, url: `${repositoryUrl}/blob/master/${page.file}` },
        startedAt: results.startedAt,
        finishedAt: results.finishedAt,
        quiet: summary.quiet,
        rounds: summary.rounds,
        quietRounds: summary.quietRounds,
        jsprismarine: jsp === undefined ? null : jspBuild(jsp),
        protocol: results.protocol,
        machine: {
            cpuModel: results.environment.cpuModel,
            logicalCpus: results.environment.logicalCpus,
            memoryBytes: results.environment.memoryBytes,
            os: results.environment.os,
            arch: results.environment.arch,
            runUrl: results.environment.ci?.runUrl ?? null
        },
        servers: SERVER_IDS.flatMap((id) => {
            const described = results.servers[id];
            if (described === undefined) return [];
            const { name, transport, version, source } = described;
            return [{ id, name, transport, version, source }];
        }),
        scenarios: results.scenarios.map((scenario) => ({
            id: scenario.id,
            title: SCENARIO_TITLE[scenario.id],
            players: scenario.bots,
            viewDistance: scenario.viewDistance,
            travelSteps: scenario.steps,
            stepBlocks: scenario.stepBlocks,
            idleSeconds: scenario.idleMs / 1000,
            playSeconds: (scenario.playMs ?? 0) / 1000,
            worlds: scenario.worlds
        })),
        metrics: METRICS.map(({ id, kind, better, unit }) => {
            const { group, label, question, explain } = METRIC_TEXT[id];
            return { id, group: GROUPS[group].title, label, question, explain, kind, better, unit };
        }),
        rows: exportRows(results, summary),
        history: page.history
    };
}

/**
 * The page's figures as a schema.org `Dataset`, which the page's structured data adds beside its own
 * node, so dataset search finds the CSV and the JSON. Its dates come from the results files: the
 * newest run is the last change, and the history spans every run since the first.
 */
export function benchmarkDataset(page: BenchmarkPageData, { siteUrl }: { siteUrl: string }): JsonObject {
    const url = new URL('benchmarks', siteUrl).href;
    const file = (path: string) => new URL(path.slice(1), siteUrl).href;
    const first = page.history.runs[0]?.startedAt ?? page.results.startedAt;
    return {
        '@type': 'Dataset',
        '@id': '#dataset',
        name: 'JSPrismarine server benchmarks',
        description:
            'JSPrismarine, Pumpkin and Bedrock Dedicated Server measured one after another on the same machine with the same Bedrock bots: CPU, memory, chunks and bytes for each server in each world, from every benchmark run.',
        url,
        creator: { '@id': '/#organization' },
        dateModified: page.results.startedAt,
        temporalCoverage: `${first.slice(0, 10)}/${page.results.startedAt.slice(0, 10)}`,
        measurementTechnique:
            'Bot clients join each server in turn, travel, stand still and play while the harness reads CPU time and memory and counts what the bots receive.',
        variableMeasured: METRICS.map(({ id, unit }) => ({
            '@type': 'PropertyValue',
            name: METRIC_TEXT[id].label,
            description: METRIC_TEXT[id].explain,
            unitText: unit
        })),
        distribution: [
            { '@type': 'DataDownload', encodingFormat: 'text/csv', contentUrl: file(BENCHMARK_FILES.csv) },
            { '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: file(BENCHMARK_FILES.json) }
        ]
    };
}

/** Writes `/benchmarks.csv` and `/benchmarks.json` into the built site. */
export function writeBenchmarkFiles(
    page: BenchmarkPageData,
    options: { outDir: string; siteUrl: string; repositoryUrl: string }
) {
    const csv = toCsv(exportRows(page.results, page.summary));
    writeFileSync(path.join(options.outDir, BENCHMARK_FILES.csv.slice(1)), csv);
    const json = `${JSON.stringify(benchmarkJson(page, options), null, 2)}\n`;
    writeFileSync(path.join(options.outDir, BENCHMARK_FILES.json.slice(1)), json);
    return { csvBytes: Buffer.byteLength(csv), jsonBytes: Buffer.byteLength(json) };
}
