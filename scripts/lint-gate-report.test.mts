import { describe, expect, it } from 'vitest';

import { failedChecks, failureReport } from './lint-gate-report.mts';

/** A run where `lint:jsdoc` fails early and a passing `lint:docs-facts` prints last and longest. */
const run = [
    'lint:jsdoc $ node scripts/check-jsdoc.mts',
    'lint:jsdoc src/a.ts:14 exported class `A` is missing its JSDoc description',
    'lint:jsdoc pnpm run lint:jsdoc exited with code 1',
    ...Array.from({ length: 200 }, (_unused, index) => `lint:docs-facts stale value ${index}`),
    'lint:docs-facts pnpm run lint:docs-facts exited with code 0'
].join('\n');

describe('the lint gate report', () => {
    it('names the checks that failed and leaves out the ones that passed', () => {
        expect(failedChecks(run)).toEqual(['lint:jsdoc']);
    });

    it('shows the failed check, not the end of a passing one that printed last', () => {
        const report = failureReport(run, 60);

        expect(report).toContain('Failed checks: lint:jsdoc.');
        expect(report).toContain('exported class `A` is missing its JSDoc description');
        expect(report).not.toContain('stale value');
    });

    it('shares the lines between several failed checks', () => {
        const both = [
            ...Array.from({ length: 50 }, (_unused, index) => `lint:biome error ${index}`),
            'lint:biome pnpm run lint:biome exited with code 1',
            ...Array.from({ length: 50 }, (_unused, index) => `lint:landmines finding ${index}`),
            'lint:landmines pnpm run lint:landmines exited with code 1'
        ].join('\n');

        const report = failureReport(both, 20);

        expect(report).toContain('Failed checks: lint:biome, lint:landmines.');
        expect(report).toContain('lint:biome error 49');
        expect(report).toContain('lint:landmines finding 49');
        expect(report).not.toContain('lint:biome error 39');
    });

    it('falls back to the end of output that names no failed check', () => {
        const crash = Array.from({ length: 100 }, (_unused, index) => `line ${index}`).join('\n');

        expect(failureReport(crash, 3)).toBe('line 97\nline 98\nline 99');
    });
});
