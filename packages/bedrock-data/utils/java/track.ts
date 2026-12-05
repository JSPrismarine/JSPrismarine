/**
 * Compares the Java releases `sources.json` pins with what Mojang has published, and with
 * `--apply` makes the change the java-bringup skill's first step would.
 *
 * ```sh
 * pnpm --filter @jsprismarine/bedrock-data run java:track           # print the decision
 * pnpm --filter @jsprismarine/bedrock-data run java:track --json    # the decision as JSON
 * pnpm --filter @jsprismarine/bedrock-data run java:track --apply   # and make it
 * pnpm --filter @jsprismarine/bedrock-data run java:track --formats # read snapshot jars' formats
 * ```
 *
 * `tracking.ts` holds the rules. `--apply` then:
 *
 * - downloads the new version's server jar to measure its sha256 and checks Mojang's sha1 and
 *   size, and for a release does the same for the client jar, which `dump:java-textures` reads;
 * - rewrites `javaServer` in `sources.json`;
 * - for a re-pin or a promotion, moves every tracked directory named for the retired preview to
 *   the new id, so the regenerated files show as changes rather than as a delete and an add,
 *   carries the retired preview's reviewed fingerprints and moves over to the new id, so only
 *   what changed since needs a review, carries the behavior gaps its parity run recorded, into
 *   the default's rows on a promotion, and drops its other recorded gaps and pack hash, which the
 *   regeneration records again;
 * - names the new id in the guide, in its link to the preview's delta note and its examples;
 * - writes a Changeset.
 *
 * It stops there. The scheduled `java-track` workflow runs the rest of the skill's mechanical
 * steps (fetch, generate, diff, derived data, transcriptions) and opens a pull request; the gates
 * and reviews the regenerated data asks for are a maintainer's.
 *
 * With `--formats`, when the only newer versions of the preview's cycle are snapshots, it reads
 * the data pack format from the preview's jar and the newest snapshot's, and re-pins when the
 * major moved, as the skill does by hand.
 *
 * In GitHub Actions it also writes `action`, `from`, `to`, `base` (the default before the change,
 * which `java:diff` measures the new version against), `jdk` and `minor` (a snapshot left at a
 * minor-only format bump, with why, or empty) to `$GITHUB_OUTPUT`.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { parseArgs } from 'node:util';

import type { JavaServerData, JavaVersion } from '../fetch/manifest.ts';
import { isRecord } from '../isRecord.ts';
import { javaBedrockPair } from '../../src/sources.ts';
import { readZipEntriesFrom } from '../fetch/unzip.ts';
import {
    carriedGaps,
    type DataPackFormat,
    decideJavaTracking,
    javaVersionKind,
    nextJavaServer,
    type PistonManifest,
    renameKey,
    snapshotToMeasure,
    type TrackingDecision
} from './tracking.ts';
import { packageDir } from './worldgen-cache.ts';

const VERSION_MANIFEST_URL = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const repoRoot = join(packageDir, '../..');
const sourcesPath = join(packageDir, 'sources.json');

/** The fields of one version's piston-meta JSON the tracker reads. */
interface PistonDownload {
    readonly url: string;
    readonly sha1: string;
    readonly size: number;
}
interface PistonVersionDetails {
    readonly downloads: { readonly server: PistonDownload; readonly client: PistonDownload };
    readonly javaVersion: { readonly majorVersion: number };
}

const fetchJson = async (url: string): Promise<unknown> => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`GET ${url} failed: ${response.status}`);
    return response.json();
};

const readJson = async (path: string): Promise<Record<string, unknown>> => {
    const value: unknown = JSON.parse(await readFile(path, 'utf8'));
    if (!isRecord(value)) throw new Error(`${relative(repoRoot, path)} is not a JSON object`);
    return value;
};

/** Writes JSON the way the repository's JSON files are formatted: four spaces and a newline. */
const writeJson = (path: string, value: unknown): Promise<void> =>
    writeFile(path, `${JSON.stringify(value, null, 4)}\n`);

/**
 * Downloads a jar to measure its sha256, checking Mojang's sha1 and size on the way. The jar is
 * not kept: `fetch:sources` caches it under the id it is pinned as.
 */
const measure = async (download: PistonDownload): Promise<JavaVersion & { sha1: string }> => {
    const response = await fetch(download.url);
    if (!response.ok || response.body === null) throw new Error(`GET ${download.url} failed: ${response.status}`);
    const sha1 = createHash('sha1');
    const sha256 = createHash('sha256');
    let size = 0;
    for await (const chunk of response.body) {
        sha1.update(chunk);
        sha256.update(chunk);
        size += chunk.byteLength;
    }
    const measuredSha1 = sha1.digest('hex');
    if (measuredSha1 !== download.sha1 || size !== download.size) {
        throw new Error(
            `${download.url} is ${size} bytes with sha1 ${measuredSha1}; piston-meta announces ` +
                `${download.size} bytes with sha1 ${download.sha1}`
        );
    }
    return { url: download.url, sha1: download.sha1, sha256: sha256.digest('hex'), sizeInBytes: size };
};

/** The `$comment` a tracked entry carries, so a reader of `sources.json` knows where it came from. */
const entryComment = (id: string, role: 'preview' | 'default'): string[] => [
    `Java Edition ${id}, ${role === 'preview' ? 'the preview' : 'the default release'}, pinned by \`java:track\`.`,
    `URLs, sha1s and sizes from the version's piston-meta package; sha256 measured on ${new Date().toISOString().slice(0, 10)}.`,
    ...(role === 'preview' ? ['Replaced, not kept beside, when a later pre-release ships or the release does.'] : [])
];

const git = (...args: string[]): string => {
    const result = spawnSync('git', args, { cwd: repoRoot, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr}`);
    return result.stdout;
};

/**
 * Moves every tracked directory named exactly `from` to `to`, outside the dated notes under
 * `docs/`. These are the release directories of generated data: tables, goldens, vectors.
 */
const moveReleaseDirectories = (from: string, to: string): string[] => {
    const roots = new Set<string>();
    for (const file of git('ls-files', '-z').split('\0')) {
        if (file === '' || file.startsWith('docs/')) continue;
        const segments = file.split('/');
        const index = segments.indexOf(from);
        if (index > 0 && index < segments.length - 1) roots.add(segments.slice(0, index + 1).join('/'));
    }
    for (const root of roots) git('mv', root, join(root, '..', to));
    return [...roots];
};

/**
 * Hands the retired preview's reviewed fingerprints and moves to the version that replaces it,
 * carries the behavior gaps the preview's parity run recorded (see `carriedGaps`), and drops its
 * other recorded gaps and its pack hash, which the regeneration records again.
 *
 * A carried fingerprint is what a maintainer last read the member's copy against, so
 * `java:sources --update` asks for a review only of the members the new version changed since,
 * and overwrites the rest with the new version's own. A move records where a member the default
 * spells one way lives in the preview, which a later version of the same cycle almost always
 * keeps; one the new version undoes shows up in the update as an unresolved spelling.
 */
const retireRecords = async (from: string, to: string, promote: boolean): Promise<void> => {
    const goldens = join(repoRoot, 'packages/parity/goldens');

    const fingerprints = await readJson(join(goldens, 'java-sources.json'));
    const { sources, moves } = fingerprints;
    if (isRecord(sources)) {
        for (const [key, releases] of Object.entries(sources)) {
            if (isRecord(releases) && releases[from] !== undefined) {
                sources[key] = renameKey(releases, from, to, releases[from]);
            }
        }
    }
    // On a promotion `java:sources --update` then turns the carried moves into names.
    if (isRecord(moves) && moves[from] !== undefined) fingerprints.moves = renameKey(moves, from, to, moves[from]);
    await writeJson(join(goldens, 'java-sources.json'), fingerprints);

    const gaps = await readJson(join(goldens, 'behavior-gaps.json'));
    await writeJson(join(goldens, 'behavior-gaps.json'), carriedGaps(gaps, from, to, promote));

    const hashes = await readJson(join(packageDir, 'pack-hashes.json'));
    delete hashes[`java-server/${from}`];
    await writeJson(join(packageDir, 'pack-hashes.json'), hashes);
};

/**
 * Moves the guide to the new id: its link to the preview's delta note and its examples, which
 * name the pinned preview. The docs facts in it are refilled from the code either way.
 */
const relinkGuide = async (from: string, to: string): Promise<void> => {
    const guide = join(repoRoot, 'docs/guide/java-versions.md');
    const text = await readFile(guide, 'utf8');
    await writeFile(guide, text.replaceAll(from, to));
};

const changeset = (decision: Exclude<TrackingDecision, { action: 'none' }>): string => {
    const summary =
        decision.action === 'promote'
            ? `Java ${decision.to} is now the default release, in place of ${decision.from}, which stays pinned. ` +
              `A server with no \`content-java-version\` runs ${decision.to}.`
            : decision.action === 'repin'
              ? `The Java preview is now ${decision.to}, in place of ${decision.from}. A server whose ` +
                `\`content-java-version\` names ${decision.from} now stops at startup and needs ${decision.to}.`
              : `${decision.to} is pinned as the Java preview.`;
    return [
        '---',
        "'@jsprismarine/bedrock-data': patch",
        "'@jsprismarine/mapping': patch",
        "'@jsprismarine/items': patch",
        '---',
        '',
        summary,
        ''
    ].join('\n');
};

const apply = async (decision: Exclude<TrackingDecision, { action: 'none' }>, details: PistonVersionDetails) => {
    const manifest = await readJson(sourcesPath);
    const { javaServer, bds } = manifest;
    if (!isRecord(javaServer) || !isRecord(bds) || typeof bds.defaultProtocolVersion !== 'number') {
        throw new Error('sources.json has no javaServer or bds section');
    }
    // `validateJavaServerData` checks this shape when the manifest is next loaded.
    const pinned = javaServer as JavaServerData & Record<string, unknown>;

    const release = javaVersionKind(decision.to) === 'release';
    const entry = {
        $comment: entryComment(decision.to, decision.action === 'promote' ? 'default' : 'preview'),
        ...(release ? {} : { preview: true }),
        ...(await measure(details.downloads.server)),
        ...(release ? { client: await measure(details.downloads.client) } : {})
    };
    manifest.javaServer = nextJavaServer(
        pinned,
        decision,
        entry,
        (release) => javaBedrockPair(release)?.protocol,
        bds.defaultProtocolVersion
    );
    await writeJson(sourcesPath, manifest);

    const retired =
        decision.action === 'repin' ? decision.from : decision.action === 'promote' ? decision.preview : undefined;
    if (retired !== undefined) {
        const moved = moveReleaseDirectories(retired, decision.to);
        for (const root of moved) console.log(`moved ${root} to ${decision.to}`);
        await retireRecords(retired, decision.to, decision.action === 'promote');
        await relinkGuide(retired, decision.to);
    }
    await writeFile(join(repoRoot, '.changeset', `java-${decision.to.replaceAll('.', '-')}.md`), changeset(decision));
};

/**
 * The data pack format a server jar declares in its `version.json`, read from the jar in memory.
 * piston-meta does not publish it, and a snapshot re-pin turns on its major.
 */
const jarFormat = async (url: string): Promise<DataPackFormat> => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`GET ${url} failed: ${response.status}`);
    const jar = Buffer.from(await response.arrayBuffer());
    const file = readZipEntriesFrom(jar, (name) => name === 'version.json').get('version.json');
    // The jar's own version.json: parsed game data, read through the fields used.
    const parsed: unknown = file === undefined ? undefined : JSON.parse(file.toString('utf8'));
    const pack = isRecord(parsed) ? parsed.pack_version : undefined;
    if (!isRecord(pack) || typeof pack.data_major !== 'number' || typeof pack.data_minor !== 'number') {
        throw new Error(`${url} has no version.json with pack_version.data_major and data_minor`);
    }
    return [pack.data_major, pack.data_minor];
};

/**
 * Reads the formats a snapshot re-pin needs, the preview's and the newest snapshot of its cycle,
 * when the decision without them skipped such a snapshot. Two jar downloads, so only `--formats`
 * asks for it.
 */
const snapshotFormats = async (
    decision: TrackingDecision,
    published: PistonManifest,
    pinned: JavaServerData
): Promise<Map<string, DataPackFormat>> => {
    const preview = Object.keys(pinned.versions).find((id) => pinned.versions[id]?.preview === true);
    const snapshot = snapshotToMeasure(decision, preview);
    const previewUrl = preview === undefined ? undefined : pinned.versions[preview]?.url;
    const snapshotMeta = published.versions.find((version) => version.id === snapshot)?.url;
    if (preview === undefined || snapshot === undefined || previewUrl === undefined || snapshotMeta === undefined) {
        return new Map();
    }
    // A version's piston-meta JSON, parsed and read through the fields used.
    const details = (await fetchJson(snapshotMeta)) as PistonVersionDetails;
    return new Map([
        [preview, await jarFormat(previewUrl)],
        [snapshot, await jarFormat(details.downloads.server.url)]
    ]);
};

const main = async (): Promise<void> => {
    const { values } = parseArgs({
        options: {
            apply: { type: 'boolean', default: false },
            json: { type: 'boolean', default: false },
            formats: { type: 'boolean', default: false }
        }
    });

    // piston-meta's manifest and the pinned section, parsed JSON read through the fields used.
    const published = (await fetchJson(VERSION_MANIFEST_URL)) as PistonManifest;
    const pinned = (await readJson(sourcesPath)).javaServer as JavaServerData;
    const unmeasured = decideJavaTracking(published, pinned);
    const formats = values.formats ? await snapshotFormats(unmeasured, published, pinned) : new Map();
    const decision = formats.size === 0 ? unmeasured : decideJavaTracking(published, pinned, formats);

    const details =
        decision.action === 'none'
            ? undefined
            : // A version's piston-meta JSON, parsed and read through the fields used.
              ((await fetchJson(
                  published.versions.find((version) => version.id === decision.to)?.url ?? ''
              )) as PistonVersionDetails);
    const jdk = details?.javaVersion.majorVersion;

    if (values.json) console.log(JSON.stringify({ ...decision, jdk }, null, 4));
    else if (decision.action === 'none') {
        console.log('The pins are current.');
        for (const { id, reason } of decision.skipped) console.log(`  left ${id}: ${reason}`);
    } else {
        const from = decision.action === 'start-preview' ? 'nothing' : decision.from;
        console.log(`${decision.action}: ${from} -> ${decision.to} (JDK ${jdk})`);
    }

    const output = process.env.GITHUB_OUTPUT;
    if (output !== undefined && output !== '') {
        const from = decision.action === 'none' || decision.action === 'start-preview' ? '' : decision.from;
        const to = decision.action === 'none' ? '' : decision.to;
        // A snapshot of the preview's cycle left at a minor-only format bump, for the job to note.
        const minor =
            decision.action === 'none' && formats.size === 2
                ? decision.skipped.find(({ id }) => formats.has(id))
                : undefined;
        await appendFile(
            output,
            `action=${decision.action}\nfrom=${from}\nto=${to}\nbase=${pinned.defaultVersion}\njdk=${jdk ?? ''}\n` +
                `minor=${minor === undefined ? '' : `${minor.id}: ${minor.reason}`}\n`
        );
    }

    if (values.apply && decision.action !== 'none' && details !== undefined) await apply(decision, details);
};

await main();
