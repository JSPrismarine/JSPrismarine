import {
    JAVA_PREVIEW_KEY_SUFFIX,
    javaServerCacheFolder,
    pinnedJavaReleases,
    readGeneratedJavaVersion
} from '@jsprismarine/bedrock-data/sources';
import { findJavaWorldgenSources } from '@jsprismarine/prismarine/world/generators/datadriven/javaWorldgenSources';

/**
 * Which pinned Java release a parity run plays.
 *
 * The behavior families run once on the default release and once more on the preview
 * (`docs/plans/multi-version-gameplay.md`, section 3). `JSP_JAVA_RELEASE` picks the release; unset,
 * the run plays the default `sources.json` names. Every server content stack, world and loader the
 * families build reads the release from here, the way a server reads `content-java-version`.
 *
 * This module reads one JSON file through `@jsprismarine/bedrock-data/sources` and imports
 * nothing heavier than `javaWorldgenSources`, so `references.ts` can import it and
 * `scripts/capture-corpus.ts` can still load that under plain node.
 */

/** The environment variable that names the Java release a parity run plays. */
export const JAVA_RELEASE_ENV = 'JSP_JAVA_RELEASE';

/**
 * The release a run plays: the value of {@link JAVA_RELEASE_ENV}, or the default release when it
 * is unset or empty.
 *
 * @param value - The variable's value.
 * @throws {Error} When the value names a release `sources.json` does not pin. A typo would
 *   otherwise run the default and record its rows as the preview's.
 */
export const parityJavaRelease = (value: string | undefined = process.env[JAVA_RELEASE_ENV]): string => {
    const release = value?.trim() ?? '';
    if (release === '') return javaServerCacheFolder;
    if (!pinnedJavaReleases.includes(release)) {
        throw new Error(
            `${JAVA_RELEASE_ENV} names ${release}, which sources.json does not pin; it pins ${pinnedJavaReleases.join(', ')}`
        );
    }
    return release;
};

/** The Java release this run plays. */
export const PARITY_JAVA_RELEASE: string = parityJavaRelease();

/** Whether this run plays the default release, rather than the preview. */
export const PLAYS_DEFAULT_RELEASE: boolean = PARITY_JAVA_RELEASE === javaServerCacheFolder;

/**
 * What a content build adds to its pack stack request so it loads this run's release.
 *
 * Empty on the default, so a default run resolves the stack exactly as a server with no
 * `content-java-version` does, including its fallback when the cache lacks the datapack. A named
 * release has to be generated, and the build stops when it is not.
 */
export const PARITY_PACK_REQUEST: { readonly javaVersion?: string } = PLAYS_DEFAULT_RELEASE
    ? {}
    : { javaVersion: PARITY_JAVA_RELEASE };

/**
 * The key this run's rows of one family are recorded under in `goldens/behavior-gaps.json`: the
 * family id on the default, and on the preview the id with `JAVA_PREVIEW_KEY_SUFFIX` after it, so
 * the preview's rows sit beside the default's without colliding and `java:track` can carry them.
 */
export const behaviorGapsKey = (family: string): string =>
    PLAYS_DEFAULT_RELEASE ? family : `${family}${JAVA_PREVIEW_KEY_SUFFIX}`;

let dataVersion: { readonly value: number | undefined } | undefined;

/**
 * The data version of the release this run plays, from the `version.json` of the datapack it
 * loads, or undefined when this checkout has not generated it. Behavior gates compare it.
 *
 * @throws {Error} When the datapack found, such as one `JSP_VANILLA_DATAPACK` points at, belongs
 *   to another release than the run plays.
 */
export const parityJavaDataVersion = (): number | undefined => {
    if (dataVersion !== undefined) return dataVersion.value;
    const datapack = findJavaWorldgenSources(PARITY_JAVA_RELEASE)?.datapack;
    const record = datapack === undefined ? undefined : readGeneratedJavaVersion(datapack);
    if (record !== undefined && record.release !== PARITY_JAVA_RELEASE) {
        throw new Error(
            `the run plays Java ${PARITY_JAVA_RELEASE}, but the datapack at ${datapack} is ${record.release}'s; ` +
                'point JSP_VANILLA_DATAPACK and JSP_JAVA_REPORTS at the release the run plays, or unset them'
        );
    }
    dataVersion = { value: record?.dataVersion };
    return dataVersion.value;
};

/**
 * Makes a test world report this run's release, so a gated copy of Java code runs as it.
 *
 * @param world - A world whose `javaDataVersion` the gates read, before anything reads its facts.
 * @returns The same world.
 */
export const playingParityRelease = <World extends { javaDataVersion: number | undefined }>(world: World): World => {
    world.javaDataVersion = parityJavaDataVersion();
    return world;
};

/**
 * Makes a voxel block world's dimension report this run's release to the block behaviors.
 *
 * @param dimension - A `VoxelDimension` from `@jsprismarine/block-behaviors`.
 * @returns The same dimension.
 */
export const dimensionPlayingParityRelease = <Dimension extends { runsJavaDataVersion: number | undefined }>(
    dimension: Dimension
): Dimension => {
    dimension.runsJavaDataVersion = parityJavaDataVersion();
    return dimension;
};

/**
 * Whether reference data captured from one release can be compared with this run. A Java golden
 * or vector set is a recording of one release, so a run on another has nothing to stand on.
 *
 * @param release - The release the reference was captured from.
 */
export const measuresRelease = (release: string): boolean => release === PARITY_JAVA_RELEASE;
