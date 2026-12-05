/**
 * Checks that exported declarations carry a JSDoc description.
 *
 * The repository requires JSDoc on exported functions, classes, interfaces,
 * type aliases, enums and constants, and on public methods of exported
 * classes. Biome cannot host this rule: its GritQL plugins receive
 * comment-stripped text and its JavaScript plugins expose no trivia, so this
 * check parses with the TypeScript 7 API (`tsc-ts/api`) and runs as part of
 * `pnpm lint` beside Biome.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { glob } from 'glob';

import { gateScope } from './gate-scope.mts';
import type { ClassDeclaration, Node, SourceFile, VariableStatement } from 'tsc-ts/api';
import {
    getCombinedModifierFlags,
    getJSDoc,
    getLineAndCharacterOfPosition,
    ModifierFlags,
    parseSourceFile,
    SyntaxKind,
    tokenStartOfNode
} from 'tsc-ts/api';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const SOURCES = 'packages/*/src/**/*.ts';
const EXCLUDED = [
    '**/*.test.*',
    '**/*.test-utils.*',
    '**/*.d.ts',
    '**/@types/**',
    'packages/bedrock-data/src/generated/**',
    'packages/bedrock-data/src/jsp/**',
    'packages/minecraft/src/generated/**'
];

const DECLARATIONS = new Set([
    SyntaxKind.FunctionDeclaration,
    SyntaxKind.ClassDeclaration,
    SyntaxKind.InterfaceDeclaration,
    SyntaxKind.TypeAliasDeclaration,
    SyntaxKind.EnumDeclaration,
    SyntaxKind.VariableStatement
]);

interface Finding {
    file: string;
    line: number;
    what: string;
}

const nameOf = (node: Node): string => {
    if (
        'name' in node &&
        typeof node.name === 'object' &&
        node.name !== null &&
        'text' in node.name &&
        typeof node.name.text === 'string'
    ) {
        return node.name.text;
    }
    return '(anonymous)';
};

// `Statement` is the base interface rather than a union, so comparing `kind`
// alone does not narrow and the API ships no `is*` helpers.
const isVariableStatement = (node: Node): node is VariableStatement => node.kind === SyntaxKind.VariableStatement;
const isClassDeclaration = (node: Node): node is ClassDeclaration => node.kind === SyntaxKind.ClassDeclaration;

const findingsIn = (file: string, source: SourceFile): Finding[] => {
    const findings: Finding[] = [];
    const report = (node: Node, what: string) => {
        const { line } = getLineAndCharacterOfPosition(source, tokenStartOfNode(node));
        findings.push({ file, line: line + 1, what });
    };

    for (const statement of source.statements.nodes) {
        if (!DECLARATIONS.has(statement.kind)) continue;
        if (!(getCombinedModifierFlags(statement) & ModifierFlags.Export)) continue;

        if (getJSDoc(statement).length === 0) {
            const what = isVariableStatement(statement)
                ? `exported constant \`${nameOf(statement.declarationList.declarations.nodes[0]!)}\``
                : `exported ${SyntaxKind[statement.kind]!.replace('Declaration', '').toLowerCase()} \`${nameOf(statement)}\``;
            report(statement, what);
        }

        if (!isClassDeclaration(statement)) continue;
        for (const member of statement.members.nodes) {
            if (member.kind !== SyntaxKind.MethodDeclaration) continue;
            const flags = getCombinedModifierFlags(member);
            if (flags & (ModifierFlags.Private | ModifierFlags.Protected)) continue;
            if (getJSDoc(member).length === 0) {
                report(member, `public method \`${nameOf(statement)}.${nameOf(member)}\``);
            }
        }
    }
    return findings;
};

/** Changes that can move a finding in a file that did not change: the baseline, this script and the parser's version. */
const isFullInput = (file: string): boolean =>
    ['pnpm-lock.yaml', 'scripts/jsdoc-baseline.json', 'scripts/check-jsdoc.mts'].includes(file);

const update = process.argv.includes('--update');
// The agent lint gate checks only the changed files; `--update` rewrites the baseline, so it reads every file.
const changed = update ? undefined : gateScope(repoRoot, isFullInput);
const sources = (await glob(SOURCES, { cwd: repoRoot, ignore: EXCLUDED })).sort();
const files = changed === undefined ? sources : sources.filter((file) => changed.includes(file));
const findings: Finding[] = [];
for (const file of files) {
    const source = parseSourceFile(file, readFileSync(path.join(repoRoot, file), 'utf8'), {});
    findings.push(...findingsIn(file, source));
}

// Symbols that predate this check live in the baseline and stay allowed until
// someone documents them; anything new must ship with its JSDoc. `--update`
// drops the entries of symbols documented or removed since, and never adds one.
// The Regenerate workflow runs it on master.
const baselinePath = path.join(repoRoot, 'scripts', 'jsdoc-baseline.json');
const keyOf = (finding: Finding): string => `${finding.file} ${finding.what}`;

const parsedBaseline: unknown = JSON.parse(readFileSync(baselinePath, 'utf8'));
if (!Array.isArray(parsedBaseline) || !parsedBaseline.every((entry): entry is string => typeof entry === 'string')) {
    throw new Error(`${baselinePath} must contain a JSON array of strings.`);
}
const baseline = new Set(parsedBaseline);

if (update) {
    const found = new Set(findings.map(keyOf));
    const kept = [...baseline].filter((key) => found.has(key)).sort();
    writeFileSync(baselinePath, `${JSON.stringify(kept, null, 4)}\n`);
    console.log(`Baseline updated: ${baseline.size - kept.length} entries dropped, ${kept.length} left.`);
    process.exit(0);
}

const fresh = findings.filter((finding) => !baseline.has(keyOf(finding)));

if (fresh.length > 0) {
    for (const finding of fresh) {
        console.error(`${finding.file}:${finding.line} ${finding.what} is missing its JSDoc description`);
    }
    console.error(
        `\n${fresh.length} exported declarations are missing JSDoc (${files.length} files checked, ${baseline.size} known findings baselined in scripts/jsdoc-baseline.json).`
    );
    process.exit(1);
}

// A scoped run can only tell that the entries of the files it read are gone.
const read = new Set(files);
const inScope =
    changed === undefined ? baseline : new Set([...baseline].filter((key) => read.has(key.split(' ', 1)[0] ?? '')));
const gone = inScope.size - findings.filter((finding) => baseline.has(keyOf(finding))).length;
if (gone > 0) {
    console.log(
        `${gone} baselined findings are documented now. The Regenerate workflow drops them from the baseline once this lands on master.`
    );
}
console.log(`No new exported declarations without JSDoc (${files.length} files checked).`);
