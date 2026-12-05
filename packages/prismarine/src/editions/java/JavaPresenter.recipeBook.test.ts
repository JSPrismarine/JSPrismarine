import { describe, expect, it } from 'vitest';

import type { JavaPacketDefinition, JavaPayload } from '@jsprismarine/protocol/java/packet/JavaPacket';
import { RECIPE_BOOK_HIGHLIGHT, RECIPE_BOOK_NOTIFICATION } from '@jsprismarine/protocol/java/packet/play';
import { NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import { loadRecipes } from '@jsprismarine/recipes';

import { DEFAULT_RECIPE_BOOK_SETTINGS } from '../../crafting/recipeBook';
import { isRecord } from '../../utils/isRecord';
import { JavaPresenter } from './JavaPresenter';
import { javaRecipeDisplaysOf } from './javaRecipeBook';

const registry = loadRecipes([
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
        'minecraft:quiet_torch',
        {
            type: 'minecraft:crafting_shaped',
            key: { '#': 'minecraft:stick', X: 'minecraft:charcoal' },
            pattern: ['X', '#'],
            result: { count: 4, id: 'minecraft:torch' },
            show_notification: false
        }
    ]
]).book;
const displays = javaRecipeDisplaysOf(registry, NEWEST_JAVA_RELEASE.tables.ITEMS);
const [quiet] = displays.entriesOf('minecraft:quiet_torch');
const [torch] = displays.entriesOf('minecraft:torch');

/** A presenter for player 7 that records what it sends, by packet name. */
const presenter = () => {
    const sent: { name: string; value: unknown }[] = [];
    const send = <D extends JavaPacketDefinition>(definition: D, value: JavaPayload<D>) =>
        void sent.push({ name: definition.name, value });
    return { sent, java: new JavaPresenter(send, 7n) };
};

describe("JavaPresenter's recipe book", () => {
    it('sends the screens their recipes, the settings and the whole book at join, the unseen highlighted', async () => {
        const { sent, java } = presenter();
        const settings = { ...DEFAULT_RECIPE_BOOK_SETTINGS, crafting: { open: true, filtering: false } };

        await java.showRecipeBook({
            kind: 'initial',
            recipes: ['minecraft:torch', 'minecraft:quiet_torch'],
            settings,
            highlighted: ['minecraft:quiet_torch'],
            registry
        });

        expect(sent).toEqual([
            { name: 'Update Recipes', value: displays.updateRecipes },
            { name: 'Recipe Book Settings', value: settings },
            {
                name: 'Recipe Book Add',
                value: {
                    entries: [
                        { contents: torch, flags: 0 },
                        { contents: quiet, flags: RECIPE_BOOK_HIGHLIGHT }
                    ],
                    replace: true
                }
            }
        ]);
    });

    it('adds an unlocked recipe highlighted, with a toast unless its file turns it off, and removes a locked one', async () => {
        const { sent, java } = presenter();

        await java.showRecipeBook({
            kind: 'unlocked',
            recipes: ['minecraft:torch', 'minecraft:quiet_torch'],
            registry
        });
        await java.showRecipeBook({ kind: 'locked', recipes: ['minecraft:quiet_torch'], registry });
        // A recipe the book shows no display of sends nothing.
        await java.showRecipeBook({ kind: 'locked', recipes: ['minecraft:unknown'], registry });

        expect(sent).toEqual([
            {
                name: 'Recipe Book Add',
                value: {
                    entries: [
                        { contents: torch, flags: RECIPE_BOOK_NOTIFICATION | RECIPE_BOOK_HIGHLIGHT },
                        { contents: quiet, flags: RECIPE_BOOK_HIGHLIGHT }
                    ],
                    replace: false
                }
            },
            { name: 'Recipe Book Remove', value: { recipes: [quiet?.id] } }
        ]);
    });

    it('sends nothing for a change that carries no recipes to number', async () => {
        const { sent, java } = presenter();

        await java.showRecipeBook({ kind: 'initial', recipes: ['minecraft:torch'] });

        expect(sent).toEqual([]);
    });

    it("shows a recipe the inventory cannot fill as a ghost in the window's grid", async () => {
        const { sent, java } = presenter();

        await java.showGhostRecipe(3, registry.get('minecraft:torch')!);

        expect(sent.map(({ name }) => name)).toEqual(['Place Ghost Recipe']);
        expect(isRecord(sent[0]?.value) && sent[0].value).toEqual({ window: 3, recipe: torch?.display });
    });
});
