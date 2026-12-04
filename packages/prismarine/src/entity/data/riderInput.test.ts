import { describe, expect, it } from 'vitest';

import { moveIntentOf } from './riderInput';

const keys = (held: Partial<Record<'forward' | 'backward' | 'left' | 'right', boolean>>) => ({
    forward: false,
    backward: false,
    left: false,
    right: false,
    ...held
});

describe("a player's movement keys", () => {
    it('point the way the player faces, south at a yaw of 0 and west at 90', () => {
        const south = moveIntentOf(keys({ forward: true }), 0);
        const west = moveIntentOf(keys({ forward: true }), 90);

        expect(south.x).toBeCloseTo(0, 12);
        expect(south.z).toBeCloseTo(1, 12);
        expect(west.x).toBeCloseTo(-1, 12);
        expect(west.z).toBeCloseTo(0, 12);
    });

    it('are one long on a diagonal, and nothing when opposite keys cancel', () => {
        const diagonal = moveIntentOf(keys({ forward: true, left: true }), 0);

        expect(Math.hypot(diagonal.x, diagonal.z)).toBeCloseTo(1, 12);
        expect(moveIntentOf(keys({ forward: true, backward: true }), 0)).toEqual({ x: 0, z: 0 });
    });
});
