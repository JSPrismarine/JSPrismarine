/**
 * Prints the parity test files a run on the Java preview plays, one path per line, relative to the
 * repository root: every file that declares a family in `PREVIEW_FAMILIES`.
 *
 * ```
 * node packages/parity/scripts/preview-files.ts
 * ```
 *
 * CI hands the list to Vitest with `JSP_JAVA_RELEASE` set to the preview, so the families and the
 * files that run them have one source, `src/families.ts`.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FAMILIES, PREVIEW_FAMILIES } from '../src/families.ts';

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = join(packageRoot, '..', '..');
const sourceRoot = join(packageRoot, 'src');

/** The `FAMILIES` keys of the families the preview plays, as a test file spells them. */
const previewKeys = new Set(
    Object.entries(FAMILIES)
        .filter(([, family]) => PREVIEW_FAMILIES.includes(family))
        .map(([key]) => key)
);

/** A family a file declares with `describeFamily(FAMILIES.<key>, ...)`. */
const DECLARED = /describeFamily\(\s*FAMILIES\.(\w+)/g;

const files = readdirSync(sourceRoot)
    .filter((name) => name.endsWith('.test.ts'))
    .filter((name) =>
        [...readFileSync(join(sourceRoot, name), 'utf-8').matchAll(DECLARED)].some((match) =>
            previewKeys.has(match[1] ?? '')
        )
    )
    .map((name) => relative(repositoryRoot, join(sourceRoot, name)))
    .sort();

for (const file of files) console.log(file);
