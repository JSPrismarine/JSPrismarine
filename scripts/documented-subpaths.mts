/**
 * Finds the `@jsprismarine/prismarine/<path>` imports that the changesets, the guides and the
 * package README name but the published exports map lacks.
 *
 * The workspace `exports` map is wider than `publishConfig.exports`: it lists modules the
 * monorepo imports that npm consumers cannot. A changeset that names one of those promises an
 * import that fails once the package is published. `exportsMap.test.ts` runs the check, and
 * `check-changesets.mts` runs it too, so the commit gate blocks a changeset that names one.
 */
import fs from 'node:fs';
import path from 'node:path';

/** The test that runs {@link unpublishedSubpaths}, relative to the repository root. */
export const EXPORTS_MAP_TEST = 'packages/prismarine/src/exportsMap.test.ts';

/** The package whose published map the documented paths must resolve in. */
const PACKAGE_DIR = 'packages/prismarine';

/** The directories whose Markdown files name import paths a consumer should use. */
const DOCUMENTED_DIRS: readonly string[] = ['.changeset', 'docs/guide'];

/** The package README, which names import paths too. */
const README = `${PACKAGE_DIR}/README.md`;

/**
 * Whether a change to a file can change the result of {@link unpublishedSubpaths}.
 *
 * @param file - A path relative to the repository root, with forward slashes.
 */
export const readsDocumentedSubpaths = (file: string): boolean =>
    file === README ||
    file === `${PACKAGE_DIR}/package.json` ||
    file === 'scripts/documented-subpaths.mts' ||
    (file.endsWith('.md') && DOCUMENTED_DIRS.some((dir) => file.startsWith(`${dir}/`)));

// A line that says a path is gone, removed or no longer an entry point names it so that a
// consumer stops importing it, which is the opposite of a promise to resolve it.
const RETIRED = /\b(gone|removed|no longer)\b/;

const SUBPATH = /@jsprismarine\/prismarine\/([A-Za-z0-9_/.-]+[A-Za-z0-9_])/g;

/**
 * Every `@jsprismarine/prismarine/<path>` the pages tell a consumer to import, as the `./<path>`
 * key the published map would need, sorted and without duplicates.
 *
 * @param pages - The Markdown pages' text.
 */
export const documentedSubpaths = (pages: readonly string[]): string[] => {
    const paths = pages.flatMap((page) =>
        page
            .split('\n')
            .filter((line) => !RETIRED.test(line))
            .flatMap((line) => [...line.matchAll(SUBPATH)].map((match) => `./${match[1]}`))
    );
    return [...new Set(paths)].sort();
};

/** A documented subpath, and the page relative to the repository root that names it. */
export interface UnpublishedSubpath {
    subpath: string;
    page: string;
}

/** The Markdown pages {@link documentedSubpaths} reads, by path relative to the repository root. */
const documentedPages = (root: string): Map<string, string> => {
    const pages = new Map<string, string>();
    for (const dir of DOCUMENTED_DIRS) {
        const files = fs.readdirSync(path.join(root, dir), { recursive: true, encoding: 'utf8' });
        for (const file of files.filter((name) => name.endsWith('.md')).sort()) {
            const page = path.posix.join(dir, file.split(path.sep).join('/'));
            pages.set(page, fs.readFileSync(path.join(root, page), 'utf8'));
        }
    }
    pages.set(README, fs.readFileSync(path.join(root, README), 'utf8'));
    return pages;
};

/** The keys of the package's published exports map. */
const publishedSubpaths = (root: string): Set<string> => {
    // Parsed JSON: the manifest's shape is the package's own, checked by the exports map tests.
    const manifest = JSON.parse(fs.readFileSync(path.join(root, PACKAGE_DIR, 'package.json'), 'utf8')) as {
        publishConfig: { exports: Record<string, unknown> };
    };
    return new Set(Object.keys(manifest.publishConfig.exports));
};

/**
 * The documented subpaths the published exports map lacks, each with the page that names it.
 *
 * @param root - The repository root.
 */
export const unpublishedSubpaths = (root: string): UnpublishedSubpath[] => {
    const published = publishedSubpaths(root);
    return [...documentedPages(root)].flatMap(([page, text]) =>
        documentedSubpaths([text])
            .filter((subpath) => !published.has(subpath))
            .map((subpath) => ({ subpath, page }))
    );
};

/** Every documented subpath, across all the pages. */
export const allDocumentedSubpaths = (root: string): string[] =>
    documentedSubpaths([...documentedPages(root).values()]);
