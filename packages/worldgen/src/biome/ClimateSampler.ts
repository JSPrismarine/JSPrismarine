import type { DensityFunctionNode } from '../density/DensityFunction';
import { densityInputsOf } from '../density/DensityFunction';
import { SampleContext } from '../density/SampleContext';
import { quartToBlock } from '../math';
import type { RandomState } from '../RandomState';
import type { ClimateColumn, ClimateTargetPoint } from './Climate';
import { climateTarget, quantizeClimateCoord } from './Climate';

/**
 * The six climate slots of the noise router, sampled at a biome cell.
 *
 * Biome cells are 4 by 4 by 4 blocks, so a sampler takes quart coordinates and multiplies by
 * four before it reaches the density functions. The end biome source is the one caller that
 * also needs a raw block-coordinate sample, which {@link ClimateSampler.erosion} gives it.
 */
export interface ClimateSampler {
    /** Samples all six climate functions at one biome cell. */
    sample(quartX: number, quartY: number, quartZ: number): ClimateTargetPoint;
    /** Samples the erosion function at one block position. */
    erosion(x: number, y: number, z: number): number;
    /**
     * Builds a sampler of whole columns of `cells` cells from `minQuartY` up, or answers undefined
     * where a function other than depth reads y, so a column has no one climate. The sampler reuses
     * the column it returns.
     */
    columns?(minQuartY: number, cells: number): ClimateColumnSampler | undefined;
}

/** Samples one column of biome cells, whose values the next call overwrites. */
export type ClimateColumnSampler = (quartX: number, quartZ: number) => ClimateColumn;

/**
 * Builds the climate sampler for a seed and a dimension.
 *
 * @param context - The memo slots the compiled density functions share. Pass a fresh one per
 *   region walked, or leave it out for an independent sampler.
 */
export const createClimateSampler = (randomState: RandomState, context = new SampleContext()): ClimateSampler => {
    const router = randomState.settings.noiseRouter;
    const temperature = createColumnSampler(randomState, router.temperature, context);
    const humidity = createColumnSampler(randomState, router.vegetation, context);
    const continentalness = createColumnSampler(randomState, router.continents, context);
    const erosion = createColumnSampler(randomState, router.erosion, context);
    const depth = randomState.densitySampler(router.depth);
    const weirdness = createColumnSampler(randomState, router.ridges, context);
    return {
        sample: (quartX, quartY, quartZ) => {
            const x = quartToBlock(quartX);
            const y = quartToBlock(quartY);
            const z = quartToBlock(quartZ);
            return climateTarget(
                temperature(x, y, z),
                humidity(x, y, z),
                continentalness(x, y, z),
                erosion(x, y, z),
                depth(context, x, y, z),
                weirdness(x, y, z)
            );
        },
        erosion: (x, y, z) => erosion(x, y, z),
        columns: (minQuartY, cells) => {
            const shared = [router.temperature, router.vegetation, router.continents, router.erosion, router.ridges];
            if (!shared.every((node) => randomState.isYIndependent(node))) return undefined;

            const heights = Int32Array.from({ length: cells }, (_, cell) => quartToBlock(minQuartY + cell));
            const depths = new Float64Array(cells);
            const sampleDepths = createDepthSampler(randomState, router.depth, context, heights);
            return (quartX, quartZ) => {
                const x = quartToBlock(quartX);
                const z = quartToBlock(quartZ);
                sampleDepths(x, z, depths);
                return {
                    temperature: quantizeClimateCoord(temperature(x, 0, z)),
                    humidity: quantizeClimateCoord(humidity(x, 0, z)),
                    continentalness: quantizeClimateCoord(continentalness(x, 0, z)),
                    erosion: quantizeClimateCoord(erosion(x, 0, z)),
                    weirdness: quantizeClimateCoord(weirdness(x, 0, z)),
                    depths
                };
            };
        }
    };
};

/**
 * Whether a tree holds an `interpolated` or `upscale` node. The weighted sum of equal samples can
 * miss their value by the last bit, so such a tree can differ between heights even where
 * {@link RandomState.isYIndependent} finds that none of its inputs reads y.
 */
const interpolates = (node: DensityFunctionNode, seen = new Set<DensityFunctionNode>()): boolean => {
    if (seen.has(node)) return false;
    seen.add(node);
    return (
        node.type === 'interpolated' ||
        node.type === 'upscale' ||
        densityInputsOf(node).some((input) => interpolates(input, seen))
    );
};

/**
 * Builds a sampler of a column's quantized depths at the given heights.
 *
 * The overworld's depth is a gradient along y plus an offset that every y of a column shares. The
 * gradient's values are then the same for all columns, and a column samples its offset once.
 * Quantizing rounds the sum to a float first, as the tree's own `add` does. Any other function is
 * sampled at every height.
 */
const createDepthSampler = (
    randomState: RandomState,
    node: DensityFunctionNode,
    context: SampleContext,
    heights: Int32Array
): ((x: number, z: number, depths: Float64Array) => void) => {
    if (
        node.type === 'add' &&
        node.left.type === 'gradient' &&
        node.left.axis === 'y' &&
        randomState.isYIndependent(node.right) &&
        !interpolates(node.right)
    ) {
        const gradient = randomState.sampler(node.left);
        const levels = Float64Array.from(heights, (y) => gradient(context, 0, y, 0));
        const offset = randomState.densitySampler(node.right);
        return (x, z, depths) => {
            const base = offset(context, x, 0, z);
            for (let cell = 0; cell < levels.length; cell++) depths[cell] = quantizeClimateCoord(levels[cell]! + base);
        };
    }

    const depth = randomState.densitySampler(node);
    return (x, z, depths) => {
        for (let cell = 0; cell < heights.length; cell++) {
            depths[cell] = quantizeClimateCoord(depth(context, x, heights[cell]!, z));
        }
    };
};

const CLIMATE_COLUMN_CACHE_SIDE = 32;
const CLIMATE_COLUMN_CACHE_SHIFT = Math.log2(CLIMATE_COLUMN_CACHE_SIDE);
const CLIMATE_COLUMN_CACHE_SLOTS = CLIMATE_COLUMN_CACHE_SIDE * CLIMATE_COLUMN_CACHE_SIDE;

/** Stores one climate function's values for the current horizontal columns. */
const createColumnSampler = (
    randomState: RandomState,
    node: Parameters<RandomState['sampler']>[0],
    context: SampleContext
): ((x: number, y: number, z: number) => number) => {
    const sampler = randomState.densitySampler(node);
    if (!randomState.isYIndependent(node)) return (x, y, z) => sampler(context, x, y, z);

    const keyX = new Float64Array(CLIMATE_COLUMN_CACHE_SLOTS);
    const keyZ = new Float64Array(CLIMATE_COLUMN_CACHE_SLOTS);
    const values = new Float64Array(CLIMATE_COLUMN_CACHE_SLOTS);
    const filled = new Uint8Array(CLIMATE_COLUMN_CACHE_SLOTS);

    return (x, _y, z) => {
        const slot =
            (x & (CLIMATE_COLUMN_CACHE_SIDE - 1)) |
            ((z & (CLIMATE_COLUMN_CACHE_SIDE - 1)) << CLIMATE_COLUMN_CACHE_SHIFT);
        if (filled[slot] === 1 && keyX[slot] === x && keyZ[slot] === z) return values[slot] ?? 0;

        // Y-independent trees are evaluated at Java's y=0 slice; exact X/Z keys make collisions recompute.
        const value = sampler(context, x, 0, z);
        keyX[slot] = x;
        keyZ[slot] = z;
        values[slot] = value;
        filled[slot] = 1;
        return value;
    };
};
