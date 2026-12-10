/** The axis a `gradient` or `slice` function works along. */
export type Axis = 'x' | 'y' | 'z';

/** How a `gradient` function behaves outside its coordinate range. */
export type TilingMode = 'clamp_to_edge' | 'repeat' | 'mirrored_repeat';

/** The distance measure a `distance_to_point` function uses. */
export type DistanceMetric = 'euclidean' | 'euclidean_squared' | 'manhattan' | 'chebyshev';

/** The eleven single-input operators that take only `input`. */
export type UnaryDensityType =
    | 'abs'
    | 'cube'
    | 'half_negative'
    | 'log'
    | 'negate'
    | 'quarter_negative'
    | 'reciprocal'
    | 'sign'
    | 'sqrt'
    | 'square'
    | 'squeeze';

/** The six two-input operators that take `left` and `right`. */
export type BinaryDensityType = 'add' | 'div' | 'max' | 'min' | 'mul' | 'sub';

/** The four rounding operators that take `input` and `multiple`. */
export type RoundingDensityType = 'ceil' | 'floor' | 'round' | 'truncate';

/**
 * How a 26.4 `upscale` function fills the blocks between the input samples along one axis.
 * Each mode reads its own number of samples: one for `nearest_neighbor`, two for the linear and
 * cosine modes, and four for the cubic ones.
 */
export type UpscaleMode =
    'nearest_neighbor' | 'interpolate_linear' | 'interpolate_cosine' | 'interpolate_cubic' | 'b_spline_cubic';

/** One axis of a 26.4 `upscale` function: its mode and how many blocks apart its samples sit. */
export interface UpscaleAxis {
    readonly mode: UpscaleMode;
    /** The distance between two input samples along the axis, from 1 to 64 blocks. */
    readonly cellSize: number;
}

/** The three operators whose value comes from the chunk being generated, not from the data. */
export type ContextDensityType = 'beardifier' | 'blend_alpha' | 'blend_offset';

/** A cubic spline, either a fixed value or a curve over another density function. */
export type SplineNode =
    | { readonly kind: 'constant'; readonly value: number }
    | {
          readonly kind: 'multipoint';
          /** The density function whose value selects a point on the curve. */
          readonly coordinate: DensityFunctionNode;
          /** Knot positions along the coordinate, in ascending order. */
          readonly locations: readonly number[];
          /** The value at each knot, itself a spline so curves can nest. */
          readonly values: readonly SplineNode[];
          /** The slope used to extend the curve past each end knot. */
          readonly derivatives: readonly number[];
      };

/**
 * One node of a parsed density function tree.
 *
 * This mirrors the 44 types Java Edition 26.3 registers in
 * `minecraft:density_function_type`. 1.21's `flat_cache`, `cache_2d`,
 * `cache_all_in_cell`, `cache_once`, `y_clamped_gradient`, `shifted_noise`,
 * `weird_scaled_sampler`, `end_islands` and `old_blended_noise` either merged into the types
 * below or moved: caching became one value-neutral `cache`, the quantizing caches became
 * `slice` and `interpolated`, `shifted_noise` became `noise` with optional shift inputs, and
 * `y_clamped_gradient` became `gradient` with a tiling mode. 26.4 replaced `interpolated` with
 * `upscale` and added `domain_warp`.
 */
export type DensityFunctionNode =
    | { readonly type: 'constant'; readonly value: number }
    | { readonly type: ContextDensityType }
    | { readonly type: 'end_outer_islands' }
    | {
          readonly type: 'gradient';
          readonly axis: Axis;
          readonly tiling: TilingMode;
          readonly fromCoordinate: number;
          readonly toCoordinate: number;
          readonly fromValue: number;
          readonly toValue: number;
      }
    | {
          readonly type: 'noise';
          readonly noise: string;
          readonly xzScale: number;
          readonly yScale: number;
          readonly shiftX: DensityFunctionNode;
          readonly shiftY: DensityFunctionNode;
          readonly shiftZ: DensityFunctionNode;
      }
    | { readonly type: 'shift' | 'shift_a' | 'shift_b'; readonly noise: string }
    | {
          readonly type: 'old_blended_noise';
          readonly xzScale: number;
          readonly yScale: number;
          readonly xzFactor: number;
          readonly yFactor: number;
          readonly smearScaleMultiplier: number;
      }
    | {
          readonly type: 'distance_to_point';
          readonly point: readonly [number, number, number];
          readonly metric: DistanceMetric;
      }
    | { readonly type: 'blend_density' | 'cache'; readonly input: DensityFunctionNode }
    | { readonly type: UnaryDensityType; readonly input: DensityFunctionNode }
    | {
          readonly type: RoundingDensityType;
          readonly input: DensityFunctionNode;
          readonly multiple: DensityFunctionNode;
      }
    | { readonly type: BinaryDensityType; readonly left: DensityFunctionNode; readonly right: DensityFunctionNode }
    | { readonly type: 'clamp'; readonly input: DensityFunctionNode; readonly min: number; readonly max: number }
    | {
          readonly type: 'find_top_surface';
          readonly density: DensityFunctionNode;
          readonly upperBound: DensityFunctionNode;
          readonly lowerBound: number;
          readonly cellHeight: number;
      }
    | {
          readonly type: 'interpolated';
          readonly input: DensityFunctionNode;
          readonly cellSizeXz: number;
          readonly cellSizeY: number;
          /**
           * Set when the node is 26.4's vanilla `upscale` rather than 26.3's `interpolated`. It
           * keeps the cells but weighs the two samples on an axis as `(1 - a) * s0 + a * s1`,
           * x, then z, then y, where `interpolated` lerped `s0 + a * (s1 - s0)`; see
           * the `interpolated` case of `DensityFunctionCompiler.build`.
           */
          readonly upscale?: true;
      }
    | {
          /**
           * 26.4's general `upscale`. The parser reads the vanilla shape, linear on every axis with
           * equal x and z cells, as `interpolated` instead, so this holds every other shape.
           */
          readonly type: 'upscale';
          readonly input: DensityFunctionNode;
          readonly x: UpscaleAxis;
          readonly y: UpscaleAxis;
          readonly z: UpscaleAxis;
      }
    | {
          /** 26.4's `domain_warp`: the input sampled at the position moved by the three offsets. */
          readonly type: 'domain_warp';
          readonly input: DensityFunctionNode;
          readonly offsetX: DensityFunctionNode;
          readonly offsetY: DensityFunctionNode;
          readonly offsetZ: DensityFunctionNode;
      }
    | {
          readonly type: 'interval_select';
          readonly input: DensityFunctionNode;
          readonly thresholds: readonly number[];
          readonly functions: readonly DensityFunctionNode[];
      }
    | {
          readonly type: 'lerp';
          readonly alpha: DensityFunctionNode;
          readonly first: DensityFunctionNode;
          readonly second: DensityFunctionNode;
      }
    | { readonly type: 'pow'; readonly base: DensityFunctionNode; readonly exponent: DensityFunctionNode }
    | {
          readonly type: 'range_choice';
          readonly input: DensityFunctionNode;
          readonly minInclusive: number;
          readonly maxExclusive: number;
          readonly whenInRange: DensityFunctionNode;
          readonly whenOutOfRange: DensityFunctionNode;
      }
    | { readonly type: 'slice'; readonly axis: Axis; readonly coordinate: number; readonly input: DensityFunctionNode }
    | { readonly type: 'spline'; readonly spline: SplineNode };

/** The density functions a spline reads as the coordinates of its curves. */
const splineInputsOf = (spline: SplineNode, into: DensityFunctionNode[]): void => {
    if (spline.kind === 'constant') return;

    into.push(spline.coordinate);
    for (const value of spline.values) splineInputsOf(value, into);
};

/**
 * Lists the density functions a node reads, in the order its operands are written.
 *
 * That is every operand, every noise shift input and every spline coordinate, so a walk that
 * follows it reaches each node a sampler of the tree can evaluate. A node that reads nothing,
 * such as a constant or a noise with its own coordinates, lists none.
 */
export const densityInputsOf = (node: DensityFunctionNode): readonly DensityFunctionNode[] => {
    switch (node.type) {
        case 'constant':
        case 'beardifier':
        case 'blend_alpha':
        case 'blend_offset':
        case 'end_outer_islands':
        case 'gradient':
        case 'shift':
        case 'shift_a':
        case 'shift_b':
        case 'old_blended_noise':
        case 'distance_to_point':
            return [];
        case 'noise':
            return [node.shiftX, node.shiftY, node.shiftZ];
        case 'blend_density':
        case 'cache':
        case 'clamp':
        case 'interpolated':
        case 'slice':
        case 'upscale':
            return [node.input];
        case 'domain_warp':
            return [node.input, node.offsetX, node.offsetY, node.offsetZ];
        case 'abs':
        case 'cube':
        case 'half_negative':
        case 'log':
        case 'negate':
        case 'quarter_negative':
        case 'reciprocal':
        case 'sign':
        case 'sqrt':
        case 'square':
        case 'squeeze':
            return [node.input];
        case 'ceil':
        case 'floor':
        case 'round':
        case 'truncate':
            return [node.input, node.multiple];
        case 'add':
        case 'div':
        case 'max':
        case 'min':
        case 'mul':
        case 'sub':
            return [node.left, node.right];
        case 'find_top_surface':
            return [node.density, node.upperBound];
        case 'interval_select':
            return [node.input, ...node.functions];
        case 'lerp':
            return [node.alpha, node.first, node.second];
        case 'pow':
            return [node.base, node.exponent];
        case 'range_choice':
            return [node.input, node.whenInRange, node.whenOutOfRange];
        case 'spline': {
            const inputs: DensityFunctionNode[] = [];
            splineInputsOf(node.spline, inputs);
            return inputs;
        }
    }
};

/**
 * The node types a parsed tree can hold: the 44 operator names Java Edition 26.3 registers, in
 * registration order, then 26.4's `upscale` and `domain_warp`.
 */
export const DENSITY_FUNCTION_TYPES = [
    'constant',
    'blend_alpha',
    'blend_offset',
    'beardifier',
    'noise',
    'end_outer_islands',
    'distance_to_point',
    'gradient',
    'shift_a',
    'shift_b',
    'shift',
    'abs',
    'square',
    'cube',
    'sqrt',
    'half_negative',
    'quarter_negative',
    'reciprocal',
    'negate',
    'squeeze',
    'log',
    'sign',
    'floor',
    'round',
    'ceil',
    'truncate',
    'add',
    'sub',
    'mul',
    'div',
    'min',
    'max',
    'pow',
    'spline',
    'lerp',
    'clamp',
    'range_choice',
    'interval_select',
    'cache',
    'blend_density',
    'interpolated',
    'slice',
    'find_top_surface',
    'old_blended_noise',
    'upscale',
    'domain_warp'
] as const satisfies readonly DensityFunctionNode['type'][];
