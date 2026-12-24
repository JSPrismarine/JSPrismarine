import type {
    NativeAquiferSource,
    NativeDensityProgram,
    NativeTerrain,
    NativeTerrainBlocks
} from '@jsprismarine/native-worldgen';
import { NativeCellProgram, NativeFluid } from '@jsprismarine/native-worldgen';

import type { CellProgram } from '../density/cellProgram';
import type { DensityFunctionNode } from '../density/DensityFunction';
import type { PointProgramHooks } from '../density/pointProgram';
import { setsReachedHook } from '../density/pointProgram';
import type { SampleContext } from '../density/SampleContext';
import { XoroshiroPositionalRandomFactory } from '../random/XoroshiroRandomSource';
import type { RandomState } from '../RandomState';
import type { AquiferVolume } from './Aquifer';
import { AQUIFER_SEED } from './Aquifer';
import { AIR, LAVA, WATER } from './FluidPicker';

/** One chunk's terrain, in buffers the next chunk's terrain on this thread is written over. */
export interface ChunkTerrain extends NativeTerrainBlocks {
    /** The block each of {@link NativeTerrainBlocks.codes} stands for: distinct, and none of them air. */
    readonly names: readonly string[];
}

/**
 * One dimension's terrain in the native library, which fills a whole chunk in one call with the
 * blocks and the fluid ticks `ChunkSampler`'s cell walk gives, in the same order.
 *
 * The library runs the final density, the inputs its cells interpolate and the noise aquifer
 * without coming back to TypeScript. What it keeps between chunks depends on the seed and the
 * position alone, so one kernel serves every chunk of a {@link RandomState}.
 */
export class TerrainKernel {
    public constructor(
        private readonly terrain: NativeTerrain,
        private readonly program: CellProgram,
        /** The hooks each of the terrain's point programs reaches, which it answers neutrally. */
        private readonly hooks: readonly PointProgramHooks[],
        /** The block each {@link NativeFluid} code stands for. */
        private readonly blockNames: readonly string[]
    ) {}

    /**
     * Fills one chunk, from `minY` up over `height` rows.
     *
     * @param context - The chunk's hooks. The beardifier is read from its volume.
     * @param volume - The chunk's extent.
     * @returns The terrain, or undefined where the context sets a hook only TypeScript samples.
     */
    public fill(context: SampleContext, volume: AquiferVolume, minY: number, height: number): ChunkTerrain | undefined {
        if (this.program.blendHookSet(context)) return undefined;
        for (const hooks of this.hooks) if (setsReachedHook(hooks, context)) return undefined;
        const { minBlockX, minBlockZ } = volume;
        const beard = context.beardifier === undefined ? undefined : context.beardifierVolume;
        if (
            context.beardifier !== undefined &&
            (beard?.minX !== minBlockX || beard.minZ !== minBlockZ || beard.sizeXz !== volume.maxBlockX - minBlockX + 1)
        ) {
            return undefined;
        }

        const blocks = this.terrain.fill(minBlockX, minBlockZ, minY, height, beard);
        return { ...blocks, names: blocks.codes.map((code) => this.blockNames[code]!) };
    }
}

const kernels = new WeakMap<RandomState, TerrainKernel | null>();

/**
 * The terrain kernel of a dimension, built on first use; or undefined where the library does not
 * load on this thread or has no form of one of the functions the terrain reads.
 *
 * @param program - The final density's cell program, whose cells divide a chunk and the dimension's
 *   height evenly.
 */
export const terrainKernelOf = (randomState: RandomState, program: CellProgram): TerrainKernel | undefined => {
    let kernel = kernels.get(randomState);
    if (kernel === undefined) {
        kernel = createTerrainKernel(randomState, program) ?? null;
        kernels.set(randomState, kernel);
    }
    return kernel ?? undefined;
};

const createTerrainKernel = (randomState: RandomState, program: CellProgram): TerrainKernel | undefined => {
    const { native: library, settings } = randomState;
    const cells = program.native;
    const inputs = nativeProgramsOf(randomState, program.cellInputs);
    if (library === undefined || inputs === undefined || !(cells instanceof NativeCellProgram)) return undefined;
    const inputHooks = hooksOf(randomState, program.cellInputs);
    // A cell walk fills the cells of an input that interpolates again into buffers, whose last bits
    // are not those of the program's single samples.
    if (inputHooks.some((hooks) => hooks.interpolated)) return undefined;

    const aquifers = settings.aquifers;
    const aquiferNodes =
        aquifers === undefined
            ? []
            : [
                  aquifers.barrierNoise,
                  aquifers.fluidLevelFloodednessNoise,
                  aquifers.fluidLevelSpreadNoise,
                  aquifers.lavaNoise,
                  aquifers.exclusion,
                  aquifers.surfaceLevel
              ];
    const aquifer = aquifers === undefined ? undefined : aquiferSourceOf(randomState, aquiferNodes);
    if (aquifers !== undefined && aquifer === undefined) return undefined;

    const { defaultFluid, defaultBlock } = settings;
    const codeOf = (block: string): number => {
        if (block === AIR) return NativeFluid.air;
        if (block === WATER) return NativeFluid.water;
        if (block === LAVA) return NativeFluid.lava;
        return block === defaultFluid ? NativeFluid.other : NativeFluid.none;
    };
    const terrain = library.createTerrain({
        cells,
        inputs,
        aquifer,
        minY: settings.noiseSettings.minY,
        height: settings.noiseSettings.height,
        seaLevel: settings.seaLevel,
        defaultFluid: codeOf(defaultFluid),
        defaultBlock: codeOf(defaultBlock)
    });
    return new TerrainKernel(
        terrain,
        program,
        [...inputHooks, ...hooksOf(randomState, aquiferNodes)],
        [AIR, WATER, LAVA, defaultFluid, defaultBlock]
    );
};

/** The aquifer's programs and seed, or undefined where the library has no form of one of them. */
const aquiferSourceOf = (
    randomState: RandomState,
    nodes: readonly DensityFunctionNode[]
): NativeAquiferSource | undefined => {
    const factory = randomState.randomFactory(AQUIFER_SEED);
    const programs = nativeProgramsOf(randomState, nodes);
    if (programs === undefined || !(factory instanceof XoroshiroPositionalRandomFactory)) return undefined;
    return { programs, seedLanes: factory.seedLanes };
};

/** The native program of every node, or undefined where one of them has none. */
const nativeProgramsOf = (
    randomState: RandomState,
    nodes: readonly DensityFunctionNode[]
): NativeDensityProgram[] | undefined => {
    const programs: NativeDensityProgram[] = [];
    for (const node of nodes) {
        const program = randomState.nativeProgram(node);
        if (program === undefined) return undefined;
        programs.push(program);
    }
    return programs;
};

const hooksOf = (randomState: RandomState, nodes: readonly DensityFunctionNode[]): PointProgramHooks[] =>
    nodes.flatMap((node) => randomState.nativeHooks(node) ?? []);
