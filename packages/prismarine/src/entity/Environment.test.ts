import { describe, expect, it } from 'vitest';

import { breaksAFall, isUnderwater } from './Environment';

describe('breaksAFall', () => {
    it('catches anything that lands in a liquid', () => {
        // A bucket of water at the bottom of a drop is the standard way down.
        expect(breaksAFall('minecraft:water')).toBe(true);
        expect(breaksAFall('minecraft:flowing_water')).toBe(true);
        expect(breaksAFall('minecraft:lava')).toBe(true);
    });

    it('catches the blocks Java lets a body climb, not only the three that were listed', () => {
        // Java's `#minecraft:climbable` block tag, which `LivingEntity.onClimbable` reads.
        for (const climbable of [
            'minecraft:ladder',
            'minecraft:vine',
            'minecraft:scaffolding',
            'minecraft:twisting_vines',
            'minecraft:weeping_vines'
        ]) {
            expect(breaksAFall(climbable), climbable).toBe(true);
        }
        // A chain is no climbable in Java, so a body falls past it and lands hard.
        expect(breaksAFall('minecraft:chain')).toBe(false);
    });

    it('catches a cobweb, which the old list spelled wrong', () => {
        // The set named `minecraft:cobweb`, which is not a palette identifier, so nothing ever
        // matched it and every fall into a web hurt.
        expect(breaksAFall('minecraft:web')).toBe(true);
    });

    it('catches the blocks whose Java fallOn deals no damage', () => {
        expect(breaksAFall('minecraft:slime')).toBe(true);
        expect(breaksAFall('minecraft:powder_snow')).toBe(true);
        expect(breaksAFall('minecraft:sweet_berry_bush')).toBe(true);
    });

    it('leaves hay, honey and a bed to soften a fall rather than cancel it', () => {
        expect(breaksAFall('minecraft:hay_block')).toBe(false);
        expect(breaksAFall('minecraft:honey_block')).toBe(false);
        expect(breaksAFall('minecraft:bed')).toBe(false);
    });

    it('does not catch an ordinary floor', () => {
        expect(breaksAFall('minecraft:stone')).toBe(false);
        expect(breaksAFall('minecraft:grass_block')).toBe(false);
        expect(breaksAFall('minecraft:oak_leaves')).toBe(false);
        expect(breaksAFall('minecraft:air')).toBe(false);
    });
});

describe('isUnderwater', () => {
    it('is water, still or flowing', () => {
        expect(isUnderwater('minecraft:water')).toBe(true);
        expect(isUnderwater('minecraft:flowing_water')).toBe(true);
    });

    it('is not lava, which burns rather than drowns', () => {
        expect(isUnderwater('minecraft:lava')).toBe(false);
        expect(isUnderwater('minecraft:flowing_lava')).toBe(false);
        expect(isUnderwater('minecraft:air')).toBe(false);
    });
});
