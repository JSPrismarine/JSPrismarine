import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { JavaClass } from './classFile.mts';
import { ACC_BRIDGE, parseJavaClass } from './classFile.mts';
import { JavaSourceError } from './fingerprint.mts';
import {
    formatJavaSourceGolden,
    goldenProblems,
    javaSourceKeysIn,
    javaSourceKindCounts,
    needsReview,
    promoteJavaSourceMoves,
    readJavaSourceGolden,
    resolveJavaSource,
    retagJavaLines,
    scanJavaSources
} from './sources.mts';
import type { JavaClassIndex } from './sources.mts';

const sponge = parseJavaClass(readFileSync(join(import.meta.dirname, '..', 'fixtures', 'v1', 'Sponge.class')));

const index: JavaClassIndex = {
    names: ['net/example/Sponge', 'net/example/Water', 'net/other/Water'],
    load: (name) => (name === 'net/example/Sponge' ? sponge : undefined)
};

describe('scanJavaSources', () => {
    it('reads each tag and its verification kind, and counts citations in untagged comments', () => {
        const scan = scanJavaSources(
            'a.ts',
            [
                '/**',
                " * Java's `Sponge.absorb`, copied.",
                ' * @javaSource Sponge.absorb',
                ' * @javaVerified vectors',
                ' */',
                'const a = 1;',
                "/** Java's `Sponge.describe` and Java's `Sponge.unrelated`. */",
                'const b = 2;',
                "// Java's `Sponge.overload` in a line comment does not count.",
                '/** @javaSource Sponge.overload(I)I */'
            ].join('\n')
        );

        expect(scan.tags).toEqual([
            { file: 'a.ts', line: 3, spelling: 'Sponge.absorb', verified: 'vectors' },
            { file: 'a.ts', line: 10, spelling: 'Sponge.overload(I)I', verified: undefined }
        ]);
        expect(scan.untaggedCitations).toBe(2);
        expect(scan.problems).toEqual([]);
    });

    it('reads a @javaSee reference, and does not count the citations beside it', () => {
        const scan = scanJavaSources(
            'b.ts',
            [
                '/**',
                " * Mirrors Java's `Sponge.describe` for the host.",
                ' *',
                ' * @javaSee Sponge.describe',
                ' */'
            ].join('\n')
        );

        expect(scan.references).toEqual([{ file: 'b.ts', line: 4, spelling: 'Sponge.describe' }]);
        expect(scan.tags).toEqual([]);
        expect(scan.untaggedCitations).toBe(0);
    });

    it('accepts a package path, a nested class, a constructor and a descriptor, and rejects a malformed path', () => {
        const spellings = [
            'net/minecraft/world/level/block/SpongeBlock.absorb',
            'MapItemSavedData$HoldingPlayer.step',
            'Sponge.overload(I)I',
            'TargetGoal.<init>(ZZ)V',
            'net/Minecraft/Sponge.absorb',
            'Sponge.overload(I',
            'Sponge.<clinit>'
        ];
        const scan = scanJavaSources('d.ts', spellings.map((spelling) => `/** @javaSee ${spelling} */`).join('\n'));

        expect(scan.references.map((reference) => reference.spelling)).toEqual(spellings.slice(0, 4));
        expect(scan.problems.map((problem) => problem.line)).toEqual([5, 6, 7]);
    });

    it('ignores an unclosed comment, however many openings the file repeats', () => {
        const scan = scanJavaSources('c.ts', `/** @javaSource Sponge.absorb */\n${'a/**'.repeat(20_000)}`);

        expect(scan.tags.map((tag) => tag.spelling)).toEqual(['Sponge.absorb']);
        expect(scan.problems).toEqual([]);
    });

    it('reports a malformed tag and an unknown verification kind', () => {
        const scan = scanJavaSources('a.ts', '/**\n * @javaSource absorb\n * @javaVerified guessed\n */');

        expect(scan.problems.map((problem) => problem.line)).toEqual([2, 3]);
    });
});

describe('goldenProblems', () => {
    it('leaves a tag with no fingerprint, a name no tag uses and a fingerprint no name points at to the next stamp', () => {
        const { pending, problems } = goldenProblems(
            [{ file: 'a.ts', line: 1, spelling: 'Sponge.absorb', verified: undefined }],
            {
                names: { 'Sponge.describe': 'net/example/Sponge.describe(I)Ljava/lang/String;' },
                sources: {
                    'net/example/Sponge.describe(I)Ljava/lang/String;': { '26.3': 'sha256:0' },
                    'net/example/Sponge.gone()V': { '26.3': 'sha256:1' }
                }
            }
        );

        expect(problems).toEqual([]);
        expect(pending).toHaveLength(3);
        expect(pending.join('\n')).toMatch(/Sponge\.absorb has no fingerprint/);
        expect(pending.join('\n')).toMatch(/names Sponge\.describe, which no tag uses/);
        expect(pending.join('\n')).toMatch(/fingerprints net\/example\/Sponge\.gone\(\)V/);
    });

    it('counts a member a release moved a spelling to as named, and reports a move no tag uses', () => {
        const moved = 'net/example/Base.absorb([I)I';
        const golden = {
            names: { 'Sponge.absorb': 'net/example/Sponge.absorb([I)I' },
            sources: { 'net/example/Sponge.absorb([I)I': { '26.3': 'sha256:0' }, [moved]: { '26.4': 'sha256:1' } },
            moves: { '26.4': { 'Sponge.absorb': moved, 'Sponge.gone': moved } }
        };

        const { pending, problems } = goldenProblems(
            [{ file: 'a.ts', line: 1, spelling: 'Sponge.absorb', verified: undefined }],
            golden
        );

        expect(pending).toEqual([]);
        expect(problems).toEqual(['the golden moves Sponge.gone in 26.4, which no tag uses']);
        expect(javaSourceKeysIn(golden, 'Sponge.absorb', '26.4')).toEqual([moved]);
        expect(javaSourceKeysIn(golden, 'Sponge.absorb', '26.3')).toEqual(['net/example/Sponge.absorb([I)I']);
        expect(javaSourceKeysIn(golden, 'Sponge.gone', '26.3')).toEqual([]);
    });

    it('writes the golden with sorted keys', () => {
        const text = formatJavaSourceGolden({
            names: { b: 'k', a: 'k' },
            sources: { k: { '26.4': 'y', '26.3': 'x' } }
        });

        expect(text.indexOf('"a"')).toBeLessThan(text.indexOf('"b"'));
        expect(text.indexOf('"26.3"')).toBeLessThan(text.indexOf('"26.4"'));
    });
});

describe('resolveJavaSource', () => {
    it('resolves a simple class name, a method and a field', () => {
        expect(resolveJavaSource('Sponge.absorb', index)).toEqual({
            owner: 'net/example/Sponge',
            name: 'absorb',
            descriptor: '([I)I'
        });
        expect(resolveJavaSource('net/example/Sponge.MAX_DEPTH', index)).toEqual({
            owner: 'net/example/Sponge',
            name: 'MAX_DEPTH'
        });
    });

    it('needs a descriptor for an overloaded method, and a binary name for an ambiguous class', () => {
        expect(() => resolveJavaSource('Sponge.overload', index)).toThrow(/overloaded/);
        expect(resolveJavaSource('Sponge.overload(J)I', index).descriptor).toBe('(J)I');
        expect(() => resolveJavaSource('Water.flow', index)).toThrow(/ambiguous/);
        expect(() => resolveJavaSource('Sponge.missing', index)).toThrow(JavaSourceError);
    });

    it('passes over the bridge javac writes beside an override, unless a descriptor names it', () => {
        const absorb = sponge.methods.find((method) => method.name === 'absorb');
        if (absorb === undefined) throw new Error('the fixture has no absorb');
        const bridged: JavaClass = {
            ...sponge,
            methods: [...sponge.methods, { ...absorb, descriptor: '(Ljava/lang/Object;)I', access: ACC_BRIDGE }]
        };
        const bridgedIndex: JavaClassIndex = { names: ['net/example/Sponge'], load: () => bridged };

        expect(resolveJavaSource('Sponge.absorb', bridgedIndex).descriptor).toBe('([I)I');
        expect(resolveJavaSource('Sponge.absorb(Ljava/lang/Object;)I', bridgedIndex).descriptor).toBe(
            '(Ljava/lang/Object;)I'
        );
    });
});

describe('needsReview', () => {
    it('lets a new member and a fingerprint some release already has through', () => {
        expect(needsReview(undefined, 'sha256:a')).toBe(false);
        expect(needsReview({ '26.3': 'sha256:a' }, 'sha256:a')).toBe(false);
        expect(needsReview({ '26.3': 'sha256:a', '26.4': 'sha256:b' }, 'sha256:b')).toBe(false);
    });

    it("stops a changed fingerprint, even for a release's first stamp", () => {
        expect(needsReview({ '26.3': 'sha256:a' }, 'sha256:b')).toBe(true);
    });
});

describe('promoteJavaSourceMoves', () => {
    const golden = {
        names: {
            'Ore.spawnAfterBreak': 'net/example/Ore.spawnAfterBreak()V',
            'Menu.list': 'net/example/Menu.list(I)V',
            'Sponge.absorb': 'net/example/Sponge.absorb()V'
        },
        sources: {
            'net/example/Ore.spawnAfterBreak()V': { '26.3': 'sha256:a' },
            'net/example/DropBlock.spawnAfterBreak()V': { '26.4': 'sha256:b' },
            'net/example/Menu.list(I)V': { '26.3': 'sha256:c' },
            'net/example/Menu.list(II)V': { '26.4': 'sha256:d' },
            'net/example/Sponge.absorb()V': { '26.3': 'sha256:e', '26.4': 'sha256:e' }
        },
        moves: {
            '26.4': {
                'Ore.spawnAfterBreak': 'net/example/DropBlock.spawnAfterBreak()V',
                'Menu.list': 'net/example/Menu.list(II)V'
            }
        }
    };
    // `Ore.spawnAfterBreak` no longer resolves in 26.4; `Menu.list` does, to its new overload.
    const spell = (spelling: string, key: string) =>
        spelling === 'Ore.spawnAfterBreak' ? key.slice('net/example/'.length, key.indexOf('(')) : spelling;

    it('names each moved member by the spelling the new default resolves, and moves the old one to the old release', () => {
        const { golden: promoted, retags } = promoteJavaSourceMoves(golden, '26.4', spell);

        expect([...retags]).toEqual([['Ore.spawnAfterBreak', 'DropBlock.spawnAfterBreak']]);
        expect(promoted.names).toEqual({
            'DropBlock.spawnAfterBreak': 'net/example/DropBlock.spawnAfterBreak()V',
            'Menu.list': 'net/example/Menu.list(II)V',
            'Sponge.absorb': 'net/example/Sponge.absorb()V'
        });
        expect(promoted.moves).toEqual({
            '26.3': {
                'DropBlock.spawnAfterBreak': 'net/example/Ore.spawnAfterBreak()V',
                'Menu.list': 'net/example/Menu.list(I)V'
            }
        });
        expect(promoted.sources).toBe(golden.sources);
    });

    it('keeps every member several old spellings named when the new default merges them into one', () => {
        const merged = {
            names: {
                'A.spawnAfterBreak': 'net/example/A.spawnAfterBreak()V',
                'B.spawnAfterBreak': 'net/example/B.spawnAfterBreak()V'
            },
            sources: {
                'net/example/A.spawnAfterBreak()V': { '26.3': 'sha256:a' },
                'net/example/B.spawnAfterBreak()V': { '26.3': 'sha256:b' },
                'net/example/Drop.spawnAfterBreak()V': { '26.4': 'sha256:c' }
            },
            moves: {
                '26.4': {
                    'A.spawnAfterBreak': 'net/example/Drop.spawnAfterBreak()V',
                    'B.spawnAfterBreak': 'net/example/Drop.spawnAfterBreak()V'
                }
            }
        };
        const { golden: promoted } = promoteJavaSourceMoves(merged, '26.4', () => 'Drop.spawnAfterBreak');

        expect(promoted.names).toEqual({ 'Drop.spawnAfterBreak': 'net/example/Drop.spawnAfterBreak()V' });
        expect(promoted.moves).toEqual({
            '26.3': {
                'Drop.spawnAfterBreak': ['net/example/A.spawnAfterBreak()V', 'net/example/B.spawnAfterBreak()V']
            }
        });
        expect(javaSourceKeysIn(promoted, 'Drop.spawnAfterBreak', '26.3')).toEqual([
            'net/example/A.spawnAfterBreak()V',
            'net/example/B.spawnAfterBreak()V'
        ]);
        expect(
            goldenProblems([{ file: 'f.ts', line: 1, spelling: 'Drop.spawnAfterBreak', verified: undefined }], promoted)
        ).toEqual({ pending: [], problems: [] });
    });

    it('leaves a golden with no moves for the release as it is', () => {
        expect(promoteJavaSourceMoves(golden, '26.5', spell)).toEqual({ golden, retags: new Map() });
    });

    it('refuses to promote a release whose move lists several members, which one tag cannot name', () => {
        const merged = {
            names: golden.names,
            sources: golden.sources,
            moves: { '26.3': { 'DropBlock.spawnAfterBreak': ['net/example/A.x()V', 'net/example/B.x()V'] } }
        };
        expect(() => promoteJavaSourceMoves(merged, '26.3', spell)).toThrow(/several members/);
    });
});

describe('retagJavaLines', () => {
    const retags = new Map([
        ['Catalyst.spawnAfterBreak', 'DropBlock.spawnAfterBreak'],
        ['Sensor.spawnAfterBreak', 'DropBlock.spawnAfterBreak'],
        ['Menu.list', 'Menu.list(II)V']
    ]);
    const tagsOf = (lines: readonly string[]) =>
        lines.flatMap((text, at) => {
            const match = /(@javaSource|@javaSee) (\S+)/.exec(text);
            return match === null ? [] : [{ tag: match[1]!, line: at + 1, spelling: match[2]! }];
        });

    it('rewrites each tag of either kind to its new spelling, leaving the rest of the line', () => {
        const lines = ['/**', ' * @javaSource Menu.list', ' * @javaSee Menu.list', ' * @javaSee Sponge.absorb', ' */'];
        const result = retagJavaLines(lines, tagsOf(lines), retags);

        expect(result.lines).toEqual([
            '/**',
            ' * @javaSource Menu.list(II)V',
            ' * @javaSee Menu.list(II)V',
            ' * @javaSee Sponge.absorb',
            ' */'
        ]);
        expect(result.retagged).toEqual([
            { line: 3, from: 'Menu.list', to: 'Menu.list(II)V' },
            { line: 2, from: 'Menu.list', to: 'Menu.list(II)V' }
        ]);
    });

    it('merges two tags of one comment that become the same, keeping the lines below in place', () => {
        const lines = [
            '/**',
            ' * @javaSource Catalyst.spawnAfterBreak',
            ' * @javaSource Sensor.spawnAfterBreak',
            ' */',
            'const drop = 1;',
            '/** @javaSource Menu.list */'
        ];
        const result = retagJavaLines(lines, tagsOf(lines), retags);

        expect(result.lines).toEqual([
            '/**',
            ' * @javaSource DropBlock.spawnAfterBreak',
            ' */',
            'const drop = 1;',
            '/** @javaSource Menu.list(II)V */'
        ]);
        expect(result.retagged.map(({ line }) => line)).toEqual([6, 3, 2]);
    });
});

describe('readJavaSourceGolden', () => {
    it('reads a missing golden as empty, and passes any other read error on', () => {
        expect(readJavaSourceGolden(join(import.meta.dirname, 'no-such-golden.json'))).toEqual({
            names: {},
            sources: {}
        });
        expect(() => readJavaSourceGolden(import.meta.dirname)).toThrow(/EISDIR/);
    });

    it('reads back the moves it writes, merged ones as a list, and writes none when there are none', () => {
        const dir = mkdtempSync(join(tmpdir(), 'java-sources-'));
        const path = join(dir, 'golden.json');
        const golden = {
            names: { 'Sponge.absorb': 'k' },
            sources: { k: { '26.3': 'x' }, m: { '26.4': 'y' }, n: { '26.4': 'z' } },
            moves: { '26.4': { 'Sponge.absorb': 'm' }, '26.5': { 'Sponge.absorb': ['m', 'n'] } }
        };
        writeFileSync(path, formatJavaSourceGolden(golden));

        expect(readJavaSourceGolden(path)).toEqual(golden);
        expect(formatJavaSourceGolden({ names: golden.names, sources: golden.sources })).not.toContain('moves');
    });
});

describe('javaSourceKindCounts', () => {
    it('counts tags by verification kind, overall and per package, with plain for none', () => {
        const tag = (file: string, verified?: string) => ({ file, line: 1, spelling: 'Sponge.absorb', verified });

        expect(
            javaSourceKindCounts([
                tag('packages/features/src/a.ts'),
                tag('packages/features/src/b.ts', 'vectors'),
                tag('packages/entity-goals/src/c.ts')
            ])
        ).toEqual({
            plain: 2,
            vectors: 1,
            read: 0,
            extracted: 0,
            'features: plain': 1,
            'features: vectors': 1,
            'features: read': 0,
            'features: extracted': 0,
            'entity-goals: plain': 1,
            'entity-goals: vectors': 0,
            'entity-goals: read': 0,
            'entity-goals: extracted': 0
        });
    });
});
