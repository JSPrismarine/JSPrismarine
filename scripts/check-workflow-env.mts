/**
 * Fails when a GitHub Actions `env` entry takes a value that can outgrow what Linux lets one
 * environment string hold.
 *
 * The runner starts each step's shell with its `env` entries in the environment, and Linux caps
 * one string there at 128 KiB (`MAX_ARG_STRLEN`). Past that, the step never starts: "Argument list
 * too long". `toJSON(needs)` carries every output of every job a job needs, the plan's test file
 * lists among them, and failed that way once the lists grew. The check rejects, in any `env`:
 *
 * - `toJSON(...)` of a whole context, such as `needs`, `steps` or `github`;
 * - an output whose name ends in `_files`, which by this repository's naming holds a file list
 *   that grows with the repository.
 *
 * Write such a value into the step's script through a quoted heredoc instead, which has no limit:
 *
 * ```sh
 * FILES=$(cat <<'FILES_JSON'
 * ${{ needs.plan.outputs.unit_files }}
 * FILES_JSON
 * )
 * ```
 */
import fs from 'node:fs';
import path from 'node:path';

import { parse } from 'yaml';

/** A whole context serialized at once, whose size nothing bounds. */
const WHOLE_CONTEXT = /toJSON\(\s*(?:needs|steps|github|jobs|job|env|vars|inputs)\s*\)/;

/** An output named as a file list, such as `needs.plan.outputs.unit_files`. */
const FILE_LIST_OUTPUT = /\.outputs\.[A-Za-z0-9_-]+_files\b/;

/** One `env` entry that can outgrow the limit. */
export interface UnboundedEnv {
    /** Where the entry is, as the keys from the document root, joined with dots. */
    at: string;
    /** The entry's value. */
    value: string;
}

/**
 * The `env` entries in a parsed workflow or action whose value can outgrow the limit.
 *
 * @param document - The parsed YAML.
 */
export const unboundedEnv = (document: unknown): UnboundedEnv[] => {
    const found: UnboundedEnv[] = [];
    const walk = (node: unknown, at: readonly string[]): void => {
        if (Array.isArray(node)) {
            node.forEach((item, index) => walk(item, [...at, String(index)]));
            return;
        }
        if (typeof node !== 'object' || node === null) return;
        for (const [key, value] of Object.entries(node)) {
            if (key === 'env' && typeof value === 'object' && value !== null && !Array.isArray(value)) {
                for (const [name, entry] of Object.entries(value)) {
                    if (typeof entry === 'string' && (WHOLE_CONTEXT.test(entry) || FILE_LIST_OUTPUT.test(entry))) {
                        found.push({ at: [...at, 'env', name].join('.'), value: entry });
                    }
                }
            }
            walk(value, [...at, key]);
        }
    };
    walk(document, []);
    return found;
};

/** The workflow and composite action files, relative to `root`. */
const workflowFiles = (root: string): string[] => {
    const files: string[] = [];
    for (const dir of ['.github/workflows', '.github/common']) {
        const absolute = path.join(root, dir);
        if (!fs.existsSync(absolute)) continue;
        for (const file of fs.readdirSync(absolute, { recursive: true, encoding: 'utf8' })) {
            if (/\.ya?ml$/.test(file)) files.push(path.posix.join(dir, file.split(path.sep).join('/')));
        }
    }
    return files.sort();
};

if (import.meta.main) {
    const root = path.resolve(import.meta.dirname, '..');
    const files = workflowFiles(root);
    const problems = files.flatMap((file) =>
        unboundedEnv(parse(fs.readFileSync(path.join(root, file), 'utf8'))).map(
            ({ at, value }) => `${file}: ${at} is ${value.trim()}`
        )
    );
    if (problems.length > 0) {
        console.error(
            [
                'These env entries can outgrow the 128 KiB Linux allows one environment string, and the step',
                'then never starts. Write the value into the step script through a quoted heredoc instead',
                '(see scripts/check-workflow-env.mts):',
                ...problems.map((problem) => `  ${problem}`)
            ].join('\n')
        );
        process.exit(1);
    }
    console.log(`No env entry holds a whole context or a file list (${files.length} files checked).`);
}
