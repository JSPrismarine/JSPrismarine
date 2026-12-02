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
import { compareJavaReleases, type JavaServerData } from '../fetch/manifest.ts';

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
 *    replaces it when newer. A newer snapshot of the same cycle is skipped: the skill re-pins a
 *    snapshot only when its data pack format major moved, which only the jar can tell.
 * 3. With no preview pinned, the newest version of the newest cycle after the default starts
 *    one, whatever its kind, since a cycle's first snapshot always moves the format major.
 *
 * @param manifest - piston-meta's version manifest.
 * @param pinned - The `javaServer` section of `sources.json`.
 */
export const decideJavaTracking = (manifest: PistonManifest, pinned: JavaServerData): TrackingDecision => {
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

    return {
        action: 'none',
        skipped: ahead.map((id) => ({
            id,
            reason:
                javaReleaseCycle(id) === cycle
                    ? 'a snapshot of the preview cycle; re-pin it by hand if its data pack format major moved'
                    : `a later cycle than the preview ${preview}, which keeps the one preview slot until ${cycle} ships`
        }))
    };
};
