import { Gametype, WindowTypes } from '@jsprismarine/minecraft';
import type { Recipe } from '@jsprismarine/recipes';

import CraftingInput from '../../crafting/CraftingInput';
import { gridRecipesOf, workbenchSlotsOf } from '../../crafting/gridCraft';
import { javaStackOf } from '../../crafting/craftedStacks';
import { placeRecipe } from '../../crafting/placeRecipe';
import type { PlacementInventory, PlacementMenu, PlacementSlot } from '../../crafting/placeRecipe';
import { hasRecipe } from '../../crafting/recipeBook';
import { recipePlacementOf } from '../../crafting/recipePlacement';
import { openContainerSlots } from '../../inventory/containerStore';
import type { OpenContainerSlots } from '../../inventory/containerStore';
import { otherViewersOf, windowBlockOf } from '../../inventory/containerViewers';
import type { Item } from '../../item/Item';
import type { InputContext } from '../../player/context/HandlerContext';
import type PlayerSession from '../../player/PlayerSession';
import type { OpenBlockContainer } from '../../player/PlayerSession';
import { FURNACE_RESULT_SLOT, cookingStationOf } from '../../world/cooking';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/** The window a client numbers its own inventory screen by. */
const INVENTORY_WINDOW = 0;

/** A furnace's input slot, which a cooking recipe is placed in. */
const FURNACE_INPUT_SLOT = 0;

/** A furnace's fuel slot, whose stack counts toward what the player can cook. */
const FURNACE_FUEL_SLOT = 1;

/** A slot of the player's crafting grid. */
const gridSlot = (input: CraftingInput, slot: number): PlacementSlot => ({
    get: () => input.get(slot),
    set: (item) => input.set(slot, item)
});

/** A slot of an open block's container. */
const blockSlot = (slots: OpenContainerSlots, slot: number): PlacementSlot => ({
    get: () => slots.get(slot),
    set: (item) => slots.set(slot, item)
});

/**
 * The player clicked a recipe in the book of an open window: the inventory's 2x2 grid, a crafting
 * table's 3x3 one, or a furnace's input. The grid is emptied back into the inventory and filled
 * from it (`placeRecipe`), and when the inventory holds too little for one craft the client is
 * shown the recipe as a ghost in the grid instead.
 *
 * Dropped, as vanilla drops it, for a spectator, a window that is not the one open, a recipe the
 * player has not unlocked, one made at another kind of screen, and one the book cannot place.
 * Whatever happened, the window is shown back as the server holds it.
 * @javaSee ServerGamePacketListenerImpl.handlePlaceRecipe
 * @javaSee AbstractCraftingMenu.handlePlacement
 * @javaSee AbstractFurnaceMenu.handlePlacement
 */
export default class PlaceRecipeHandler implements IntentHandler<'placeRecipe'> {
    public static readonly Kind = 'placeRecipe';

    /** Places the recipe, then shows the window back. */
    public handle({ window, recipe: id, useMaxItems }: Intent<'placeRecipe'>, context: InputContext): undefined {
        const { session, step, services } = context;
        const player = session.getPlayer();
        if (player.gamemode === Gametype.SPECTATOR || !hasRecipe(session.keyed(), id)) return;
        const recipe = services.content.recipes.get(id);
        const placement = recipe === undefined ? undefined : recipePlacementOf(recipe);
        if (recipe === undefined || placement === undefined) return;

        const open = session.getOpenBlockContainer();
        if (window !== INVENTORY_WINDOW && open?.windowId !== window) return;
        const opened = window === INVENTORY_WINDOW ? undefined : open;
        const furnace =
            opened === undefined || cookingStationOf(opened.identifier) === undefined
                ? undefined
                : openContainerSlots(session, windowBlockOf(opened), opened.identifier);
        const target = this.menuOf(session, opened, furnace, recipe, context);
        if (target === undefined) return;

        const main = player.getInventory().container('inventory');
        const thrown: Item[] = [];
        const inventory: PlacementInventory = {
            size: main.size,
            get: (slot) => main.get(slot),
            set: (slot, item) => void main.set(slot, item),
            putBack: (item) => {
                const over = main.add(item);
                if (over > 0) thrown.push(item.withCount(over));
            }
        };
        const outcome = placeRecipe(
            target.menu,
            inventory,
            placement,
            useMaxItems,
            player.gamemode === Gametype.CREATIVE
        );
        furnace?.commit();
        if (thrown.length > 0) step.output(session.getWorld().dropFromPlayer(player, thrown, session.runtimeId));
        if (outcome === 'ghost') step.output(session.presenter.showGhostRecipe(window, recipe));

        step.output(session.sendInventory());
        if (opened !== undefined) step.output(target.showBack());
    }

    /**
     * The open window as a placing reads it, and how it is shown back, or undefined when the
     * window does not make the recipe.
     */
    private menuOf(
        session: PlayerSession,
        open: OpenBlockContainer | undefined,
        furnace: OpenContainerSlots | undefined,
        recipe: Recipe,
        { services, step }: InputContext
    ): { readonly menu: PlacementMenu; showBack(): Promise<void> } | undefined {
        const input = session.getPlayer().getCraftingInput();
        if (open === undefined || open.screen === WindowTypes.WORKBENCH) {
            if (recipe.station !== 'crafting') return undefined;
            const side = open === undefined ? CraftingInput.SMALL : CraftingInput.LARGE;
            input.useGrid(side);
            const inputs = Array.from({ length: side * side }, (_, slot) => gridSlot(input, slot));
            return {
                menu: {
                    width: side,
                    height: side,
                    inputs,
                    cleared: inputs,
                    counted: () => inputs.flatMap((slot) => slot.get() ?? []),
                    recipeMatches: () =>
                        gridRecipesOf(
                            services.content,
                            inputs.map((slot) => slot.get()),
                            side
                        ).some((match) => match.recipe.id === recipe.id)
                },
                showBack: () =>
                    open === undefined
                        ? Promise.resolve()
                        : session.presenter.showContainerSlots(open, workbenchSlotsOf(services.content, input))
            };
        }

        const station = cookingStationOf(open.identifier);
        if (furnace === undefined || station === undefined || recipe.station !== station) return undefined;
        const inputSlot = blockSlot(furnace, FURNACE_INPUT_SLOT);
        return {
            menu: {
                width: 1,
                height: 1,
                inputs: [inputSlot],
                cleared: [inputSlot, blockSlot(furnace, FURNACE_RESULT_SLOT)],
                // Every slot of the furnace counts, its fuel and result too, as vanilla's does.
                // @javaSee AbstractFurnaceBlockEntity.fillStackedContents
                counted: () =>
                    [FURNACE_INPUT_SLOT, FURNACE_FUEL_SLOT, FURNACE_RESULT_SLOT].flatMap(
                        (slot) => furnace.get(slot) ?? []
                    ),
                recipeMatches: () => {
                    const held = furnace.get(FURNACE_INPUT_SLOT);
                    const item = held === null ? null : (javaStackOf(held) ?? null);
                    return services.content.recipes
                        .matchAll({ station, item })
                        .some((match) => match.recipe.id === recipe.id);
                }
            },
            showBack: async () => {
                const slots = Array.from({ length: furnace.size }, (_, slot) => ({ slot, item: furnace.get(slot) }));
                await session.presenter.showContainerSlots(open, slots);
                for (const other of otherViewersOf(session, open)) {
                    step.output(
                        other.viewer.presenter.showContainerSlots(
                            other.window,
                            slots.map(({ slot }) => ({ slot, item: other.slots.get(slot) }))
                        )
                    );
                }
            }
        };
    }
}
