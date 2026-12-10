/**
 * Decides which generated files the Regenerate workflow (`.github/workflows/regenerate.yml`) has to
 * write for the commits that landed on master since its last successful run, and checks that what
 * it wrote stays inside those files.
 *
 * Each {@link GENERATORS} entry writes files that follow from the code: the docs facts, the
 * shrink-only lint baselines, the Java fingerprint golden and the VS Code launch configurations.
 * Pull requests leave them alone, and their checks pass while the files lag behind; the workflow
 * writes them once a change lands. A generator runs only when the diff reaches its inputs, read
 * without installing anything:
 *
 * - A baseline names every file it counts, and only a change to one of those files can lower it.
 * - The Java golden changes only when a `@javaSource` line is added or removed.
 * - The docs facts read the files `tools/docs/facts-inputs.json` lists, which their last run
 *   recorded (`tools/docs/record-inputs.mts`), and a Markdown change matters only when it adds or
 *   removes a fact marker.
 *
 * A change to the root manifest, the lockfile, or a generator's own code runs it whatever else
 * changed. A change to a generated file itself never runs anything, so the workflow's own commits
 * select nothing. When the diff is incomplete, as GitHub's compare API leaves it past 300 files or
 * without a patch for a large file, every generator the missing part could reach runs.
 *
 *     node scripts/regenerate-plan.mts --plan <compare.json>   # print the generators to run, as JSON
 *     node scripts/regenerate-plan.mts --all                   # print every generator, as JSON
 *     node scripts/regenerate-plan.mts --run '["facts"]'       # run those generators, raising changed addons
 *     node scripts/regenerate-plan.mts --verify                # fail on a changed file no generator owns
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { packedAddon, raisePatchVersion } from './check-addon-versions.mts';
import { isRecord } from './isRecord.mts';

const repoRoot = path.resolve(import.meta.dirname, '..');

/** One file of a comparison, as GitHub's compare API lists it. */
export interface Change {
    filename: string;
    status: 'added' | 'removed' | 'modified' | 'renamed' | 'copied' | 'changed' | 'unchanged';
    previous_filename?: string;
    /** The unified diff's hunks; GitHub leaves it out for a binary or very large file. */
    patch?: string;
    /** How many lines the change adds and removes; 0 for a rename that kept the contents. */
    changes?: number;
}

/** Whether a directory held anything at the comparison's base or head, for a listing's entries. */
export type DirectoryProbe = (directory: string, side: 'base' | 'head') => Promise<boolean>;

/** What a generator reads to decide, beyond the diff: committed files, by repository path. */
export type ReadRepositoryFile = (file: string) => string | undefined;

/** A generated output the workflow keeps current on master. */
export interface Generator {
    /** The id the workflow's steps test for. */
    id: string;
    /** What it writes, for the workflow's summary. */
    title: string;
    /** The command that writes it, run from the repository root. */
    command: readonly string[];
    /**
     * Whether one shell command, such as an agent runs, writes it. The agent lint gate refuses
     * such a command, since the workflow writes the file once the change lands.
     */
    invokedBy: (command: string) => boolean;
    /** Whether a path is one of the files it writes. */
    writes: (file: string) => boolean;
    /** Files whose change runs it whatever else changed: its own code and configuration. */
    code: readonly string[];
    /** Whether the diff reaches its inputs. */
    reaches: (changes: readonly Change[], read: ReadRepositoryFile, probe: DirectoryProbe) => Promise<boolean>;
}

/** Paths whose change runs every generator: they can change any generator's tools or versions. */
const RUN_ALL: readonly string[] = ['package.json', 'pnpm-lock.yaml', '.nvmrc', 'scripts/regenerate-plan.mts'];

/**
 * Whether a shell command runs a script or package script named `name`, given as it is or as a path
 * ending in it, with `flag` among its words.
 */
const invokes =
    (name: string, flag: string) =>
    (command: string): boolean => {
        const words = command.split(/\s+/);
        return words.includes(flag) && words.some((word) => word === name || word.endsWith(`/${name}`));
    };

/** The comparison's page size: GitHub's compare API lists at most this many files. */
export const COMPARE_FILE_LIMIT = 300;

const CODE = /\.(?:[cm]?[jt]sx?)$/;
const MARKDOWN = /\.mdx?$/;

/** The paths a change touches: its file, and the file it was renamed or copied from. */
const pathsOf = (change: Change): string[] =>
    change.previous_filename === undefined ? [change.filename] : [change.filename, change.previous_filename];

/** The lines a patch adds and removes, without the `+` or `-`. */
const patchLines = (patch: string): { added: string[]; removed: string[] } => {
    const added: string[] = [];
    const removed: string[] = [];
    for (const line of patch.split('\n')) {
        if (line.startsWith('+')) added.push(line.slice(1));
        else if (line.startsWith('-')) removed.push(line.slice(1));
    }
    return { added, removed };
};

const FACT_MARKER = /<!-- fact:([\w.-]+) -->/g;

/** The fact names a set of lines marks, sorted, with repeats. */
const factNames = (lines: readonly string[]): string[] =>
    lines.flatMap((line) => [...line.matchAll(FACT_MARKER)].map((match) => match[1] ?? '')).sort();

/**
 * Whether a Markdown change adds, removes or moves a fact marker. A change to a marker's value
 * alone, such as the workflow's own commit, leaves the names as they were.
 */
export const changesFactMarkers = (change: Change): boolean => {
    if (change.changes === 0) return false;
    if (change.patch === undefined) return true;
    const { added, removed } = patchLines(change.patch);
    return factNames(added).join('\n') !== factNames(removed).join('\n');
};

/** Whether a code change adds or removes a `@javaSource` tag; without a patch it may. */
export const changesJavaSourceTags = (change: Change): boolean => {
    if (!CODE.test(change.filename) || change.changes === 0) return false;
    if (change.patch === undefined) return true;
    const { added, removed } = patchLines(change.patch);
    return [...added, ...removed].some((line) => line.includes('@javaSource'));
};

/** Reads a committed JSON file; undefined when it is missing. */
const readJson = (read: ReadRepositoryFile, file: string): unknown => {
    const text = read(file);
    // Parsed JSON boundary: each caller narrows what it reads.
    return text === undefined ? undefined : JSON.parse(text);
};

/** The files a baseline counts: an object's keys, or the first word of each entry of a list. */
export const baselineFiles = (baseline: unknown): Set<string> => {
    if (Array.isArray(baseline))
        return new Set(baseline.flatMap((entry) => (typeof entry === 'string' ? [entry.split(' ', 1)[0] ?? ''] : [])));
    return new Set(isRecord(baseline) ? Object.keys(baseline) : []);
};

/**
 * Whether a change to `file` can lower a baseline that counts `counted`. A package manifest stands
 * for its package: `lint:landmines` counts a `package-exports` finding against the manifest, though
 * Oxlint finds it in the package's source files.
 */
const canLower = (counted: ReadonlySet<string>, file: string): boolean =>
    counted.has(file) ||
    [...counted].some((key) => key.endsWith('/package.json') && file.startsWith(key.slice(0, -'package.json'.length)));

/** A generator that lowers a baseline keyed by file, which only a change to a counted file can lower. */
const baseline = (
    id: string,
    title: string,
    file: string,
    command: readonly string[],
    code: readonly string[]
): Generator => ({
    id,
    title,
    command,
    invokedBy: invokes(path.basename(command[1] ?? ''), command[2] ?? ''),
    writes: (changed) => changed === file,
    code,
    reaches: async (changes, read) => {
        const counted = baselineFiles(readJson(read, file));
        return changes.some((change) => pathsOf(change).some((changed) => canLower(counted, changed)));
    }
});

/** The inputs `tools/docs/record-inputs.mts` recorded for the docs facts. */
interface FactInputs {
    files: Set<string>;
    listings: string[];
    trees: string[];
    globs: string[];
}

const stringList = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];

const FACT_INPUTS = 'tools/docs/facts-inputs.json';

const readFactInputs = (read: ReadRepositoryFile): FactInputs | undefined => {
    const recorded = readJson(read, FACT_INPUTS);
    if (!isRecord(recorded)) return undefined;
    return {
        files: new Set(stringList(recorded.files)),
        listings: stringList(recorded.listings),
        trees: stringList(recorded.trees),
        globs: stringList(recorded.globs)
    };
};

/** Whether `file` lies under `directory`, at any depth. */
const isUnder = (file: string, directory: string): boolean => directory === '' || file.startsWith(`${directory}/`);

/**
 * Whether adding or removing `file` changes what a listing of `directory` returns. A file directly
 * in it is an entry. A deeper file changes the entries only when its first folder under the
 * directory is new at the head or gone from it, which `probe` answers.
 */
const changesListing = async (
    file: string,
    status: 'added' | 'removed',
    directory: string,
    probe: DirectoryProbe
): Promise<boolean> => {
    if (!isUnder(file, directory)) return false;
    const rest = file.slice(directory === '' ? 0 : directory.length + 1);
    const slash = rest.indexOf('/');
    if (slash === -1) return true;
    const entry = directory === '' ? rest.slice(0, slash) : `${directory}/${rest.slice(0, slash)}`;
    return status === 'added' ? !(await probe(entry, 'base')) : !(await probe(entry, 'head'));
};

/** The files a change adds and removes; a rename removes its old path and adds its new one. */
const addedAndRemoved = (change: Change): { file: string; status: 'added' | 'removed' }[] => {
    if (change.status === 'added' || change.status === 'copied') return [{ file: change.filename, status: 'added' }];
    if (change.status === 'removed') return [{ file: change.filename, status: 'removed' }];
    if (change.status === 'renamed' && change.previous_filename !== undefined)
        return [
            { file: change.filename, status: 'added' },
            { file: change.previous_filename, status: 'removed' }
        ];
    return [];
};

const facts: Generator = {
    id: 'facts',
    title: 'Docs facts',
    // `docs:facts` with `record-inputs.mts` preloaded, so the run also records what the facts read.
    command: [
        'pnpm',
        '--filter',
        '@jsprismarine/docs',
        'exec',
        'node',
        '--import',
        'tsx',
        '--import',
        './record-inputs.mts',
        'facts-cli.mts',
        '--write',
        '--record-inputs',
        'facts-inputs.json'
    ],
    invokedBy: (command) => command.split(/\s+/).includes('docs:facts') || invokes('facts-cli.mts', '--write')(command),
    writes: (file) => MARKDOWN.test(file) || file === FACT_INPUTS,
    code: ['tools/docs/facts-cli.mts', 'tools/docs/record-inputs.mts'],
    reaches: async (changes, read, probe) => {
        const inputs = readFactInputs(read);
        // Without a record, every change may reach the facts; the run writes one.
        if (inputs === undefined) return true;
        for (const change of changes) {
            if (MARKDOWN.test(change.filename)) {
                if (changesFactMarkers(change)) return true;
                continue;
            }
            if (pathsOf(change).some((file) => inputs.files.has(file))) return true;
            for (const { file, status } of addedAndRemoved(change)) {
                if (inputs.trees.some((tree) => isUnder(file, tree))) return true;
                if (inputs.globs.some((glob) => path.posix.matchesGlob(file, glob))) return true;
                for (const listing of inputs.listings)
                    if (await changesListing(file, status, listing, probe)) return true;
            }
        }
        return false;
    }
};

const javaSources: Generator = {
    id: 'java-sources',
    title: 'Java fingerprint golden',
    // Without `--reviewed`, a member whose bytecode changed stays unstamped and the command fails;
    // the pull request that moved the jar pin records that review.
    command: ['pnpm', '--filter', '@jsprismarine/bedrock-data', 'run', 'java:sources', '--update'],
    // A reviewed restamp, or a stamp for another release such as a preview, is a person's call.
    invokedBy: (command) =>
        (invokes('java:sources', '--update')(command) || invokes('java-sources/run.ts', '--update')(command)) &&
        !/(?:^|\s)--(?:reviewed|java|moved)\b/.test(command),
    writes: (file) => file === 'packages/parity/goldens/java-sources.json',
    code: ['packages/bedrock-data/utils/java-sources/run.ts', 'tools/java-classfile/src/sources.mts'],
    reaches: async (changes) => changes.some(changesJavaSourceTags)
};

const launch: Generator = {
    id: 'launch',
    title: 'VS Code launch configurations',
    command: ['node', 'scripts/script-debug-server.mts', '--update'],
    invokedBy: invokes('script-debug-server.mts', '--update'),
    writes: (file) => file === '.vscode/launch.json',
    code: ['scripts/script-debug-server.mts'],
    reaches: async (changes) =>
        changes.some((change) => pathsOf(change).some((file) => /^addons\/[^/]+\/manifest\.json$/.test(file)))
};

/** Every generated output the workflow keeps current, in the order it writes them. */
export const GENERATORS: readonly Generator[] = [
    facts,
    baseline(
        'barrels',
        'Barrel baseline',
        'scripts/barrel-baseline.json',
        ['node', 'scripts/check-barrels.mts', '--update'],
        ['biome.json', 'scripts/check-barrels.mts', 'scripts/rule-baseline.mts']
    ),
    baseline(
        'landmines',
        'Landmines baseline',
        'scripts/landmines-baseline.json',
        ['node', 'scripts/check-landmines.mts', '--update'],
        ['.oxlintrc.json', 'scripts/check-landmines.mts', 'scripts/rule-baseline.mts']
    ),
    baseline(
        'jsdoc',
        'JSDoc baseline',
        'scripts/jsdoc-baseline.json',
        ['node', 'scripts/check-jsdoc.mts', '--update'],
        ['scripts/check-jsdoc.mts']
    ),
    baseline(
        'java-citations',
        'Java citation baseline',
        'scripts/java-sources-baseline.json',
        ['node', 'scripts/check-java-sources.mts', '--update-baseline'],
        ['scripts/check-java-sources.mts', 'scripts/rule-baseline.mts', 'tools/java-classfile/src/sources.mts']
    ),
    javaSources,
    launch
];

/** Whether a generator writes `file`. */
export const isGenerated = (file: string): boolean => GENERATORS.some((generator) => generator.writes(file));

/** The variable that lets a shell command run a generator anyway, as a Java bring-up's steps need. */
export const REGENERATE_LOCAL = 'JSP_REGENERATE_LOCAL=1';

/**
 * The generators a shell command runs, which the agent lint gate refuses. Each command of a list or
 * pipeline counts on its own, quoted text counts for none, and {@link REGENERATE_LOCAL} anywhere in
 * the line allows them all.
 *
 * @param line - The command line an agent asked to run.
 */
export const regeneratedBy = (line: string): Generator[] => {
    if (line.includes(REGENERATE_LOCAL)) return [];
    // Quoted text is an argument, such as a commit message that names a generator, not a command.
    const commands = line.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, '').split(/&&|\|\||[;|\n]/);
    return GENERATORS.filter((generator) => commands.some((command) => generator.invokedBy(command)));
};

/**
 * The generators a comparison reaches, by id.
 *
 * @param changes - The comparison's files.
 * @param read - Reads a committed file at the head.
 * @param probe - Says whether a directory held anything at the base or head.
 */
export const plan = async (
    changes: readonly Change[],
    read: ReadRepositoryFile,
    probe: DirectoryProbe
): Promise<string[]> => {
    if (changes.length >= COMPARE_FILE_LIMIT) return GENERATORS.map(({ id }) => id);
    const runAll = changes.some((change) => pathsOf(change).some((file) => RUN_ALL.includes(file)));
    // A generated file never runs a generator, so the workflow's own commits select nothing. A
    // Markdown file stays in: the facts decide it on its markers, which their commits leave alone.
    const inputs = changes.filter((change) => MARKDOWN.test(change.filename) || !isGenerated(change.filename));
    const selected: string[] = [];
    for (const generator of GENERATORS) {
        const ownCode = inputs.some((change) => pathsOf(change).some((file) => generator.code.includes(file)));
        if (runAll || ownCode || (await generator.reaches(inputs, read, probe))) selected.push(generator.id);
    }
    return selected;
};

/** The changed files `git status` reports, renamed files' old paths included. */
const changedFiles = (): string[] => {
    const status = execFileSync('git', ['status', '--porcelain=v1', '-z', '--untracked-files=all'], {
        cwd: repoRoot,
        encoding: 'utf8'
    });
    const entries = status.split('\0');
    const files: string[] = [];
    for (let index = 0; index < entries.length; index++) {
        const entry = entries[index];
        if (entry === undefined || entry.length < 4) continue;
        files.push(entry.slice(3));
        if (/[RC]/.test(entry.slice(0, 2))) index++;
    }
    return files;
};

/** Reads a file of the checkout by repository path. */
const readCheckout: ReadRepositoryFile = (file) => {
    const absolute = path.join(repoRoot, file);
    return existsSync(absolute) ? readFileSync(absolute, 'utf8') : undefined;
};

/** Reads the comparison GitHub's compare API returned; its `files` list is a parsed JSON boundary. */
const readComparison = (file: string): Change[] => {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
    if (!isRecord(parsed) || !Array.isArray(parsed.files))
        throw new Error(`${file} is not a comparison from GitHub's compare API`);
    // The compare API's documented file shape; `plan` reads only the fields `Change` names.
    return parsed.files as Change[];
};

/** The value after `flag` on the command line, or undefined. */
const flagValue = (flag: string): string | undefined => {
    const index = process.argv.indexOf(flag);
    return index === -1 ? undefined : process.argv[index + 1];
};

/**
 * Runs the generators `ids` names, in {@link GENERATORS} order, and keeps going past a failure so
 * the others still write. Returns the titles of the ones that failed.
 */
const run = (ids: readonly string[]): string[] => {
    const failed: string[] = [];
    for (const generator of GENERATORS) {
        if (!ids.includes(generator.id)) continue;
        const [command = '', ...args] = generator.command;
        console.log(`::group::${generator.title}: ${generator.command.join(' ')}`);
        const result = spawnSync(command, args, { cwd: repoRoot, stdio: 'inherit' });
        console.log('::endgroup::');
        if (result.status !== 0) {
            console.log(`::error::${generator.title} failed: ${generator.command.join(' ')}`);
            failed.push(generator.title);
        }
    }
    return failed;
};

/** The manifest of the addon a generated file packs into, or `undefined` for a file no pack reads. */
const raisedManifest = (file: string): string | undefined => {
    const addon = packedAddon(file);
    return addon === undefined || !isGenerated(file) ? undefined : `addons/${addon}/manifest.json`;
};

/**
 * Raises the patch version of each addon a generator changed the pack or listing of, such as a
 * README whose facts it rewrote. The release refuses a published version with other contents, and
 * the workflow's `[skip ci]` commit never meets the `lint:addon-versions` check a pull request does,
 * so the run raises the version itself.
 *
 * @param changed - The files the generators changed.
 * @param read - Reads a file's text by repository path, or undefined when there is none.
 * @param write - Writes a file's text by repository path.
 * @returns The manifests it raised.
 */
export const raiseRegeneratedAddons = (
    changed: readonly string[],
    read: ReadRepositoryFile,
    write: (file: string, text: string) => void
): string[] => {
    const manifests = new Set(changed.flatMap((file) => raisedManifest(file) ?? []));
    const raised: string[] = [];
    for (const manifest of [...manifests].sort()) {
        // A manifest the run already changed was raised by an earlier pass or is not the run's own.
        if (changed.includes(manifest)) continue;
        const text = read(manifest);
        const next = text === undefined ? undefined : raisePatchVersion(text);
        if (next === undefined) continue;
        write(manifest, next);
        raised.push(manifest);
    }
    return raised;
};

/** Whether a changed file is one a generator wrote, or a manifest the run raised for one. */
export const isRegenerated = (file: string, changed: readonly string[]): boolean =>
    isGenerated(file) || changed.some((other) => raisedManifest(other) === file);

if (import.meta.filename === process.argv[1]) {
    const comparison = flagValue('--plan');
    const ids = flagValue('--run');
    if (process.argv.includes('--all')) {
        console.log(JSON.stringify(GENERATORS.map(({ id }) => id)));
    } else if (comparison !== undefined) {
        // The workflow passes the comparison's two commits; GitHub's contents API answers for a
        // directory the sparse checkout does not hold.
        const refs = { base: process.env.REGENERATE_BASE ?? '', head: process.env.REGENERATE_HEAD ?? '' };
        const probe: DirectoryProbe = async (directory, side) =>
            spawnSync(
                'gh',
                ['api', `repos/${process.env.GITHUB_REPOSITORY}/contents/${directory}?ref=${refs[side]}`, '--silent'],
                { stdio: 'ignore' }
            ).status === 0;
        console.log(JSON.stringify(await plan(readComparison(comparison), readCheckout, probe)));
    } else if (ids !== undefined) {
        // Parsed JSON boundary: the plan job's output, a list of generator ids.
        const parsed: unknown = JSON.parse(ids);
        const failed = run(Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : []);
        const raised = raiseRegeneratedAddons(changedFiles(), readCheckout, (file, text) =>
            writeFileSync(path.join(repoRoot, file), text)
        );
        for (const manifest of raised) console.log(`Raised the version in ${manifest}, since its pack changed.`);
        if (failed.length > 0) process.exitCode = 1;
    } else if (process.argv.includes('--verify')) {
        const changed = changedFiles();
        const stray = changed.filter((file) => !isRegenerated(file, changed));
        for (const file of stray) console.error(`${file} changed, and no generator writes it`);
        if (stray.length > 0) process.exitCode = 1;
    } else {
        console.error('Pass --all, --plan <comparison.json>, --run <ids as JSON> or --verify.');
        process.exitCode = 1;
    }
}
