import { describe, expect, it } from 'vitest';

import { canCriticalAttack } from './criticalHit';

describe('canCriticalAttack', () => {
    const falling = { onGround: false, fallDistance: 1.2, flying: false, sprinting: false, effects: [] };

    it('lets a falling player land a critical hit, but not a sprinting or blinded one', () => {
        expect(canCriticalAttack(falling)).toBe(true);
        expect(canCriticalAttack({ ...falling, sprinting: true })).toBe(false);
        expect(canCriticalAttack({ ...falling, effects: [{ id: 'minecraft:blindness' }] })).toBe(false);
        expect(canCriticalAttack({ ...falling, onGround: true })).toBe(false);
    });
});
