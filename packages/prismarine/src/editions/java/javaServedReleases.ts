/**
 * Which Java Edition releases a server lets join, from the release its content runs.
 */
import type { JavaProtocol } from '@jsprismarine/protocol/java/versions/javaRelease';
import { JAVA_PREVIEW_RELEASE, JAVA_RELEASES } from '@jsprismarine/protocol/java/versions/javaReleases';

/**
 * The releases a server whose content runs `contentRelease` speaks, newest first. A server running
 * the preview, which `content-java-version` names, speaks the preview alone: its world holds the
 * preview's blocks, items and registries, which a client of an older release lacks. Any other
 * server speaks the releases.
 * @param contentRelease - The Java release the content runs, as `content-java-version` names it,
 *   or undefined for the default.
 * @returns The releases, never empty.
 */
export const javaServedReleases = (contentRelease: string | undefined): readonly JavaProtocol[] =>
    JAVA_PREVIEW_RELEASE !== undefined &&
    contentRelease === JAVA_PREVIEW_RELEASE.minecraftVersion &&
    !JAVA_RELEASES.includes(JAVA_PREVIEW_RELEASE)
        ? [JAVA_PREVIEW_RELEASE]
        : JAVA_RELEASES;
