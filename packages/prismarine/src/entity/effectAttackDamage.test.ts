import { describe, expect, it } from 'vitest';

import { effectAttackDamage } from './effectAttackDamage';

describe('effectAttackDamage', () => {
    it('adds 3 a level of strength and takes 4 a level of weakness', () => {
        expect(effectAttackDamage([{ id: 'minecraft:strength', amplifier: 1 }])).toBe(6);
        expect(effectAttackDamage([{ id: 'minecraft:weakness', amplifier: 0 }])).toBe(-4);
        expect(
            effectAttackDamage([
                { id: 'minecraft:strength', amplifier: 0 },
                { id: 'minecraft:weakness', amplifier: 0 },
                { id: 'minecraft:speed', amplifier: 3 }
            ])
        ).toBe(-1);
    });
});
