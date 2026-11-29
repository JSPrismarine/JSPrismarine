/**
 * The shape of Prismarine's exports map: it names modules, and the published map is the part of
 * the workspace map a consumer may import. `pnpm run lint:barrels` keeps barrels and `export *`
 * out of the package.
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { allDocumentedSubpaths, unpublishedSubpaths } from '../../../scripts/documented-subpaths.mts';
import pkg from '../package.json' with { type: 'json' };

/** The package directory. */
const PACKAGE = new URL('../', import.meta.url);

/** The repository root. */
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

describe('Prismarine', () => {
    it('exports no pattern', () => {
        const keys = [...Object.keys(pkg.exports), ...Object.keys(pkg.publishConfig.exports)];
        expect(keys.filter((key) => key.includes('*'))).toEqual([]);
    });

    it('points each workspace entry at a source module that exists', () => {
        const missing = Object.entries(pkg.exports).flatMap(([key, target]) => {
            const source = typeof target === 'string' ? target : target.default;
            return existsSync(new URL(source, PACKAGE)) ? [] : [key];
        });
        expect(missing).toEqual([]);
    });

    it('publishes only workspace entries, each a built module', () => {
        const workspace = new Map<string, unknown>(Object.entries(pkg.exports));
        const unbuilt = Object.entries(pkg.publishConfig.exports).flatMap(([key, target]) => {
            const entry = workspace.get(key);
            if (typeof target === 'string') return entry === target ? [] : [key];
            const dist =
                typeof entry === 'object' && entry !== null && 'jsprismarine:dist' in entry
                    ? entry['jsprismarine:dist']
                    : undefined;
            return dist === target.import ? [] : [key];
        });
        expect(unbuilt).toEqual([]);
        expect(Object.keys(pkg.publishConfig.exports)).toContain('.');
    });

    // A changeset or guide that names an import path a consumer then cannot resolve is a broken
    // promise: `about` was documented by its changeset and missing from the published map.
    it('publishes every subpath the changesets and guides name', () => {
        expect(allDocumentedSubpaths(ROOT)).toContain('./about');
        expect(unpublishedSubpaths(ROOT)).toEqual([]);
    });
});
