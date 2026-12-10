import { describe, expect, it } from 'vitest';

import type { AllowListEntry } from '../allowlist.ts';
import { ALL_FAMILIES, FAMILIES } from '../families.ts';
import type { ParityMeasurement } from '../progress.ts';
import type { VitestJsonReport } from './render.ts';
import { familiesWithoutTests, filesThatFailedToLoad, renderDashboard, statusOf } from './render.ts';

const fixtureReport: VitestJsonReport = {
    testResults: [
        {
            name: 'packages/parity/src/registry.blocks.test.ts',
            assertionResults: [
                { ancestorTitles: ['registry.blocks'], status: 'passed', title: 'ships every block' },
                { ancestorTitles: ['registry.blocks'], status: 'passed', title: 'no stale entries' },
                { ancestorTitles: ['registry.items'], status: 'failed', title: 'ships every item' },
                { ancestorTitles: ['registry.items'], status: 'passed', title: 'no stale entries' },
                { ancestorTitles: ['allow list'], status: 'passed', title: 'reports unexpected gaps' },
                { ancestorTitles: ['worldgen.features'], status: 'skipped', title: 'not measured: no distribution' }
            ]
        },
        {
            name: 'packages/parity/src/conformance.claim.test.ts',
            assertionResults: [{ ancestorTitles: ['conformance.claim'], status: 'passed', title: 'states the claim' }]
        }
    ]
};

const fixtureAllowList: AllowListEntry[] = [
    {
        family: FAMILIES.registryItems,
        id: 'sources-disagree:minecraft:fixture_item',
        kind: 'intentional',
        reason: 'fixture',
        reference: 'this test'
    },
    {
        family: FAMILIES.mappingUntranslated,
        id: 'untranslated:fixture_registry',
        kind: 'deferred',
        reason: 'fixture',
        reference: 'this test'
    },
    {
        family: FAMILIES.blocksProperties,
        id: 'minecraft:fixture_block#hardness',
        kind: 'defect',
        reason: 'fixture',
        reference: 'this test'
    }
];

/** The row for one family, without the trailing newline. */
const rowFor = (markdown: string, family: string): string =>
    markdown.split('\n').find((line) => line.startsWith(`| ${family} |`)) ?? `<no row for ${family}>`;

describe('dashboard renderer', () => {
    it('gives every declared family a row, whether or not a test claimed it', () => {
        const markdown = renderDashboard({ testResults: [] }, []);

        for (const family of ALL_FAMILIES) expect(rowFor(markdown, family)).toContain('no tests');
    });

    it('identifies declared rows with no test for the CI coverage guard', () => {
        const report: VitestJsonReport = {
            testResults: [
                {
                    name: 'packages/parity/src/registry.blocks.test.ts',
                    assertionResults: [
                        { ancestorTitles: [FAMILIES.registryBlocks], status: 'passed', title: 'resolves a block' },
                        { ancestorTitles: ['allow list'], status: 'passed', title: 'checks its entries' }
                    ]
                }
            ]
        };

        const missing = familiesWithoutTests(report);

        expect(missing).not.toContain(FAMILIES.registryBlocks);
        expect(missing).toContain(FAMILIES.integrationTags);
    });

    it('names a file that failed to load, whose families would otherwise only show no tests', () => {
        const report: VitestJsonReport = {
            testResults: [
                {
                    name: 'packages/parity/src/blocks.behavior.test.ts',
                    assertionResults: [],
                    message: 'names no aspect'
                },
                {
                    name: 'packages/parity/src/registry.blocks.test.ts',
                    assertionResults: [
                        { ancestorTitles: [FAMILIES.registryBlocks], status: 'passed', title: 'resolves' }
                    ]
                }
            ]
        };

        expect(filesThatFailedToLoad(report)).toEqual([
            { name: 'packages/parity/src/blocks.behavior.test.ts', message: 'names no aspect' }
        ]);
    });

    it('counts passed, failed, not-measured, intentional, deferred, and defect columns separately', () => {
        const markdown = renderDashboard(fixtureReport, fixtureAllowList);

        expect(rowFor(markdown, 'registry.blocks')).toBe('| registry.blocks | green | 2 | 0 | 0 | 0 | 0 | 0 |');
        expect(rowFor(markdown, 'registry.items')).toBe('| registry.items | red | 1 | 1 | 0 | 1 | 0 | 0 |');
        expect(rowFor(markdown, 'worldgen.features')).toBe(
            '| worldgen.features | not measured | 0 | 0 | 1 | 0 | 0 | 0 |'
        );
        expect(rowFor(markdown, 'mapping.untranslated')).toBe(
            '| mapping.untranslated | no tests | 0 | 0 | 0 | 0 | 1 | 0 |'
        );
        expect(rowFor(markdown, 'blocks.properties')).toBe('| blocks.properties | no tests | 0 | 0 | 0 | 0 | 0 | 1 |');
        expect(rowFor(markdown, '(other)')).toBe('| (other) | green | 1 | 0 | 0 | 0 | 0 | 0 |');
    });

    it('explains what a not-measured row means, so green is not the only legible state', () => {
        const markdown = renderDashboard(fixtureReport, fixtureAllowList);

        expect(markdown).toContain('A row is green only when every one of its tests compared real reference data');
        expect(markdown).toContain('`not measured` means a comparison found no reference data');
    });

    it('renders non-gating coverage measurements for the PR trend comment', () => {
        const measurements: ParityMeasurement[] = [
            { family: FAMILIES.integrationTags, name: 'block_memberships', value: 18 }
        ];

        const markdown = renderDashboard(fixtureReport, fixtureAllowList, measurements);

        expect(markdown).toContain('## Coverage measurements');
        expect(markdown).toContain('| integration.tags | block_memberships | 18 |');
    });

    it('folds per-entity measurements while keeping aggregate coverage visible', () => {
        const measurements: ParityMeasurement[] = [
            { family: FAMILIES.integrationEntityCoverage, name: 'sourceEntityDeclarations', value: 129 },
            {
                family: FAMILIES.integrationEntityCoverage,
                name: 'entity:minecraft:zombie:component-coverage:declared=3,hookBacked=1',
                value: 3
            },
            {
                family: FAMILIES.integrationEntityCoverage,
                name: 'entity:minecraft:zombie:registered-no-hook-components:minecraft[physics]',
                value: 1
            }
        ];

        const markdown = renderDashboard(fixtureReport, fixtureAllowList, measurements);
        const summary = markdown.split('<details>')[0] ?? '';

        expect(summary).toContain('| integration.entity-coverage | sourceEntityDeclarations | 129 |');
        expect(summary).not.toContain('minecraft:zombie');
        expect(markdown).toContain('<details><summary>Entity-level details (2 measurements)</summary>');
        expect(markdown).toContain(
            '| integration.entity-coverage | entity:minecraft:zombie:component-coverage:declared=3,hookBacked=1 | 3 |'
        );
    });

    it('reads a defect-only family as defects rather than green', () => {
        expect(statusOf({ passed: 3, failed: 0, notMeasured: 0, intentional: 0, deferred: 0, defects: 1 })).toBe(
            'defects'
        );
        expect(statusOf({ passed: 3, failed: 0, notMeasured: 0, intentional: 2, deferred: 1, defects: 0 })).toBe(
            'green'
        );
    });

    it('reads a failure as red even when something else was not measured', () => {
        expect(statusOf({ passed: 1, failed: 1, notMeasured: 1, intentional: 0, deferred: 0, defects: 0 })).toBe('red');
    });
});

describe('dashboard preview column', () => {
    const previewReport: VitestJsonReport = {
        testResults: [
            {
                name: 'packages/parity/src/items.behavior.test.ts',
                assertionResults: [{ ancestorTitles: ['items.behavior'], status: 'passed', title: 'plays every item' }]
            }
        ]
    };
    const entries: AllowListEntry[] = [
        { family: FAMILIES.itemsBehavior, id: 'a', kind: 'defect', reason: 'fixture', reference: 'this test' },
        {
            family: FAMILIES.itemsBehavior,
            id: 'a',
            kind: 'deferred',
            reason: 'fixture',
            reference: 'Java 9',
            release: 'preview'
        },
        {
            family: FAMILIES.itemsBehavior,
            id: 'b',
            kind: 'deferred',
            reason: 'fixture',
            reference: 'Java 9',
            release: 'preview'
        }
    ];

    it("adds a column with each family's status on the preview, and a dash for a family it does not play", () => {
        const markdown = renderDashboard(fixtureReport, entries, [], { release: '9', report: previewReport });
        expect(markdown).toContain('| Known defects | Java 9 |');
        // The preview's own row stands in for the default's defect, so the family reads green there.
        expect(rowFor(markdown, FAMILIES.itemsBehavior)).toMatch(/ \| green \|$/);
        expect(rowFor(markdown, FAMILIES.registryBlocks)).toMatch(/ \| — \|$/);
    });

    it("counts only the default's rows in the default columns", () => {
        const markdown = renderDashboard({ testResults: [] }, entries);
        expect(rowFor(markdown, FAMILIES.itemsBehavior)).toBe('| items.behavior | no tests | 0 | 0 | 0 | 0 | 0 | 1 |');
    });
});
