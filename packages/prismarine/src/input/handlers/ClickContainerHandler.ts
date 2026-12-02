import { Vector3 } from '@jsprismarine/math';
import { Gametype, WindowTypes } from '@jsprismarine/minecraft';

import { brewingWindow } from '../../inventory/brewingWindow';
import { advancementItemCrafted } from '../../advancement/triggers';
import CraftingInput from '../../crafting/CraftingInput';
import { gridCraftOf, spendGridCraft, takenOutputOf, workbenchSlotsOf } from '../../crafting/gridCraft';
import type { GridCraft } from '../../crafting/gridCraft';
import PlayerCraftEvent from '../../events/player/PlayerCraftEvent';
import { clickWindow, endDrag, newDragState, placeInRange, roomInRange } from '../../inventory/containerClicks';
import type {
    ClickOutcome,
    ClickSound,
    ClickWindow,
    ContainerClick,
    DragState,
    QuickMoveRange
} from '../../inventory/containerClicks';
import { sameItem } from '../../inventory/stackMoves';
import { openContainerContents, openContainerSlots } from '../../inventory/containerStore';
import type { OpenContainerSlots } from '../../inventory/containerStore';
import { furnaceWindow } from '../../inventory/furnaceWindow';
import { payCookingExperienceTo } from '../../inventory/furnaceResult';
import { MERCHANT_OWN_SLOTS_FROM_END, MERCHANT_RESULT_SLOT, merchantWindow } from '../../inventory/merchantWindow';
import { merchantOfferFor, merchantSlotsOf, takeMerchantOffer } from '../../inventory/merchantTrade';
import { ANVIL_OWN_SLOTS_FROM_END, ANVIL_RESULT_SLOT, anvilWindow } from '../../inventory/anvilWindow';
import { anvilPreview, showAnvilResult, takeFromAnvilSlots } from '../../enchantment/anvil';
import { awardGrindstoneExperience, grindstonePreview, takeGrindstoneResult } from '../../enchantment/grindstone';
import {
    GRINDSTONE_OWN_SLOTS_FROM_END,
    GRINDSTONE_RESULT_SLOT,
    grindstoneWindow
} from '../../inventory/grindstoneWindow';
import { loomPreview, refreshLoom, takeLoomResult } from '../../crafting/loom';
import { LOOM_OWN_SLOTS_FROM_END, LOOM_RESULT_SLOT, loomSlotsOf, loomWindow } from '../../inventory/loomWindow';
import { ENCHANTING_ITEM_SLOT, enchantingWindow, tableSlotsOf } from '../../inventory/enchantingWindow';
import { beaconSlotsOf, beaconWindow } from '../../inventory/beaconWindow';
import { refreshEnchantOptions } from '../../enchantment/enchantingTable';
import { smithingSlotTakes } from '../../crafting/stationCrafts';
import { smithingSlotsOf, smithingWindow } from '../../inventory/smithingWindow';
import { stonecutterSlotsOf, stonecutterWindow } from '../../inventory/stonecutterWindow';
import { CARTOGRAPHY_LAYOUT, SMITHING_LAYOUT, STONECUTTER_LAYOUT } from '../../inventory/workstationWindow';
import { cartographySlotsOf, cartographyWindow } from '../../inventory/cartographyWindow';
import {
    STONECUTTER_DATA_RECIPE,
    STONECUTTER_INPUT,
    stonecutterInputChanged,
    stonecutterRecipesFor,
    stonecutterResultOf,
    cartographyResultOf,
    smithingResultOf,
    takeCartographyResult,
    takeSmithingResult,
    takeStonecutterResult
} from '../../inventory/workstationTakes';
import type { StationCraft } from '../../inventory/workstationTakes';
import { otherViewersOf, windowBlockOf } from '../../inventory/containerViewers';
import { INVENTORY_RESULT_SLOT, inventoryWindow } from '../../inventory/inventoryWindow';
import type { InventorySlot, WindowGrid } from '../../inventory/inventoryWindow';
import { isStorageScreen, storageWindow } from '../../inventory/storageWindow';
import { crafterDisabledSlotsAt } from '../../inventory/crafterSlots';
import { crafterWindow } from '../../inventory/crafterWindow';
import { WORKBENCH_OWN_SLOTS_FROM_END, WORKBENCH_RESULT_SLOT, workbenchWindow } from '../../inventory/workbenchWindow';
import type { StorageSlot } from '../../inventory/storageWindow';
import { isBrewingFuelItem, isBrewingReagent, isBrewingStand, isPotionInput } from '../../world/brewing';
import { FURNACE_RESULT_SLOT, isCookingStation, stationCooks } from '../../world/cooking';
import type { Item } from '../../item/Item';
import type { InputContext } from '../../player/context/HandlerContext';
import type PlayerSession from '../../player/PlayerSession';
import type { OpenBlockContainer } from '../../player/PlayerSession';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/** The window a client numbers its own inventory screen by. */
const INVENTORY_WINDOW = 0;

/** The inventory's own crafting grid's slots: the first four of the player's crafting input. */
const INVENTORY_GRID_SLOTS = CraftingInput.SMALL * CraftingInput.SMALL;

/** The inventory window's main inventory and hotbar, which a shift-clicked result fills from the hotbar's end. */
const OWN_SLOTS_FROM_END: QuickMoveRange = { start: 9, end: 45, reverse: true };

/**
 * The drag each player has under way, with the window it is in: a drag lasts over several clicks,
 * and a click in another window starts the next one afresh.
 */
const drags = new WeakMap<PlayerSession, { readonly window: number; readonly drag: DragState }>();

/** The player's drag in a window, which a click in another window replaces. */
const dragFor = (session: PlayerSession, window: number): DragState => {
    const kept = drags.get(session);
    if (kept?.window === window) return kept.drag;
    const drag = newDragState();
    drags.set(session, { window, drag });
    return drag;
};

/** Plays a sound a click made at the player's feet, for everyone near but the player's Java client. */
const playClickSound = (session: PlayerSession, { name, volume, pitch }: ClickSound): void => {
    const world = session.getWorld();
    const at = session.getPosition();
    world.playNamedSoundAt(new Vector3(at.getX(), session.getFeetY(), at.getZ()), name, {
        volume,
        pitch: typeof pitch === 'number' ? pitch : pitch.from + world.getServer().getRandom()() * pitch.spread,
        madeBy: session.runtimeId
    });
};

/** A window with a crafting grid in it, and what taking its result reads. */
interface CraftingWindow {
    readonly window: ClickWindow<InventorySlot>;
    readonly grid: WindowGrid;
    /** The grid's side: 2 for the inventory's, 3 for a crafting table's. */
    readonly side: number;
    /** The player's slots a shift-clicked result fills. */
    readonly own: QuickMoveRange;
    /** The crafting table's position, which the craft event names, or undefined for the inventory's grid. */
    readonly station: Vector3 | undefined;
}

/** The sound a loom plays as its result is taken. */
const LOOM_TAKE_SOUND = 'ui.loom.take_result';

/**
 * The sound a grindstone plays as its result is taken, which Java plays as level event 1042.
 * @javaSee GrindstoneMenu$4.onTake
 */
const GRINDSTONE_USE_SOUND = 'block.grindstone.use';

/** The sound a stonecutter plays as its result is taken. */
const STONECUTTER_TAKE_SOUND = 'ui.stonecutter.take_result';

/**
 * The sound a smithing table plays as its result is taken, which Java plays as level event 1044.
 * @javaSee LevelEvent.SOUND_SMITHING_TABLE_USED
 */
const SMITHING_USE_SOUND = 'block.smithing_table.use';

/** The sound a cartography table plays as its result is taken. */
const CARTOGRAPHY_TAKE_SOUND = 'ui.cartography_table.take_result';

/** The most crafts one shift-click or Ctrl+Q makes, which a stack's worth of ingredients bounds. */
const MAX_CRAFTS_AT_ONCE = 64;

/** The input slots an open workstation keeps, as a window reads and writes them. */
const inputsOf = (open: OpenBlockContainer): WindowGrid => ({
    get: (at) => open.inputs[at] ?? null,
    set: (at, item) => {
        open.inputs[at] = item;
    }
});

/**
 * Takes a workstation's result as vanilla's result slot gives it: onto an empty cursor with a
 * click, or onto a carried stack of the same item while it fits, into the player's slots with a
 * shift-click while a whole result fits, again while the station still makes the same item, into
 * the world with Q and into an empty hotbar slot with a number key.
 * @param window - The station's window.
 * @param click - The click on the result slot.
 * @param result - What the result slot holds now, worked out afresh each time.
 * @param take - Uses the station and returns what it made, or undefined when it makes nothing.
 * @param own - The player's slots a shift-clicked result fills.
 * @returns What the click threw.
 * @javaSee AbstractContainerMenu.doClick
 */
const takeResult = (
    window: ClickWindow<InventorySlot>,
    { button, input }: Pick<ContainerClick, 'button' | 'input'>,
    result: () => Item | undefined,
    take: () => Item | undefined,
    own: QuickMoveRange
): readonly Item[] => {
    const carried = window.read(window.cursor);
    switch (input) {
        case 'pickup': {
            const made = result();
            if (made === undefined) return [];
            if (carried === null) {
                const taken = take();
                if (taken !== undefined) window.write(window.cursor, taken);
            } else if (sameItem(carried, made) && carried.getAmount() + made.getAmount() <= carried.getMaxAmount()) {
                const taken = take();
                if (taken !== undefined)
                    window.write(window.cursor, carried.withCount(carried.getAmount() + taken.getAmount()));
            }
            return [];
        }
        case 'quickMove': {
            const first = result();
            for (let takes = 0; takes < MAX_CRAFTS_AT_ONCE; takes++) {
                const made = result();
                if (made === undefined || first === undefined || !sameItem(made, first)) break;
                if (roomInRange(window, made, own) < made.getAmount()) break;
                const taken = take();
                if (taken === undefined) break;
                placeInRange(window, taken, own);
            }
            return [];
        }
        case 'throw': {
            if (carried !== null || result() === undefined) return [];
            const taken = take();
            return taken === undefined ? [] : [taken];
        }
        case 'swap': {
            const target = window.swapSlot(button);
            if (target === undefined || window.read(target) !== null || result() === undefined) return [];
            const taken = take();
            if (taken !== undefined) window.write(target, taken);
            return [];
        }
        default:
            return [];
    }
};

/**
 * The player clicked a slot of a window.
 *
 * A click in the player's own inventory, a storage block's screen, a cooking station's, a
 * brewing stand's, a crafter's or a workstation's moves stacks as vanilla's menus do
 * (`containerClicks`), and throws what it throws into the world. A move in a block's slots
 * reaches every other player with the block open. A click on the crafting grid's result crafts
 * (`gridCraft`), in the inventory as at a crafting table, and a click on a workstation's result
 * uses the station: the enchanting table, the anvil, the grindstone, the loom, a trader, the
 * beacon, the stonecutter and the smithing table each take it by the rule Bedrock's
 * `ItemStackRequest` takes it by, and the cartography table by vanilla's. A click in a lectern's
 * screen moves nothing yet ([#4080](https://github.com/JSPrismarine/JSPrismarine/issues/4080)),
 * and nor does a spectator's, as vanilla's does not.
 *
 * Whatever the click did, the window is shown back as the server holds it, cursor included: the
 * client moved the stacks on its own screen as it clicked, and a move the server did not make has
 * to go back.
 * @javaSee ServerGamePacketListenerImpl.handleContainerClick
 */
export default class ClickContainerHandler implements IntentHandler<'clickContainer'> {
    public static readonly Kind = 'clickContainer';

    /** Carries the click out, then shows the window back. */
    public handle(
        { window, slot, button, input }: Intent<'clickContainer'>,
        { session, step, services }: InputContext
    ): undefined {
        const player = session.getPlayer();
        const open = session.getOpenBlockContainer();
        const blockWindow = window !== INVENTORY_WINDOW && open?.windowId === window ? open : undefined;
        if (player.gamemode !== Gametype.SPECTATOR) {
            const click = { slot, button, input };
            const creative = player.gamemode === Gametype.CREATIVE;
            const thrown =
                window === INVENTORY_WINDOW
                    ? this.clickInventory(session, click, creative, services)
                    : blockWindow === undefined
                      ? []
                      : this.clickScreen(session, blockWindow, click, creative, step, services);
            if (thrown.length > 0)
                step.output(session.getWorld().dropFromPlayer(player, [...thrown], session.runtimeId));
        }

        step.output(session.sendInventory());
        step.output(session.sendOwnSlot('cursor', 0));
        if (blockWindow?.screen === WindowTypes.WORKBENCH) {
            step.output(session.presenter.showContainerSlots(blockWindow, this.workbenchSlots(session, services)));
        } else if (blockWindow?.screen === WindowTypes.ENCHANTMENT) {
            step.output(session.presenter.showContainerSlots(blockWindow, tableSlotsOf(blockWindow)));
        } else if (blockWindow?.screen === WindowTypes.TRADE) {
            step.output(
                session.presenter.showContainerSlots(blockWindow, merchantSlotsOf(blockWindow, services.content))
            );
        } else if (blockWindow?.screen === WindowTypes.BEACON) {
            step.output(session.presenter.showContainerSlots(blockWindow, beaconSlotsOf(blockWindow)));
        } else if (blockWindow?.screen === WindowTypes.STONECUTTER) {
            step.output(
                session.presenter.showContainerSlots(blockWindow, stonecutterSlotsOf(blockWindow, services.content))
            );
        } else if (blockWindow?.screen === WindowTypes.SMITHING_TABLE) {
            step.output(
                session.presenter.showContainerSlots(blockWindow, smithingSlotsOf(blockWindow, services.content))
            );
        } else if (blockWindow?.screen === WindowTypes.CARTOGRAPHY) {
            const level = session.getWorld().getLevel();
            step.output(session.presenter.showContainerSlots(blockWindow, cartographySlotsOf(blockWindow, level)));
        } else if (blockWindow?.screen === WindowTypes.ANVIL) {
            step.output(session.presenter.showContainerSlots(blockWindow, tableSlotsOf(blockWindow)));
            step.output(
                showAnvilResult(
                    session,
                    blockWindow,
                    services.content.enchantments,
                    player.gamemode === Gametype.CREATIVE
                )
            );
        } else if (blockWindow?.screen === WindowTypes.GRINDSTONE) {
            const result = grindstonePreview(blockWindow.inputs, services.content) ?? null;
            step.output(
                session.presenter.showContainerSlots(blockWindow, [
                    ...tableSlotsOf(blockWindow),
                    { slot: GRINDSTONE_RESULT_SLOT, item: result }
                ])
            );
        } else if (blockWindow?.screen === WindowTypes.LOOM) {
            refreshLoom(blockWindow, services.content);
            step.output(session.presenter.showContainerSlots(blockWindow, loomSlotsOf(blockWindow)));
        } else if (blockWindow !== undefined) {
            const contents = openContainerContents(session, windowBlockOf(blockWindow), blockWindow.identifier);
            step.output(
                session.presenter.showContainerSlots(
                    blockWindow,
                    contents.map((item, at) => ({ slot: at, item }))
                )
            );
        }
    }

    /** Carries a click out in a block's or a trader's screen, by the screen it is. */
    private clickScreen(
        session: PlayerSession,
        open: OpenBlockContainer,
        click: ContainerClick,
        creative: boolean,
        step: InputContext['step'],
        services: InputContext['services']
    ): readonly Item[] {
        switch (open.screen) {
            case WindowTypes.WORKBENCH:
                return this.clickWorkbench(session, open, click, creative, services);
            case WindowTypes.ENCHANTMENT:
                return this.clickEnchanting(session, open, click, creative, step, services);
            case WindowTypes.ANVIL:
                return this.clickAnvil(session, open, click, creative, services);
            case WindowTypes.GRINDSTONE:
                return this.clickGrindstone(session, open, click, creative, services);
            case WindowTypes.LOOM:
                return this.clickLoom(session, open, click, creative, services);
            case WindowTypes.TRADE:
                return this.clickTrade(session, open, click, creative, services);
            case WindowTypes.BEACON:
                return this.clickBeacon(session, open, click, creative);
            case WindowTypes.STONECUTTER:
                return this.clickStonecutter(session, open, click, creative, step, services);
            case WindowTypes.SMITHING_TABLE:
                return this.clickSmithing(session, open, click, creative, services);
            case WindowTypes.CARTOGRAPHY:
                return this.clickCartography(session, open, click, creative);
            default:
                return this.clickBlock(session, open, click, creative, step);
        }
    }

    /**
     * Carries a click out in a window, as `containerClicks` works it out, and plays the sound it
     * made, such as a bundle's, at the player. The player's own Java client plays it itself.
     * @returns What the click did.
     * @javaSee Entity.playSound(Lnet/minecraft/sounds/SoundEvent;FF)V
     */
    private carryOut<S>(
        session: PlayerSession,
        window: ClickWindow<S>,
        click: ContainerClick,
        creative: boolean,
        drag: DragState
    ): ClickOutcome {
        const outcome = clickWindow(window, click, creative, drag);
        if (outcome.sound !== undefined) playClickSound(session, outcome.sound);
        return outcome;
    }

    /**
     * Carries a click out in the player's own inventory, over its 2x2 crafting grid too. A click on
     * the grid's result crafts instead of moving a stack.
     * @returns What the click threw.
     */
    private clickInventory(
        session: PlayerSession,
        click: ContainerClick,
        creative: boolean,
        services: InputContext['services']
    ): readonly Item[] {
        const player = session.getPlayer();
        const input = player.getCraftingInput();
        input.useGrid(CraftingInput.SMALL);
        const grid: WindowGrid = {
            get: (slot) => (slot < INVENTORY_GRID_SLOTS ? input.get(slot) : null),
            set: (slot, item) => {
                if (slot < INVENTORY_GRID_SLOTS) input.set(slot, item);
            }
        };
        const window = inventoryWindow(player.getInventory(), undefined, grid);
        const drag = dragFor(session, INVENTORY_WINDOW);
        if (click.slot !== INVENTORY_RESULT_SLOT) return this.carryOut(session, window, click, creative, drag).thrown;
        if (endDrag(drag)) return [];
        return this.takeCraft(
            session,
            { window, grid, side: CraftingInput.SMALL, own: OWN_SLOTS_FROM_END, station: undefined },
            click,
            creative,
            services
        );
    }

    /**
     * Carries a click out in a crafting table's screen, over the player's 3x3 crafting grid. A click
     * on the grid's result crafts instead of moving a stack.
     * @returns What the click threw.
     */
    private clickWorkbench(
        session: PlayerSession,
        open: OpenBlockContainer,
        click: ContainerClick,
        creative: boolean,
        services: InputContext['services']
    ): readonly Item[] {
        const player = session.getPlayer();
        const input = player.getCraftingInput();
        input.useGrid(CraftingInput.LARGE);
        const grid: WindowGrid = { get: (slot) => input.get(slot), set: (slot, item) => input.set(slot, item) };
        const window = workbenchWindow(player.getInventory(), grid);
        const drag = dragFor(session, open.windowId);
        if (click.slot !== WORKBENCH_RESULT_SLOT) return this.carryOut(session, window, click, creative, drag).thrown;
        if (endDrag(drag)) return [];
        return this.takeCraft(
            session,
            { window, grid, side: CraftingInput.LARGE, own: WORKBENCH_OWN_SLOTS_FROM_END, station: open.position },
            click,
            creative,
            services
        );
    }

    /**
     * Carries a click out in an enchanting table's screen, over the two slots the window keeps, and
     * redraws the table's rows when the item in it changed, as vanilla's menu does on any change.
     * @returns What the click threw.
     * @javaSee EnchantmentMenu.slotsChanged
     */
    private clickEnchanting(
        session: PlayerSession,
        open: OpenBlockContainer,
        click: ContainerClick,
        creative: boolean,
        step: InputContext['step'],
        services: InputContext['services']
    ): readonly Item[] {
        const before = open.inputs[ENCHANTING_ITEM_SLOT] ?? null;
        const table: WindowGrid = {
            get: (slot) => open.inputs[slot] ?? null,
            set: (slot, item) => {
                open.inputs[slot] = item;
            }
        };
        const window = enchantingWindow(session.getPlayer().getInventory(), table);
        const outcome = this.carryOut(session, window, click, creative, dragFor(session, open.windowId));
        if ((open.inputs[ENCHANTING_ITEM_SLOT] ?? null) !== before) {
            step.output(refreshEnchantOptions(session, open, services.content.enchantments, session.getWorld()));
        }
        return outcome.thrown;
    }

    /**
     * Carries a click out in a beacon's screen, over the payment slot the window keeps.
     * @returns What the click threw.
     */
    private clickBeacon(
        session: PlayerSession,
        open: OpenBlockContainer,
        click: ContainerClick,
        creative: boolean
    ): readonly Item[] {
        const payment: WindowGrid = {
            get: (slot) => open.inputs[slot] ?? null,
            set: (slot, item) => {
                open.inputs[slot] = item;
            }
        };
        const window = beaconWindow(session.getPlayer().getInventory(), payment);
        return clickWindow(window, click, creative, dragFor(session, open.windowId)).thrown;
    }

    /**
     * Carries a click out in a stonecutter's screen, over the input slot the window keeps. A click
     * on the result cuts one of the input by the picked recipe, as vanilla's result slot does, and
     * plays the stonecutter's sound at the block. The pick is forgotten when the kind of item in
     * the input changes, and the client is told.
     * @returns What the click threw.
     * @javaSee StonecutterMenu$2.onTake
     */
    private clickStonecutter(
        session: PlayerSession,
        open: OpenBlockContainer,
        { slot, button, input }: ContainerClick,
        creative: boolean,
        step: InputContext['step'],
        services: InputContext['services']
    ): readonly Item[] {
        const { content } = services;
        const picked = open.pickedRecipe;
        const before = open.inputs[STONECUTTER_INPUT] ?? null;
        const window = stonecutterWindow(
            session.getPlayer().getInventory(),
            inputsOf(open),
            (item) => stonecutterRecipesFor({ inputs: [item] }, content).length > 0
        );
        const drag = dragFor(session, open.windowId);
        let thrown: readonly Item[] = [];
        if (slot !== STONECUTTER_LAYOUT.result) {
            thrown = this.carryOut(session, window, { slot, button, input }, creative, drag).thrown;
            stonecutterInputChanged(open, before);
        } else if (!endDrag(drag)) {
            thrown = takeResult(
                window,
                { button, input },
                () => stonecutterResultOf(open, content),
                () =>
                    this.stationTaken(
                        session,
                        open,
                        takeStonecutterResult(open, content),
                        STONECUTTER_TAKE_SOUND,
                        services
                    ),
                STONECUTTER_LAYOUT.ownFromEnd
            );
        }
        if (open.pickedRecipe !== picked) {
            const shown = new Map([[STONECUTTER_DATA_RECIPE, open.pickedRecipe ?? -1]]);
            step.output(session.presenter.showContainerData(open, shown));
        }
        return thrown;
    }

    /**
     * Carries a click out in a smithing table's screen, over the template, base and addition slots
     * the window keeps. A click on the result spends one of each, as vanilla's result slot does,
     * and plays the smithing table's sound at the block.
     * @returns What the click threw.
     * @javaSee SmithingMenu.onTake
     */
    private clickSmithing(
        session: PlayerSession,
        open: OpenBlockContainer,
        { slot, button, input }: ContainerClick,
        creative: boolean,
        services: InputContext['services']
    ): readonly Item[] {
        const { content } = services;
        const window = smithingWindow(session.getPlayer().getInventory(), inputsOf(open), (at, item) =>
            smithingSlotTakes(content, at, item)
        );
        const drag = dragFor(session, open.windowId);
        if (slot !== SMITHING_LAYOUT.result)
            return this.carryOut(session, window, { slot, button, input }, creative, drag).thrown;
        if (endDrag(drag)) return [];
        return takeResult(
            window,
            { button, input },
            () => smithingResultOf(open, content)?.stack,
            () => this.stationTaken(session, open, takeSmithingResult(open, content), SMITHING_USE_SOUND, services),
            SMITHING_LAYOUT.ownFromEnd
        );
    }

    /**
     * Carries a click out in a cartography table's screen, over the map and second slots the
     * window keeps. A click on the result spends one of each and saves a zoomed or locked map
     * under a new id, as vanilla's result slot does, and plays the table's sound at the block.
     * @returns What the click threw.
     * @javaSee CartographyTableMenu$5.onTake
     */
    private clickCartography(
        session: PlayerSession,
        open: OpenBlockContainer,
        { slot, button, input }: ContainerClick,
        creative: boolean
    ): readonly Item[] {
        const world = session.getWorld();
        const level = world.getLevel();
        const window = cartographyWindow(session.getPlayer().getInventory(), inputsOf(open));
        const drag = dragFor(session, open.windowId);
        if (slot !== CARTOGRAPHY_LAYOUT.result)
            return this.carryOut(session, window, { slot, button, input }, creative, drag).thrown;
        if (endDrag(drag)) return [];
        return takeResult(
            window,
            { button, input },
            () => cartographyResultOf(open, level),
            () => {
                const taken = takeCartographyResult(open, level);
                if (taken !== undefined) world.playNamedSoundAt(open.position, CARTOGRAPHY_TAKE_SOUND);
                return taken;
            },
            CARTOGRAPHY_LAYOUT.ownFromEnd
        );
    }

    /**
     * What a stonecutter's or a smithing table's take gives: the stack, after the recipe's
     * advancement and the craft event are raised and the station's sound plays at the block for
     * everyone near.
     */
    private stationTaken(
        session: PlayerSession,
        open: OpenBlockContainer,
        made: StationCraft | undefined,
        sound: string,
        services: InputContext['services']
    ): Item | undefined {
        if (made === undefined) return undefined;
        const world = session.getWorld();
        advancementItemCrafted(session, made.recipeId, [...made.spent]);
        services.events.post('playerCraft', new PlayerCraftEvent(session, world, made.stack, open.position));
        world.playNamedSoundAt(open.position, sound);
        return made.stack;
    }

    /**
     * Carries a click out in a trade screen, over the two payment slots the window keeps. A click on
     * the result trades, as vanilla's result slot does: onto the cursor with a click, into the
     * player's slots with a shift-click, again and again while the payment still pays and the
     * trade still fits, into the world with Q and into an empty hotbar slot with a number key.
     * @returns What the click threw.
     * @javaSee MerchantResultSlot.onTake
     * @javaSee MerchantMenu.quickMoveStack
     */
    private clickTrade(
        session: PlayerSession,
        open: OpenBlockContainer,
        { slot, button, input }: ContainerClick,
        creative: boolean,
        services: InputContext['services']
    ): readonly Item[] {
        const payment: WindowGrid = {
            get: (at) => open.inputs[at] ?? null,
            set: (at, item) => {
                open.inputs[at] = item;
            }
        };
        const window = merchantWindow(session.getPlayer().getInventory(), payment);
        const drag = dragFor(session, open.windowId);
        if (slot !== MERCHANT_RESULT_SLOT)
            return this.carryOut(session, window, { slot, button, input }, creative, drag).thrown;
        if (endDrag(drag)) return [];

        const trade = open.trade;
        if (trade === undefined) return [];
        /** The offer the payment pays for now, ready to take, or undefined when it pays for none. */
        const offered = () => {
            const offers = trade.source.offers(trade.context());
            const index = merchantOfferFor(offers, [payment.get(0), payment.get(1)], open.pickedOffer);
            return index === undefined
                ? undefined
                : takeMerchantOffer(session.getPlayer(), open, index, services.content);
        };
        /** Spends the payment the take owes and moves the trader, then gives the stack. */
        const take = (made: NonNullable<ReturnType<typeof offered>>): Item => {
            for (const [at, count] of made.owed) {
                const held = payment.get(at);
                const left = (held?.getAmount() ?? 0) - count;
                payment.set(at, held !== null && left > 0 ? held.withCount(left) : null);
            }
            made.commit();
            return made.stack;
        };
        const carried = window.read(window.cursor);
        switch (input) {
            case 'pickup': {
                const made = offered();
                if (made === undefined) return [];
                if (carried === null) window.write(window.cursor, take(made));
                else if (
                    sameItem(carried, made.stack) &&
                    carried.getAmount() + made.stack.getAmount() <= carried.getMaxAmount()
                ) {
                    window.write(window.cursor, carried.withCount(carried.getAmount() + take(made).getAmount()));
                }
                return [];
            }
            case 'quickMove': {
                for (let trades = 0; trades < MAX_CRAFTS_AT_ONCE; trades++) {
                    const made = offered();
                    if (made === undefined) break;
                    if (roomInRange(window, made.stack, MERCHANT_OWN_SLOTS_FROM_END) < made.stack.getAmount()) break;
                    placeInRange(window, take(made), MERCHANT_OWN_SLOTS_FROM_END);
                }
                return [];
            }
            case 'throw': {
                const made = carried === null ? offered() : undefined;
                return made === undefined ? [] : [take(made)];
            }
            case 'swap': {
                const target = window.swapSlot(button);
                const made = target === undefined || window.read(target) !== null ? undefined : offered();
                if (target !== undefined && made !== undefined) window.write(target, take(made));
                return [];
            }
            default:
                return [];
        }
    }

    /**
     * Carries a click out in an anvil's screen, over the two input slots the window keeps. A click
     * on the result uses the anvil, as vanilla's result slot does: onto an empty cursor with a
     * click, into the player's slots with a shift-click while it fits, into the world with Q and
     * into an empty hotbar slot with a number key. The result can be taken only while it costs
     * something and the player has the levels, or has infinite materials. Known gap: the anvil
     * does not wear down as it is used ([#3980](https://github.com/JSPrismarine/JSPrismarine/issues/3980)).
     * @returns What the click threw.
     * @javaSee AnvilMenu.mayPickup
     * @javaSee AnvilMenu.onTake
     */
    private clickAnvil(
        session: PlayerSession,
        open: OpenBlockContainer,
        { slot, button, input }: ContainerClick,
        creative: boolean,
        services: InputContext['services']
    ): readonly Item[] {
        const window = anvilWindow(session.getPlayer().getInventory(), inputsOf(open));
        const drag = dragFor(session, open.windowId);
        if (slot !== ANVIL_RESULT_SLOT)
            return this.carryOut(session, window, { slot, button, input }, creative, drag).thrown;
        if (endDrag(drag)) return [];

        const registry = services.content.enchantments;
        const level = Math.trunc(session.getPlayer().getExperience().getLevel());
        /** The result while it costs something the player can pay, or has infinite materials for. */
        const result = (): Item | undefined => {
            const base = open.inputs[0] ?? null;
            const addition = open.inputs[1] ?? null;
            if (base === null) return undefined;
            const preview = anvilPreview(registry, {
                base,
                ...(addition === null ? {} : { addition }),
                ...(open.typedName === undefined ? {} : { name: open.typedName }),
                unlimitedMaterials: creative
            });
            if (preview.stack === undefined || preview.cost <= 0) return undefined;
            return creative || level >= preview.cost ? preview.stack : undefined;
        };
        return takeResult(
            window,
            { button, input },
            result,
            () => takeFromAnvilSlots(registry, session, open.inputs, open.typedName, creative)?.stack,
            ANVIL_OWN_SLOTS_FROM_END
        );
    }

    /**
     * Carries a click out in a grindstone's screen, over the two input slots the window keeps. A
     * click on the result uses the grindstone, as vanilla's result slot does: both inputs are spent
     * and the experience the enchantments taken off were worth drops at the block as orbs.
     * @returns What the click threw.
     * @javaSee GrindstoneMenu$4.onTake
     */
    private clickGrindstone(
        session: PlayerSession,
        open: OpenBlockContainer,
        { slot, button, input }: ContainerClick,
        creative: boolean,
        services: InputContext['services']
    ): readonly Item[] {
        const window = grindstoneWindow(session.getPlayer().getInventory(), inputsOf(open));
        const drag = dragFor(session, open.windowId);
        if (slot !== GRINDSTONE_RESULT_SLOT) return clickWindow(window, { slot, button, input }, creative, drag).thrown;
        if (endDrag(drag)) return [];

        const world = session.getWorld();
        return takeResult(
            window,
            { button, input },
            () => grindstonePreview(open.inputs, services.content),
            () => {
                const made = takeGrindstoneResult(open.inputs, services.content, (bound) =>
                    Math.floor(services.random() * bound)
                );
                if (made === undefined) return undefined;
                awardGrindstoneExperience(
                    () => world.dataEntities().runtime.experienceOrbs,
                    open.position,
                    made.experience
                );
                world.playNamedSoundAt(open.position, GRINDSTONE_USE_SOUND);
                return made.stack;
            },
            GRINDSTONE_OWN_SLOTS_FROM_END
        );
    }

    /**
     * Carries a click out in a loom's screen, over the three input slots the window keeps. A click
     * on the result takes the banner with the picked pattern, spending a banner and a dye and
     * keeping the banner pattern item, and plays the loom's sound.
     * @returns What the click threw.
     * @javaSee LoomMenu$6.onTake
     */
    private clickLoom(
        session: PlayerSession,
        open: OpenBlockContainer,
        { slot, button, input }: ContainerClick,
        creative: boolean,
        services: InputContext['services']
    ): readonly Item[] {
        const window = loomWindow(session.getPlayer().getInventory(), inputsOf(open));
        const drag = dragFor(session, open.windowId);
        if (slot !== LOOM_RESULT_SLOT) {
            const thrown = clickWindow(window, { slot, button, input }, creative, drag).thrown;
            refreshLoom(open, services.content);
            return thrown;
        }
        if (endDrag(drag)) return [];

        return takeResult(
            window,
            { button, input },
            () => loomPreview(open),
            () => {
                const made = takeLoomResult(open, services.content);
                if (made !== undefined) session.getWorld().playNamedSoundAt(open.position, LOOM_TAKE_SOUND);
                return made;
            },
            LOOM_OWN_SLOTS_FROM_END
        );
    }

    /**
     * The crafting table's grid and the stack it makes, by the window slot the client shows each in:
     * 0 the result, then the grid from 1.
     */
    private workbenchSlots(session: PlayerSession, services: InputContext['services']) {
        return workbenchSlotsOf(services.content, session.getPlayer().getCraftingInput());
    }

    /**
     * Takes the inventory grid's result, as vanilla's result slot gives it: onto the cursor with a
     * click, while a whole result still fits the inventory with a shift-click, into the world with Q
     * (and again with Ctrl+Q while the grid still crafts), into an empty hotbar slot with a number
     * key, and copied onto an empty cursor with a creative middle click. Each craft spends the grid
     * and raises `recipe_crafted` and the craft event.
     * @returns What the click threw.
     * @javaSee ResultSlot.onTake
     */
    private takeCraft(
        session: PlayerSession,
        { window, grid, side, own, station }: CraftingWindow,
        { input, button }: ContainerClick,
        creative: boolean,
        services: InputContext['services']
    ): readonly Item[] {
        const inventory = session.getPlayer().getInventory();
        const slots = () => Array.from({ length: side * side }, (_, slot) => grid.get(slot));
        const craft = () => gridCraftOf(services.content, slots(), side);
        // Post-processed only as it is taken, so a crafted map is saved once, and never for a take that did not happen.
        const taken = (made: GridCraft): Item => takenOutputOf(made, () => session.getWorld().getLevel());
        const thrown: Item[] = [];
        const spend = (made: GridCraft): void => {
            const spent = spendGridCraft(grid, made, (left) => {
                const over = inventory.container('inventory').add(left);
                if (over > 0) thrown.push(left.withCount(over));
            });
            advancementItemCrafted(session, made.recipeId, spent);
            services.events.post(
                'playerCraft',
                new PlayerCraftEvent(session, session.getWorld(), made.output, station)
            );
        };
        const carried = window.read(window.cursor);
        switch (input) {
            case 'pickup': {
                const made = craft();
                if (made === undefined) break;
                if (carried === null) window.write(window.cursor, taken(made));
                else if (
                    sameItem(carried, made.output) &&
                    carried.getAmount() + made.output.getAmount() <= carried.getMaxAmount()
                ) {
                    window.write(window.cursor, carried.withCount(carried.getAmount() + made.output.getAmount()));
                } else break;
                spend(made);
                break;
            }
            case 'quickMove': {
                for (let crafts = 0; crafts < MAX_CRAFTS_AT_ONCE; crafts++) {
                    const made = craft();
                    if (made === undefined || roomInRange(window, made.output, own) < made.output.getAmount()) break;
                    placeInRange(window, taken(made), own);
                    spend(made);
                }
                break;
            }
            case 'throw': {
                if (carried !== null) break;
                for (let crafts = 0; crafts < (button === 1 ? MAX_CRAFTS_AT_ONCE : 1); crafts++) {
                    const made = craft();
                    if (made === undefined) break;
                    thrown.push(taken(made));
                    spend(made);
                }
                break;
            }
            case 'swap': {
                const target = window.swapSlot(button);
                const made = target === undefined || window.read(target) !== null ? undefined : craft();
                if (target === undefined || made === undefined) break;
                window.write(target, taken(made));
                spend(made);
                break;
            }
            case 'clone': {
                const made = creative && carried === null ? craft() : undefined;
                if (made !== undefined) window.write(window.cursor, made.output.withCount(made.output.getMaxAmount()));
                break;
            }
            default:
                break;
        }
        return thrown;
    }

    /**
     * The window a block's screen is laid out as, for a storage block, a crafter, a cooking station
     * or a brewing stand, or undefined for a screen whose clicks are not applied yet.
     */
    private blockWindowOf(
        session: PlayerSession,
        open: OpenBlockContainer,
        block: OpenContainerSlots
    ): ClickWindow<StorageSlot> | undefined {
        const inventory = session.getPlayer().getInventory();
        if (isStorageScreen(open.screen)) return storageWindow(open.identifier, block, inventory);
        if (open.screen === WindowTypes.CRAFTER) {
            return crafterWindow(block, inventory, crafterDisabledSlotsAt(session, windowBlockOf(open)));
        }
        const content = session.getServer().getContent();
        if (isBrewingStand(open.identifier)) {
            const stack = (item: Item) => ({ identifier: item.getName(), meta: item.meta });
            return brewingWindow(block, inventory, {
                potionInput: (item) => content !== undefined && isPotionInput(content, stack(item)),
                reagent: (item) => content !== undefined && isBrewingReagent(content, stack(item)),
                fuel: (item) => content !== undefined && isBrewingFuelItem(content, item.getName())
            });
        }
        if (!isCookingStation(open.identifier)) return undefined;
        return furnaceWindow(block, inventory, {
            cooks: (item) =>
                content !== undefined &&
                stationCooks(content, open.identifier, { identifier: item.getName(), meta: item.meta }),
            burns: (item) => item.getBurnTime() > 0
        });
    }

    /**
     * Carries a click out in a block's screen, keeps what it moved in the block and shows every
     * other player at the block the slots that changed. Taking from a cooking station's result
     * pays out the experience of everything it cooked since it last paid, as vanilla's result
     * slot does.
     * @returns What the click threw.
     * @javaSee FurnaceResultSlot.checkTakeAchievements
     */
    private clickBlock(
        session: PlayerSession,
        open: OpenBlockContainer,
        click: ContainerClick,
        creative: boolean,
        step: InputContext['step']
    ): readonly Item[] {
        const block = openContainerSlots(session, windowBlockOf(open), open.identifier);
        const window = block === undefined ? undefined : this.blockWindowOf(session, open, block);
        if (block === undefined || window === undefined) return [];
        const before = Array.from({ length: block.size }, (_, at) => block.get(at));
        const outcome = this.carryOut(session, window, click, creative, dragFor(session, open.windowId));
        if (!outcome.applied) {
            block.rollBack();
            return [];
        }
        block.commit();
        const changed = before.flatMap((held, at) => (block.get(at) === held ? [] : [at]));
        const tookResult =
            (before[FURNACE_RESULT_SLOT]?.getAmount() ?? 0) > (block.get(FURNACE_RESULT_SLOT)?.getAmount() ?? 0);
        if (isCookingStation(open.identifier) && tookResult) payCookingExperienceTo(session, open);
        if (changed.length > 0) {
            for (const other of otherViewersOf(session, open)) {
                step.output(
                    other.viewer.presenter.showContainerSlots(
                        other.window,
                        changed.map((at) => ({ slot: at, item: other.slots.get(at) }))
                    )
                );
            }
        }
        return outcome.thrown;
    }
}
