import { describe, expect, it } from 'vitest';

import { FULL_CUBE, clipShape } from './shapeClip';

const ORIGIN = { x: 0, y: 0, z: 0 };

describe('clipShape', () => {
    it('meets a face the segment crosses between its ends, and names it', () => {
        expect(clipShape({ x: 0.5, y: 2, z: 0.5 }, { x: 0.5, y: 0.5, z: 0.5 }, ORIGIN, FULL_CUBE)).toEqual({
            at: 2 / 3,
            axis: 'y',
            lowFace: false
        });
        expect(clipShape({ x: -1, y: 0.5, z: 0.5 }, { x: 1, y: 0.5, z: 0.5 }, ORIGIN, FULL_CUBE)).toMatchObject({
            at: 0.5,
            axis: 'x',
            lowFace: true
        });
    });

    it('misses a face the segment only reaches at its end, as AABB.clipPoint wants it before', () => {
        expect(clipShape({ x: 0.5, y: 2, z: 0.5 }, { x: 0.5, y: 1, z: 0.5 }, ORIGIN, FULL_CUBE)).toBeUndefined();
    });

    it('misses a shape the segment leaves from its face', () => {
        expect(clipShape({ x: 0.5, y: 0, z: 0.5 }, { x: 0.5, y: -1, z: 0.5 }, ORIGIN, FULL_CUBE)).toBeUndefined();
    });

    it('meets a shape the segment starts inside at once, through the face it points away from', () => {
        expect(clipShape({ x: 0.5, y: 1, z: 0.5 }, { x: 0.5, y: 0, z: 0.5 }, ORIGIN, FULL_CUBE)).toEqual({
            at: 0.001,
            axis: 'y',
            lowFace: false
        });
    });

    it('meets a face crossed a hair past its edge, and nothing for a segment too short', () => {
        const edge = 1 + 5e-8;
        expect(clipShape({ x: edge, y: 2, z: 0.5 }, { x: edge, y: 0.5, z: 0.5 }, ORIGIN, FULL_CUBE)).toBeDefined();
        expect(clipShape({ x: 1.001, y: 2, z: 0.5 }, { x: 1.001, y: 0.5, z: 0.5 }, ORIGIN, FULL_CUBE)).toBeUndefined();
        expect(clipShape({ x: 0.5, y: 0.5, z: 0.5 }, { x: 0.5, y: 0.5001, z: 0.5 }, ORIGIN, FULL_CUBE)).toBeUndefined();
    });

    it('meets the nearest of several boxes, in the cell they are placed in', () => {
        const slabs = [
            [0, 0, 0, 1, 0.5, 1],
            [0, 0.75, 0, 1, 1, 1]
        ] as const;
        expect(
            clipShape({ x: 3.5, y: 2, z: 0.5 }, { x: 3.5, y: 0, z: 0.5 }, { x: 3, y: 0, z: 0 }, slabs)
        ).toMatchObject({
            at: 0.5
        });
    });
});
