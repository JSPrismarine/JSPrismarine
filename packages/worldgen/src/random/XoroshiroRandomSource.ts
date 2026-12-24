import { f32 } from '../math';
import { MarsagliaPolarGaussian } from './MarsagliaPolarGaussian';
import type { PositionalRandomFactory, RandomSource, XoroshiroRandomSourceState } from './RandomSource';
import type { Seed128bit } from './randomSupport';
import { mulLow64 } from './longLanes';
import {
    asLong,
    GOLDEN_RATIO_64,
    seedFromHashOf,
    SILVER_RATIO_64,
    STAFFORD_13_MULTIPLIERS,
    upgradeSeedTo128bit,
    xorSeed
} from './randomSupport';
import { WorldgenErrors } from '@jsprismarine/errors/worldgen';

const MASK_64 = 0xffffffffffffffffn;
const FLOAT_UNIT = f32(5.9604645e-8);
const DOUBLE_UNIT = f32(1.110223e-16);

const rotateLeft = (value: bigint, shift: bigint): bigint => {
    const unsigned = BigInt.asUintN(64, value);
    return asLong(((unsigned << shift) & MASK_64) | (unsigned >> (64n - shift)));
};

/**
 * The Xoroshiro128++ generator, the algorithm Java Edition selects when a noise settings file
 * says `legacy_random_source: false`. All overworld terrain since 1.18 comes from it.
 *
 * This is the reference implementation over `BigInt`, exact and slow. {@link
 * XoroshiroRandomSource} runs the same recurrence over 32-bit lanes for speed, and the random
 * test suite holds the two to bit equality over millions of draws.
 */
export class Xoroshiro128PlusPlus {
    private seedLo: bigint;
    private seedHi: bigint;

    public constructor(seedLo: bigint, seedHi: bigint) {
        // An all-zero state is a fixed point of the recurrence, so Java substitutes a constant.
        // `fromLanes` starts from that constant and replaces it when its lanes are not all zero.
        if (constructingFromLanes || (asLong(seedLo) | asLong(seedHi)) === 0n) {
            this.seedLo = GOLDEN_RATIO_64;
            this.seedHi = SILVER_RATIO_64;
        } else {
            this.seedLo = asLong(seedLo);
            this.seedHi = asLong(seedHi);
        }
    }

    /** Advances the state and returns the next 64-bit output. */
    public nextLong(): bigint {
        const s0 = this.seedLo;
        let s1 = this.seedHi;
        const result = asLong(rotateLeft(asLong(s0 + s1), 17n) + s0);
        s1 = asLong(s1 ^ s0);
        this.seedLo = asLong(rotateLeft(s0, 49n) ^ s1 ^ ((s1 << 21n) & MASK_64));
        this.seedHi = rotateLeft(s1, 28n);
        return result;
    }
}

/*
 * 64-bit lane arithmetic: a Java `long` as two 32-bit halves. Every intermediate value stays an
 * exact integer below 2^53, so the results equal the BigInt forms bit for bit while avoiding
 * BigInt's per-operation allocations.
 */

const laneHiOf = (value: bigint): number => Number((BigInt.asUintN(64, value) >> 32n) & 0xffffffffn);
const laneLoOf = (value: bigint): number => Number(BigInt.asUintN(64, value) & 0xffffffffn);

const GOLDEN_HI = laneHiOf(GOLDEN_RATIO_64);
const GOLDEN_LO = laneLoOf(GOLDEN_RATIO_64);
const SILVER_HI = laneHiOf(SILVER_RATIO_64);
const SILVER_LO = laneLoOf(SILVER_RATIO_64);

/* The pair-returning helpers below leave their result here; JavaScript is single-threaded. */
let tmpHi = 0;
let tmpLo = 0;
const mulScratch = { hi: 0, lo: 0 };

/** Splits a `long` into its lanes without allocating the halves as BigInts. */
const laneScratch = new DataView(new ArrayBuffer(8));

/** Reuses the shared product helper and mirrors its result in the lane scratch used below. */
const mulLow64ToTemp = (aHi: number, aLo: number, bHi: number, bLo: number): void => {
    mulLow64(aHi, aLo, bHi, bLo, mulScratch);
    tmpHi = mulScratch.hi;
    tmpLo = mulScratch.lo;
};

/**
 * Leaves Java's `Mth.getSeed` position hash in `tmpHi`/`tmpLo`.
 *
 * This is `positionalSeed` from `randomSupport` computed over lanes; the random test suite
 * holds the two to equality. The `x * 3129871` term overflows as a 32-bit `int` before it
 * widens, which is why it goes through `Math.imul`.
 */
const positionalSeedLanes = (x: number, y: number, z: number): void => {
    const xTerm = Math.imul(x | 0, 3129871);
    const zInt = z | 0;
    mulLow64ToTemp((zInt >> 31) >>> 0, zInt >>> 0, 0, 116129781);
    const yInt = y | 0;
    const hi = ((xTerm >> 31) ^ tmpHi ^ (yInt >> 31)) >>> 0;
    const lo = (xTerm ^ tmpLo ^ yInt) >>> 0;
    // seed = seed * seed * 42317861 + seed * 11
    mulLow64ToTemp(hi, lo, hi, lo);
    mulLow64ToTemp(tmpHi, tmpLo, 0, 42317861);
    const productHi = tmpHi;
    const productLo = tmpLo;
    mulLow64ToTemp(hi, lo, 0, 11);
    const sumLo = productLo + tmpLo;
    const sumHi = productHi + tmpHi + (sumLo > 0xffffffff ? 1 : 0);
    // seed >> 16, an arithmetic shift
    const high = sumHi >>> 0;
    tmpHi = ((high | 0) >> 16) >>> 0;
    tmpLo = (((sumLo >>> 0) >>> 16) | (high << 16)) >>> 0;
};

const STAFFORD_FIRST_HI = laneHiOf(STAFFORD_13_MULTIPLIERS[0]);
const STAFFORD_FIRST_LO = laneLoOf(STAFFORD_13_MULTIPLIERS[0]);
const STAFFORD_SECOND_HI = laneHiOf(STAFFORD_13_MULTIPLIERS[1]);
const STAFFORD_SECOND_LO = laneLoOf(STAFFORD_13_MULTIPLIERS[1]);

/** Leaves `mixStafford13` from `randomSupport`, computed over lanes, in `mulScratch`. */
const mixStafford13Lanes = (hi: number, lo: number): void => {
    mulLow64(
        (hi ^ (hi >>> 30)) >>> 0,
        (lo ^ ((lo >>> 30) | (hi << 2))) >>> 0,
        STAFFORD_FIRST_HI,
        STAFFORD_FIRST_LO,
        mulScratch
    );
    const firstHi = mulScratch.hi;
    const firstLo = mulScratch.lo;
    mulLow64(
        (firstHi ^ (firstHi >>> 27)) >>> 0,
        (firstLo ^ ((firstLo >>> 27) | (firstHi << 5))) >>> 0,
        STAFFORD_SECOND_HI,
        STAFFORD_SECOND_LO,
        mulScratch
    );
    const secondHi = mulScratch.hi;
    const secondLo = mulScratch.lo;
    mulScratch.hi = secondHi ^ (secondHi >>> 31);
    mulScratch.lo = secondLo ^ ((secondLo >>> 31) | (secondHi << 1));
};

/**
 * Set while {@link XoroshiroRandomSource.fromLanes} constructs a source whose lanes it writes
 * itself, so the constructor skips the BigInt reads of its seed arguments.
 */
let constructingFromLanes = false;

/**
 * A {@link RandomSource} running Xoroshiro128++ over 32-bit lanes.
 *
 * Bit-for-bit equal to {@link Xoroshiro128PlusPlus}, which stays the slow reference this is
 * tested against; the lanes avoid a BigInt allocation per operation, which matters because the
 * aquifer and the ore vein rule build one of these per visited cell.
 */
export class XoroshiroRandomSource implements RandomSource {
    // The state's two halves and the last output, each word a signed 32-bit integer: arithmetic
    // on those stays in integer registers, where an unsigned word past 2^31 would be a double.
    private loHi: number;
    private loLo: number;
    private hiHi: number;
    private hiLo: number;
    private outHi = 0;
    private outLo = 0;
    private gaussianSource: MarsagliaPolarGaussian | undefined;

    /** Builds a source from a 128-bit state, which `fork` and the positional factory produce. */
    public static fromState(state: Seed128bit): XoroshiroRandomSource {
        return new XoroshiroRandomSource(state.seedLo, state.seedHi);
    }

    /** Builds a source from a world seed, spreading it to 128 bits the way Java does. */
    public static fromSeed(seed: bigint): XoroshiroRandomSource {
        return XoroshiroRandomSource.fromState(upgradeSeedTo128bit(seed));
    }

    /** Builds a source from a 128-bit state given as four unsigned 32-bit lanes. */
    public static fromLanes(loHi: number, loLo: number, hiHi: number, hiLo: number): XoroshiroRandomSource {
        // Every positional draw builds one of these, and the BigInt seed checks in the constructor
        // cost more than the draw itself.
        constructingFromLanes = true;
        let source: XoroshiroRandomSource;
        try {
            source = new XoroshiroRandomSource(0n, 0n);
        } finally {
            constructingFromLanes = false;
        }
        if ((loHi | loLo | hiHi | hiLo) === 0) return source;
        source.loHi = loHi | 0;
        source.loLo = loLo | 0;
        source.hiHi = hiHi | 0;
        source.hiLo = hiLo | 0;
        return source;
    }

    public constructor(seedLo: bigint, seedHi: bigint) {
        // An all-zero state is a fixed point of the recurrence, so Java substitutes a constant.
        // `fromLanes` starts from that constant and replaces it when its lanes are not all zero.
        if (constructingFromLanes || (asLong(seedLo) | asLong(seedHi)) === 0n) {
            this.loHi = GOLDEN_HI | 0;
            this.loLo = GOLDEN_LO | 0;
            this.hiHi = SILVER_HI | 0;
            this.hiLo = SILVER_LO | 0;
        } else {
            this.loHi = laneHiOf(seedLo) | 0;
            this.loLo = laneLoOf(seedLo) | 0;
            this.hiHi = laneHiOf(seedHi) | 0;
            this.hiLo = laneLoOf(seedHi) | 0;
        }
    }

    /**
     * Restarts the stream from a world seed, leaving this source as {@link fromSeed} builds one.
     *
     * @javaSource XoroshiroRandomSource.setSeed
     */
    public setSeed(seed: bigint): void {
        laneScratch.setBigInt64(0, asLong(seed));
        const unmixedHi = (laneScratch.getInt32(0) ^ SILVER_HI) >>> 0;
        const unmixedLo = (laneScratch.getInt32(4) ^ SILVER_LO) >>> 0;
        mixStafford13Lanes(unmixedHi, unmixedLo);
        this.loHi = mulScratch.hi | 0;
        this.loLo = mulScratch.lo | 0;
        const sumLo = unmixedLo + GOLDEN_LO;
        mixStafford13Lanes((unmixedHi + GOLDEN_HI + (sumLo > 0xffffffff ? 1 : 0)) >>> 0, sumLo >>> 0);
        this.hiHi = mulScratch.hi | 0;
        this.hiLo = mulScratch.lo | 0;
        if ((this.loHi | this.loLo | this.hiHi | this.hiLo) === 0) {
            this.loHi = GOLDEN_HI | 0;
            this.loLo = GOLDEN_LO | 0;
            this.hiHi = SILVER_HI | 0;
            this.hiLo = SILVER_LO | 0;
        }
        this.gaussianSource?.reset();
    }

    /** Returns the four unsigned state lanes and cached Gaussian value for replay. */
    public saveState(): XoroshiroRandomSourceState {
        return {
            version: 1,
            algorithm: 'xoroshiro128++',
            lanes: [this.loHi >>> 0, this.loLo >>> 0, this.hiHi >>> 0, this.hiLo >>> 0],
            gaussian: this.gaussianSource?.saveState() ?? {
                version: 1,
                hasCachedGaussian: false,
                cachedGaussian: 0
            }
        };
    }

    /** Restores this source from a JSON-parsed state, rejecting invalid lanes and fixed points. */
    public restoreState(state: unknown): void {
        if (
            typeof state !== 'object' ||
            state === null ||
            !('version' in state) ||
            !('algorithm' in state) ||
            !('lanes' in state) ||
            !('gaussian' in state) ||
            state.version !== 1 ||
            state.algorithm !== 'xoroshiro128++' ||
            !Array.isArray(state.lanes) ||
            state.lanes.length !== 4 ||
            !state.lanes.every(
                (lane) => typeof lane === 'number' && Number.isInteger(lane) && lane >= 0 && lane <= 0xffffffff
            ) ||
            state.lanes.every((lane) => lane === 0)
        ) {
            throw new WorldgenErrors.InvalidXoroshiroRandomSourceState();
        }

        const gaussian = new MarsagliaPolarGaussian(this);
        gaussian.restoreState(state.gaussian);
        this.loHi = state.lanes[0] | 0;
        this.loLo = state.lanes[1] | 0;
        this.hiHi = state.lanes[2] | 0;
        this.hiLo = state.lanes[3] | 0;
        this.gaussianSource ??= new MarsagliaPolarGaussian(this);
        this.gaussianSource.restoreState(gaussian.saveState());
    }

    /** @inheritDoc */
    public nextLong(): bigint {
        this.advance();
        laneScratch.setInt32(0, this.outHi);
        laneScratch.setInt32(4, this.outLo);
        return laneScratch.getBigInt64(0);
    }

    /**
     * Returns the high 32 bits of the next output as a signed integer, which is {@link nextBits}
     * of 32. A stream that derives its draws from the high bits shifts this down itself.
     */
    public nextHigh(): number {
        this.advance();
        return this.outHi;
    }

    /** Returns the high `bits` from the next output without constructing a 64-bit bigint. */
    public nextBits(bits: number): number {
        if (!Number.isInteger(bits) || bits < 0 || bits > 32) {
            throw new WorldgenErrors.InvalidBitCount({ bits });
        }
        this.advance();
        if (bits === 0) return 0;
        const value = this.outHi >>> (32 - bits);
        return bits === 32 ? value | 0 : value;
    }

    /** @inheritDoc */
    public nextInt(): number {
        this.advance();
        return this.outLo;
    }

    /** @inheritDoc */
    public nextIntBounded(bound: number): number {
        if (bound <= 0) throw new WorldgenErrors.BoundMustBePositive();

        this.advance();
        let high = this.productHigh32(this.outLo >>> 0, bound);
        if (tmpLo < bound) {
            // Lemire's rejection bound: the first multiple of `bound` at or above 2^32 mod bound.
            const threshold = ((-bound >>> 0) % bound) >>> 0;
            while (tmpLo < threshold) {
                this.advance();
                high = this.productHigh32(this.outLo >>> 0, bound);
            }
        }
        return high | 0;
    }

    /** @inheritDoc */
    public nextBoolean(): boolean {
        this.advance();
        return (this.outLo & 1) !== 0;
    }

    /** @inheritDoc */
    public nextFloat(): number {
        this.advance();
        return f32(f32(this.outHi >>> 8) * FLOAT_UNIT);
    }

    /** @inheritDoc */
    public nextDouble(): number {
        this.advance();
        return ((this.outHi >>> 0) * 2097152 + (this.outLo >>> 11)) * DOUBLE_UNIT;
    }

    /** @inheritDoc */
    public nextGaussian(): number {
        this.gaussianSource ??= new MarsagliaPolarGaussian(this);
        return this.gaussianSource.nextGaussian();
    }

    /** @inheritDoc */
    public consumeCount(rounds: number): void {
        for (let i = 0; i < rounds; i++) this.advance();
    }

    /** @inheritDoc */
    public fork(): RandomSource {
        return new XoroshiroRandomSource(this.nextLong(), this.nextLong());
    }

    /** @inheritDoc */
    public forkPositional(): PositionalRandomFactory {
        return new XoroshiroPositionalRandomFactory(this.nextLong(), this.nextLong());
    }

    /**
     * Advances the state and leaves the next 64-bit output in `outHi`/`outLo`.
     *
     * A sum's carry is the top bit of `(a & b) | ((a | b) & ~sum)`, which needs no unsigned
     * comparison and so no word leaves the integers.
     */
    private advance(): void {
        const s0h = this.loHi;
        const s0l = this.loLo;
        const s1h = this.hiHi;
        const s1l = this.hiLo;
        // result = rotl(s0 + s1, 17) + s0
        const sumLo = (s0l + s1l) | 0;
        const sumHi = (s0h + s1h + (((s0l & s1l) | ((s0l | s1l) & ~sumLo)) >>> 31)) | 0;
        const rotHi = (sumHi << 17) | (sumLo >>> 15);
        const rotLo = (sumLo << 17) | (sumHi >>> 15);
        const resultLo = (rotLo + s0l) | 0;
        this.outLo = resultLo;
        this.outHi = (rotHi + s0h + (((rotLo & s0l) | ((rotLo | s0l) & ~resultLo)) >>> 31)) | 0;
        // s1 ^= s0; s0 = rotl(s0, 49) ^ s1 ^ (s1 << 21); s1 = rotl(s1, 28)
        const mixedHi = s1h ^ s0h;
        const mixedLo = s1l ^ s0l;
        this.loHi = ((s0l << 17) | (s0h >>> 15)) ^ mixedHi ^ ((mixedHi << 21) | (mixedLo >>> 11));
        this.loLo = ((s0h << 17) | (s0l >>> 15)) ^ mixedLo ^ (mixedLo << 21);
        this.hiHi = (mixedHi << 28) | (mixedLo >>> 4);
        this.hiLo = (mixedLo << 28) | (mixedHi >>> 4);
    }

    /**
     * The high 32 bits of `value * bound`, leaving the low 32 bits in `tmpLo` for the Lemire
     * rejection check. Both inputs are unsigned 32-bit, so every term stays exact.
     */
    private productHigh32(value: number, bound: number): number {
        const upper = (value >>> 16) * bound;
        const lowFull = (upper % 65536) * 65536 + (value & 0xffff) * bound;
        tmpLo = lowFull >>> 0;
        return Math.floor(upper / 65536) + Math.floor(lowFull / 4294967296);
    }
}

/** The positional factory Xoroshiro-seeded worlds use for noise instances and feature placement. */
export class XoroshiroPositionalRandomFactory implements PositionalRandomFactory {
    private readonly loHi: number;
    private readonly loLo: number;
    private readonly hiHi: number;
    private readonly hiLo: number;

    public constructor(
        private readonly seedLo: bigint,
        private readonly seedHi: bigint
    ) {
        this.loHi = laneHiOf(seedLo);
        this.loLo = laneLoOf(seedLo);
        this.hiHi = laneHiOf(seedHi);
        this.hiLo = laneLoOf(seedHi);
    }

    /**
     * The factory's seed as four unsigned 32-bit lanes: its low half's high and low words, then its
     * high half's, which a native positional random starts from.
     */
    public get seedLanes(): readonly [number, number, number, number] {
        return [this.loHi, this.loLo, this.hiHi, this.hiLo];
    }

    /** @inheritDoc */
    public at(x: number, y: number, z: number): RandomSource {
        positionalSeedLanes(x, y, z);
        return XoroshiroRandomSource.fromLanes(tmpHi ^ this.loHi, tmpLo ^ this.loLo, this.hiHi, this.hiLo);
    }

    /** @inheritDoc */
    public fromHashOf(name: string): RandomSource {
        return XoroshiroRandomSource.fromState(xorSeed(seedFromHashOf(name), this.seedLo, this.seedHi));
    }

    /** @inheritDoc */
    public fromSeed(seed: bigint): RandomSource {
        return new XoroshiroRandomSource(asLong(seed ^ this.seedLo), asLong(seed ^ this.seedHi));
    }
}
