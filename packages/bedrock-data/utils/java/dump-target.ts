/**
 * Writes `packages/packs/src/defaultJavaDataTarget.ts` from the default Java release's generated
 * `version.json`; `javaTarget.ts` says why the loader's default is generated.
 *
 * ```sh
 * pnpm --filter @jsprismarine/bedrock-data run dump:java-target
 * ```
 *
 * Run `datagen:java` for the default release first. `--java` may name only the default, since the
 * module is the default's target; `java:regenerate` passes it for every release and skips this
 * script for a release that is not the default.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { readGeneratedJavaVersion } from '../../src/sources.ts';
import { loadJavaServerData, parseJavaArgument } from '../fetch/manifest.ts';
import { JAVA_TARGET_MODULE, javaTargetSource } from './javaTarget.ts';
import { packageDir, worldgenCachePaths } from './worldgen-cache.ts';

const { defaultVersion } = await loadJavaServerData(join(packageDir, 'sources.json'));
const asked = parseJavaArgument(process.argv);
if (asked !== undefined && asked !== defaultVersion) {
    throw new Error(
        `dump:java-target writes the default release's target; ${asked} is not the default ${defaultVersion}`
    );
}

const { datapack } = worldgenCachePaths(defaultVersion);
const version = readGeneratedJavaVersion(datapack);
if (version === undefined) {
    throw new Error(
        `${datapack}/version.json is missing; run pnpm --filter @jsprismarine/bedrock-data run datagen:java first`
    );
}
writeFileSync(JAVA_TARGET_MODULE, javaTargetSource(version));
console.log(`wrote ${JAVA_TARGET_MODULE} for Java ${version.release}`);
