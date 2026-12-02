import { f32 } from '../math';

/** Java's `Mth.randomBetween`: a single-precision draw in `[min, maxExclusive)`. */
export const randomBetween = (nextFloat: number, min: number, maxExclusive: number): number =>
    f32(f32(nextFloat * f32(maxExclusive - min)) + min);
