import type {
    CompileEnvironment,
    DensityBoundSampler,
    DensityFunctionCompilerOptions,
    DensitySampler,
    InterpolationCellSize
} from './density/compile';
import type { CellProgram } from './density/cellProgram';
import { DensityFunctionCompiler } from './density/compile';
import type { DensityFunctionNode } from './density/DensityFunction';
import type { PointProgramHooks } from './density/pointProgram';
import { SampleContext } from './density/SampleContext';
import { BLENDED_NOISE_SEED } from './noise/BlendedNoise';
import type { Noise } from './noise/GradientNoise';
import { nativeWorldgen, withNativeStack } from './noise/nativeNoise';
import { LegacyRandomSource } from './random/LegacyRandomSource';
import type { PositionalRandomFactory, RandomSource } from './random/RandomSource';
import { XoroshiroRandomSource } from './random/XoroshiroRandomSource';
import type { NoiseGeneratorSettings } from './settings/NoiseGeneratorSettings';
import type { WorldgenData } from './WorldgenData';
import type { NativeDensityProgram, NativeWorldgen } from '@jsprismarine/native-worldgen';

/** The two nether noises Java still instantiates through the pre-1.18 octave chain. */
const LEGACY_NETHER_NOISES: ReadonlyMap<string, bigint> = new Map([
    ['minecraft:nether/temperature', 0n],
    ['minecraft:nether/vegetation', 1n]
]);

/** How a {@link RandomState} compiles its density functions and samples its noises. */
export interface RandomStateOptions extends DensityFunctionCompilerOptions {
    /**
     * Whether `worldgen/noise` stacks run in `@jsprismarine/native-worldgen`'s C kernel, which
     * gives the same bits. On by default whenever the library loads on this thread; false keeps
     * every noise in TypeScript, as the parity suite's TypeScript path does.
     */
    readonly nativeNoise?: boolean;
}

/**
 * Everything one world seed fixes: the positional randoms, the seeded noise instances and the
 * compiled density functions.
 *
 * A `RandomState` is immutable once built and safe to share across chunks. The mutable
 * per-chunk state lives in the {@link SampleContext} instances it hands out.
 */
export class RandomState {
    /** The positional factory every noise and feature stage derives its randomness from. */
    public readonly random: PositionalRandomFactory;

    private readonly compiler: DensityFunctionCompiler;
    private readonly noiseInstances = new Map<string, Noise>();
    private readonly positionalRandoms = new Map<string, PositionalRandomFactory>();
    /** The native library the noises run in, or undefined for TypeScript only. */
    private readonly nativeLibrary: NativeWorldgen | undefined;
    /** The library program behind each evaluator the compiler was handed. */
    private readonly nativeProgramsByEvaluator = new WeakMap<
        (x: number, y: number, z: number) => number,
        NativeDensityProgram
    >();

    public constructor(
        private readonly data: WorldgenData,
        /** The 64-bit world seed. */
        public readonly seed: bigint,
        /** The settings whose `legacy_random_source` flag chooses the generator. */
        public readonly settings: NoiseGeneratorSettings,
        /** Compiler experiment flags, which leave the closure implementation as default, and the noise path. */
        options: RandomStateOptions = {}
    ) {
        this.nativeLibrary = options.nativeNoise === false ? undefined : nativeWorldgen();
        const root: RandomSource = settings.useLegacyRandomSource
            ? new LegacyRandomSource(seed)
            : XoroshiroRandomSource.fromSeed(seed);
        this.random = root.forkPositional();

        const environment: CompileEnvironment = {
            noise: (id) => this.noise(id),
            random: (id) =>
                settings.useLegacyRandomSource && id === BLENDED_NOISE_SEED
                    ? new LegacyRandomSource(seed)
                    : this.random.fromHashOf(id),
            endIslandRandom: () => new LegacyRandomSource(seed),
            stack: (noise) => (this.nativeLibrary === undefined ? noise : withNativeStack(this.nativeLibrary, noise)),
            pointProgram: (encode) => {
                const library = this.nativeLibrary;
                const program = library === undefined ? undefined : encode();
                if (library === undefined || program === undefined) return undefined;
                const native = library.createProgram(program);
                const evaluate = (x: number, y: number, z: number): number => native.eval(x, y, z);
                this.nativeProgramsByEvaluator.set(evaluate, native);
                return evaluate;
            },
            cellProgram: (records) => {
                const native = this.nativeLibrary?.createCellProgram(records);
                return native === undefined ? undefined : (corners, out) => native.fill(corners, out);
            }
        };
        this.compiler = new DensityFunctionCompiler(environment, options);
    }

    /**
     * Returns the seeded noise instance for an identifier, building it on first use.
     *
     * The nether's temperature and vegetation noises take the pre-1.18 path, seeded from a
     * legacy random at a fixed offset from the world seed rather than from a hashed name.
     */
    public noise(id: string): Noise {
        const cached = this.noiseInstances.get(id);
        if (cached) return cached;

        const parameters = this.data.noise(id);
        const legacyOffset = LEGACY_NETHER_NOISES.get(id);
        if (legacyOffset === undefined) {
            const created = parameters.create(this.random.fromHashOf(id));
            const hashed = this.nativeLibrary === undefined ? created : withNativeStack(this.nativeLibrary, created);
            this.noiseInstances.set(id, hashed);
            return hashed;
        }
        const created = parameters.createForLegacyNetherBiome(new LegacyRandomSource(this.seed + legacyOffset));
        this.noiseInstances.set(id, created);
        return created;
    }

    /** Returns the positional factory keyed by a name, such as `minecraft:aquifer`. */
    public randomFactory(name: string): PositionalRandomFactory {
        const cached = this.positionalRandoms.get(name);
        if (cached) return cached;
        const created = this.random.fromHashOf(name).forkPositional();
        this.positionalRandoms.set(name, created);
        return created;
    }

    /** Compiles a density function tree against this seed, reusing earlier compilations. */
    public sampler(node: DensityFunctionNode): DensitySampler {
        return this.compiler.compile(node);
    }

    /**
     * A tree's fastest sampler with {@link sampler}'s bits: it runs in the native library when the
     * library loads, the tree has a native program and the context sets no structure or blending
     * hook, and on the closure otherwise. Per-block callers outside the cell walk, such as the
     * aquifer, the surface pass and the climate sampler, take this one.
     */
    public densitySampler(node: DensityFunctionNode): DensitySampler {
        return this.compiler.densitySampler(node);
    }

    /**
     * A tree's evaluator in the native library, with the same bits as {@link sampler}'s closure but
     * no structure or blending hooks; undefined when the library does not load here or the tree has
     * a node it has no operation for.
     */
    public nativeSampler(node: DensityFunctionNode): ((x: number, y: number, z: number) => number) | undefined {
        return this.compiler.nativeSampler(node);
    }

    /**
     * A tree's program in the native library, for native code that runs it without TypeScript; or
     * undefined when the library does not load here or the tree has a node it has no operation for.
     * The program answers structure and blending hooks neutrally, so run it only where the context
     * sets none of {@link RandomState.nativeHooks}.
     */
    public nativeProgram(node: DensityFunctionNode): NativeDensityProgram | undefined {
        const evaluate = this.compiler.nativeSampler(node);
        return evaluate === undefined ? undefined : this.nativeProgramsByEvaluator.get(evaluate);
    }

    /**
     * The structure and blending hooks a tree reaches, which {@link RandomState.nativeProgram}
     * answers neutrally, or undefined where the tree has no native program.
     */
    public nativeHooks(node: DensityFunctionNode): PointProgramHooks | undefined {
        return this.compiler.nativeHooks(node);
    }

    /** The native library this state's programs live in, or undefined when it does not load here. */
    public get native(): NativeWorldgen | undefined {
        return this.nativeLibrary;
    }

    /**
     * Compiles a density function tree into a program that evaluates it over a whole
     * interpolation cell at a time, bit for bit as the terrain fill's per-block samples would.
     */
    public cellProgram(node: DensityFunctionNode, cell: InterpolationCellSize): CellProgram {
        return this.compiler.cellProgram(node, cell);
    }

    /**
     * Compiles a function that bounds a density function tree's samples over a box of blocks;
     * see {@link DensityFunctionCompiler.boundSampler} for the box it needs.
     */
    public boundSampler(node: DensityFunctionNode): DensityBoundSampler {
        return this.compiler.boundSampler(node);
    }

    /** Whether a density tree's proven input axes exclude y. */
    public isYIndependent(node: DensityFunctionNode): boolean {
        return this.compiler.isYIndependent(node);
    }

    /**
     * The cell the `interpolated` nodes compiled so far hold their corners still across, or
     * undefined when none of them has been compiled yet.
     *
     * This is a hint for a caller choosing a visiting order, not part of any result: a sample
     * answers the same whatever order it is asked in.
     *
     * @deprecated It covers every tree compiled on this state, so compiling another function
     *   first, such as the surface pass's `chunk_surface_level`, makes it smaller. Pass the tree
     *   being walked to {@link RandomState.interpolationCellSizeOf}.
     */
    public get interpolationCellSize(): InterpolationCellSize | undefined {
        return this.compiler.interpolationCellSize;
    }

    /**
     * The cell the `interpolated` nodes reachable from one tree hold their corners still
     * across, or undefined when it holds none.
     *
     * A hint for a caller choosing a visiting order, like {@link RandomState.interpolationCellSize},
     * but fixed by the tree alone, whatever else this state has compiled.
     */
    public interpolationCellSizeOf(node: DensityFunctionNode): InterpolationCellSize | undefined {
        return this.compiler.interpolationCellSizeOf(node);
    }

    /** @internal Returns an exact maximum from the reusable buffer of one interpolation cell. */
    public interpolatedCellMaximum(
        node: DensityFunctionNode,
        context: SampleContext,
        x: number,
        y: number,
        z: number
    ): number | undefined {
        return this.compiler.interpolatedCellMaximum(node, context, x, y, z);
    }

    /** How many density samplers the optional code generator emitted. */
    public get generatedFunctionCount(): number {
        return this.compiler.generatedFunctionCount;
    }

    /** Source characters emitted by the optional density code generator. */
    public get generatedFunctionBytes(): number {
        return this.compiler.generatedFunctionBytes;
    }

    /** Density nodes that remained on the closure compiler. */
    public get closureFallbackCount(): number {
        return this.compiler.closureFallbackCount;
    }

    /** Creates the per-chunk mutable state a sampler reads, with every memo slot empty. */
    public createContext(): SampleContext {
        return new SampleContext();
    }

    /**
     * Samples one density function at one position with no caching between calls.
     *
     * This is the debug path Java exposes as `sampleBlockValueUncached`; chunk generation goes
     * through {@link ChunkSampler} instead.
     */
    public sampleUncached(node: DensityFunctionNode, x: number, y: number, z: number): number {
        return this.sampler(node)(new SampleContext(), x, y, z);
    }
}
