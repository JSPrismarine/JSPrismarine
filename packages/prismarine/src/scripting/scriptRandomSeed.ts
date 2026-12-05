/**
 * Where the scripts' `Math.random` starts, as `script-random-seed` sets it.
 *
 * Unset, each load draws a new seed from the server's source of chance, so the numbers differ
 * from one start or `/reload` to the next. The server's source is part of a replay's random state
 * ([ADR 0006](../../../../docs/adr/0006-replay-determinism-contract.md)), so a replay still draws
 * the same seed and the scripts the same numbers. A fixed seed makes every load draw the same
 * numbers, as a test or a server that must repeat itself wants.
 */
import type { Random } from '../utils/Random';
import { SeedGenerator, worldSeedOf } from '../utils/Seed';

/** The `script-random-seed` value that seeds each level's scripts from that level's own seed. */
export const WORLD_SCRIPT_RANDOM_SEED = 'world';

/**
 * The seed source `script-random-seed` names for one level's scripts.
 * @param setting - The config value: unset, `"world"`, or a seed read as a world seed is, a
 *   number or text that Java's rule turns into one.
 * @param worldSeed - The level's seed, for `"world"`.
 * @param random - The server's source of chance, which an unset value draws each load's seed from.
 * @returns What draws the seed each time the scripts load.
 */
export const scriptRandomSeed = (
    setting: string | number | undefined,
    worldSeed: bigint,
    random: Random
): (() => bigint) => {
    if (setting === undefined) return () => SeedGenerator(random);
    if (setting === WORLD_SCRIPT_RANDOM_SEED) return () => worldSeed;
    const fixed = worldSeedOf(setting);
    return () => fixed;
};
