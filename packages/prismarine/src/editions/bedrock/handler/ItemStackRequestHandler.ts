import type { Vector3 } from '@jsprismarine/math';
import { sendContainerSlot } from '../containerSlot';
import { bedrockBannerPatternToJava, javaItemToBedrock } from '@jsprismarine/mapping';
import type { CraftingData, ItemStackData } from '@jsprismarine/protocol';
import type { RecipeInput, RecipeItemStack } from '@jsprismarine/recipes';
import { ingredientAccepts, recipeIngredients, recipeResult } from '@jsprismarine/recipes';
import type { Ingredient as JavaIngredient } from '@jsprismarine/recipes';
import { Gametype, WindowTypes } from '@jsprismarine/minecraft';

import type PlayerSession from '../../../player/PlayerSession';
import { advancementItemCrafted } from '../../../advancement/triggers';
import CraftingInput from '../../../crafting/CraftingInput';
import { builtInResult, javaStackOf, postProcessedMap, transmuted } from '../../../crafting/craftedStacks';
import { ARMOR_SLOTS } from '../../../inventory/EntityInventory';
import type HumanInventory from '../../../inventory/HumanInventory';
import type { ItemContainer } from '../../../inventory/ItemContainer';
import { blockSlotName, blockSlotOf, isTakeOnlySlot, screenStoresSlots } from '../../../inventory/containerSlots';
import { openContainerSlots } from '../../../inventory/containerStore';
import { crafterDisabledSlotsAt } from '../../../inventory/crafterSlots';
import { otherViewersOf } from '../../../inventory/containerViewers';
import type { ContainerViewer, OpenContainerSlots } from '../../../inventory/containerStore';
import { Item } from '../../../item/Item';
import { moveStack, sameItem, splitOff, swapStacks, takeStack } from '../../../inventory/stackMoves';
import type { StackSlots } from '../../../inventory/stackMoves';
import { stackComponentsOf } from '../../../item/stackComponents';
import { itemDataForProtocol } from '../../../network/codec/itemData';
import type { ProtocolItemData } from '@jsprismarine/protocol';
import { craftingRecipeCount, joinContentPayloads } from '../contentPayloads';
import type ItemStackRequestPacket from '@jsprismarine/protocol/bedrock/packet/ItemStackRequestPacket';
import type {
    ItemStackResponse,
    ItemStackResponseContainerInfo,
    ItemStackResponseSlotInfo
} from '@jsprismarine/protocol/bedrock/packet/ItemStackResponsePacket';
import ItemStackResponsePacket, {
    ItemStackResponseResult
} from '@jsprismarine/protocol/bedrock/packet/ItemStackResponsePacket';
import type { ItemStackRequest, ItemStackRequestSlotInfo } from '@jsprismarine/protocol';
import { ContainerUiId, ItemStackRequestActionType } from '@jsprismarine/protocol';
import type { OpenBlockContainer } from '../../../player/PlayerSession';
import { FURNACE_RESULT_SLOT, isCookingStation } from '../../../world/cooking';
import type { HandlerLog, HandlerServices, InputContext } from '../../../player/context/HandlerContext';
import type { InputLaneHandler } from '../../../player/context/SessionHandler';
import { selectTrade } from './tradeScreen';
import { BEACON_PAYMENT_SLOT } from '../../../inventory/beaconWindow';
import { beaconChoiceRefusal, beaconEffectOfId, beaconLevelsIn, storeBeaconEffects } from '../../../world/beacon';
import type { BeaconEffects } from '../../../world/beacon';
import { refreshEnchantOptions } from '../../../enchantment/enchantingTable';
import { LOOM_BANNER, LOOM_DYE, loomResultNamed } from '../../../crafting/loom';
import {
    awardGrindstoneExperience,
    GRINDSTONE_BOTTOM,
    GRINDSTONE_TOP,
    takeGrindstoneResult
} from '../../../enchantment/grindstone';
import {
    takeAnvilResult,
    takeEnchantRow,
    WORKSTATION_ITEM,
    WORKSTATION_MATERIAL
} from '../../../inventory/workstationTakes';
import type { WorkstationPlayer } from '../../../inventory/workstationTakes';
import { workstationContainerId, workstationSlotOf } from '../workstationContainers';
import PlayerCraftEvent from '../../../events/player/PlayerCraftEvent';

/**
 * The player as a request's steps hand it on, through its session: to the workstations, the
 * craft's advancement and the block's own slots. What the steps read and move of the player is
 * its store player's.
 */
type RequestingPlayer = WorkstationPlayer & ContainerViewer;

/** The containers that are all views onto the one player inventory. */
const PLAYER_CONTAINERS = new Set<number>([
    ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY,
    ContainerUiId.HOTBAR,
    ContainerUiId.INVENTORY
]);

/** What a request reads of the server: the content, the creative menu and the log. */
interface RequestServices {
    readonly services: Pick<HandlerServices, 'content' | 'creativeInventory' | 'random'> &
        Partial<Pick<HandlerServices, 'events'>>;
    readonly log: HandlerLog;
}

/**
 * The item a creative pick names.
 *
 * The client answers with the position of the entry it was shown, so this
 * has to read the list `CreativeContentPacket` sent: the content build's menu
 * when there is one, and the server's own `CreativeInventory` otherwise. Reading the other
 * one hands the player an item they did not click.
 *
 * @param itemData - The item numbering the session speaks, which is what the menu it was
 *   shown was built against.
 * @param netId - The one-based creative net id the client sent back.
 * @returns The item, or null when the id names no entry.
 */
const creativePick = ({ services, log }: RequestServices, itemData: ProtocolItemData, netId: number): Item | null => {
    const payloads = joinContentPayloads(services.content, log, { itemData });
    if (payloads === undefined) return services.creativeInventory.get(netId);

    const picked = payloads.creativeItems[netId - 1];
    if (picked === undefined) return null;

    // The registry's runtime id is what `getRuntimeId` uses for a name the
    // committed item table does not have. That is how a pack's own item
    // reaches the wire at all.
    return new Item({ runtimeId: picked.runtimeId, name: picked.name, meta: picked.meta });
};

/**
 * The store id {@link ItemStackRequestHandler.locate} answers with for a workstation slot.
 *
 * Negative on purpose: every `ContainerUiId` is zero or above, and an anvil's input container
 * is id 0, so a tagged value is the only thing that tells the two apart.
 */
const WORKSTATION = -1;

/**
 * The store id {@link ItemStackRequestHandler.locate} answers with for a block's own slot.
 *
 * Negative for the same reason {@link WORKSTATION} is, and a different number because the two
 * are different stores: a furnace has both, its fuel slot belonging to the block and its screen
 * belonging to nothing.
 */
const BLOCK_CONTAINER = -2;

/**
 * The slot a Bedrock beacon screen numbers its payment by, which the answer names when the server
 * spends the payment itself. Unbacked by a capture: Dragonfly's beacon payment spends this slot.
 */
const BEDROCK_BEACON_PAYMENT_SLOT = 27;

/**
 * A slot a request named: which store holds it and the index there, then the `Container Name`
 * and the slot number the request used.
 *
 * The answer repeats the last two. An unpinned Bedrock Dedicated Server answers a move out of
 * `HOTBAR` slot 2 about `HOTBAR` slot 2, not about the combined inventory the slot also belongs
 * to, and the offhand's one slot is slot 1 to the client and index 0 here.
 */
type Located = readonly [store: number, index: number, container: number, slot: number];

/**
 * The block's own slots, read on demand.
 *
 * A function rather than the slots themselves, because reading them means reading the chunk's
 * block entity back out of its NBT, and most requests - every craft, every move inside the
 * player's own inventory - never go near a block at all.
 */
type OpenContainerLookup = () => OpenContainerSlots | null;

/** Whether a slot of the open block, by its index there, takes nothing right now. */
type BlockSlotRefusal = (slot: number) => boolean;

/** What one request may reach into besides the player's own containers. */
interface WorkstationContext {
    readonly session: PlayerSession;
    /** Workstation slots the whole packet changed, so the table's rows can be redrawn once. */
    readonly changed: Set<number>;
    /** Block slots the whole packet changed, so every other player at the block can be told. */
    readonly containerChanged: Set<number>;
    /** Accepted item drops, spawned after the batch response is sent. */
    readonly drops: Item[];
    /** Work to do once the batch response is out, such as redrawing a trade screen. */
    readonly after: Array<() => Promise<void>>;
}

/** Amount, as the docs bound it: a request moves between one item and a full stack of 64. */
const MIN_AMOUNT = 1;
const MAX_AMOUNT = 64;

/** A window's block position as the content packages take one, which is whole numbers. */
const blockPositionOf = (position: Vector3) => ({
    x: Math.floor(position.getX()),
    y: Math.floor(position.getY()),
    z: Math.floor(position.getZ())
});

/**
 * Whether an id is one a client makes up: negative and odd. A positive value is a stack id
 * the server handed out and a negative even one is a legacy request id, so either in this
 * position is a request from something other than the game client.
 */
const isClientRequestId = (id: number): boolean => Number.isInteger(id) && id < 0 && id % 2 !== 0;

/** A recipe ingredient and the number of its items one craft consumes. */
interface CraftingRequirement {
    readonly count: number;
    matches(item: Item): boolean;
}

/** One concrete inventory stack contribution to an automatic recipe-book craft. */
interface ConsumedCraftingInput {
    readonly item: Item;
    readonly count: number;
}

/** The ingredients a recipe-book auto-craft must spend across the grid and player inventory. */
interface AutoCraftPlan {
    readonly recipeId: string;
    readonly crafts: number;
    readonly requirements: readonly CraftingRequirement[];
    readonly spent: ConsumedCraftingInput[];
    output?: Item;
}

/** Whether the requested consume steps supply exactly one recipe's ingredients per craft. */
const autoCraftInputsMatch = (
    requirements: readonly CraftingRequirement[],
    crafts: number,
    spent: readonly ConsumedCraftingInput[]
): boolean => {
    const demand = requirements.map((requirement) => requirement.count * crafts);
    if (demand.some((count) => !Number.isSafeInteger(count) || count < 1)) return false;

    const totalDemand = demand.reduce((sum, count) => sum + count, 0);
    const totalSupply = spent.reduce((sum, input) => sum + input.count, 0);
    if (totalDemand === 0 || totalDemand !== totalSupply) return false;

    // Recipe ingredients and consumed stacks form a small capacity matching problem. Max flow
    // handles overlapping tags without letting a broad ingredient claim the only item a later
    // exact ingredient can use.
    const itemStart = 1;
    const ingredientStart = itemStart + spent.length;
    const sink = ingredientStart + requirements.length;
    const graph: { to: number; reverse: number; capacity: number }[][] = Array.from({ length: sink + 1 }, () => []);
    const addEdge = (from: number, to: number, capacity: number): void => {
        const forward = { to, reverse: graph[to]!.length, capacity };
        const reverse = { to: from, reverse: graph[from]!.length, capacity: 0 };
        graph[from]!.push(forward);
        graph[to]!.push(reverse);
    };

    spent.forEach((input, index) => {
        const itemNode = itemStart + index;
        addEdge(0, itemNode, input.count);
        requirements.forEach((requirement, ingredient) => {
            if (requirement.matches(input.item)) addEdge(itemNode, ingredientStart + ingredient, input.count);
        });
    });
    demand.forEach((count, index) => addEdge(ingredientStart + index, sink, count));

    let flow = 0;
    for (;;) {
        const previousNode = Array<number>(graph.length).fill(-1);
        const previousEdge = Array<number>(graph.length).fill(-1);
        const queue = [0];
        previousNode[0] = 0;

        for (let head = 0; head < queue.length && previousNode[sink] === -1; head++) {
            const node = queue[head]!;
            graph[node]!.forEach((edge, index) => {
                if (edge.capacity > 0 && previousNode[edge.to] === -1) {
                    previousNode[edge.to] = node;
                    previousEdge[edge.to] = index;
                    queue.push(edge.to);
                }
            });
        }
        if (previousNode[sink] === -1) return false;

        let amount = Number.POSITIVE_INFINITY;
        for (let node = sink; node !== 0; node = previousNode[node]!) {
            amount = Math.min(amount, graph[previousNode[node]!]![previousEdge[node]!]!.capacity);
        }
        for (let node = sink; node !== 0; node = previousNode[node]!) {
            const parent = previousNode[node]!;
            const edge = graph[parent]![previousEdge[node]!]!;
            edge.capacity -= amount;
            graph[node]![edge.reverse]!.capacity += amount;
        }
        flow += amount;
        if (flow === totalDemand) return true;
    }
};

/** Makes item requirements from a Java recipe ingredient resolved by the content recipe book. */
const javaRequirement = (ingredient: JavaIngredient): CraftingRequirement => ({
    count: 1,
    matches: (item) => {
        const stack = javaStackOf(item);
        return stack !== undefined && ingredientAccepts(ingredient, stack);
    }
});

/** Builds the server stack from the exact result advertised in CraftingDataPacket. */
const bedrockRecipeResult = (
    javaId: string,
    result: ItemStackData,
    content: HandlerServices['content']
): Item | undefined => {
    const mapped = javaItemToBedrock(javaId);
    if (mapped.kind === 'unknown') return undefined;

    const name = mapped.bedrock.identifier;
    return new Item({
        runtimeId: result.runtimeId,
        name,
        meta: result.meta,
        count: result.count,
        blockRuntimeId: result.blockRuntimeId,
        content
    });
};

/** An entry of the crafting payload a client can name when it crafts. */
type AdvertisedRecipe =
    | CraftingData['shaped'][number]
    | CraftingData['shapeless'][number]
    | CraftingData['smithingTransform'][number]
    | CraftingData['smithingTrim'][number]
    | CraftingData['multi'][number];

/** The output an entry shows the client, or undefined for one whose output its inputs decide. */
const advertisedOutputOf = (advertised: AdvertisedRecipe): ItemStackData | undefined => {
    if ('outputs' in advertised) return advertised.outputs[0];
    if ('output' in advertised) return advertised.output;
    return undefined;
};

export default class ItemStackRequestHandler implements InputLaneHandler<ItemStackRequestPacket> {
    public static PacketName = 'ItemStackRequestPacket';
    public readonly phases = ['play'] as const;
    public readonly lane = 'input';

    /**
     * Applies what the client asked for, and says so.
     *
     * Every request is answered, accepted or not. With the new inventory system the client
     * holds its change back until the server agrees, so silence is what left a creative pick
     * refusing to go anywhere - and an answer of `ERROR` is a clean refusal, the client
     * putting back what it had rather than drifting out of step. A step that throws is
     * answered the same way, once the request has been rolled back.
     *
     * Every write happens in the handler's unit: the slots, the trades and the stacks it drops.
     * What is left is telling people, which goes to `step.output` as one ordered run of sends.
     */
    public handle(packet: ItemStackRequestPacket, context: InputContext): undefined {
        const { session, log, services, step } = context;
        const player = session.getPlayer();
        const inventory = player.getInventory();

        // What the client actually asked for, by name: what a client sends for a given gesture
        // is not written down anywhere, and the log is where it shows.
        for (const request of packet.requests) {
            log.debug(
                `Item stack request ${request.requestId}: ` +
                    request.actions.map((action) => ItemStackRequestActionType[action.type] ?? action.type).join(', ')
            );
        }

        const craftingInput = player.getCraftingInput();

        // The workstation input slots a request moved something into or out of, gathered across
        // the whole packet: the table's offers depend on what is in it.
        const workstationChanged = new Set<number>();

        // The block's own slots a request moved something into or out of, gathered so that every
        // other player with the same block open can be told once the packet has been answered.
        const containerChanged = new Set<number>();
        const drops: Item[] = [];
        const after: Array<() => Promise<void>> = [];

        const response = new ItemStackResponsePacket();
        response.responses = packet.requests.map((request) =>
            this.apply(request, context, session, inventory, craftingInput, itemDataForProtocol(packet.codecProtocol), {
                session,
                changed: workstationChanged,
                containerChanged,
                drops,
                after
            })
        );

        // The stacks enter the world before the drop first waits, so they are in this unit. They
        // went in after the answer was sent, and nothing the answer or the sends below read
        // changes with them.
        if (drops.length > 0) step.output(session.getWorld().dropFromPlayer(player, drops, session.runtimeId));

        step.output(
            (async () => {
                await session.send(response);
                for (const work of after) await work();

                // Redrawn whenever the item in the table changed, which is what
                // `refreshEnchantOptions` says it has to be called for: the three rows are a
                // function of the stack. The bookshelf count it keeps on the window can be set
                // after a later request of the same step has run, and that is the count to read
                // then: a row the client picks comes from the rows it was sent, and this send
                // follows the count it was drawn from.
                const open = session.getOpenBlockContainer();
                if (open !== undefined && open.screen === WindowTypes.ENCHANTMENT && workstationChanged.size > 0) {
                    await refreshEnchantOptions(session, open, services.content.enchantments, session.getWorld());
                }

                // Everyone else standing at the same chest. Their client holds its own copy of
                // the slots and nothing in the exchange above goes anywhere near them, so
                // without this two players sharing a chest each see only their own half of what
                // is in it.
                if (open !== undefined && containerChanged.size > 0) {
                    await this.tellOtherViewers(session, open, containerChanged);
                }
            })()
        );
    }

    /**
     * Tells every other player with the same block open what changed in it.
     *
     * One `InventorySlot` per slot rather than the whole container, because each viewer opened
     * the block under a window id of their own and the slots that moved are usually one or two.
     * The player who made the change is left out: their client has already been answered by the
     * `ItemStackResponse`, and telling it again would overwrite what it just drew.
     *
     * The stacks go out with no stack network id. Each viewer's slots are read back out of the
     * block entity, which keeps no ids, and the only ids at hand are the acting player's: they
     * count per player, so they would name nothing the other client knows.
     */
    private async tellOtherViewers(
        session: PlayerSession,
        open: OpenBlockContainer,
        slots: ReadonlySet<number>
    ): Promise<void> {
        for (const { viewer: other, window: theirs, slots: held } of otherViewersOf(session, open)) {
            for (const slot of slots) {
                const named = blockSlotName(theirs.screen, slot);
                await sendContainerSlot(
                    other.getConnection(),
                    theirs.windowId,
                    named.containerId,
                    named.slotId,
                    held.get(slot)
                );
            }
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
     * - a craft spends the grid through the `CRAFTING_CONSUME_INPUT` steps that follow it, one
     *   per slot, by the amount each names;
     * - the answer lists each container the request touched, in the order it touched them,
     *   named and numbered as the request named them, and leaves out the craft's output slot.
     */
    private apply(
        request: ItemStackRequest,
        { services, log }: RequestServices,
        player: RequestingPlayer,
        inventory: HumanInventory,
        craftingInput: CraftingInput,
        itemData: ProtocolItemData,
        context: WorkstationContext
    ): ItemStackResponse {
        const open = context.session.getOpenBlockContainer();

        // The block's own slots, read lazily: most requests never go near them, and reading them
        // means reading the chunk's block entity back out of its NBT.
        let store: OpenContainerSlots | null | undefined;
        const container: OpenContainerLookup = () =>
            (store ??=
                open === undefined || !screenStoresSlots(open.screen)
                    ? null
                    : (openContainerSlots(player, blockPositionOf(open.position), open.identifier) ?? null));
        // A crafter's slots its player turned off, read on first use like the slots themselves.
        let disabled: ReadonlySet<number> | undefined;
        const blockRefuses: BlockSlotRefusal = (slot) =>
            open?.screen === WindowTypes.CRAFTER &&
            (disabled ??= crafterDisabledSlotsAt(player, blockPositionOf(open.position))).has(slot);

        // Everything this request may change, as it stands before it runs.
        //
        // A request is all or nothing. Its steps were applied as they were read and a refusal
        // simply returned, so a request that failed on its last action kept everything the
        // earlier ones had done - while the client, which is told only that the whole request
        // failed, put all of it back. The two then disagreed for good: a plank left in the
        // crafting grid on the server and not on the screen made every later craft match
        // against a grid the player could not see and could not empty.
        const before = this.snapshot(inventory, craftingInput, open);

        // The slots the request touched, by how the client named them, in the order touched.
        const touched = new Map<string, Located>();
        const touch = (at: Located): void => {
            touched.set(`${at[2]}:${at[3]}`, at);
        };

        // What a `CREATIVE_CREATE` conjured, or what a craft yielded: a stack of this request's
        // own, held in the created output until the steps that say where it goes take it.
        let created: Item | null = null;
        let autoCraftPlan: AutoCraftPlan | null = null;

        // What a craft still owes the grid, by grid index, while its `CRAFTING_CONSUME_INPUT`
        // steps are paying it.
        let owed: Map<number, number> | null = null;
        let owedStore: number | null = null;
        // What each owed workstation slot held when the craft began. A loom's banner goes into
        // its result, so the step that pays for it has to spend that banner: one swapped in
        // between would leave the player the patterned original and the result both.
        const owedFrom = new Map<number, Item | null>();
        /** Owes `cost` from the open workstation's slots, as they hold now. */
        const oweFromWorkstation = (cost: Map<number, number>): void => {
            owed = cost;
            owedStore = WORKSTATION;
            owedFrom.clear();
            for (const slot of cost.keys()) owedFrom.set(slot, open?.inputs[slot] ?? null);
        };
        const unpaid = (): boolean => owed !== null && [...owed.values()].some((due) => due > 0);

        /**
         * Refuses the request, and says why.
         *
         * A refusal is invisible from the client's side - it simply puts back what it had -
         * so without this a slot that will not budge looks the same whether the container was
         * one this server does not keep, the slot was out of range, or the action type was one
         * nothing acts on. Those want different fixes, and the log is the only place the
         * difference shows.
         */
        const deny = (reason: string): ItemStackResponse => {
            log.debug(`Refused item stack request ${request.requestId}: ${reason}`);

            this.restore(before, inventory, craftingInput, open);
            // Thrown away rather than written: the block's slots are only ever read from the
            // block entity at the start of a request, so forgetting what this one did to them
            // puts the container back as it stands.
            store?.rollBack();

            return this.reject(request);
        };

        // Malformed before anything is looked at. Mojang's 2193 note lists these among what
        // its own decoder refuses: an id a client could not have made up, and a request that
        // asks for nothing. Each is still answered, so the client lets go of its prediction.
        if (!isClientRequestId(request.requestId)) {
            return deny(`request id ${request.requestId} is not a negative odd client request id`);
        }
        if (request.actions.length === 0) return deny('no actions');

        const locate = (info: ItemStackRequestSlotInfo): Located | null =>
            this.locate(info, craftingInput, open, container);
        const read = (at: Located): Item | null => this.readAt(at, inventory, craftingInput, open, container);
        const write = (at: Located, item: Item | null): void => {
            this.writeAt(at, item, inventory, craftingInput, open, container);
        };
        const slots = this.stackSlots(inventory, craftingInput, open, container, blockRefuses);

        /** Takes `amount` off a slot, keeping what is left and its id. */
        const take = (at: Located, amount: number): boolean => {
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

        // Effects stay local until every action passes. A later refusal restores the inventory
        // and must not leave the item entity that an accepted drop would have spawned.
        const requestDrops: Item[] = [];
        // The same for a trader: its state moves only when the request that made the trade passed.
        const commits: Array<() => void> = [];

        // The effects a beacon's screen chose, once its payment action passed, and what the
        // request's consume steps spent of its payment.
        let beaconChoice: BeaconEffects | null = null;
        let beaconConsumed = 0;
        const beaconPayment: Located = [
            WORKSTATION,
            BEACON_PAYMENT_SLOT,
            ContainerUiId.BEACON_PAYMENT_CONTAINER,
            BEDROCK_BEACON_PAYMENT_SLOT
        ];

        // A craft whose request names no slot to spend is spent by the server, from the grid it
        // matched. The retail client at 1.26.52 names each one, but nothing says every client
        // does.
        const spendsByStep = request.actions.some(
            (action) => action.type === ItemStackRequestActionType.CRAFTING_CONSUME_INPUT
        );

        try {
            for (const action of request.actions) {
                // Amount is a byte on the wire and 1 to 64 in the docs. A zero would move nothing
                // and claim a slot changed; anything above a stack is a request no client sent.
                if (action.count !== undefined && (action.count < MIN_AMOUNT || action.count > MAX_AMOUNT)) {
                    return deny(`amount ${action.count} is outside ${MIN_AMOUNT} to ${MAX_AMOUNT}`);
                }

                switch (action.type) {
                    case ItemStackRequestActionType.CREATIVE_CREATE: {
                        const picked = creativePick({ services, log }, itemData, action.creativeItemNetId!);
                        if (!picked) return deny(`no creative entry ${action.creativeItemNetId}`);

                        // A full stack, of which the steps that follow take what they name.
                        const stack = ownStack(picked, 1);
                        created = stack.withCount(stack.getMaxAmount());
                        break;
                    }

                    case ItemStackRequestActionType.TAKE:
                    case ItemStackRequestActionType.PLACE: {
                        // What a creative pick or a craft made is in the created output, which the
                        // client numbers 50, and only a step naming it as the source takes from it.
                        // A step naming a grid slot moves what is in that slot, not the result.
                        if (action.source!.container.containerId === ContainerUiId.CREATED_OUTPUT) {
                            if (!created) return deny('the created output holds nothing');

                            // Where it lands is usually the pointer, not a slot, because that is
                            // what dragging one out of the menu means.
                            const to = locate(action.destination!);
                            if (!to) {
                                return deny(
                                    `what was made has nowhere to land: container ${action.destination!.container.containerId} slot ${action.destination!.slotId}`
                                );
                            }

                            if (open !== undefined && to[0] === BLOCK_CONTAINER && isTakeOnlySlot(open.screen, to[1])) {
                                return deny(`slot ${to[1]} of a ${WindowTypes[open.screen]} only ever gives items out`);
                            }

                            const amount = Math.min(action.count ?? created.getAmount(), created.getAmount());
                            const held = read(to);

                            if (held && !sameItem(held, created)) return deny(`${to[2]}/${to[3]} holds something else`);

                            if (held) {
                                // Added to what is there, not written over it: crafting twice onto
                                // the same slot replaced the first four planks with the second four.
                                // The stack keeps its id, so three crafts onto the pointer are one
                                // stack of three.
                                if (held.getAmount() + amount > held.getMaxAmount()) {
                                    return deny(`${to[2]}/${to[3]} has no room for ${amount}`);
                                }
                                write(to, held.withCount(held.getAmount() + amount));
                            } else {
                                write(to, amount === created.getAmount() ? created : splitOff(created, amount));
                            }

                            // What the step did not take stays, for a later step to place.
                            created =
                                amount < created.getAmount() ? created.withCount(created.getAmount() - amount) : null;
                            touch(to);
                            break;
                        }

                        const moved = this.moveBetween(
                            action.source!,
                            action.destination!,
                            inventory,
                            craftingInput,
                            action.count,
                            open,
                            container,
                            blockRefuses
                        );
                        if (!moved)
                            return deny(
                                `cannot move ${action.source!.container.containerId}/${action.source!.slotId} -> ${action.destination!.container.containerId}/${action.destination!.slotId}`
                            );

                        for (const at of moved) touch(at);
                        break;
                    }

                    case ItemStackRequestActionType.SWAP: {
                        // Located rather than read as two inventory slots: a swap is how a player
                        // trades the stack on the pointer for the one in a chest, and reading both
                        // ends as inventory indices refused every swap that named anything else.
                        const first = locate(action.source!);
                        const second = locate(action.destination!);
                        if (first === null || second === null)
                            return deny(
                                `cannot swap ${action.source!.container.containerId}/${action.source!.slotId} <-> ${action.destination!.container.containerId}/${action.destination!.slotId}`
                            );

                        if (!swapStacks(slots, first, second)) {
                            return deny(`a ${WindowTypes[open!.screen]} output slot takes nothing`);
                        }
                        touch(first);
                        touch(second);
                        break;
                    }

                    case ItemStackRequestActionType.DROP:
                    case ItemStackRequestActionType.DESTROY: {
                        // Located rather than looked up as an inventory slot: throwing away what
                        // is on the pointer is the ordinary way to get rid of a creative pick,
                        // and refusing it leaves the stack stuck to the mouse.
                        const from = locate(action.source!);
                        if (!from)
                            return deny(
                                `cannot drop from ${action.source!.container.containerId}/${action.source!.slotId}`
                            );

                        const held = read(from);
                        if (!held) return deny(`nothing to drop in ${from[2]}/${from[3]}`);

                        // As many as the step names. What stays behind keeps its id, while the
                        // split drop is a fresh stack. Destroy consumes the same amount without
                        // creating a world item.
                        const amount = action.count ?? held.getAmount();
                        const taken = takeStack(slots, from, amount);
                        if (taken === null) return deny(`${from[2]}/${from[3]} holds fewer than ${amount}`);
                        touch(from);
                        if (action.type === ItemStackRequestActionType.DROP) requestDrops.push(taken);
                        break;
                    }

                    case ItemStackRequestActionType.CRAFTING_RECIPE:
                    case ItemStackRequestActionType.CRAFTING_RECIPE_AUTO: {
                        // An open enchanting table takes this action first, and the number is
                        // not a recipe: it is the `enchantNetId` of the row the player clicked,
                        // which is the only thing the client has to name a row by. Checked
                        // against the open window rather than against the number, because a
                        // recipe with net id 1 exists and an enchant option with net id 1 is
                        // not it.
                        if (open?.screen === WindowTypes.ENCHANTMENT) {
                            // One-based, counting within the rows the player was offered:
                            // the `enchantNetId` `enchantOptionsOf` gave each.
                            const enchanted = takeEnchantRow(
                                player,
                                open,
                                (action.recipeNetId ?? 0) - 1,
                                services.content.enchantments,
                                context.session.getPlayer().gamemode === Gametype.CREATIVE
                            );
                            if (enchanted === undefined) return deny('the enchanting table refused the row');

                            // Left for the `TAKE` that follows to place, the same way a creative
                            // pick is: the client names where it goes, not the server. A new
                            // stack per use, so it is this request's own already.
                            created = enchanted.stack;
                            touch([WORKSTATION, WORKSTATION_ITEM, workstationContainerId(open, WORKSTATION_ITEM), 0]);
                            break;
                        }

                        // An open trade screen takes this action first, and the number is the
                        // `netId` the offer was sent under, for the same reason an enchanting
                        // table's is a row.
                        if (open?.screen === WindowTypes.TRADE) {
                            if (unpaid()) return deny('a trade began before the last one was paid for');

                            const trade = selectTrade(
                                context.session.getPlayer(),
                                open,
                                action.recipeNetId ?? 0,
                                services.content
                            );
                            if (trade === undefined) return deny('the villager refused the offer');

                            created = trade.stack;
                            if (spendsByStep) {
                                oweFromWorkstation(trade.owed);
                            } else {
                                for (const [slot, amount] of trade.owed) {
                                    const at: Located = [WORKSTATION, slot, workstationContainerId(open, slot), 0];
                                    if (!take(at, amount))
                                        return deny(`payment slot ${slot} holds fewer than ${amount}`);
                                }
                            }
                            // The trade writes the trader's offers, and replication sends the
                            // screen the new ones from that `merchant` entry.
                            commits.push(() => trade.commit());
                            break;
                        }

                        // A craft whose steps have not paid for it yet does not start another:
                        // the first result would be taken for nothing.
                        if (unpaid()) return deny('a craft began before the last one was paid for');

                        const recipeNetId = action.recipeNetId;
                        if (!Number.isSafeInteger(recipeNetId) || recipeNetId === undefined || recipeNetId < 1) {
                            return deny(`invalid recipe net id ${recipeNetId}`);
                        }

                        // The client says which recipe it believes it is making. The content
                        // recipe ids are the ids sent in CraftingDataPacket, so the recipe is
                        // looked up in the Java recipe book behind that payload and validated
                        // against the grid.
                        const crafts = action.repetitions ?? 1;
                        if (!Number.isSafeInteger(crafts) || crafts < 1) return deny(`invalid craft count ${crafts}`);

                        const payloads = joinContentPayloads(services.content, log, {
                            itemData
                        });
                        let recipeId: string;
                        let output: Item;
                        let cost: Map<number, number>;
                        let costStore: number = ContainerUiId.CRAFTING_INPUT;
                        const ingredients: Item[] = [];

                        if (payloads === undefined || craftingRecipeCount(payloads.crafting) === 0) {
                            return deny('no recipes were advertised to craft from');
                        }
                        const { crafting } = payloads;
                        const advertised: AdvertisedRecipe | undefined = [
                            ...crafting.shaped,
                            ...crafting.shapeless,
                            ...crafting.userDataShapeless,
                            ...crafting.smithingTransform,
                            ...crafting.smithingTrim,
                            ...crafting.multi
                        ].find((candidate) => candidate.netId === recipeNetId);
                        if (advertised === undefined) return deny(`no advertised recipe with net id ${recipeNetId}`);

                        // A built-in or trim entry stands for several Java recipes, and the
                        // inputs decide which of them is made. They share a station.
                        const { content } = services;
                        const covered = payloads.recipesByNetId.get(recipeNetId) ?? [];
                        const recipe = covered
                            .map((id) => content.recipes.get(id))
                            .find((found) => found !== undefined);
                        if (recipe === undefined) return deny(`no Java recipe for advertised net id ${recipeNetId}`);

                        if (action.type === ItemStackRequestActionType.CRAFTING_RECIPE_AUTO) {
                            if (recipe.station !== 'crafting') {
                                return deny(`recipe ${recipe.id} cannot be auto-crafted from inventory`);
                            }
                            // An automatic craft picks its inputs only after the result is built,
                            // so a dyed shulker box would come out without the contents it had.
                            if (recipe.type === 'minecraft:crafting_transmute') {
                                return deny(`transmute ${recipe.id} cannot be auto-crafted from inventory`);
                            }
                            const advertisedOutput = advertisedOutputOf(advertised);
                            if (advertisedOutput === undefined)
                                return deny(`the advertised recipe ${recipe.id} has no output`);
                            const result = recipeResult(recipe);
                            if (result?.id === undefined)
                                return deny(`the automatic recipe ${recipe.id} has no static result item`);
                            const recipeOutput = bedrockRecipeResult(result.id, advertisedOutput, services.content);
                            if (recipeOutput === undefined)
                                return deny(`the result of ${recipe.id} has no Bedrock item mapping`);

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
                                const grid = craftingInput.toGrid(craftingInput.gridSize());
                                inputItems = Array.from({ length: grid.width * grid.height }, (_, slot) => {
                                    const item = grid.at(slot % grid.width, Math.floor(slot / grid.width));
                                    return item?.getName() === 'minecraft:air' ? null : item;
                                });
                                const slots: (RecipeItemStack | null)[] = [];
                                for (const [slot, item] of inputItems.entries()) {
                                    const javaStack = item === null ? null : javaStackOf(item);
                                    if (javaStack === undefined) {
                                        return deny(`crafting slot ${slot} has no Java item mapping`);
                                    }
                                    slots.push(javaStack);
                                }
                                recipeInput = {
                                    station: 'crafting',
                                    grid: { width: grid.width, height: grid.height, slots }
                                };
                            } else if (recipe.station === 'stonecutting' && open?.screen === WindowTypes.STONECUTTER) {
                                costStore = WORKSTATION;
                                const input = open.inputs[0];
                                inputItems = [input ?? null];
                                const stack = input == null ? null : javaStackOf(input);
                                if (stack === undefined) return deny('the stonecutter input has no Java item mapping');
                                recipeInput = { station: 'stonecutting', item: stack };
                            } else if (recipe.station === 'smithing' && open?.screen === WindowTypes.SMITHING_TABLE) {
                                costStore = WORKSTATION;
                                inputItems = [open.inputs[0] ?? null, open.inputs[1] ?? null, open.inputs[2] ?? null];
                                const slots: (RecipeItemStack | null)[] = [];
                                for (const [slot, item] of inputItems.entries()) {
                                    const javaStack = item === null ? null : javaStackOf(item);
                                    if (javaStack === undefined) {
                                        return deny(`smithing slot ${slot} has no Java item mapping`);
                                    }
                                    slots.push(javaStack);
                                }
                                recipeInput = {
                                    station: 'smithing',
                                    template: slots[0] ?? null,
                                    base: slots[1] ?? null,
                                    addition: slots[2] ?? null
                                };
                            } else {
                                return deny(`recipe ${recipe.id} requires an open ${recipe.station} station`);
                            }

                            const matched = content.recipes
                                .matchAll(recipeInput)
                                .find((candidate) => covered.includes(candidate.recipe.id));
                            if (matched === undefined) {
                                return deny(`the open station inputs do not make advertised recipe ${recipe.id}`);
                            }

                            const advertisedOutput = advertisedOutputOf(advertised);
                            const recipeOutput =
                                advertisedOutput === undefined
                                    ? builtInResult(matched.result, inputItems, services.content)
                                    : bedrockRecipeResult(
                                          matched.result.id,
                                          advertisedOutput,
                                          services.content
                                      )?.withComponents(stackComponentsOf(matched.result.components));
                            if (recipeOutput === undefined)
                                return deny(`the result of ${matched.recipe.id} has no Bedrock item mapping`);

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

                        output = postProcessedMap(output, () => context.session.getWorld().getLevel());
                        created = ownStack(output, output.getAmount() * crafts);

                        if (autoCraftPlan !== null) {
                            if (!spendsByStep) return deny(`automatic recipe ${recipeId} did not name its inputs`);
                            autoCraftPlan.output = created;
                        } else if (spendsByStep) {
                            // Spent by the `CRAFTING_CONSUME_INPUT` steps that follow, and checked
                            // against this once they have run.
                            owed = cost;
                            owedStore = costStore;
                            owedFrom.clear();
                        } else {
                            for (const [slot, amount] of cost) {
                                const at: Located =
                                    costStore === ContainerUiId.CRAFTING_INPUT
                                        ? [
                                              ContainerUiId.CRAFTING_INPUT,
                                              slot,
                                              ContainerUiId.CRAFTING_INPUT,
                                              craftingInput.wireSlotOf(slot)
                                          ]
                                        : [WORKSTATION, slot, workstationContainerId(open!, slot), 0];
                                if (!take(at, amount)) return deny(`input slot ${slot} holds fewer than ${amount}`);
                            }
                        }

                        if (autoCraftPlan === null) advancementItemCrafted(player, recipeId, ingredients);
                        const made = created;
                        const station = open;
                        commits.push(() => {
                            const { session } = context;
                            services.events?.post(
                                'playerCraft',
                                new PlayerCraftEvent(session, session.getWorld(), made, station?.position)
                            );
                        });
                        break;
                    }

                    case ItemStackRequestActionType.CRAFTING_CONSUME_INPUT: {
                        // A beacon's payment, spent by a step of the request that chose its
                        // effects. What it spent is checked once every step has run.
                        if (open?.screen === WindowTypes.BEACON) {
                            const from = locate(action.source!);
                            if (from === null || from[0] !== WORKSTATION) return deny('not a beacon payment slot');
                            if (!take(from, action.count ?? 1)) return deny('the beacon payment slot holds too few');
                            beaconConsumed += action.count ?? 1;
                            break;
                        }
                        if (autoCraftPlan !== null) {
                            const from = locate(action.source!);
                            if (
                                from === null ||
                                (from[0] !== ContainerUiId.CRAFTING_INPUT &&
                                    from[0] !== ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY)
                            ) {
                                return deny(
                                    `not an automatic recipe input: ${action.source!.container.containerId}/${action.source!.slotId}`
                                );
                            }

                            const held = read(from);
                            const amount = action.count ?? 1;
                            if (held === null) return deny(`automatic recipe input ${from[2]}/${from[3]} is empty`);
                            if (amount > held.getAmount()) {
                                return deny(`automatic recipe input ${from[2]}/${from[3]} holds fewer than ${amount}`);
                            }
                            if (!take(from, amount)) return deny(`cannot spend ${amount} from ${from[2]}/${from[3]}`);
                            autoCraftPlan.spent.push({ item: held, count: amount });
                            break;
                        }

                        // What the craft costs, spent one step per slot by the amount the client
                        // names, as a Bedrock Dedicated Server does. The retail client sends these
                        // for a craft in the inventory's grid and at a table alike.
                        //
                        // Each is held to what the craft owes that slot, so no step spends more
                        // than the recipe asks, and a request whose steps spend less is refused
                        // once they have all run.
                        const from = locate(action.source!);
                        if (from === null || owedStore === null || from[0] !== owedStore)
                            return deny(
                                `not an input slot for this recipe: ${action.source!.container.containerId}/${action.source!.slotId}`
                            );
                        if (owed === null) return deny(`crafting slot ${from[3]} spent with nothing being crafted`);

                        const amount = action.count ?? 1;
                        const due = owed.get(from[1]) ?? 0;
                        if (amount > due) return deny(`crafting slot ${from[3]} owes ${due}, not ${amount}`);
                        const madeFrom = owedFrom.get(from[1]);
                        const held = read(from);
                        if (madeFrom !== undefined && (madeFrom === null || held === null || !sameItem(held, madeFrom)))
                            return deny(`workstation slot ${from[3]} no longer holds what the craft was made from`);
                        if (!take(from, amount)) return deny(`cannot spend ${amount} from crafting slot ${from[3]}`);

                        owed.set(from[1], due - amount);
                        break;
                    }

                    case ItemStackRequestActionType.CRAFTING_RECIPE_OPTIONAL: {
                        // The anvil and the cartography table, which is where a player types a
                        // name. The text rides in `Strings To Filter`; the action's repetition
                        // count is the index into it.
                        if (open?.screen !== WindowTypes.ANVIL) return deny('no anvil is open');

                        const typed = request.filterStrings[action.repetitions ?? 0];
                        const result = takeAnvilResult(
                            player,
                            open,
                            services.content.enchantments,
                            typed === '' ? undefined : typed,
                            context.session.getPlayer().gamemode === Gametype.CREATIVE
                        );
                        if (result === undefined) return deny('the anvil refused the combination');

                        created = result.stack;
                        for (const slot of [WORKSTATION_ITEM, WORKSTATION_MATERIAL]) {
                            touch([WORKSTATION, slot, workstationContainerId(open, slot), 0]);
                        }
                        break;
                    }

                    case ItemStackRequestActionType.CRAFT_REPAIR_AND_DISENCHANT: {
                        // The grindstone: both inputs go into what comes out, and the experience
                        // the enchantments taken off were worth drops at the block as orbs.
                        if (open?.screen !== WindowTypes.GRINDSTONE) return deny('no grindstone is open');
                        const result = takeGrindstoneResult(open.inputs, services.content, (bound) =>
                            Math.floor(services.random() * bound)
                        );
                        if (result === undefined) return deny('the grindstone makes nothing of its inputs');

                        created = result.stack;
                        for (const slot of [GRINDSTONE_TOP, GRINDSTONE_BOTTOM]) {
                            touch([WORKSTATION, slot, workstationContainerId(open, slot), 0]);
                        }
                        awardGrindstoneExperience(
                            () => context.session.getWorld().dataEntities().runtime.experienceOrbs,
                            open.position,
                            result.experience
                        );
                        break;
                    }

                    case ItemStackRequestActionType.CRAFTING_LOOM: {
                        // The loom: the request names the pattern by Bedrock's short code. A banner
                        // and a dye are spent, and the banner pattern item stays in its slot.
                        if (open?.screen !== WindowTypes.LOOM) return deny('no loom is open');
                        if (unpaid()) return deny('a loom craft began before the last craft was paid for');
                        if ((action.repetitions ?? 1) > 1) return deny(`a loom craft of ${action.repetitions} banners`);
                        const pattern = bedrockBannerPatternToJava(action.patternId ?? '');
                        const made =
                            pattern === undefined ? undefined : loomResultNamed(open.inputs, services.content, pattern);
                        if (made === undefined) return deny(`the loom makes nothing with pattern ${action.patternId}`);

                        created = made;
                        const cost = new Map([
                            [LOOM_BANNER, 1],
                            [LOOM_DYE, 1]
                        ]);
                        if (spendsByStep) {
                            oweFromWorkstation(cost);
                        } else {
                            for (const slot of cost.keys()) {
                                if (!take([WORKSTATION, slot, workstationContainerId(open, slot), 0], 1))
                                    return deny(`loom slot ${slot} is empty`);
                            }
                        }
                        break;
                    }

                    case ItemStackRequestActionType.CRAFTING_CREATE_SPECIFIC_RESULT:
                        // Which of several results was picked. Nothing here makes more than one.
                        break;

                    case ItemStackRequestActionType.CRAFTING_RESULTS_DEPRECATED:
                        // The client restating what it expects, after the fact. Nothing to do.
                        break;

                    case ItemStackRequestActionType.MINE_BLOCK:
                        // Nothing to move: the break itself is handled where the block is.
                        break;

                    case ItemStackRequestActionType.BEACON_PAYMENT: {
                        // The beacon's screen confirming a choice of effects, which the stack in
                        // its payment slot pays for, under the rules a Java client's Set Beacon
                        // is held to. It is checked against the payment as the request found it,
                        // since another of its steps may spend it.
                        if (open?.screen !== WindowTypes.BEACON) return deny('no beacon is open');
                        const primary = beaconEffectOfId(action.primaryEffect ?? 0);
                        const secondary = beaconEffectOfId(action.secondaryEffect ?? 0);
                        if (primary === undefined || secondary === undefined) {
                            return deny(`no status effect has id ${action.primaryEffect} or ${action.secondaryEffect}`);
                        }
                        const choice = { primary, secondary };
                        const levels = beaconLevelsIn(
                            services.content.world.blockWorld,
                            context.session.getWorld(),
                            blockPositionOf(open.position)
                        );
                        const refusal = beaconChoiceRefusal(before.inputs[BEACON_PAYMENT_SLOT] ?? null, choice, levels);
                        if (refusal !== undefined) return deny(`the beacon refuses the choice: ${refusal}`);
                        beaconChoice = choice;
                        break;
                    }

                    default:
                        // Lab tables and the rest - read so the packet stays aligned, refused
                        // because acting on half of one would be worse than not acting.
                        return deny(`action type ${action.type} is not acted on`);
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
                player,
                autoCraftPlan.recipeId,
                autoCraftPlan.spent.map(({ item }) => item)
            );
        }

        // A craft whose steps spent less than it costs would hand the result over for less.
        if (unpaid()) return deny('the craft was not paid for in full');

        // A beacon's choice costs one payment item, whichever step spends it. A request whose
        // steps spent none has it spent here. One that spent more, or consumed a payment for no
        // choice, is refused.
        if (beaconChoice === null && beaconConsumed > 0) return deny('a beacon payment was spent on no choice');
        if (beaconChoice !== null && open !== undefined) {
            const spent =
                (before.inputs[BEACON_PAYMENT_SLOT]?.getAmount() ?? 0) -
                (open.inputs[BEACON_PAYMENT_SLOT]?.getAmount() ?? 0);
            if (spent > 1) return deny(`the beacon payment slot spent ${spent}`);
            if (spent < 1 && !take(beaconPayment, 1)) return deny('the beacon payment was not paid');
            const choice = beaconChoice;
            const world = context.session.getWorld();
            const at = blockPositionOf(open.position);
            commits.push(() => storeBeaconEffects(world, at, choice));
        }

        // Written back only now, because everything up to here could still have been refused and
        // a refusal has to leave the block holding what it held.
        store?.commit();
        context.drops.push(...requestDrops);
        for (const commit of commits) commit();

        for (const [kept, index] of touched.values()) {
            if (kept === WORKSTATION) context.changed.add(index);
            else if (kept === BLOCK_CONTAINER) context.containerChanged.add(index);
        }

        // Java's `FurnaceResultSlot.checkTakeAchievements`: taking any part of a furnace's
        // result pays out everything it cooked since it last paid. The slot takes nothing put
        // into it, so a request that touched it took from it.
        if (
            open !== undefined &&
            isCookingStation(open.identifier) &&
            [...touched.values()].some(([kept, index]) => kept === BLOCK_CONTAINER && index === FURNACE_RESULT_SLOT)
        ) {
            const eyes = context.session.getPosition();
            context.session.getWorld().payCookingExperience(blockPositionOf(open.position), {
                x: eyes.getX(),
                y: context.session.getFeetY(),
                z: eyes.getZ()
            });
        }

        // Grouped by container in the order each was first touched, and each container's slots
        // in the order they were. Only containers something changed in are named, and the
        // created output never is: nothing stores it, and BDS leaves it out.
        const containers = new Map<number, ItemStackResponseContainerInfo>();
        for (const at of touched.values()) {
            const info = containers.get(at[2]) ?? { container: { containerId: at[2], dynamicId: null }, slots: [] };
            info.slots.push(this.describe(at[3], read(at), inventory));
            containers.set(at[2], info);
        }

        return {
            result: ItemStackResponseResult.OK,
            requestId: request.requestId,
            containers: [...containers.values()]
        };
    }

    /**
     * Everything one request may change, as the slots stood before it.
     *
     * The stacks themselves and not copies: a write replaces the stack in a slot and never
     * changes it, so the stacks held here are still what the slots held.
     */
    private snapshot(inventory: HumanInventory, craftingInput: CraftingInput, open?: OpenBlockContainer) {
        return {
            slots: inventory.container('inventory').items(),
            // What is worn, so a refused request does not leave a helmet the client has already
            // put back in the inventory.
            armor: inventory.container('armor').items(),
            offhand: inventory.container('offhand').items(),
            cursor: inventory.container('cursor').items(),
            grid: Array.from({ length: CraftingInput.SLOTS }, (_, slot) => craftingInput.get(slot)),
            gridSize: craftingInput.gridSize(),
            // The open workstation's two slots, so a refused request does not leave a stack in
            // the table that the client has already put back in the inventory.
            inputs: open === undefined ? [] : [...open.inputs]
        };
    }

    /** Puts back what {@link ItemStackRequestHandler.snapshot} recorded. */
    private restore(
        before: ReturnType<ItemStackRequestHandler['snapshot']>,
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

    private reject(request: ItemStackRequest): ItemStackResponse {
        return { result: ItemStackResponseResult.ERROR, requestId: request.requestId, containers: [] };
    }

    /**
     * The inventory index a slot names, or `null` for a container this does not keep.
     *
     * The slot id arrives off the wire, so it is checked against the inventory rather than
     * trusted as an index into it.
     */
    private slotOf(info: ItemStackRequestSlotInfo): number | null {
        if (!PLAYER_CONTAINERS.has(info.container.containerId)) return null;
        if (!Number.isInteger(info.slotId) || info.slotId < 0 || info.slotId >= 36) return null;

        return info.slotId;
    }

    /**
     * The crafting slot a request names, or `null` for another container.
     *
     * Separate from {@link slotOf} because these are a different store: slot 3 of the
     * crafting grid and slot 3 of the inventory are not the same place, and conflating them
     * would let a request empty the wrong one.
     */
    private craftingSlotOf(info: ItemStackRequestSlotInfo, craftingInput: CraftingInput): number | null {
        if (info.container.containerId !== ContainerUiId.CRAFTING_INPUT) return null;

        // The client does not number these from zero - the inventory's four are 28 to 31 and
        // a table's nine are 32 to 40 - so they are mapped, not taken at face value. Taken at
        // face value every one of them was out of range, and nothing could be crafted at all.
        const located = CraftingInput.locate(info.slotId);
        if (!located) return null;

        // Which grid the client reached into is stated by the numbers it used, so matching
        // no longer has to infer the square from how full it is.
        craftingInput.useGrid(located.size);

        return located.index;
    }

    /**
     * Moves a stack between two slots, either of which may be the crafting grid.
     *
     * Written as one operation over both stores rather than one per store, because a move
     * out of the inventory and into the grid is the ordinary case - it is how anything gets
     * crafted - and treating the two as separate worlds would make it the awkward one.
     * @returns the slots it touched, source first, or `null` if either end names a container
     * this does not keep.
     */
    private moveBetween(
        from: ItemStackRequestSlotInfo,
        to: ItemStackRequestSlotInfo,
        inventory: HumanInventory,
        craftingInput: CraftingInput,
        count?: number,
        open?: OpenBlockContainer,
        container: OpenContainerLookup = () => null,
        blockRefuses: BlockSlotRefusal = () => false
    ): Located[] | null {
        const source = this.locate(from, craftingInput, open, container);
        const destination = this.locate(to, craftingInput, open, container);
        if (!source || !destination) return null;

        const slots = this.stackSlots(inventory, craftingInput, open, container, blockRefuses);
        if (!moveStack(slots, source, destination, count)) {
            return null;
        }
        return [source, destination];
    }

    /**
     * The stores a request reaches, as the moves of `stackMoves` read and write them: a block's
     * slot that only gives items out, such as a furnace's result, takes nothing, and neither does
     * one `blockRefuses` names, such as a crafter's slot its player turned off.
     */
    private stackSlots(
        inventory: HumanInventory,
        craftingInput: CraftingInput,
        open: OpenBlockContainer | undefined,
        container: OpenContainerLookup,
        blockRefuses: BlockSlotRefusal = () => false
    ): StackSlots<Located> {
        return {
            read: (at) => this.readAt(at, inventory, craftingInput, open, container),
            write: (at, item) => this.writeAt(at, item, inventory, craftingInput, open, container),
            takesNothing: (at) =>
                open !== undefined &&
                at[0] === BLOCK_CONTAINER &&
                (isTakeOnlySlot(open.screen, at[1]) || blockRefuses(at[1]))
        };
    }

    /**
     * One slot of whichever store a request names, or null when the slot is out of range.
     *
     * Shared by the move, the swap and the creative pick so that all three reach the same
     * stores: before this the swap read both ends as inventory indices and refused anything
     * else, which is why a stack could not be swapped with one in a chest.
     */
    private readAt(
        at: Located,
        inventory: HumanInventory,
        craftingInput: CraftingInput,
        open: OpenBlockContainer | undefined,
        container: OpenContainerLookup
    ): Item | null {
        if (at[0] === WORKSTATION) return open?.inputs[at[1]] ?? null;
        if (at[0] === BLOCK_CONTAINER) return container()?.get(at[1]) ?? null;
        if (at[0] === ContainerUiId.CRAFTING_INPUT) return craftingInput.get(at[1]);
        return this.playerContainerAt(at, inventory).get(at[1]);
    }

    /** The counterpart to {@link ItemStackRequestHandler.readAt}: `null` empties the slot. */
    private writeAt(
        at: Located,
        item: Item | null,
        inventory: HumanInventory,
        craftingInput: CraftingInput,
        open: OpenBlockContainer | undefined,
        container: OpenContainerLookup
    ): void {
        if (at[0] === WORKSTATION) {
            if (open !== undefined) open.inputs[at[1]] = item;
        } else if (at[0] === BLOCK_CONTAINER) container()?.set(at[1], item);
        else if (at[0] === ContainerUiId.CRAFTING_INPUT) craftingInput.set(at[1], item);
        else this.playerContainerAt(at, inventory).set(at[1], item);
    }

    /** The container of the player's own that a located slot is in: the cursor, the armor, the off hand or the main slots. */
    private playerContainerAt(at: Located, inventory: HumanInventory): ItemContainer {
        if (at[0] === ContainerUiId.CURSOR) return inventory.container('cursor');
        if (at[0] === ContainerUiId.ARMOR_CONTAINER) return inventory.container('armor');
        if (at[0] === ContainerUiId.OFFHAND) return inventory.container('offhand');
        return inventory.container('inventory');
    }

    /** Which store and which slot a request names, with the names it used, or `null` for neither. */
    private locate(
        info: ItemStackRequestSlotInfo,
        craftingInput: CraftingInput,
        open?: OpenBlockContainer,
        container: OpenContainerLookup = () => null
    ): Located | null {
        const named = (store: number, index: number): Located => [
            store,
            index,
            info.container.containerId,
            info.slotId
        ];

        // Before the crafting grid, because an anvil's input container is id 0 and a bare
        // number says nothing about which screen it belongs to: the open window does.
        const workstation = workstationSlotOf(open, info.container.containerId);
        if (workstation !== null) return named(WORKSTATION, workstation);

        // Before the rest for the same reason: a furnace numbers its fuel slot 24, which is no
        // container of the player's, and only the open screen says what 24 means.
        if (open !== undefined && screenStoresSlots(open.screen)) {
            const held = container();
            const slot =
                held === null ? null : blockSlotOf(open.screen, info.container.containerId, info.slotId, held.size);
            if (slot !== null) return named(BLOCK_CONTAINER, slot);
        }

        const crafting = this.craftingSlotOf(info, craftingInput);
        if (crafting !== null) return named(ContainerUiId.CRAFTING_INPUT, crafting);

        // One slot, and the slot id is not worth checking: the client numbers it zero and
        // there is nowhere else for it to be.
        if (info.container.containerId === ContainerUiId.CURSOR) return named(ContainerUiId.CURSOR, 0);

        // Four slots the client numbers itself, head to feet. Trusted only within that range: a
        // slot outside it would write past the end of the container.
        if (info.container.containerId === ContainerUiId.ARMOR_CONTAINER) {
            return info.slotId >= 0 && info.slotId < ARMOR_SLOTS
                ? named(ContainerUiId.ARMOR_CONTAINER, info.slotId)
                : null;
        }

        // One slot, which the client numbers 1. Zero is read as the same slot, since there is
        // no other one it could mean.
        if (info.container.containerId === ContainerUiId.OFFHAND) {
            return info.slotId === 0 || info.slotId === 1 ? named(ContainerUiId.OFFHAND, 0) : null;
        }

        const inventory = this.slotOf(info);

        return inventory === null ? null : named(ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, inventory);
    }

    /**
     * One slot as the answer gives it: how many, and the stack's network id, or 0 for none.
     *
     * The id is the player's own. A stack that has one keeps it, and a new stack is given one
     * the first time an answer names it. A block's slots are read back out of its block entity
     * for every request and the entity keeps no ids, so a stack in a chest is given a fresh one
     * each time an answer names it.
     */
    private describe(slot: number, item: Item | null, inventory: HumanInventory): ItemStackResponseSlotInfo {
        return {
            requestedSlot: slot,
            slot,
            count: item?.getAmount() ?? 0,
            itemStackId: item ? inventory.assignStackNetworkId(item) : 0,
            customName: '',
            redactedCustomName: null,
            durabilityCorrection: 0
        };
    }
}
