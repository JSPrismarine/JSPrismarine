import { f32 } from '../math';
import { MarsagliaPolarGaussian } from './MarsagliaPolarGaussian';
import type { LegacyRandomSourceState, PositionalRandomFactory, RandomSource } from './RandomSource';
import { asLong, javaStringHashCode, positionalSeed } from './randomSupport';
import { WorldgenErrors } from '@jsprismarine/errors/worldgen';

/** The generator's 35-bit multiplier, and the parts of it each half of the state is multiplied by. */
const MULTIPLIER = 25214903917n;
const MULTIPLIER_WORD = Number(BigInt.asIntN(32, MULTIPLIER));
const MULTIPLIER_HIGH = Number(MULTIPLIER >> 16n);
const MULTIPLIER_LOW = Number(MULTIPLIER & 0xffffn);
const FLOAT_UNIT = f32(5.9604645e-8);
const DOUBLE_UNIT = f32(1.110223e-16);

/**
 * Java Edition's `LegacyRandomSource`, the 48-bit linear congruential generator inherited from
 * `java.util.Random`.
 *
 * The nether, the end, the caves and floating islands presets still select it through
 * `legacy_random_source: true`, and structure placement uses it in every dimension.
 */
export class LegacyRandomSource implements RandomSource {
    // The 48-bit state as its top 32 bits, signed, and its low 16. `next` takes its bits from the
    // top word alone, and every step stays in 32-bit integers.
    private seedHigh: number;
    private seedLow: number;
    private readonly gaussianSource = new MarsagliaPolarGaussian(this);

    public constructor(seed: bigint) {
        const mixed = BigInt.asUintN(48, seed ^ MULTIPLIER);
        this.seedHigh = Number(mixed >> 16n) | 0;
        this.seedLow = Number(mixed & 0xffffn);
    }

    /** Returns the 48-bit LCG state and cached Gaussian value for replay. */
    public saveState(): LegacyRandomSourceState {
        return {
            version: 1,
            algorithm: 'legacy',
            seed: (this.seedHigh >>> 0) * 0x10000 + this.seedLow,
            gaussian: this.gaussianSource.saveState()
        };
    }

    /** Restores this source from a JSON-parsed state, rejecting unknown algorithms or versions. */
    public restoreState(state: unknown): void {
        if (
            typeof state !== 'object' ||
            state === null ||
            !('version' in state) ||
            !('algorithm' in state) ||
            !('seed' in state) ||
            !('gaussian' in state) ||
            state.version !== 1 ||
            state.algorithm !== 'legacy' ||
            typeof state.seed !== 'number' ||
            !Number.isSafeInteger(state.seed) ||
            state.seed < 0 ||
            state.seed >= 2 ** 48
        ) {
            throw new WorldgenErrors.InvalidLegacyRandomSourceState();
        }

        const gaussian = new MarsagliaPolarGaussian(this);
        gaussian.restoreState(state.gaussian);
        this.seedHigh = Math.floor(state.seed / 0x10000) | 0;
        this.seedLow = state.seed & 0xffff;
        this.gaussianSource.restoreState(gaussian.saveState());
    }

    /** Advances the state and returns the top `bits` bits, as Java's `next(int)` does. */
    public next(bits: number): number {
        const low = this.seedLow;
        const lowProduct = (Math.imul(low, MULTIPLIER_LOW) + 11) | 0;
        // What the products carry past the state's 48 bits is past these 32 bits too.
        const high =
            (Math.imul(this.seedHigh, MULTIPLIER_WORD) + Math.imul(low, MULTIPLIER_HIGH) + (lowProduct >>> 16)) | 0;
        this.seedHigh = high;
        this.seedLow = lowProduct & 0xffff;
        // Two shifts, since one by 32 for no bits at all would shift by nothing.
        return bits === 32 ? high : (high >>> 1) >>> (31 - bits);
    }

    /** @inheritDoc */
    public nextInt(): number {
        return this.next(32);
    }

    /** @inheritDoc */
    public nextIntBounded(bound: number): number {
        if (bound <= 0) throw new WorldgenErrors.BoundMustBePositive();
        if ((bound & (bound - 1)) === 0) {
            return this.next(31) >>> Math.clz32(bound);
        }

        let sample: number;
        let modulo: number;
        do {
            sample = this.next(31);
            modulo = sample % bound;
        } while (((sample - modulo + (bound - 1)) | 0) < 0);
        return modulo;
    }

    /** @inheritDoc */
    public nextLong(): bigint {
        const upper = BigInt(this.next(32));
        const lower = BigInt(this.next(32));
        return asLong((upper << 32n) + lower);
    }

    /** @inheritDoc */
    public nextBoolean(): boolean {
        return this.next(1) !== 0;
    }

    /** @inheritDoc */
    public nextFloat(): number {
        return f32(this.next(24) * FLOAT_UNIT);
    }

    /** @inheritDoc */
    public nextDouble(): number {
        const upper = this.next(26);
        const lower = this.next(27);
        // The 26+27-bit integer fits exactly in JavaScript's 53-bit significand.
        return (upper * 134217728 + lower) * DOUBLE_UNIT;
    }

    /** @inheritDoc */
    public nextGaussian(): number {
        return this.gaussianSource.nextGaussian();
    }

    /** @inheritDoc */
    public consumeCount(rounds: number): void {
        for (let i = 0; i < rounds; i++) this.next(32);
    }

    /** @inheritDoc */
    public fork(): RandomSource {
        return new LegacyRandomSource(this.nextLong());
    }

    /** @inheritDoc */
    public forkPositional(): PositionalRandomFactory {
        return new LegacyPositionalRandomFactory(this.nextLong());
    }
}

/** The positional factory legacy-seeded worlds use. */
export class LegacyPositionalRandomFactory implements PositionalRandomFactory {
    public constructor(private readonly seed: bigint) {}

    /** The factory's seed as two unsigned 32-bit lanes, high then low, which a native draw starts from. */
    public get seedLanes(): readonly [number, number] {
        const unsigned = BigInt.asUintN(64, this.seed);
        return [Number(unsigned >> 32n), Number(unsigned & 0xffffffffn)];
    }

    /** @inheritDoc */
    public at(x: number, y: number, z: number): RandomSource {
        return new LegacyRandomSource(asLong(positionalSeed(x, y, z) ^ this.seed));
    }

    /** @inheritDoc */
    public fromHashOf(name: string): RandomSource {
        return new LegacyRandomSource(asLong(BigInt(javaStringHashCode(name)) ^ this.seed));
    }

    /** @inheritDoc */
    public fromSeed(seed: bigint): RandomSource {
        return new LegacyRandomSource(seed);
    }
}
