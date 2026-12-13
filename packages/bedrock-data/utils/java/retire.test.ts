import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';

import { BedrockDataErrors } from '@jsprismarine/errors/bedrock-data';
import { readJavaSourceGolden } from '@jsprismarine/java-classfile/sources';
import { describe, expect, it } from 'vitest';

import type { GeneratedJavaVersion } from '../../src/sources.ts';
import { isRecord } from '../isRecord.ts';
import { applyRetirement, describeRetirement, planRetirement } from './retire.ts';
import { BEHAVIOR_GAPS_GOLDEN, JAVA_SOURCES_GOLDEN } from './tracking.ts';

const jar = { url: 'https://example.invalid/server.jar', sha1: 'a', sha256: 'b', sizeInBytes: 1 };

const VERSIONS: Record<string, GeneratedJavaVersion> = {
    '26.3': { release: '26.3', javaVersion: 25, dataPackFormat: [101, 0], dataVersion: 4700 },
    '26.4': { release: '26.4', javaVersion: 25, dataPackFormat: [129, 0], dataVersion: 5136 },
    '26.5-pre-1': { release: '26.5-pre-1', javaVersion: 25, dataPackFormat: [140, 0], dataVersion: 5200 }
};

/** Every file under `root`, relative to it, as `git ls-files` lists a checkout. */
const listFiles = (root: string, directory = root): string[] =>
    readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory()
            ? listFiles(root, join(directory, entry.name))
            : [relative(root, join(directory, entry.name)).split('\\').join('/')]
    );

/**
 * A repository tree pinning 26.3 and the default 26.4, and the 26.5-pre-1 preview when `preview`
 * is set, with 26.3 paired to Bedrock protocol `pairedProtocol`, and the other files `extra` names.
 */
const fixture = (pairedProtocol: number, extra: Record<string, string> = {}, preview = false): string => {
    const root = mkdtempSync(join(tmpdir(), 'java-retire-'));
    const files: Record<string, unknown> = {
        'packages/bedrock-data/sources.json': {
            bds: { defaultProtocolVersion: 2259, versions: { '2225': { url: 'x' }, '2259': { url: 'y' } } },
            javaServer: {
                defaultVersion: '26.4',
                versions: {
                    '26.3': { ...jar, bedrockProtocol: pairedProtocol },
                    '26.4': jar,
                    ...(preview ? { '26.5-pre-1': { ...jar, preview: true } } : {})
                }
            }
        },
        'packages/bedrock-data/pack-hashes.json': { 'java-server/26.3': {}, 'java-server/26.4': {} },
        [JAVA_SOURCES_GOLDEN]: {
            names: { 'A.run': 'net/A.run()V', 'B.run': 'net/B.run()V' },
            sources: {
                'net/A.run()V': { '26.3': 'sha256:a3', '26.4': 'sha256:a4' },
                'net/B.run()V': { '26.4': 'sha256:b4' },
                'net/OldB.run()V': { '26.3': 'sha256:b3' }
            },
            moves: { '26.3': { 'B.run': 'net/OldB.run()V' } }
        },
        [BEHAVIOR_GAPS_GOLDEN]: {
            'java.transcriptions': {
                'A.run': { kind: 'deferred', reference: 'Java 26.3' },
                'B.run': { kind: 'deferred', reference: 'Java 26.4' }
            },
            other: { row: { kind: 'defect', reference: 'issue #1' } }
        },
        'packages/mapping/src/tables/26.3/blocks.json': {},
        'packages/mapping/src/tables/26.4/blocks.json': {},
        'packages/worldgen/vectors/26.3/noise.json': {},
        'packages/protocol/src/java/versions/26.3/release.ts':
            "export const RELEASE = { minecraftVersion: '26.3', protocolVersion: 777 };\n",
        'packages/protocol/src/java/versions/26.4/release.ts':
            "export const RELEASE = { minecraftVersion: '26.4', protocolVersion: 778 };\n",
        'packages/protocol/src/java/versions/javaReleases.ts': "import { RELEASE } from './26.3/release';\n",
        'packages/protocol/src/java/versions/newest.ts': "import { BLOCK_STATES } from './26.3/blockStates';\n",
        'docs/research/26.3/notes.md': '26.3\n',
        'packages/math/src/javaMth.ts': [
            '/** A behavior gate. */',
            'export const SINCE_ROUNDED_MTH_TRIG = 5130;',
            'export const SINCE_LATER_CHANGE = 5_200;',
            'const SINCE_UPSCALE: number = 128;',
            "export const SINCE_2225 = since(2225, 'a wire gate');",
            ''
        ].join('\n'),
        'packages/math/src/javaMth.test.ts': 'const SINCE_IN_A_TEST = 1;\n',
        ...extra
    };
    for (const [file, content] of Object.entries(files)) {
        mkdirSync(join(root, dirname(file)), { recursive: true });
        writeFileSync(
            join(root, file),
            typeof content === 'string' ? content : `${JSON.stringify(content, null, 4)}\n`
        );
    }
    return root;
};

const plan = (root: string, release: string, options: { dropPair?: boolean; versions?: typeof VERSIONS } = {}) =>
    planRetirement({
        root,
        release,
        files: listFiles(root),
        dropPair: options.dropPair,
        readVersion: (pinned) => (options.versions ?? VERSIONS)[pinned]
    });

const readJson = (root: string, file: string): unknown => JSON.parse(readFileSync(join(root, file), 'utf8'));

describe('planRetirement', () => {
    it('refuses the default release, and a release sources.json does not pin', () => {
        const root = fixture(2000);

        expect(() => plan(root, '26.4')).toThrow(BedrockDataErrors.RetiringDefaultJavaRelease);
        expect(() => plan(root, '26.2')).toThrow(BedrockDataErrors.JavaReleaseNotPinned);
    });

    it('refuses a release a pinned Bedrock protocol pairs with, unless told to drop the pair', () => {
        const root = fixture(2225);

        expect(() => plan(root, '26.3')).toThrow(BedrockDataErrors.RetiringPairedJavaRelease);
        expect(plan(root, '26.3', { dropPair: true }).droppedPair).toBe(2225);
    });

    it('needs the generated version of the oldest release that stays pinned', () => {
        const root = fixture(2000);

        expect(() => plan(root, '26.3', { versions: {} })).toThrow(BedrockDataErrors.JavaVersionNotGenerated);
    });

    it("finds the release's directories, fingerprints, moves, gap rows and pack hash, and leaves the dated notes", () => {
        const retirement = plan(fixture(2000), '26.3');

        expect(retirement.droppedPair).toBeUndefined();
        expect(retirement.directories).toEqual([
            'packages/mapping/src/tables/26.3',
            'packages/protocol/src/java/versions/26.3',
            'packages/worldgen/vectors/26.3'
        ]);
        expect(retirement.keptProtocol).toBeUndefined();
        expect(retirement.fingerprints).toEqual(['net/A.run()V', 'net/OldB.run()V']);
        expect(retirement.moves).toEqual(['B.run']);
        expect(retirement.gapRows).toEqual(['java.transcriptions: A.run']);
        expect(retirement.packHash).toBe('java-server/26.3');
    });

    it('keeps the protocol directory while a file other than the generated release list names it', () => {
        const retirement = plan(
            fixture(2000, {
                'packages/protocol/package.json': '{ "exports": { "./java/versions/26.3/release": {} } }\n'
            }),
            '26.3'
        );

        expect(retirement.directories).not.toContain('packages/protocol/src/java/versions/26.3');
        expect(retirement.keptProtocol).toEqual({
            directory: 'packages/protocol/src/java/versions/26.3',
            namedBy: ['packages/protocol/package.json']
        });
    });

    it('keeps the protocol directory while a module imports it by a relative path', () => {
        const retirement = plan(
            fixture(2000, {
                'packages/protocol/src/java/chunk/levelChunk.test.ts':
                    "import { TABLES } from '../versions/26.3/tables';\n"
            }),
            '26.3'
        );

        expect(retirement.keptProtocol).toEqual({
            directory: 'packages/protocol/src/java/versions/26.3',
            namedBy: ['packages/protocol/src/java/chunk/levelChunk.test.ts']
        });
    });

    it('lists the gates the oldest remaining release passes, by data version or format major', () => {
        const retirement = plan(fixture(2000), '26.3');

        expect(retirement.gates.map(({ name, kind, line }) => ({ name, kind, line }))).toEqual([
            { name: 'SINCE_ROUNDED_MTH_TRIG', kind: 'behavior', line: 2 },
            { name: 'SINCE_UPSCALE', kind: 'grammar', line: 4 }
        ]);
    });

    it('reads a gate up to the newest pinned format major as a grammar gate, and the rest as behavior', () => {
        // The preview's format 140 makes 135 a grammar gate that 26.4, the oldest left, does not pass.
        const root = fixture(
            2000,
            { 'packages/worldgen/src/gates.ts': 'export const SINCE_NEXT_FORMAT = 135;\n' },
            true
        );

        expect(plan(root, '26.3').gates.map(({ name }) => name)).toEqual(['SINCE_ROUNDED_MTH_TRIG', 'SINCE_UPSCALE']);
    });

    it("keeps a retired preview's format among the grammar gates' bounds", () => {
        // 26.3 is left the oldest at format 101 and data version 4700. The gate 135 is a grammar
        // gate for the retired preview's format 140, so 26.3 does not pass it.
        const root = fixture(
            2000,
            { 'packages/worldgen/src/gates.ts': 'export const SINCE_NEXT_FORMAT = 135;\n' },
            true
        );

        expect(plan(root, '26.5-pre-1', { dropPair: true }).gates).toEqual([]);
    });
});

describe('applyRetirement', () => {
    it('removes what the plan found and leaves the rest', async () => {
        const root = fixture(2000);
        const retirement = plan(root, '26.3');
        const written = await applyRetirement(root, retirement);

        const manifest = readJson(root, 'packages/bedrock-data/sources.json');
        expect(isRecord(manifest) && isRecord(manifest.javaServer) ? manifest.javaServer.versions : undefined).toEqual({
            '26.4': jar
        });
        expect(readJson(root, 'packages/bedrock-data/pack-hashes.json')).toEqual({ 'java-server/26.4': {} });
        expect(existsSync(join(root, 'packages/mapping/src/tables/26.3'))).toBe(false);
        expect(existsSync(join(root, 'packages/mapping/src/tables/26.4/blocks.json'))).toBe(true);
        expect(existsSync(join(root, 'docs/research/26.3/notes.md'))).toBe(true);
        expect(readJavaSourceGolden(join(root, JAVA_SOURCES_GOLDEN))).toEqual({
            names: { 'A.run': 'net/A.run()V', 'B.run': 'net/B.run()V' },
            sources: { 'net/A.run()V': { '26.4': 'sha256:a4' }, 'net/B.run()V': { '26.4': 'sha256:b4' } }
        });
        expect(readJson(root, BEHAVIOR_GAPS_GOLDEN)).toEqual({
            'java.transcriptions': { 'B.run': { kind: 'deferred', reference: 'Java 26.4' } },
            other: { row: { kind: 'defect', reference: 'issue #1' } }
        });
        // The release index imports only the protocol directories left.
        expect(written).toEqual([
            join(root, 'packages/protocol/src/java/versions/javaReleases.ts'),
            join(root, 'packages/protocol/src/java/versions/newest.ts')
        ]);
        for (const file of written) {
            const text = readFileSync(file, 'utf8');
            expect(text).not.toContain('./26.3/');
            expect(text).toContain('./26.4/');
        }
    });

    it('changes nothing on a dry run, which only describes the plan', () => {
        const root = fixture(2000);
        const before = listFiles(root).map((file) => readFileSync(join(root, file), 'utf8'));
        const report = describeRetirement(plan(root, '26.3'), true).join('\n');

        expect(listFiles(root).map((file) => readFileSync(join(root, file), 'utf8'))).toEqual(before);
        expect(report).toContain('java:retire would remove Java 26.3');
        expect(report).toContain('packages/mapping/src/tables/26.3/');
        expect(report).toContain('packages/math/src/javaMth.ts:2: SINCE_ROUNDED_MTH_TRIG = 5130 (behavior)');
    });
});
