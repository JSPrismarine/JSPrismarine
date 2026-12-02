import { vanillaItemDefinitions } from '@jsprismarine/items';
import { describe, expect, it } from 'vitest';

import { definitionOf, definitionsOf } from '../content/ContentOptions';
import { buildServerContent } from '../content/ServerContent';
import type { ServerContent } from '../content/ServerContent';
import { fixtureBlockPalette } from '../content/testing';
import { Item } from '../item/Item';
import { grindstonePreview } from './grindstone';

/** Content with one enchantment that is not a curse, and the books the grindstone makes. */
const content = (): ServerContent =>
    buildServerContent({
        load: () => ({
            definitions: definitionsOf({
                enchantments: new Map([
                    [
                        'minecraft:efficiency',
                        definitionOf('enchantments', 'minecraft:efficiency', {
                            anvil_cost: 1,
                            description: { translate: 'enchantment' },
                            slots: ['mainhand'],
                            supported_items: '#minecraft:enchantable/mining',
                            weight: 10,
                            max_level: 5,
                            max_cost: { base: 51, per_level_above_first: 10 },
                            min_cost: { base: 1, per_level_above_first: 10 },
                            effects: {}
                        })
                    ]
                ])
            }),
            diagnostics: []
        }),
        blockPalette: fixtureBlockPalette(),
        itemDefinitions: vanillaItemDefinitions().filter((definition) =>
            ['minecraft:book', 'minecraft:enchanted_book'].includes(definition.identifier)
        )
    });

describe('grindstonePreview', () => {
    it("turns a named enchanted book into a plain book that keeps the book's name and lore", () => {
        const built = content();
        const tome = new Item({ name: 'minecraft:enchanted_book', content: built })
            .withEnchantments({ 'minecraft:efficiency': 3 })
            .withDisplay('Old Tome', ['Found in a ruin']);

        const book = grindstonePreview([tome, null], built);

        expect(book?.getName()).toBe('minecraft:book');
        expect(book?.getEnchantments().size).toBe(0);
        expect(book?.getCustomName()).toBe('Old Tome');
        expect(book?.getLore()).toEqual(['Found in a ruin']);
    });
});
