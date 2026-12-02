/**
 * Runs `vitest run --since-last-run` for `pnpm run test:changed`, with the real-data suites on
 * when the local cache can feed them.
 *
 * Each real-data suite skips when its variable is unset, so a change that breaks one passed
 * locally and failed only in CI's real-data shards, as the boat variant did in the entity replica
 * suite. With every path `real-data-env.mts` resolves in the cache, this sets the same variables
 * CI does; `--since-last-run` still reruns only the files the change reaches. With the cache
 * incomplete it says which suites stay off and runs without them.
 */
import { spawnSync } from 'node:child_process';

import { missingRealDataPaths, realDataAssignments } from './real-data-env.mts';

const missing = missingRealDataPaths();
const realData =
    missing.length === 0
        ? Object.fromEntries(
              realDataAssignments().map((assignment) => {
                  const at = assignment.indexOf('=');
                  return [assignment.slice(0, at), assignment.slice(at + 1)];
              })
          )
        : {};
if (missing.length > 0) {
    console.warn(
        `The real-data suites stay off: the cache lacks ${missing.map(({ name }) => name).join(', ')}. ` +
            'CI runs them; `node scripts/real-data-env.mts` names the scripts that fill the cache.'
    );
}

const result = spawnSync('pnpm', ['exec', 'vitest', 'run', '--since-last-run', ...process.argv.slice(2)], {
    stdio: 'inherit',
    // The caller's own settings win, so a variable set by hand still decides.
    env: { ...realData, ...process.env, JSP_SKIP_INTEGRATION: '1' }
});
process.exit(result.status ?? 1);
