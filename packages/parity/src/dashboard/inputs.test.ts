import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { FAMILIES } from '../families.ts';
import type { DashboardInputs } from './inputs.ts';
import { mergeInputs, overlayInputs, parityPath, readInputs, writeInputs } from './inputs.ts';
import type { ReportedFile } from './render.ts';
import type { ReportedParityCase } from './tracker.ts';

const file = (name: string, family: string, status = 'passed'): ReportedFile => ({
    name,
    assertionResults: [{ ancestorTitles: [family], status, title: `checks ${family}` }]
});

const parityCase = (sourceFile: string, id: string): ReportedParityCase => ({
    family: FAMILIES.registryBlocks,
    id,
    title: id,
    status: 'passed',
    sourceFile
});

const BLOCKS = 'packages/parity/src/registry.blocks.test.ts';
const ITEMS = 'packages/parity/src/registry.items.test.ts';
const CLAIM = 'packages/parity/src/conformance.claim.test.ts';

describe('parityPath', () => {
    it("makes a reported path repository-relative, whatever the runner's directory was", () => {
        expect(parityPath('/home/runner/work/JSPrismarine/JSPrismarine/packages/parity/src/a.test.ts')).toBe(
            'packages/parity/src/a.test.ts'
        );
        expect(parityPath('C:\\work\\packages\\parity\\src\\a.test.ts')).toBe('packages/parity/src/a.test.ts');
        expect(parityPath(BLOCKS)).toBe(BLOCKS);
    });

    it('rejects a file outside the parity package', () => {
        expect(parityPath('/work/packages/prismarine/src/a.test.ts')).toBeUndefined();
    });
});

describe('readInputs and writeInputs', () => {
    let directory: string | undefined;
    afterEach(() => {
        if (directory !== undefined) rmSync(directory, { recursive: true, force: true });
        directory = undefined;
    });

    it('reads what a shard wrote, keeping only the parity package', () => {
        directory = mkdtempSync(join(tmpdir(), 'parity-inputs-'));
        mkdirSync(join(directory, 'cases'));
        writeFileSync(
            join(directory, 'report.json'),
            JSON.stringify({
                testResults: [
                    file(`/work/${BLOCKS}`, FAMILIES.registryBlocks),
                    file('/work/packages/prismarine/src/x.test.ts', 'other')
                ]
            })
        );
        writeFileSync(
            join(directory, 'progress.jsonl'),
            `${JSON.stringify({ family: FAMILIES.registryBlocks, name: 'blocks', value: 3 })}\n`
        );
        writeFileSync(
            join(directory, 'cases', 'registry.blocks-registry.blocks.test.ts.jsonl'),
            `${JSON.stringify(parityCase(`/work/${BLOCKS}`, 'minecraft:stone'))}\n`
        );

        const inputs = readInputs(directory);

        expect(inputs.report.testResults.map((entry) => entry.name)).toEqual([BLOCKS]);
        expect(inputs.measurements).toEqual([{ family: FAMILIES.registryBlocks, name: 'blocks', value: 3 }]);
        expect(inputs.cases).toEqual([parityCase(BLOCKS, 'minecraft:stone')]);
    });

    it("drops a base run's records of a family since renamed, and rejects them from a run", () => {
        const kept = mkdtempSync(join(tmpdir(), 'parity-inputs-'));
        directory = kept;
        mkdirSync(join(kept, 'cases'));
        // The record the docs job's base held after `datapack.26.3` became `datapack.default`.
        const renamed = { ...parityCase(BLOCKS, 'strict-load:26.3'), family: 'datapack.26.3' };
        writeFileSync(
            join(kept, 'cases', 'cases.jsonl'),
            [renamed, parityCase(BLOCKS, 'minecraft:stone')].map((entry) => `${JSON.stringify(entry)}\n`).join('')
        );
        writeFileSync(
            join(kept, 'progress.jsonl'),
            `${JSON.stringify({ family: 'datapack.26.3', name: 'files', value: 1 })}\n`
        );

        const base = readInputs(kept, { base: true });

        expect(base.cases).toEqual([parityCase(BLOCKS, 'minecraft:stone')]);
        expect(base.measurements).toEqual([]);
        expect(() => readInputs(kept)).toThrow(/Invalid parity/);
    });

    it('reads an empty directory as no inputs', () => {
        directory = mkdtempSync(join(tmpdir(), 'parity-inputs-'));
        expect(readInputs(directory)).toEqual({ report: { testResults: [] }, measurements: [], cases: [] });
    });

    it('reads back what it wrote, and nothing a run left in the directory before', () => {
        directory = mkdtempSync(join(tmpdir(), 'parity-inputs-'));
        const out = join(directory, 'out');
        mkdirSync(join(out, 'cases'), { recursive: true });
        writeFileSync(join(out, 'cases', 'stale.jsonl'), `${JSON.stringify(parityCase(ITEMS, 'minecraft:stick'))}\n`);
        const inputs: DashboardInputs = {
            report: { testResults: [file(BLOCKS, FAMILIES.registryBlocks)] },
            measurements: [{ family: FAMILIES.registryBlocks, name: 'blocks', value: 3 }],
            cases: [parityCase(BLOCKS, 'minecraft:stone')]
        };
        writeInputs(out, inputs);
        expect(readInputs(out)).toEqual(inputs);
    });
});

describe('mergeInputs', () => {
    it('concatenates the shards of one run, sorted by file', () => {
        const merged = mergeInputs([
            { report: { testResults: [file(ITEMS, FAMILIES.registryItems)] }, measurements: [], cases: [] },
            {
                report: { testResults: [file(BLOCKS, FAMILIES.registryBlocks)] },
                measurements: [{ family: FAMILIES.registryBlocks, name: 'blocks', value: 1 }],
                cases: [parityCase(BLOCKS, 'minecraft:stone')]
            }
        ]);
        expect(merged.report.testResults.map((entry) => entry.name)).toEqual([BLOCKS, ITEMS]);
        expect(merged.measurements).toHaveLength(1);
        expect(merged.cases).toHaveLength(1);
    });
});

describe('mergeInputs with a file two shards report', () => {
    it('keeps the shard that ran the file over one that skipped it as not measured, in either order', () => {
        const measured = file(BLOCKS, FAMILIES.registryBlocks, 'failed');
        const skipped = file(BLOCKS, FAMILIES.registryBlocks, 'skipped');
        const shard = (reported: ReportedFile): DashboardInputs => ({
            report: { testResults: [reported] },
            measurements: [],
            cases: []
        });

        expect(mergeInputs([shard(measured), shard(skipped)]).report.testResults).toEqual([measured]);
        expect(mergeInputs([shard(skipped), shard(measured)]).report.testResults).toEqual([measured]);
    });

    it('keeps the later of two reports that both ran the file', () => {
        const first = file(BLOCKS, FAMILIES.registryBlocks, 'failed');
        const second = file(BLOCKS, FAMILIES.registryBlocks, 'passed');

        expect(
            mergeInputs([
                { report: { testResults: [first] }, measurements: [], cases: [] },
                { report: { testResults: [second] }, measurements: [], cases: [] }
            ]).report.testResults
        ).toEqual([second]);
    });
});

describe('overlayInputs', () => {
    const base: DashboardInputs = {
        report: {
            testResults: [
                file(BLOCKS, FAMILIES.registryBlocks, 'failed'),
                file(ITEMS, FAMILIES.registryItems),
                file(CLAIM, FAMILIES.conformanceClaim)
            ]
        },
        measurements: [
            { family: FAMILIES.registryBlocks, name: 'blocks', value: 1 },
            { family: FAMILIES.registryItems, name: 'items', value: 5 }
        ],
        cases: [parityCase(BLOCKS, 'minecraft:stone'), parityCase(ITEMS, 'minecraft:stick')]
    };
    const everything = (): boolean => true;

    it("replaces a re-run file, its cases and its families' measurements", () => {
        const update: DashboardInputs = {
            report: { testResults: [file(BLOCKS, FAMILIES.registryBlocks)] },
            measurements: [{ family: FAMILIES.registryBlocks, name: 'blocks', value: 2 }],
            cases: [parityCase(BLOCKS, 'minecraft:dirt')]
        };
        const result = overlayInputs(base, update, everything);

        expect(result.report.testResults.find((entry) => entry.name === BLOCKS)?.assertionResults[0]?.status).toBe(
            'passed'
        );
        expect(result.report.testResults.map((entry) => entry.name)).toEqual([CLAIM, BLOCKS, ITEMS]);
        expect(result.measurements).toEqual([
            { family: FAMILIES.registryItems, name: 'items', value: 5 },
            { family: FAMILIES.registryBlocks, name: 'blocks', value: 2 }
        ]);
        expect(result.cases.map((entry) => entry.id)).toEqual(['minecraft:stick', 'minecraft:dirt']);
    });

    it('keeps every file the run left out', () => {
        const result = overlayInputs(base, { report: { testResults: [] }, measurements: [], cases: [] }, everything);
        expect(result).toEqual({
            ...base,
            report: { testResults: [...base.report.testResults].sort((a, b) => a.name.localeCompare(b.name)) }
        });
    });

    it('drops a file that is gone from the checkout, cases and all', () => {
        const result = overlayInputs(
            base,
            { report: { testResults: [] }, measurements: [], cases: [] },
            (name) => name !== ITEMS
        );
        expect(result.report.testResults.map((entry) => entry.name)).toEqual([CLAIM, BLOCKS]);
        expect(result.cases.map((entry) => entry.id)).toEqual(['minecraft:stone']);
        // The deleted file was the only one claiming its family, so its measurement goes too.
        expect(result.measurements).toEqual([{ family: FAMILIES.registryBlocks, name: 'blocks', value: 1 }]);
    });

    it('adds a file the base never had', () => {
        const added = 'packages/parity/src/registry.sounds.test.ts';
        const result = overlayInputs(
            base,
            { report: { testResults: [file(added, FAMILIES.registryBlocks)] }, measurements: [], cases: [] },
            everything
        );
        expect(result.report.testResults.map((entry) => entry.name)).toContain(added);
    });
});
