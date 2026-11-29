import { describe, expect, it } from 'vitest';

import { betweenClosed } from './support';

describe('betweenClosed', () => {
    it("walks x fastest, then y, then z, as Java's BlockPos.betweenClosed does", () => {
        expect([...betweenClosed({ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 })]).toEqual([
            { x: 0, y: 0, z: 0 },
            { x: 1, y: 0, z: 0 },
            { x: 0, y: 1, z: 0 },
            { x: 1, y: 1, z: 0 },
            { x: 0, y: 0, z: 1 },
            { x: 1, y: 0, z: 1 },
            { x: 0, y: 1, z: 1 },
            { x: 1, y: 1, z: 1 }
        ]);
    });

    it('takes the smaller and the larger of each pair of corners', () => {
        expect([...betweenClosed({ x: 1, y: 5, z: 0 }, { x: 0, y: 4, z: 0 })]).toEqual([
            { x: 0, y: 4, z: 0 },
            { x: 1, y: 4, z: 0 },
            { x: 0, y: 5, z: 0 },
            { x: 1, y: 5, z: 0 }
        ]);
    });
});
