import type { Definition } from '@jsprismarine/packs';
import { describe, expect, it } from 'vitest';

import { buildContentTags } from '../content/tags';
import { breaksAFall, isUnderwater } from './Environment';

const tagFile = (identifier: string, values: readonly string[]): readonly [string, Definition] => [
    identifier,
    { identifier, registry: 'tags', pack: 'vanilla', path: `data/${identifier}.json`, data: { values } }
];

const CLIMBABLE_TAGS = buildContentTags(
    new Map([
        tagFile('block/minecraft:climbable', [
            'minecraft:ladder',
            'minecraft:vine',
            'minecraft:scaffolding',
            'minecraft:twisting_vines',
            'minecraft:twisting_vines_plant',
            'minecraft:weeping_vines',
            'minecraft:weeping_vines_plant',
            'minecraft:cave_vines',
            'minecraft:cave_vines_plant'
        ])
    ])
);

describe('breaksAFall', () => {
    it('catches anything that lands in a liquid', () => {
        // A bucket of water at the bottom of a drop is the standard way down.
        expect(breaksAFall('minecraft:water', CLIMBABLE_TAGS)).toBe(true);
        expect(breaksAFall('minecraft:flowing_water', CLIMBABLE_TAGS)).toBe(true);
        expect(breaksAFall('minecraft:lava', CLIMBABLE_TAGS)).toBe(true);
    });

    it('catches the blocks Java lets a body climb via #minecraft:climbable, excluding glow lichen and hanging roots', () => {
        // Java's `#minecraft:climbable` block tag, which `LivingEntity.onClimbable` reads.
        for (const climbable of [
            'minecraft:ladder',
            'minecraft:vine',
            'minecraft:scaffolding',
            'minecraft:twisting_vines',
            'minecraft:weeping_vines',
            'minecraft:cave_vines',
            'minecraft:cave_vines_head_with_berries',
            'minecraft:cave_vines_body_with_berries'
        ]) {
            expect(breaksAFall(climbable, CLIMBABLE_TAGS), climbable).toBe(true);
        }
        // Glow lichen, hanging roots and chains are in the climbing block family, not Java's tag.
        expect(breaksAFall('minecraft:glow_lichen', CLIMBABLE_TAGS)).toBe(false);
        expect(breaksAFall('minecraft:hanging_roots', CLIMBABLE_TAGS)).toBe(false);
        expect(breaksAFall('minecraft:chain', CLIMBABLE_TAGS)).toBe(false);
        // Without content tags, climbable blocks are not matched while liquids and fall breakers still are.
        expect(breaksAFall('minecraft:ladder', undefined)).toBe(false);
        expect(breaksAFall('minecraft:water', undefined)).toBe(true);
        expect(breaksAFall('minecraft:web', undefined)).toBe(true);
    });

    it('catches a cobweb, which the old list spelled wrong', () => {
        // The set named `minecraft:cobweb`, which is not a palette identifier, so nothing ever
        // matched it and every fall into a web hurt.
        expect(breaksAFall('minecraft:web', CLIMBABLE_TAGS)).toBe(true);
    });

    it('catches the blocks whose Java fallOn deals no damage', () => {
        expect(breaksAFall('minecraft:slime', CLIMBABLE_TAGS)).toBe(true);
        expect(breaksAFall('minecraft:powder_snow', CLIMBABLE_TAGS)).toBe(true);
        expect(breaksAFall('minecraft:sweet_berry_bush', CLIMBABLE_TAGS)).toBe(true);
    });

    it('leaves hay, honey and a bed to soften a fall rather than cancel it', () => {
        expect(breaksAFall('minecraft:hay_block', CLIMBABLE_TAGS)).toBe(false);
        expect(breaksAFall('minecraft:honey_block', CLIMBABLE_TAGS)).toBe(false);
        expect(breaksAFall('minecraft:bed', CLIMBABLE_TAGS)).toBe(false);
    });

    it('does not catch an ordinary floor', () => {
        expect(breaksAFall('minecraft:stone', CLIMBABLE_TAGS)).toBe(false);
        expect(breaksAFall('minecraft:grass_block', CLIMBABLE_TAGS)).toBe(false);
        expect(breaksAFall('minecraft:oak_leaves', CLIMBABLE_TAGS)).toBe(false);
        expect(breaksAFall('minecraft:air', CLIMBABLE_TAGS)).toBe(false);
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
