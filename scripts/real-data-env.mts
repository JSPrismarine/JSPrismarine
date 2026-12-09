import { appendFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { javaBedrockPair } from '../packages/bedrock-data/src/sources.ts';

/**
 * Resolves the environment the real-data test suites read, and fails when a path is missing.
 *
 * Data-dependent tests across the repository are gated behind environment variables because
 * they read fetched Bedrock and Java sources, which a clean checkout does not have. Each one
 * skips silently when its variable is unset, so "the suite passes" and "the suite never ran"
 * look identical. This script is what makes CI tell them apart: it derives every path from
 * `packages/bedrock-data/sources.json`, checks the path exists, and refuses to emit anything
 * when one does not.
 *
 * The Java paths name the default release, or the release `JSP_JAVA_RELEASE` picks, which is how
 * the parity suite's run on the Java preview gets the preview's data. The vanilla Bedrock pack
 * follows the release too: it is the pack of the protocol the release pairs with.
 *
 * Run it after `fetch:sources`, `datagen:java` and `dump:java` have filled the cache. Printing
 * the assignments is the local form; `--github-env` appends them to `$GITHUB_ENV` so the rest
 * of a workflow job inherits them.
 *
 * ```sh
 * node scripts/real-data-env.mts          # print, and fail if the cache is incomplete
 * node scripts/real-data-env.mts --github-env
 * ```
 */

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cacheRoot = path.join(repoRoot, 'node_modules/.cache/jsprismarine');

/** The pins this script reads. `packages/bedrock-data/sources.json` is the manifest. */
interface Sources {
    /** Pinned per Bedrock protocol version; the cache segment is `v<protocol>`. */
    bds: { defaultProtocolVersion: number };
    bedrockSamples: { tag: string };
    /** Pinned per Java Edition release; the cache segment is the release id. */
    javaServer: { defaultVersion: string; versions: Record<string, unknown> };
    geyserMappings: { commit: string };
}

/** One variable a suite reads, and the path it has to point at. */
interface RequiredPath {
    /** Environment variable name. */
    name: string;
    /** Absolute path the variable is set to. */
    value: string;
    /** Which script fills it, named in the failure message. */
    filledBy: string;
}

const readSources = (): Sources => {
    const file = path.join(repoRoot, 'packages/bedrock-data/sources.json');
    // The manifest is parsed JSON; Sources documents the fields this script reads.
    return JSON.parse(readFileSync(file, 'utf8')) as Sources;
};

const sources = readSources();

/**
 * The Java release whose data the Java paths name: the one `JSP_JAVA_RELEASE` picks, as the
 * parity suite's run on the preview does, or the default release.
 */
const javaRelease = ((): string => {
    const named = process.env['JSP_JAVA_RELEASE']?.trim() ?? '';
    if (named === '') return sources.javaServer.defaultVersion;
    if (!(named in sources.javaServer.versions)) {
        throw new Error(`JSP_JAVA_RELEASE names ${named}, which packages/bedrock-data/sources.json does not pin`);
    }
    return named;
})();
const JAVA_RELEASE_ARGUMENT = javaRelease === sources.javaServer.defaultVersion ? '' : ` --java ${javaRelease}`;

/** The cache directory holding the default protocol version's unpacked server. */
const bdsUnpacked = path.join(cacheRoot, 'bds', `v${sources.bds.defaultProtocolVersion}`, 'unpacked');

/**
 * The Bedrock protocol whose content the release under test runs with, as the server picks it:
 * `javaBedrockPair` pairs each pinned Java release with one, so a 26.3 run loads 1.26.60's pack.
 */
const pairedProtocol = javaBedrockPair(javaRelease)?.protocol ?? sources.bds.defaultProtocolVersion;
const PAIRED_PROTOCOL_ARGUMENT =
    pairedProtocol === sources.bds.defaultProtocolVersion ? '' : ` --protocol ${pairedProtocol}`;

/** The cache directory holding the paired protocol's unpacked server. */
const pairedBdsUnpacked = path.join(cacheRoot, 'bds', `v${pairedProtocol}`, 'unpacked');

const FETCH = 'pnpm --filter @jsprismarine/bedrock-data run fetch:sources';
const FETCH_JAVA = `${FETCH}${JAVA_RELEASE_ARGUMENT}`;
const DATAGEN = `pnpm --filter @jsprismarine/bedrock-data run datagen:java${JAVA_RELEASE_ARGUMENT}`;
const DUMP = `pnpm --filter @jsprismarine/bedrock-data run dump:java${JAVA_RELEASE_ARGUMENT}`;

/**
 * The paths the suites read.
 *
 * `JSP_VANILLA_BEHAVIOR_PACK`, `JSP_VANILLA_DATAPACK` and `JSP_JAVA_REPORTS` are each both a gate
 * and a path: the pack, loot, advancement, predicate and enchantment suites only check that they
 * are set, while the feature corpus, the data-driven generator and `resolvePackStack` read them as
 * directories. One correct path satisfies both. Setting one of them to `1` is worse than leaving it
 * unset, because `resolvePackStack` treats a path somebody typed as a statement of intent and drops
 * the member rather than falling back to the cache.
 */
const paths: RequiredPath[] = [
    { name: 'JSP_BDS_PATH', value: bdsUnpacked, filledBy: FETCH },
    {
        // `packages/prismarine/src/content/packStack.ts` reads this as the folder of BDS vanilla
        // layers, and composes the content stack out of whichever of them are named `vanilla`.
        name: 'JSP_VANILLA_BEHAVIOR_PACK',
        value: path.join(pairedBdsUnpacked, 'behavior_packs'),
        filledBy: `${FETCH}${PAIRED_PROTOCOL_ARGUMENT}`
    },
    {
        name: 'JSP_JAVA_JAR_PATH',
        value: path.join(cacheRoot, 'java-server', javaRelease, 'server.jar'),
        filledBy: FETCH_JAVA
    },
    {
        name: 'JSP_BEDROCK_SAMPLES_PATH',
        value: path.join(cacheRoot, 'bedrock-samples', sources.bedrockSamples.tag, 'unpacked'),
        filledBy: FETCH
    },
    {
        name: 'JSP_GEYSER_MAPPINGS_PATH',
        value: path.join(cacheRoot, 'geyser-mappings', sources.geyserMappings.commit, 'unpacked'),
        filledBy: FETCH
    },
    {
        name: 'JSP_VANILLA_DATAPACK',
        value: path.join(cacheRoot, 'vanilla-datapack', javaRelease),
        filledBy: DATAGEN
    },
    {
        name: 'JSP_JAVA_REPORTS',
        value: path.join(cacheRoot, 'java-reports', javaRelease, 'generated'),
        filledBy: DATAGEN
    },
    {
        // `packages/worldgen/vectors/javaWorldgenData.ts` reads the registries straight out of
        // the bundler's inner jar, which only the Java dumper unpacks.
        name: 'JSP_JAVA_SERVER_JAR',
        value: path.join(
            cacheRoot,
            'java',
            javaRelease,
            'extracted/META-INF/versions',
            javaRelease,
            `server-${javaRelease}.jar`
        ),
        filledBy: DUMP
    }
];

/**
 * The variables that are a gate and nothing else. Their value is never read, only its presence,
 * so `1` is as good as anything and says plainly that the suite is on.
 */
const GATES = [
    'JSP_CONTENT_VANILLA',
    'JSP_FEATURE_CORPUS',
    'JSP_STRUCTURE_CORPUS',
    'JSP_VANILLA_BLOCKS',
    'JSP_VANILLA_ENTITIES',
    'JSP_VANILLA_RECIPES',
    'JSP_VANILLA_SPAWN_RULES',
    'JSP_VANILLA_TRADE_TABLES'
] as const;

/** The paths the cache lacks, each with the script that fills it. */
export const missingRealDataPaths = (): RequiredPath[] => paths.filter((required) => !existsSync(required.value));

/** Every variable the real-data suites read, as `NAME=value`, whether or not its path exists. */
export const realDataAssignments = (): string[] => [
    ...paths.map((required) => `${required.name}=${required.value}`),
    ...GATES.map((gate) => `${gate}=1`)
];

if (import.meta.main) {
    const missing = missingRealDataPaths();
    if (missing.length > 0) {
        const listing = missing.map(
            (required) => `  ${required.name}: ${required.value}\n    run: ${required.filledBy}`
        );
        const present = existsSync(cacheRoot) ? readdirSync(cacheRoot).join(', ') : 'nothing, the cache does not exist';
        throw new Error(
            `The real-data suites need ${missing.length} path(s) the cache does not have:\n${listing.join('\n')}\n` +
                `The cache holds: ${present}.`
        );
    }

    const assignments = realDataAssignments();
    const githubEnv = process.env['GITHUB_ENV'];
    if (process.argv.includes('--github-env')) {
        if (githubEnv === undefined || githubEnv === '') throw new Error('--github-env needs GITHUB_ENV to be set');
        appendFileSync(githubEnv, `${assignments.join('\n')}\n`);
    }

    for (const assignment of assignments) console.log(assignment);
}
