import { describe, expect, it } from 'vitest';

import type { JavaServerData, JavaVersion } from '../fetch/manifest.ts';
import {
    carriedGaps,
    type DataPackFormat,
    decideJavaTracking,
    javaReleaseCycle,
    javaVersionKind,
    nextJavaServer,
    type PistonManifest,
    snapshotToMeasure
} from './tracking.ts';

const jar: JavaVersion = { url: 'https://example.invalid/server.jar', sha1: 'a', sha256: 'b', sizeInBytes: 1 };

/** A `javaServer` section pinning `defaultVersion` and, when given, `preview`. */
const pins = (defaultVersion: string, preview?: string): JavaServerData => ({
    defaultVersion,
    versions: {
        [defaultVersion]: jar,
        ...(preview === undefined ? {} : { [preview]: { ...jar, preview: true } })
    }
});

/** A piston-meta manifest listing these ids, typed the way Mojang files them. */
const published = (...ids: string[]): PistonManifest => ({
    versions: ids.map((id) => ({
        id,
        type: id.includes('-') ? 'snapshot' : 'release',
        url: `https://example.invalid/${id}.json`,
        releaseTime: '2026-12-01T00:00:00+00:00'
    }))
});

describe('javaVersionKind', () => {
    it('reads the kind from the spelling, since piston-meta files pre-releases as snapshots', () => {
        expect(javaVersionKind('26.4-snapshot-10')).toBe('snapshot');
        expect(javaVersionKind('26.4-pre-3')).toBe('pre-release');
        expect(javaVersionKind('26.4-rc-1')).toBe('release-candidate');
        expect(javaVersionKind('26.4')).toBe('release');
    });

    it('names the release each version leads to', () => {
        expect(javaReleaseCycle('26.4-pre-3')).toBe('26.4');
        expect(javaReleaseCycle('26.10')).toBe('26.10');
    });
});

describe('decideJavaTracking', () => {
    it('re-pins the preview to the newest pre-release of its cycle', () => {
        const manifest = published('26.4-pre-3', '26.4-pre-2', '26.4-pre-1', '26.4-snapshot-10', '26.3');

        expect(decideJavaTracking(manifest, pins('26.3', '26.4-pre-1'))).toEqual({
            action: 'repin',
            from: '26.4-pre-1',
            to: '26.4-pre-3'
        });
    });

    it('re-pins a snapshot preview to a release candidate', () => {
        const manifest = published('26.4-rc-1', '26.4-snapshot-10', '26.3');

        expect(decideJavaTracking(manifest, pins('26.3', '26.4-snapshot-10'))).toMatchObject({
            action: 'repin',
            to: '26.4-rc-1'
        });
    });

    it('leaves a snapshot preview alone for a newer snapshot, which needs the jar to judge', () => {
        const decision = decideJavaTracking(
            published('26.4-snapshot-9', '26.4-snapshot-8'),
            pins('26.3', '26.4-snapshot-8')
        );

        expect(decision).toMatchObject({ action: 'none', skipped: [{ id: '26.4-snapshot-9' }] });
    });

    it('re-pins a snapshot preview to a newer snapshot whose data pack format major moved', () => {
        const manifest = published('26.5-snapshot-3', '26.5-snapshot-2', '26.5-snapshot-1', '26.4');
        const formats = new Map<string, DataPackFormat>([
            ['26.5-snapshot-1', [130, 0]],
            ['26.5-snapshot-3', [131, 0]]
        ]);

        expect(decideJavaTracking(manifest, pins('26.4', '26.5-snapshot-1'), formats)).toEqual({
            action: 'repin',
            from: '26.5-snapshot-1',
            to: '26.5-snapshot-3'
        });
    });

    it('keeps a snapshot preview whose newer snapshot moved only the format minor, and says so', () => {
        const manifest = published('26.5-snapshot-2', '26.5-snapshot-1', '26.4');
        const formats = new Map<string, DataPackFormat>([
            ['26.5-snapshot-1', [130, 0]],
            ['26.5-snapshot-2', [130, 1]]
        ]);

        const decision = decideJavaTracking(manifest, pins('26.4', '26.5-snapshot-1'), formats);

        expect(decision).toMatchObject({ action: 'none', skipped: [{ id: '26.5-snapshot-2' }] });
        expect(decision.action === 'none' && decision.skipped[0]?.reason).toContain('130.1');
    });

    it('names the snapshot whose jar it needs to read, and none once a pre-release decides', () => {
        const snapshots = published('26.5-snapshot-3', '26.5-snapshot-2', '26.5-snapshot-1');
        const pinned = pins('26.4', '26.5-snapshot-1');

        expect(snapshotToMeasure(decideJavaTracking(snapshots, pinned), '26.5-snapshot-1')).toBe('26.5-snapshot-3');
        expect(
            snapshotToMeasure(decideJavaTracking(published('26.5-pre-1', '26.5-snapshot-3'), pinned), '26.5-snapshot-1')
        ).toBeUndefined();
    });

    it('promotes the shipped release and retires the preview of its cycle', () => {
        const manifest = published('26.4', '26.4-rc-1', '26.4-pre-3', '26.3');

        expect(decideJavaTracking(manifest, pins('26.3', '26.4-pre-3'))).toEqual({
            action: 'promote',
            from: '26.3',
            to: '26.4',
            preview: '26.4-pre-3'
        });
    });

    it('promotes a release even when no preview was pinned', () => {
        expect(decideJavaTracking(published('26.4', '26.3'), pins('26.3'))).toEqual({
            action: 'promote',
            from: '26.3',
            to: '26.4',
            preview: undefined
        });
    });

    it('starts a preview with the newest version of the next cycle when none is pinned', () => {
        const manifest = published('26.5-snapshot-2', '26.5-snapshot-1', '26.4');

        expect(decideJavaTracking(manifest, pins('26.4'))).toEqual({ action: 'start-preview', to: '26.5-snapshot-2' });
    });

    it('keeps the preview slot for the current cycle when the next one starts before it ships', () => {
        const decision = decideJavaTracking(published('26.5-snapshot-1', '26.4-pre-3'), pins('26.3', '26.4-pre-3'));

        expect(decision).toMatchObject({ action: 'none', skipped: [{ id: '26.5-snapshot-1' }] });
    });

    it('does nothing when the pins are current', () => {
        expect(decideJavaTracking(published('26.4-pre-3', '26.3'), pins('26.3', '26.4-pre-3'))).toEqual({
            action: 'none',
            skipped: []
        });
    });
});

describe('nextJavaServer', () => {
    const entry = { ...jar, $comment: ['new'] };
    const pairs: Record<string, number> = { '26.3': 2225, '26.4-pre-3': 2259 };
    const pairedProtocol = (release: string): number | undefined => pairs[release];

    it('renames the preview in place on a re-pin', () => {
        const next = nextJavaServer(
            pins('26.3', '26.4-pre-1'),
            { action: 'repin', from: '26.4-pre-1', to: '26.4-pre-3' },
            entry,
            pairedProtocol,
            2225
        );

        expect(next.versions).toEqual({ '26.3': jar, '26.4-pre-3': entry });
    });

    it("keeps a promoted release on the preview's Bedrock drop while the Bedrock default lags", () => {
        const next = nextJavaServer(
            pins('26.3', '26.4-pre-3'),
            { action: 'promote', from: '26.3', to: '26.4', preview: '26.4-pre-3' },
            entry,
            pairedProtocol,
            2225
        );

        expect(next).toMatchObject({
            defaultVersion: '26.4',
            versions: { '26.4': { bedrockProtocol: 2259 }, '26.3': { bedrockProtocol: 2225 } }
        });
    });

    it('lets a promoted release derive its pair once the Bedrock default has reached its drop', () => {
        const next = nextJavaServer(
            pins('26.3', '26.4-pre-3'),
            { action: 'promote', from: '26.3', to: '26.4', preview: '26.4-pre-3' },
            entry,
            pairedProtocol,
            2259
        );

        expect(next.versions).toHaveProperty(['26.4'], entry);
    });
});

describe('carriedGaps', () => {
    const row = (reference: string) => ({ kind: 'deferred', reason: 'differs', reference });
    const gaps = {
        'entities.behavior': { 'pushed:minecraft:boat': row('issue #4188') },
        'entities.behavior@preview': {
            'panic:minecraft:cow': row('Java 26.4-rc-1'),
            'pushed:minecraft:boat': row('Java 26.4-rc-1'),
            'freeze:minecraft:stray': row('issue #4114')
        },
        'java.transcriptions': { 'AbstractArrow.tick': row('Java 26.4-rc-1'), 'Mth.sin': row('Java 26.3') }
    };

    it("drops a family's own rows for the retired preview, which the regeneration records again", () => {
        expect(carriedGaps(gaps, '26.4-rc-1', '26.4-rc-2', false)['java.transcriptions']).toEqual({
            'Mth.sin': row('Java 26.3')
        });
    });

    it("keeps the preview's rows as the next preview's on a re-pin, renaming their reference", () => {
        expect(carriedGaps(gaps, '26.4-rc-1', '26.4-rc-2', false)['entities.behavior@preview']).toEqual({
            'panic:minecraft:cow': row('Java 26.4-rc-2'),
            'pushed:minecraft:boat': row('Java 26.4-rc-2'),
            'freeze:minecraft:stray': row('issue #4114')
        });
    });

    it("moves the preview's rows into the default's on a promotion, over a row of the same id", () => {
        const promoted = carriedGaps(gaps, '26.4-rc-1', '26.4', true);
        expect(promoted['entities.behavior@preview']).toBeUndefined();
        expect(promoted['entities.behavior']).toEqual({
            'freeze:minecraft:stray': row('issue #4114'),
            'panic:minecraft:cow': row('Java 26.4'),
            'pushed:minecraft:boat': row('Java 26.4')
        });
    });
});
