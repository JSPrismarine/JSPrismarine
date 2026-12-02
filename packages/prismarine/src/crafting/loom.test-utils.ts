/**
 * Content with the tags and items a loom reads, cut down to a few members each, and an open loom
 * over it, for the loom's tests.
 */
import { vanillaItemDefinitions } from '@jsprismarine/items';
import { Vector3 } from '@jsprismarine/math';
import { WindowTypes } from '@jsprismarine/minecraft';

import { definitionOf, definitionsOf } from '../content/ContentOptions';
import { buildServerContent } from '../content/ServerContent';
import type { ServerContent } from '../content/ServerContent';
import { fixtureBlockPalette } from '../content/testing';
import { Item } from '../item/Item';
import type { OpenBlockContainer } from '../player/PlayerSession';

/** The tags the loom reads, as the vanilla datapack lists them, cut down to a few members each. */
const TAGS: Readonly<Record<string, readonly string[]>> = {
    'item/minecraft:banners': ['minecraft:white_banner', 'minecraft:red_banner'],
    'item/minecraft:loom_dyes': ['minecraft:red_dye', 'minecraft:blue_dye'],
    'item/minecraft:loom_patterns': ['minecraft:flower_banner_pattern'],
    'banner_pattern/minecraft:no_item_required': ['minecraft:stripe_top', 'minecraft:cross'],
    'banner_pattern/minecraft:pattern_item/flower': ['minecraft:flower']
};

/** The items the loom scenes hold. */
const LOOM_ITEMS = new Set([
    'minecraft:banner',
    'minecraft:red_dye',
    'minecraft:flower_banner_pattern',
    'minecraft:stone'
]);

/** Content holding the loom's tags and items. */
export const loomContent = (): ServerContent =>
    buildServerContent({
        load: () => ({
            definitions: definitionsOf({
                tags: new Map(
                    Object.entries(TAGS).map(([id, values]) => [id, definitionOf('tags', id, { values: [...values] })])
                )
            }),
            diagnostics: []
        }),
        blockPalette: fixtureBlockPalette(),
        itemDefinitions: vanillaItemDefinitions().filter((definition) => LOOM_ITEMS.has(definition.identifier))
    });

/** An open loom holding a white banner, `dyes` red dye and, when asked, a Flower Charge pattern item. */
export const openLoom = (built: ServerContent, { dyes = 1, flower = false, banners = 1 } = {}): OpenBlockContainer => ({
    windowId: 1,
    position: new Vector3(0, 64, 0),
    identifier: 'minecraft:loom',
    screen: WindowTypes.LOOM,
    inputs: [
        new Item({ name: 'minecraft:banner', count: banners, content: built }),
        new Item({ name: 'minecraft:red_dye', count: dyes, content: built }),
        flower ? new Item({ name: 'minecraft:flower_banner_pattern', content: built }) : null
    ],
    bookshelfPower: 0
});
