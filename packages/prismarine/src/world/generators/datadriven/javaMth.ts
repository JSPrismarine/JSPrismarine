/**
 * Java's two inclusive random draws from `Mth`, which the structure builders share.
 *
 * They are not the same method. `Mth.nextInt` takes no draw when the range holds one value or
 * none, and `Mth.randomBetweenInclusive` always draws, so a builder has to use the one its Java
 * class calls or its stream falls out of step.
 */
import type { RandomSource } from '@jsprismarine/structures';

/**
 * Java's `Mth.nextInt(random, min, max)`: inclusive at both ends, and no draw unless `min` is
 * below `max`.
 *
 * @javaSource Mth.nextInt(Lnet/minecraft/util/RandomSource;II)I
 */
export const mthNextInt = (random: RandomSource, min: number, max: number): number =>
    min >= max ? min : random.nextInt(max - min + 1) + min;

/**
 * Java's `Mth.randomBetweenInclusive`, the same draw as `RandomSource.nextIntBetweenInclusive`:
 * always one draw, inclusive at both ends.
 *
 * @javaSource Mth.randomBetweenInclusive
 */
export const mthRandomBetweenInclusive = (random: RandomSource, min: number, max: number): number =>
    random.nextInt(max - min + 1) + min;
