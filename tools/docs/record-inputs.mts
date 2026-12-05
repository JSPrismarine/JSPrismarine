/**
 * Records every repository file a Node process loads or reads, and every directory it lists, so
 * the Regenerate workflow can tell from a diff alone whether the process would write anything new.
 *
 * Preload it after tsx and name the file to write after the script's own arguments:
 *
 *     node --import tsx --import ./record-inputs.mts facts-cli.mts --write --record-inputs facts-inputs.json
 *
 * It records the modules the process imports, statically or dynamically, and the paths it passes to
 * `node:fs` reads, `existsSync` included: a file that does not exist yet is an input too, since
 * creating it changes what the process sees. It records each directory listing too, as a listing
 * of the directory's own entries or, with `recursive`, of the whole tree under it, and each
 * `globSync` pattern, so adding or removing a file the process would have found counts.
 *
 * Paths outside the repository, under `node_modules` or `.git`, and Markdown files are left out.
 * Dependencies change only with the lockfile, which runs every generator, and
 * `scripts/regenerate-plan.mts` decides a Markdown change on its fact markers instead. The
 * {@link RecordedInputs} are written when the process exits successfully.
 */
import fs from 'node:fs';
import { registerHooks, syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const flag = process.argv.indexOf('--record-inputs');
const output = flag === -1 ? undefined : process.argv[flag + 1];

/** What a process read, as `--record-inputs` writes it. Every path is relative to the repository. */
export interface RecordedInputs {
    /** Files it imported, read or checked for. */
    files: string[];
    /** Directories it listed the entries of. */
    listings: string[];
    /** Directories it listed every file under. */
    trees: string[];
    /** Glob patterns it matched files with. */
    globs: string[];
}

const repoRoot = path.resolve(import.meta.dirname, '..', '..');
const files = new Set<string>();
const listings = new Set<string>();
const trees = new Set<string>();
const globs = new Set<string>();

/** The repository-relative path a read names, or undefined when it is not one to record. */
const inputPath = (target: unknown): string | undefined => {
    let absolute: string;
    if (typeof target === 'string') absolute = path.resolve(target);
    else if (target instanceof URL && target.protocol === 'file:') absolute = fileURLToPath(target);
    else return undefined;
    const relative = path.relative(repoRoot, absolute).split(path.sep).join('/');
    if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) return undefined;
    if (/(?:^|\/)(?:node_modules|\.git)(?:\/|$)/.test(relative) || /\.mdx?$/.test(relative)) return undefined;
    return relative;
};

const recordFile = (target: unknown): void => {
    const relative = inputPath(target);
    if (relative !== undefined) files.add(relative);
};

const recordListing = (target: unknown, options?: unknown): void => {
    const relative = inputPath(target);
    if (relative === undefined) return;
    const recursive = typeof options === 'object' && options !== null && Reflect.get(options, 'recursive') === true;
    (recursive ? trees : listings).add(relative);
};

const recordGlob = (pattern: unknown, options?: unknown): void => {
    const cwd = typeof options === 'object' && options !== null ? Reflect.get(options, 'cwd') : undefined;
    const base = path.relative(
        repoRoot,
        typeof cwd === 'string' ? path.resolve(cwd) : cwd instanceof URL ? fileURLToPath(cwd) : process.cwd()
    );
    if (base.startsWith('..') || path.isAbsolute(base)) return;
    for (const each of Array.isArray(pattern) ? pattern : [pattern])
        if (typeof each === 'string') globs.add(path.posix.join(base.split(path.sep).join('/'), each));
};

if (output !== undefined) {
    registerHooks({
        load(url, context, nextLoad) {
            if (url.startsWith('file:')) recordFile(new URL(url));
            return nextLoad(url, context);
        }
    });

    // Wraps each read so the generator's own `import { readFileSync } from 'node:fs'` bindings,
    // refreshed by `syncBuiltinESMExports`, record what they touch. A proxy keeps each function's
    // overloads. `globSync` lists directories through the wrapped reads; its pattern stands for them.
    let globbing = false;
    const wrap = <Read extends (...args: never[]) => unknown>(
        read: Read,
        record: (target: unknown, options?: unknown) => void
    ): Read =>
        new Proxy(read, {
            apply(target, thisArg, args: unknown[]) {
                if (!globbing) record(args[0], args[1]);
                return Reflect.apply(target, thisArg, args);
            }
        });
    fs.readFileSync = wrap(fs.readFileSync, recordFile);
    fs.existsSync = wrap(fs.existsSync, recordFile);
    fs.statSync = wrap(fs.statSync, recordFile);
    fs.lstatSync = wrap(fs.lstatSync, recordFile);
    fs.readdirSync = wrap(fs.readdirSync, recordListing);
    fs.globSync = new Proxy(fs.globSync, {
        apply(target, thisArg, args: unknown[]) {
            recordGlob(args[0], args[1]);
            globbing = true;
            try {
                return Reflect.apply(target, thisArg, args);
            } finally {
                globbing = false;
            }
        }
    });
    fs.promises.readFile = wrap(fs.promises.readFile, recordFile);
    fs.promises.readdir = wrap(fs.promises.readdir, recordListing);
    syncBuiltinESMExports();

    process.on('exit', (code) => {
        if (code !== 0) return;
        const sorted = (set: ReadonlySet<string>) => [...set].sort();
        const inputs: RecordedInputs = {
            files: sorted(files),
            listings: sorted(listings),
            trees: sorted(trees),
            globs: sorted(globs)
        };
        fs.writeFileSync(path.resolve(output), `${JSON.stringify(inputs, null, 4)}\n`);
    });
}
