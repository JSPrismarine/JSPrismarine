import type { WorldActions } from './world';

/**
 * Draws an integer in `[0, bound)` with the host's bounded source when it has one, as Java's
 * `RandomSource.nextInt` would, and from {@link WorldActions.random} otherwise.
 */
export const randomInt = (world: WorldActions, bound: number): number =>
    world.randomInt?.(bound) ?? Math.floor(world.random() * bound);
