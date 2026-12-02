/**
 * A content set small enough to build in memory.
 *
 * The default pack stack is Mojang's two fetched halves, and nothing in CI
 * should need them. This builds the same `ServerContent` out of a handful of
 * definitions and a two-block palette, through the real loaders, the real
 * behavior families and the real flattening, so a test exercises the
 * composition rather than a mock of it.
 */
import { item_tags as ItemTags } from '@jsprismarine/bedrock-data';
import { BlockPalette, BlockStateModel, behaviorFor, vanillaBlockPalette } from '@jsprismarine/blocks';
import type { Definition as ContentDefinition } from '@jsprismarine/content';
import { vanillaItemDefinitions } from '@jsprismarine/items';
import type { Definitions } from '@jsprismarine/packs';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { definitionOf, definitionsOf } from './ContentOptions';
import type { ContentOptions } from './ContentOptions';
import { entityOverlayPackPath } from './packStack';
import { buildServerContent } from './ServerContent';
import type { ServerContent } from './ServerContent';

/** The two blocks the fixture declares, which are also the whole of its palette. */
export const FIXTURE_BLOCKS = ['minecraft:stone', 'minecraft:redstone_lamp'] as const;

/** The items the fixture resolves, taken from Java's committed item table. */
export const FIXTURE_ITEMS = ['minecraft:stone', 'minecraft:redstone_lamp', 'minecraft:diamond_pickaxe'] as const;

/** A palette of the two fixture blocks: `minecraft:redstone_lamp` carries one state, `lit`. */
export const fixtureBlockPalette = (): BlockPalette =>
    new BlockPalette([
        ['minecraft:stone', new BlockStateModel([])],
        [
            'minecraft:redstone_lamp',
            new BlockStateModel([{ name: 'lit', type: 'bool', values: [false, true], defaultValue: false }])
        ]
    ]);

/** One block file in the shape the `jsprismarine_vanilla` overlay writes. */
const blockFile = (identifier: string, hardness: number, lightEmission: number): unknown => ({
    format_version: '1.26.20',
    'minecraft:block': {
        description: { identifier },
        components: {
            'minecraft:destructible_by_mining': { seconds_to_destroy: hardness },
            'minecraft:destructible_by_explosion': { explosion_resistance: hardness * 5 },
            'minecraft:light_emission': lightEmission,
            'minecraft:light_dampening': 15,
            'minecraft:friction': 0.6,
            'jsprismarine:behavior': behaviorFor(identifier),
            'jsprismarine:block_properties': {
                friction: 0.6,
                random_tick: false,
                requires_correct_tool: true,
                push_reaction: 'push_pull',
                source: 'java'
            }
        }
    }
});

/**
 * The entity overlay's files for the entities Mojang's pack has no file for, or whose file lacks
 * the host component the server runs it by, by identifier.
 */
const BUILT_IN_ENTITY_FILES = {
    'minecraft:item': 'item.json',
    'minecraft:eye_of_ender_signal': 'eye_of_ender_signal.json',
    'minecraft:evocation_fang': 'evocation_fang.json',
    'minecraft:falling_block': 'falling_block.json',
    'minecraft:ominous_item_spawner': 'ominous_item_spawner.json',
    'minecraft:fireworks_rocket': 'fireworks_rocket.json',
    'minecraft:painting': 'painting.json',
    'minecraft:leash_knot': 'leash_knot.json',
    'minecraft:xp_orb': 'xp_orb.json',
    'jsprismarine:inert_actor': 'inert_actor.json'
} as const;

/**
 * The built-in definitions of a dropped item, the eye of ender, the evoker's fangs, the falling
 * block, the ominous item spawner, the firework rocket, the painting, the leash knot, the
 * experience orb and the inert actor, read from the entity overlay the server ships, so a fixture runs the definition the
 * server does rather than a copy of it.
 */
export const builtInEntityDefinitions = (): [string, ReturnType<typeof definitionOf>][] =>
    Object.entries(BUILT_IN_ENTITY_FILES).map(([identifier, file]) => [
        identifier,
        // Parsed JSON, which the entity loader validates as it would a pack's file.
        definitionOf(
            'entities',
            identifier,
            JSON.parse(readFileSync(join(entityOverlayPackPath(), 'entities', file), 'utf8'))
        )
    ]);

/** The definitions the fixture stack composes to. */
export const fixtureDefinitions = (): Definitions =>
    definitionsOf({
        blocks: new Map([
            ['minecraft:stone', definitionOf('blocks', 'minecraft:stone', blockFile('minecraft:stone', 1.5, 0))],
            [
                'minecraft:redstone_lamp',
                definitionOf('blocks', 'minecraft:redstone_lamp', blockFile('minecraft:redstone_lamp', 0.3, 15))
            ]
        ]),
        entities: new Map([
            ...builtInEntityDefinitions(),
            [
                'minecraft:cow',
                definitionOf('entities', 'minecraft:cow', {
                    format_version: '1.21.0',
                    'minecraft:entity': {
                        description: { identifier: 'minecraft:cow', is_spawnable: true, is_summonable: true },
                        // The box is vanilla's. Declared because the server reads every hitbox
                        // off the content now, so a fixture without one makes a cow a cube.
                        components: {
                            'minecraft:health': { value: 10, max: 10 },
                            'minecraft:collision_box': { width: 0.9, height: 1.3 }
                        }
                    }
                })
            ]
        ]),
        spawnRules: new Map([
            [
                'minecraft:cow',
                definitionOf('spawnRules', 'minecraft:cow', {
                    format_version: '1.8.0',
                    'minecraft:spawn_rules': {
                        description: { identifier: 'minecraft:cow', population_control: 'animal' },
                        conditions: []
                    }
                })
            ]
        ]),
        tradeTables: new Map([
            [
                'trading/economy_trades/farmer_trades.json',
                definitionOf('tradeTables', 'trading/economy_trades/farmer_trades.json', {
                    tiers: [
                        {
                            total_exp_required: 0,
                            groups: [
                                {
                                    num_to_select: 1,
                                    trades: [
                                        {
                                            wants: [{ item: 'minecraft:paper', quantity: 24 }],
                                            gives: [{ item: 'minecraft:emerald', quantity: 1 }]
                                        }
                                    ]
                                }
                            ]
                        }
                    ]
                })
            ]
        ]),
        biomes: new Map([
            [
                'minecraft:plains',
                definitionOf('biomes', 'minecraft:plains', {
                    format_version: '1.13.0',
                    'minecraft:biome': { description: { identifier: 'minecraft:plains' }, components: {} }
                })
            ]
        ]),
        features: new Map([
            [
                'minecraft:single_stone_feature',
                definitionOf('features', 'minecraft:single_stone_feature', {
                    format_version: '1.13.0',
                    'minecraft:single_block_feature': {
                        description: { identifier: 'minecraft:single_stone_feature' },
                        places_block: 'minecraft:stone',
                        enforce_placement_rules: true,
                        enforce_survivability_rules: true
                    }
                })
            ]
        ]),
        lootTablesJava: new Map([
            [
                'minecraft:blocks/stone',
                definitionOf('lootTablesJava', 'minecraft:blocks/stone', {
                    type: 'minecraft:block',
                    pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: 'minecraft:cobblestone' }] }]
                })
            ]
        ]),
        recipesJava: new Map([
            [
                'minecraft:torch',
                definitionOf('recipesJava', 'minecraft:torch', {
                    type: 'minecraft:crafting_shapeless',
                    ingredients: ['minecraft:coal'],
                    result: { id: 'minecraft:torch' }
                })
            ]
        ]),
        advancements: new Map([
            [
                'minecraft:story/root',
                definitionOf('advancements', 'minecraft:story/root', {
                    criteria: { tick: { trigger: 'minecraft:tick' } }
                })
            ]
        ]),
        enchantments: new Map([
            [
                'minecraft:fortune',
                definitionOf('enchantments', 'minecraft:fortune', {
                    anvil_cost: 4,
                    description: { translate: 'enchantment.minecraft.fortune' },
                    max_cost: { base: 65, per_level_above_first: 9 },
                    max_level: 3,
                    min_cost: { base: 15, per_level_above_first: 9 },
                    slots: ['mainhand'],
                    supported_items: '#minecraft:enchantable/mining_loot',
                    weight: 2
                })
            ]
        ]),
        tags: new Map([
            [
                'block/minecraft:mineable/pickaxe',
                definitionOf('tags', 'block/minecraft:mineable/pickaxe', {
                    values: ['minecraft:stone', 'minecraft:redstone_lamp']
                })
            ],
            [
                'item/minecraft:enchantable/mining_loot',
                definitionOf('tags', 'item/minecraft:enchantable/mining_loot', {
                    values: ['minecraft:diamond_pickaxe']
                })
            ],
            // The `enchantment` registry is tagged as well as the `item` one,
            // and the two are not interchangeable: `in_enchanting_table` names
            // enchantments and `enchantable/mining_loot` names items.
            [
                'enchantment/minecraft:in_enchanting_table',
                definitionOf('tags', 'enchantment/minecraft:in_enchanting_table', {
                    values: ['minecraft:fortune']
                })
            ]
        ])
    });

/** The three item rows the fixture resolves, taken from Java's committed table. */
export const fixtureItemDefinitions = (): readonly ContentDefinition[] => {
    const wanted = new Set<string>(FIXTURE_ITEMS);
    return vanillaItemDefinitions().filter((definition) => wanted.has(definition.identifier));
};

/**
 * Options that build the fixture content without reading a file.
 *
 * @param overrides - Merged over the fixture, so a test changes one source
 *   and keeps the rest.
 */
export const fixtureContentOptions = (overrides: ContentOptions = {}): ContentOptions => ({
    load: () => ({ definitions: fixtureDefinitions(), diagnostics: [] }),
    blockPalette: fixtureBlockPalette(),
    itemDefinitions: fixtureItemDefinitions(),
    ...overrides
});

/**
 * The fixture content plus some Java recipes, on the vanilla block palette and item registry.
 *
 * A crafting test needs what the client sees: the recipe's Bedrock output resolved against the
 * full palette, and the `#minecraft:planks` tag a vanilla wooden recipe names. The fixture's own
 * blocks stay as they are; only the palette the payload builder reads is the vanilla one.
 *
 * @param recipes - Java recipe files by recipe id, merged over the fixture's.
 * @param itemTags - Java item tags by tag id, each with the items it lists, merged over the fixture's.
 * @returns The content, whose `recipes.netIds` numbers each recipe as the crafting packet does.
 */
export const fixtureRecipeContent = (
    recipes: Readonly<Record<string, unknown>>,
    itemTags: Readonly<Record<string, readonly string[]>> = {}
): ServerContent => {
    const base = fixtureDefinitions();
    const definitions = definitionsOf({
        ...base,
        recipesJava: new Map([
            ...base.recipesJava,
            ...Object.entries(recipes).map(([id, data]) => [id, definitionOf('recipesJava', id, data)] as const)
        ]),
        tags: new Map([
            ...base.tags,
            [
                'item/minecraft:planks',
                definitionOf('tags', 'item/minecraft:planks', { values: ItemTags['minecraft:planks'] })
            ],
            ...Object.entries(itemTags).map(
                ([id, values]) => [`item/${id}`, definitionOf('tags', `item/${id}`, { values })] as const
            )
        ])
    });
    const content = buildServerContent({
        ...fixtureContentOptions(),
        blockPalette: vanillaBlockPalette(),
        itemDefinitions: vanillaItemDefinitions(),
        load: () => ({ definitions, diagnostics: [] })
    });
    return { ...content, blocks: { ...content.blocks, palette: vanillaBlockPalette() } };
};
