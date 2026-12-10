/**
 * Checks that each package README renders into HTML that Vue can compile.
 *
 * TypeDoc copies a package's README into the package's API page, and VitePress compiles that page
 * as a Vue template. Text that GitHub shows as it is can fail that compile: a code span wrapped so a
 * line starts with `<release>` renders as an element with no end tag, and the docs build on master
 * fails. The pull request's docs job does not run for a package README, so this check, which the
 * commit gate runs on a changed README, catches it first.
 *
 *     node --import tsx check-readmes.mts
 */
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { parse } from '@vue/compiler-dom';
import { createMarkdownRenderer } from 'vitepress';

import { languages } from './site/.vitepress/languages.ts';

const docsDir = import.meta.dirname;
const repoRoot = path.resolve(docsDir, '../..');

const renderer = await createMarkdownRenderer(path.join(docsDir, 'site'), { languages });
const readmes = globSync('packages/*/README.md', { cwd: repoRoot }).sort();

let failed = 0;
for (const readme of readmes) {
    const html = await renderer.renderAsync(readFileSync(path.join(repoRoot, readme), 'utf8'));
    parse(html, {
        onError: (error) => {
            failed++;
            const line = html.split('\n')[(error.loc?.start.line ?? 1) - 1]?.trim() ?? '';
            console.error(`${readme}: ${error.message} Vue read the rendered line: ${line}`);
        }
    });
}

if (failed > 0) {
    console.error(
        'VitePress compiles these READMEs into API pages, and the docs build fails on each error above. ' +
            'Keep a code span on one line, and write a literal <tag> inside backticks.'
    );
    process.exitCode = 1;
} else {
    console.log(`${readmes.length} package READMEs render into pages Vue compiles.`);
}
