import { describe, expect, it } from 'vitest';

import { CSV_COLUMNS, exportRows, toCsv } from './export.mts';
import { RESULTS_SCHEMA } from './results.mts';
import { METRICS, summarize } from './summary.mts';

import type { BenchmarkResults, PhaseMeasurement, RunResult } from './results.mts';

const phase = (overrides: Partial<PhaseMeasurement> = {}): PhaseMeasurement => ({
    wallMs: 10_000,
    cpuMs: 1_000,
    columns: 100,
    columnPackets: 100,
    sections: 100,
    bytesReceived: 100_000,
    stepsTimedOut: 0,
    ...overrides
});

const run = (round: number, cpuMs: number): RunResult => ({
    server: 'jsprismarine-nethernet',
    scenario: 'flat',
    round,
    position: 0,
    ok: true,
    startedAt: '2026-12-02T00:00:00.000Z',
    load: { before: [0.5, 0.5, 0.5], after: [0.5, 0.5, 0.5] },
    startupMs: 2_000,
    startupCpuMs: 2_500,
    phases: { join: phase(), travel: phase({ cpuMs }), idle: phase() },
    peakRssBytes: 512 * 1024 * 1024,
    idleRssBytes: 256 * 1024 * 1024,
    processes: 1,
    bots: { requested: 10, joined: 10, grantedRadius: [10], disconnects: [] }
});

const results: BenchmarkResults = {
    schema: RESULTS_SCHEMA,
    startedAt: '2026-12-02T00:00:00.000Z',
    finishedAt: '2026-12-02T01:00:00.000Z',
    command: 'node tools/server-benchmark/src/run.mts',
    environment: {
        os: 'Ubuntu 26.04',
        kernel: '7.0.0',
        arch: 'x64',
        cpuModel: 'test',
        logicalCpus: 4,
        memoryBytes: 16 * 1024 ** 3,
        node: 'v26.13.1',
        ci: null
    },
    protocol: { version: 2225, minecraftVersion: '1.26.60' },
    servers: {
        'jsprismarine-nethernet': {
            name: 'JSPrismarine over NetherNet',
            transport: 'nethernet',
            version: '0.27.1-benchmark+8faa488',
            source: 'commit 8faa4889a438189f7ca1b5c79231cadf9d03ca34',
            command: 'prismarine --no-tui',
            settings: []
        }
    },
    scenarios: [
        {
            id: 'flat',
            worlds: {},
            bots: 10,
            viewDistance: 10,
            simulationDistance: 10,
            steps: 6,
            stepBlocks: 64,
            teleportY: -60,
            idleMs: 20_000,
            stepTimeoutMs: 60_000
        }
    ],
    quietLoadLimit: 1,
    harness: { cooldownMaxMs: 180_000, settleQuietMs: 3_000, memorySampleMs: 250 },
    rounds: [],
    runs: [run(0, 1_000), run(1, 2_000)]
};
describe('exportRows', () => {
    it('gives one row per metric for each server and scenario, with its unit and every round', () => {
        const rows = exportRows(results, summarize(results));

        expect(rows.map((row) => row.metric)).toEqual(METRICS.map((metric) => metric.id));
        const perSecond = rows.find((row) => row.metric === 'columnsPerCpuSecond')!;
        expect(perSecond).toMatchObject({
            scenario: 'flat',
            server: 'jsprismarine-nethernet',
            version: '0.27.1-benchmark+8faa488',
            unit: 'chunk columns per CPU second',
            rounds: 2,
            values: [100, 50]
        });
    });

    it('keeps six significant digits', () => {
        const thirds = { ...results, runs: [run(0, 3_000)] };
        const perSecond = exportRows(thirds, summarize(thirds)).find((row) => row.metric === 'columnsPerCpuSecond')!;
        expect(perSecond.median).toBe(33.3333);
        expect(perSecond.values).toEqual([33.3333]);
    });
});

describe('toCsv', () => {
    it('writes a header and one line per row, quoting fields with commas and leaving missing figures empty', () => {
        const rows = exportRows(results, summarize(results));
        const lines = toCsv(rows).trimEnd().split('\r\n');

        expect(lines[0]).toBe(CSV_COLUMNS.join(','));
        expect(lines).toHaveLength(rows.length + 1);
        const play = lines.find((line) => line.includes(',playCpuPercent,'));
        expect(play).toContain(',% of one core,,,,0,');
        expect(toCsv([{ ...rows[0]!, serverName: 'A, "B"' }])).toContain('"A, ""B"""');
    });
});
