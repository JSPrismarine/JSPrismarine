/**
 * Writes `packages/java-packs/src/generated/vanillaBlockstates.json` and `vanillaBlockstates.ts`:
 * the vanilla `blockstates/` file of each block custom block states borrow on Java, read from the
 * pinned Java client jar. A converted pack's override of the file keeps these variants for the
 * real blocks.
 *
 * Run on a Java version bump: `pnpm --filter @jsprismarine/bedrock-data run dump:java-blockstates
 * [--java <release>]`. It downloads the client jar `sources.json` pins, about 40 MB.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { BORROWED_BLOCKS } from '../../../java-packs/src/borrowedBlocks.ts';
import { readZip } from '../../../packs/src/zip.ts';
import { fetchSource } from '../fetch/fetch.ts';
import { javaClientDescriptor, loadJavaServerData, parseJavaArgument } from '../fetch/manifest.ts';
import { cacheRoot, packageDir } from '../java/worldgen-cache.ts';
import { blockstatesModuleSource, blockstatesTableSource } from './source.ts';

const client = javaClientDescriptor(
    await loadJavaServerData(join(packageDir, 'sources.json')),
    parseJavaArgument(process.argv)
);
const fetched = await fetchSource(client, { cacheRoot });
const jarPath = fetched.fromOverride ? fetched.contentPath : join(fetched.contentPath, client.fileName);

const wanted = new Map(
    BORROWED_BLOCKS.map(({ block }) => [`assets/minecraft/blockstates/${block.slice('minecraft:'.length)}.json`, block])
);
const blockstates = new Map<string, unknown>();
for (const [name, bytes] of readZip(readFileSync(jarPath), { budget: { remaining: 4 * 1024 ** 3 } })) {
    const block = wanted.get(name);
    if (block !== undefined) blockstates.set(block, JSON.parse(new TextDecoder().decode(bytes)));
}
const missing = [...wanted.values()].filter((block) => !blockstates.has(block));
if (missing.length > 0)
    throw new Error(`The ${client.version} client jar has no blockstates for ${missing.join(', ')}`);

const outDir = resolve(packageDir, '../java-packs/src/generated');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'vanillaBlockstates.json'), blockstatesTableSource(blockstates));
writeFileSync(join(outDir, 'vanillaBlockstates.ts'), blockstatesModuleSource(client.version));
const formatted = spawnSync(
    'pnpm',
    ['exec', 'prettier', '--write', join(outDir, 'vanillaBlockstates.json'), join(outDir, 'vanillaBlockstates.ts')],
    { stdio: 'inherit' }
);
if (formatted.error !== undefined || formatted.status !== 0) {
    console.error(
        `Wrote ${outDir}/vanillaBlockstates.json and .ts, but Prettier did not format them: ${String(formatted.error ?? `exit ${formatted.status}`)}`
    );
    process.exit(1);
}
console.log(`Wrote the ${client.version} blockstates of ${[...blockstates.keys()].join(', ')}.`);
