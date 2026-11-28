import { describe, expect, it } from 'vitest';

import { withBuiltInComponents } from './builtInComponents';

const entityFile = (identifier: string, components: Record<string, unknown>) => ({
    format_version: '1.20.10',
    'minecraft:entity': { description: { identifier, is_spawnable: false }, components }
});

const builtInItem = entityFile('minecraft:item', {
    'minecraft:collision_box': { width: 0.25, height: 0.25 },
    'jsprismarine:item': { gravity: 0.04 }
});
const overlay = withBuiltInComponents(new Map([['minecraft:item', builtInItem]]));

describe('withBuiltInComponents', () => {
    it("adds the built-in components to a pack's file that only names the item", () => {
        // The shape of a furniture pack's `entities/item.json`, which made every drop vanish.
        const pack = entityFile('minecraft:item', {
            'minecraft:nameable': { always_show: true },
            'minecraft:rideable': { seat_count: 1 }
        });

        expect(overlay(pack)).toEqual(
            entityFile('minecraft:item', {
                'minecraft:collision_box': { width: 0.25, height: 0.25 },
                'jsprismarine:item': { gravity: 0.04 },
                'minecraft:nameable': { always_show: true },
                'minecraft:rideable': { seat_count: 1 }
            })
        );
    });

    it("keeps the pack's own body of a built-in component", () => {
        const pack = entityFile('minecraft:item', { 'minecraft:collision_box': { width: 0.5, height: 0.5 } });

        expect(overlay(pack)).toEqual(
            entityFile('minecraft:item', {
                'jsprismarine:item': { gravity: 0.04 },
                'minecraft:collision_box': { width: 0.5, height: 0.5 }
            })
        );
    });

    it('leaves the built-in file and the files of other types as they are', () => {
        expect(overlay(builtInItem)).toBe(builtInItem);

        const cow = entityFile('minecraft:cow', {});
        expect(overlay(cow)).toBe(cow);
    });
});
