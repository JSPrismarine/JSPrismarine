import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { describe, expect, it, onTestFinished } from 'vitest';

import {
    BUILD_FORMAT,
    buildCacheKey,
    buildName,
    checkPending,
    compiledAssetsPresent,
    parseManifest,
    parseTransport,
    pinMatrix,
    readManifest,
    recordCompiledAssets,
    releasedProtocols,
    resolvePin,
    runName,
    servedProtocols,
    testedProtocols
} from './cinnabar.mts';

import type { ServedProtocol } from './cinnabar.mts';

const older = '485c24673e9df7ba31a6788e24797cbc4a18c2a5';
const newer = 'ae1c2073fc3bda1be7ce4a014acc080c6e31ecd5';
const manifest = parseManifest(
    {
        repository: 'https://example.test/cinnabar.git',
        versions: {
            '2193': { commit: older, transports: ['raknet'] },
            '2225': { commit: newer, transports: ['raknet', 'nethernet'] },
            '2259': { commit: newer, transports: ['nethernet'] },
            '2300': { commit: newer, transports: ['nethernet'] }
        }
    },
    'cinnabar.json'
);

describe('cinnabar pins', () => {
    it('names a run by its protocol and transport, and a build by its commit', () => {
        expect(runName({ protocol: 2225, transport: 'raknet' })).toBe('v2225');
        expect(runName({ protocol: 2225, transport: 'nethernet' })).toBe('v2225-nethernet');
        expect(buildName(newer)).toBe('ae1c2073fc3b');
    });

    it('keys a saved build by the build format and the commit', () => {
        expect(buildCacheKey(newer)).toBe(`cinnabar-build-${BUILD_FORMAT}-${newer}`);
    });

    it('refuses an unknown transport', () => {
        expect(parseTransport('nethernet')).toBe('nethernet');
        expect(() => parseTransport('udp')).toThrow('--transport must be raknet or nethernet, not udp');
    });

    it('runs a protocol over the first transport it lists unless asked for another', () => {
        expect(resolvePin(manifest, 2225, undefined)).toMatchObject({ transport: 'raknet', commit: newer });
        expect(resolvePin(manifest, 2225, 'nethernet')).toMatchObject({ transport: 'nethernet', commit: newer });
        expect(resolvePin(manifest, 2300, undefined)).toMatchObject({ transport: 'nethernet' });
    });

    it('refuses a transport the version does not declare and says which ones it has', () => {
        expect(() => resolvePin(manifest, 2193, 'nethernet')).toThrow(
            'protocol 2193 runs over raknet only; cinnabar.json lists no nethernet transport for it'
        );
        expect(() => resolvePin(manifest, 2300, 'raknet')).toThrow('protocol 2300 runs over nethernet only');
        expect(() => resolvePin(manifest, 1, undefined)).toThrow('has no cinnabar pin for wire protocol 1');
    });

    it.each([
        [{ commit: older }, 'must list the transports'],
        [{ commit: older, transports: [] }, 'must list the transports'],
        [{ commit: older, transports: ['raknet', 'raknet'] }, 'must list the transports'],
        [{ commit: older, transports: ['udp'] }, 'must list the transports'],
        [{ commit: older.slice(0, 12), transports: ['raknet'] }, 'needs a full 40-character cinnabar commit']
    ])('refuses the version entry %j', (entry, message) => {
        expect(() => parseManifest({ repository: 'r', versions: { '2193': entry } }, 'cinnabar.json')).toThrow(message);
    });

    it('reads a pending release with its reason and issue', () => {
        const parsed = parseManifest(
            { repository: 'r', versions: {}, pending: { '2300': { reason: 'no build yet', issue: 12 } } },
            'cinnabar.json'
        );

        expect(parsed.pending).toEqual([{ protocol: 2300, reason: 'no build yet', issue: 12 }]);
        expect(parseManifest({ repository: 'r', versions: {} }, 'cinnabar.json').pending).toEqual([]);
    });

    it.each([
        [{ issue: 12 }, 'needs a reason and the number of the issue'],
        [{ reason: ' ', issue: 12 }, 'needs a reason and the number of the issue'],
        [{ reason: 'no build yet' }, 'needs a reason and the number of the issue'],
        [{ reason: 'no build yet', issue: 0 }, 'needs a reason and the number of the issue']
    ])('refuses the pending entry %j', (entry, message) => {
        expect(() =>
            parseManifest({ repository: 'r', versions: {}, pending: { '2300': entry } }, 'cinnabar.json')
        ).toThrow(message);
    });

    it('refuses a protocol that is both pinned and pending', () => {
        expect(() =>
            parseManifest(
                {
                    repository: 'r',
                    versions: { '2300': { commit: newer, transports: ['nethernet'] } },
                    pending: { '2300': { reason: 'no build yet', issue: 12 } }
                },
                'cinnabar.json'
            )
        ).toThrow('pins protocol 2300 and lists it as pending');
    });

    it('lists a run for every declared transport of every tested protocol', () => {
        const matrix = pinMatrix();
        const { versions } = readManifest();

        for (const protocol of testedProtocols()) {
            const version = versions.find((candidate) => candidate.protocol === protocol);
            expect(matrix.filter((entry) => entry.protocol === protocol).map((entry) => entry.transport)).toEqual(
                version?.transports
            );
        }
        expect(new Set(matrix.map((entry) => entry.name)).size).toBe(matrix.length);
        for (const entry of matrix) {
            expect(entry.build).toBe(buildName(entry.commit));
            expect(entry.cacheKey).toBe(buildCacheKey(entry.commit));
        }
    });

    it('leaves preview protocols out of the cinnabar runs', () => {
        // A served list with a preview in it, since the pins may have none between previews.
        const served: ServedProtocol[] = [
            { protocol: 2193, preview: false },
            { protocol: 2225, preview: false },
            { protocol: 2259, preview: false },
            { protocol: 2300, preview: true }
        ];

        expect(servedProtocols(served)).toEqual([2193, 2225, 2259, 2300]);
        expect(releasedProtocols(served)).toEqual([2193, 2225, 2259]);
        expect(testedProtocols(manifest, served)).toEqual([2193, 2225, 2259]);
        expect(pinMatrix(false, manifest, served).filter((entry) => entry.protocol === 2300)).toEqual([]);
    });

    it('refuses a pending entry for a protocol that is not served or is a preview', () => {
        const served: ServedProtocol[] = [
            { protocol: 2225, preview: false },
            { protocol: 2300, preview: true }
        ];
        const pendingFor = (protocol: number) =>
            parseManifest(
                { repository: 'r', versions: {}, pending: { [protocol]: { reason: 'no build yet', issue: 12 } } },
                'cinnabar.json'
            );

        expect(checkPending(pendingFor(2225), served).pending).toHaveLength(1);
        expect(() => checkPending(pendingFor(2193), served)).toThrow(
            'lists protocol 2193 as pending, which this checkout does not serve'
        );
        expect(() => checkPending(pendingFor(2300), served)).toThrow(
            'lists protocol 2300 as pending, which is a preview that cinnabar does not speak'
        );
    });

    it('pins every released protocol or records why it has no pin', () => {
        const { versions, pending } = readManifest();

        for (const protocol of releasedProtocols()) {
            const pinned = versions.some((version) => version.protocol === protocol);
            const waiting = pending.some((entry) => entry.protocol === protocol);
            expect(pinned !== waiting, `protocol ${protocol} is pinned or pending, not both or neither`).toBe(true);
        }
    });

    it('leaves a pending release out of the cinnabar runs', () => {
        const withPending = parseManifest(
            {
                repository: 'https://example.test/cinnabar.git',
                versions: { '2193': { commit: older, transports: ['raknet'] } },
                pending: Object.fromEntries(
                    releasedProtocols()
                        .filter((protocol) => protocol !== 2193)
                        .map((protocol) => [String(protocol), { reason: 'no build yet', issue: 1 }])
                )
            },
            'cinnabar.json'
        );

        expect(testedProtocols(withPending)).toEqual([2193]);
        expect(pinMatrix(false, withPending).map((entry) => entry.protocol)).toEqual([2193]);
        expect(pinMatrix(true, withPending).map((entry) => entry.protocol)).toEqual([2193]);
    });

    it('gives every run of one commit the same build', () => {
        const builds = pinMatrix(false, manifest).filter((entry) => entry.commit === newer);

        expect(new Set(builds.map((entry) => entry.build))).toEqual(new Set([buildName(newer)]));
    });

    it('keeps only the newest protocol for a latest-only run', () => {
        const newest = testedProtocols().at(-1);

        expect(pinMatrix(true).every((entry) => entry.protocol === newest)).toBe(true);
    });
});

describe('compiled assets', () => {
    const build = () => {
        const cache = fs.mkdtempSync(path.join(os.tmpdir(), 'cinnabar-build-'));
        onTestFinished(() => fs.rmSync(cache, { recursive: true, force: true }));
        const checkout = path.join(cache, 'repo');
        const compiled = path.join(checkout, '.local', 'assets', 'compiled');
        fs.mkdirSync(path.join(compiled, 'lang'), { recursive: true });
        fs.writeFileSync(path.join(compiled, 'vanilla-v1.mcbeatm'), '');
        fs.writeFileSync(path.join(compiled, 'prepared.json'), '{}');
        return { cache, checkout, compiled };
    };

    it('counts the assets present while every recorded one is in the checkout', () => {
        const { cache, checkout } = build();
        recordCompiledAssets(checkout, cache);
        expect(compiledAssetsPresent(checkout, cache)).toBe(true);
    });

    it('sees the compiled asset directory deleted after the build was stamped', () => {
        const { cache, checkout, compiled } = build();
        recordCompiledAssets(checkout, cache);
        fs.rmSync(compiled, { recursive: true });
        expect(compiledAssetsPresent(checkout, cache)).toBe(false);
    });

    it('sees one recorded asset missing', () => {
        const { cache, checkout, compiled } = build();
        recordCompiledAssets(checkout, cache);
        fs.rmSync(path.join(compiled, 'vanilla-v1.mcbeatm'));
        expect(compiledAssetsPresent(checkout, cache)).toBe(false);
    });

    it('does not trust a build that recorded no assets', () => {
        const { cache, checkout } = build();
        expect(compiledAssetsPresent(checkout, cache)).toBe(false);
    });
});
