import { describe, expect, it } from 'vitest';

import type { FilterEntityView, FilterItemView } from '@jsprismarine/entities';

import { visibilityPercent } from './visibility';

/** A target view with the given flags, effects and worn items by slot. */
const target = (options: {
    readonly sneaking?: boolean;
    readonly effects?: readonly string[];
    readonly worn?: Readonly<Record<string, FilterItemView>>;
}): FilterEntityView => ({
    flag: (name) => (name === 'is_sneaking' ? options.sneaking === true : undefined),
    names: (name) => (name === 'has_mob_effect' ? (options.effects ?? []) : undefined),
    equipment: (slot) => options.worn?.[slot]
});

const item = (component?: unknown): FilterItemView => ({
    identifier: () => 'minecraft:zombie_head',
    component: (name) => (name === 'minecraft:mob_visibility' ? component : undefined)
});

describe('visibilityPercent', () => {
    it('sees a plain target whole, and a sneaking one at four fifths', () => {
        expect(visibilityPercent(target({}), 'minecraft:zombie')).toBe(1);
        expect(visibilityPercent(target({ sneaking: true }), 'minecraft:zombie')).toBeCloseTo(0.8);
    });

    it('sees an invisible target by the share of its armor it wears, never under a tenth', () => {
        const invisible = ['minecraft:invisibility'];
        expect(visibilityPercent(target({ effects: invisible }), undefined)).toBeCloseTo(0.07);
        const half = { head: item(), torso: item() };
        expect(visibilityPercent(target({ effects: invisible, worn: half }), undefined)).toBeCloseTo(0.35);
    });

    it("halves a zombie's view of a target wearing a zombie head, and no one else's", () => {
        const head = { head: item({ targeting_entity_types: 'minecraft:zombie', visibility: 0.5 }) };
        expect(visibilityPercent(target({ worn: head }), 'minecraft:zombie')).toBe(0.5);
        expect(visibilityPercent(target({ worn: head }), 'minecraft:skeleton')).toBe(1);
        const piglin = {
            head: item({ targeting_entity_types: ['minecraft:piglin', 'minecraft:piglin_brute'], visibility: 0.5 })
        };
        expect(visibilityPercent(target({ worn: piglin }), 'minecraft:piglin_brute')).toBe(0.5);
    });
});
