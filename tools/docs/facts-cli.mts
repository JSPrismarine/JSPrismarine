/**
 * Writes the current docs facts into the Markdown that marks them, or checks that every marker names a
 * known fact. See `facts.mts` for the marker format.
 *
 *     node --import tsx facts-cli.mts --write   # refresh the values in the source
 *     node --import tsx facts-cli.mts --check   # fail on unknown markers, report stale values
 *
 * A stale value is reported, not failed: the docs build fills in the current value anyway, and the
 * Regenerate workflow (`.github/workflows/regenerate.yml`) writes it into the Markdown on master, so
 * a code change never has to wait for a docs edit. The workflow preloads `record-inputs.mts`, which
 * writes `facts-inputs.json`: every file the facts read, which it compares a diff with to decide
 * whether the facts need writing.
 */

import { globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { addonNames, applyFacts, loadFacts } from './facts.mts';
import { repoRoot } from './project.mts';
import { rootPages } from './sections.mts';

const write = process.argv.includes('--write');

/** Package and addon pages outside the docs tree that quote values the code owns. */
const packagePages = [
    'addons/README.md',
    'packages/addon-tools/README.md',
    'packages/bedrock-data/README.md',
    'packages/block-behaviors/README.md',
    'packages/blocks/README.md',
    'packages/commands/README.md',
    'packages/leveldb/README.md',
    'packages/native-worldgen/README.md',
    'packages/parity/README.md',
    'packages/prismarine/src/content/README.md',
    'packages/script-host/README.md',
    'packages/worldgen/README.md',
    'tools/client-e2e/README.md'
];

/**
 * Every Markdown file a fact marker may sit in: the docs tree, the root README, the root pages, the
 * package pages above, and the addons' pages.
 */
function markdownFiles() {
    // A glob rather than a filtered listing, so the recorded inputs (`record-inputs.mts`) name only
    // the Markdown files and another file added under docs/ does not run the Regenerate workflow.
    const docs = globSync('docs/**/*.md', { cwd: repoRoot });
    const addons = addonNames().map((name) => path.join('addons', name, 'README.md'));
    return [
        'README.md',
        ...rootPages.map(({ source }) => source),
        ...packagePages,
        'addons/README.md',
        ...addons,
        ...docs
    ];
}

const { values: facts, missing } = await loadFacts();
if (missing.length) {
    console.log(`Not on disk, so their facts keep the Markdown's values: ${missing.join('; ')}.`);
    console.log('`pnpm --filter @jsprismarine/docs run docs:sources` fetches them.');
}
let unknown = 0;
let stale = 0;
const used = new Set<string>();
for (const file of markdownFiles()) {
    const absolute = path.join(repoRoot, file);
    const source = readFileSync(absolute, 'utf8');
    for (const [, name] of source.matchAll(/<!-- fact:([\w.-]+) -->/g)) used.add(name);
    const result = applyFacts(source, facts, { keepMarkers: true });
    for (const name of result.unknown) console.error(`${file}: unknown fact "${name}"`);
    unknown += result.unknown.length;
    stale += result.stale.length;
    if (write && result.text !== source) {
        writeFileSync(absolute, result.text);
        console.log(`${file}: updated ${result.stale.map(({ name }) => name).join(', ')}`);
    } else {
        for (const { name, was, now } of result.stale)
            console.log(`${file}: ${name} is ${now}, the source says ${was}`);
    }
}

// Every error domain, and every module of a split one, needs a page in the reference, since each of
// its errors links there. `errors.page.prismarine.world` is the page `prismarine/world.md`.
const pageless = [...facts.keys()].filter((name) => name.startsWith('errors.page.') && !used.has(name));
for (const name of pageless) {
    const page = name.slice('errors.page.'.length).replaceAll('.', '/');
    console.error(
        `docs/errors/${page}.md is missing: its errors link there. Copy another page of the reference and mark it with ${name}.`
    );
}
if (pageless.length) process.exitCode = 1;

if (!write && stale) console.log(`${stale} stale value(s); run \`pnpm run docs:facts\` to refresh them.`);
if (unknown) {
    console.error(`${unknown} marker(s) name no fact. The facts are listed in tools/docs/facts.mts.`);
    process.exit(1);
}
