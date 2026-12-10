import type { DensityFunctionNode } from './DensityFunction';
import { densityInputsOf } from './DensityFunction';

/**
 * Whether a tree reaches an `interpolated` node in 26.4's `upscale` arithmetic. The native
 * library lerps as 26.3 did, so such a tree runs in TypeScript, and the tests that count native
 * runs leave it out (#4257).
 */
export const reachesUpscaleArithmetic = (node: DensityFunctionNode): boolean =>
    (node.type === 'interpolated' && node.upscale === true) || densityInputsOf(node).some(reachesUpscaleArithmetic);
