import { describe, expect, it } from 'vitest';

import type { Change, DirectoryProbe, ReadRepositoryFile } from './regenerate-plan.mts';
import {
    COMPARE_FILE_LIMIT,
    GENERATORS,
    REGENERATE_LOCAL,
    isGenerated,
    isRegenerated,
    plan,
    raiseRegeneratedAddons,
    regeneratedBy
} from './regenerate-plan.mts';

/** A repository holding only the files the generators read to decide. */
const repository =
    (files: Record<string, unknown>): ReadRepositoryFile =>
    (file) =>
        file in files ? JSON.stringify(files[file]) : undefined;

const committed = repository({
    'tools/docs/facts-inputs.json': {
        files: ['packages/prismarine/src/world/LevelRegistry.ts', 'addons/tps-bar/manifest.json'],
        listings: ['addons'],
        trees: ['packages/errors/src'],
        globs: ['docs/**/*.md']
    },
    'scripts/barrel-baseline.json': { 'packages/auth/src/index.ts': { noBarrelFile: 1 } },
    'scripts/landmines-baseline.json': { 'packages/auth/src/a.test.ts': { 'landmines/no-test-doubles': 1 } },
    'scripts/jsdoc-baseline.json': ['packages/auth/src/ClientData.ts exported interface `AnimatedImage`'],
    'scripts/java-sources-baseline.json': { 'packages/advancements/src/events.ts': { untaggedJavaCitation: 1 } }
});

/** Every directory the tests name exists at both ends unless listed as new. */
const probeWith =
    (created: readonly string[] = []): DirectoryProbe =>
    async (directory, side) =>
        side === 'head' || !created.includes(directory);

const modified = (filename: string, patch = '@@ -1 +1 @@\n-a\n+b'): Change => ({ filename, status: 'modified', patch });

const planOf = (changes: readonly Change[], probe = probeWith()) => plan(changes, committed, probe);

describe('plan', () => {
    it('selects nothing for a change no generator reads', async () => {
        expect(await planOf([modified('packages/prismarine/src/entity/Pig.ts')])).toEqual([]);
    });

    it('selects the facts for a file they read', async () => {
        expect(await planOf([modified('packages/prismarine/src/world/LevelRegistry.ts')])).toEqual(['facts']);
    });

    it('selects the facts for a new addon, a new error module and nothing for a new file in an existing addon', async () => {
        const added = (filename: string): Change => ({ filename, status: 'added', patch: '@@ -0,0 +1 @@\n+x' });

        expect(await planOf([added('addons/new-addon/src/main.ts')], probeWith(['addons/new-addon']))).toEqual([
            'facts'
        ]);
        expect(await planOf([added('packages/errors/src/world/chunks.ts')])).toEqual(['facts']);
        expect(await planOf([added('addons/tps-bar/src/extra.ts')])).toEqual([]);
    });

    it('selects the facts when Markdown adds a marker, and not when only a value changes', async () => {
        const marker = modified('docs/guide/running.md', '@@ -1 +1 @@\n-Port\n+Port <!-- fact:port -->1<!-- /fact -->');
        const value = modified(
            'docs/guide/running.md',
            '@@ -1 +1 @@\n-Port <!-- fact:port -->1<!-- /fact -->\n+Port <!-- fact:port -->2<!-- /fact -->'
        );

        expect(await planOf([marker])).toEqual(['facts']);
        expect(await planOf([value])).toEqual([]);
    });

    it('selects a baseline only for a file it counts', async () => {
        expect(await planOf([modified('packages/auth/src/index.ts')])).toEqual(['barrels']);
        expect(await planOf([modified('packages/auth/src/ClientData.ts')])).toEqual(['jsdoc']);
        expect(
            await planOf([
                {
                    filename: 'packages/auth/src/b.test.ts',
                    previous_filename: 'packages/auth/src/a.test.ts',
                    status: 'renamed',
                    changes: 0
                }
            ])
        ).toEqual(['landmines']);
    });

    it('selects the Java golden when a line adds or removes a tag, and when a code file has no patch', async () => {
        const tagged = modified('packages/prismarine/src/entity/Pig.ts', '@@ -1 +1,2 @@\n+ * @javaSource Pig.tick()V');
        const untagged = modified('packages/prismarine/src/entity/Pig.ts', '@@ -1 +1 @@\n-tick\n+tick()');

        expect(await planOf([tagged])).toEqual(['java-sources']);
        expect(await planOf([untagged])).toEqual([]);
        expect(await planOf([{ filename: 'packages/prismarine/src/entity/Pig.ts', status: 'removed' }])).toEqual([
            'java-sources'
        ]);
    });

    it('selects the launch configurations and the facts for an addon manifest', async () => {
        expect(await planOf([modified('addons/tps-bar/manifest.json')])).toEqual(['facts', 'launch']);
    });

    it('selects a generator when its own code changes', async () => {
        expect(await planOf([modified('scripts/check-jsdoc.mts')])).toEqual(['jsdoc']);
    });

    it('selects every generator for the lockfile, and for a comparison GitHub cut short', async () => {
        const all = GENERATORS.map(({ id }) => id);
        const many = Array.from({ length: COMPARE_FILE_LIMIT }, (_, index) => modified(`docs/notes/${index}.txt`));

        expect(await planOf([modified('pnpm-lock.yaml')])).toEqual(all);
        expect(await planOf(many)).toEqual(all);
    });

    it("selects nothing for the workflow's own commit", async () => {
        const own = [
            modified(
                'docs/guide/running.md',
                '@@ -1 +1 @@\n-<!-- fact:port -->1<!-- /fact -->\n+<!-- fact:port -->2<!-- /fact -->'
            ),
            modified('tools/docs/facts-inputs.json'),
            modified('scripts/barrel-baseline.json'),
            modified('packages/parity/goldens/java-sources.json'),
            modified('.vscode/launch.json')
        ];

        expect(await planOf(own)).toEqual([]);
    });
});

describe('isGenerated', () => {
    it('owns the generated files and nothing else', () => {
        expect(isGenerated('scripts/landmines-baseline.json')).toBe(true);
        expect(isGenerated('docs/guide/running.md')).toBe(true);
        expect(isGenerated('scripts/check-landmines.mts')).toBe(false);
        expect(isGenerated('packages/parity/goldens/behavior-gaps.json')).toBe(false);
    });
});

describe('regeneratedBy', () => {
    const ids = (line: string) => regeneratedBy(line).map(({ id }) => id);

    it('names the generators a command line runs', () => {
        expect(ids('pnpm run docs:facts')).toEqual(['facts']);
        expect(ids('cd tools/docs && node --import tsx facts-cli.mts --write')).toEqual(['facts']);
        expect(ids('node scripts/check-barrels.mts --update && node scripts/check-landmines.mts --update')).toEqual([
            'barrels',
            'landmines'
        ]);
        expect(ids('node scripts/check-java-sources.mts --update-baseline')).toEqual(['java-citations']);
        expect(ids('pnpm --filter @jsprismarine/bedrock-data run java:sources --update')).toEqual(['java-sources']);
        expect(ids('node scripts/script-debug-server.mts --update')).toEqual(['launch']);
    });

    it('leaves checks, quoted text, reviewed restamps and an explicit local run alone', () => {
        expect(ids('node scripts/check-barrels.mts')).toEqual([]);
        expect(ids('pnpm run lint:docs-facts')).toEqual([]);
        expect(ids('git com' + 'mit -m "docs: say pnpm run docs:facts is automatic"')).toEqual([]);
        expect(ids('pnpm --filter @jsprismarine/bedrock-data run java:sources --update --reviewed Mth.floor')).toEqual(
            []
        );
        expect(ids('pnpm --filter @jsprismarine/bedrock-data run java:sources --update --java 26.4')).toEqual([]);
        expect(ids(`${REGENERATE_LOCAL} pnpm run docs:facts`)).toEqual([]);
    });
});

describe('raiseRegeneratedAddons', () => {
    const manifest = [
        '{',
        '    "header": { "name": "Hub", "version": [1, 0, 0] },',
        '    "modules": [{ "type": "script", "version": [1, 0, 0] }],',
        '    "dependencies": [{ "module_name": "@minecraft/server", "version": "2.11.0" }]',
        '}',
        ''
    ].join('\n');

    const raise = (changed: readonly string[]) => {
        const written = new Map<string, string>();
        const raised = raiseRegeneratedAddons(
            changed,
            (file) => (file === 'addons/hub/manifest.json' ? manifest : undefined),
            (file, text) => written.set(file, text)
        );
        return { raised, written };
    };

    it('raises the header and module versions of an addon whose README the facts rewrote', () => {
        const { raised, written } = raise(['addons/hub/README.md', 'tools/docs/facts-inputs.json']);
        expect(raised).toEqual(['addons/hub/manifest.json']);
        expect(written.get('addons/hub/manifest.json')).toBe(manifest.replaceAll('[1, 0, 0]', '[1, 0, 1]'));
    });

    it('leaves an addon alone when the run changed nothing it packs', () => {
        expect(raise(['docs/addons/README.md', '.vscode/launch.json']).raised).toEqual([]);
    });

    it('lets the verify step accept a raised manifest only beside the generated file that raised it', () => {
        const changed = ['addons/hub/README.md', 'addons/hub/manifest.json'];
        expect(isRegenerated('addons/hub/manifest.json', changed)).toBe(true);
        expect(isRegenerated('addons/hub/manifest.json', ['addons/hub/manifest.json'])).toBe(false);
    });
});
