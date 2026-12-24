/**
 * Java's `Mth.sin` and `Mth.cos`, for each Java release the server can run.
 *
 * Java reads both from a 65536-entry single-precision sine table, not `Math.sin`. The table's
 * values differ from `Math.sin` in the last bits, which is enough to move a carved tunnel by a
 * block over a hundred steps, turn a dragon's flight, or settle a look exactly between two compass
 * directions the other way. Every copy of Java code that calls them reads them here, through
 * {@link mthTrig}, so a server running a newer release gets that release's lookup.
 *
 * @javaSee Mth.sin
 * @javaSee Mth.cos
 */
import { readsSince } from '@jsprismarine/packs/javaDataTarget';

const SIN_STEPS = 65536;
const STEPS_PER_RADIAN = 10430.378350470453;
const COS_OFFSET = 16384;

/**
 * 26.4 changed `Mth.sin` and `Mth.cos`. They round the scaled angle to the nearest table entry
 * where 26.3 truncated it, read a negative angle as the mirror of its positive one, and the table
 * holds exactly 0, 1, 0 and -1 at the four quarter turns. First measured in 26.4 Snapshot 10, data
 * version 5130.
 */
export const SINCE_ROUNDED_MTH_TRIG = 5130;

/**
 * Java's `(int) ((long) value & 65535L)`: the value truncated toward zero, saturating as a `long`
 * does, then its low 16 bits. A `NaN` truncates to 0. `&` truncates the same way and keeps the low
 * 32 bits of any value a `long` holds.
 */
const tableIndex = (value: number): number => {
    if (value >= 2 ** 63) return SIN_STEPS - 1;
    if (value <= -(2 ** 63)) return 0;
    return value & (SIN_STEPS - 1);
};

/**
 * Java's `Mth.sin` and `Mth.cos` for one release.
 *
 * @javaSee Mth.sin
 * @javaSee Mth.cos
 */
export class MthTrig {
    /** Java's sine table, built on first use because most callers never need it. */
    private entries: Float32Array | undefined;

    /** @internal Read one of the releases' two from {@link mthTrig}. */
    public constructor(
        /** Whether this is 26.4's lookup, which {@link SINCE_ROUNDED_MTH_TRIG} describes. */
        public readonly rounds: boolean
    ) {}

    /** The table {@link sin} and {@link cos} read, for native code that does the same lookups. Do not write to it. */
    public get table(): Float32Array {
        return this.entries ?? this.build();
    }

    /**
     * Java's `Mth.sin`: a table lookup, not `Math.sin`.
     *
     * @javaSee Mth.sin
     */
    public sin(radians: number): number {
        const table = this.entries ?? this.build();
        if (!this.rounds) return table[tableIndex(radians * STEPS_PER_RADIAN)]!;
        return radians >= 0
            ? table[tableIndex(radians * STEPS_PER_RADIAN + 0.5)]!
            : -table[tableIndex(-radians * STEPS_PER_RADIAN + 0.5)]!;
    }

    /**
     * Java's `Mth.cos`: the same table read a quarter turn along.
     *
     * @javaSee Mth.cos
     */
    public cos(radians: number): number {
        const table = this.entries ?? this.build();
        return this.rounds
            ? table[tableIndex(Math.abs(radians) * STEPS_PER_RADIAN + COS_OFFSET + 0.5)]!
            : table[tableIndex(radians * STEPS_PER_RADIAN + COS_OFFSET)]!;
    }

    private build(): Float32Array {
        const table = new Float32Array(SIN_STEPS);
        for (let index = 0; index < SIN_STEPS; index++) table[index] = Math.sin(index / STEPS_PER_RADIAN);
        if (this.rounds) {
            table[0] = 0;
            table[COS_OFFSET] = 1;
            table[COS_OFFSET * 2] = 0;
            table[COS_OFFSET * 3] = -1;
        }
        this.entries = table;
        return table;
    }
}

/**
 * 26.3's `Mth.sin` and `Mth.cos`, which truncate the scaled angle.
 *
 * @javaSee Mth.sin
 * @javaSee Mth.cos
 */
export const TRUNCATING_MTH_TRIG = new MthTrig(false);

/**
 * 26.4's `Mth.sin` and `Mth.cos`, which round the scaled angle and fold a negative angle onto its
 * positive mirror: sine negates, cosine does not.
 *
 * @javaSee Mth.sin
 * @javaSee Mth.cos
 */
export const ROUNDING_MTH_TRIG = new MthTrig(true);

/**
 * Java's `Mth.sin` and `Mth.cos` as the target release computes them.
 *
 * @javaSource Mth.sin
 * @javaSource Mth.cos
 * @javaVerified vectors
 * @param dataVersion - The target release's data version, from its `JavaDataTarget`, or
 *   undefined for the oldest release the server reads.
 */
export const mthTrig = (dataVersion: number | undefined): MthTrig =>
    readsSince(dataVersion, SINCE_ROUNDED_MTH_TRIG) ? ROUNDING_MTH_TRIG : TRUNCATING_MTH_TRIG;
