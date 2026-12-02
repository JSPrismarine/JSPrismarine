import { describe, expect, it } from 'vitest';

import { fixtureRecipeContent } from '../content/testing';
import { javaStackOf } from '../crafting/craftedStacks';
import { Item } from '../item/Item';
import { blankSavedMap } from '../world/savedMap';
import type { SavedMap } from '../world/savedMap';
import {
    cartographyResultOf,
    pickStonecutterRecipe,
    takeCartographyResult,
    smithingResultOf,
    stonecutterInputChanged,
    stonecutterRecipesFor,
    stonecutterResultOf,
    takeSmithingResult,
    takeStonecutterResult
} from './workstationTakes';
import type { OpenBlockContainer } from '../player/PlayerSession';
import { Vector3 } from '@jsprismarine/math';
import { WindowTypes } from '@jsprismarine/minecraft';

/** Stone cuts into slabs and into stairs, in that order, and cobblestone into walls. */
const content = fixtureRecipeContent(
    {
        'test:stone_slab': {
            type: 'minecraft:stonecutting',
            ingredient: 'minecraft:stone',
            result: { id: 'minecraft:stone_slab', count: 2 }
        },
        'test:stone_stairs': {
            type: 'minecraft:stonecutting',
            ingredient: 'minecraft:stone',
            result: { id: 'minecraft:stone_stairs' }
        },
        'test:cobblestone_wall': {
            type: 'minecraft:stonecutting',
            ingredient: 'minecraft:cobblestone',
            result: { id: 'minecraft:cobblestone_wall' }
        },
        'test:netherite_sword': {
            type: 'minecraft:smithing_transform',
            template: 'minecraft:netherite_upgrade_smithing_template',
            base: 'minecraft:diamond_sword',
            addition: 'minecraft:netherite_ingot',
            result: { id: 'minecraft:netherite_sword' }
        }
    },
    { 'minecraft:extendable_maps': ['minecraft:filled_map'] }
);

/** An open workstation of the given screen holding `inputs`. */
const opened = (screen: WindowTypes, ...inputs: (Item | null)[]): OpenBlockContainer => ({
    windowId: 1,
    position: new Vector3(0, 64, 0),
    identifier: 'minecraft:stonecutter_block',
    screen,
    inputs,
    bookshelfPower: 0
});

const stack = (name: string, count = 1) => new Item({ name, count, content });
/** A stack by its Java item, which the recipes name. */
const held = (item: Item | null | undefined) => (item == null ? null : [javaStackOf(item)?.id, item.getAmount()]);

describe('the stonecutter', () => {
    it("lists the input's recipes in registry order and picks one by its place", () => {
        const open = opened(WindowTypes.STONECUTTER, stack('minecraft:stone', 3));
        expect(stonecutterRecipesFor(open, content).map((match) => match.recipe.id)).toEqual([
            'test:stone_slab',
            'test:stone_stairs'
        ]);
        expect(stonecutterResultOf(open, content)).toBeUndefined();

        expect(pickStonecutterRecipe(open, content, 1)).toBe(true);
        expect(held(stonecutterResultOf(open, content))).toEqual(['minecraft:stone_stairs', 1]);
        // The recipe already picked, and a place the list does not have, change nothing.
        expect(pickStonecutterRecipe(open, content, 1)).toBe(false);
        expect(pickStonecutterRecipe(open, content, 2)).toBe(false);
        expect(open.pickedRecipe).toBe(1);
    });

    it('cuts one input per take and keeps the pick until the input runs out', () => {
        const open = opened(WindowTypes.STONECUTTER, stack('minecraft:stone', 2));
        pickStonecutterRecipe(open, content, 0);

        expect(held(takeStonecutterResult(open, content)?.stack)).toEqual(['minecraft:stone_slab', 2]);
        expect([held(open.inputs[0]), open.pickedRecipe]).toEqual([['minecraft:stone', 1], 0]);

        expect(takeStonecutterResult(open, content)?.recipeId).toBe('test:stone_slab');
        expect([open.inputs[0], open.pickedRecipe]).toEqual([null, -1]);
        expect(takeStonecutterResult(open, content)).toBeUndefined();
    });

    it('forgets the pick when another kind of item goes in, and keeps it for more of the same', () => {
        const open = opened(WindowTypes.STONECUTTER, stack('minecraft:stone', 1));
        pickStonecutterRecipe(open, content, 1);

        open.inputs[0] = stack('minecraft:stone', 5);
        expect(stonecutterInputChanged(open, stack('minecraft:stone', 1))).toBe(false);
        expect(open.pickedRecipe).toBe(1);

        open.inputs[0] = stack('minecraft:cobblestone', 1);
        expect(stonecutterInputChanged(open, stack('minecraft:stone', 5))).toBe(true);
        expect(open.pickedRecipe).toBe(-1);
        expect(stonecutterResultOf(open, content)).toBeUndefined();
    });
});

describe('the smithing table', () => {
    it('makes the first recipe its slots match and spends one of each input', () => {
        const open = opened(
            WindowTypes.SMITHING_TABLE,
            stack('minecraft:netherite_upgrade_smithing_template', 2),
            stack('minecraft:diamond_sword'),
            stack('minecraft:netherite_ingot', 3)
        );
        expect(held(smithingResultOf(open, content)?.stack)).toEqual(['minecraft:netherite_sword', 1]);

        const made = takeSmithingResult(open, content);
        expect(made?.recipeId).toBe('test:netherite_sword');
        expect(open.inputs.map(held)).toEqual([
            ['minecraft:netherite_upgrade_smithing_template', 1],
            null,
            ['minecraft:netherite_ingot', 2]
        ]);
        expect(smithingResultOf(open, content)).toBeUndefined();
    });

    it('makes nothing without the template', () => {
        const open = opened(
            WindowTypes.SMITHING_TABLE,
            null,
            stack('minecraft:diamond_sword'),
            stack('minecraft:netherite_ingot')
        );
        expect(takeSmithingResult(open, content)).toBeUndefined();
        expect(held(open.inputs[1])).toEqual(['minecraft:diamond_sword', 1]);
    });
});

describe('the cartography table', () => {
    /** A level holding one map under id 1, which saves new maps from id 2. */
    const levelWith = (map: SavedMap) => {
        const maps = new Map<number, SavedMap>([[1, map]]);
        return {
            maps,
            getMap: (id: number) => maps.get(id),
            addMap: (saved: SavedMap) => {
                maps.set(maps.size + 1, saved);
                return maps.size;
            }
        };
    };
    const blank = blankSavedMap({ dimension: 'minecraft:overworld', x: 0, z: 0, scale: 0 });
    const filled = (count = 1) => new Item({ name: 'minecraft:filled_map', count, content }).withMapId(1);

    it('clones a map onto an empty map, two maps of the same id', () => {
        const level = levelWith(blank);
        const open = opened(WindowTypes.CARTOGRAPHY, filled(), stack('minecraft:empty_map', 3));
        expect([held(cartographyResultOf(open, level)), cartographyResultOf(open, level)?.getMapId()]).toEqual([
            ['minecraft:filled_map', 2],
            1
        ]);

        const taken = takeCartographyResult(open, level);
        expect([taken?.getAmount(), taken?.getMapId(), open.inputs[0], held(open.inputs[1])]).toEqual([
            2,
            1,
            null,
            ['minecraft:map', 2]
        ]);
    });

    it('zooms a map out with paper and locks one with a glass pane, each saved under a new id', () => {
        const level = levelWith(blank);
        const zoomed = takeCartographyResult(
            opened(WindowTypes.CARTOGRAPHY, filled(), stack('minecraft:paper')),
            level
        );
        expect([zoomed?.getMapId(), level.maps.get(zoomed?.getMapId() ?? -1)?.scale]).toEqual([2, 1]);
        expect(zoomed?.getComponents()['minecraft:map_post_processing']).toBeUndefined();

        const locked = takeCartographyResult(
            opened(WindowTypes.CARTOGRAPHY, filled(), stack('minecraft:glass_pane')),
            level
        );
        expect([locked?.getMapId(), level.maps.get(locked?.getMapId() ?? -1)?.locked]).toEqual([3, true]);
    });

    it('neither zooms nor locks a locked map, nor zooms a map at the widest zoom', () => {
        const lockedMap = levelWith({ ...blank, locked: true });
        const widest = levelWith({ ...blank, scale: 4 });
        const withPaper = opened(WindowTypes.CARTOGRAPHY, filled(), stack('minecraft:paper'));
        const withPane = opened(WindowTypes.CARTOGRAPHY, filled(), stack('minecraft:glass_pane'));

        expect(cartographyResultOf(withPaper, lockedMap)).toBeUndefined();
        expect(cartographyResultOf(withPane, lockedMap)).toBeUndefined();
        expect(cartographyResultOf(withPaper, widest)).toBeUndefined();
        expect(held(cartographyResultOf(withPane, widest))).toEqual(['minecraft:filled_map', 1]);
    });
});
