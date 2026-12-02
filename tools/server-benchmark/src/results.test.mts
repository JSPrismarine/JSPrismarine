import { describe, expect, it } from 'vitest';

import { failedJspRuns, jspBuild, jspBuildLabel, mergeSettings } from './results.mts';

import type { RunResult, ServerDescription } from './results.mts';

const change = (key: string, value: string) => ({ key, value, default: '20', reason: 'Room for every bot.' });

describe('mergeSettings', () => {
    it('lists a change once with every scenario it applied to', () => {
        const flat = mergeSettings([], [change('max-players', '20')], 'flat');
        expect(mergeSettings(flat, [change('max-players', '20')], 'terrain')).toEqual([
            { ...change('max-players', '20'), scenarios: ['flat', 'terrain'] }
        ]);
    });

    it('keeps a value that differs between scenarios for each', () => {
        const flat = mergeSettings([], [change('max-players', '30')], 'flat');
        expect(mergeSettings(flat, [change('max-players', '40')], 'terrain')).toEqual([
            { ...change('max-players', '30'), scenarios: ['flat'] },
            { ...change('max-players', '40'), scenarios: ['terrain'] }
        ]);
    });
});

describe('failedJspRuns', () => {
    const run = (server: RunResult['server'], ok: boolean, error?: string): RunResult => ({
        server,
        scenario: 'flat',
        round: 0,
        position: 0,
        ok,
        ...(error === undefined ? {} : { error }),
        startedAt: '2026-11-27T00:00:00.000Z',
        load: { before: [0, 0, 0], after: [0, 0, 0] },
        startupMs: null,
        startupCpuMs: null,
        phases: null,
        peakRssBytes: 0,
        idleRssBytes: 0,
        processes: 0,
        bots: { requested: 1, joined: 0, grantedRadius: [], disconnects: [] }
    });

    it("lists JSPrismarine's failed runs with their errors", () => {
        expect(failedJspRuns([run('jsprismarine-nethernet', false, '10 bots left early'), run('bds', true)])).toEqual([
            'jsprismarine-nethernet flat round 1: 10 bots left early'
        ]);
    });

    it("leaves another server's failed run to its record", () => {
        expect(failedJspRuns([run('jsprismarine-nethernet', true), run('pumpkin', false, 'no join')])).toEqual([]);
    });
});

describe('jspBuild', () => {
    const server = (version: string, source: string): ServerDescription => ({
        name: 'JSPrismarine over NetherNet',
        transport: 'nethernet',
        version,
        source,
        command: 'prismarine --no-tui',
        settings: []
    });

    it('keeps a stamped version and the commit it was built from', () => {
        expect(jspBuild(server('0.27.1-benchmark+8faa488', 'commit 8faa4889a438189f7ca1b5c79231cadf9d03ca34'))).toEqual(
            {
                version: '0.27.1-benchmark+8faa488',
                commit: '8faa4889a438189f7ca1b5c79231cadf9d03ca34',
                dirty: false,
                releaseOnly: false
            }
        );
    });

    it('marks a bare release number beside a commit as naming only the last release', () => {
        expect(jspBuild(server('0.27.0', 'commit 8faa4889a438189f7ca1b5c79231cadf9d03ca34')).releaseOnly).toBe(true);
    });
});

describe('jspBuildLabel', () => {
    const build = { version: '0.27.0', commit: '8faa4889a438189f7ca1b5c79231cadf9d03ca34', dirty: false };

    it('names a stamped build by its version and an older file by its commit and release', () => {
        expect(jspBuildLabel({ ...build, version: '0.27.1-benchmark+8faa488', releaseOnly: false })).toBe(
            '0.27.1-benchmark+8faa488'
        );
        expect(jspBuildLabel({ ...build, releaseOnly: true })).toBe('commit 8faa488, after 0.27.0');
    });

    it('says when the build had uncommitted changes, whichever way it is named', () => {
        expect(jspBuildLabel({ ...build, releaseOnly: true, dirty: true })).toBe(
            'commit 8faa488, after 0.27.0, with uncommitted changes'
        );
        expect(jspBuildLabel({ ...build, version: '0.28.0-benchmark+8faa488', releaseOnly: false, dirty: true })).toBe(
            '0.28.0-benchmark+8faa488, with uncommitted changes'
        );
    });
});
