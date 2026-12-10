/**
 * Where `fetch:sources` caches the pinned upstream sources, by the folder names it gives them.
 *
 * The fetch cache can hold several versions of one source: every pinned Bedrock Dedicated Server
 * caches under `bds/v<protocol>/`, and a bumped `bedrock-samples` pin lands beside the old one. A
 * reader that takes the first folder it lists runs on whichever version the file system lists
 * first. These name the folder of the version `sources.json` pins as the default, so a reader
 * can prefer it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import sources from '../sources.json' with { type: 'json' };

/**
 * The Bedrock protocol whose capture the unversioned exports carry, `bds.defaultProtocolVersion`.
 * It can trail the newest release the server speaks until that release's capture becomes the
 * default.
 */
export const defaultProtocolVersion: number = sources.bds.defaultProtocolVersion;

/** What `sources.json` pins for each Bedrock Dedicated Server, read through the field every entry has. */
const pinnedBds: Readonly<Record<string, { readonly minecraftVersion: string }>> = sources.bds.versions;

/**
 * The game version of the default protocol's Bedrock Dedicated Server, such as `1.26.70`, which a
 * server of the default protocol reports itself as.
 */
export const defaultMinecraftVersion: string = pinnedBds[String(defaultProtocolVersion)]?.minecraftVersion ?? '';

/** The `bds/` cache folder of the default Bedrock Dedicated Server, such as `v2225`. */
export const defaultBdsCacheFolder: string = `v${defaultProtocolVersion}`;

/** The `bedrock-samples/` cache folder of the pinned `Mojang/bedrock-samples` release. */
export const bedrockSamplesCacheFolder: string = sources.bedrockSamples.tag;

/**
 * The default Java Edition release `sources.json` pins, such as `26.3`, which names its folder
 * under `java-server/`, `vanilla-datapack/` and `java-reports/`.
 */
export const javaServerCacheFolder: string = sources.javaServer.defaultVersion;

/**
 * Every Java Edition release `sources.json` pins, the default and any preview, in manifest order.
 * The server runs one of these; `content-java-version` in its config picks which.
 */
export const pinnedJavaReleases: readonly string[] = Object.keys(sources.javaServer.versions);

/**
 * The environment variable that names the Java release a test run plays, as the parity suite's
 * run on the preview sets it. Unset, a run plays the default release.
 */
export const JAVA_RELEASE_ENV = 'JSP_JAVA_RELEASE';

/**
 * The Java release a test run plays: the one {@link JAVA_RELEASE_ENV} names, or the default
 * release when it is unset or empty. The parity suite and the tests that read an oracle's
 * `vectors/<release>/` files both read it, so a run compares one release throughout.
 *
 * @param value - The variable's value.
 * @returns The release, or `undefined` when the value names one `sources.json` does not pin, which
 *   the caller reports: a typo would otherwise run the default and record it as another release.
 */
export const javaReleaseUnderTest = (value: string | undefined = process.env[JAVA_RELEASE_ENV]): string | undefined => {
    const release = value?.trim() ?? '';
    if (release === '') return javaServerCacheFolder;
    return pinnedJavaReleases.includes(release) ? release : undefined;
};

/** One (Java release, Bedrock protocol) pair that mapping and item tables are generated for. */
export interface JavaBedrockPair {
    /** The Java Edition release id, the name of the tables' release directory. */
    java: string;
    /** The Bedrock protocol whose capture the tables map onto. */
    protocol: number;
}

/** The parts of `sources.json` a pair is derived from. */
export interface PairedSources {
    readonly bds: {
        readonly defaultProtocolVersion: number;
        readonly versions: Readonly<Record<string, { readonly url: string; readonly preview?: boolean }>>;
    };
    readonly javaServer: {
        readonly defaultVersion: string;
        readonly versions: Readonly<
            Record<string, { readonly url: string; readonly preview?: boolean; readonly bedrockProtocol?: number }>
        >;
    };
}

/** The `javaServer` section, read through the shape every pinned entry shares. */
const pinnedJava: PairedSources['javaServer'] = sources.javaServer;

/**
 * The Java Edition snapshot, pre-release or release candidate `sources.json` pins as the preview,
 * such as `26.4-pre-1`, or undefined when it pins none.
 */
export const javaPreviewRelease: string | undefined = Object.keys(pinnedJava.versions).find(
    (release) => pinnedJava.versions[release]?.preview === true
);

/**
 * What marks the Java preview's own rows in a record keyed by family, such as the parity suite's
 * `goldens/behavior-gaps.json`: `entities.behavior@preview` holds what the preview shows beside
 * the default release's `entities.behavior`. `java:track` carries those rows over when it re-pins
 * the preview or promotes it.
 */
export const JAVA_PREVIEW_KEY_SUFFIX = '@preview';

/**
 * The (Java release, Bedrock protocol) pairs the manifest implies. Mojang ships one game drop to
 * both editions, so the default Java release pairs with `bds.defaultProtocolVersion`, or with the
 * `bedrockProtocol` its entry names, and a Java preview pairs with the newest pinned Bedrock
 * protocol: the Bedrock preview when one is pinned, or a release newer than the default, as when
 * the Bedrock release ships before the Bedrock default moves to it. A default names one after a
 * promotion that beat the Bedrock default to the new drop: the release keeps the protocol it was
 * paired with as the preview, so its new identifiers are not mapped onto an older palette. A Java
 * preview pinned before its Bedrock counterpart pairs with the default protocol, and its new
 * identifiers show up as mapping losses until the Bedrock protocol is pinned. A Bedrock preview
 * with no Java preview pairs with nothing.
 *
 * Any other pinned release, such as a release brought up before it becomes the default, pairs
 * with the protocol its entry names in `bedrockProtocol`. Which Bedrock drop matches it is a
 * maintainer's call, so it is declared rather than derived; loading the manifest fails when such
 * an entry lacks one.
 *
 * @param manifest - The `bds` and `javaServer` sections of `sources.json`.
 * @returns The default pair first, then the preview pair when a Java preview is pinned, then each
 * other release that declares `bedrockProtocol`, in manifest order.
 */
export const javaBedrockPairs = (manifest: PairedSources): JavaBedrockPair[] => {
    const { bds, javaServer } = manifest;
    const pairs: JavaBedrockPair[] = [
        {
            java: javaServer.defaultVersion,
            protocol: javaServer.versions[javaServer.defaultVersion]?.bedrockProtocol ?? bds.defaultProtocolVersion
        }
    ];
    const javaPreview = Object.keys(javaServer.versions).find((release) => javaServer.versions[release]?.preview);
    if (javaPreview !== undefined) {
        // A Bedrock preview is newer than every release, so the newest pin is the preview when
        // there is one. The default is pinned too, so the newest is never older than it.
        const newestBedrock = Math.max(bds.defaultProtocolVersion, ...Object.keys(bds.versions).map(Number));
        pairs.push({ java: javaPreview, protocol: newestBedrock });
    }
    for (const [release, entry] of Object.entries(javaServer.versions)) {
        if (release === javaServer.defaultVersion || release === javaPreview) continue;
        if (entry.bedrockProtocol !== undefined) pairs.push({ java: release, protocol: entry.bedrockProtocol });
    }
    return pairs;
};

/**
 * The (Java release, Bedrock protocol) pair the mapping and item tables of one Java release are
 * generated for, as {@link javaBedrockPairs} derives it from `sources.json`: the default release with
 * the default protocol, a Java preview with the newest pinned Bedrock protocol, and any other
 * release with the `bedrockProtocol` its entry declares. The default
 * takes its own `bedrockProtocol` too when it declares one.
 *
 * @param release - A Java release id, such as the value of `--java`. Defaults to
 * {@link javaServerCacheFolder}.
 * @returns The pair, or `undefined` when `sources.json` pins no such release.
 */
export const javaBedrockPair = (release: string = javaServerCacheFolder): JavaBedrockPair | undefined =>
    javaBedrockPairs(sources).find((pair) => pair.java === release);

/**
 * The pinned Java release whose mapping and item tables are generated for the default Bedrock
 * protocol, {@link defaultProtocolVersion}, and so the release a package's unqualified table
 * exports read. It is the default Java release unless that release declares a `bedrockProtocol`
 * of its own, as one promoted ahead of the Bedrock default does.
 *
 * @returns The release, or `undefined` when no pinned release pairs with the default protocol.
 */
export const javaReleaseOfDefaultProtocol = (): string | undefined =>
    pinnedJavaReleases.find((release) => javaBedrockPair(release)?.protocol === defaultProtocolVersion);

/** The file `datagen:java` writes beside a generated datapack's `pack.mcmeta`. */
export const GENERATED_JAVA_VERSION_FILE = 'version.json';

/** What the server jar a datapack was generated from declares about its release. */
export interface GeneratedJavaVersion {
    /** The release id, such as `26.3` or `26.4-snapshot-8`. */
    readonly release: string;
    /** The lowest JDK feature release that runs the jar. */
    readonly javaVersion: number;
    /** The data pack format as `[major, minor]`, which a datapack must declare to load. */
    readonly dataPackFormat: readonly [number, number];
    /** The world data version a save written by this release records. */
    readonly dataVersion: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Reads the `version.json` that `datagen:java` writes into a generated vanilla datapack, such as
 * `node_modules/.cache/jsprismarine/vanilla-datapack/26.3/`.
 *
 * @param datapackDir - The datapack root, the directory holding `pack.mcmeta`.
 * @returns The release record, or `undefined` when the file is missing or not in this shape, as
 * in a cache generated before the file existed; `ensure:worldgen` fills it in.
 */
export const readGeneratedJavaVersion = (datapackDir: string): GeneratedJavaVersion | undefined => {
    let parsed: unknown;
    try {
        parsed = JSON.parse(readFileSync(join(datapackDir, GENERATED_JAVA_VERSION_FILE), 'utf8'));
    } catch {
        return undefined;
    }
    if (!isRecord(parsed)) return undefined;
    const { release, javaVersion, dataPackFormat, dataVersion } = parsed;
    if (typeof release !== 'string' || typeof javaVersion !== 'number' || typeof dataVersion !== 'number')
        return undefined;
    if (!Array.isArray(dataPackFormat) || dataPackFormat.length !== 2) return undefined;
    const [major, minor]: unknown[] = dataPackFormat;
    if (typeof major !== 'number' || typeof minor !== 'number') return undefined;
    return { release, javaVersion, dataPackFormat: [major, minor], dataVersion };
};
