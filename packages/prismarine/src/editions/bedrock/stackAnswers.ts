/**
 * The `ItemStackResponse` a Bedrock client is answered its `ItemStackRequest` with, built from how
 * each request went (`inventory/stackRequest.ts`).
 */
import type {
    ItemStackResponse,
    ItemStackResponseContainerInfo,
    ItemStackResponseSlotInfo
} from '@jsprismarine/protocol/bedrock/packet/ItemStackResponsePacket';
import ItemStackResponsePacket, {
    ItemStackResponseResult
} from '@jsprismarine/protocol/bedrock/packet/ItemStackResponsePacket';

import type HumanInventory from '../../inventory/HumanInventory';
import type { StackAnswer, StackRefusal } from '../../inventory/stackRequest';
import type { Item } from '../../item/Item';
import type { StackAnswers } from '../../player/presenter/SessionPresenter';

/**
 * The result a refusal is answered with, as the pinned servers answer the same refusal.
 * @bdsSee beacon-payment
 * @bdsSee furnace-fuel-slot
 */
const REFUSALS: Readonly<Record<StackRefusal, ItemStackResponseResult>> = {
    unpaid: ItemStackResponseResult.ITEM_NOT_CONSUMED,
    notAllowed: ItemStackResponseResult.ACTION_REQUEST_NOT_ALLOWED,
    cannotPlace: ItemStackResponseResult.CANNOT_PLACE_ITEM
};

/** The player's inventory as an answer reads it: what hands out the stack network ids. */
type StackIds = Pick<HumanInventory, 'assignStackNetworkId'>;

/**
 * One slot as the answer gives it: how many, and the stack's network id, or 0 for none.
 *
 * The id is the player's own. A stack that has one keeps it, and a new stack is given one the
 * first time an answer names it. A block's slots are read back out of its block entity for every
 * request and the entity keeps no ids, so a stack in a chest is given a fresh one each time an
 * answer names it.
 */
const slotInfoOf = (slot: number, item: Item | null, ids: StackIds): ItemStackResponseSlotInfo => ({
    requestedSlot: slot,
    slot,
    count: item?.getAmount() ?? 0,
    itemStackId: item ? ids.assignStackNetworkId(item) : 0,
    customName: '',
    redactedCustomName: null,
    durabilityCorrection: 0
});

/**
 * One request's answer. A refusal is `ERROR`, or the result the pinned servers give the same
 * refusal, which the client takes as "put back what you had". A request done is `OK` with each
 * container it touched, in the order it touched them, named and numbered as the request named
 * them, and each container's slots in the order they were touched.
 *
 * An unpinned Bedrock Dedicated Server answers a move out of `HOTBAR` slot 2 about `HOTBAR` slot
 * 2, not about the combined inventory the slot also belongs to, which is why the answer repeats
 * the request's names rather than naming the store.
 */
export const stackResponseOf = (answer: StackAnswer, ids: StackIds): ItemStackResponse => {
    if (!answer.accepted) {
        const result = answer.refusal === undefined ? ItemStackResponseResult.ERROR : REFUSALS[answer.refusal];
        return { result, requestId: answer.id, containers: [] };
    }

    const containers = new Map<number, ItemStackResponseContainerInfo>();
    for (const { label, item } of answer.slots) {
        const info = containers.get(label.container) ?? {
            container: { containerId: label.container, dynamicId: null },
            slots: []
        };
        info.slots.push(slotInfoOf(label.slot, item, ids));
        containers.set(label.container, info);
    }
    return { result: ItemStackResponseResult.OK, requestId: answer.id, containers: [...containers.values()] };
};

/**
 * The answers to one `ItemStackRequest` packet, sent as one `ItemStackResponse`.
 *
 * Each answer is built as it is added, so the stack network ids it hands out are the ids of the
 * stacks as that request left them: a later request of the same packet that splits a stack keeps
 * the id the earlier answer gave it.
 * @param ids - The player's inventory, which hands out the ids.
 * @param send - Sends the packet to the client.
 */
export const bedrockStackAnswers = (
    ids: StackIds,
    send: (packet: ItemStackResponsePacket) => Promise<void>
): StackAnswers => {
    const responses: ItemStackResponse[] = [];
    return {
        add: (answer) => void responses.push(stackResponseOf(answer, ids)),
        show: async () => {
            const packet = new ItemStackResponsePacket();
            packet.responses = responses;
            await send(packet);
        }
    };
};
