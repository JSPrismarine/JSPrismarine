import { isRecord } from './isRecord';

/** Whether a value is a plain `{ x, y, z }` of numbers, as a saved or parsed position is. */
export const isPosition = (value: unknown): value is { readonly x: number; readonly y: number; readonly z: number } =>
    isRecord(value) && typeof value.x === 'number' && typeof value.y === 'number' && typeof value.z === 'number';
