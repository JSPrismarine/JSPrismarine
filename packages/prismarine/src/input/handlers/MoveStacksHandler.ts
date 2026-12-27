import { javaItemToBedrock } from '@jsprismarine/mapping';
import type { RecipeInput, RecipeItemStack } from '@jsprismarine/recipes';
import { recipeIngredients, recipeResult } from '@jsprismarine/recipes';
import { Gametype, WindowTypes } from '@jsprismarine/minecraft';

import { advancementBrewedPotion, advancementItemCrafted } from '../../advancement/triggers';
import { autoCraftInputsMatch, javaRequirement } from '../../crafting/autoCraft';
import type { ConsumedCraftingInput, CraftingRequirement } from '../../crafting/autoCraft';
import CraftingInput from '../../crafting/CraftingInput';
import { builtInResult, javaStackOf, postProcessedMap, transmuted } from '../../crafting/craftedStacks';
import { smithingInputOf, stonecutterInputOf } from '../../crafting/stationCrafts';
import { refreshEnchantOptions } from '../../enchantment/enchantingTable';
import PlayerCraftEvent from '../../events/player/PlayerCraftEvent';
import type { ExperienceHolder } from '../../entity/Experience';
import { BEACON_PAYMENT_SLOT } from '../../inventory/beaconWindow';
import { LAPIS } from '../../inventory/enchantingWindow';
import { blockScreenStillValid, openContainerSlots } from '../../inventory/containerStore';
import { openMountWindow } from '../../inventory/mountWindow';
import { slotCapacity } from '../../inventory/screenWindows';
import type { OpenContainerSlots } from '../../inventory/containerStore';
import { otherViewersOf, windowBlockOf } from '../../inventory/containerViewers';
import type HumanInventory from '../../inventory/HumanInventory';
import type { ItemContainer } from '../../inventory/ItemContainer';
import { takeMerchantOffer } from '../../inventory/merchantTrade';
import { moveStack, sameItem, splitOff, swapStacks, takeStack } from '../../inventory/stackMoves';
import type { StackSlots } from '../../inventory/stackMoves';
import type {
    AnsweredSlot,
    PickedItem,
    ShownResult,
    StackAnswer,
    StackRefusal,
    StackRequest,
    StackSlot,
    StackSlotNames
} from '../../inventory/stackRequest';
import {
    takeAnvilResult,
    takeEnchantRow,
    WORKSTATION_ITEM,
    WORKSTATION_MATERIAL
} from '../../inventory/workstationTakes';
import { LOOM_BANNER, LOOM_DYE, loomResultNamed } from '../../crafting/loom';
import {
    awardGrindstoneExperience,
    GRINDSTONE_BOTTOM,
    GRINDSTONE_TOP,
    takeGrindstoneResult
} from '../../enchantment/grindstone';
import { Item } from '../../item/Item';
import { stackComponentsOf } from '../../item/stackComponents';
import type { InputContext } from '../../player/context/HandlerContext';
import type PlayerSession from '../../player/PlayerSession';
import type { OpenBlockContainer } from '../../player/PlayerSession';
import { beaconChoiceRefusal, beaconLevelsIn, storeBeaconEffects } from '../../world/beacon';
import type { BeaconEffects } from '../../world/beacon';
import { BREWING_BOTTLE_SLOTS, BREWING_INGREDIENT_SLOT, isBrewingStand } from '../../world/brewing';
import { FURNACE_RESULT_SLOT, isCookingStation } from '../../world/cooking';
import { payCookingExperienceTo } from '../../inventory/furnaceResult';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/** What a whole intent's requests changed, gathered so each is shown once they have all run. */
interface Changes {
    /** Workstation inputs, so an enchanting table's rows are redrawn once. */
    readonly station: Set<number>;
    /** The block's own slots, so every other player at the block can be told. */
    readonly block: Set<number>;
    /** Accepted item drops, spawned before the answers are shown. */
    readonly drops: Item[];
}

/** Everything one request may change, as it stood before the request ran. */
interface Snapshot {
    readonly slots: readonly (Item | null)[];
    readonly armor: readonly (Item | null)[];
    readonly offhand: readonly (Item | null)[];
    readonly cursor: readonly (Item | null)[];
    readonly grid: readonly (Item | null)[];
    readonly gridSize: number;
    readonly inputs: readonly (Item | null)[];
}

/** The ingredients a recipe-book auto-craft must spend across the grid and player inventory. */
interface AutoCraftPlan {
    readonly recipeId: string;
    readonly crafts: number;
    readonly requirements: readonly CraftingRequirement[];
    readonly spent: ConsumedCraftingInput[];
    output?: Item;
}

/** The empty bottle a brewing stand's bottle slots take from a Java click and not from a Bedrock client. */
const GLASS_BOTTLE = 'minecraft:glass_bottle';

/**
 * Whether a block's slot takes `item` from a Bedrock client where the pinned servers decide it
 * otherwise than its window decides a Java click, or undefined where they agree. A cooking
 * station's result slot, a brewing stand's ingredient slot and a crafter's slot its player
 * turned off take anything, and a brewing stand's bottle slots take no glass bottle.
 * @param screen - The open screen.
 * @param slot - The block's slot.
 * @param item - The stack going in.
 * @bdsSee furnace-fuel-slot
 * @bdsSee blast-furnace-result-slot
 * @bdsSee smoker-result-slot
 * @bdsSee brewing-stand-slots
 * @bdsSee crafter-disabled-slot
 */
const bedrockBlockSlotTakes = (screen: WindowTypes, slot: number, item: Item): boolean | undefined => {
    switch (screen) {
        case WindowTypes.FURNACE:
        case WindowTypes.BLAST_FURNACE:
        case WindowTypes.SMOKER:
            return slot === FURNACE_RESULT_SLOT ? true : undefined;
        case WindowTypes.BREWING_STAND:
            if (slot === BREWING_INGREDIENT_SLOT) return true;
            return slot < BREWING_BOTTLE_SLOTS && item.getName() === GLASS_BOTTLE ? false : undefined;
        case WindowTypes.CRAFTER:
            return true;
        default:
            return undefined;
    }
};

/**
 * A player's experience as a take reads it, whose writes wait for `later`: the levels it spends
 * leave the player only once the request that spent them has passed.
 */
const deferredExperience = (holder: ExperienceHolder, later: (write: () => void) => void): ExperienceHolder => ({
    getLevel: () => holder.getLevel(),
    getProgress: () => holder.getProgress(),
    setLevel: (level) => later(() => holder.setLevel(level)),
    setProgress: (progress) => later(() => holder.setProgress(progress))
});

/** A window's block position as the content packages take one, which is whole numbers. */
const blockPositionOf = windowBlockOf;

/** Builds the stack a recipe makes from the result its entry showed the client. */
const shownResultOf = (
    javaId: string,
    result: ShownResult,
    content: InputContext['services']['content']
): Item | undefined => {
    const mapped = javaItemToBedrock(javaId);
    if (mapped.kind === 'unknown') return undefined;

    return new Item({
        runtimeId: result.runtimeId,
        name: mapped.bedrock.identifier,
        meta: result.meta,
        count: result.count,
        blockRuntimeId: result.blockRuntimeId,
        content
    });
};

/** The item a creative pick names, as the server's items number it. */
const pickedItemOf = ({ name, runtimeId, meta, blockRuntimeId }: PickedItem): Item =>
    new Item({ runtimeId, name, meta, ...(blockRuntimeId === undefined ? {} : { blockRuntimeId }) });

/**
 * The player asked for stacks to move between slots, as one or more requests each applied all
 * or nothing ([the stack request model](../../inventory/stackRequest.ts)).
 *
 * Every request is answered, done or refused, through the presenter's `answerStackRequests`.
 * With Bedrock's new inventory system the client holds its change back until the server agrees,
 * so silence is what left a creative pick refusing to go anywhere, and a refusal is a clean one:
 * the client puts back what it had rather than drifting out of step. A step that throws is
 * answered the same way, once the request has been rolled back.
 *
 * Every write happens in the input step: the slots, the trades and the stacks it drops. What is
 * left is telling people, which goes to `step.output` as one ordered run of sends.
 */
export default class MoveStacksHandler implements IntentHandler<'moveStacks'> {
    public static readonly Kind = 'moveStacks';

    /** Applies each request, then shows the answers and what the requests changed. */
    public handle({ requests, names }: Intent<'moveStacks'>, context: InputContext): undefined {
        const { session, services, step } = context;
        const player = session.getPlayer();
        const changes: Changes = { station: new Set(), block: new Set(), drops: [] };

        const answers = session.presenter.answerStackRequests();
        for (const request of requests) answers.add(this.apply(request, names, context, changes));

        // The stacks enter the world before the drop first waits, so they are in this unit. They
        // went in after the answer was sent, and nothing the answer or the sends below read
        // changes with them.
        if (changes.drops.length > 0) {
            step.output(session.getWorld().dropFromPlayer(player, changes.drops, session.runtimeId));
        }

        step.output(
            (async () => {
                await answers.show();

                // Redrawn whenever the item in the table changed, which is what
                // `refreshEnchantOptions` says it has to be called for: the three rows are a
                // function of the stack. The bookshelf count it keeps on the window can be set
                // after a later request of the same step has run, and that is the count to read
                // then: a row the client picks comes from the rows it was sent, and this send
                // follows the count it was drawn from.
                const open = session.getOpenBlockContainer();
                if (open !== undefined && open.screen === WindowTypes.ENCHANTMENT && changes.station.size > 0) {
                    await refreshEnchantOptions(session, open, services.content.enchantments, session.getWorld());
                }

                // Everyone else standing at the same chest. Their client holds its own copy of
                // the slots and nothing in the answers above goes anywhere near them, so without
                // this two players sharing a chest each see only their own half of what is in it.
                if (open !== undefined && changes.block.size > 0) await this.tellOtherViewers(session, open, changes);
            })()
        );
    }

    /**
     * Shows every other player with the same block open the slots that changed in it, through
     * their own presenter, as a Java click does. The player who made the change is left out: their
     * client has been answered already, and telling it again would overwrite what it just drew.
     */
    private async tellOtherViewers(session: PlayerSession, open: OpenBlockContainer, changes: Changes): Promise<void> {
        for (const other of otherViewersOf(session, open)) {
            await other.viewer.presenter.showContainerSlots(
                other.window,
                [...changes.block].map((slot) => ({ slot, item: other.slots.get(slot) }))
            );
        }
    }

    /**
     * Runs one request's steps, and describes the slots they left behind.
     *
     * Measured against an unpinned Bedrock Dedicated Server through the proxy, which this
     * follows:
     *
     * - a stack that moves whole keeps its stack network id; the part split off a stack gets a
     *   new one, and the part left behind keeps the old one;
     * - a stack merged onto another of the same item takes the destination's id;
     * - what a craft or a creative pick makes is a new stack, unless it lands on one of the
     *   same item, which keeps its id - three crafts onto the pointer are one stack of three;
     * - a craft spends the grid through the `consume` steps that follow it, one per slot, by the
     *   amount each names;
     * - the answer lists each slot the request touched, in the order it touched them, named as
     *   the request named them, and leaves out what the request made before it was placed.
     */
    private apply(
        request: StackRequest,
        names: StackSlotNames,
        { session, services, log }: InputContext,
        changes: Changes
    ): StackAnswer {
        const player = session.getPlayer();
        const inventory = player.getInventory();
        const craftingInput = player.getCraftingInput();
        // A block's screen the player walked away from, left the world of, or whose block is
        // gone reaches nothing, so its slots cannot be read or written at a distance.
        const opened = session.getOpenBlockContainer();
        const open =
            opened !== undefined &&
            opened.trade === undefined &&
            opened.mount === undefined &&
            !blockScreenStillValid(session, opened)
                ? undefined
                : opened;

        // The block's own slots, read lazily: most requests never go near them, and reading them
        // means reading the chunk's block entity back out of its NBT.
        let store: OpenContainerSlots | null | undefined;
        const container = (): OpenContainerSlots | null =>
            (store ??=
                open === undefined
                    ? null
                    : open.mount !== undefined
                      ? (openMountWindow(session, open.mount)?.slots ?? null)
                      : (openContainerSlots(session, blockPositionOf(open), open.identifier) ?? null));

        // Everything this request may change, as it stands before it runs.
        //
        // A request is all or nothing. Its steps were applied as they were read and a refusal
        // simply returned, so a request that failed on its last action kept everything the
        // earlier ones had done - while the client, which is told only that the whole request
        // failed, put all of it back. The two then disagreed for good: a plank left in the
        // crafting grid on the server and not on the screen made every later craft match
        // against a grid the player could not see and could not empty.
        const before = this.snapshot(inventory, craftingInput, open);
        // What a cooking station's result held, which a request that takes from it pays out for.
        const cookedBefore =
            open !== undefined && isCookingStation(open.identifier)
                ? (container()?.get(FURNACE_RESULT_SLOT) ?? null)
                : null;
        // What a brewing stand's bottle slots held, which a request that takes from one fires brewed_potion for.
        const brewedBefore =
            open !== undefined && isBrewingStand(open.identifier)
                ? Array.from({ length: BREWING_BOTTLE_SLOTS }, (_, slot) => container()?.get(slot) ?? null)
                : null;

        // The slots the request touched, by how the client named them, in the order touched.
        const touched = new Map<string, StackSlot>();
        const touch = (at: StackSlot): void => {
            touched.set(`${at.label.container}:${at.label.slot}`, at);
        };

        // What a creative pick conjured, or what a craft yielded: a stack of this request's own,
        // held until the steps that say where it goes take it.
        let created: Item | null = null;
        let autoCraftPlan: AutoCraftPlan | null = null;

        // What a craft still owes the grid, by grid index, while its `consume` steps are paying it.
        let owed: Map<number, number> | null = null;
        let owedStore: 'grid' | 'station' | null = null;
        // What each owed workstation slot held when the craft began. A loom's banner goes into
        // its result, so the step that pays for it has to spend that banner: one swapped in
        // between would leave the player the patterned original and the result both.
        const owedFrom = new Map<number, Item | null>();
        /** Owes `cost` from the open workstation's slots, as they hold now. */
        const oweFromStation = (cost: Map<number, number>): void => {
            owed = cost;
            owedStore = 'station';
            owedFrom.clear();
            for (const slot of cost.keys()) owedFrom.set(slot, open?.inputs[slot] ?? null);
        };
        const unpaid = (): boolean => owed !== null && [...owed.values()].some((due) => due > 0);

        /**
         * Refuses the request, and says why.
         *
         * A refusal is invisible from the client's side - it simply puts back what it had - so
         * without this a slot that will not budge looks the same whether the container was one
         * this server does not keep, the slot was out of range, or the step was one nothing acts
         * on. Those want different fixes, and the log is the only place the difference shows.
         */
        const deny = (reason: string, refusal?: StackRefusal): StackAnswer => {
            log.debug(`Refused item stack request ${request.id}: ${reason}`);

            this.restore(before, inventory, craftingInput, open);
            // Thrown away rather than written: the block's slots are only ever read from the
            // block entity at the start of a request, so forgetting what this one did to them
            // puts the container back as it stands.
            store?.rollBack();

            return { id: request.id, accepted: false, slots: [], ...(refusal === undefined ? {} : { refusal }) };
        };

        /** The slot, once the store it names is one this request reaches, or null. */
        const resolve = (at: StackSlot): StackSlot | null => {
            switch (at.store) {
                case 'station':
                    return open === undefined ? null : at;
                case 'block': {
                    const held = container();
                    return held !== null && at.index < held.size ? at : null;
                }
                case 'grid':
                    // Which grid the client reached into is stated by the numbers it used, so
                    // matching no longer has to infer the square from how full it is.
                    craftingInput.useGrid(at.grid ?? craftingInput.gridSize());
                    return at;
                default:
                    return at;
            }
        };
        const read = (at: StackSlot): Item | null => this.readAt(at, inventory, craftingInput, open, container);
        const write = (at: StackSlot, item: Item | null): void => {
            this.writeAt(at, item, inventory, craftingInput, open, container);
        };
        const slots: StackSlots<StackSlot> = { read, write };

        /**
         * Whether a slot refuses `total` of `item`, the stack it would hold once the step put it
         * there: more than the slot's window lets a Java click put in it (`slotCapacity`), where
         * that is less than a full stack, such as anything but fuel in a furnace's fuel slot or a
         * second iron ingot in a beacon's payment slot, unless the pinned servers take it from a
         * Bedrock client ({@link bedrockBlockSlotTakes}). A slot that takes full stacks is left to
         * the moves, which merge what fits.
         */
        const refuses = (at: StackSlot, item: Item, total: number): boolean => {
            const takes =
                open !== undefined && at.store === 'block'
                    ? bedrockBlockSlotTakes(open.screen, at.index, item)
                    : undefined;
            if (takes !== undefined) return !takes;
            const capacity = slotCapacity(session, at, item, at.store === 'block' ? container() : null);
            return capacity < item.getMaxAmount() && total > capacity;
        };
        /** What a slot will hold once `count` of `item` lands on it: the count, on top of the same item. */
        const landing = (at: StackSlot, item: Item, count: number): number => {
            const held = read(at);
            return count + (held !== null && sameItem(held, item) ? held.getAmount() : 0);
        };
        const named = (at: StackSlot): string => `${at.label.container}/${at.label.slot}`;

        /** A workstation input the server touches on its own, under the name the client knows it by. */
        const stationSlot = (index: number): StackSlot => ({
            store: 'station',
            index,
            label: names.station[index] ?? { container: 0, slot: 0 }
        });
        /** A grid slot the server touches on its own, under the name the client knows it by. */
        const gridSlot = (index: number): StackSlot => ({
            store: 'grid',
            index,
            label: { container: names.grid, slot: craftingInput.wireSlotOf(index) }
        });

        /** Takes `amount` off a slot, keeping what is left and its id. */
        const take = (at: StackSlot, amount: number): boolean => {
            const held = read(at);
            if (!held || amount > held.getAmount()) return false;

            const left = held.getAmount() - amount;
            write(at, left > 0 ? held.withCount(left) : null);
            touch(at);
            return true;
        };

        /**
         * `item` as a stack of this request's own.
         *
         * Built fresh rather than handed over: the creative list and the recipe table are each
         * one set of items shared by every player, and putting one of them in an inventory would
         * give everybody the same object to mutate, stack network id and all.
         *
         * With the server's content, which is where an item reads its tags: without it a crafted
         * or picked pickaxe matched no `#minecraft:mineable/pickaxe` rule, so it did not harvest
         * stone and cracked it at a fist's pace.
         */
        const ownStack = (item: Item, count: number): Item => {
            const stack = new Item({
                runtimeId: item.getRuntimeId(),
                name: item.getName(),
                meta: item.meta,
                count,
                blockRuntimeId: item.getBlockRuntimeId(),
                content: services.content,
                enchantments: item.getEnchantments(),
                customName: item.getCustomName(),
                lore: item.getLore(),
                contents: item.getContents(),
                canPlaceOnBlocks: item.getCanPlaceOnBlocks(),
                canDestroyBlocks: item.getCanDestroyBlocks(),
                mapId: item.getMapId(),
                components: item.getComponents()
            });
            stack.durability = item.getDurability();
            stack.stackNetworkId = 0;
            return stack;
        };

        // Effects stay local until every step passes. A later refusal restores the inventory
        // and must not leave the item entity that an accepted drop would have spawned.
        const requestDrops: Item[] = [];
        // The same for a trader: its state moves only when the request that made the trade passed.
        const commits: Array<() => void> = [];

        /** Runs `effect` once the whole request has passed, with the trader's and the craft's. */
        const later = (effect: () => void): void => {
            commits.push(effect);
        };
        // Whether a step took something that costs levels. A take reads the levels when it runs
        // and spends them once the request passes, so a second one would be checked against
        // levels the first has already spent.
        let charged = false;
        /** Whether a `consume` step of this request names the open workstation's slot. */
        const consumesStation = (index: number): boolean =>
            request.steps.some(
                (step) => step.kind === 'consume' && step.from.store === 'station' && step.from.index === index
            );

        // The effects a beacon's screen chose, once its payment step passed.
        let beaconChoice: BeaconEffects | null = null;

        // A craft whose request names no slot to spend is spent by the server, from the grid it
        // matched. The retail Bedrock client at 1.26.52 names each one, but nothing says every
        // client does.
        const spendsByStep = request.steps.some((step) => step.kind === 'consume');
        const creative = player.gamemode === Gametype.CREATIVE;

        try {
            for (const step of request.steps) {
                switch (step.kind) {
                    case 'refuse':
                        return deny(step.reason, step.refusal);

                    case 'create': {
                        // The creative menu is for creative players. Without this a survival
                        // client could name any entry and take a full stack of it.
                        if (!creative) return deny('a creative pick from a player not in creative');
                        // A full stack, of which the steps that follow take what they name.
                        const stack = ownStack(pickedItemOf(step.item), 1);
                        created = stack.withCount(stack.getMaxAmount());
                        break;
                    }

                    case 'placeCreated': {
                        if (!created) return deny('the created output holds nothing');

                        // Where it lands is usually the pointer, not a slot, because that is
                        // what dragging one out of the menu means.
                        const to = resolve(step.to);
                        if (!to) return deny(`what was made has nowhere to land: ${named(step.to)}`);

                        const amount = Math.min(step.count ?? created.getAmount(), created.getAmount());
                        const held = read(to);

                        if (held && !sameItem(held, created)) return deny(`${named(to)} holds something else`);
                        if (refuses(to, created, landing(to, created, amount))) {
                            return deny(`${named(to)} does not take ${created.getName()}`, 'cannotPlace');
                        }

                        if (held) {
                            // Added to what is there, not written over it: crafting twice onto
                            // the same slot replaced the first four planks with the second four.
                            // The stack keeps its id, so three crafts onto the pointer are one
                            // stack of three.
                            if (held.getAmount() + amount > held.getMaxAmount()) {
                                return deny(`${named(to)} has no room for ${amount}`);
                            }
                            write(to, held.withCount(held.getAmount() + amount));
                        } else {
                            // Several crafts of an item that does not stack are several stacks.
                            if (amount > created.getMaxAmount()) {
                                return deny(`${named(to)} holds at most ${created.getMaxAmount()}, not ${amount}`);
                            }
                            write(to, amount === created.getAmount() ? created : splitOff(created, amount));
                        }

                        // What the step did not take stays, for a later step to place.
                        created = amount < created.getAmount() ? created.withCount(created.getAmount() - amount) : null;
                        touch(to);
                        break;
                    }

                    case 'move': {
                        const from = resolve(step.from);
                        const to = resolve(step.to);
                        const moving = from === null ? null : read(from);
                        if (from !== null && to !== null && moving !== null) {
                            const amount = Math.min(step.count ?? moving.getAmount(), moving.getAmount());
                            if (refuses(to, moving, landing(to, moving, amount))) {
                                return deny(`${named(to)} does not take ${moving.getName()}`, 'cannotPlace');
                            }
                            // A whole stack moved onto a different one trades places with it.
                            const held = read(to);
                            if (held !== null && !sameItem(held, moving) && refuses(from, held, held.getAmount())) {
                                return deny(`${named(from)} does not take ${held.getName()}`, 'cannotPlace');
                            }
                        }
                        if (!from || !to || !moveStack(slots, from, to, step.count)) {
                            return deny(`cannot move ${named(step.from)} -> ${named(step.to)}`);
                        }
                        touch(from);
                        touch(to);
                        break;
                    }

                    case 'swap': {
                        // Either end may be anything a request reaches: a swap is how a player
                        // trades the stack on the pointer for the one in a chest.
                        const first = resolve(step.first);
                        const second = resolve(step.second);
                        if (first === null || second === null) {
                            return deny(`cannot swap ${named(step.first)} <-> ${named(step.second)}`);
                        }
                        for (const [into, from] of [
                            [first, second],
                            [second, first]
                        ] as const) {
                            const incoming = read(from);
                            if (incoming !== null && refuses(into, incoming, incoming.getAmount())) {
                                return deny(`${named(into)} does not take ${incoming.getName()}`, 'cannotPlace');
                            }
                        }

                        swapStacks(slots, first, second);
                        touch(first);
                        touch(second);
                        break;
                    }

                    case 'drop':
                    case 'destroy': {
                        // Throwing away what is on the pointer is the ordinary way to get rid of a
                        // creative pick, and refusing it leaves the stack stuck to the mouse.
                        const from = resolve(step.from);
                        if (!from) return deny(`cannot drop from ${named(step.from)}`);

                        const held = read(from);
                        if (!held) return deny(`nothing to drop in ${named(from)}`);

                        // As many as the step names. What stays behind keeps its id, while the
                        // split drop is a fresh stack. Destroy consumes the same amount without
                        // creating a world item.
                        const amount = step.count ?? held.getAmount();
                        const taken = takeStack(slots, from, amount);
                        if (taken === null) return deny(`${named(from)} holds fewer than ${amount}`);
                        touch(from);
                        if (step.kind === 'drop') requestDrops.push(taken);
                        break;
                    }

                    case 'enchant': {
                        if (open?.screen !== WindowTypes.ENCHANTMENT) return deny('no enchanting table is open');
                        if (unpaid()) return deny('an enchanting began before the last craft was paid for');
                        if (charged) return deny('a second take in one request that costs levels');

                        // The row costs as many lapis as its place, one to three, as on Java,
                        // unless the player has infinite materials. A creative client that
                        // spends the lapis anyway is held to the same count.
                        const lapisCost =
                            !creative || consumesStation(WORKSTATION_MATERIAL) ? Math.max(0, step.row) + 1 : 0;
                        const lapis = open.inputs[WORKSTATION_MATERIAL] ?? null;
                        if (
                            lapisCost > 0 &&
                            (lapis === null || lapis.getName() !== LAPIS || lapis.getAmount() < lapisCost)
                        ) {
                            return deny(`row ${step.row} costs ${lapisCost} lapis`);
                        }

                        const enchanted = takeEnchantRow(
                            session,
                            open,
                            step.row,
                            services.content.enchantments,
                            creative,
                            later
                        );
                        if (enchanted === undefined) return deny('the enchanting table refused the row');
                        charged = true;

                        // Left for the step that follows to place, the same way a creative pick
                        // is: the client names where it goes, not the server. A new stack per
                        // use, so it is this request's own already.
                        created = enchanted.stack;
                        const cost = new Map([[WORKSTATION_ITEM, 1]]);
                        if (lapisCost > 0) cost.set(WORKSTATION_MATERIAL, lapisCost);
                        if (spendsByStep) {
                            oweFromStation(cost);
                        } else {
                            for (const [slot, amount] of cost) {
                                if (!take(stationSlot(slot), amount)) {
                                    return deny(`enchanting slot ${slot} holds fewer than ${amount}`);
                                }
                            }
                        }
                        break;
                    }

                    case 'trade': {
                        if (open?.screen !== WindowTypes.TRADE) return deny('no trade screen is open');
                        if (unpaid()) return deny('a trade began before the last one was paid for');

                        const count = open.trade?.source.offers(open.trade.context()).length ?? 0;
                        const trade =
                            Number.isInteger(step.offer) && step.offer >= 0 && step.offer < count
                                ? takeMerchantOffer(player, open, step.offer, services.content)
                                : undefined;
                        if (trade === undefined) return deny('the villager refused the offer');

                        created = trade.stack;
                        if (spendsByStep) {
                            oweFromStation(trade.owed);
                        } else {
                            for (const [slot, amount] of trade.owed) {
                                if (!take(stationSlot(slot), amount)) {
                                    return deny(`payment slot ${slot} holds fewer than ${amount}`);
                                }
                            }
                        }
                        // The trade writes the trader's offers, and replication sends the
                        // screen the new ones from that `merchant` entry.
                        commits.push(() => trade.commit());
                        break;
                    }

                    case 'craft': {
                        // A craft whose steps have not paid for it yet does not start another:
                        // the first result would be taken for nothing.
                        if (unpaid()) return deny('a craft began before the last one was paid for');

                        const { crafts } = step;
                        const { content } = services;
                        // A built-in or trim entry stands for several Java recipes, and the
                        // inputs decide which of them is made. They share a station.
                        const recipe = step.recipes
                            .map((id) => content.recipes.get(id))
                            .find((found) => found !== undefined);
                        if (recipe === undefined) return deny(`no Java recipe among ${step.recipes.join(', ')}`);

                        let recipeId: string;
                        let output: Item;
                        let cost: Map<number, number>;
                        let costStore: 'grid' | 'station' = 'grid';
                        const ingredients: Item[] = [];

                        if (step.auto) {
                            if (recipe.station !== 'crafting') {
                                return deny(`recipe ${recipe.id} cannot be auto-crafted from inventory`);
                            }
                            // An automatic craft picks its inputs only after the result is built,
                            // so a dyed shulker box would come out without the contents it had.
                            if (recipe.type === 'minecraft:crafting_transmute') {
                                return deny(`transmute ${recipe.id} cannot be auto-crafted from inventory`);
                            }
                            if (step.result === null) return deny(`the advertised recipe ${recipe.id} has no output`);
                            const result = recipeResult(recipe);
                            if (result?.id === undefined) {
                                return deny(`the automatic recipe ${recipe.id} has no static result item`);
                            }
                            const recipeOutput = shownResultOf(result.id, step.result, content);
                            if (recipeOutput === undefined) {
                                return deny(`the result of ${recipe.id} has no Bedrock item mapping`);
                            }

                            recipeId = recipe.id;
                            output = recipeOutput;
                            cost = new Map();
                            autoCraftPlan = {
                                recipeId,
                                crafts,
                                requirements: recipeIngredients(recipe).flatMap((ingredient) =>
                                    ingredient === null ? [] : [javaRequirement(ingredient)]
                                ),
                                spent: []
                            };
                        } else {
                            let inputItems: (Item | null)[] = [];
                            let recipeInput: RecipeInput;
                            if (recipe.station === 'crafting') {
                                if (
                                    craftingInput.gridSize() === CraftingInput.LARGE &&
                                    open?.screen !== WindowTypes.WORKBENCH
                                ) {
                                    return deny("a craft from a crafting table's grid with no crafting table open");
                                }
                                const grid = craftingInput.toGrid(craftingInput.gridSize());
                                inputItems = Array.from({ length: grid.width * grid.height }, (_, slot) => {
                                    const item = grid.at(slot % grid.width, Math.floor(slot / grid.width));
                                    return item?.getName() === 'minecraft:air' ? null : item;
                                });
                                const stacks: (RecipeItemStack | null)[] = [];
                                for (const [slot, item] of inputItems.entries()) {
                                    const javaStack = item === null ? null : javaStackOf(item);
                                    if (javaStack === undefined) {
                                        return deny(`crafting slot ${slot} has no Java item mapping`);
                                    }
                                    stacks.push(javaStack);
                                }
                                recipeInput = {
                                    station: 'crafting',
                                    grid: { width: grid.width, height: grid.height, slots: stacks }
                                };
                            } else if (
                                (recipe.station === 'stonecutting' && open?.screen === WindowTypes.STONECUTTER) ||
                                (recipe.station === 'smithing' && open?.screen === WindowTypes.SMITHING_TABLE)
                            ) {
                                costStore = 'station';
                                const station =
                                    recipe.station === 'stonecutting'
                                        ? stonecutterInputOf(open.inputs)
                                        : smithingInputOf(open.inputs);
                                if (typeof station === 'string') return deny(station);
                                inputItems = [...station.items];
                                recipeInput = station.input;
                            } else {
                                return deny(`recipe ${recipe.id} requires an open ${recipe.station} station`);
                            }

                            const matched = content.recipes
                                .matchAll(recipeInput)
                                .find((candidate) => step.recipes.includes(candidate.recipe.id));
                            if (matched === undefined) {
                                return deny(`the open station inputs do not make advertised recipe ${recipe.id}`);
                            }

                            const recipeOutput =
                                step.result === null
                                    ? builtInResult(matched.result, inputItems, content)
                                    : shownResultOf(matched.result.id, step.result, content)?.withComponents(
                                          stackComponentsOf(matched.result.components)
                                      );
                            if (recipeOutput === undefined) {
                                return deny(`the result of ${matched.recipe.id} has no Bedrock item mapping`);
                            }

                            recipeId = matched.recipe.id;
                            output =
                                matched.recipe.type === 'minecraft:crafting_transmute'
                                    ? transmuted(recipeOutput, matched.recipe.input, inputItems)
                                    : recipeOutput;
                            cost = new Map<number, number>();
                            matched.consumed.forEach((count, slot) => {
                                if (count > 0) cost.set(slot, count * crafts);
                            });
                            for (const [slot, amount] of cost) {
                                const stack = inputItems[slot];
                                if (stack === null || stack === undefined) return deny(`input slot ${slot} is empty`);
                                if (stack.getAmount() < amount) {
                                    return deny(`input slot ${slot} holds fewer than ${amount}`);
                                }
                                ingredients.push(stack);
                            }
                        }

                        output = postProcessedMap(output, () => session.getWorld().getLevel());
                        created = ownStack(output, output.getAmount() * crafts);

                        if (autoCraftPlan !== null) {
                            if (!spendsByStep) return deny(`automatic recipe ${recipeId} did not name its inputs`);
                            autoCraftPlan.output = created;
                        } else if (spendsByStep) {
                            // Spent by the `consume` steps that follow, and checked against this
                            // once they have run.
                            owed = cost;
                            owedStore = costStore;
                            owedFrom.clear();
                        } else {
                            for (const [slot, amount] of cost) {
                                const at = costStore === 'grid' ? gridSlot(slot) : stationSlot(slot);
                                if (!take(at, amount)) return deny(`input slot ${slot} holds fewer than ${amount}`);
                            }
                        }

                        if (autoCraftPlan === null) advancementItemCrafted(session, recipeId, ingredients);
                        const made = created;
                        const station = open;
                        commits.push(() => {
                            services.events?.post(
                                'playerCraft',
                                new PlayerCraftEvent(session, session.getWorld(), made, station?.position)
                            );
                        });
                        break;
                    }

                    case 'consume': {
                        // A beacon's payment is spent by destroying it, and the pinned servers
                        // refuse a request that consumes it as a craft's input instead.
                        // @bdsSee beacon-payment
                        if (open?.screen === WindowTypes.BEACON) {
                            return deny('a beacon payment is destroyed, not consumed', 'notAllowed');
                        }
                        if (autoCraftPlan !== null) {
                            const from = resolve(step.from);
                            if (from === null || (from.store !== 'grid' && from.store !== 'inventory')) {
                                return deny(`not an automatic recipe input: ${named(step.from)}`);
                            }

                            const held = read(from);
                            if (held === null) return deny(`automatic recipe input ${named(from)} is empty`);
                            if (step.count > held.getAmount()) {
                                return deny(`automatic recipe input ${named(from)} holds fewer than ${step.count}`);
                            }
                            if (!take(from, step.count)) return deny(`cannot spend ${step.count} from ${named(from)}`);
                            autoCraftPlan.spent.push({ item: held, count: step.count });
                            break;
                        }

                        // What the craft costs, spent one step per slot by the amount the client
                        // names, as a Bedrock Dedicated Server does. The retail client sends these
                        // for a craft in the inventory's grid and at a table alike.
                        //
                        // Each is held to what the craft owes that slot, so no step spends more
                        // than the recipe asks, and a request whose steps spend less is refused
                        // once they have all run.
                        const from = resolve(step.from);
                        if (from === null || owedStore === null || from.store !== owedStore) {
                            return deny(`not an input slot for this recipe: ${named(step.from)}`);
                        }
                        if (owed === null)
                            return deny(`crafting slot ${from.label.slot} spent with nothing being crafted`);

                        const due = owed.get(from.index) ?? 0;
                        if (step.count > due)
                            return deny(`crafting slot ${from.label.slot} owes ${due}, not ${step.count}`);
                        const madeFrom = owedFrom.get(from.index);
                        const held = read(from);
                        if (madeFrom !== undefined && (madeFrom === null || held === null || !sameItem(held, madeFrom)))
                            return deny(
                                `workstation slot ${from.label.slot} no longer holds what the craft was made from`
                            );
                        if (!take(from, step.count)) {
                            return deny(`cannot spend ${step.count} from crafting slot ${from.label.slot}`);
                        }

                        owed.set(from.index, due - step.count);
                        break;
                    }

                    case 'anvil': {
                        if (open?.screen !== WindowTypes.ANVIL) return deny('no anvil is open');
                        if (charged) return deny('a second take in one request that costs levels');

                        // The levels are read now and spent once the request passes.
                        const experience = session.getExperience();
                        const result = takeAnvilResult(
                            { getExperience: () => deferredExperience(experience, later) },
                            open,
                            services.content.enchantments,
                            step.name,
                            creative
                        );
                        if (result === undefined) return deny('the anvil refused the combination');
                        charged = true;

                        created = result.stack;
                        for (const slot of [WORKSTATION_ITEM, WORKSTATION_MATERIAL]) touch(stationSlot(slot));
                        break;
                    }

                    case 'grindstone': {
                        // Both inputs go into what comes out, and the experience the enchantments
                        // taken off were worth drops at the block as orbs.
                        if (open?.screen !== WindowTypes.GRINDSTONE) return deny('no grindstone is open');
                        const result = takeGrindstoneResult(open.inputs, services.content, (bound) =>
                            Math.floor(services.random() * bound)
                        );
                        if (result === undefined) return deny('the grindstone makes nothing of its inputs');

                        created = result.stack;
                        for (const slot of [GRINDSTONE_TOP, GRINDSTONE_BOTTOM]) touch(stationSlot(slot));
                        // Dropped once the request passes: a refusal puts the enchanted stack
                        // back, so orbs dropped now would be paid for nothing.
                        const at = open.position;
                        later(() =>
                            awardGrindstoneExperience(
                                () => session.getWorld().dataEntities().runtime.experienceOrbs,
                                at,
                                result.experience
                            )
                        );
                        break;
                    }

                    case 'loom': {
                        // A banner and a dye are spent, and the banner pattern item stays in its slot.
                        if (open?.screen !== WindowTypes.LOOM) return deny('no loom is open');
                        if (unpaid()) return deny('a loom craft began before the last craft was paid for');
                        if (step.crafts > 1) return deny(`a loom craft of ${step.crafts} banners`);
                        const made = loomResultNamed(open.inputs, services.content, step.pattern);
                        if (made === undefined) return deny(`the loom makes nothing with pattern ${step.pattern}`);

                        created = made;
                        const cost = new Map([
                            [LOOM_BANNER, 1],
                            [LOOM_DYE, 1]
                        ]);
                        if (spendsByStep) {
                            oweFromStation(cost);
                        } else {
                            for (const slot of cost.keys()) {
                                if (!take(stationSlot(slot), 1)) return deny(`loom slot ${slot} is empty`);
                            }
                        }
                        break;
                    }

                    case 'beacon': {
                        // The beacon's screen confirming a choice of effects, which the stack in
                        // its payment slot pays for, under the rules a Java client's Set Beacon
                        // is held to. It is checked against the payment as the request found it,
                        // since another of its steps may spend it.
                        if (open?.screen !== WindowTypes.BEACON) return deny('no beacon is open');
                        const choice = { primary: step.primary, secondary: step.secondary };
                        const levels = beaconLevelsIn(
                            services.content.world.blockWorld,
                            session.getWorld(),
                            blockPositionOf(open)
                        );
                        const refusal = beaconChoiceRefusal(before.inputs[BEACON_PAYMENT_SLOT] ?? null, choice, levels);
                        if (refusal !== undefined) return deny(`the beacon refuses the choice: ${refusal}`);
                        beaconChoice = choice;
                        break;
                    }
                }
            }
        } catch (error) {
            // A step that throws is still a refusal, not a request left hanging. Unanswered,
            // the client keeps its prediction for a move the server never made.
            return deny(`a step threw: ${error instanceof Error ? error.message : String(error)}`);
        }

        if (autoCraftPlan !== null) {
            if (!autoCraftInputsMatch(autoCraftPlan.requirements, autoCraftPlan.crafts, autoCraftPlan.spent)) {
                return deny(`the automatic craft did not consume the ingredients for ${autoCraftPlan.recipeId}`);
            }
            if (autoCraftPlan.output === undefined) return deny('the automatic craft has no output');
            advancementItemCrafted(
                session,
                autoCraftPlan.recipeId,
                autoCraftPlan.spent.map(({ item }) => item)
            );
        }

        // A craft whose steps spent less than it costs would hand the result over for less.
        if (unpaid()) return deny('the craft was not paid for in full');

        // A beacon's choice costs one payment item, which a step of the same request destroys:
        // the pinned servers refuse a choice whose request spends nothing, and the server never
        // spends the payment itself. One that spent more is refused too.
        // @bdsSee beacon-payment
        if (beaconChoice !== null && open !== undefined) {
            const spent =
                (before.inputs[BEACON_PAYMENT_SLOT]?.getAmount() ?? 0) -
                (open.inputs[BEACON_PAYMENT_SLOT]?.getAmount() ?? 0);
            if (spent < 1) return deny('the beacon payment was not spent', 'unpaid');
            if (spent > 1) return deny(`the beacon payment slot spent ${spent}`);
            const choice = beaconChoice;
            const world = session.getWorld();
            const at = blockPositionOf(open);
            commits.push(() => storeBeaconEffects(world, at, choice));
        }

        // Written back only now, because everything up to here could still have been refused and
        // a refusal has to leave the block holding what it held.
        store?.commit();
        changes.drops.push(...requestDrops);
        for (const commit of commits) commit();

        for (const { store: kept, index } of touched.values()) {
            if (kept === 'station') changes.station.add(index);
            else if (kept === 'block') changes.block.add(index);
        }

        // Java's `FurnaceResultSlot.checkTakeAchievements`: taking any part of a furnace's
        // result pays out everything it cooked since it last paid. A Bedrock client may put a
        // stack in the slot too, so only a request that left less of what it held took from it.
        if (open !== undefined && cookedBefore !== null) {
            const left = container()?.get(FURNACE_RESULT_SLOT) ?? null;
            if (left === null || !sameItem(left, cookedBefore) || left.getAmount() < cookedBefore.getAmount()) {
                payCookingExperienceTo(session, open);
            }
        }
        if (open !== undefined && brewedBefore !== null) {
            for (let slot = 0; slot < BREWING_BOTTLE_SLOTS; slot++) {
                const prev = brewedBefore[slot] ?? null;
                if (prev === null) continue;
                const left = container()?.get(slot) ?? null;
                if (left === null || !sameItem(left, prev) || left.getAmount() < prev.getAmount()) {
                    advancementBrewedPotion(
                        session,
                        prev.withCount(
                            prev.getAmount() - (left !== null && sameItem(left, prev) ? left.getAmount() : 0)
                        )
                    );
                }
            }
        }

        // Only slots something changed in are named, and what the request made before it was
        // placed never is: nothing stores it.
        const answered: AnsweredSlot[] = [...touched.values()].map((at) => ({ label: at.label, item: read(at) }));
        return { id: request.id, accepted: true, slots: answered };
    }

    /**
     * Everything one request may change, as the slots stood before it.
     *
     * The stacks themselves and not copies: a write replaces the stack in a slot and never
     * changes it, so the stacks held here are still what the slots held.
     */
    private snapshot(inventory: HumanInventory, craftingInput: CraftingInput, open?: OpenBlockContainer): Snapshot {
        return {
            slots: inventory.container('inventory').items(),
            // What is worn, so a refused request does not leave a helmet the client has already
            // put back in the inventory.
            armor: inventory.container('armor').items(),
            offhand: inventory.container('offhand').items(),
            cursor: inventory.container('cursor').items(),
            grid: Array.from({ length: CraftingInput.SLOTS }, (_, slot) => craftingInput.get(slot)),
            gridSize: craftingInput.gridSize(),
            // The open workstation's slots, so a refused request does not leave a stack in the
            // table that the client has already put back in the inventory.
            inputs: open === undefined ? [] : [...open.inputs]
        };
    }

    /** Puts back what {@link MoveStacksHandler.snapshot} recorded. */
    private restore(
        before: Snapshot,
        inventory: HumanInventory,
        craftingInput: CraftingInput,
        open?: OpenBlockContainer
    ): void {
        const put = (container: ItemContainer, items: readonly (Item | null)[]) => {
            for (const [slot, item] of items.entries()) if (container.get(slot) !== item) container.set(slot, item);
        };
        put(inventory.container('inventory'), before.slots);
        put(inventory.container('armor'), before.armor);
        put(inventory.container('offhand'), before.offhand);
        put(inventory.container('cursor'), before.cursor);

        for (const [slot, item] of before.grid.entries()) craftingInput.set(slot, item);
        craftingInput.useGrid(before.gridSize);

        if (open !== undefined) for (const [slot, item] of before.inputs.entries()) open.inputs[slot] = item;
    }

    /** One slot of whichever store a request names. */
    private readAt(
        at: StackSlot,
        inventory: HumanInventory,
        craftingInput: CraftingInput,
        open: OpenBlockContainer | undefined,
        container: () => OpenContainerSlots | null
    ): Item | null {
        switch (at.store) {
            case 'station':
                return open?.inputs[at.index] ?? null;
            case 'block':
                return container()?.get(at.index) ?? null;
            case 'grid':
                return craftingInput.get(at.index);
            default:
                return inventory.container(at.store).get(at.index);
        }
    }

    /** The counterpart to {@link MoveStacksHandler.readAt}: `null` empties the slot. */
    private writeAt(
        at: StackSlot,
        item: Item | null,
        inventory: HumanInventory,
        craftingInput: CraftingInput,
        open: OpenBlockContainer | undefined,
        container: () => OpenContainerSlots | null
    ): void {
        switch (at.store) {
            case 'station':
                if (open !== undefined) open.inputs[at.index] = item;
                return;
            case 'block':
                container()?.set(at.index, item);
                return;
            case 'grid':
                craftingInput.set(at.index, item);
                return;
            default:
                inventory.container(at.store).set(at.index, item);
        }
    }
}
