/**
 * Retires a pinned Java release that is no longer the default, and lists the gates it leaves dead.
 *
 * ```sh
 * pnpm --filter @jsprismarine/bedrock-data run java:retire 26.3 --dry-run   # print what it removes
 * pnpm --filter @jsprismarine/bedrock-data run java:retire 26.3             # and remove it
 * ```
 *
 * `java:track --apply` keeps the previous default pinned after a promotion, because removing a
 * release's data, tests and gates needs a review. This command does that removal:
 *
 * - the release's entry in `sources.json` and its pack hash in `pack-hashes.json`;
 * - its release directories, which {@link releaseDirectories} finds: tables, goldens and vectors.
 *   Its Java protocol directory goes only when nothing outside it names it, by package subpath
 *   or by a relative import, since a package's exports or another module may still import it.
 *   When it goes, `javaReleases.ts` and `newest.ts` are written again by the generator
 *   `dump:java-protocol` uses, so they import only the directories left;
 * - its fingerprints and moves in `java-sources.json`, and its rows in `behavior-gaps.json`.
 *
 * It then lists every `SINCE_` gate the oldest release still pinned passes, so their old branches
 * and two-sided tests can be deleted by hand. A behavior gate holds a data version and a grammar
 * gate a data pack format major. A gate holds the number of a pinned release, and every data
 * version is far larger than every format major, so a constant no larger than the newest format
 * major of the releases pinned before the retirement, the retired one included, is a grammar gate.
 *
 * It refuses the default release, and a release that a Bedrock protocol `sources.json` still pins
 * pairs with unless `--drop-pair` is passed.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, relative } from 'node:path';
import { parseArgs } from 'node:util';

import { BedrockDataErrors } from '@jsprismarine/errors/bedrock-data';
import { isJSPrismarineError } from '@jsprismarine/errors/JSPrismarineError';
import { formatJavaSourceGolden, readJavaSourceGolden } from '@jsprismarine/java-classfile/sources';

import { type GeneratedJavaVersion, javaBedrockPairs, readGeneratedJavaVersion } from '../../src/sources.ts';
import { compareJavaReleases, JAVA_SOURCE_NAME, type JavaServerData } from '../fetch/manifest.ts';
import { isRecord } from '../isRecord.ts';
import { releaseDir } from '../java-protocol/entityData.ts';
import { writeReleaseIndex } from '../java-protocol/source.ts';
import { BEHAVIOR_GAPS_GOLDEN, JAVA_SOURCES_GOLDEN, javaGapReference, releaseDirectories } from './tracking.ts';
import { packageDir, worldgenCachePaths } from './worldgen-cache.ts';

const repoRoot = join(packageDir, '../..');
/** The repository-relative paths of the files this command edits, from the modules that own them. */
const SOURCES = relative(repoRoot, join(packageDir, 'sources.json'));
const PACK_HASHES = relative(repoRoot, join(packageDir, 'pack-hashes.json'));

/** A `SINCE_` constant every release still pinned passes. */
export interface DeadGate {
    readonly file: string;
    readonly line: number;
    readonly name: string;
    readonly value: number;
    /** `behavior` for a data version, `grammar` for a data pack format major. */
    readonly kind: 'behavior' | 'grammar';
}

/** What retiring a release removes, and what it leaves for a person. */
export interface Retirement {
    readonly release: string;
    /** The oldest release still pinned once this one goes, whose numbers decide the dead gates. */
    readonly oldest: GeneratedJavaVersion;
    /** The Bedrock protocol the release paired with, when `--drop-pair` let it go anyway. */
    readonly droppedPair: number | undefined;
    /** The release directories to delete, relative to the repository root. */
    readonly directories: readonly string[];
    /** The Java protocol `versions/` directory whose release index is written again, when the release's own directory goes. */
    readonly releaseIndex: string | undefined;
    /** The release's Java protocol directory when something outside it still names it, with those files. */
    readonly keptProtocol: { readonly directory: string; readonly namedBy: readonly string[] } | undefined;
    /** The members whose fingerprint for the release goes. */
    readonly fingerprints: readonly string[];
    /** The spellings whose recorded move for the release goes. */
    readonly moves: readonly string[];
    /** The gap rows the release's regeneration recorded, as `family: id`. */
    readonly gapRows: readonly string[];
    /** The release's key in `pack-hashes.json`, when it has one. */
    readonly packHash: string | undefined;
    readonly gates: readonly DeadGate[];
}

/** Where `planRetirement` reads from. */
export interface RetirementInput {
    /** The repository root, or a fixture tree laid out like it. */
    readonly root: string;
    readonly release: string;
    /** The tracked files, relative to `root` with `/` separators. */
    readonly files: readonly string[];
    /** Retire a release a pinned Bedrock protocol pairs with. */
    readonly dropPair?: boolean;
    /** The generated `version.json` of a pinned release, from the cache by default. */
    readonly readVersion?: (release: string) => GeneratedJavaVersion | undefined;
}

const readJsonRecord = (path: string): Record<string, unknown> => {
    // Parsed JSON boundary; the callers read it field by field.
    const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
    return isRecord(parsed) ? parsed : {};
};

/** Writes JSON the way the repository's JSON files are formatted: four spaces and a newline. */
const writeJson = (path: string, value: unknown): void => writeFileSync(path, `${JSON.stringify(value, null, 4)}\n`);

const isTestFile = (file: string): boolean => /\.test(?:-d|-utils)?\.[cm]?tsx?$/.test(file);

const GATE =
    /^[ \t]*(?:export[ \t]+)?const[ \t]+(SINCE_[A-Z0-9_]+)(?:[ \t]*:[ \t]*number)?[ \t]*=[ \t]*(\d[\d_]*)[ \t]*;/gm;

/**
 * Every numeric `SINCE_` constant in the TypeScript sources that the oldest pinned release passes.
 *
 * @param root - The repository root.
 * @param files - The tracked files to read.
 * @param oldest - The oldest pinned release.
 * @param newestFormat - The newest data pack format major of the releases pinned before the
 *   retirement, the retired one included, which bounds the grammar gates.
 */
export const deadGates = (
    root: string,
    files: readonly string[],
    oldest: GeneratedJavaVersion,
    newestFormat: number
): DeadGate[] => {
    const gates: DeadGate[] = [];
    for (const file of files) {
        if (!/\.[cm]?tsx?$/.test(file) || isTestFile(file)) continue;
        const text = readFileSync(join(root, file), 'utf8');
        if (!text.includes('SINCE_')) continue;
        for (const match of text.matchAll(GATE)) {
            const [, name = '', digits = ''] = match;
            const value = Number(digits.replaceAll('_', ''));
            const kind = value <= newestFormat ? 'grammar' : 'behavior';
            const bound = kind === 'grammar' ? oldest.dataPackFormat[0] : oldest.dataVersion;
            if (value > bound) continue;
            const line = text.slice(0, match.index).split('\n').length;
            gates.push({ file, line, name, value, kind });
        }
    }
    return gates;
};

/** A quoted module path that starts at the importing file: `'./x'` or `"../x"`. */
const RELATIVE_SPECIFIER = /(['"])(\.\.?\/[^'"\n]*)\1/g;

/**
 * The source and JSON files outside `directory` that name it, other than the dated notes and the
 * generated modules `dump:java-protocol` writes from whichever directories exist. A file names it
 * by its package subpath, as an export or a package import does, or by a relative module path
 * that resolves into it from the file's own directory.
 */
const protocolNamedBy = (root: string, files: readonly string[], directory: string): string[] => {
    const subpath = `${directory.slice(directory.indexOf('/src/') + '/src/'.length)}/`;
    const generated = new Set(['javaReleases.ts', 'newest.ts'].map((name) => `${dirname(directory)}/${name}`));
    const names = (file: string): boolean => {
        const text = readFileSync(join(root, file), 'utf8');
        if (text.includes(subpath)) return true;
        for (const [, , specifier = ''] of text.matchAll(RELATIVE_SPECIFIER)) {
            const target = posix.join(posix.dirname(file), specifier);
            if (target === directory || target.startsWith(`${directory}/`)) return true;
        }
        return false;
    };
    return files.filter(
        (file) =>
            /\.(?:[cm]?[jt]sx?|json)$/.test(file) &&
            !file.startsWith(`${directory}/`) &&
            !file.startsWith('docs/') &&
            !generated.has(file) &&
            names(file)
    );
};

/**
 * Works out what retiring `release` removes, without changing anything.
 *
 * @throws {BedrockDataErrors.JavaReleaseNotPinned} When `sources.json` does not pin the release.
 * @throws {BedrockDataErrors.RetiringDefaultJavaRelease} When the release is the default.
 * @throws {BedrockDataErrors.RetiringPairedJavaRelease} When a pinned Bedrock protocol pairs with
 *   it and `dropPair` is not set.
 * @throws {BedrockDataErrors.JavaVersionNotGenerated} When a pinned release has no generated
 *   `version.json`.
 */
export const planRetirement = ({
    root,
    release,
    files,
    dropPair = false,
    readVersion = (pinned) => readGeneratedJavaVersion(worldgenCachePaths(pinned).datapack)
}: RetirementInput): Retirement => {
    const manifest = readJsonRecord(join(root, SOURCES));
    // `validateJavaServerData` checks this shape whenever the manifest is loaded.
    const javaServer = manifest.javaServer as JavaServerData;
    const bds = manifest.bds as { defaultProtocolVersion: number; versions: Record<string, { url: string }> };
    const pinned = Object.keys(javaServer.versions);
    if (!pinned.includes(release))
        throw new BedrockDataErrors.JavaReleaseNotPinned({ release, releases: pinned.join(', ') });
    if (release === javaServer.defaultVersion) throw new BedrockDataErrors.RetiringDefaultJavaRelease({ release });

    const pair = javaBedrockPairs({ bds, javaServer }).find((candidate) => candidate.java === release);
    const paired =
        pair !== undefined &&
        (pair.protocol === bds.defaultProtocolVersion || bds.versions[String(pair.protocol)] !== undefined);
    if (paired && !dropPair)
        throw new BedrockDataErrors.RetiringPairedJavaRelease({ release, protocol: pair.protocol });

    const remaining = pinned.filter((candidate) => candidate !== release).sort(compareJavaReleases);
    const versionOf = (candidate: string): GeneratedJavaVersion => {
        const version = readVersion(candidate);
        if (version !== undefined) return version;
        throw new BedrockDataErrors.JavaVersionNotGenerated({
            path: join(worldgenCachePaths(candidate).datapack, 'version.json'),
            release: candidate
        });
    };
    // The default stays pinned, so `remaining` is never empty.
    const oldest = versionOf(remaining[0] ?? javaServer.defaultVersion);
    // Read over every pin, the retired one included: retiring a newer preview must not turn its
    // grammar gates into behavior gates.
    const newestFormat = Math.max(...pinned.map((candidate) => versionOf(candidate).dataPackFormat[0]));

    const found = releaseDirectories(files, release);
    const protocol = relative(repoRoot, releaseDir(release)).split('\\').join('/');
    const namedBy = found.includes(protocol) ? protocolNamedBy(root, files, protocol) : [];
    const directories = found.filter((directory) => directory !== protocol || namedBy.length === 0);
    const removed = (file: string) => directories.some((directory) => file.startsWith(`${directory}/`));

    const golden = readJavaSourceGolden(join(root, JAVA_SOURCES_GOLDEN));
    const fingerprints = Object.entries(golden.sources)
        .filter(([, releases]) => releases[release] !== undefined)
        .map(([key]) => key);
    const moves = Object.keys(golden.moves?.[release] ?? {});

    const gaps = readJsonRecord(join(root, BEHAVIOR_GAPS_GOLDEN));
    const gapRows = Object.entries(gaps).flatMap(([family, rows]) =>
        isRecord(rows)
            ? Object.entries(rows)
                  .filter(([, row]) => isRecord(row) && row.reference === javaGapReference(release))
                  .map(([id]) => `${family}: ${id}`)
            : []
    );

    const packHash = `${JAVA_SOURCE_NAME}/${release}`;
    return {
        release,
        oldest,
        droppedPair: paired ? pair.protocol : undefined,
        directories,
        releaseIndex: directories.includes(protocol) ? dirname(protocol) : undefined,
        keptProtocol: namedBy.length === 0 ? undefined : { directory: protocol, namedBy },
        fingerprints,
        moves,
        gapRows,
        packHash: readJsonRecord(join(root, PACK_HASHES))[packHash] === undefined ? undefined : packHash,
        gates: deadGates(
            root,
            files.filter((file) => !removed(file)),
            oldest,
            newestFormat
        )
    };
};

/**
 * Removes what {@link planRetirement} found.
 *
 * @param root - The repository root the plan was made for.
 * @param plan - The plan.
 * @returns The generated modules it wrote again, for the caller to format.
 */
export const applyRetirement = async (root: string, plan: Retirement): Promise<string[]> => {
    const { release } = plan;
    const manifest = readJsonRecord(join(root, SOURCES));
    const javaServer = manifest.javaServer;
    let preview: string | undefined;
    if (isRecord(javaServer) && isRecord(javaServer.versions)) {
        const { versions } = javaServer;
        delete versions[release];
        preview = Object.keys(versions).find((id) => {
            const entry = versions[id];
            return isRecord(entry) && entry.preview === true;
        });
    }
    writeJson(join(root, SOURCES), manifest);

    if (plan.packHash !== undefined) {
        const hashes = readJsonRecord(join(root, PACK_HASHES));
        delete hashes[plan.packHash];
        writeJson(join(root, PACK_HASHES), hashes);
    }

    for (const directory of plan.directories) rmSync(join(root, directory), { recursive: true, force: true });

    const golden = readJavaSourceGolden(join(root, JAVA_SOURCES_GOLDEN));
    const sources = Object.fromEntries(
        Object.entries(golden.sources).flatMap(([key, releases]) => {
            const { [release]: _retired, ...kept } = releases;
            return Object.keys(kept).length === 0 ? [] : [[key, kept] as const];
        })
    );
    const moves = Object.fromEntries(Object.entries(golden.moves ?? {}).filter(([moved]) => moved !== release));
    writeFileSync(join(root, JAVA_SOURCES_GOLDEN), formatJavaSourceGolden({ names: golden.names, sources, moves }));

    const gaps = readJsonRecord(join(root, BEHAVIOR_GAPS_GOLDEN));
    for (const [family, rows] of Object.entries(gaps)) {
        if (!isRecord(rows)) continue;
        gaps[family] = Object.fromEntries(
            Object.entries(rows).filter(([, row]) => !isRecord(row) || row.reference !== javaGapReference(release))
        );
    }
    writeJson(join(root, BEHAVIOR_GAPS_GOLDEN), gaps);

    if (plan.releaseIndex === undefined) return [];
    return (await writeReleaseIndex(join(root, plan.releaseIndex), preview)).written;
};

/**
 * The report a run prints.
 *
 * @param plan - The plan.
 * @param dryRun - Whether nothing was removed.
 */
export const describeRetirement = (plan: Retirement, dryRun: boolean): string[] => {
    const verb = dryRun ? 'would remove' : 'removed';
    const lines = [`java:retire ${verb} Java ${plan.release}:`, `  its entry in ${SOURCES}`];
    if (plan.droppedPair !== undefined)
        lines.push(`  its pair with Bedrock protocol ${plan.droppedPair}, which stays pinned (--drop-pair)`);
    if (plan.packHash !== undefined) lines.push(`  ${plan.packHash} in ${PACK_HASHES}`);
    for (const directory of plan.directories) lines.push(`  ${directory}/`);
    if (plan.releaseIndex !== undefined)
        lines.push(`  its imports in ${plan.releaseIndex}/javaReleases.ts and newest.ts, written again`);
    lines.push(
        `  ${plan.fingerprints.length} fingerprints and ${plan.moves.length} moves in ${JAVA_SOURCES_GOLDEN}`,
        `  ${plan.gapRows.length} rows in ${BEHAVIOR_GAPS_GOLDEN}${plan.gapRows.map((row) => `\n    ${row}`).join('')}`
    );
    if (plan.keptProtocol !== undefined)
        lines.push(
            `Kept ${plan.keptProtocol.directory}/, which these files still name:`,
            ...plan.keptProtocol.namedBy.map((file) => `  ${file}`)
        );
    const { oldest } = plan;
    lines.push(
        `${plan.gates.length} gates every release still pinned passes, from ${oldest.release} on (data version ${oldest.dataVersion}, format ${oldest.dataPackFormat[0]}); delete each old branch and its two-sided test:`,
        ...plan.gates.map((gate) => `  ${gate.file}:${gate.line}: ${gate.name} = ${gate.value} (${gate.kind})`)
    );
    if (!dryRun)
        lines.push(
            'Then regenerate what read the removed directories: pnpm --filter @jsprismarine/bedrock-data run generate.'
        );
    return lines;
};

if (import.meta.filename === process.argv[1]) {
    const { values, positionals } = parseArgs({
        allowPositionals: true,
        options: { 'dry-run': { type: 'boolean', default: false }, 'drop-pair': { type: 'boolean', default: false } }
    });
    const [release] = positionals;
    try {
        if (release === undefined) throw new BedrockDataErrors.RetireNeedsRelease();
        const listed = spawnSync('git', ['ls-files', '-z'], { cwd: repoRoot, encoding: 'utf8' });
        const plan = planRetirement({
            root: repoRoot,
            release,
            files: listed.stdout.split('\0').filter((file) => file !== ''),
            dropPair: values['drop-pair']
        });
        if (!values['dry-run']) {
            const written = await applyRetirement(repoRoot, plan);
            if (written.length > 0)
                spawnSync('pnpm', ['exec', 'prettier', '--write', ...written], { cwd: repoRoot, stdio: 'inherit' });
        }
        for (const line of describeRetirement(plan, values['dry-run'])) console.log(line);
    } catch (error) {
        // A refusal is the answer, not a crash: print its message and fail the run.
        if (!isJSPrismarineError(error)) throw error;
        console.error(error.message);
        process.exitCode = 1;
    }
}
