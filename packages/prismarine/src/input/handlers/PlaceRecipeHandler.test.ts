import { describe, expect, it } from 'vitest';

import { Gametype } from '@jsprismarine/minecraft';
import { loadRecipes } from '@jsprismarine/recipes';
import type { Recipe } from '@jsprismarine/recipes';

import CraftingInput from '../../crafting/CraftingInput';
import { forgetRecipeBook, loadRecipeBook } from '../../crafting/recipeBook';
import type { ServerContent } from '../../content/ServerContent';
import HumanInventory from '../../inventory/HumanInventory';
import { WindowTypes } from '../../inventory/WindowTypes';
import { Item } from '../../item/Item';
import type { KeyedPlayer } from '../../keyedPlayer';
import type PlayerSession from '../../player/PlayerSession';
import type { OpenBlockContainer } from '../../player/PlayerSession';
import type { SessionPresenter } from '../../player/presenter/SessionPresenter';
import { inputContext } from '../../testing/handlerContext.test.helper';
import { stubPlayerPort } from '../../testing/playerPort.test.helper';
import { identityNamed } from '../../testing/sessionIdentity.test.helper';
import { stub } from '../../testing/stub.test.helper';
import { Vector3 } from '@jsprismarine/math';
import PlaceRecipeHandler from './PlaceRecipeHandler';

const recipes = loadRecipes([
    [
        'minecraft:torch',
        {
            type: 'minecraft:crafting_shaped',
            key: { '#': 'minecraft:stick', X: 'minecraft:coal' },
            pattern: ['X', '#'],
            result: { count: 4, id: 'minecraft:torch' }
        }
    ],
    [
        'minecraft:iron_ingot_from_smelting_iron_ore',
        {
            type: 'minecraft:smelting',
            cookingtime: 200,
            experience: 0.7,
            ingredient: 'minecraft:iron_ore',
            result: { id: 'minecraft:iron_ingot' }
        }
    ]
]).book;

/** A player with the given stacks and book, at an open window or none, and what its client was shown. */
const playerAt = (key: string, open: OpenBlockContainer | undefined, unlocked: readonly string[], ...items: Item[]) => {
    const inventory = new HumanInventory();
    items.forEach((item, slot) => inventory.container('inventory').set(slot, item));
    const craftingInput = new CraftingInput();
    const ghosts: { window: number; recipe: Recipe }[] = [];
    const shownSlots: number[] = [];
    const session = stub<PlayerSession>({
        identity: identityNamed('Steve'),
        keyed: () => stub<KeyedPlayer>({ key }),
        presenter: stub<SessionPresenter>({
            showGhostRecipe: async (window, recipe) => void ghosts.push({ window, recipe }),
            showContainerSlots: async (window) => void shownSlots.push(window.windowId)
        }),
        getOpenBlockContainer: () => open,
        sendInventory: async () => {},
        getPlayer: () =>
            stubPlayerPort({
                gamemode: Gametype.SURVIVAL,
                getInventory: () => inventory,
                getCraftingInput: () => craftingInput
            })
    });
    loadRecipeBook(key, unlocked, undefined);
    const { context } = inputContext(session, {
        // An empty item table, which the torch the table's result shows is built against.
        services: {
            content: stub<ServerContent>({ recipes, items: stub<ServerContent['items']>({ types: new Map() }) })
        }
    });
    const grid = () => Array.from({ length: 9 }, (_, slot) => craftingInput.get(slot)?.getName() ?? null);
    return { context, inventory, grid, ghosts, shownSlots };
};

const coal = () => new Item({ name: 'minecraft:coal', count: 2 });
const stick = () => new Item({ name: 'minecraft:stick', count: 2 });

describe('PlaceRecipeHandler', () => {
    it("fills the inventory's grid from the inventory with a recipe the player has unlocked", () => {
        const { context, grid, ghosts } = playerAt('place-inventory', undefined, ['minecraft:torch'], coal(), stick());

        new PlaceRecipeHandler().handle(
            { kind: 'placeRecipe', window: 0, recipe: 'minecraft:torch', useMaxItems: false },
            context
        );

        expect(grid().slice(0, 4)).toEqual(['minecraft:coal', null, 'minecraft:stick', null]);
        expect(ghosts).toEqual([]);
        forgetRecipeBook('place-inventory');
    });

    it("fills a crafting table's grid and shows it back, and shows a ghost when the inventory lacks the items", () => {
        const table: OpenBlockContainer = {
            windowId: 4,
            position: new Vector3(0, 64, 0),
            identifier: 'minecraft:crafting_table',
            screen: WindowTypes.WORKBENCH,
            inputs: [],
            bookshelfPower: 0
        };
        const filled = playerAt('place-table', table, ['minecraft:torch'], coal(), stick());
        new PlaceRecipeHandler().handle(
            { kind: 'placeRecipe', window: 4, recipe: 'minecraft:torch', useMaxItems: false },
            filled.context
        );
        // The torch is one wide, so a 3x3 grid centers it.
        expect(filled.grid()).toEqual([null, 'minecraft:coal', null, null, 'minecraft:stick', null, null, null, null]);
        expect(filled.shownSlots).toEqual([4]);

        const empty = playerAt('place-table-ghost', table, ['minecraft:torch'], stick());
        new PlaceRecipeHandler().handle(
            { kind: 'placeRecipe', window: 4, recipe: 'minecraft:torch', useMaxItems: false },
            empty.context
        );
        expect(empty.ghosts.map(({ window, recipe }) => [window, recipe.id])).toEqual([[4, 'minecraft:torch']]);
        forgetRecipeBook('place-table');
        forgetRecipeBook('place-table-ghost');
    });

    it('drops a recipe the player has not unlocked, one of another screen, and a window that is not open', () => {
        const { context, grid, ghosts } = playerAt(
            'place-refused',
            undefined,
            ['minecraft:iron_ingot_from_smelting_iron_ore'],
            coal(),
            stick()
        );
        const handler = new PlaceRecipeHandler();

        handler.handle({ kind: 'placeRecipe', window: 0, recipe: 'minecraft:torch', useMaxItems: false }, context);
        handler.handle(
            {
                kind: 'placeRecipe',
                window: 0,
                recipe: 'minecraft:iron_ingot_from_smelting_iron_ore',
                useMaxItems: false
            },
            context
        );
        handler.handle({ kind: 'placeRecipe', window: 9, recipe: 'minecraft:torch', useMaxItems: false }, context);

        expect(grid().every((item) => item === null)).toBe(true);
        expect(ghosts).toEqual([]);
        forgetRecipeBook('place-refused');
    });
});
