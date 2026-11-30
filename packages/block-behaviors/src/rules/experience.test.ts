import { describe, expect, it } from 'vitest';

import { oreFamily } from '../families/simple';
import { bindFamily, heldItem, silkTouchTool } from '../harness';

const at = { x: 0, y: 0, z: 0 };

/** The experience a diamond ore break left, with a given draw and break. */
const experienceOf = (draw: number, options: Parameters<ReturnType<typeof bindFamily>['breakBlock']>[1]): number => {
    const harness = bindFamily(oreFamily, 'minecraft:diamond_ore');
    harness.dimension.set(at, 'minecraft:diamond_ore');
    harness.dimension.queueRandom(draw);
    harness.breakBlock(at, options);
    return harness.dimension.entities
        .filter((entity) => entity.identifier === 'minecraft:xp_orb')
        .reduce((total, entity) => total + Number(entity.data?.['value'] ?? 0), 0);
};

describe('dropBlockExperience', () => {
    const pickaxe = heldItem('minecraft:iron_pickaxe');

    it("draws from the ore's range, 3 to 7 for diamond", () => {
        expect(experienceOf(0, { itemStack: pickaxe, dropsExperience: true })).toBe(3);
        expect(experienceOf(0.9999, { itemStack: pickaxe, dropsExperience: true })).toBe(7);
    });

    it('gives nothing to silk touch, a creative break or a break that drops nothing', () => {
        expect(experienceOf(0.9999, { itemStack: silkTouchTool(), dropsExperience: true })).toBe(0);
        expect(experienceOf(0.9999, { itemStack: pickaxe, dropsExperience: false })).toBe(0);
    });
});
