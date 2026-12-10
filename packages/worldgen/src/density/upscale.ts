/**
 * 26.4's `upscale` and `domain_warp` density functions, sampled one block at a time.
 *
 * The vanilla `upscale`, linear on every axis with equal x and z cells, never reaches this module:
 * the parser reads it as `interpolated`, which keeps the chunk sampler's cell buffers. These
 * samplers serve every other shape a datapack can write.
 */
import { ROUNDING_MTH_TRIG } from '@jsprismarine/math/javaMth';

import { f32, floorDiv, floorMod, javaIntCast } from '../math';
import { cube, square } from './arithmetic';
import type { DensitySampler } from './compile';
import type { UpscaleAxis, UpscaleMode } from './DensityFunction';

/**
 * The largest `cell_size` 26.4's `UpscaleFunction.Axis.CODEC` accepts. The smallest is 1.
 *
 * @javaSource UpscaleFunction$Axis.CODEC
 */
export const MAX_UPSCALE_CELL_SIZE = 64;

/** Which input samples a mode reads around a block, from 26.4's `UpscaleFunction.Mode`. */
interface UpscaleModeShape {
    /** How many samples it reads below the block's cell. */
    readonly before: number;
    /** How many samples it reads above the block's cell origin. */
    readonly after: number;
    /** Whether a block on a sample takes the input's value there unchanged. */
    readonly exactOnVertex: boolean;
}

/**
 * Every `upscale` mode, with the samples it reads, as 26.4's `UpscaleFunction.Mode` lists them.
 *
 * @javaSource UpscaleFunction$Mode.CODEC
 */
export const UPSCALE_MODES: Readonly<Record<UpscaleMode, UpscaleModeShape>> = {
    nearest_neighbor: { before: 0, after: 0, exactOnVertex: true },
    interpolate_linear: { before: 0, after: 1, exactOnVertex: true },
    interpolate_cosine: { before: 0, after: 1, exactOnVertex: true },
    interpolate_cubic: { before: 1, after: 2, exactOnVertex: true },
    // The B-spline smooths through its samples rather than passing through them.
    b_spline_cubic: { before: 1, after: 2, exactOnVertex: false }
};

const sampleCount = (mode: UpscaleMode): number => UPSCALE_MODES[mode].before + 1 + UPSCALE_MODES[mode].after;

const PI_F = f32(Math.PI);

/**
 * 26.4's `Ease.inOutSine`, which reads `Mth.cos`'s table. `upscale` exists only from 26.4 on, so
 * it always takes 26.4's rounding lookup.
 *
 * @javaSource Ease.inOutSine
 */
const inOutSine = (alpha: number): number => f32(-f32(ROUNDING_MTH_TRIG.cos(f32(PI_F * alpha)) - 1) / 2);

/**
 * The weights one mode gives its samples at `alpha` through a cell, in 26.4's
 * `Upscaler.Coefficients.compute` arithmetic, each step rounded to `float`.
 *
 * @javaSource Upscaler$Coefficients.compute
 * @javaSource Upscaler$Coefficients.interpolateCubic
 * @javaSource Upscaler$Coefficients.cubicBSpline
 */
const weightsAt = (mode: UpscaleMode, alpha: number): number[] => {
    switch (mode) {
        case 'nearest_neighbor':
            return [1];
        case 'interpolate_linear':
            return [f32(1 - alpha), alpha];
        case 'interpolate_cosine': {
            const eased = inOutSine(alpha);
            return [f32(1 - eased), eased];
        }
        case 'interpolate_cubic': {
            const alpha2 = square(alpha);
            const alpha3 = cube(alpha);
            return [
                f32(f32(f32(-0.5 * alpha3) + alpha2) - f32(0.5 * alpha)),
                f32(f32(f32(1.5 * alpha3) - f32(2.5 * alpha2)) + 1),
                f32(f32(f32(-1.5 * alpha3) + f32(2 * alpha2)) + f32(0.5 * alpha)),
                f32(f32(0.5 * alpha3) - f32(0.5 * alpha2))
            ];
        }
        case 'b_spline_cubic': {
            const alpha2 = square(alpha);
            const alpha3 = cube(alpha);
            return [
                f32(cube(f32(1 - alpha)) / 6),
                f32(f32(f32(f32(3 * alpha3) - f32(6 * alpha2)) + 4) / 6),
                f32(f32(f32(f32(f32(-3 * alpha3) + f32(3 * alpha2)) + f32(3 * alpha)) + 1) / 6),
                f32(alpha3 / 6)
            ];
        }
    }
};

/**
 * The weights of every block offset through a cell, flattened: offset `i`'s weights start at
 * `i * sampleCount(mode)`. 26.4's `Upscaler.Coefficients.computeTable` takes `alpha` as
 * `(float) i / cellSize`.
 *
 * @javaSource Upscaler$Coefficients.computeTable
 */
const weightTable = (axis: UpscaleAxis): Float64Array => {
    const rows: number[] = [];
    for (let offset = 0; offset < axis.cellSize; offset++)
        rows.push(...weightsAt(axis.mode, f32(offset / axis.cellSize)));
    return Float64Array.from(rows);
};

/**
 * One weighted sum of 26.4's `Upscaler.Coefficients.multiply`: `count` weights from `table` at
 * `row`, against `samples` from `start`, `stride` apart, summed left to right in `float`.
 *
 * @javaSource Upscaler$Coefficients$Nearest.multiply
 * @javaSource Upscaler$Coefficients$Linear.multiply
 * @javaSource Upscaler$Coefficients$Cubic.multiply
 */
const weigh = (
    table: Float64Array,
    row: number,
    count: number,
    samples: Float64Array,
    start: number,
    stride: number
): number => {
    // `Nearest.multiply` returns the sample without multiplying it.
    if (count === 1) return samples[start] ?? 0;
    let sum = f32((table[row] ?? 0) * (samples[start] ?? 0));
    for (let k = 1; k < count; k++) {
        sum = f32(sum + f32((table[row + k] ?? 0) * (samples[start + k * stride] ?? 0)));
    }
    return sum;
};

/**
 * Samples an `upscale` node at one block, as 26.4's `UpscaleFunction.NearestNeighborSampler` and
 * `UpscaleFunction.Sampler` `sampleValue` do. A block on a sample of every axis whose mode keeps
 * vertex values reads the input there; any other reads the samples around it and weighs them by
 * x, then z, then y, as `PolymorphicUpscaler.upscaleValue` does.
 *
 * Input samples sit on a lattice `cellSize` blocks apart per axis and are shared between nearby
 * blocks, so they go through the context's corner cache for `cacheId`, keyed by lattice index.
 *
 * Java's chunk fill, `PolymorphicUpscaler.doUpscale`, computes a linear y axis, and a linear z
 * axis over a nearest y axis, as `v0 + ((v1 - v0) * (1f / cellSize)) * i` rather than weighing
 * the two samples, which parts from `sampleValue` in the last bit at some blocks. While the context
 * fills interpolation buffers, as the chunk sampler's terrain fill does, these samplers take the
 * fill's arithmetic. Both paths read the input samples as a volume, as `sampleValue` does through
 * `input.sampleVolume`, so a nested `upscale` or `interpolated` input gives its fill's values
 * there. Outside a fill, a block on a sample of every exact axis reads the input at that block, and
 * any other block takes `sampleValue`'s weighted value.
 *
 * @javaSource UpscaleFunction$NearestNeighborSampler.sampleValue
 * @javaSource UpscaleFunction$Sampler.sampleValue
 * @javaSource PolymorphicUpscaler.upscaleValue
 * @javaSource PolymorphicUpscaler.fillCellZy
 * @javaSource PolymorphicUpscaler.fillCellY
 * @javaSee PolymorphicUpscaler.doUpscale
 * @javaVerified vectors
 */
export const upscaleSampler = (
    input: DensitySampler,
    x: UpscaleAxis,
    y: UpscaleAxis,
    z: UpscaleAxis,
    cacheId: number
): DensitySampler => {
    const cellX = x.cellSize;
    const cellY = y.cellSize;
    const cellZ = z.cellSize;

    if (x.mode === 'nearest_neighbor' && y.mode === 'nearest_neighbor' && z.mode === 'nearest_neighbor') {
        return (context, blockX, blockY, blockZ) => {
            const latticeX = floorDiv(blockX, cellX);
            const latticeY = floorDiv(blockY, cellY);
            const latticeZ = floorDiv(blockZ, cellZ);
            return context
                .cornerCache(cacheId)
                .getOrCompute(
                    context,
                    input,
                    latticeX,
                    latticeY,
                    latticeZ,
                    latticeX * cellX,
                    latticeY * cellY,
                    latticeZ * cellZ
                );
        };
    }

    const countX = sampleCount(x.mode);
    const countY = sampleCount(y.mode);
    const countZ = sampleCount(z.mode);
    const beforeX = UPSCALE_MODES[x.mode].before;
    const beforeY = UPSCALE_MODES[y.mode].before;
    const beforeZ = UPSCALE_MODES[z.mode].before;
    const exactOnVertex =
        UPSCALE_MODES[x.mode].exactOnVertex &&
        UPSCALE_MODES[y.mode].exactOnVertex &&
        UPSCALE_MODES[z.mode].exactOnVertex;
    const weightsX = weightTable(x);
    const weightsY = weightTable(y);
    const weightsZ = weightTable(z);
    // `fillCellY` and `fillCellZy` step these two shapes by the index instead of weighing them.
    const fillStepsY = y.mode === 'interpolate_linear';
    const fillStepsZ = z.mode === 'interpolate_linear' && y.mode === 'nearest_neighbor';
    const inverseCellY = f32(1 / cellY);
    const inverseCellZ = f32(1 / cellZ);
    // Laid out as Java's sample volume is: x outermost, then z, then y.
    const strideX = countZ * countY;
    const samples = new Float64Array(countX * strideX);
    const samplesX = new Float64Array(strideX);
    const samplesZ = new Float64Array(countY);

    return (context, blockX, blockY, blockZ) => {
        const xInCell = floorMod(blockX, cellX);
        const yInCell = floorMod(blockY, cellY);
        const zInCell = floorMod(blockZ, cellZ);
        const filling = context.interpolationBuffersEnabled;
        // `sampleValue` reads the input at the block itself here; a fill weighs the samples.
        if (!filling && exactOnVertex && xInCell === 0 && yInCell === 0 && zInCell === 0) {
            return input(context, blockX, blockY, blockZ);
        }

        const cache = context.cornerCache(cacheId);
        const firstX = floorDiv(blockX, cellX) - beforeX;
        const firstY = floorDiv(blockY, cellY) - beforeY;
        const firstZ = floorDiv(blockZ, cellZ) - beforeZ;
        // Java reads the samples through `input.sampleVolume` on both paths.
        context.interpolationBuffersEnabled = true;
        try {
            let index = 0;
            for (let sampleX = firstX; sampleX < firstX + countX; sampleX++) {
                for (let sampleZ = firstZ; sampleZ < firstZ + countZ; sampleZ++) {
                    for (let sampleY = firstY; sampleY < firstY + countY; sampleY++) {
                        samples[index++] = cache.getOrCompute(
                            context,
                            input,
                            sampleX,
                            sampleY,
                            sampleZ,
                            sampleX * cellX,
                            sampleY * cellY,
                            sampleZ * cellZ
                        );
                    }
                }
            }
        } finally {
            context.interpolationBuffersEnabled = filling;
        }

        for (let i = 0; i < strideX; i++) samplesX[i] = weigh(weightsX, xInCell * countX, countX, samples, i, strideX);
        if (filling && fillStepsZ) {
            // A nearest y leaves one sample per z, so the two z samples sit side by side.
            const from = samplesX[0] ?? 0;
            const step = f32(f32((samplesX[1] ?? 0) - from) * inverseCellZ);
            samplesZ[0] = f32(from + f32(step * zInCell));
        } else {
            for (let i = 0; i < countY; i++) {
                samplesZ[i] = weigh(weightsZ, zInCell * countZ, countZ, samplesX, i, countY);
            }
        }
        if (filling && fillStepsY) {
            const from = samplesZ[0] ?? 0;
            const step = f32(f32((samplesZ[1] ?? 0) - from) * inverseCellY);
            return f32(from + f32(step * yInCell));
        }
        return weigh(weightsY, yInCell * countY, countY, samplesZ, 0, 1);
    };
};

/** The three offsets of a `domain_warp` node, compiled, or the whole blocks of constant ones. */
export type DomainWarpOffsets =
    | { readonly kind: 'constant'; readonly x: number; readonly y: number; readonly z: number }
    | {
          readonly kind: 'sampled';
          readonly x: DensitySampler;
          /** Undefined when the input ignores y, which then reads y as 0 and leaves this unsampled. */
          readonly y: DensitySampler | undefined;
          readonly z: DensitySampler;
      };

/**
 * Samples a `domain_warp` node at one block, as 26.4's `DomainWarpFunction` samplers'
 * `sampleValue` do: each offset is cast to `int`, which truncates toward zero, and added to the
 * block's coordinate with 32-bit wrapping.
 *
 * Java compiles three constant offsets into `ConstOffsetSampler`, and an input that ignores y
 * into `FlatXzSampler`, which never samples `offset_y` and reads the input at y 0. Both give the
 * same values as the general sampler; {@link DomainWarpOffsets} carries which one applies.
 *
 * @javaSource DomainWarpFunction$Sampler.sampleValue
 * @javaSource DomainWarpFunction$FlatXzSampler.sampleValue
 * @javaSource DomainWarpFunction$ConstOffsetSampler.sampleValue
 * @javaVerified vectors
 */
export const domainWarpSampler = (input: DensitySampler, offsets: DomainWarpOffsets): DensitySampler => {
    if (offsets.kind === 'constant') {
        const { x: dx, y: dy, z: dz } = offsets;
        return (context, x, y, z) => input(context, (x + dx) | 0, (y + dy) | 0, (z + dz) | 0);
    }
    const { x: offsetX, y: offsetY, z: offsetZ } = offsets;
    if (offsetY === undefined) {
        return (context, x, y, z) => {
            const dx = javaIntCast(offsetX(context, x, y, z));
            const dz = javaIntCast(offsetZ(context, x, y, z));
            return input(context, (x + dx) | 0, 0, (z + dz) | 0);
        };
    }
    return (context, x, y, z) => {
        const dx = javaIntCast(offsetX(context, x, y, z));
        const dy = javaIntCast(offsetY(context, x, y, z));
        const dz = javaIntCast(offsetZ(context, x, y, z));
        return input(context, (x + dx) | 0, (y + dy) | 0, (z + dz) | 0);
    };
};
