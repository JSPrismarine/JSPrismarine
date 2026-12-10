import type { AllowListEntry } from '../allowlist.ts';
import { ALL_FAMILIES, FAMILIES, familyOf, isFamily, playsOnPreview } from '../families.ts';
import type { ParityMeasurement } from '../progress.ts';

/** One test as the Vitest JSON reporter records it. */
export interface ReportedTest {
    /** The describe titles enclosing the test, outermost first. The first one names the family. */
    ancestorTitles: string[];
    status: string;
    title: string;
    /** Optional reporter tags; data-level parity cases use an explicit sidecar instead. */
    tags?: string[];
    /** Source position supplied by Vitest's JSON reporter. */
    location?: { line: number; column?: number };
}

/** One test file in the Vitest JSON report. */
export interface ReportedFile {
    /** File path as reported by Vitest. */
    name: string;
    assertionResults: ReportedTest[];
    /** Why the file failed, which Vitest gives when it could not collect the file's tests. */
    message?: string;
}

/** The part of a `vitest run --reporter=json` report the dashboard reads. */
export interface VitestJsonReport {
    testResults: ReportedFile[];
}

/**
 * The files Vitest could not collect, with why: an error while the file loads reports no tests,
 * so its families would otherwise show only as rows with no tests.
 */
export const filesThatFailedToLoad = (report: VitestJsonReport): readonly { name: string; message: string }[] =>
    report.testResults.flatMap((file) =>
        file.assertionResults.length === 0 && file.message ? [{ name: file.name, message: file.message }] : []
    );

/** Returns declared dashboard rows that have no Vitest assertion under their family describe. */
export const familiesWithoutTests = (report: VitestJsonReport): readonly string[] => {
    const covered = new Set<string>();

    for (const file of report.testResults) {
        for (const test of file.assertionResults) {
            const title = familyOf(test.ancestorTitles[0] ?? '');
            if (title !== undefined && ALL_FAMILIES.some((family) => family === title)) covered.add(title);
        }
    }

    return ALL_FAMILIES.filter((family) => !covered.has(family));
};

/** What one family's row claims. */
export type FamilyStatus =
    /** Every test compared real data and passed. */
    | 'green'
    /** A comparison reported a gap nothing accounts for. */
    | 'red'
    /** Every test passed, but the allow list carries a defect this suite found and nobody fixed. */
    | 'defects'
    /** A comparison had no reference data to stand on, so nothing was compared. */
    | 'not measured'
    /** The family is declared but no test claims it yet. */
    | 'no tests';

/** The counts one dashboard row carries. */
export interface FamilyCounts {
    passed: number;
    failed: number;
    /** Tests skipped for want of reference data, which the dashboard does not count as a pass. */
    notMeasured: number;
    /** Edition or product constraints that make the difference intentional. */
    intentional: number;
    /** Known differences with an implementation path that has been postponed. */
    deferred: number;
    /** Allow-listed gaps the project records as unfixed defects. */
    defects: number;
}

/** The status a row's counts add up to. */
export const statusOf = (counts: FamilyCounts): FamilyStatus => {
    if (counts.failed > 0) return 'red';
    if (counts.notMeasured > 0) return 'not measured';
    if (counts.passed === 0) return 'no tests';
    if (counts.defects > 0) return 'defects';
    return 'green';
};

const emptyCounts = (): FamilyCounts => ({
    passed: 0,
    failed: 0,
    notMeasured: 0,
    intentional: 0,
    deferred: 0,
    defects: 0
});

/** What a run on the Java preview reported, for the dashboard's column for that release. */
export interface PreviewRun {
    /** The preview's release id, which heads its column. */
    readonly release: string;
    /** The preview run's Vitest JSON report. */
    readonly report: VitestJsonReport;
}

/**
 * Counts one report's tests per family into `row`, and the allow-list entries a run checks: the
 * default's rows, with the preview's own rows standing in for the default's on a preview run.
 */
const countRun = (
    report: VitestJsonReport,
    allowList: readonly AllowListEntry[],
    preview: boolean,
    row: (family: string) => FamilyCounts
): void => {
    for (const file of report.testResults) {
        for (const test of file.assertionResults) {
            const counts = row(familyOf(test.ancestorTitles[0] ?? '') ?? '(other)');
            if (test.status === 'passed') counts.passed += 1;
            else if (test.status === 'failed') counts.failed += 1;
            // Vitest reports a skipped test as `skipped` or `pending` depending on how it was
            // skipped; both mean the comparison never ran.
            else counts.notMeasured += 1;
        }
    }

    const previewIds = new Set(
        allowList.filter((entry) => entry.release === 'preview').map((entry) => `${entry.family} ${entry.id}`)
    );
    for (const entry of allowList) {
        if (entry.release === 'preview' ? !preview : preview && previewIds.has(`${entry.family} ${entry.id}`)) {
            continue;
        }
        const counts = row(entry.family);
        if (entry.kind === 'defect') counts.defects += 1;
        else if (entry.kind === 'deferred') counts.deferred += 1;
        else counts.intentional += 1;
    }
};

const entityDetailMeasurement = (measurement: ParityMeasurement): boolean =>
    measurement.family === FAMILIES.integrationEntityCoverage && measurement.name.startsWith('entity:');

const measurementRow = ({ family, name, value }: ParityMeasurement): string => `| ${family} | ${name} | ${value} |`;

/**
 * Renders the parity dashboard: one Markdown table with a row per family, counting passed,
 * failed and not-measured tests from the Vitest JSON report, and allow-listed gaps from the
 * allow list.
 *
 * Every declared family gets a row whether or not a test claimed it, so a family nobody wrote a
 * comparison for reads "no tests" instead of vanishing. A test whose top-level describe is not
 * a family id is filed under `(other)`.
 *
 * With a {@link PreviewRun}, a last column gives each family's status on the Java preview, from
 * that run's report and the allow list's preview rows; a family the preview does not play reads
 * `—` there. The counts stay the default release's.
 *
 * Pure: feed it a report and a list, get Markdown. The CI job pipes the result into the step
 * summary; the weekly job writes it to a file.
 */
export const renderDashboard = (
    report: VitestJsonReport,
    allowList: readonly AllowListEntry[],
    measurements: readonly ParityMeasurement[] = [],
    preview?: PreviewRun
): string => {
    const rows = new Map<string, FamilyCounts>();

    const row = (family: string): FamilyCounts => {
        const existing = rows.get(family);
        if (existing) return existing;
        const created = emptyCounts();
        rows.set(family, created);
        return created;
    };

    for (const family of ALL_FAMILIES) row(family);
    countRun(report, allowList, false, row);

    const previewRows = new Map<string, FamilyCounts>();
    if (preview !== undefined) {
        countRun(preview.report, allowList, true, (family) => {
            const existing = previewRows.get(family);
            if (existing) return existing;
            const created = emptyCounts();
            previewRows.set(family, created);
            return created;
        });
    }
    /** The preview column's cell: its status for a family both releases play, a dash otherwise. */
    const previewCell = (family: string): string => {
        if (preview === undefined) return '';
        if (!isFamily(family) || !playsOnPreview(family)) return ' — |';
        return ` ${statusOf(previewRows.get(family) ?? emptyCounts())} |`;
    };

    const families = [...rows.keys()].sort();
    const total = emptyCounts();
    for (const counts of rows.values()) {
        total.passed += counts.passed;
        total.failed += counts.failed;
        total.notMeasured += counts.notMeasured;
        total.intentional += counts.intentional;
        total.deferred += counts.deferred;
        total.defects += counts.defects;
    }

    const sortedMeasurements = measurements.toSorted((left, right) =>
        `${left.family}/${left.name}`.localeCompare(`${right.family}/${right.name}`, 'en')
    );
    const summaryMeasurements = sortedMeasurements.filter((measurement) => !entityDetailMeasurement(measurement));
    const entityMeasurements = sortedMeasurements.filter(entityDetailMeasurement);

    const lines = [
        '# Parity dashboard',
        '',
        `| Family | Status | Passed | Failed | Not measured | Intentional differences | Deferred | Known defects |${preview === undefined ? '' : ` Java ${preview.release} |`}`,
        `| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |${preview === undefined ? '' : ' --- |'}`,
        ...families.map((family) => {
            const counts = rows.get(family)!;
            return `| ${family} | ${statusOf(counts)} | ${counts.passed} | ${counts.failed} | ${counts.notMeasured} | ${counts.intentional} | ${counts.deferred} | ${counts.defects} |${previewCell(family)}`;
        }),
        `| **total** | ${statusOf(total)} | ${total.passed} | ${total.failed} | ${total.notMeasured} | ${total.intentional} | ${total.deferred} | ${total.defects} |${preview === undefined ? '' : ' |'}`,
        '',
        ...(preview === undefined
            ? []
            : [
                  `The counts are the default release's. The Java ${preview.release} column is the status of the`,
                  'same families on the preview, which the merge group and the nightly run play.',
                  ''
              ]),
        'A row is green only when every one of its tests compared real reference data and passed.',
        '`not measured` means a comparison found no reference data to stand on, so it compared',
        'nothing; the skipped test names what is missing. `defects` means the comparison passes',
        'only because the allow list records a gap as an unfixed defect.',
        '',
        '## Coverage measurements',
        '',
        '| Family | Measurement | Current |',
        '| --- | --- | ---: |',
        ...summaryMeasurements.map(measurementRow)
    ];

    if (entityMeasurements.length > 0) {
        lines.push(
            '',
            `<details><summary>Entity-level details (${entityMeasurements.length} measurements)</summary>`,
            '',
            '| Family | Measurement | Current |',
            '| --- | --- | ---: |',
            ...entityMeasurements.map(measurementRow),
            '',
            '</details>'
        );
    }

    lines.push('');

    return lines.join('\n');
};
