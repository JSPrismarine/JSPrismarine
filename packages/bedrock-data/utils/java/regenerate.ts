/**
 * Regenerates every table derived from one pinned Java release, in the order each one reads the
 * one before it. This is the java-bringup skill's derived-data step as one command, which the
 * skill and the scheduled `java-track` workflow both run.
 *
 * ```sh
 * pnpm --filter @jsprismarine/bedrock-data run java:regenerate --java 26.4-pre-3
 * ```
 *
 * The release's jar has to be fetched and its datapack generated first (`fetch:sources` and
 * `datagen:java`). The Server Management Protocol catalog and the loader's default target are
 * written only for the default release, the one the server speaks. The mapping package is built
 * before the item generator, which imports the build. A failed generator stops the run with its
 * exit status.
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

import { loadJavaServerData, parseJavaArgument } from '../fetch/manifest.ts';
import { packageDir } from './worldgen-cache.ts';

/** Each generator as a workspace filter and a script, in the order they run. */
const GENERATORS: readonly (readonly [filter: string, script: string, defaultOnly?: boolean])[] = [
    ['@jsprismarine/bedrock-data', 'dump:java'],
    ['@jsprismarine/bedrock-data', 'dump:java-goals'],
    ['@jsprismarine/mapping', 'generate:tables'],
    ['@jsprismarine/mapping', 'generate:block-properties'],
    ['@jsprismarine/mapping', 'generate:block-support'],
    ['@jsprismarine/mapping', 'generate:block-states'],
    ['@jsprismarine/items', 'generate:item-types'],
    ['@jsprismarine/bedrock-data', 'dump:java-protocol'],
    ['@jsprismarine/bedrock-data', 'dump:java-textures'],
    ['@jsprismarine/bedrock-data', 'dump:java-management', true],
    ['@jsprismarine/bedrock-data', 'dump:java-target', true]
];

const pinned = await loadJavaServerData(join(packageDir, 'sources.json'));
const release = parseJavaArgument(process.argv) ?? pinned.defaultVersion;
if (pinned.versions[release] === undefined) {
    throw new Error(`sources.json pins no Java Edition release ${release}`);
}

/** Runs one command, stopping the run with its exit status when it fails. */
const run = (command: string, args: readonly string[]): void => {
    const result = spawnSync(command, args, { stdio: 'inherit' });
    if (result.status !== 0) process.exit(result.status ?? 1);
};

for (const [filter, script, defaultOnly] of GENERATORS) {
    if (defaultOnly === true && release !== pinned.defaultVersion) {
        console.log(`skip ${filter} ${script}: it is generated for the default release only`);
        continue;
    }
    // `dump:java-textures` reads the client jar, which only a release pins.
    if (script === 'dump:java-textures' && pinned.versions[release]?.client === undefined) {
        console.log(`skip ${filter} ${script}: sources.json pins no client jar for ${release}`);
        continue;
    }
    // `generate:item-types` imports the built mapping package, since Node cannot load its
    // TypeScript sources. Build it here, after the mapping tables, rather than expecting a build
    // to be left over: the scheduled job starts from a fresh checkout, which has none.
    if (script === 'generate:item-types') {
        console.log('\n> build @jsprismarine/mapping');
        run('pnpm', ['exec', 'turbo', 'run', 'build', '--filter=@jsprismarine/mapping']);
    }
    console.log(`\n> ${filter} ${script} --java ${release}`);
    run('pnpm', ['--filter', filter, 'run', script, '--java', release]);
}
