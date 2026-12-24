import type { CellProgram } from '../density/cellProgram';
import type { DensitySampler } from '../density/compile';
import type { DensityFunctionNode } from '../density/DensityFunction';
import type { PointProgramHooks } from '../density/pointProgram';
import { setsReachedHook } from '../density/pointProgram';
import type { SampleContext } from '../density/SampleContext';
import type { RandomState } from '../RandomState';
import type { Aquifer, AquiferVolume } from './Aquifer';
import { createDisabledAquifer, createNoiseAquifer, NoiseBasedAquifer } from './Aquifer';
import type { FluidPicker } from './FluidPicker';
import { AIR, createGlobalFluidPicker, LAVA, WATER } from './FluidPicker';
import { XoroshiroPositionalRandomFactory } from '../random/XoroshiroRandomSource';
import { NativeFluid } from '@jsprismarine/native-worldgen';
import type { NativeAquifer } from '@jsprismarine/native-worldgen';
import { WorldgenErrors } from '@jsprismarine/errors/worldgen';

/** The registry name the aquifer random factory is keyed by. */
export const AQUIFER_SEED = 'minecraft:aquifer';

/**
 * One cell's blocks as codes, which {@link ChunkSampler.forEachCellBlock} hands a bulk visitor
 * instead of visiting each block: a cell the native aquifer decided, or one holding only the
 * global fluid. The object is reused for the next cell.
 */
export interface CellFluids {
    readonly firstX: number;
    readonly lastX: number;
    readonly firstY: number;
    readonly lastY: number;
    readonly firstZ: number;
    readonly lastZ: number;
    /** The index steps of {@link codes} along x and z; along y it is 1. */
    readonly strideX: number;
    readonly strideZ: number;
    /** Each block's code, at `(x - firstX) * strideX + (z - firstZ) * strideZ + (y - firstY)`. */
    readonly codes: Uint8Array;
    /** The block a code stands for, once {@link scheduleBit} is cleared from it. */
    readonly blockNames: readonly string[];
    /** Set on a code whose block wants a fluid tick. */
    readonly scheduleBit: number;
}

/** The side length of a chunk column in blocks. */
export const CHUNK_SIZE = 16;

/** One block of a generated column. */
export interface ColumnBlock {
    /** The Java block state identifier, `minecraft:air` where nothing is placed. */
    readonly state: string;
    /** Whether the aquifer wants a fluid tick scheduled at this position. */
    readonly scheduleFluidUpdate: boolean;
}

/** Options for building a {@link ChunkSampler}. */
export interface ChunkSamplerOptions {
    /** The chunk x coordinate, in chunks. */
    readonly chunkX: number;
    /** The chunk z coordinate, in chunks. */
    readonly chunkZ: number;
    /** Overrides the dimension-wide fluid picker, which parity harnesses sometimes need. */
    readonly fluidPicker?: FluidPicker;
    /** An exclusive caller-owned context; reset and reuse it only after this sampler has finished. */
    readonly context?: SampleContext;
    /** Whether to skip proven cells whose final density cannot be positive. Defaults to true. */
    readonly skipProvenCells?: boolean;
    /** Re-samples skipped blocks through the scalar path and checks their states and fluid flags. */
    readonly verifySkippedCells?: boolean;
}

interface InterpolatedDensityProof {
    readonly node: Extract<DensityFunctionNode, { type: 'interpolated' }>;
    readonly cellSizeXz: number;
    readonly cellSizeY: number;
}

/**
 * The vanilla final-density path whose sign can be proved from one interpolated node.
 *
 * Its exact shape is `min(squeeze(interpolated(input)), other) + beardifier`. If the runtime
 * beardifier is absent, it contributes zero. `min` cannot raise the squeezed value, and squeeze
 * preserves the sign. Unsupported graph shapes deliberately use per-block density sampling.
 */
const interpolatedDensityProofOf = (
    node: DensityFunctionNode
): Extract<DensityFunctionNode, { type: 'interpolated' }> | undefined => {
    if (node.type !== 'add' || node.right.type !== 'beardifier') return undefined;
    if (node.left.type !== 'min' || node.left.left.type !== 'squeeze') return undefined;

    const interpolated = node.left.left.input;
    return interpolated.type === 'interpolated' ? interpolated : undefined;
};

/**
 * Samples one chunk column: the final density per block, then the aquifer's verdict on what
 * fills the positions the density leaves open.
 *
 * 26.3 moved the cell interpolation that used to live in this class into the `interpolated`
 * density function, so there is no cell grid here any more. The overworld's `final_density`
 * carries `cell_size_xz: 4` and `cell_size_y: 8`, and the generator reads it per block.
 *
 * Block states come out as Java identifiers. Translating them to Bedrock belongs to
 * `@jsprismarine/mapping`, so nothing in this package knows about the Bedrock palette.
 */
export class ChunkSampler {
    /** The block extent this sampler covers. */
    public readonly volume: AquiferVolume;
    /** The per-chunk mutable state the compiled samplers read. */
    public readonly context: SampleContext;

    /**
     * How many interpolation cells {@link ChunkSampler.forEachCellBlock} splits the chunk into.
     *
     * One for a dimension whose density functions interpolate nothing, in which case that
     * method walks the chunk column by column exactly as {@link ChunkSampler.fill} does.
     */
    public readonly cellCount: number;

    private readonly finalDensity: DensitySampler;
    private readonly defaultBlock: string;
    private readonly cellSizeXz: number;
    private readonly cellSizeY: number;
    private readonly cellsX: number;
    private readonly cellsY: number;
    private readonly cellsZ: number;
    private readonly fluidPicker: FluidPicker;
    private readonly interpolatedDensityProof: InterpolatedDensityProof | undefined;
    private readonly skipProvenCells: boolean;
    private readonly verifySkippedCells: boolean;
    private skippedCells = 0;
    private skippedBlocks = 0;
    private densityCallsSkipped = 0;
    private aquiferCallsSkipped = 0;
    private noiseAquifer: Aquifer | undefined;
    /** Whether the caller passed its own fluid picker, which only the TypeScript aquifer reads. */
    private readonly customFluidPicker: boolean;
    /** The aquifer in the native library, null where it cannot run there, undefined until asked. */
    private nativeAquiferState: NativeAquifer | null | undefined;
    /** The structure and blending hooks each of the native aquifer's programs reaches. */
    private nativeAquiferHooks: readonly PointProgramHooks[] = [];
    /** The cell bounds and strides {@link NativeAquifer.fill} reads. */
    private readonly cellBounds = new Int32Array(8);
    /** The fluid codes {@link NativeAquifer.fill} writes, one per block of a cell. */
    private fluidCodes: Uint8Array | undefined;
    /** The block each {@link NativeFluid} code but `none` stands for. */
    private readonly fluidNames: readonly string[];
    private nativeAquiferCells = 0;
    /** Cells of a chunk with a beardifier that got 0 from it at every block. */
    private beardlessCells = 0;
    /** The {@link CellFluids} handed to a bulk visitor, rewritten for each cell. */
    private cellFluids:
        | {
              -readonly [Key in keyof CellFluids]: CellFluids[Key];
          }
        | undefined;
    private walkingCell = false;
    /** Final density over one whole cell at a time, when the cell is the interpolation cell. */
    private readonly cellProgram: CellProgram | undefined;
    private readonly cellDensities: Float64Array | undefined;

    public constructor(
        private readonly randomState: RandomState,
        options: ChunkSamplerOptions
    ) {
        const settings = randomState.settings;
        const minBlockX = options.chunkX * CHUNK_SIZE;
        const minBlockZ = options.chunkZ * CHUNK_SIZE;
        this.volume = {
            minBlockX,
            minBlockY: settings.noiseSettings.minY,
            minBlockZ,
            maxBlockX: minBlockX + CHUNK_SIZE - 1,
            maxBlockY: settings.noiseSettings.minY + settings.noiseSettings.height - 1,
            maxBlockZ: minBlockZ + CHUNK_SIZE - 1
        };

        this.context = options.context ?? randomState.createContext();
        this.finalDensity = randomState.sampler(settings.noiseRouter.finalDensity);
        this.defaultBlock = settings.defaultBlock;
        this.verifySkippedCells = options.verifySkippedCells ?? false;

        const proofNode = interpolatedDensityProofOf(settings.noiseRouter.finalDensity);
        this.interpolatedDensityProof = proofNode
            ? {
                  node: proofNode,
                  cellSizeXz: proofNode.cellSizeXz,
                  cellSizeY: proofNode.cellSizeY
              }
            : undefined;
        this.skipProvenCells =
            (options.skipProvenCells ?? true) &&
            options.fluidPicker === undefined &&
            this.interpolatedDensityProof !== undefined;

        this.fluidPicker = options.fluidPicker ?? createGlobalFluidPicker(settings);
        this.customFluidPicker = options.fluidPicker !== undefined;
        // Indexed by NativeFluid code: air, water, lava, the default fluid, then none's default block.
        this.fluidNames = [AIR, WATER, LAVA, settings.defaultFluid, settings.defaultBlock];

        // Taken from final density alone. The shared compiler also holds the surface pass's
        // `chunk_surface_level`, whose cell is 16 by 1, and once that compiles the compiler's
        // overall cell shrinks to 4 by 1 and a chunk walks 6144 cells instead of 768.
        const cell = randomState.interpolationCellSizeOf(settings.noiseRouter.finalDensity);
        this.cellSizeXz = cell?.xz ?? CHUNK_SIZE;
        this.cellSizeY = cell?.y ?? settings.noiseSettings.height;
        this.cellsX = this.cellSpan(this.volume.minBlockX, this.volume.maxBlockX, this.cellSizeXz);
        this.cellsY = this.cellSpan(this.volume.minBlockY, this.volume.maxBlockY, this.cellSizeY);
        this.cellsZ = this.cellSpan(this.volume.minBlockZ, this.volume.maxBlockZ, this.cellSizeXz);
        this.cellCount = this.cellsX * this.cellsY * this.cellsZ;
        this.cellProgram =
            cell === undefined ? undefined : randomState.cellProgram(settings.noiseRouter.finalDensity, cell);
        this.cellDensities = this.cellProgram && new Float64Array(this.cellProgram.size);
    }

    /**
     * The aquifer bound to this chunk, shared across every column in it.
     *
     * Built on first use. Its constructor samples the preliminary surface height of 121 quart
     * columns, which is 0.7 milliseconds that a sampler asked only for densities - a surface
     * probe, a structure height walk - never has to spend.
     */
    public get aquifer(): Aquifer {
        this.noiseAquifer ??= this.randomState.settings.aquifers
            ? createNoiseAquifer(
                  this.randomState.settings.aquifers,
                  (node) => this.randomState.densitySampler(node),
                  this.context,
                  this.randomState.randomFactory(AQUIFER_SEED),
                  this.volume,
                  this.fluidPicker
              )
            : createDisabledAquifer(this.fluidPicker);
        return this.noiseAquifer;
    }

    /** Counts the cells and per-block calls avoided by the proven-cell path. */
    public get cellSkipStats(): Readonly<{
        cellsSkipped: number;
        blocksSkipped: number;
        densityCallsSkipped: number;
        aquiferCallsSkipped: number;
    }> {
        return {
            cellsSkipped: this.skippedCells,
            blocksSkipped: this.skippedBlocks,
            densityCallsSkipped: this.densityCallsSkipped,
            aquiferCallsSkipped: this.aquiferCallsSkipped
        };
    }

    /** The final density at one block position. */
    public density(x: number, y: number, z: number): number {
        if (!this.walkingCell) return this.finalDensity(this.context, x, y, z);

        // Only the cell-major walk guarantees that a node's whole buffer belongs to this working set.
        const bufferingBeforeSample = this.context.interpolationBuffersEnabled;
        this.context.interpolationBuffersEnabled = true;
        try {
            return this.finalDensity(this.context, x, y, z);
        } finally {
            this.context.interpolationBuffersEnabled = bufferingBeforeSample;
        }
    }

    /** Samples one density function of this dimension at one block position. */
    public sample(node: Parameters<RandomState['sampler']>[0], x: number, y: number, z: number): number {
        return this.randomState.sampler(node)(this.context, x, y, z);
    }

    /**
     * Returns the block at one position, running the density and then the aquifer.
     *
     * Columns are generated from the top down because the aquifer's fluid update flag and its
     * surface probing both assume that order.
     */
    public blockAt(x: number, y: number, z: number): ColumnBlock {
        const substance = this.aquifer.computeSubstance(x, y, z, this.density(x, y, z));
        return {
            state: substance ?? this.defaultBlock,
            scheduleFluidUpdate:
                substance !== undefined && substance !== AIR && this.aquifer.shouldScheduleFluidUpdate()
        };
    }

    /** Visits a column from the top down without allocating one result object per block. */
    public forEachColumnBlock(
        x: number,
        z: number,
        visit: (y: number, state: string, scheduleFluidUpdate: boolean) => void
    ): void {
        for (let y = this.volume.maxBlockY; y >= this.volume.minBlockY; y--) {
            const substance = this.aquifer.computeSubstance(x, y, z, this.density(x, y, z));
            const state = substance ?? this.defaultBlock;
            const scheduleFluidUpdate =
                substance !== undefined && substance !== AIR && this.aquifer.shouldScheduleFluidUpdate();
            visit(y, state, scheduleFluidUpdate);
        }
    }

    /**
     * The highest y in a column whose block a predicate accepts, or undefined for none.
     *
     * This is the walk Java's `NoiseBasedChunkGenerator.iterateNoiseColumn` makes on behalf of
     * `getBaseHeight`: the answer depends on the top of the column and nothing under it, so
     * everything below the match goes unsampled. The blocks above it are sampled in the same
     * order {@link ChunkSampler.column} uses, which is the order the aquifer expects.
     *
     * @param fromY - Where to start, for a caller whose dimension is shorter than the noise.
     *   Clamped to the top of the chunk.
     */
    public columnTop(
        x: number,
        z: number,
        accept: (state: string) => boolean,
        fromY: number = this.volume.maxBlockY
    ): number | undefined {
        for (let y = Math.min(fromY, this.volume.maxBlockY); y >= this.volume.minBlockY; y--) {
            const substance = this.aquifer.computeSubstance(x, y, z, this.density(x, y, z));
            if (accept(substance ?? this.defaultBlock)) return y;
        }

        return undefined;
    }

    /**
     * Visits every block of one interpolation cell, top slab first.
     *
     * A block is the same whichever order it is asked in, so this exists only to keep one
     * interpolation cell current for 128 consecutive samples instead of eight. Walking the
     * chunk column by column crosses a cell boundary every eight blocks and makes the density
     * stack refetch eight cell corners each time; walking it cell by cell crosses one per cell.
     *
     * @param cell - A cell index below {@link ChunkSampler.cellCount}. Indices run from the top
     *   of the dimension down, so a caller that stops early has filled the sky and not the
     *   bedrock.
     * @param visit - Called for each block, unless `visitCell` takes the cell.
     * @param visitCell - Takes the whole cell at once where the native aquifer decided it or the
     *   walk proved it holds only the global fluid, in place of a `visit` call per block; the
     *   other cells still go to `visit`.
     */
    public forEachCellBlock(
        cell: number,
        visit: (x: number, y: number, z: number, state: string, scheduleFluidUpdate: boolean) => void,
        visitCell?: (cell: CellFluids) => void
    ): void {
        const cellZ = cell % this.cellsZ;
        const remainder = (cell - cellZ) / this.cellsZ;
        const cellX = remainder % this.cellsX;
        const cellY = this.cellsY - 1 - (remainder - cellX) / this.cellsX;

        const volume = this.volume;
        const originX = Math.floor(volume.minBlockX / this.cellSizeXz) + cellX;
        const originY = Math.floor(volume.minBlockY / this.cellSizeY) + cellY;
        const originZ = Math.floor(volume.minBlockZ / this.cellSizeXz) + cellZ;
        const firstX = Math.max(volume.minBlockX, originX * this.cellSizeXz);
        const lastX = Math.min(volume.maxBlockX, originX * this.cellSizeXz + this.cellSizeXz - 1);
        const firstY = Math.max(volume.minBlockY, originY * this.cellSizeY);
        const lastY = Math.min(volume.maxBlockY, originY * this.cellSizeY + this.cellSizeY - 1);
        const firstZ = Math.max(volume.minBlockZ, originZ * this.cellSizeXz);
        const lastZ = Math.min(volume.maxBlockZ, originZ * this.cellSizeXz + this.cellSizeXz - 1);

        const { beardifier, beardifierVolume } = this.context;
        const beardless =
            beardifier === undefined ||
            beardifierVolume?.isZeroIn(firstX, lastX, firstY, lastY, firstZ, lastZ) === true;
        if (beardifier !== undefined && beardless) this.beardlessCells++;
        this.walkCell(firstX, lastX, firstY, lastY, firstZ, lastZ, beardless, visit, visitCell);
    }

    /** How many cells of a chunk with a beardifier got 0 from it at every block. */
    public get beardlessCellCount(): number {
        return this.beardlessCells;
    }

    /**
     * {@link ChunkSampler.forEachCellBlock} for one cell's block range.
     *
     * @param beardless - Whether the beardifier adds 0 to the final density of every block of the
     *   cell. It stays in the context, since a function can also sample it outside the cell.
     */
    private walkCell(
        firstX: number,
        lastX: number,
        firstY: number,
        lastY: number,
        firstZ: number,
        lastZ: number,
        beardless: boolean,
        visit: (x: number, y: number, z: number, state: string, scheduleFluidUpdate: boolean) => void,
        visitCell: ((cell: CellFluids) => void) | undefined
    ): void {
        const aquifer = this.aquifer;
        if (
            this.skipProvenCells &&
            beardless &&
            this.isGlobalFluidOnlyCell(aquifer, firstY) &&
            this.interpolatedCellMaximum(firstX, lastX, firstY, lastY, firstZ, lastZ) <= 0
        ) {
            const blockCount = (lastX - firstX + 1) * (lastY - firstY + 1) * (lastZ - firstZ + 1);
            this.skippedCells++;
            this.skippedBlocks += blockCount;
            this.densityCallsSkipped += blockCount;
            this.aquiferCallsSkipped += blockCount;

            if (visitCell !== undefined && !this.verifySkippedCells) {
                this.visitProvenCell(firstX, lastX, firstY, lastY, firstZ, lastZ, visitCell);
                return;
            }
            for (let x = firstX; x <= lastX; x++) {
                for (let z = firstZ; z <= lastZ; z++) {
                    for (let y = lastY; y >= firstY; y--) {
                        const state = this.fluidPicker(x, y, z).at(y);
                        if (this.verifySkippedCells) {
                            this.verifySkippedBlock(x, y, z, state, false, aquifer);
                        }
                        visit(x, y, z, state, false);
                    }
                }
            }
            return;
        }

        const walkingCellBefore = this.walkingCell;
        this.walkingCell = true;
        try {
            const densities = this.fillCellDensities(firstX, lastX, firstY, lastY, firstZ, lastZ);
            const strideX = this.cellSizeXz * this.cellSizeY;
            if (
                densities !== undefined &&
                this.visitNativeAquiferCell(
                    densities,
                    firstX,
                    lastX,
                    firstY,
                    lastY,
                    firstZ,
                    lastZ,
                    strideX,
                    visit,
                    visitCell
                )
            ) {
                return;
            }
            for (let x = firstX; x <= lastX; x++) {
                for (let z = firstZ; z <= lastZ; z++) {
                    for (let y = lastY; y >= firstY; y--) {
                        const density =
                            densities === undefined
                                ? this.density(x, y, z)
                                : (densities[(x - firstX) * strideX + (z - firstZ) * this.cellSizeY + (y - firstY)] ??
                                  0);
                        const substance = aquifer.computeSubstance(x, y, z, density);
                        visit(
                            x,
                            y,
                            z,
                            substance ?? this.defaultBlock,
                            substance !== undefined && substance !== AIR && this.aquifer.shouldScheduleFluidUpdate()
                        );
                    }
                }
            }
        } finally {
            this.walkingCell = walkingCellBefore;
        }
    }

    /**
     * Final density over a whole interpolation cell through the cell program, or undefined when the
     * block range is not one whole cell and the walk samples block by block instead.
     *
     * Buffers stay on for the fill, as {@link ChunkSampler.density} turns them on in a cell walk,
     * so a node the program runs per position reads the same cell buffers the walk would.
     */
    private fillCellDensities(
        firstX: number,
        lastX: number,
        firstY: number,
        lastY: number,
        firstZ: number,
        lastZ: number
    ): Float64Array | undefined {
        const program = this.cellProgram;
        const densities = this.cellDensities;
        if (
            program === undefined ||
            densities === undefined ||
            lastX - firstX + 1 !== this.cellSizeXz ||
            lastY - firstY + 1 !== this.cellSizeY ||
            lastZ - firstZ + 1 !== this.cellSizeXz ||
            firstX % this.cellSizeXz !== 0 ||
            firstY % this.cellSizeY !== 0 ||
            firstZ % this.cellSizeXz !== 0
        ) {
            return undefined;
        }

        const bufferingBeforeFill = this.context.interpolationBuffersEnabled;
        this.context.interpolationBuffersEnabled = true;
        try {
            program.fill(this.context, firstX, firstY, firstZ, densities);
        } finally {
            this.context.interpolationBuffersEnabled = bufferingBeforeFill;
        }
        return densities;
    }

    /** How many cells the native aquifer decided, of those the walk filled. */
    public get nativeAquiferCellCount(): number {
        return this.nativeAquiferCells;
    }

    /**
     * Decides a whole cell's fluids in the native library and visits its blocks, in the walk's
     * order. Returns false, having visited nothing, where the native aquifer does not run.
     */
    private visitNativeAquiferCell(
        densities: Float64Array,
        firstX: number,
        lastX: number,
        firstY: number,
        lastY: number,
        firstZ: number,
        lastZ: number,
        strideX: number,
        visit: (x: number, y: number, z: number, state: string, scheduleFluidUpdate: boolean) => void,
        visitCell: ((cell: CellFluids) => void) | undefined
    ): boolean {
        const aquifer = this.nativeAquifer();
        if (aquifer === null) return false;
        // Its programs answer structure and blending hooks neutrally, which a set hook would not.
        if (this.nativeAquiferHooks.some((hooks) => setsReachedHook(hooks, this.context))) return false;
        const bounds = this.cellBounds;
        bounds[0] = firstX;
        bounds[1] = firstY;
        bounds[2] = firstZ;
        bounds[3] = lastX;
        bounds[4] = lastY;
        bounds[5] = lastZ;
        bounds[6] = strideX;
        bounds[7] = this.cellSizeY;
        const codes = (this.fluidCodes ??= new Uint8Array(densities.length));
        if (!aquifer.fill(densities, bounds, codes)) return false;
        this.nativeAquiferCells++;

        const names = this.fluidNames;
        if (visitCell !== undefined) {
            visitCell(this.cellView(firstX, lastX, firstY, lastY, firstZ, lastZ, codes));
            return true;
        }
        for (let x = firstX; x <= lastX; x++) {
            for (let z = firstZ; z <= lastZ; z++) {
                for (let y = lastY; y >= firstY; y--) {
                    const code = codes[(x - firstX) * strideX + (z - firstZ) * this.cellSizeY + (y - firstY)]!;
                    const fluid = code & ~NativeFluid.schedule;
                    visit(x, y, z, names[fluid]!, (code & NativeFluid.schedule) !== 0);
                }
            }
        }
        return true;
    }

    /**
     * Hands a cell the walk proved holds only the global fluid to a bulk visitor. Those blocks
     * depend on y alone, so one code a row fills the cell.
     */
    private visitProvenCell(
        firstX: number,
        lastX: number,
        firstY: number,
        lastY: number,
        firstZ: number,
        lastZ: number,
        visitCell: (cell: CellFluids) => void
    ): void {
        const codes = (this.fluidCodes ??= new Uint8Array(this.cellSizeXz * this.cellSizeXz * this.cellSizeY));
        const names = this.fluidNames;
        const strideX = this.cellSizeXz * this.cellSizeY;
        for (let y = firstY; y <= lastY; y++) {
            // A proven cell exists only under the global picker, which reads y alone.
            const code = names.indexOf(this.fluidPicker(firstX, y, firstZ).at(y));
            for (let x = firstX; x <= lastX; x++) {
                for (let z = firstZ; z <= lastZ; z++) {
                    codes[(x - firstX) * strideX + (z - firstZ) * this.cellSizeY + (y - firstY)] = code;
                }
            }
        }
        visitCell(this.cellView(firstX, lastX, firstY, lastY, firstZ, lastZ, codes));
    }

    /** The reused {@link CellFluids} view of one cell's codes. */
    private cellView(
        firstX: number,
        lastX: number,
        firstY: number,
        lastY: number,
        firstZ: number,
        lastZ: number,
        codes: Uint8Array
    ): CellFluids {
        const view = (this.cellFluids ??= {
            firstX,
            lastX,
            firstY,
            lastY,
            firstZ,
            lastZ,
            strideX: this.cellSizeXz * this.cellSizeY,
            strideZ: this.cellSizeY,
            codes,
            blockNames: this.fluidNames,
            scheduleBit: NativeFluid.schedule
        });
        view.firstX = firstX;
        view.lastX = lastX;
        view.firstY = firstY;
        view.lastY = lastY;
        view.firstZ = firstZ;
        view.lastZ = lastZ;
        view.codes = codes;
        return view;
    }

    /**
     * The noise aquifer in the native library: built on first use, null where the library does not
     * load, the dimension has no noise aquifer, a caller's fluid picker replaces the global one, or
     * one of its density functions has no native program.
     */
    private nativeAquifer(): NativeAquifer | null {
        if (this.nativeAquiferState === undefined) this.nativeAquiferState = this.createNativeAquifer() ?? null;
        return this.nativeAquiferState;
    }

    private createNativeAquifer(): NativeAquifer | undefined {
        const randomState = this.randomState;
        const config = randomState.settings.aquifers;
        const library = randomState.native;
        const aquifer = this.aquifer;
        if (config === undefined || library === undefined || this.customFluidPicker) return undefined;
        if (!(aquifer instanceof NoiseBasedAquifer)) return undefined;
        const factory = randomState.randomFactory(AQUIFER_SEED);
        if (!(factory instanceof XoroshiroPositionalRandomFactory)) return undefined;
        const barrier = randomState.nativeProgram(config.barrierNoise);
        const floodedness = randomState.nativeProgram(config.fluidLevelFloodednessNoise);
        const spread = randomState.nativeProgram(config.fluidLevelSpreadNoise);
        const lava = randomState.nativeProgram(config.lavaNoise);
        const exclusion = randomState.nativeProgram(config.exclusion);
        const surfaceLevel = randomState.nativeProgram(config.surfaceLevel);
        if (
            barrier === undefined ||
            floodedness === undefined ||
            spread === undefined ||
            lava === undefined ||
            exclusion === undefined ||
            surfaceLevel === undefined
        ) {
            return undefined;
        }
        this.nativeAquiferHooks = [
            config.barrierNoise,
            config.fluidLevelFloodednessNoise,
            config.fluidLevelSpreadNoise,
            config.lavaNoise,
            config.exclusion,
            config.surfaceLevel
        ].flatMap((node) => randomState.nativeHooks(node) ?? []);
        const fluid = randomState.settings.defaultFluid;
        const volume = this.volume;
        return library.createAquifer({
            programs: [barrier, floodedness, spread, lava, exclusion, surfaceLevel],
            seedLanes: factory.seedLanes,
            extent: [
                volume.minBlockX,
                volume.minBlockY,
                volume.minBlockZ,
                volume.maxBlockX,
                volume.maxBlockY,
                volume.maxBlockZ
            ],
            seaLevel: randomState.settings.seaLevel,
            defaultFluid:
                fluid === AIR
                    ? NativeFluid.air
                    : fluid === WATER
                      ? NativeFluid.water
                      : fluid === LAVA
                        ? NativeFluid.lava
                        : NativeFluid.other,
            skipSamplingAboveY: aquifer.skipSamplingAboveY
        });
    }

    private isGlobalFluidOnlyCell(aquifer: Aquifer, firstY: number): boolean {
        if (this.randomState.settings.aquifers === undefined) return true;
        return aquifer instanceof NoiseBasedAquifer && aquifer.isGlobalFluidOnlyAt(firstY);
    }

    /** Returns the exact maximum of the supported interpolation cell, or NaN when unsupported. */
    private interpolatedCellMaximum(
        firstX: number,
        lastX: number,
        firstY: number,
        lastY: number,
        firstZ: number,
        lastZ: number
    ): number {
        const proof = this.interpolatedDensityProof;
        if (
            proof === undefined ||
            proof.cellSizeXz <= 0 ||
            proof.cellSizeY <= 0 ||
            proof.cellSizeXz !== this.cellSizeXz ||
            proof.cellSizeY !== this.cellSizeY ||
            proof.cellSizeXz * proof.cellSizeY * proof.cellSizeXz > 4096 ||
            Math.floor(firstX / proof.cellSizeXz) !== Math.floor(lastX / proof.cellSizeXz) ||
            Math.floor(firstY / proof.cellSizeY) !== Math.floor(lastY / proof.cellSizeY) ||
            Math.floor(firstZ / proof.cellSizeXz) !== Math.floor(lastZ / proof.cellSizeXz)
        ) {
            return Number.NaN;
        }

        return this.randomState.interpolatedCellMaximum(proof.node, this.context, firstX, firstY, firstZ) ?? Number.NaN;
    }

    private verifySkippedBlock(
        x: number,
        y: number,
        z: number,
        expectedState: string,
        expectedScheduleFluidUpdate: boolean,
        aquifer: Aquifer
    ): void {
        const bufferingBeforeSample = this.context.interpolationBuffersEnabled;
        this.context.interpolationBuffersEnabled = false;
        try {
            const density = this.finalDensity(this.context, x, y, z);
            if (density > 0) {
                throw new WorldgenErrors.SkippedCellWasSolid({ density, x, y, z });
            }

            const substance = aquifer.computeSubstance(x, y, z, density);
            const scalarState = substance ?? this.defaultBlock;
            const scalarScheduleFluidUpdate =
                substance !== undefined && substance !== AIR && aquifer.shouldScheduleFluidUpdate();
            if (scalarState !== expectedState || scalarScheduleFluidUpdate !== expectedScheduleFluidUpdate) {
                throw new WorldgenErrors.SkippedCellMismatch({
                    x,
                    y,
                    z,
                    expectedState,
                    expectedScheduleFluidUpdate,
                    scalarState,
                    scalarScheduleFluidUpdate
                });
            }
        } finally {
            this.context.interpolationBuffersEnabled = bufferingBeforeSample;
        }
    }

    /**
     * Generates one column from the top of the dimension down to its floor.
     *
     * @returns One entry per y level, ordered from `minBlockY` upward.
     */
    public column(x: number, z: number): ColumnBlock[] {
        const minY = this.volume.minBlockY;
        const height = this.volume.maxBlockY - minY + 1;
        const column: ColumnBlock[] = new Array(height);
        this.forEachColumnBlock(x, z, (y, state, scheduleFluidUpdate) => {
            column[y - minY] = { state, scheduleFluidUpdate };
        });
        return column;
    }

    /**
     * Generates every column of the chunk.
     *
     * @returns A 16 by 16 grid indexed as `[localZ][localX]`, each entry a column ordered from
     *   `minBlockY` upward.
     */
    public fill(): ColumnBlock[][][] {
        const grid: ColumnBlock[][][] = [];
        for (let localZ = 0; localZ < CHUNK_SIZE; localZ++) {
            const row: ColumnBlock[][] = [];
            for (let localX = 0; localX < CHUNK_SIZE; localX++) {
                row.push(this.column(this.volume.minBlockX + localX, this.volume.minBlockZ + localZ));
            }
            grid.push(row);
        }
        return grid;
    }

    /** How many cells of one size the extent `[min, max]` touches. */
    private cellSpan(min: number, max: number, size: number): number {
        return Math.floor(max / size) - Math.floor(min / size) + 1;
    }
}
