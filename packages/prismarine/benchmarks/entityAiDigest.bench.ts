/**
 * Times the entity AI digest scenarios and prints each one's digest.
 *
 * The benchmark beside this one says how fast the runtime is. The digest says whether it still
 * does the same thing; `entityAiDigest.test.ts` pins each scenario's digest, so CI fails when a
 * change alters mob behavior. The brain-mix scene runs every brain mob twice while its behaviors
 * and memories change.
 *
 * Run: node packages/prismarine/benchmarks/run.mjs \
 *        packages/prismarine/benchmarks/entityAiDigest.bench.ts [scenario names...] [--verify-replay]
 *
 * `--verify-replay` runs each selected in-process scenario a second time and
 * compares every tick's entity state and recorded effects. This checks the
 * existing synthetic runtime workload; it does not capture live server packets.
 */
import { digestOf, SCENARIOS } from './entityAiDigest';
import { firstDivergentTick } from './entityAiReplay';

const args = process.argv.slice(2);
const verifyReplay = args.includes('--verify-replay');
const only = args.filter((argument) => argument !== '--verify-replay');
const selected = SCENARIOS.filter((entry) => only.length === 0 || only.includes(entry.name));

for (const scenario of selected) {
    const started = performance.now();
    const original = digestOf(scenario, undefined);
    let replaySummary = '';

    if (verifyReplay) {
        const replay = digestOf(scenario, undefined);
        const divergentTick = firstDivergentTick(original.tickDigests, replay.tickDigests);

        if (divergentTick !== undefined) {
            throw new Error(`${scenario.name} replay diverged at tick ${divergentTick}`);
        }
        if (original.outputDigest !== replay.outputDigest) {
            throw new Error(`${scenario.name} replay changed the final output digest without a tick divergence`);
        }
        replaySummary = `  replay matched ${original.tickDigests.length} tick digests`;
    }

    console.log(
        `${scenario.name.padEnd(10)} ${original.outputDigest}  ${((performance.now() - started) / 1000).toFixed(1)}s${replaySummary}`
    );
}
