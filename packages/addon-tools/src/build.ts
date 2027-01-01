import { existsSync } from 'node:fs';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { AddonToolsErrors } from '@jsprismarine/errors/addon-tools';

import { readZip } from '@jsprismarine/packs/zip';

import type { Addon, AddonListingFiles, AddonPack } from './addon';
import {
    ADDON_ICON_SOURCE_FILE,
    addonIndexEntry,
    addonListingFiles,
    listingFileList,
    packAddon,
    readAddon
} from './addon';
import type { AddonIndex, AddonIndexEntry } from './addonIndex';
import { compileAddon } from './compile';
import { hasFacts, samePackOutsideFacts, sameReadmeOutsideFacts } from './readmeFacts';
import { readAddonCommands } from './scriptCommands';
import { sha256Of } from './sha256';
import { fileUrl } from './url';
import {
    ADDON_INDEX_BACKUP_FILE,
    ADDON_INDEX_FILE,
    ADDON_RELEASE_TAG,
    mergeAddonIndex,
    parseAddonIndex,
    serializeAddonIndex
} from './addonIndex';

/**
 * Where a GitHub repository's addon release serves its files from.
 * @param repository - `<owner>/<repo>`.
 */
export const releaseDownloadUrl = (repository: string): string =>
    `https://github.com/${repository}/releases/download/${ADDON_RELEASE_TAG}`;

/** Downloads one of a release's index files, or undefined when the release does not have it. */
const fetchIndexFile = async (url: string, fetcher: typeof fetch): Promise<AddonIndex | undefined> => {
    let response: Response;
    try {
        response = await fetcher(url);
    } catch (cause) {
        throw new AddonToolsErrors.PublishedIndexUnavailable({ url, status: 'no response' }, { cause });
    }
    if (response.status === 404) return undefined;
    if (!response.ok) throw new AddonToolsErrors.PublishedIndexUnavailable({ url, status: response.status });

    let value: unknown;
    try {
        value = await response.json();
    } catch (cause) {
        throw new AddonToolsErrors.InvalidAddonIndex({ problem: `${url} is not JSON` }, { cause });
    }
    return parseAddonIndex(value);
};

/**
 * Downloads the index a release publishes. When the release has no `index.json` but has the
 * {@link ADDON_INDEX_BACKUP_FILE} a failed upload left, it reads that instead, so a build after
 * the failure keeps every published version.
 *
 * @param baseUrl - Where the release's files download from, as {@link releaseDownloadUrl} gives.
 * @param fetcher - What downloads it; the global `fetch` unless a caller routes requests itself.
 * @returns The index, or undefined when the release has neither file yet.
 * @throws {InvalidAddonIndexError} When the index does not follow the schema.
 */
export const fetchPublishedIndex = async (
    baseUrl: string,
    fetcher: typeof fetch = fetch
): Promise<AddonIndex | undefined> =>
    (await fetchIndexFile(fileUrl(baseUrl, ADDON_INDEX_FILE), fetcher)) ??
    (await fetchIndexFile(fileUrl(baseUrl, ADDON_INDEX_BACKUP_FILE), fetcher));

/** Options for {@link buildAddons}. */
export interface BuildAddonsOptions {
    /** The folder that holds one folder per addon. */
    readonly addonsDirectory: string;
    /** Where the packs and `index.json` are written. */
    readonly outDirectory: string;
    /** Where the release serves its files from, an `https:` URL. */
    readonly baseUrl: string;
    /** The index already published, merged with the build's entries; none before a first release. */
    readonly published?: AddonIndex;
    /** What downloads a published pack or README to compare; the global `fetch` unless a caller routes requests itself. */
    readonly fetcher?: typeof fetch;
}

/** What {@link buildAddons} wrote. */
export interface BuildAddonsResult {
    /** The index written to `index.json`: the published one plus every addon built. */
    readonly index: AddonIndex;
    /** One entry for each addon built, in name order. */
    readonly built: readonly AddonIndexEntry[];
    /** The built entries the published index lacks: the packs a release has to upload. */
    readonly added: readonly AddonIndexEntry[];
    /** The listing files of the added entries, in index order: what a release uploads beside their packs. */
    readonly addedListingFiles: readonly string[];
    /** Each addon whose commands could not be read, and why. Its listing goes without them. */
    readonly warnings: readonly string[];
}

/**
 * Reads and checks every addon in a folder with `readAddon`, in name order. Every folder directly
 * under `addonsDirectory` is an addon, except those whose names start with a dot; files there,
 * such as a README, are skipped.
 *
 * @throws {InvalidAddonError} When an addon is invalid.
 */
export const readAddons = async (addonsDirectory: string): Promise<Addon[]> => {
    const addons: Addon[] = [];
    for (const folder of await addonFolders(addonsDirectory)) addons.push(await readAddon(folder));
    return addons;
};

/**
 * Compiles every TypeScript addon in a folder with `compileAddon`, in name order, so that
 * {@link readAddons} reads scripts built from the current sources.
 *
 * @throws {InvalidAddonError} `AddonCompileFailed` when an addon's scripts do not compile.
 */
export const compileAddons = async (addonsDirectory: string): Promise<void> => {
    for (const folder of await addonFolders(addonsDirectory)) await compileAddon(folder);
};

/** The addons' folders in a folder of addons: each folder whose name starts with no dot, in name order. */
const addonFolders = async (addonsDirectory: string): Promise<string[]> =>
    (await readdir(addonsDirectory, { withFileTypes: true }))
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
        .map((entry) => entry.name)
        .sort()
        .map((folder) => path.join(addonsDirectory, folder));

/** Downloads a file a release published. */
const downloadPublished = async (url: string, fetcher: typeof fetch): Promise<Uint8Array> => {
    let response: Response;
    try {
        response = await fetcher(url);
    } catch (cause) {
        throw new AddonToolsErrors.PublishedFileUnavailable({ url, status: 'no response' }, { cause });
    }
    if (!response.ok) throw new AddonToolsErrors.PublishedFileUnavailable({ url, status: response.status });
    return new Uint8Array(await response.arrayBuffer());
};

/** One addon as a build packed it. */
interface BuiltAddon {
    readonly addon: Addon;
    readonly pack: AddonPack;
    readonly files: AddonListingFiles;
}

/**
 * Keeps the published pack and README of a version whose build differs from them only in its
 * README's docs-fact values, or in the drawing of its icon, which packs once held. Master's Regenerate workflow fills those values after the version may
 * already be published, so the committed README can change under a published version without the
 * addon changing. Each file whose hash differs from the published one is downloaded and compared
 * with the facts' values emptied; when that is the only difference, the published bytes replace
 * the built ones, so the entry keeps its hashes. An addon with neither facts nor a drawing
 * downloads nothing. Any other difference is left for
 * {@link mergeAddonIndex} to refuse.
 *
 * @throws {Error} `PublishedFileUnavailable` when a file to compare cannot be downloaded.
 */
const keepPublishedFiles = async (
    built: BuiltAddon,
    published: AddonIndexEntry,
    hasDrawing: boolean,
    fetcher: typeof fetch
): Promise<BuiltAddon> => {
    let { pack, files } = built;
    // Without a fact in the README, nothing is left out of the comparison, so a hash that differs is a change.
    // A drawing of the icon in the folder was in packs of versions published before the tools left it out.
    if (!hasFacts(files.readme.bytes) && !hasDrawing) return built;
    if (published.sha256 !== pack.sha256) {
        const bytes = await downloadPublished(published.url, fetcher);
        const packed = new Map([...readZip(bytes)].filter(([file]) => file !== ADDON_ICON_SOURCE_FILE));
        if (sha256Of(bytes) === published.sha256 && samePackOutsideFacts(built.addon.files, packed))
            pack = { ...pack, bytes, sha256: published.sha256 };
    }
    const readme = published.listing?.readme;
    if (readme && readme.sha256 !== files.readme.sha256) {
        const bytes = await downloadPublished(readme.url, fetcher);
        if (sha256Of(bytes) === readme.sha256 && sameReadmeOutsideFacts(files.readme.bytes, bytes))
            files = { ...files, readme: { ...files.readme, bytes, sha256: readme.sha256 } };
    }
    return { ...built, pack, files };
};

/**
 * Builds every addon in a folder: compiles the TypeScript ones with {@link compileAddons}, reads
 * them with {@link readAddons}, merges their entries into the published index, then writes each
 * pack into the output folder as `<name>-<version>.mcpack`, its listing files beside it, and
 * `index.json`. Each listing records the commands the addon's scripts register, read with
 * `readAddonCommands`; an addon whose commands cannot be read is built without them, and the
 * result's warnings say why. A version already published whose build differs only in its README's
 * docs-fact values keeps its published pack and README, downloaded through `fetcher`. A build it
 * refuses writes nothing to the output folder, so it keeps the last good build.
 *
 * @throws {InvalidAddonError} When an addon is invalid or does not compile, or a built version is
 * published with other contents.
 * @throws {TypeError} `InvalidBaseUrl` when the base URL is not an `https:` URL.
 */
export const buildAddons = async (options: BuildAddonsOptions): Promise<BuildAddonsResult> => {
    const { addonsDirectory, outDirectory, baseUrl, published, fetcher = fetch } = options;
    if (!URL.canParse(baseUrl) || new URL(baseUrl).protocol !== 'https:')
        throw new AddonToolsErrors.InvalidBaseUrl({ url: baseUrl });

    await compileAddons(addonsDirectory);
    const warnings: string[] = [];
    const publishedEntries = new Map(
        (published?.addons ?? []).map((entry) => [`${entry.name}@${entry.version}`, entry])
    );
    const packs = [];
    for (const addon of await readAddons(addonsDirectory)) {
        const read = await readAddonCommands(addon);
        if ('problem' in read)
            warnings.push(`${addon.name}: its commands are left out of its listing, as ${read.problem}`);
        const built: BuiltAddon = { addon, pack: packAddon(addon), files: addonListingFiles(addon) };
        const existing = publishedEntries.get(`${addon.name}@${addon.version}`);
        packs.push({
            ...(existing
                ? await keepPublishedFiles(
                      built,
                      existing,
                      existsSync(path.join(addonsDirectory, addon.name, ADDON_ICON_SOURCE_FILE)),
                      fetcher
                  )
                : built),
            commands: 'commands' in read ? read.commands : undefined
        });
    }
    const built = packs.map(({ addon, pack, files, commands }) =>
        addonIndexEntry(addon, pack, baseUrl, files, commands)
    );
    const { index, added } = mergeAddonIndex(published, built);

    await mkdir(outDirectory, { recursive: true });
    for (const { pack, files } of packs) {
        await writeFile(path.join(outDirectory, pack.fileName), pack.bytes);
        for (const file of listingFileList(files)) await writeFile(path.join(outDirectory, file.fileName), file.bytes);
    }
    await writeFile(path.join(outDirectory, ADDON_INDEX_FILE), serializeAddonIndex(index));

    const addedKeys = new Set(added.map(({ name, version }) => `${name}@${version}`));
    const addedListingFiles = packs
        .filter(({ addon }) => addedKeys.has(`${addon.name}@${addon.version}`))
        .flatMap(({ files }) => listingFileList(files).map((file) => file.fileName));
    return { index, built, added, addedListingFiles, warnings };
};
