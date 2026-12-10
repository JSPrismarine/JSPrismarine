/**
 * What `sources.json` should pin next, given what Mojang has published.
 *
 * The repository pins one Java release as the default and at most one newer snapshot,
 * pre-release or release candidate as the preview. This module compares those pins with
 * piston-meta's version manifest and names the single change the java-bringup skill would make:
 * re-pin the preview, promote a shipped release to the default, start a preview for a new cycle,
 * or nothing. `track.ts` prints the decision and applies it; this module only decides, so the
 * rules are tested without the network.
 */
import { JAVA_PREVIEW_KEY_SUFFIX } from '../../src/sources.ts';
import { compareJavaReleases, type JavaServerData } from '../fetch/manifest.ts';
import { isRecord } from '../isRecord.ts';

/** One entry of piston-meta's `version_manifest_v2.json`. */
export interface PistonVersion {
    readonly id: string;
    /** Mojang's channel. Pre-releases and release candidates are `snapshot` here too. */
    readonly type: string;
    /** The URL of the version's own JSON, which names its server and client jars. */
    readonly url: string;
    readonly releaseTime: string;
}

/** The fields of piston-meta's `version_manifest_v2.json` the tracker reads. */
export interface PistonManifest {
    readonly versions: readonly PistonVersion[];
}

/** Where a Java version id falls in Mojang's cycle, read from its spelling. */
export type JavaVersionKind = 'snapshot' | 'pre-release' | 'release-candidate' | 'release';

/**
 * The kind of a Java version id, such as `26.4-snapshot-8`, `26.4-pre-3`, `26.4-rc-1` or `26.4`.
 *
 * piston-meta files pre-releases and release candidates under `snapshot`, so the spelling is
 * the only place the difference shows.
 */
export const javaVersionKind = (id: string): JavaVersionKind => {
    const dash = id.indexOf('-');
    if (dash < 0) return 'release';
    const suffix = id.slice(dash + 1);
    if (suffix.startsWith('rc')) return 'release-candidate';
    if (suffix.startsWith('pre')) return 'pre-release';
    return 'snapshot';
};

/**
 * The release a version id leads to: `26.4` for `26.4-pre-3`, `26.4-snapshot-8` and `26.4`.
 */
export const javaReleaseCycle = (id: string): string => {
    const dash = id.indexOf('-');
    return dash < 0 ? id : id.slice(0, dash);
};

/** A data pack format, `[major, minor]`, as a jar's `version.json` declares it. */
export type DataPackFormat = readonly [major: number, minor: number];

/** The change the tracker would make to `sources.json`. */
export type TrackingDecision =
    | {
          /** Nothing newer that the rules act on. */
          readonly action: 'none';
          /** Newer versions the rules leave alone, with why, for the log. */
          readonly skipped: readonly { readonly id: string; readonly reason: string }[];
      }
    | {
          /** Replace the preview with a newer pre-release or release candidate of its cycle. */
          readonly action: 'repin';
          readonly from: string;
          readonly to: string;
      }
    | {
          /**
           * Pin a shipped release as the default. `from` is the default it replaces, and
           * `preview` the preview it retires, when one is pinned.
           */
          readonly action: 'promote';
          readonly from: string;
          readonly to: string;
          readonly preview: string | undefined;
      }
    | {
          /** Pin the first version of a new cycle as the preview, when none is pinned. */
          readonly action: 'start-preview';
          readonly to: string;
      };

/** The newest of some version ids, or undefined for none. */
const newest = (ids: readonly string[]): string | undefined =>
    ids.reduce<string | undefined>(
        (best, id) => (best === undefined || compareJavaReleases(id, best) > 0 ? id : best),
        undefined
    );

/**
 * Decides what to pin next.
 *
 * The rules, in order:
 *
 * 1. A published release newer than the default is promoted. It replaces the default and
 *    retires the preview when the preview belongs to its cycle or an older one.
 * 2. With a preview pinned, the newest pre-release or release candidate of the preview's cycle
 *    replaces it when newer. Otherwise the newest snapshot of the same cycle replaces it when its
 *    data pack format major is above the preview's, as the skill re-pins a snapshot. piston-meta
 *    does not publish the format, so this needs `formats` to name both, read from the jars; a
 *    snapshot whose format is not known, or moved only its minor, is skipped with why.
 * 3. With no preview pinned, the newest version of the newest cycle after the default starts
 *    one, whatever its kind, since a cycle's first snapshot always moves the format major.
 *
 * @param manifest - piston-meta's version manifest.
 * @param pinned - The `javaServer` section of `sources.json`.
 * @param formats - The data pack format of each version whose jar was read, by id: the preview's
 *   and the newest snapshot of its cycle, when the caller looked.
 */
export const decideJavaTracking = (
    manifest: PistonManifest,
    pinned: JavaServerData,
    formats: ReadonlyMap<string, DataPackFormat> = new Map()
): TrackingDecision => {
    const current = pinned.defaultVersion;
    const preview = Object.keys(pinned.versions).find((id) => pinned.versions[id]?.preview === true);
    const ids = manifest.versions.map((version) => version.id);

    const release = newest(
        ids.filter((id) => javaVersionKind(id) === 'release' && compareJavaReleases(id, current) > 0)
    );
    if (release !== undefined) {
        const retires = preview !== undefined && compareJavaReleases(javaReleaseCycle(preview), release) <= 0;
        return { action: 'promote', from: current, to: release, preview: retires ? preview : undefined };
    }

    const ahead = ids.filter((id) => compareJavaReleases(id, preview ?? current) > 0);
    if (preview === undefined) {
        const to = newest(ahead);
        return to === undefined ? { action: 'none', skipped: [] } : { action: 'start-preview', to };
    }

    const cycle = javaReleaseCycle(preview);
    const sameCycle = ahead.filter((id) => javaReleaseCycle(id) === cycle);
    const repin = newest(sameCycle.filter((id) => javaVersionKind(id) !== 'snapshot'));
    if (repin !== undefined) return { action: 'repin', from: preview, to: repin };

    const pinnedFormat = formats.get(preview);
    const snapshot = newest(sameCycle);
    const snapshotFormat = snapshot === undefined ? undefined : formats.get(snapshot);
    if (snapshot !== undefined && pinnedFormat !== undefined && snapshotFormat !== undefined) {
        if (snapshotFormat[0] > pinnedFormat[0]) return { action: 'repin', from: preview, to: snapshot };
    }

    const snapshotReason = (id: string): string => {
        const format = formats.get(id);
        if (format === undefined || pinnedFormat === undefined) {
            return 'a snapshot of the preview cycle whose data pack format was not read';
        }
        return (
            `a snapshot of the preview cycle at data pack format ${format.join('.')}, which moves no major ` +
            `from the preview's ${pinnedFormat.join('.')}`
        );
    };
    return {
        action: 'none',
        skipped: ahead.map((id) => ({
            id,
            reason:
                javaReleaseCycle(id) === cycle
                    ? snapshotReason(id)
                    : `a later cycle than the preview ${preview}, which keeps the one preview slot until ${cycle} ships`
        }))
    };
};

/**
 * The snapshot of the preview's cycle whose jar {@link decideJavaTracking} needs read to decide a
 * re-pin: the newest one a decision without formats skipped, or undefined when it skipped none.
 *
 * @param decision - A decision made without formats.
 * @param preview - The pinned preview.
 */
export const snapshotToMeasure = (decision: TrackingDecision, preview: string | undefined): string | undefined =>
    decision.action !== 'none' || preview === undefined
        ? undefined
        : newest(
              decision.skipped.map(({ id }) => id).filter((id) => javaReleaseCycle(id) === javaReleaseCycle(preview))
          );

/** Rebuilds an object with one key renamed in place, keeping every other key's position. */
export const renameKey = (
    record: Record<string, unknown>,
    from: string,
    to: string,
    value: unknown
): Record<string, unknown> =>
    Object.fromEntries(Object.entries(record).map(([key, entry]) => (key === from ? [to, value] : [key, entry])));

/** The parity golden of Java fingerprints, relative to the repository root, which `java:sources` stamps. */
export const JAVA_SOURCES_GOLDEN = 'packages/parity/goldens/java-sources.json';

/** The parity golden of recorded behavior gaps, relative to the repository root. */
export const BEHAVIOR_GAPS_GOLDEN = 'packages/parity/goldens/behavior-gaps.json';

/**
 * The directories of generated data named for a release: every directory called exactly `release`
 * among the tracked files outside the dated notes under `docs/`, such as tables, goldens and
 * vectors. `java:track` moves them to a preview's successor and `java:retire` deletes them.
 *
 * @param files - The tracked files, relative to the repository root with `/` separators.
 * @param release - The release id.
 * @returns Each directory, relative to the repository root, in path order.
 */
export const releaseDirectories = (files: readonly string[], release: string): string[] => {
    const roots = new Set<string>();
    for (const file of files) {
        if (file === '' || file.startsWith('docs/')) continue;
        const segments = file.split('/');
        const index = segments.indexOf(release);
        if (index > 0 && index < segments.length - 1) roots.add(segments.slice(0, index + 1).join('/'));
    }
    return [...roots].sort();
};

/**
 * The reference a parity gap row carries when the release's own regeneration recorded it, such as
 * a `java.transcriptions` row, so the row belongs to that release.
 */
export const javaGapReference = (release: string): string => `Java ${release}`;

/** A family's rows in a gap record, by row id: each one's kind, reason and reference. */
export type GapRows = Record<string, Record<string, unknown>>;

/**
 * A parity gap record, keyed by family and then row id, after the preview `from` retires for `to`.
 *
 * A row whose reference is `Java <from>` in a family's own key, such as a `java.transcriptions`
 * row, is dropped: the regeneration records it again. The preview's own rows, under
 * `<family>@preview`, are what the behavior families showed on the retired preview, and nothing in
 * the tracker plays them again, so they are carried, their `Java <from>` reference renamed:
 *
 * - on a re-pin they stay the new preview's rows, and the merge group's preview run reports the
 *   ones `to` closed as stale;
 * - on a promotion `to` is the default, so they join its family's rows, taking a row of the same
 *   id, and the preview keys go.
 *
 * @param gaps - The record, keyed by family; a preview key ends in {@link JAVA_PREVIEW_KEY_SUFFIX}.
 * @param from - The retired preview's id.
 * @param to - The id that replaces it.
 * @param promote - Whether `to` becomes the default, rather than the next preview.
 * @returns The record to write, with its keys in their original order.
 */
export const carriedGaps = (
    gaps: Readonly<Record<string, unknown>>,
    from: string,
    to: string,
    promote: boolean
): Record<string, unknown> => {
    const rename = (row: Record<string, unknown>): Record<string, unknown> =>
        row.reference === javaGapReference(from) ? { ...row, reference: javaGapReference(to) } : row;
    const rowsOf = (value: unknown): GapRows => {
        const rows: GapRows = {};
        if (isRecord(value)) for (const [id, row] of Object.entries(value)) if (isRecord(row)) rows[id] = row;
        return rows;
    };

    const next: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(gaps)) {
        if (key.endsWith(JAVA_PREVIEW_KEY_SUFFIX)) {
            if (!promote)
                next[key] = Object.fromEntries(Object.entries(rowsOf(value)).map(([id, row]) => [id, rename(row)]));
            continue;
        }
        next[key] = Object.fromEntries(
            Object.entries(rowsOf(value)).filter(([, row]) => row.reference !== javaGapReference(from))
        );
    }
    if (promote) {
        for (const [key, value] of Object.entries(gaps)) {
            if (!key.endsWith(JAVA_PREVIEW_KEY_SUFFIX)) continue;
            const family = key.slice(0, -JAVA_PREVIEW_KEY_SUFFIX.length);
            const carried = Object.entries(rowsOf(value)).map(([id, row]) => [id, rename(row)] as const);
            const merged = { ...rowsOf(next[family]), ...Object.fromEntries(carried) };
            next[family] = Object.fromEntries(
                Object.entries(merged).sort(([left], [right]) => left.localeCompare(right, 'en'))
            );
        }
    }
    return next;
};

/**
 * The `javaServer` section after a decision, with `entry` as the pin for `decision.to`.
 *
 * A promotion keeps the old default pinned beside the new one until a maintainer retires it, so
 * the old default takes the Bedrock protocol it pairs with now. The new default takes the
 * protocol the preview it replaces paired with, the Bedrock drop Mojang shipped it in, whenever
 * that differs from `bds.defaultProtocolVersion`: promoting a release before the Bedrock default
 * reaches its drop would otherwise map its new identifiers onto the older palette.
 *
 * @param data - The `javaServer` section before the change.
 * @param decision - What {@link decideJavaTracking} decided.
 * @param entry - The measured pin for `decision.to`.
 * @param pairedProtocol - The Bedrock protocol each pinned release pairs with before the change.
 * @param bedrockDefault - `bds.defaultProtocolVersion`, which a default with no protocol of its own
 *   pairs with.
 */
export const nextJavaServer = (
    data: JavaServerData & Record<string, unknown>,
    decision: Exclude<TrackingDecision, { action: 'none' }>,
    entry: Record<string, unknown>,
    pairedProtocol: (release: string) => number | undefined,
    bedrockDefault: number
): Record<string, unknown> => {
    const versions: Record<string, unknown> = { ...data.versions };
    switch (decision.action) {
        case 'repin':
            return { ...data, versions: renameKey(versions, decision.from, decision.to, entry) };
        case 'start-preview':
            return { ...data, versions: { ...versions, [decision.to]: entry } };
        case 'promote': {
            const kept = {
                ...data.versions[decision.from],
                bedrockProtocol: pairedProtocol(decision.from) ?? bedrockDefault
            };
            const drop = decision.preview === undefined ? undefined : pairedProtocol(decision.preview);
            const promoted =
                drop === undefined || drop === bedrockDefault ? entry : { ...entry, bedrockProtocol: drop };
            const withRelease =
                decision.preview === undefined
                    ? { ...versions, [decision.to]: promoted }
                    : renameKey(versions, decision.preview, decision.to, promoted);
            return { ...data, defaultVersion: decision.to, versions: { ...withRelease, [decision.from]: kept } };
        }
    }
};
