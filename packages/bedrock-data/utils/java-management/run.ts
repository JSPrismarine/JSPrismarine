/**
 * Writes `packages/management-protocol/src/mojangApi.json` and `mojangApi.ts`: the Java release's
 * Server Management Protocol document, as its data generator reports it in
 * `reports/json-rpc-api-schema.json`, and the types generated from it.
 *
 * This is a capture-time task, run on a Java version bump after `ensure:worldgen` has left the
 * reports in the cache: `pnpm --filter @jsprismarine/bedrock-data run dump:java-management
 * [--java <release>]`.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { resolveJavaRelease } from '../java/release.ts';
import { packageDir, worldgenCachePaths } from '../java/worldgen-cache.ts';
import { apiDocumentOf, mojangApiSource } from './source.ts';

const release = await resolveJavaRelease(process.argv);
const reportPath = join(worldgenCachePaths(release.version).reports, 'reports', 'json-rpc-api-schema.json');
if (!existsSync(reportPath)) {
    throw new Error(`${reportPath} is missing; run pnpm --filter @jsprismarine/bedrock-data run ensure:worldgen first`);
}

// Extracted game data: parsed, never executed.
const report: unknown = JSON.parse(readFileSync(reportPath, 'utf8'));
const api = apiDocumentOf(report);

const outDir = resolve(packageDir, '../management-protocol/src');
const jsonPath = join(outDir, 'mojangApi.json');
const modulePath = join(outDir, 'mojangApi.ts');
writeFileSync(jsonPath, `${JSON.stringify(report, null, 4)}\n`);
writeFileSync(modulePath, mojangApiSource(release.version, api));
spawnSync('pnpm', ['exec', 'prettier', '--write', jsonPath, modulePath], { stdio: 'inherit' });
console.log(
    `Wrote Java ${release.version}'s management API ${api.info.version} (${api.methods.length} entries) to ${outDir}`
);
