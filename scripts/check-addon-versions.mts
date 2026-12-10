/**
 * Fails when a change reaches what an addon packs but leaves its manifest header version as it was.
 *
 * An installed addon is locked to its version's hash, so the release refuses to publish a version
 * again with other contents (`PublishedVersionChanged`), and the Addons job on master fails. That
 * check needs the published index, so it runs only after the push. This one runs before: it reads
 * which addon files differ from the lint base, the way `lint-changed.mts` does, and compares each
 * touched addon's header version with the one at the merge base with master, so several commits on
 * one branch share one raise.
 *
 * Every file in an addon's folder reaches its pack or its listing except the ones that only build
 * its scripts. `src` stays out of the pack too, but it compiles into the packed `scripts`, so a
 * change to it counts.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { changedFiles, mergeBase } from './lint-changed.mts';

/**
 * The top-level entries of an addon's folder that change neither its pack nor its listing:
 * `@jsprismarine/addon-tools`'s `ADDON_SOURCE_ENTRIES` without `src`. Plain Node cannot load that
 * package's source, so the list is kept here, and the test holds it equal to the package's.
 */
export const BUILD_ONLY: ReadonlySet<string> = new Set(['package.json', 'tsconfig.json', 'turbo.json', 'node_modules']);

/** The addon a changed path packs into, or `undefined` for a path no pack or listing reads. */
export const packedAddon = (file: string): string | undefined => {
    const [root, addon, entry] = file.split('/');
    if (root !== 'addons' || addon === undefined || entry === undefined || BUILD_ONLY.has(entry)) return undefined;
    return addon;
};

/** A manifest's header version as `1.0.3`, or `undefined` when the text has none. */
export const headerVersion = (manifest: string): string | undefined => {
    try {
        // Parsed JSON boundary: the manifest's shape is the addon's own; only the header version is read.
        const parsed = JSON.parse(manifest) as { header?: { version?: unknown } };
        const version = parsed.header?.version;
        return Array.isArray(version) ? version.join('.') : typeof version === 'string' ? version : undefined;
    } catch {
        return undefined;
    }
};

/**
 * A manifest's text with its header version, and every module version equal to it, raised by a
 * patch. The text is edited in place, so the file keeps the layout Prettier gave it.
 *
 * @param manifest - The manifest's text.
 * @returns The raised text, or `undefined` when the header has no `[major, minor, patch]` version.
 */
export const raisePatchVersion = (manifest: string): string | undefined => {
    const version = headerVersion(manifest);
    const parts = version?.split('.').map(Number);
    if (parts?.length !== 3 || parts.some((part) => !Number.isInteger(part))) return undefined;
    const [major = 0, minor = 0, patch = 0] = parts;
    const current = new RegExp(`("version":\\s*\\[\\s*${major}\\s*,\\s*${minor}\\s*,\\s*)${patch}(\\s*\\])`, 'g');
    const raised = manifest.replace(current, (_match, open: string, close: string) => `${open}${patch + 1}${close}`);
    return raised === manifest ? undefined : raised;
};

/** The text of a file at a commit, or `undefined` when the commit has no such file. */
const showAt = (root: string, commit: string, file: string): string | undefined => {
    const result = spawnSync('git', ['show', `${commit}:${file}`], { cwd: root, encoding: 'utf8' });
    return result.status === 0 ? result.stdout : undefined;
};

if (import.meta.main) {
    const root = path.resolve(import.meta.dirname, '..');
    const changed = changedFiles(root);
    const base = mergeBase(root);
    if (changed === undefined || base === undefined) {
        console.log('Git cannot list the changes, so no addon version is checked.');
        process.exit(0);
    }
    const addons = [...new Set(changed.flatMap((file) => packedAddon(file) ?? []))].sort();
    const unraised = addons.flatMap((addon) => {
        const manifest = `addons/${addon}/manifest.json`;
        if (!existsSync(path.join(root, manifest))) return [];
        const before = showAt(root, base, manifest);
        // An addon new since the base has no published version to collide with.
        if (before === undefined) return [];
        const version = headerVersion(readFileSync(path.join(root, manifest), 'utf8'));
        return version !== undefined && version === headerVersion(before) ? [{ addon, version }] : [];
    });
    if (unraised.length > 0) {
        console.error(
            [
                'These addons changed what they pack or list, but their manifest header version did not',
                'change since the merge base with master. A published version never changes, so the',
                'release would refuse it. Raise the header and module versions in each manifest.json:',
                ...unraised.map(({ addon, version }) => `  addons/${addon}: still ${version}`)
            ].join('\n')
        );
        process.exit(1);
    }
    console.log(`Every changed addon raised its version (${addons.length} changed).`);
}
