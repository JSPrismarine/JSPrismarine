/**
 * Stamps the fingerprints of the members `@javaSource` tags name into
 * `packages/parity/goldens/java-sources.json`, and prints a member's listing.
 *
 * The tags, the golden and the fingerprint are described in docs/plans/java-transcriptions.md.
 * `scripts/check-java-sources.mts` checks the tags against the golden without the jar, and the
 * `java.transcriptions` parity family checks the golden against the pinned jar. This is the part
 * that writes the golden, so it lives beside the jar pin and its `--java` flag; the golden itself
 * belongs to the parity family that reads it.
 *
 * `--update` reads the jar of the default release, or of `--java <release>`, resolves every tag,
 * stamps the fingerprint of each new member and drops the names and members no tag uses. A
 * fingerprint the golden records for no release of an already recorded member is a change, even
 * for a release stamped for the first time, and it is stamped only when `--reviewed <spelling>`
 * names it, after someone has read the new bytecode against the TypeScript that copies it.
 *
 * `--check` resolves every `@javaSource` and `@javaSee` tag in the pinned jar and fails on the
 * problems {@link pinnedJarProblems} finds, before the parity family does in CI.
 * `pnpm run lint:java-sources`, and so the commit gate, runs it. Without a cached jar it says so
 * and passes.
 *
 * `--list <spelling>` prints the normalized listing the fingerprint hashes, for that review. Two
 * releases' listings diff cleanly:
 *
 * ```sh
 * pnpm --filter @jsprismarine/bedrock-data run --silent java:sources --list X --java 26.3 > old
 * pnpm --filter @jsprismarine/bedrock-data run --silent java:sources --list X --java 26.4 > new
 * diff old new
 * ```
 *
 * `--tag <directory>` runs the citation codemod over the scanned sources under each directory, such
 * as `packages/features`: every JSDoc comment whose ``Java's `Class.member` `` citations all
 * resolve in the jar gets a tag per member, and the rest are printed for a person to tag. Review
 * the diff, then stamp with `--update`. `--hints <file>` settles the printed ones: a JSON object
 * from a citation, such as `"Mth.floor"` or `"LivingEntity.knockback(power, xd, zd)"`, to its tag
 * lines, such as `["@javaSource Mth.floor(D)I"]`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { spellJavaMember, tagCitations } from '@jsprismarine/java-classfile/citations';
import type { JavaClass } from '@jsprismarine/java-classfile/classFile';
import { parseJavaClass } from '@jsprismarine/java-classfile/classFile';
import {
    JavaSourceError,
    javaSourceFingerprint,
    javaSourceKey,
    javaSourceListing
} from '@jsprismarine/java-classfile/fingerprint';
import type {
    JavaClassIndex,
    JavaReference,
    JavaSourceGolden,
    JavaSourceMove,
    JavaSourceTag
} from '@jsprismarine/java-classfile/sources';
import {
    formatJavaSourceGolden,
    JAVA_SEE_TAG,
    JAVA_SOURCE_TAG,
    javaSourceKeysIn,
    javaSourceMoveKeys,
    needsReview,
    promoteJavaSourceMoves,
    readJavaSourceGolden,
    resolveJavaSource,
    retagJavaLines,
    scanRepository
} from '@jsprismarine/java-classfile/sources';

import { loadJavaServerData } from '../fetch/manifest.ts';
import { pinnedServerJar, readServerClasses } from '../java-goals/run.ts';
import { JAVA_SOURCES_GOLDEN } from '../java/tracking.ts';
import { packageDir } from '../java/worldgen-cache.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const goldenPath = join(repoRoot, JAVA_SOURCES_GOLDEN);

/** The value after each `--flag` on the command line. */
const flagValues = (argv: readonly string[], flag: string): string[] =>
    argv.flatMap((argument, index) =>
        argument === flag && argv[index + 1] !== undefined ? [argv[index + 1] ?? ''] : []
    );

/**
 * The pinned jar's classes, by binary name, parsed on first use.
 *
 * @param argv - The arguments whose `--java <release>` picks the release, the command line's by
 *   default.
 * @returns The release and its class index, or undefined when the jar is not cached.
 */
export const readPinnedJar = async (
    argv: readonly string[] = process.argv
): Promise<{ readonly version: string; readonly index: JavaClassIndex } | undefined> => {
    const jar = await pinnedServerJar(argv);
    if (!jar.exists) return undefined;
    const classes = new Map<string, Buffer>();
    for (const [entry, bytes] of readServerClasses(readFileSync(jar.path)))
        classes.set(entry.slice(0, -'.class'.length), bytes);
    const parsed = new Map<string, JavaClass>();
    const load = (name: string): JavaClass | undefined => {
        const cached = parsed.get(name);
        if (cached !== undefined) return cached;
        const bytes = classes.get(name);
        if (bytes === undefined) return undefined;
        const parsedClass = parseJavaClass(bytes);
        parsed.set(name, parsedClass);
        return parsedClass;
    };
    return { version: jar.version, index: { names: [...classes.keys()], load } };
};

/** {@link readPinnedJar}, failing with the command that fetches a jar that is not cached. */
const readJar = async (): Promise<{ readonly version: string; readonly index: JavaClassIndex }> => {
    const jar = await readPinnedJar();
    if (jar !== undefined) return jar;
    const { path, version } = await pinnedServerJar();
    throw new Error(
        `${path} is missing; run \`pnpm --filter @jsprismarine/bedrock-data run fetch:sources --java ${version}\``
    );
};

/**
 * What the `java.transcriptions` parity family would fail on, read from the jar: a tag or
 * reference that names no member, or several overloads, and a `@javaSource` member whose
 * resolution or fingerprint the golden does not record for the release.
 *
 * A spelling the golden does not name yet, whose member `--update` can stamp without a review, is
 * pending rather than a problem: the Regenerate workflow stamps it on master.
 *
 * @param tags - The `@javaSource` tags.
 * @param references - The `@javaSee` tags.
 * @param golden - `packages/parity/goldens/java-sources.json`.
 * @param jar - The pinned jar, from {@link readPinnedJar}.
 * @returns One `file:line: message` line per problem, and per pending stamp.
 */
const pinnedJarProblems = (
    tags: readonly JavaSourceTag[],
    references: readonly JavaReference[],
    golden: JavaSourceGolden,
    { version, index }: { readonly version: string; readonly index: JavaClassIndex }
): { problems: string[]; pending: string[] } => {
    const problems: string[] = [];
    const pending: string[] = [];
    const seen = new Set<string>();
    for (const tag of tags) {
        if (seen.has(`source ${tag.spelling}`)) continue;
        seen.add(`source ${tag.spelling}`);
        try {
            const member = resolveJavaSource(tag.spelling, index);
            const key = javaSourceKey(member);
            const stamped = golden.sources[key]?.[version];
            const fingerprint = javaSourceFingerprint(javaSourceListing(index.load, member));
            if (golden.names[tag.spelling] === undefined && !needsReview(golden.sources[key], fingerprint))
                pending.push(`${tag.file}:${tag.line}: ${tag.spelling} resolves to ${key}, not stamped yet`);
            else if (golden.names[tag.spelling] !== key)
                problems.push(
                    `${tag.file}:${tag.line}: ${tag.spelling} resolves to ${key}, the golden says ${golden.names[tag.spelling] ?? 'nothing'}`
                );
            else if (stamped !== fingerprint)
                problems.push(
                    `${tag.file}:${tag.line}: ${tag.spelling} has ${stamped === undefined ? 'no fingerprint' : 'another fingerprint'} for ${version} in the golden`
                );
        } catch (error) {
            problems.push(`${tag.file}:${tag.line}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    for (const reference of references) {
        if (seen.has(`see ${reference.spelling}`)) continue;
        seen.add(`see ${reference.spelling}`);
        try {
            resolveJavaSource(reference.spelling, index);
        } catch (error) {
            problems.push(
                `${reference.file}:${reference.line}: ${error instanceof Error ? error.message : String(error)}`
            );
        }
    }
    return { problems, pending };
};

/**
 * Resolves every tag against the jar and stamps the release's fingerprints into the golden.
 *
 * For the default release a spelling's member is its `names` entry. Another pinned release, such
 * as the preview, may have moved the member: to a superclass, to another descriptor, or under
 * another name. A reviewed spelling that resolves to another member there, or that a `--moved
 * <spelling>=<target>` names a target for, is recorded in `moves` for that release, so the
 * default's name and fingerprint stay as they are. When the default has moves of its own, as it
 * does after a promotion, {@link retagPromotedMoves} turns them into names first.
 *
 * @param scanned - Every `@javaSource` tag, scanned again after a promotion retags its moves.
 * @param committed - The committed golden.
 * @param reviewed - The spellings a maintainer read the change of.
 * @param moved - For a member the release no longer declares where the spelling points, the
 *   spelling of the member it moved to, by the tag's spelling.
 * @returns The problems that kept a tag from being stamped.
 */
const update = async (
    scanned: readonly JavaSourceTag[],
    committed: JavaSourceGolden,
    reviewed: ReadonlySet<string>,
    moved: ReadonlyMap<string, string>
) => {
    const { version, index } = await readJar();
    const { defaultVersion } = await loadJavaServerData(join(packageDir, 'sources.json'));
    const isDefault = version === defaultVersion;
    let tags = scanned;
    let golden = committed;
    const problems: string[] = [];
    if (isDefault && golden.moves?.[version] !== undefined) {
        const promoted = retagPromotedMoves(golden, version, index);
        for (const line of promoted.retagged) console.log(`retagged ${line}`);
        problems.push(...promoted.problems);
        golden = promoted.golden;
        tags = [...scanRepository(repoRoot).values()].flatMap((scan) => scan.tags);
    }

    const names: Record<string, string> = {};
    const moves: Record<string, JavaSourceMove> = {};
    const sources: Record<string, Record<string, string>> = {};
    const seen = new Set<string>();
    const refused = new Set<string>();
    for (const tag of tags) {
        if (seen.has(tag.spelling)) continue;
        seen.add(tag.spelling);
        // A move named on the command line, or the members recorded for this release, which a
        // re-pin carries over from the preview it replaces, or a promotion from the old default.
        const named = moved.get(tag.spelling);
        const recordedMove = golden.moves?.[version]?.[tag.spelling];
        const targets =
            named !== undefined
                ? [named]
                : recordedMove !== undefined
                  ? javaSourceMoveKeys(recordedMove)
                  : [tag.spelling];
        const recorded = javaSourceKeysIn(golden, tag.spelling, version);
        const stamped: Record<string, Record<string, string>> = {};
        try {
            for (const target of targets) {
                const member = resolveJavaSource(target, index);
                const key = javaSourceKey(member);
                const fingerprint = javaSourceFingerprint(javaSourceListing(index.load, member));
                if (recorded.length > 0 && !recorded.includes(key) && !reviewed.has(tag.spelling)) {
                    problems.push(
                        `${tag.file}:${tag.line}: ${tag.spelling} resolves to ${key} in ${version}, not ${recorded.join(' or ')}; read it against the code, then pass --reviewed ${tag.spelling}`
                    );
                    break;
                }
                if (needsReview(golden.sources[key], fingerprint) && !reviewed.has(tag.spelling)) {
                    problems.push(
                        `${tag.file}:${tag.line}: ${tag.spelling} changed in ${version}; read the new bytecode against the code, then pass --reviewed ${tag.spelling}`
                    );
                    break;
                }
                stamped[key] = { ...golden.sources[key], ...sources[key], [version]: fingerprint };
            }
        } catch (error) {
            const hint =
                error instanceof JavaSourceError && !isDefault
                    ? `; if ${version} moved it, pass --moved ${tag.spelling}=<its spelling there>`
                    : '';
            problems.push(`${tag.file}:${tag.line}: ${error instanceof Error ? error.message : String(error)}${hint}`);
        }
        // A spelling stamps only when every member it names in this release does.
        const keys = Object.keys(stamped);
        if (keys.length !== targets.length) {
            refused.add(tag.spelling);
            continue;
        }
        Object.assign(sources, stamped);
        const name = golden.names[tag.spelling];
        const [key] = keys;
        if (keys.length === 1 && key !== undefined && (isDefault || name === undefined || name === key))
            names[tag.spelling] = key;
        else moves[tag.spelling] = keys.length === 1 && key !== undefined ? key : keys.sort();
    }
    // A spelling whose restamp was refused, or that this release only moved, keeps its default
    // name and every member it names keeps its fingerprints, so the check still fails on a refusal.
    for (const spelling of refused) {
        const recordedMove = golden.moves?.[version]?.[spelling];
        if (recordedMove === undefined) continue;
        moves[spelling] = recordedMove;
        for (const key of javaSourceMoveKeys(recordedMove)) {
            const releases = golden.sources[key];
            if (releases !== undefined) sources[key] = { ...releases, ...sources[key] };
        }
    }
    for (const tag of tags) {
        const key = golden.names[tag.spelling];
        if (key === undefined) continue;
        names[tag.spelling] ??= key;
        const releases = golden.sources[key];
        if (releases !== undefined) sources[key] = { ...releases, ...sources[key] };
    }
    for (const [release, recorded] of Object.entries(golden.moves ?? {})) {
        if (release === version) continue;
        for (const key of Object.values(recorded).flatMap(javaSourceMoveKeys)) {
            const releases = golden.sources[key];
            if (releases !== undefined) sources[key] = { ...releases, ...sources[key] };
        }
    }
    // A promotion's moves for the default stay while another release is stamped: they are what the
    // default's own stamp retags from. Stamping the default consumed them above.
    const otherMoves = Object.fromEntries(
        Object.entries(golden.moves ?? {}).filter(([release]) => release !== version)
    );
    const allMoves = Object.keys(moves).length === 0 ? otherMoves : { ...otherMoves, [version]: moves };
    writeFileSync(goldenPath, formatJavaSourceGolden({ names, sources, moves: allMoves }));
    console.log(
        `Stamped ${Object.keys(sources).length} Java sources for ${version} from ${Object.keys(names).length} tag spellings` +
            `${Object.keys(moves).length === 0 ? '' : `, ${Object.keys(moves).length} of them moved`}.`
    );
    return problems;
};

/**
 * Retags the moves a promotion carried to the new default, before `--update` stamps it.
 *
 * `java:track --apply` carries the retired preview's moves to the release that replaces it, so on
 * a promotion the default has moves of its own. Its spellings have to resolve in its own jar, as
 * the `java.transcriptions` family checks, so each moved tag whose spelling the default no longer
 * resolves to the moved member is rewritten to the member's spelling there, such as
 * `SculkSensorBlock.spawnAfterBreak` to the `DropExperienceEntityBlock.spawnAfterBreak` it
 * inherits. A `@javaSee` with the same spelling is rewritten with it. The member the old spelling
 * named becomes the old release's move, so the release kept pinned beside the new default keeps
 * its fingerprint.
 *
 * A move whose member the default's jar does not resolve, as after a re-pin that changed it again,
 * keeps its tag and is reported on each tag that spells it, so the other moves are still retagged.
 *
 * @param golden - The committed golden.
 * @param version - The release being stamped, which is the default.
 * @param index - Its jar's classes.
 * @returns The golden with the moves as names, `file:line: old -> new` per rewritten tag, and a
 *   problem per tag whose move did not resolve.
 */
const retagPromotedMoves = (
    golden: JavaSourceGolden,
    version: string,
    index: JavaClassIndex
): { golden: JavaSourceGolden; retagged: string[]; problems: string[] } => {
    const unresolved = new Map<string, string>();
    const spell = (spelling: string, key: string): string => {
        try {
            if (javaSourceKey(resolveJavaSource(spelling, index)) === key) return spelling;
        } catch (error) {
            if (!(error instanceof JavaSourceError)) throw error;
        }
        try {
            return spellJavaMember(resolveJavaSource(key, index), index);
        } catch (error) {
            if (!(error instanceof JavaSourceError)) throw error;
            unresolved.set(
                spelling,
                `${spelling} moved to ${key}, which ${version} does not resolve: ${error.message}`
            );
            return spelling;
        }
    };
    const promoted = promoteJavaSourceMoves(golden, version, spell);
    const retagged: string[] = [];
    const problems: string[] = [];
    for (const [file, scan] of scanRepository(repoRoot)) {
        const tags = [
            ...scan.tags.map(({ line, spelling }) => ({ tag: JAVA_SOURCE_TAG, line, spelling })),
            ...scan.references.map(({ line, spelling }) => ({ tag: JAVA_SEE_TAG, line, spelling }))
        ];
        for (const tag of tags) {
            const problem = unresolved.get(tag.spelling);
            if (problem !== undefined) problems.push(`${file}:${tag.line}: ${problem}`);
        }
        if (!tags.some((tag) => promoted.retags.has(tag.spelling))) continue;
        const path = join(repoRoot, file);
        const result = retagJavaLines(readFileSync(path, 'utf8').split('\n'), tags, promoted.retags);
        if (result.retagged.length > 0) writeFileSync(path, result.lines.join('\n'));
        for (const { line, from, to } of result.retagged) retagged.push(`${file}:${line}: ${from} -> ${to}`);
    }
    return { golden: promoted.golden, retagged, problems };
};

/**
 * Runs the citation codemod over the scanned sources under each directory and writes the result.
 *
 * @returns Each citation it left for a person, as `file:line: citation: reason`.
 */
const tag = async (directories: readonly string[], hintFiles: readonly string[]): Promise<string[]> => {
    const { index } = await readJar();
    const hints = new Map<string, readonly string[]>();
    for (const file of hintFiles) {
        // Parsed JSON boundary: a hints file maps a citation to its tag lines.
        const parsed: unknown = JSON.parse(readFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), file), 'utf8'));
        if (typeof parsed !== 'object' || parsed === null) throw new Error(`${file} is not an object of tag lists`);
        for (const [citation, lines] of Object.entries(parsed))
            if (Array.isArray(lines) && lines.every((line) => typeof line === 'string')) hints.set(citation, lines);
            else throw new Error(`${file}: ${citation} needs a list of tag lines`);
    }
    const left: string[] = [];
    let tagged = 0;
    for (const file of scanRepository(repoRoot).keys()) {
        if (!directories.some((directory) => file.startsWith(`${directory.replace(/\/$/, '')}/`))) continue;
        const path = join(repoRoot, file);
        const result = tagCitations(readFileSync(path, 'utf8'), index, hints);
        if (result.added.length > 0) writeFileSync(path, result.text);
        tagged += result.added.length;
        for (const citation of result.untagged)
            left.push(`${file}:${citation.line}: ${citation.citation}: ${citation.reason}`);
    }
    console.log(`Added ${tagged} tags; ${left.length} citations need a person.`);
    return left;
};

if (import.meta.filename === process.argv[1]) {
    const lists = flagValues(process.argv, '--list');
    const directories = flagValues(process.argv, '--tag');
    if (directories.length > 0) {
        for (const citation of await tag(directories, flagValues(process.argv, '--hints'))) console.log(citation);
    } else if (lists.length > 0) {
        const { version, index } = await readJar();
        for (const spelling of lists) {
            console.log(`# ${spelling} in ${version}`);
            console.log(javaSourceListing(index.load, resolveJavaSource(spelling, index)).join('\n'));
        }
    } else if (process.argv.includes('--check')) {
        const scans = [...scanRepository(repoRoot).values()];
        const jar = await readPinnedJar();
        if (jar === undefined) {
            console.log(
                'The pinned Java server jar is not cached, so the Java tags were not resolved in it; `pnpm --filter @jsprismarine/bedrock-data run fetch:sources` fetches it.'
            );
        } else {
            const { problems, pending } = pinnedJarProblems(
                scans.flatMap((scan) => scan.tags),
                scans.flatMap((scan) => scan.references),
                readJavaSourceGolden(goldenPath),
                jar
            );
            for (const entry of pending) console.log(entry);
            if (pending.length > 0)
                console.log(
                    `\n${pending.length} Java tags resolve in the ${jar.version} jar and wait for the Regenerate workflow to stamp them on master.`
                );
            for (const problem of problems) console.error(problem);
            if (problems.length > 0) {
                console.error(
                    `\n${problems.length} Java tags do not match the ${jar.version} jar. Spell an overloaded member with its descriptor.`
                );
                process.exitCode = 1;
            } else console.log(`Every Java tag resolves in the ${jar.version} jar.`);
        }
    } else if (process.argv.includes('--update')) {
        const tags = [...scanRepository(repoRoot).values()].flatMap((scan) => scan.tags);
        const moved = new Map(
            flagValues(process.argv, '--moved').map((pair) => {
                const at = pair.indexOf('=');
                if (at < 1) throw new Error(`--moved takes <spelling>=<target spelling>, not ${pair}`);
                return [pair.slice(0, at), pair.slice(at + 1)] as const;
            })
        );
        const problems = await update(
            tags,
            readJavaSourceGolden(goldenPath),
            new Set(flagValues(process.argv, '--reviewed')),
            moved
        );
        for (const problem of problems) console.error(problem);
        if (problems.length > 0) process.exitCode = 1;
    } else {
        console.error(
            'Pass --check, --update [--reviewed <spelling>]... [--moved <spelling>=<target>]..., --list <spelling> or --tag <directory>, with an optional --java <release>.'
        );
        process.exitCode = 1;
    }
}
