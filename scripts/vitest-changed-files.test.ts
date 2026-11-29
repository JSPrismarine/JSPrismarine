import { describe, expect, it } from 'vitest';

import { EXPORTS_MAP_TEST } from './documented-subpaths.mts';
import { JAVA_TRANSCRIPTIONS_TEST, packagesToRerun, testsToRerun } from './vitest-changed-files.ts';

const roots = ['packages/raknet', 'packages/server', 'tools/client-e2e', 'packages/server/fixtures/pack'];

describe('packagesToRerun', () => {
    it('leaves a changed module to the import graph', () => {
        expect(packagesToRerun(['packages/raknet/src/Session.ts', 'packages/server/src/cli.mts'], roots)).toEqual([]);
    });

    it.each([
        'packages/raknet/package.json',
        'packages/raknet/tsconfig.test.json',
        'packages/raknet/vite.config.ts',
        'packages/raknet/vitest.config.ts',
        'packages/raknet/README.md',
        'packages/raknet/goldens/frames.json'
    ])('reruns the package that owns %s', (file) => {
        expect(packagesToRerun([file], roots)).toEqual(['packages/raknet']);
    });

    it('names each package once', () => {
        const changed = [
            'packages/raknet/package.json',
            'packages/raknet/tsconfig.json',
            'tools/client-e2e/cinnabar.json'
        ];

        expect(packagesToRerun(changed, roots)).toEqual(['packages/raknet', 'tools/client-e2e']);
    });

    it('gives a file to the innermost package that holds it', () => {
        expect(packagesToRerun(['packages/server/fixtures/pack/manifest.json'], roots)).toEqual([
            'packages/server/fixtures/pack'
        ]);
    });

    it('ignores a file outside every package', () => {
        expect(packagesToRerun(['package.json', 'docs/guide/running.md', 'packages/README.md'], roots)).toEqual([]);
    });
});

describe('testsToRerun', () => {
    it('selects java.transcriptions for a package source file, whose tags it reads from disk', () => {
        expect(testsToRerun(['packages/block-behaviors/src/families/ground.ts'])).toEqual([JAVA_TRANSCRIPTIONS_TEST]);
    });

    it('selects nothing for a test, a generated file or a file outside the scan', () => {
        expect(
            testsToRerun([
                'packages/block-behaviors/src/families/ground.test.ts',
                'packages/bedrock-data/src/generated/item_table.ts',
                'packages/parity/src/javaClassFile.ts',
                'tools/docs/facts.mts',
                'docs/plans/java-transcriptions.md'
            ])
        ).toEqual([]);
    });

    it.each(['.changeset/java-light.md', 'docs/guide/addons/install.md', 'packages/prismarine/README.md'])(
        'selects the exports map test for %s, whose import paths it reads from disk',
        (file) => {
            expect(testsToRerun([file])).toEqual([EXPORTS_MAP_TEST]);
        }
    );
});
