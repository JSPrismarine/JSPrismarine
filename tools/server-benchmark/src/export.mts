/**
 * The benchmark's figures as flat rows, one per scenario, server and metric, and those rows as CSV.
 *
 * The docs build writes every row to `/benchmarks.csv` and `/benchmarks.json`, and the benchmark
 * page exports the rows in view from the same code, so the downloads and the page never disagree.
 * It reads nothing from disk, so it runs in the browser too.
 */
import { METRICS } from './summary.mts';

import type { BenchmarkResults, ScenarioId, ServerId, Transport } from './results.mts';
import type { MetricDefinition, MetricId, ResultsSummary } from './summary.mts';

/** One server's figure for one metric in one scenario, across the rounds. */
export interface ExportRow {
    readonly scenario: ScenarioId;
    readonly server: ServerId;
    readonly serverName: string;
    readonly transport: Transport | null;
    readonly version: string;
    readonly metric: MetricId;
    readonly kind: MetricDefinition['kind'];
    readonly better: MetricDefinition['better'];
    readonly unit: string;
    readonly median: number | null;
    readonly min: number | null;
    readonly max: number | null;
    /** Runs that gave a value. */
    readonly rounds: number;
    /** Every run's value, in round order. */
    readonly values: readonly number[];
}

/**
 * A figure to six significant digits. The ratios behind most figures run to sixteen, which no
 * reader needs and which a model would read as so many tokens.
 */
const significant = (value: number): number => Number(value.toPrecision(6));
const rounded = (value: number | null): number | null => (value === null ? null : significant(value));

/** Every metric of every server in every scenario the summary has, in the summary's order. */
export const exportRows = (results: BenchmarkResults, summary: ResultsSummary): ExportRow[] =>
    summary.cells.flatMap((cell) => {
        const described = results.servers[cell.server];
        return METRICS.map((metric): ExportRow => {
            const figures = cell.metrics[metric.id];
            return {
                scenario: cell.scenario,
                server: cell.server,
                serverName: described?.name ?? cell.server,
                transport: described?.transport ?? null,
                version: described?.version ?? '',
                metric: metric.id,
                kind: metric.kind,
                better: metric.better,
                unit: metric.unit,
                median: rounded(figures.median),
                min: rounded(figures.min),
                max: rounded(figures.max),
                rounds: figures.n,
                values: figures.values.map(significant)
            };
        });
    });

/** The CSV columns, in order, as the header row names them. */
export const CSV_COLUMNS = [
    'scenario',
    'server',
    'server_name',
    'transport',
    'version',
    'metric',
    'kind',
    'better',
    'unit',
    'median',
    'min',
    'max',
    'rounds',
    'values'
] as const;

/** A field quoted as RFC 4180 asks when it holds a comma, a quote or a line break. */
const field = (value: string | number | null): string => {
    if (value === null) return '';
    const text = String(value);
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/**
 * Rows as CSV with a header line, CRLF line ends as RFC 4180 gives them. A figure no run gave is an
 * empty field, and a row's round values are joined with semicolons in one field.
 */
export const toCsv = (rows: readonly ExportRow[]): string =>
    [
        CSV_COLUMNS.join(','),
        ...rows.map((row) =>
            [
                row.scenario,
                row.server,
                row.serverName,
                row.transport,
                row.version,
                row.metric,
                row.kind,
                row.better,
                row.unit,
                row.median,
                row.min,
                row.max,
                row.rounds,
                row.values.join(';')
            ]
                .map(field)
                .join(',')
        )
    ]
        .join('\r\n')
        .concat('\r\n');
