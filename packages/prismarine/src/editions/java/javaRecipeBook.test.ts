import { describe, expect, it } from 'vitest';

import { loadRecipes } from '@jsprismarine/recipes';
import { JAVA_PREVIEW_RELEASE, NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import { ITEMS } from '@jsprismarine/protocol/java/versions/newest';

import { javaDisplaysOf, javaRecipeDisplaysOf } from './javaRecipeBook';

const registry = () =>
    loadRecipes([
        [
            'minecraft:torch',
            {
                type: 'minecraft:crafting_shaped',
                category: 'misc',
                key: { '#': 'minecraft:stick', X: ['minecraft:coal', 'minecraft:charcoal'] },
                pattern: ['X', '#'],
                result: { count: 4, id: 'minecraft:torch' }
            }
        ],
        [
            'minecraft:iron_ingot_from_smelting_iron_ore',
            {
                type: 'minecraft:smelting',
                category: 'misc',
                cookingtime: 200,
                experience: 0.7,
                group: 'iron_ingot',
                ingredient: 'minecraft:iron_ore',
                result: { id: 'minecraft:iron_ingot' }
            }
        ],
        [
            'minecraft:iron_ingot_from_blasting_iron_ore',
            {
                type: 'minecraft:blasting',
                cookingtime: 100,
                experience: 0.7,
                group: 'iron_ingot',
                ingredient: 'minecraft:iron_ore',
                result: { id: 'minecraft:iron_ingot' }
            }
        ],
        [
            'minecraft:map_cloning',
            {
                type: 'minecraft:crafting_transmute',
                add_material_count_to_result: true,
                group: 'map_cloning',
                input: 'minecraft:filled_map',
                material: 'minecraft:map',
                material_count: { max: 3, min: 1 },
                result: {}
            }
        ],
        [
            'minecraft:stone_slab_from_stonecutting',
            {
                type: 'minecraft:stonecutting',
                ingredient: 'minecraft:stone',
                result: { count: 2, id: 'minecraft:stone_slab' }
            }
        ],
        [
            'minecraft:firework_rocket',
            {
                type: 'minecraft:crafting_special_firework_rocket',
                fuel: 'minecraft:gunpowder',
                result: { count: 3, id: 'minecraft:firework_rocket' },
                shell: 'minecraft:paper',
                star: 'minecraft:firework_star'
            }
        ]
    ]).book;

describe('the Java recipe book displays', () => {
    it("numbers every recipe's displays in the registry's order, a transmute recipe once per count", () => {
        const displays = javaRecipeDisplaysOf(registry(), ITEMS);

        expect(displays.entries.map(({ id }) => displays.recipeOf(id))).toEqual([
            'minecraft:iron_ingot_from_blasting_iron_ore',
            'minecraft:iron_ingot_from_smelting_iron_ore',
            'minecraft:map_cloning',
            'minecraft:map_cloning',
            'minecraft:map_cloning',
            'minecraft:stone_slab_from_stonecutting',
            'minecraft:torch'
        ]);
        expect(displays.entries.map(({ id }) => id)).toEqual([0, 1, 2, 3, 4, 5, 6]);
        expect(displays.recipeOf(7)).toBeUndefined();
        expect(displays.entriesOf('minecraft:firework_rocket')).toEqual([]);
        // The same recipes number the same way on another start.
        expect(javaRecipeDisplaysOf(registry(), ITEMS).entries).toEqual(displays.entries);
    });

    it("lists each recipe under its screen's tab and its group, with the items each ingredient takes", () => {
        const displays = javaRecipeDisplaysOf(registry(), ITEMS);
        const [torch] = displays.entriesOf('minecraft:torch');
        const [blasted] = displays.entriesOf('minecraft:iron_ingot_from_blasting_iron_ore');
        const [smelted] = displays.entriesOf('minecraft:iron_ingot_from_smelting_iron_ore');

        expect(torch).toEqual({
            id: 6,
            display: {
                type: 'minecraft:crafting_shaped',
                width: 1,
                height: 2,
                ingredients: [
                    { type: 'minecraft:tag', items: ['minecraft:coal', 'minecraft:charcoal'] },
                    { type: 'minecraft:tag', items: ['minecraft:stick'] }
                ],
                result: { type: 'minecraft:item_stack', stack: { item: ITEMS.idOf('minecraft:torch'), count: 4 } },
                craftingStation: { type: 'minecraft:item', item: 'minecraft:crafting_table' }
            },
            group: null,
            category: 'minecraft:crafting_misc',
            craftingRequirements: [['minecraft:coal', 'minecraft:charcoal'], ['minecraft:stick']]
        });
        expect(blasted?.category).toBe('minecraft:blast_furnace_misc');
        expect(smelted?.display).toMatchObject({
            type: 'minecraft:furnace',
            fuel: { type: 'minecraft:any_fuel' },
            craftingStation: { type: 'minecraft:item', item: 'minecraft:furnace' },
            duration: 200,
            experience: 0.7
        });
        // Both iron recipes share the server's number for their group.
        expect(blasted?.group).toBe(0);
        expect(smelted?.group).toBe(0);
        expect(displays.entriesOf('minecraft:map_cloning').map(({ group }) => group)).toEqual([1, 1, 1]);
    });

    it("makes a transmute recipe's result the input's item when the recipe names none", () => {
        const [, second] = javaDisplaysOf(registry().get('minecraft:map_cloning')!, ITEMS);
        expect(second).toEqual({
            type: 'minecraft:crafting_shapeless',
            ingredients: [
                { type: 'minecraft:tag', items: ['minecraft:filled_map'] },
                { type: 'minecraft:tag', items: ['minecraft:map'] },
                { type: 'minecraft:tag', items: ['minecraft:map'] }
            ],
            result: {
                type: 'minecraft:composite',
                contents: [
                    { type: 'minecraft:item_stack', stack: { item: ITEMS.idOf('minecraft:filled_map'), count: 3 } }
                ]
            },
            craftingStation: { type: 'minecraft:item', item: 'minecraft:crafting_table' }
        });
    });

    it('sends the items each furnace screen takes, and every stonecutter recipe', () => {
        const { updateRecipes } = javaRecipeDisplaysOf(registry(), ITEMS);
        const sets = new Map(updateRecipes.propertySets.map(({ id, items }) => [id, items]));

        expect(sets.get('minecraft:furnace_input')).toEqual(['minecraft:iron_ore']);
        expect(sets.get('minecraft:blast_furnace_input')).toEqual(['minecraft:iron_ore']);
        expect(sets.get('minecraft:smoker_input')).toEqual([]);
        expect(updateRecipes.stonecutterRecipes).toEqual([
            {
                input: ['minecraft:stone'],
                display: {
                    type: 'minecraft:item_stack',
                    stack: { item: ITEMS.idOf('minecraft:stone_slab'), count: 2 }
                }
            }
        ]);
    });

    it('leaves out a stonecutter recipe whose ingredient the client has no item for', () => {
        const { updateRecipes } = javaRecipeDisplaysOf(
            loadRecipes([
                [
                    'minecraft:stone_slab_from_unknown_stonecutting',
                    {
                        type: 'minecraft:stonecutting',
                        ingredient: 'minecraft:unknown_ore',
                        result: { id: 'minecraft:stone_slab' }
                    }
                ]
            ]).book,
            ITEMS
        );

        // An empty ingredient makes the client throw "Ingredients can't be empty" on Update Recipes.
        expect(updateRecipes.stonecutterRecipes).toEqual([]);
    });

    it.runIf(JAVA_PREVIEW_RELEASE !== undefined && JAVA_PREVIEW_RELEASE !== NEWEST_JAVA_RELEASE)(
        'names a result by the item id of the release it is shown in, numbering the displays alike',
        () => {
            const previewItems = JAVA_PREVIEW_RELEASE!.tables.ITEMS;
            const preview = javaRecipeDisplaysOf(registry(), previewItems);
            const release = javaRecipeDisplaysOf(registry(), ITEMS);

            expect(preview.entriesOf('minecraft:torch')[0]?.display).toMatchObject({
                result: { stack: { item: previewItems.idOf('minecraft:torch') } }
            });
            expect(preview.entries.map(({ id }) => id)).toEqual(release.entries.map(({ id }) => id));
        }
    );
});
