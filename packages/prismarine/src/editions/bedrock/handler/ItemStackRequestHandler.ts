import { bedrockBannerPatternToJava } from '@jsprismarine/mapping';
import type { CraftingData, ItemStackData, ProtocolItemData } from '@jsprismarine/protocol';
import type { ItemStackRequest, ItemStackRequestSlotInfo } from '@jsprismarine/protocol';
import { ContainerUiId, ItemStackRequestActionType } from '@jsprismarine/protocol';
import type ItemStackRequestPacket from '@jsprismarine/protocol/bedrock/packet/ItemStackRequestPacket';
import { WindowTypes } from '@jsprismarine/minecraft';

import CraftingInput from '../../../crafting/CraftingInput';
import type { Intent } from '../../../input/Intent';
import { ARMOR_SLOTS } from '../../../inventory/EntityInventory';
import { blockSlotOf, mountScreenSlotOf, screenStoresSlots } from '../../../inventory/containerSlots';
import type {
    PickedItem,
    ShownResult,
    SlotLabel,
    StackRefusal,
    StackRequest,
    StackSlot,
    StackSlotNames,
    StackStep
} from '../../../inventory/stackRequest';
import { itemDataForProtocol } from '../../../network/codec/itemData';
import type { HandlerLog, HandlerServices, InputContext } from '../../../player/context/HandlerContext';
import type { InputLaneHandler } from '../../../player/context/SessionHandler';
import { beaconEffectOfId } from '../../../world/beacon';
import { craftingRecipeCount, joinContentPayloads } from '../contentPayloads';
import { TRADE_NET_ID_BASE } from '../tradeOffers';
import { workstationContainers, workstationSlotOf } from '../workstationContainers';

/** The containers that are all views onto the one player inventory. */
const PLAYER_CONTAINERS = new Set<number>([
    ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY,
    ContainerUiId.HOTBAR,
    ContainerUiId.INVENTORY
]);

/** How many slots the player's main inventory and hotbar have together. */
const INVENTORY_SLOTS = 36;

/** Amount, as the docs bound it: a request moves between one item and a full stack of 64. */
const MIN_AMOUNT = 1;
const MAX_AMOUNT = 64;

/** One action of a request. */
type RequestAction = ItemStackRequest['actions'][number];

/** What a request reads of the server to make sense of the numbers a client sent. */
interface DecodeServices {
    readonly services: Pick<HandlerServices, 'content' | 'creativeInventory'>;
    readonly log: HandlerLog;
    /** The item numbering the session speaks, which the menus it was shown were built against. */
    readonly itemData: ProtocolItemData;
    /** The screen the player has open, which decides what a container name and a recipe number mean. */
    readonly screen: WindowTypes | undefined;
    /** The open mount screen's container slot behind each of its slots, while a mount's screen is open. */
    readonly mountSlots?: readonly (number | undefined)[] | undefined;
}

/**
 * Whether an id is one a client makes up: negative and odd. A positive value is a stack id
 * the server handed out and a negative even one is a legacy request id, so either in this
 * position is a request from something other than the game client.
 */
const isClientRequestId = (id: number): boolean => Number.isInteger(id) && id < 0 && id % 2 !== 0;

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

/** The result a recipe entry showed, as plain data. */
const shownResultOf = ({ runtimeId, meta, count, blockRuntimeId }: ItemStackData): ShownResult => ({
    runtimeId,
    meta,
    count,
    blockRuntimeId
});

/**
 * The item a creative pick names.
 *
 * The client answers with the position of the entry it was shown, so this has to read the list
 * `CreativeContentPacket` sent: the content build's menu when there is one, and the server's own
 * `CreativeInventory` otherwise. Reading the other one hands the player an item they did not click.
 *
 * @param netId - The one-based creative net id the client sent back.
 * @returns The item, or null when the id names no entry.
 */
const creativePick = ({ services, log, itemData }: DecodeServices, netId: number): PickedItem | null => {
    const payloads = joinContentPayloads(services.content, log, { itemData });
    if (payloads === undefined) {
        const item = services.creativeInventory.get(netId);
        return item === null
            ? null
            : {
                  name: item.getName(),
                  runtimeId: item.getRuntimeId(),
                  meta: item.meta,
                  blockRuntimeId: item.getBlockRuntimeId()
              };
    }

    const picked = payloads.creativeItems[netId - 1];
    if (picked === undefined) return null;

    // The registry's runtime id is what `getRuntimeId` uses for a name the committed item table
    // does not have. That is how a pack's own item reaches the wire at all.
    return { name: picked.name, runtimeId: picked.runtimeId, meta: picked.meta };
};

/**
 * The slot a request names, in the server's stores, or null for a container this server does not
 * keep or a slot out of its range.
 *
 * A block's slot is bounded by the block's size when the request runs, since only the block's
 * own record knows it.
 */
const slotIn = (
    info: ItemStackRequestSlotInfo,
    screen: WindowTypes | undefined,
    mountSlots?: readonly (number | undefined)[]
): StackSlot | null => {
    const containerId = info.container.containerId;
    const label: SlotLabel = { container: containerId, slot: info.slotId };

    // A mount's chest, and its saddle and carpet too, by the mount's own container slot.
    if (mountSlots !== undefined) {
        const slot = mountScreenSlotOf(mountSlots, containerId, info.slotId);
        if (slot !== null) return { store: 'block', index: slot, label };
    }

    // Before the crafting grid, because an anvil's input container is id 0 and a bare number says
    // nothing about which screen it belongs to: the open window does.
    const station = workstationSlotOf(screen, containerId);
    if (station !== null) return { store: 'station', index: station, label };

    // Before the rest for the same reason: a furnace numbers its fuel slot 24, which is no
    // container of the player's, and only the open screen says what 24 means.
    if (screen !== undefined && screenStoresSlots(screen)) {
        const slot = blockSlotOf(screen, containerId, info.slotId, Number.POSITIVE_INFINITY);
        if (slot !== null) return { store: 'block', index: slot, label };
    }

    // The client does not number the grid from zero - the inventory's four are 28 to 31 and a
    // table's nine are 32 to 40 - so they are mapped, not taken at face value. Taken at face
    // value every one of them was out of range, and nothing could be crafted at all.
    if (containerId === ContainerUiId.CRAFTING_INPUT) {
        const located = CraftingInput.locate(info.slotId);
        if (located === null) return null;
        // A table's nine are there only while a crafting table is open; otherwise a player could
        // craft three by three recipes from the inventory.
        if (located.size === CraftingInput.LARGE && screen !== WindowTypes.WORKBENCH) return null;
        return { store: 'grid', index: located.index, grid: located.size, label };
    }

    // One slot, and the slot id is not worth checking: the client numbers it zero and there is
    // nowhere else for it to be.
    if (containerId === ContainerUiId.CURSOR) return { store: 'cursor', index: 0, label };

    // Four slots the client numbers itself, head to feet. Trusted only within that range: a slot
    // outside it would write past the end of the container.
    if (containerId === ContainerUiId.ARMOR_CONTAINER) {
        return info.slotId >= 0 && info.slotId < ARMOR_SLOTS ? { store: 'armor', index: info.slotId, label } : null;
    }

    // One slot, which the client numbers 1. Zero is read as the same slot, since there is no
    // other one it could mean.
    if (containerId === ContainerUiId.OFFHAND) {
        return info.slotId === 0 || info.slotId === 1 ? { store: 'offhand', index: 0, label } : null;
    }

    // The slot id arrives off the wire, so it is checked against the inventory rather than
    // trusted as an index into it.
    if (!PLAYER_CONTAINERS.has(containerId)) return null;
    if (!Number.isInteger(info.slotId) || info.slotId < 0 || info.slotId >= INVENTORY_SLOTS) return null;
    return { store: 'inventory', index: info.slotId, label };
};

/** A slot as the log names it: its container and its slot, as the client sent them. */
const named = (info: ItemStackRequestSlotInfo): string => `${info.container.containerId}/${info.slotId}`;

/** A refusal at the point a request stands, for the reason given. */
const refuse = (reason: string, refusal?: StackRefusal): StackStep =>
    refusal === undefined ? { kind: 'refuse', reason } : { kind: 'refuse', reason, refusal };

/**
 * Decodes Bedrock's `ItemStackRequest` into the `moveStacks` intent, which moves the stacks for
 * both editions ([ADR 0027](../../../../../../docs/adr/0027-player-inputs-are-decoded-into-intents.md)).
 *
 * What is Bedrock's stays here: the request ids a client makes up, the container names and slot
 * numbers it names slots by, the creative menu and the recipe and trade numbers it was sent, and
 * the effect ids a beacon's screen chooses by. Each request becomes the moves it names, over the
 * server's own stores, and an action this cannot read becomes a refusal at the point it stands,
 * so the moves before it run and are rolled back as they always were. The intent's handler
 * applies the moves, and the presenter answers with `ItemStackResponse`.
 */
export default class ItemStackRequestHandler implements InputLaneHandler<ItemStackRequestPacket> {
    public static PacketName = 'ItemStackRequestPacket';
    public readonly phases = ['play'] as const;
    public readonly lane = 'input';

    /** Decodes every request of the packet into one intent and hands it to the intent's handler. */
    public handle(packet: ItemStackRequestPacket, context: InputContext): undefined {
        const { session, log, services } = context;

        // What the client actually asked for, by name: what a client sends for a given gesture
        // is not written down anywhere, and the log is where it shows.
        for (const request of packet.requests) {
            log.debug(
                `Item stack request ${request.requestId}: ` +
                    request.actions.map((action) => ItemStackRequestActionType[action.type] ?? action.type).join(', ')
            );
        }

        const open = session.getOpenBlockContainer();
        const screen = open?.screen;
        const decoding: DecodeServices = {
            services,
            log,
            itemData: itemDataForProtocol(packet.codecProtocol),
            screen,
            mountSlots: open?.mount?.slots
        };
        const intent: Intent<'moveStacks'> = {
            kind: 'moveStacks',
            requests: packet.requests.map((request) => this.decode(request, decoding)),
            names: this.namesFor(screen)
        };
        const handled = services.intents.handle(intent, context);
        if (handled instanceof Promise) context.step.output(handled);
    }

    /** How the client names the slots the server touches on its own, while `screen` is open. */
    private namesFor(screen: WindowTypes | undefined): StackSlotNames {
        const station = workstationContainers(screen).map((container) => ({ container, slot: 0 }));
        return { station, grid: ContainerUiId.CRAFTING_INPUT };
    }

    /**
     * The moves one request names, ending at the first one this cannot read, which refuses it.
     *
     * Malformed before anything is looked at: Mojang's 2193 note lists among what its own decoder
     * refuses an id a client could not have made up and a request that asks for nothing. Each is
     * still answered, so the client lets go of its prediction.
     */
    private decode(request: ItemStackRequest, decoding: DecodeServices): StackRequest {
        const id = request.requestId;
        if (!isClientRequestId(id)) {
            return { id, steps: [refuse(`request id ${id} is not a negative odd client request id`)] };
        }
        if (request.actions.length === 0) return { id, steps: [refuse('no actions')] };

        const steps: StackStep[] = [];
        for (const action of request.actions) {
            const step = this.stepOf(action, request, decoding);
            if (step === null) continue;
            steps.push(step);
            if (step.kind === 'refuse') break;
        }
        return { id, steps };
    }

    /** The move one action names, a refusal for one this cannot read, or null for one that moves nothing. */
    private stepOf(action: RequestAction, request: ItemStackRequest, decoding: DecodeServices): StackStep | null {
        const { screen, mountSlots } = decoding;
        const slotOf = (info: ItemStackRequestSlotInfo): StackSlot | null => slotIn(info, screen, mountSlots);
        // A slot past an open mount's container, which the pinned servers refuse as a slot that
        // takes nothing rather than as a request they cannot read. @bdsSee chest-donkey
        const pastMount = (info: ItemStackRequestSlotInfo): StackRefusal | undefined =>
            mountSlots !== undefined && info.container.containerId === ContainerUiId.LEVEL_ENTITY_CONTAINER
                ? 'cannotPlace'
                : undefined;

        // Amount is a byte on the wire and 1 to 64 in the docs. A zero would move nothing and
        // claim a slot changed; anything above a stack is a request no client sent.
        if (action.count !== undefined && (action.count < MIN_AMOUNT || action.count > MAX_AMOUNT)) {
            return refuse(`amount ${action.count} is outside ${MIN_AMOUNT} to ${MAX_AMOUNT}`);
        }
        const count = action.count === undefined ? {} : { count: action.count };

        switch (action.type) {
            case ItemStackRequestActionType.CREATIVE_CREATE: {
                const picked = creativePick(decoding, action.creativeItemNetId!);
                return picked === null
                    ? refuse(`no creative entry ${action.creativeItemNetId}`)
                    : { kind: 'create', item: picked };
            }

            case ItemStackRequestActionType.TAKE:
            case ItemStackRequestActionType.PLACE: {
                // What a creative pick or a craft made is in the created output, which the client
                // numbers 50, and only a step naming it as the source takes from it. A step naming
                // a grid slot moves what is in that slot, not the result.
                if (action.source!.container.containerId === ContainerUiId.CREATED_OUTPUT) {
                    const to = slotOf(action.destination!);
                    return to === null
                        ? refuse(`what was made has nowhere to land: ${named(action.destination!)}`)
                        : { kind: 'placeCreated', to, ...count };
                }
                const from = slotOf(action.source!);
                const to = slotOf(action.destination!);
                return from === null || to === null
                    ? refuse(
                          `cannot move ${named(action.source!)} -> ${named(action.destination!)}`,
                          from === null ? undefined : pastMount(action.destination!)
                      )
                    : { kind: 'move', from, to, ...count };
            }

            case ItemStackRequestActionType.SWAP: {
                const first = slotOf(action.source!);
                const second = slotOf(action.destination!);
                return first === null || second === null
                    ? refuse(`cannot swap ${named(action.source!)} <-> ${named(action.destination!)}`)
                    : { kind: 'swap', first, second };
            }

            case ItemStackRequestActionType.DROP:
            case ItemStackRequestActionType.DESTROY: {
                const from = slotOf(action.source!);
                if (from === null) return refuse(`cannot drop from ${named(action.source!)}`);
                return { kind: action.type === ItemStackRequestActionType.DROP ? 'drop' : 'destroy', from, ...count };
            }

            case ItemStackRequestActionType.CRAFTING_RECIPE:
            case ItemStackRequestActionType.CRAFTING_RECIPE_AUTO:
                // An open enchanting table takes this action first, and the number is not a
                // recipe: it is the `enchantNetId` of the row the player clicked, one-based within
                // the rows the player was offered, which is the only thing the client has to name
                // a row by. Checked against the open window rather than against the number,
                // because a recipe with net id 1 exists and an enchant option with net id 1 is not it.
                if (screen === WindowTypes.ENCHANTMENT) return { kind: 'enchant', row: (action.recipeNetId ?? 0) - 1 };

                // An open trade screen takes this action first, and the number is the `netId` the
                // offer was sent under, for the same reason an enchanting table's is a row.
                if (screen === WindowTypes.TRADE) {
                    return { kind: 'trade', offer: (action.recipeNetId ?? 0) - TRADE_NET_ID_BASE };
                }

                return this.craftOf(action, decoding);

            case ItemStackRequestActionType.CRAFTING_CONSUME_INPUT: {
                const from = slotOf(action.source!);
                return from === null
                    ? refuse(`not an input slot: ${named(action.source!)}`)
                    : { kind: 'consume', from, count: action.count ?? 1 };
            }

            case ItemStackRequestActionType.CRAFTING_RECIPE_OPTIONAL: {
                // The anvil and the cartography table, which is where a player types a name. The
                // text rides in `Strings To Filter`; the action's repetition count is the index
                // into it.
                const typed = request.filterStrings[action.repetitions ?? 0];
                return { kind: 'anvil', name: typed === '' ? undefined : typed };
            }

            case ItemStackRequestActionType.CRAFT_REPAIR_AND_DISENCHANT:
                return { kind: 'grindstone' };

            case ItemStackRequestActionType.CRAFTING_LOOM: {
                // The loom names the pattern by Bedrock's short code, such as `bo`.
                const pattern = bedrockBannerPatternToJava(action.patternId ?? '');
                return pattern === undefined
                    ? refuse(`the loom makes nothing with pattern ${action.patternId}`)
                    : { kind: 'loom', pattern, crafts: action.repetitions ?? 1 };
            }

            // Which of several results was picked, which nothing here makes more than one of; the
            // client restating what it expects, after the fact; and a block mined with a tool,
            // whose break is handled where the block is. None moves anything.
            case ItemStackRequestActionType.CRAFTING_CREATE_SPECIFIC_RESULT:
            case ItemStackRequestActionType.CRAFTING_RESULTS_DEPRECATED:
            case ItemStackRequestActionType.MINE_BLOCK:
                return null;

            case ItemStackRequestActionType.BEACON_PAYMENT: {
                // The beacon's screen confirming a choice of effects, by Bedrock's effect ids.
                const primary = beaconEffectOfId(action.primaryEffect ?? 0);
                const secondary = beaconEffectOfId(action.secondaryEffect ?? 0);
                return primary === undefined || secondary === undefined
                    ? refuse(`no status effect has id ${action.primaryEffect} or ${action.secondaryEffect}`)
                    : { kind: 'beacon', primary, secondary };
            }

            default:
                // Lab tables and the rest - read so the packet stays aligned, refused
                // because acting on half of one would be worse than not acting.
                return refuse(`action type ${action.type} is not acted on`);
        }
    }

    /**
     * The craft a recipe action names: the Java recipes behind the entry of `CraftingDataPacket`
     * it names by net id, and the result that entry showed.
     */
    private craftOf(action: RequestAction, { services, log, itemData }: DecodeServices): StackStep {
        const recipeNetId = action.recipeNetId;
        if (!Number.isSafeInteger(recipeNetId) || recipeNetId === undefined || recipeNetId < 1) {
            return refuse(`invalid recipe net id ${recipeNetId}`);
        }
        const crafts = action.repetitions ?? 1;
        if (!Number.isSafeInteger(crafts) || crafts < 1) return refuse(`invalid craft count ${crafts}`);

        // The content recipe ids are the ids sent in CraftingDataPacket, so the recipe is looked up
        // in the Java recipe book behind that payload, and the handler checks it against the grid.
        const payloads = joinContentPayloads(services.content, log, { itemData });
        if (payloads === undefined || craftingRecipeCount(payloads.crafting) === 0) {
            return refuse('no recipes were advertised to craft from');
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
        if (advertised === undefined) return refuse(`no advertised recipe with net id ${recipeNetId}`);

        const output = advertisedOutputOf(advertised);
        return {
            kind: 'craft',
            recipes: payloads.recipesByNetId.get(recipeNetId) ?? [],
            result: output === undefined ? null : shownResultOf(output),
            crafts,
            auto: action.type === ItemStackRequestActionType.CRAFTING_RECIPE_AUTO
        };
    }
}
