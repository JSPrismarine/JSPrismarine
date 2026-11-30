import type { ItemStack } from '@jsprismarine/predicates';
import { describe, expect, it } from 'vitest';

import { VANILLA_ENCHANTMENT_TAGS, vanillaDefinitions } from '../test/fixtures';
import { costAt } from './definition';
import { grindstoneExperience, grindstoneResult } from './grindstone';
import { enchantmentsOf, repairCostOf, storedEnchantmentsOf } from './item';
import type { ItemView } from './item';
import { EnchantmentRegistry } from './registry';

const DURABILITY: Readonly<Record<string, number>> = {
    'minecraft:diamond_sword': 1561,
    'minecraft:iron_pickaxe': 250
};

const items: ItemView = { maxDamage: (stack) => DURABILITY[stack.id] ?? 0 };

const registry = new EnchantmentRegistry({ definitions: vanillaDefinitions(), tags: VANILLA_ENCHANTMENT_TAGS, items });

const stack = (
    id: string,
    options: {
        readonly count?: number;
        readonly damage?: number;
        readonly enchantments?: Readonly<Record<string, number>>;
        readonly stored?: Readonly<Record<string, number>>;
    } = {}
): ItemStack => {
    const components = new Map<string, unknown>();
    if (options.damage !== undefined) components.set('minecraft:damage', options.damage);
    if (options.enchantments !== undefined) components.set('minecraft:enchantments', { levels: options.enchantments });
    if (options.stored !== undefined) components.set('minecraft:stored_enchantments', { levels: options.stored });
    return { id, count: options.count ?? 1, components };
};

describe('a grindstone', () => {
    it('strips every enchantment but the curses, and prices the curses left as the next prior work', () => {
        const sword = stack('minecraft:diamond_sword', {
            damage: 100,
            enchantments: { 'minecraft:sharpness': 5, 'minecraft:vanishing_curse': 1 }
        });

        const result = grindstoneResult(registry, sword, undefined);

        expect(Object.fromEntries(enchantmentsOf(result!))).toEqual({ 'minecraft:vanishing_curse': 1 });
        expect(repairCostOf(result!)).toBe(1);
        expect(result!.components.get('minecraft:damage')).toBe(100);
    });

    it('turns an enchanted book left with no enchantment into a plain book', () => {
        const result = grindstoneResult(
            registry,
            undefined,
            stack('minecraft:enchanted_book', { stored: { 'minecraft:sharpness': 3 } })
        );

        expect(result?.id).toBe('minecraft:book');
        expect(storedEnchantmentsOf(result!).size).toBe(0);
    });

    it('merges two worn tools of one kind with both their durability and 5 % of the maximum', () => {
        const worn = () => stack('minecraft:iron_pickaxe', { damage: 200 });

        const result = grindstoneResult(registry, worn(), worn());

        // 50 left on each and 12 of the 250 besides leaves 112, so 138 damage.
        expect(result?.components.get('minecraft:damage')).toBe(138);
        expect(result?.count).toBe(1);
    });

    it('keeps the curses of both items it merges', () => {
        const result = grindstoneResult(
            registry,
            stack('minecraft:iron_pickaxe', { enchantments: { 'minecraft:efficiency': 4 } }),
            stack('minecraft:iron_pickaxe', { enchantments: { 'minecraft:vanishing_curse': 1 } })
        );

        expect(Object.fromEntries(enchantmentsOf(result!))).toEqual({ 'minecraft:vanishing_curse': 1 });
    });

    it('makes nothing of an unenchanted item, two kinds of item, or a stack of more than one', () => {
        expect(grindstoneResult(registry, stack('minecraft:iron_pickaxe'), undefined)).toBeUndefined();
        expect(
            grindstoneResult(registry, stack('minecraft:iron_pickaxe'), stack('minecraft:diamond_sword'))
        ).toBeUndefined();
        expect(
            grindstoneResult(
                registry,
                stack('minecraft:enchanted_book', { count: 2, stored: { 'minecraft:sharpness': 1 } }),
                undefined
            )
        ).toBeUndefined();
        expect(grindstoneResult(registry, undefined, undefined)).toBeUndefined();
    });

    it('gives back half the least enchanting cost of what it took off, rounded up, and a draw below that', () => {
        const sword = stack('minecraft:diamond_sword', {
            enchantments: { 'minecraft:sharpness': 5, 'minecraft:vanishing_curse': 1 }
        });
        const sharpness = registry.get('minecraft:sharpness');
        if (sharpness === undefined) throw new Error('the fixture declares no sharpness');
        const half = Math.ceil(costAt(sharpness.minCost, 5) / 2);
        const bounds: number[] = [];

        const experience = grindstoneExperience(registry, sword, undefined, (bound) => {
            bounds.push(bound);
            return bound - 1;
        });

        expect(bounds).toEqual([half]);
        expect(experience).toBe(half + half - 1);
        expect(grindstoneExperience(registry, stack('minecraft:iron_pickaxe'), undefined, () => 0)).toBe(0);
    });
});
