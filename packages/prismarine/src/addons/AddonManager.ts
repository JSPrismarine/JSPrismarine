import { lstat, mkdir, readdir, readFile, realpath, rm, stat, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { addonVersionsInRange, isAddonName, satisfiesAddonRange } from '@jsprismarine/addon-tools/addonIndex';
import { fetchPublishedIndex, releaseDownloadUrl } from '@jsprismarine/addon-tools/build';
import { PrismarineAddonErrors } from '@jsprismarine/errors/prismarine/addon';

import type { AddonGraph, AddonRange } from './addonDependencies';
import {
    addonIdOf,
    dependentsOf,
    describeCycle,
    describeRanges,
    edgesOf,
    findCycle,
    neededKeys,
    rangesOn
} from './addonDependencies';
import type {
    AddonRequest,
    AddonsFile,
    AddonsLockFile,
    LockedAddon,
    LockedDependencies,
    LockedWorld
} from './addonFiles';
import {
    ADDONS_DIRECTORY,
    ADDONS_FILE,
    ADDONS_LOCK_FILE,
    isPathLock,
    isSourceLock,
    readAddonFiles,
    writeAddonFiles
} from './addonFiles';
import type { ArchiveWorld, InstalledPack, PackSummary, SkippedMember } from './addonPack';
import {
    downloadPack,
    httpsFetch,
    messageOf,
    readInstalledPacks,
    refuseEditorProject,
    releaseOf,
    removeAddonFolder,
    serverMeets,
    sha256Of,
    summarizeFiles,
    summarizeFolder,
    unpackArchive,
    writePackFolder
} from './addonPack';
import { isPackFile, keyOfDroppedPack, parseAddonSpec } from './addonSpec';
import { contentKeyFileOf } from '../resourcePacks/contentKey';
import { SerialQueue } from '../utils/serialQueue';
import { readFileIfPresent } from '../utils/readFileIfPresent';

/** Where the installer writes what it does. */
export interface AddonLog {
    info(message: string): void;
    warn(message: string): void;
    error(message: string): void;
}

/** What an {@link AddonManager} needs from the server. */
export interface AddonManagerOptions {
    /** The server's folder, which holds `config.json`, the two addon files and `addons/`. */
    readonly directory: string;
    /** What a relative path given to `install` is relative to; the server's folder when absent. */
    readonly cwd?: string;
    /** The server's version, which an addon's `minServer` is checked against. */
    readonly serverVersion: string;
    /**
     * Every download goes through it, wrapped so each request stays on `https:` and has a
     * deadline; the global `fetch` when absent.
     */
    readonly fetch?: typeof fetch;
    readonly log: AddonLog;
    /**
     * Loads the pack list again after an install, an update or a removal changed it, or when a
     * sync asked for it. `restart` says an addon changed, so each pack's manifest must be read
     * again rather than the scripts reloaded in place.
     */
    readonly reload?: (options: { readonly restart: boolean }) => Promise<void>;
    /**
     * Imports a world an archive holds as a level of the server's, and says which. A server that
     * gives none installs an archive's packs and leaves its worlds out.
     */
    readonly importWorld?: (world: AddonWorld) => Promise<{ readonly id: string; readonly name: string }>;
}

/** A world an addon's archive holds, for {@link AddonManagerOptions.importWorld}. */
export interface AddonWorld {
    /** The addon's local name. */
    readonly key: string;
    /** Where the world sat in the archive, or an empty string for an archive that is the world. */
    readonly member: string;
    /** Whether it is a world template: a new level made from it, rather than a saved world. */
    readonly template: boolean;
    /** Its files, by their path inside the world's folder. */
    readonly files: ReadonlyMap<string, Uint8Array>;
}

/** A resource pack an installed addon holds, which the server sends to clients as they join. */
export interface AddonResourcePack extends InstalledPack {
    /** The addon's local name. */
    readonly key: string;
}

/** One installed addon, as `addon list` shows it. */
export interface InstalledAddon {
    readonly key: string;
    readonly request?: AddonRequest;
    readonly locked?: LockedAddon;
    /** The packs its folder holds now. */
    readonly packs: readonly InstalledPack[];
    /**
     * The keys of the installed addons that need it, by their `addon.json` or because a pack of
     * theirs names a pack only it holds, in key order. An addon a sync is about to remove is not one.
     */
    readonly neededBy: readonly string[];
}

/** An installed addon's name and version, as its lock records them. */
export interface LoadedAddon {
    readonly name: string;
    readonly version: string;
}

/** One pack a resolution installs, and its folder inside the addon's. */
interface ResolvedPack {
    readonly folder: string;
    readonly summary: PackSummary;
}

/** What a resolution produced: the lock entry and the packs' files, or a folder to link. */
interface Resolved {
    readonly locked: LockedAddon;
    readonly packs: readonly ResolvedPack[];
    /** Every pack's files, by their path inside the addon's folder. */
    readonly files?: ReadonlyMap<string, Uint8Array>;
    readonly folder?: string;
    /** The worlds the archive holds, which import into the server's levels. */
    readonly worlds?: readonly ArchiveWorld[];
    /** What the archive holds that does not install, such as a skin pack. */
    readonly skipped?: readonly SkippedMember[];
    /**
     * The content key of an addon whose folder is its one encrypted pack, which goes beside the
     * addon's folder as `<key>.key`; a nested pack's key is among {@link files}.
     */
    readonly key?: Uint8Array;
}

/** The version an archive installs as: its first behavior pack's, else its first resource pack's. */
const versionOf = (packs: readonly ResolvedPack[]): string =>
    (packs.find(({ summary }) => summary.kind === 'behavior') ?? packs[0])?.summary.version ?? '0.0.0';

/** What in an addon's packs waits for a restart, each named inside its pack's folder. */
const needsRestartOf = (packs: readonly { readonly folder: string; readonly summary: PackSummary }[]): string[] =>
    packs.flatMap(({ folder, summary }) =>
        summary.needsRestart.map((entry) => (folder === '.' ? entry : `${folder}/${entry}`))
    );

/** A pack as the console names it: `behavior pack Furniture 1.0.0`. */
const describePack = ({ summary }: { readonly summary: PackSummary }): string =>
    `${summary.kind} pack ${summary.name} ${summary.version}`;

/** The warning for a deprecated addon, or undefined when its lock says nothing of one. */
export const deprecationWarning = (key: string, locked: LockedAddon): string | undefined => {
    if (!isSourceLock(locked) || locked.deprecated === undefined) return undefined;
    const replacement =
        locked.replacedBy === undefined ? '' : ` Install its replacement with addon install ${locked.replacedBy}.`;
    return `${key} ${locked.version} is deprecated: "${locked.deprecated}"${replacement}`;
};

/** Where an addon came from, as the console reports it. */
const originOf = (locked: LockedAddon): string => {
    if (isSourceLock(locked)) return `${locked.source}, checked against its index's SHA-256`;
    if (isPathLock(locked)) return locked.path;
    return `${locked.url}, which no index vouches for, so no hash was checked; its SHA-256 is locked now`;
};

/**
 * The packs in the order a pack stack applies them, bottom first: as given, except that each
 * pack comes after the packs among them it depends on. A dependency cycle keeps the given order
 * where it closes.
 */
const afterDependencies = <T extends { readonly summary: PackSummary }>(packs: readonly T[]): T[] => {
    const byUuid = new Map(packs.map((pack) => [pack.summary.uuid, pack]));
    const ordered: T[] = [];
    const placed = new Set<T>();
    const place = (pack: T): void => {
        if (placed.has(pack)) return;
        placed.add(pack);
        for (const { uuid } of pack.summary.dependencies) {
            const dependency = byUuid.get(uuid);
            if (dependency !== undefined) place(dependency);
        }
        ordered.push(pack);
    };
    for (const pack of packs) place(pack);
    return ordered;
};

/**
 * Installs, updates and removes a server's addons, and keeps `addons/` in line with
 * `addons.json` and `addons.lock.json`. One operation runs at a time, in the order they were
 * asked for. Each reads both files again, so a hand edit of `addons.json` counts at once.
 */
export class AddonManager {
    private readonly options: AddonManagerOptions;
    private readonly fetcher: typeof fetch;
    /** The keys whose folder holds the locked addon, in key order. */
    private installed: readonly string[] = [];
    /** The packs of each installed key, in key order. */
    private installedPacks: readonly AddonResourcePack[] = [];
    /**
     * The resource packs among them. A new list only when {@link track} runs, so a reader can tell
     * from the list alone that the packs changed.
     */
    private installedResourcePacks: readonly AddonResourcePack[] = [];
    /** The name and version each installed key locks, in key order. */
    private loaded: readonly LoadedAddon[] = [];
    private readonly queue = new SerialQueue();
    /**
     * Whether the last reload did not finish, so the running scripts may not be the installed
     * addons'. The next sync reloads while it is set, though nothing else changed.
     */
    private reloadPending = false;

    public constructor(options: AddonManagerOptions) {
        this.options = options;
        this.fetcher = httpsFetch(options.fetch ?? fetch);
    }

    /** The folder each addon installs into: `addons/` in the server's folder. */
    public get addonsDirectory(): string {
        return path.join(this.options.directory, ADDONS_DIRECTORY);
    }

    /**
     * The folders of the installed addons' behavior packs: the packs that join the world's pack
     * list after `content-world-packs`. They are in key order, except that a pack loads after the
     * packs it depends on, so it overrides what it builds on.
     */
    public packDirectories(): readonly string[] {
        return afterDependencies(this.installedPacks.filter(({ summary }) => summary.kind === 'behavior')).map(
            ({ directory }) => directory
        );
    }

    /** Whether any installed pack, behavior or resource, says in its manifest that it is part of an addon. */
    public hasAddonPacks(): boolean {
        return this.installedPacks.some(({ summary }) => summary.addon);
    }

    /**
     * The resource packs of the installed addons, in key order and, inside an addon, in the order
     * of their folders: the packs the server sends to clients as they join.
     */
    public resourcePacks(): readonly AddonResourcePack[] {
        return this.installedResourcePacks;
    }

    /**
     * The installed addons as their locks name them, in key order: what query reports as the
     * server's plugins. Read from memory, so a status reply never waits on the disk.
     */
    public loadedAddons(): readonly LoadedAddon[] {
        return this.loaded;
    }

    /** Every key either file names, with what each says about it. */
    public list(): Promise<readonly InstalledAddon[]> {
        return this.queue.run(async () => {
            const { requested, lock } = await readAddonFiles(this.options.directory);
            const keys = [...new Set([...Object.keys(requested.addons), ...Object.keys(lock.addons)])].sort();
            const locks = new Map(Object.entries(lock.addons));
            const graph: AddonGraph = { requested: requested.addons, locks };
            // A dependent a sync is about to remove keeps nothing installed.
            const going = new Set(this.unneededKeys(requested.addons, locks));
            const listed: InstalledAddon[] = [];
            for (const key of keys) {
                const request = own(requested.addons, key);
                const locked = own(lock.addons, key);
                listed.push({
                    key,
                    ...(request === undefined ? {} : { request }),
                    ...(locked === undefined ? {} : { locked }),
                    packs: await this.packsOf(key),
                    neededBy: [...new Set([...dependentsOf(graph, key), ...this.packDependentsOf(key, locks)])]
                        .filter((dependent) => !going.has(dependent))
                        .sort()
                });
            }
            return listed;
        });
    }

    /**
     * `addon install`: resolves the newest version the spec allows, downloads it, checks its hash
     * and its `minServer`, unpacks it into `addons/<key>/`, records it in both files and loads it.
     *
     * The addons its `addon.json` needs install with it, into `addons.lock.json` only, each the
     * newest version in every range on it. An addon that is already installed counts when its
     * version falls in the range, and is never moved: one outside the range fails the install. So
     * does a dependency that loops back, and nothing is written then. An addon installed only as a
     * dependency joins `addons.json` without downloading it again, when its version is in the range
     * and its folder holds it.
     *
     * @param spec - What to install; see `parseAddonSpec`.
     * @param as - The local name, which a spec that names no addon needs and a second addon of
     *   the same name takes to install beside the first.
     * @returns What was locked.
     * @throws {PrismarineAddonErrors.AddonDependencyCycle} When dependencies loop back.
     * @throws {PrismarineAddonErrors.AddonDependencyConflict} When no version of a dependency falls
     *   in every range on it.
     * @throws {PrismarineAddonErrors.AddonDependencyOutOfRange} When an installed addon's version is
     *   outside a range the new addons declare.
     * @throws {PrismarineAddonErrors.AddonDependencyKeyTaken} When another addon has a dependency's name.
     */
    public install(spec: string, as?: string): Promise<LockedAddon> {
        return this.queue.run(async () => {
            const parsed = parseAddonSpec(spec, this.options.directory, this.options.cwd ?? this.options.directory);
            const key = as ?? parsed.key;
            if (key === undefined)
                throw new PrismarineAddonErrors.InvalidAddonSpec({ spec, problem: 'name it with as <name>' });
            if (!isAddonName(key)) throw new PrismarineAddonErrors.InvalidAddonKey({ key });

            const { requested, lock } = await readAddonFiles(this.options.directory);
            if (own(requested.addons, key) !== undefined)
                throw new PrismarineAddonErrors.AddonAlreadyInstalled({ key });
            const locks = new Map(Object.entries(lock.addons));
            const asked = { ...requested.addons, [key]: parsed.request };
            const graph: AddonGraph = { requested: asked, locks };

            // A key only the lock names is an addon another one needs, unless a sync is about to
            // remove it. Asking for that same addon keeps it.
            const dependency = neededKeys({ requested: requested.addons, locks }).has(key) ? locks.get(key) : undefined;
            if (dependency !== undefined) {
                if (!isSameSourceAddon(key, parsed.request, dependency))
                    throw new PrismarineAddonErrors.AddonAlreadyInstalled({ key });
                // One whose folder is gone installs again below, as it would on a sync.
                if (inRanges(dependency.version, rangesOn(graph, key)) && (await this.isPresent(key, dependency))) {
                    const request = this.requestFor(key, parsed.request, parsed.range, dependency);
                    await this.write({ addons: { ...requested.addons, [key]: request } }, lock);
                    this.options.log.info(
                        `${key} ${dependency.version} was installed for ${dependentsOf(graph, key).join(', ')}, and ${ADDONS_FILE} names it now`
                    );
                    return dependency;
                }
            }

            const resolved = await this.resolve(key, parsed.request, rangesOn(graph, key));
            // A new local name of an addon can become the key another addon's dependency resolves
            // to, so the addons whose dependencies would resolve elsewhere are checked again too.
            const before: AddonGraph = { requested: requested.addons, locks };
            const after: AddonGraph = { requested: asked, locks: new Map([...locks, [key, resolved.locked]]) };
            const rebound = [...locks.keys()].filter(
                (each) =>
                    each !== key &&
                    edgesOf(before, each).some((edge, index) => edge.key !== edgesOf(after, each)[index]?.key)
            );
            const placing = await this.resolveDependencies(
                asked,
                locks,
                new Map([[key, resolved]]),
                [key, ...rebound],
                false
            );
            const placed: AddonGraph = { requested: asked, locks: lockedWith(locks, placing) };
            for (const [each, item] of placeOrder(placing, placed))
                locks.set(each, await this.place(each, item, own(lock.addons, each)));
            const request = this.requestFor(key, parsed.request, parsed.range, resolved.locked);
            await this.write(
                { addons: { ...requested.addons, [key]: request } },
                { ...lock, addons: Object.fromEntries(locks) }
            );
            this.report(dependency === undefined ? 'Installed' : `Updated ${dependency.version} to`, key, resolved);
            this.reportDependencies(placing, lock.addons, graph, key);
            this.warnMissingDependencies([...placing.keys()]);
            await this.reload();
            return locks.get(key)!;
        });
    }

    /**
     * `addon update`: resolves each addon again within its range and installs what changed. Besides
     * a sync of an `addons.json` entry its lock no longer satisfies, it is the only operation that
     * moves a locked version. An addon that fails stops the update, after the ones before it are
     * locked and loaded.
     *
     * Each addon resolves within every range on it, its own and those its dependents declare, and an
     * addon installed as a dependency updates too. The addons a new version needs install, or move
     * to a version in their new ranges, before it replaces the old one, and those nothing needs any
     * more are removed.
     *
     * @param key - One addon to update, or every addon when absent.
     * @returns The keys whose lock changed.
     */
    public update(key?: string): Promise<readonly string[]> {
        return this.queue.run(async () => {
            const { requested, lock } = await readAddonFiles(this.options.directory);
            const locks = new Map(Object.entries(lock.addons));
            const graph: AddonGraph = { requested: requested.addons, locks };
            const needed = neededKeys(graph);
            const dependencies = [...locks.keys()].filter(
                (each) => own(requested.addons, each) === undefined && needed.has(each)
            );
            if (key !== undefined && own(requested.addons, key) === undefined && !dependencies.includes(key))
                throw new PrismarineAddonErrors.AddonNotInstalled({ key });
            const keys = key === undefined ? [...Object.keys(requested.addons), ...dependencies].sort() : [key];
            const changed: string[] = [];
            let relocked = false;
            // Set as each folder is replaced, before `changed` takes the operation's keys, so a
            // placement that fails still locks the ones before it.
            let moved = false;
            try {
                for (const each of keys) {
                    const before = locks.get(each);
                    const request = own(requested.addons, each) ?? requestOf(before!);
                    const resolved = await this.resolve(each, request, this.rangesKeptOn(graph, each));
                    const current =
                        before !== undefined &&
                        sameLock(before, resolved.locked) &&
                        (await this.isPresent(each, before));
                    if (current) {
                        this.options.log.info(`${each} ${before.version} is up to date`);
                        this.warnDeprecated(each, resolved.locked);
                        // A lock an older server wrote lacks the deprecation the index now gives.
                        if (JSON.stringify(before) !== JSON.stringify(resolved.locked)) {
                            locks.set(each, resolved.locked);
                            relocked = true;
                        }
                    }
                    // What a new version needs resolves before it replaces the old one, so one whose
                    // dependencies cannot install leaves the old one in place. An addon that is up to
                    // date has its dependencies checked too, which repairs what a failed operation left.
                    const placing = await this.resolveDependencies(
                        requested.addons,
                        locks,
                        current ? new Map() : new Map([[each, resolved]]),
                        [each],
                        true
                    );
                    const after: AddonGraph = { requested: requested.addons, locks: lockedWith(locks, placing) };
                    for (const [placed, item] of placeOrder(placing, after)) {
                        const outgoing = await this.packsOf(placed);
                        locks.set(placed, await this.place(placed, item, locks.get(placed)));
                        moved = true;
                        this.reportOutgoing(placed, outgoing);
                    }
                    for (const placed of placing.keys()) if (!changed.includes(placed)) changed.push(placed);
                    if (!current)
                        this.report(
                            before === undefined ? 'Installed' : `Updated ${before.version} to`,
                            each,
                            resolved
                        );
                    this.reportDependencies(placing, lock.addons, graph, each);
                }
                await this.prune(requested.addons, locks);
            } finally {
                // What was replaced is locked and loaded even when a later addon fails, so the
                // lock always names what the folders hold. Pruning updates the locks as each
                // folder goes, so one deletion that fails keeps the ones before it.
                const pruned = Object.keys(lock.addons).some((each) => !locks.has(each));
                if (moved || relocked || pruned)
                    await this.write(requested, { ...lock, addons: Object.fromEntries(locks) });
                this.warnMissingDependencies(changed);
                if (moved || pruned) await this.reload();
            }
            return changed;
        });
    }

    /**
     * `addon remove`: deletes the addon's folder, and its file when it was a pack dropped into
     * `addons/`, takes it out of both files and unloads it. The folder goes first, so a deletion
     * that fails leaves both files naming the addon, and the removal can run again.
     *
     * It refuses an addon another installed addon needs, by its `addon.json` or because the other
     * addon's manifest names a pack only this one holds. The addons this one needed that
     * `addons.json` does not name and nothing else needs go with it.
     *
     * @throws {PrismarineAddonErrors.AddonDependencyInUse} When another installed addon needs it.
     */
    public remove(key: string): Promise<void> {
        return this.queue.run(async () => {
            const { requested, lock } = await readAddonFiles(this.options.directory);
            const locked = own(lock.addons, key);
            if (own(requested.addons, key) === undefined && locked === undefined)
                throw new PrismarineAddonErrors.AddonNotInstalled({ key });
            const locks = new Map(Object.entries(lock.addons));
            const dependents = [
                ...new Set([
                    ...dependentsOf({ requested: requested.addons, locks }, key),
                    ...this.packDependentsOf(key, locks)
                ])
            ].sort();
            if (dependents.length > 0)
                throw new PrismarineAddonErrors.AddonDependencyInUse({ key, dependents: dependents.join(', ') });
            const outgoing = needsRestartOf(await this.packsOf(key));
            await this.removeFolder(key);
            // A pack dropped into addons/ would install again on the next sync while its file stays.
            const request = own(requested.addons, key);
            const dropped = request === undefined ? undefined : this.droppedPackOf(request);
            if (dropped !== undefined) {
                await rm(dropped, { force: true });
                await rm(contentKeyFileOf(dropped), { force: true });
            }
            const remaining = { addons: without(requested.addons, key) };
            locks.delete(key);
            this.options.log.info(`Removed ${key}${locked === undefined ? '' : ` ${locked.version}`}`);
            if (outgoing.length > 0)
                this.options.log.info(
                    `${key} also had ${outgoing.join(', ')}, which stay loaded until the server restarts`
                );
            this.reportWorldsKept(key, locked);
            // A dependency whose folder could not be deleted keeps its lock, so a sync tries again,
            // and the addon removed already unloads all the same.
            try {
                await this.prune(remaining.addons, locks);
            } finally {
                await this.write(remaining, { ...lock, addons: Object.fromEntries(locks) });
                await this.reload();
            }
        });
    }

    /**
     * `addon sync`, which the server also runs at startup and on `/reload`: brings `addons/` in
     * line with the two files. It creates `addons/` first when it is missing.
     *
     * An `.mcaddon` or `.mcpack` dropped into `addons/` installs as if `addon install` had been
     * given its path: it joins `addons.json` under a key made from its file name. One whose file
     * was replaced installs again, and one whose file is gone leaves `addons.json` and is removed.
     *
     * A locked addon whose folder is missing, or holds another version, installs again from its
     * locked URL, and one whose download no longer matches its hash is refused. An entry of
     * `addons.json` with no lock, or whose lock it no longer allows, resolves and locks. A locked
     * addon `addons.json` no longer names is removed, unless an addon it names needs it.
     *
     * Then each addon's dependencies install, and one whose lock is outside a range on it resolves
     * again within all of them. A dependency nothing needs any more is removed.
     *
     * One addon that cannot install or be removed does not stop the others, or the startup: it is
     * logged and listed, and left out of the pack list, as is each addon that needs it. One that
     * could not be removed keeps its lock, so the next sync tries again. A reload that failed, here
     * or in another operation, runs again on the next sync that reloads.
     *
     * @param options - `reload: false` at startup, where the content build loads the packs, and
     *   `'always'` on `/reload`, which reloads the scripts whether or not an addon changed.
     * @returns The keys that could not be installed or removed.
     */
    public sync(options: { readonly reload?: boolean | 'always' } = {}): Promise<readonly string[]> {
        return this.queue.run(async () => {
            await mkdir(this.addonsDirectory, { recursive: true });
            const files = await readAddonFiles(this.options.directory);
            const { lock } = files;
            const requested = await this.adoptDroppedPacks(files.requested);
            // A Map rather than a copy of the record: deleting a key from an object changes its
            // shape, which leaves Bun's AOT compiler unable to type objects that share it.
            const locks = new Map(Object.entries(lock.addons));
            const failed: string[] = [];
            const active = this.installed;
            let changed = false;
            /** The keys this sync installed, whose missing dependencies are said once all are placed. */
            const placed: string[] = [];
            // A startup sync runs before the content build, which loads what it installs.
            const startup = options.reload === false;
            // Pruning keeps an addon whose pack another addon's manifest names, which it reads
            // from the packs on disk: at startup nothing is tracked yet.
            this.installedPacks = await this.packsHeldBy(await this.presentKeys(lock.addons, []));

            /** Removes each locked addon `addons.json` does not name and no addon it names needs. */
            const removeUnneeded = async (): Promise<void> => {
                const graph: AddonGraph = { requested: requested.addons, locks };
                const depended = new Set([...locks.keys()].filter((key) => dependentsOf(graph, key).length > 0));
                for (const key of this.unneededKeys(requested.addons, locks)) {
                    if (failed.includes(key)) continue;
                    try {
                        await this.removeFolder(key);
                    } catch (error: unknown) {
                        failed.push(key);
                        this.options.log.error(`Could not remove ${key}: ${messageOf(error)}`);
                        continue;
                    }
                    locks.delete(key);
                    changed = true;
                    this.options.log.info(
                        depended.has(key)
                            ? `Removed ${key}, which no installed addon needs any more`
                            : `Removed ${key}, which ${ADDONS_FILE} no longer names`
                    );
                }
            };
            await removeUnneeded();

            // An addon installed as a dependency restores from its lock as a requested one does.
            const needed = neededKeys({ requested: requested.addons, locks });
            const dependencies = [...locks.keys()].filter(
                (key) => own(requested.addons, key) === undefined && needed.has(key)
            );
            for (const key of [...Object.keys(requested.addons), ...dependencies].sort()) {
                const locked = locks.get(key);
                const request = own(requested.addons, key) ?? requestOf(locked!);
                try {
                    if (
                        locked !== undefined &&
                        allows(key, request, locked) &&
                        !(await this.droppedPackReplaced(request, locked))
                    ) {
                        // A lock from before archives listed their packs installs again from what
                        // it locked, checked against its hash, to take the packs it left out.
                        const migrating = predatesContents(locked);
                        if (!migrating && (await this.isPresent(key, locked))) continue;
                        const resolved = await this.fromLock(key, locked);
                        locks.set(key, await this.place(key, resolved, locked));
                        this.report(migrating ? 'Reinstalled' : 'Restored', key, resolved, startup);
                    } else {
                        const outgoing = await this.packsOf(key);
                        const resolved = await this.resolve(key, request);
                        locks.set(key, await this.place(key, resolved, locked));
                        this.report(
                            locked === undefined ? 'Installed' : `Updated ${locked.version} to`,
                            key,
                            resolved,
                            startup
                        );
                        this.reportOutgoing(key, outgoing);
                    }
                    changed = true;
                    placed.push(key);
                } catch (error: unknown) {
                    failed.push(key);
                    this.options.log.error(`Could not install ${key}: ${messageOf(error)}`);
                }
            }

            for (const key of [...locks.keys()].sort()) {
                if (failed.includes(key)) continue;
                try {
                    const placing = await this.resolveDependencies(requested.addons, locks, new Map(), [key], true);
                    const graph: AddonGraph = { requested: requested.addons, locks: lockedWith(locks, placing) };
                    for (const [each, resolved] of placeOrder(placing, graph)) {
                        const outgoing = await this.packsOf(each);
                        locks.set(each, await this.place(each, resolved, locks.get(each)));
                        this.reportOutgoing(each, outgoing);
                        changed = true;
                        placed.push(each);
                    }
                    this.reportDependencies(
                        placing,
                        lock.addons,
                        { requested: requested.addons, locks },
                        undefined,
                        startup
                    );
                } catch (error: unknown) {
                    failed.push(key);
                    this.options.log.error(`Could not install what ${key} needs: ${messageOf(error)}`);
                }
            }
            // An addon whose dependency could not install stays out of the pack list with it, and
            // so does one that needs that addon in turn.
            const graph: AddonGraph = { requested: requested.addons, locks };
            for (let grew = true; grew;) {
                grew = false;
                for (const key of [...locks.keys()].sort()) {
                    if (failed.includes(key)) continue;
                    const missing = edgesOf(graph, key).find((edge) => !edge.taken && failed.includes(edge.key));
                    if (missing === undefined) continue;
                    failed.push(key);
                    grew = true;
                    this.options.log.error(
                        `Could not load ${key}: it needs ${missing.key}, which could not be installed`
                    );
                }
            }
            await removeUnneeded();

            const addons = Object.fromEntries(locks);
            // A dropped pack that failed to install stays in addons.json, so the next sync tries again.
            if (changed || requested !== files.requested) await this.write(requested, { ...lock, addons }, failed);
            else await this.track(addons, failed);
            this.warnMissingDependencies(placed);
            // A folder that vanished and could not come back leaves the pack list, so the scripts
            // reload even when the folder holds nothing new.
            const restart = changed || !sameKeys(active, this.installed) || this.reloadPending;
            if (options.reload === 'always' || (restart && options.reload !== false)) await this.reload(restart);
            return failed;
        });
    }

    /**
     * Writes both files and records which keys are installed.
     * @param failed - Keys left out of the pack list whatever their folders hold, as a sync's failures are.
     */
    private async write(requested: AddonsFile, lock: AddonsLockFile, failed: readonly string[] = []): Promise<void> {
        await writeAddonFiles(this.options.directory, requested, lock);
        await this.track(lock.addons, failed);
    }

    /** Records which keys are installed, the packs each holds, and the name and version each one locks. */
    private async track(locks: Readonly<Record<string, LockedAddon>>, failed: readonly string[]): Promise<void> {
        this.installed = await this.presentKeys(locks, failed);
        this.loaded = this.installed.map((key) => ({ name: locks[key]!.name, version: locks[key]!.version }));
        const packs = await this.packsHeldBy(this.installed);
        this.installedPacks = packs;
        this.installedResourcePacks = packs.filter(({ summary }) => summary.kind === 'resource');
    }

    /** The packs the addons under the given keys hold, each with its key. */
    private async packsHeldBy(keys: readonly string[]): Promise<AddonResourcePack[]> {
        const packs: AddonResourcePack[] = [];
        for (const key of keys) packs.push(...(await this.packsOf(key)).map((pack) => ({ key, ...pack })));
        return packs;
    }

    private async presentKeys(
        locks: Readonly<Record<string, LockedAddon>>,
        failed: readonly string[]
    ): Promise<string[]> {
        const keys: string[] = [];
        for (const key of Object.keys(locks).sort()) {
            if (!failed.includes(key) && (await this.isPresent(key, locks[key]!))) keys.push(key);
        }
        return keys;
    }

    /** @param restart - Whether an addon changed, so the scripts start over from the manifests. */
    private async reload(restart = true): Promise<void> {
        if (this.options.reload === undefined) return;
        this.reloadPending = true;
        await this.options.reload({ restart });
        this.reloadPending = false;
    }

    /**
     * The pack file in `addons/` a request installs, or undefined when it names none: a pack
     * dropped into `addons/` is requested by its path there.
     */
    private droppedPackOf(request: AddonRequest): string | undefined {
        if (!('path' in request)) return undefined;
        const file = path.resolve(this.options.directory, request.path);
        return path.dirname(file) === path.resolve(this.addonsDirectory) && isPackFile(file) ? file : undefined;
    }

    /**
     * Brings `addons.json` in line with the pack files in `addons/`: each file no entry names joins
     * it, and each entry whose file is gone leaves it.
     *
     * @returns The new `addons.json`, or the one given when nothing changed.
     */
    private async adoptDroppedPacks(requested: AddonsFile): Promise<AddonsFile> {
        const dropped = (await readdir(this.addonsDirectory, { withFileTypes: true }))
            .filter((entry) => entry.isFile() && isPackFile(entry.name))
            .map((entry) => entry.name)
            .sort();
        const kept = Object.entries(requested.addons).filter(([key, request]) => {
            const file = this.droppedPackOf(request);
            if (file === undefined || dropped.includes(path.basename(file))) return true;
            this.options.log.info(`${key}'s file ${path.basename(file)} is gone from ${ADDONS_DIRECTORY}/`);
            return false;
        });
        const claimed = new Set(
            kept.map(([, request]) => this.droppedPackOf(request)).filter((file) => file !== undefined)
        );
        const addons = Object.fromEntries(kept);
        let changed = kept.length !== Object.keys(requested.addons).length;
        for (const file of dropped) {
            if (claimed.has(path.resolve(this.addonsDirectory, file))) continue;
            const key = keyOfDroppedPack(file);
            if (key === undefined) {
                this.options.log.warn(
                    `${ADDONS_DIRECTORY}/${file} has no letter or digit in its name to install it under; rename it`
                );
                continue;
            }
            if (own(addons, key) !== undefined) {
                this.options.log.warn(
                    `${ADDONS_DIRECTORY}/${file} would install as ${key}, which is already installed; rename the file`
                );
                continue;
            }
            addons[key] = { path: path.join(ADDONS_DIRECTORY, file) };
            changed = true;
            this.options.log.info(`Found ${file} in ${ADDONS_DIRECTORY}/, installing it as ${key}`);
        }
        return changed ? { addons } : requested;
    }

    /** Whether a dropped pack's file is no longer the one its lock hashed, so it installs again. */
    private async droppedPackReplaced(request: AddonRequest, locked: LockedAddon): Promise<boolean> {
        const file = this.droppedPackOf(request);
        if (file === undefined || !isPathLock(locked) || locked.sha256 === undefined) return false;
        const bytes = await readFile(file).catch(() => undefined);
        return bytes !== undefined && sha256Of(new Uint8Array(bytes)) !== locked.sha256;
    }

    /** Warns when an addon's author has deprecated the version it locks. */
    private warnDeprecated(key: string, locked: LockedAddon): void {
        const warning = deprecationWarning(key, locked);
        if (warning !== undefined) this.options.log.warn(warning);
    }

    /**
     * Logs an install, where it came from, the packs it holds, whether it is deprecated, and what
     * in it waits for a restart or a player's next join. {@link warnMissingDependencies} says what
     * it needs that no installed addon holds. What every install of its kind does, such as content that loads at the next restart,
     * is info whatever the archive was, so an `.mcaddon` and an addon from a source read alike; a
     * warning is something the owner should act on.
     * @param beforeContent - Whether the install runs before the content build, as a startup sync
     *   does. That build loads everything the addon holds, so nothing waits for a restart.
     */
    private report(verb: string, key: string, { locked, packs, skipped }: Resolved, beforeContent = false): void {
        const { log } = this.options;
        log.info(`${verb} ${key} ${locked.version} from ${originOf(locked)}`);
        if (packs.length > 1 || packs.some(({ summary }) => summary.kind !== 'behavior'))
            log.info(`${key} holds ${packs.map(describePack).join(', ')}`);
        this.warnDeprecated(key, locked);
        for (const { member, reason } of skipped ?? [])
            log.warn(`${key} also holds ${member}, which the server does not install: ${reason}`);
        const needsRestart = beforeContent ? [] : needsRestartOf(packs);
        if (needsRestart.length > 0)
            log.info(`${key} also has ${needsRestart.join(', ')}, which load when the server restarts`);
        if (packs.some(({ summary }) => summary.kind === 'resource'))
            log.info(`${key}'s resource packs reach each player when they next join`);
    }

    /**
     * Warns about each pack of the given addons that depends on a pack no installed addon holds.
     * Runs once the operation has recorded what is installed, so a pack whose dependency installs
     * later in the same sync, as `furniture-bp` does before `furniture-rp`, is not warned about.
     */
    private warnMissingDependencies(keys: readonly string[]): void {
        const known = new Set(this.installedPacks.map(({ summary }) => summary.uuid));
        for (const { key, summary } of this.installedPacks) {
            if (!keys.includes(key)) continue;
            for (const { uuid, version } of summary.dependencies.filter(({ uuid }) => !known.has(uuid)))
                this.options.log.warn(
                    `${key}'s ${summary.kind} pack ${summary.name} needs the pack ${uuid} ${version}, which no installed addon holds`
                );
        }
    }

    /**
     * Resolves what the given addons need: each dependency that is not installed, and each whose
     * locked version is outside a range on it, as the newest version in every range on it. Writes
     * nothing, so an install that fails here leaves the server as it was.
     *
     * @param requested - What `addons.json` asks for, with what this operation adds to it.
     * @param locks - What is locked now.
     * @param incoming - What this operation resolved already and is about to place.
     * @param keys - The addons whose dependencies to check; each dependency resolved is checked too.
     * @param mayMove - Whether an installed addon may move to another version, as an update and a
     *   sync may and an install may not.
     * @returns What to place, by key, `incoming` first.
     */
    private async resolveDependencies(
        requested: Readonly<Record<string, AddonRequest>>,
        locks: ReadonlyMap<string, LockedAddon>,
        incoming: ReadonlyMap<string, Resolved>,
        keys: readonly string[],
        mayMove: boolean
    ): Promise<Map<string, Resolved>> {
        const placing = new Map(incoming);
        const working = new Map(locks);
        for (const [key, { locked }] of placing) working.set(key, locked);
        const graph: AddonGraph = { requested, locks: working };
        const refuseCycle = (): void => {
            const cycle = findCycle(graph, [...keys, ...placing.keys()]);
            if (cycle !== undefined)
                throw new PrismarineAddonErrors.AddonDependencyCycle({ cycle: describeCycle(cycle) });
        };
        refuseCycle();
        const queue = [...keys];
        for (let key = queue.shift(); key !== undefined; key = queue.shift()) {
            for (const edge of edgesOf(graph, key)) {
                if (edge.taken)
                    throw new PrismarineAddonErrors.AddonDependencyKeyTaken({
                        dependent: key,
                        dependency: edge.id,
                        key: edge.key
                    });
                const current = working.get(edge.key);
                const { source, name } = addonIdOf(edge.id);
                // Edges are read before this loop places anything, so two of one name from
                // different sources both take that name, and the second finds the first there.
                if (
                    current !== undefined &&
                    isSourceLock(current) &&
                    (current.source !== source || current.name !== name)
                )
                    throw new PrismarineAddonErrors.AddonDependencyKeyTaken({
                        dependent: key,
                        dependency: edge.id,
                        key: edge.key
                    });
                const ranges = this.rangesKeptOn(graph, edge.key);
                if (current !== undefined && inRanges(current.version, ranges)) continue;
                // What this operation resolved is not installed yet, so it may move whatever the operation.
                const movable = mayMove || placing.has(edge.key);
                if (current !== undefined && (!movable || !isSourceLock(current))) {
                    const unmet = ranges.find(({ range }) => !satisfiesAddonRange(current.version, range))!;
                    throw new PrismarineAddonErrors.AddonDependencyOutOfRange({
                        dependent: unmet.by ?? ADDONS_FILE,
                        key: edge.key,
                        range: unmet.range,
                        version: current.version
                    });
                }
                const resolved = await this.resolve(edge.key, { source, name, version: '*' }, ranges);
                placing.set(edge.key, resolved);
                working.set(edge.key, resolved.locked);
                queue.push(edge.key);
                refuseCycle();
            }
        }
        return placing;
    }

    /**
     * Removes each locked addon `addons.json` does not name and no addon it names needs, as the
     * dependents that needed it go.
     *
     * @param locks - The locks, which lose each addon removed.
     * @returns The keys removed.
     */
    private async prune(
        requested: Readonly<Record<string, AddonRequest>>,
        locks: Map<string, LockedAddon>
    ): Promise<string[]> {
        const removed: string[] = [];
        for (const key of this.unneededKeys(requested, locks)) {
            await this.removeFolder(key);
            locks.delete(key);
            removed.push(key);
            this.options.log.info(`Removed ${key}, which no installed addon needs any more`);
        }
        return removed;
    }

    /**
     * The ranges on the addon under a key from `addons.json` and the addons that stay installed. A
     * dependent that pruning removes, as one an update's new version no longer needs, holds nothing back.
     */
    private rangesKeptOn(graph: AddonGraph, key: string): AddonRange[] {
        const going = this.unneededKeys(graph.requested, graph.locks);
        return rangesOn(graph, key).filter(({ by }) => by === undefined || !going.includes(by));
    }

    /**
     * The locked addons a sync removes, in key order: those `addons.json` does not name and no
     * addon it names needs by its `addon.json`. One that holds the only copy of a pack an addon
     * that stays names in its manifest is kept, as `remove` refuses to take it, with the addons it
     * needs.
     */
    private unneededKeys(
        requested: Readonly<Record<string, AddonRequest>>,
        locks: ReadonlyMap<string, LockedAddon>
    ): string[] {
        const graph: AddonGraph = { requested, locks };
        const needed = neededKeys(graph);
        const going = new Set([...locks.keys()].filter((key) => !needed.has(key)));
        /** Keeps an addon and the addons it needs, as `neededKeys` keeps a requested one's. */
        const keep = (key: string): void => {
            if (!going.delete(key)) return;
            for (const edge of edgesOf(graph, key)) if (!edge.taken) keep(edge.key);
        };
        for (let kept = true; kept;) {
            kept = false;
            for (const key of [...going])
                if (going.has(key) && this.packDependentsOf(key, locks).some((dependent) => !going.has(dependent))) {
                    keep(key);
                    kept = true;
                }
        }
        return [...going].sort();
    }

    /**
     * The keys of the locked addons with a pack whose manifest names a pack that only the addon
     * under a key holds. The packs of an addon no longer locked, as one being removed, count for
     * neither side.
     */
    private packDependentsOf(key: string, locks: ReadonlyMap<string, LockedAddon>): string[] {
        const packs = this.installedPacks.filter((pack) => locks.has(pack.key));
        const holders = new Map<string, Set<string>>();
        for (const { key: holder, summary } of packs) {
            const keys = holders.get(summary.uuid) ?? new Set<string>();
            keys.add(holder);
            holders.set(summary.uuid, keys);
        }
        const onlyHere = (uuid: string): boolean => {
            const keys = holders.get(uuid);
            return keys !== undefined && keys.size === 1 && keys.has(key);
        };
        return [
            ...new Set(
                packs
                    .filter((pack) => pack.key !== key && pack.summary.dependencies.some(({ uuid }) => onlyHere(uuid)))
                    .map((pack) => pack.key)
            )
        ];
    }

    /**
     * Logs each addon an operation installed or moved for the addons that need it, and the range
     * each of them asks for.
     * @param before - The locks before the operation.
     * @param graph - The addons after it.
     * @param skip - The addon the operation was asked for, which it reports itself.
     */
    private reportDependencies(
        placing: ReadonlyMap<string, Resolved>,
        before: Readonly<Record<string, LockedAddon>>,
        graph: AddonGraph,
        skip?: string,
        beforeContent = false
    ): void {
        for (const [key, resolved] of placing) {
            if (key === skip) continue;
            const previous = own(before, key);
            this.report(
                previous === undefined ? 'Installed' : `Updated ${previous.version} to`,
                key,
                resolved,
                beforeContent
            );
            for (const { range, by } of rangesOn(graph, key))
                if (by !== undefined) this.options.log.info(`${by} needs ${key} ${range}`);
        }
    }

    /** Says that an addon's old version had content that stays loaded until a restart. */
    private reportOutgoing(key: string, outgoing: readonly InstalledPack[]): void {
        const needsRestart = needsRestartOf(outgoing);
        if (needsRestart.length > 0)
            this.options.log.info(
                `${key}'s old version had ${needsRestart.join(', ')}, which stay loaded until the server restarts`
            );
    }

    /** Says which levels a removed addon's worlds became, since removing an addon keeps its worlds. */
    private reportWorldsKept(key: string, locked: LockedAddon | undefined): void {
        const worlds = locked === undefined || isSourceLock(locked) ? undefined : locked.worlds;
        if (worlds !== undefined && worlds.length > 0)
            this.options.log.info(
                `${key}'s worlds stay as the levels ${worlds.map(({ level }) => level).join(', ')}; world detach takes one out of play`
            );
    }

    /** What `addons.json` records for an install: a source's range is the one asked for, or `^<version>`. */
    private requestFor(
        key: string,
        request: AddonRequest,
        range: string | undefined,
        locked: LockedAddon
    ): AddonRequest {
        if (!('source' in request)) return request;
        const name = request.name ?? key;
        return {
            source: request.source,
            ...(name === key ? {} : { name }),
            version: range ?? `^${locked.version}`
        };
    }

    /**
     * Resolves a request to what installs now: the newest version in range that this server runs,
     * downloaded and checked.
     *
     * @param ranges - The ranges an addon from a source has to fall in besides its request's: those
     *   the addons that need it declare.
     * @throws {PrismarineAddonErrors.AddonDependencyConflict} When no version in the request's range
     *   falls in all of them.
     */
    private async resolve(key: string, request: AddonRequest, ranges: readonly AddonRange[] = []): Promise<Resolved> {
        if ('source' in request) {
            const name = request.name ?? key;
            const baseUrl = releaseDownloadUrl(request.source);
            const index = await fetchPublishedIndex(baseUrl, this.fetcher);
            if (index === undefined)
                throw new PrismarineAddonErrors.NoAddonIndex({ source: request.source, url: baseUrl });
            const inRange = addonVersionsInRange(index, name, request.version);
            if (inRange.length === 0)
                throw new PrismarineAddonErrors.AddonVersionNotFound({
                    source: request.source,
                    name,
                    range: request.version
                });
            const candidates = inRange.filter(({ version }) => inRanges(version, ranges));
            const newest = candidates[0];
            if (newest === undefined)
                throw new PrismarineAddonErrors.AddonDependencyConflict({
                    source: request.source,
                    name,
                    needs: describeRanges(ranges)
                });
            const entry = candidates.find(({ minServer }) => serverMeets(this.options.serverVersion, minServer));
            if (entry === undefined)
                throw new PrismarineAddonErrors.AddonNeedsNewerServer({
                    name,
                    version: newest.version,
                    minServer: newest.minServer,
                    server: releaseOf(this.options.serverVersion)
                });
            // Servers before listings install the same entry without the warning.
            const { deprecated, replacedBy } = entry.listing ?? {};
            const locked: LockedAddon = {
                source: request.source,
                name,
                version: entry.version,
                url: entry.url,
                sha256: entry.sha256,
                ...(deprecated === undefined ? {} : { deprecated }),
                ...(deprecated === undefined || replacedBy === undefined ? {} : { replacedBy })
            };
            return this.download(key, locked, `the index of ${request.source}`);
        }
        if ('url' in request) {
            refuseEditorProject(key, new URL(request.url).pathname);
            const bytes = await downloadPack(this.fetcher, request.url);
            return this.fromArchive(key, bytes, (version) => ({
                url: request.url,
                name: key,
                version,
                sha256: sha256Of(bytes)
            }));
        }
        return this.fromPath(key, request.path);
    }

    /** What a lock entry installs: its URL's download, checked against the lock's hash, or its path. */
    private fromLock(key: string, locked: LockedAddon): Promise<Resolved> {
        if (isPathLock(locked)) return this.fromPath(key, locked.path, locked.sha256);
        return this.download(key, locked, ADDONS_LOCK_FILE);
    }

    /** Downloads a locked URL and refuses a pack whose hash is not the one recorded. */
    private async download(
        key: string,
        locked: Exclude<LockedAddon, { path: string }>,
        recordedBy: string
    ): Promise<Resolved> {
        const bytes = await downloadPack(this.fetcher, locked.url);
        const actual = sha256Of(bytes);
        if (actual !== locked.sha256)
            throw new PrismarineAddonErrors.AddonHashMismatch({
                url: locked.url,
                actual,
                expected: locked.sha256,
                recordedBy
            });
        const resolved = this.fromArchive(key, bytes, () => locked);
        // A matching hash says these are the bytes the index or the lock vouched for, not that
        // they are the version it lists, and a folder whose version differs would never count
        // as installed.
        const version = versionOf(resolved.packs);
        if (version !== locked.version)
            throw new PrismarineAddonErrors.AddonVersionDiffers({
                key,
                actual: version,
                expected: locked.version,
                recordedBy
            });
        return resolved;
    }

    /** A folder, which installs as a link to it, or an `.mcpack` on disk. */
    private async fromPath(key: string, stored: string, expected?: string): Promise<Resolved> {
        const absolute = path.resolve(this.options.directory, stored);
        const found = await stat(absolute).catch(() => undefined);
        if (found === undefined) throw new PrismarineAddonErrors.AddonPathMissing({ key, path: stored });
        if (found.isDirectory()) {
            // A lock with a hash was an .mcpack, which a folder in its place must not stand in for.
            if (expected !== undefined) throw new PrismarineAddonErrors.AddonPathNotPack({ key, path: stored });
            const summary = this.checked(key, await summarizeFolder(key, absolute));
            const packKey = await readFileIfPresent(contentKeyFileOf(absolute));
            return {
                locked: {
                    path: stored,
                    name: key,
                    version: summary.version,
                    ...lockedDependenciesOf(key, [{ summary }])
                },
                packs: [{ folder: '.', summary }],
                folder: absolute,
                ...(packKey === undefined ? {} : { key: packKey })
            };
        }
        refuseEditorProject(key, absolute);
        const bytes = new Uint8Array(await readFile(absolute));
        const sha256 = sha256Of(bytes);
        if (expected !== undefined && sha256 !== expected)
            throw new PrismarineAddonErrors.AddonHashMismatch({
                url: stored,
                actual: sha256,
                expected,
                recordedBy: ADDONS_LOCK_FILE
            });
        const resolved = this.fromArchive(key, bytes, (version) => ({ path: stored, name: key, version, sha256 }));
        // A lone pack's key sits beside the archive it came from, such as `lights.mcpack.key`.
        const single = resolved.packs.length === 1 && resolved.packs[0]!.folder === '.';
        const packKey = single ? await readFileIfPresent(contentKeyFileOf(absolute)) : undefined;
        return packKey === undefined ? resolved : { ...resolved, key: packKey };
    }

    /**
     * Unpacks an archive and checks each of its packs.
     * @param lockOf - The lock entry, given the version the archive installs as; its list of packs
     *   is added here.
     */
    private fromArchive(key: string, bytes: Uint8Array, lockOf: (version: string) => LockedAddon): Resolved {
        const { packs, worlds, skipped } = unpackArchive(key, bytes);
        const resolvedPacks = packs.map(({ folder, files }) => ({
            folder,
            summary: this.checked(key, summarizeFiles(key, files))
        }));
        const files = new Map<string, Uint8Array>();
        for (const { folder, files: packFiles, key: packKey } of packs) {
            for (const [name, data] of packFiles) files.set(folder === '.' ? name : `${folder}/${name}`, data);
            // Beside the pack's folder, where the resource packs read it, and out of the zip a
            // client downloads.
            if (packKey !== undefined && folder !== '.') files.set(contentKeyFileOf(folder), packKey);
        }
        // The packs' addon.json files say what the addon needs now, whatever an older lock said.
        const { dependencies: _dependencies, ...locked } = lockOf(versionOf(resolvedPacks));
        const dependencies = lockedDependenciesOf(key, resolvedPacks);
        return {
            // An index's addon is one behavior pack, which its lock needs no list of packs for.
            locked: isSourceLock(locked)
                ? { ...locked, ...dependencies }
                : { ...locked, packs: lockedPacksOf(resolvedPacks), ...dependencies },
            packs: resolvedPacks,
            files,
            worlds,
            skipped
        };
    }

    /** Refuses a pack whose `addon.json` asks for a newer server than this one. */
    private checked(key: string, summary: PackSummary): PackSummary {
        if (summary.minServer !== undefined && !serverMeets(this.options.serverVersion, summary.minServer))
            throw new PrismarineAddonErrors.AddonNeedsNewerServer({
                name: key,
                version: summary.version,
                minServer: summary.minServer,
                server: releaseOf(this.options.serverVersion)
            });
        return summary;
    }

    /**
     * Puts a resolved addon into its folder, its files or a link to the folder it came from, and
     * imports the worlds of its archive that an earlier install did not.
     *
     * @param previous - What the key locked before, whose imported worlds stay as they are.
     * @returns What to lock, the levels its worlds became included.
     */
    /** Takes an addon's folder away, and the content key beside it. */
    private async removeFolder(key: string): Promise<void> {
        const target = path.join(this.addonsDirectory, key);
        await removeAddonFolder(target);
        await rm(contentKeyFileOf(target), { force: true });
    }

    private async place(key: string, resolved: Resolved, previous?: LockedAddon): Promise<LockedAddon> {
        await mkdir(this.addonsDirectory, { recursive: true });
        const target = path.join(this.addonsDirectory, key);
        // The key of an addon that is one encrypted pack goes beside its folder, and one an
        // earlier version left goes away.
        if (resolved.key === undefined) await rm(contentKeyFileOf(target), { force: true });
        else await writeFile(contentKeyFileOf(target), resolved.key);
        if (resolved.files !== undefined) {
            const leftover = await writePackFolder(target, resolved.files);
            if (leftover !== undefined)
                this.options.log.warn(
                    `${key}'s old version stays in ${leftover.path}, since deleting it failed: ${leftover.reason}`
                );
            return this.importWorlds(key, resolved, previous);
        }
        // Linking replaces the addon's folder, so a source that is that folder, or inside it,
        // would be deleted before it is linked. Resolved paths, so no link hides the overlap.
        const source = await realpath(resolved.folder!);
        const destination = path.join(await realpath(this.addonsDirectory), key);
        if (source === destination || source.startsWith(`${destination}${path.sep}`))
            throw new PrismarineAddonErrors.AddonSourceInsideTarget({ key, path: source });
        await removeAddonFolder(target);
        // A junction on Windows, which needs no administrator rights; other systems ignore the type.
        await symlink(resolved.folder!, target, 'junction');
        return resolved.locked;
    }

    /**
     * Imports each world of an archive whose member an earlier install of the key did not import,
     * and records the level it became. A world imports once: a level is the owner's to keep, so
     * reinstalling the archive, or restoring it on another machine, never makes a second copy.
     */
    private async importWorlds(key: string, resolved: Resolved, previous?: LockedAddon): Promise<LockedAddon> {
        const { locked, worlds = [] } = resolved;
        if (isSourceLock(locked) || worlds.length === 0) return locked;
        const before = previous === undefined || isSourceLock(previous) ? [] : (previous.worlds ?? []);
        const recorded: LockedWorld[] = [];
        for (const world of worlds) {
            const known = before.find(({ member }) => member === world.member);
            if (known !== undefined) {
                recorded.push(known);
                continue;
            }
            const label = world.member === '' ? key : `${key}'s ${world.member}`;
            if (this.options.importWorld === undefined) {
                this.options.log.warn(`${label} is a world, which this server does not import`);
                continue;
            }
            let level: { readonly id: string; readonly name: string };
            try {
                level = await this.options.importWorld({ key, ...world });
            } catch (error: unknown) {
                // The worlds before it are levels already, so the lock has to record them: a
                // failure here leaves this one out, and the next install of the archive tries it
                // again.
                this.options.log.error(
                    `Could not import ${label}: ${messageOf(error)}; delete addons/${key} and run addon sync to try again`
                );
                continue;
            }
            recorded.push({ member: world.member, level: level.id });
            this.options.log.info(
                `Imported ${label} as the level ${level.name} (${level.id}); world attach ${level.name} puts it in play`
            );
        }
        return recorded.length === 0 ? locked : { ...locked, worlds: recorded };
    }

    /**
     * Whether an addon's folder holds what its lock says: the locked version's manifest, or a link
     * to the locked folder. A copy of that folder, which a backup can make of a link, is not one,
     * since edits to the folder would no longer reach it.
     */
    private async isPresent(key: string, locked: LockedAddon): Promise<boolean> {
        const target = path.join(this.addonsDirectory, key);
        if (isPathLock(locked) && locked.sha256 === undefined) {
            const link = await lstat(target).catch(() => undefined);
            if (link === undefined || !link.isSymbolicLink()) return false;
            const linked = await realpath(target).catch(() => undefined);
            const source = await realpath(path.resolve(this.options.directory, locked.path)).catch(() => undefined);
            return linked !== undefined && linked === source;
        }
        const installed = await this.packsOf(key);
        if (isSourceLock(locked) || locked.packs === undefined)
            return (
                installed.length === 1 &&
                installed[0]!.folder === '.' &&
                installed[0]!.summary.version === locked.version
            );
        if (locked.packs.length === 0) return (await stat(target).catch(() => undefined))?.isDirectory() === true;
        return (
            installed.length === locked.packs.length &&
            locked.packs.every((pack) =>
                installed.some(
                    ({ folder, summary }) =>
                        folder === pack.folder && summary.uuid === pack.uuid && summary.version === pack.version
                )
            )
        );
    }

    /** The packs an installed addon's folder holds, none when it has no readable pack. */
    private packsOf(key: string): Promise<InstalledPack[]> {
        return readInstalledPacks(key, path.join(this.addonsDirectory, key));
    }
}

/**
 * A record's own entry for a key. A key such as `constructor` is an addon name, and a plain
 * object inherits a property of that name, which must not read as an addon.
 */
const own = <T>(record: Readonly<Record<string, T>>, key: string): T | undefined =>
    Object.hasOwn(record, key) ? record[key] : undefined;

/** The lock's record of the packs a resolution installs. */
const lockedPacksOf = (packs: readonly ResolvedPack[]) =>
    packs.map(({ folder, summary }) => ({ folder, type: summary.kind, uuid: summary.uuid, version: summary.version }));

/**
 * Whether a lock of an archive from a URL or a path was written before locks listed an archive's
 * packs. An `.mcaddon` installed then installed its behavior pack alone, so it installs again from
 * what the lock pins, to take the rest. An index's addon is one behavior pack, and a linked folder
 * has no archive, so neither needs it.
 */
const predatesContents = (locked: LockedAddon): boolean =>
    !isSourceLock(locked) && locked.sha256 !== undefined && locked.packs === undefined;

/**
 * What an operation resolved, in the order it places them: each addon after every addon it needs,
 * so a placement that fails leaves no addon in place without what it needs. The addon asked for,
 * which comes first in `placing`, goes last, and an archive's worlds import only once everything
 * it needs is in place.
 *
 * @param graph - The addons with what the operation resolved locked.
 */
const placeOrder = (placing: ReadonlyMap<string, Resolved>, graph: AddonGraph): [string, Resolved][] => {
    const order: [string, Resolved][] = [];
    const seen = new Set<string>();
    const visit = (key: string): void => {
        const item = placing.get(key);
        if (item === undefined || seen.has(key)) return;
        seen.add(key);
        for (const edge of edgesOf(graph, key)) if (!edge.taken) visit(edge.key);
        order.push([key, item]);
    };
    for (const key of [...placing.keys()].reverse()) visit(key);
    return order;
};

/** The locks with what an operation resolved in place of what they held. */
const lockedWith = (
    locks: ReadonlyMap<string, LockedAddon>,
    placing: ReadonlyMap<string, Resolved>
): Map<string, LockedAddon> => new Map([...locks, ...[...placing].map(([key, { locked }]) => [key, locked] as const)]);

/** Whether two key lists are the same, in the same order. */
const sameKeys = (a: readonly string[], b: readonly string[]): boolean =>
    a.length === b.length && a.every((key, index) => key === b[index]);

/** A lock without what it says about deprecation, which does not change the pack it pins. */
const pinOf = (locked: LockedAddon): LockedAddon => {
    if (!isSourceLock(locked)) return locked;
    const { deprecated: _deprecated, replacedBy: _replacedBy, ...pin } = locked;
    return pin;
};

/** Whether two locks pin the same pack from the same place. */
const sameLock = (a: LockedAddon, b: LockedAddon): boolean => JSON.stringify(pinOf(a)) === JSON.stringify(pinOf(b));

/** A record without one key. */
const without = <T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> =>
    Object.fromEntries(Object.entries(record).filter(([each]) => each !== key));

/** Whether a lock entry is still one the request allows, so a sync keeps it. */
const allows = (key: string, request: AddonRequest, locked: LockedAddon): boolean => {
    if ('source' in request)
        return (
            isSourceLock(locked) &&
            locked.source === request.source &&
            locked.name === (request.name ?? key) &&
            satisfiesAddonRange(locked.version, request.version)
        );
    if ('url' in request) return !isSourceLock(locked) && !isPathLock(locked) && locked.url === request.url;
    return isPathLock(locked) && locked.path === request.path;
};

/** Whether a version falls in every range. */
const inRanges = (version: string, ranges: readonly AddonRange[]): boolean =>
    ranges.every(({ range }) => satisfiesAddonRange(version, range));

/** What `addons.json` would ask for to install a lock again: its source and name in any version, or where it came from. */
const requestOf = (locked: LockedAddon): AddonRequest => {
    if (isSourceLock(locked)) return { source: locked.source, name: locked.name, version: '*' };
    if (isPathLock(locked)) return { path: locked.path };
    return { url: locked.url };
};

/** Whether a request asks for the addon a lock installed from a source, under the same key. */
const isSameSourceAddon = (key: string, request: AddonRequest, locked: LockedAddon): boolean =>
    'source' in request &&
    isSourceLock(locked) &&
    locked.source === request.source &&
    locked.name === (request.name ?? key);

/**
 * The `dependencies` a lock records for an addon's packs: what each behavior pack's `addon.json`
 * lists, by install id in id order.
 *
 * @throws {PrismarineAddonErrors.AddonDependencyRangesDiffer} When two packs list one addon with
 *   different ranges, since the lock records one.
 */
const lockedDependenciesOf = (key: string, packs: readonly { readonly summary: PackSummary }[]): LockedDependencies => {
    const declared = new Map<string, string>();
    for (const { summary } of packs)
        for (const [id, range] of Object.entries(summary.addonDependencies ?? {})) {
            const other = declared.get(id);
            if (other !== undefined && other !== range)
                throw new PrismarineAddonErrors.AddonDependencyRangesDiffer({
                    key,
                    dependency: id,
                    ranges: `${other}, ${range}`
                });
            declared.set(id, range);
        }
    if (declared.size === 0) return {};
    return { dependencies: Object.fromEntries([...declared].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) };
};
