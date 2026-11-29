/**
 * A merchant's screen, as both editions trade through it: which offer the two payment slots pay
 * for, the stack an offer gives, and taking it. The player moves the payment in and takes the
 * result; the trader's own state moves only in {@link MerchantTake.commit}, which a caller runs
 * once the take has passed, so a take refused halfway leaves the trader exactly as it was.
 */
import type { LiveOffer, TradeResult, TradeStack } from '@jsprismarine/trading';

import type { ServerContent } from '../content/ServerContent';
import { addExperiencePoints } from '../entity/Experience';
import type { StorePlayer } from '../entity/storePlayer';
import { Item } from '../item/Item';
import { stackComponentsOf } from '../item/stackComponents';
import type { OpenBlockContainer } from '../player/PlayerSession';

/** An offer the payment covers, ready to be spent on and taken. */
export interface MerchantTake {
    /** The finished stack the result slot gives. */
    readonly stack: Item;
    /** How much each payment slot has to give up, by slot. */
    readonly owed: Map<number, number>;
    /** Moves the trader's state and pays the player's experience; run once the take has passed. */
    readonly commit: () => TradeResult;
}

/** The player as a trade reads it: the components that hold the experience an offer pays. */
export type Trader = Pick<StorePlayer, 'getComponents'>;

/** The component a Bedrock want names its data value by, which a stack keeps as its meta. */
const AUX_VALUE = 'minecraft:aux_value';

/**
 * Whether a payment stack is what an offer wants: the same item, the same aux value, and every
 * other component the want names with the same value, as Java's `ItemCost` tests a payment
 * against its exact components.
 * @javaSee ItemCost.test
 */
export const paysFor = (held: Item, want: TradeStack): boolean => {
    if (held.getName() !== want.item) return false;
    const aux = want.components.get(AUX_VALUE);
    if (typeof aux === 'number' && held.meta !== aux) return false;
    const components = held.asPredicateStack().components;
    for (const [name, value] of want.components) {
        if (name === AUX_VALUE) continue;
        if (JSON.stringify(components.get(name)) !== JSON.stringify(value)) return false;
    }
    return true;
};

/** Whether a payment slot covers an offer's want: what it wants, as many as it wants. */
const covers = (held: Item | null, want: TradeStack): boolean =>
    held !== null && paysFor(held, want) && held.getAmount() >= want.count;

/**
 * The stack one of an offer's stacks makes.
 * @param give - The offer's stack.
 * @param content - The server's content, which reads the item's durability, when there is one.
 */
export const tradeItemOf = (give: TradeStack, content?: ServerContent): Item => {
    const aux = give.components.get('minecraft:aux_value');
    const enchantments = give.components.get('minecraft:enchantments');
    const mapId = give.components.get('minecraft:map_id');
    return new Item({
        name: give.item,
        count: give.count,
        content,
        ...(typeof aux === 'number' ? { meta: aux } : {}),
        ...(typeof mapId === 'number' && Number.isSafeInteger(mapId) ? { mapId } : {}),
        ...(typeof enchantments === 'object' && enchantments !== null
            ? { enchantments: enchantments as Record<string, number> } // keys are Java enchantment ids by the function's contract
            : {}),
        components: stackComponentsOf(give.components)
    });
};

/**
 * Whether two payment slots pay for an offer in that order: the first covers its first want, and
 * the second covers its second, or is empty when it wants one thing.
 * @javaSource MerchantOffer.satisfiedBy
 */
const satisfiedBy = (live: LiveOffer, first: Item | null, second: Item | null): boolean => {
    const [wantA, wantB] = live.wants;
    if (wantA === undefined || !covers(first, wantA)) return false;
    return wantB === undefined ? second === null : covers(second, wantB);
};

/**
 * The offer a merchant's two payment slots pay for, by its place in the offers, or undefined when
 * they pay for none still in stock. With an offer picked, only that one is tried; otherwise the
 * first the payment covers is. An empty first slot moves the second up in its place.
 * @param offers - The trader's offers, at the prices the player pays now.
 * @param inputs - The two payment slots.
 * @param picked - The offer the player picked, by its place, when it picked one past the first.
 * @javaSource MerchantOffers.getRecipeFor
 * @javaSee MerchantContainer.updateSellItem
 */
export const merchantOfferFor = (
    offers: readonly LiveOffer[],
    inputs: readonly (Item | null)[],
    picked: number | undefined
): number | undefined => {
    const [slotA = null, slotB = null] = inputs;
    const [first, second] = slotA === null ? [slotB, null] : [slotA, slotB];
    if (first === null) return undefined;
    const pays = (index: number): boolean => {
        const live = offers[index];
        return live !== undefined && live.available && satisfiedBy(live, first, second);
    };
    if (picked !== undefined && picked > 0 && picked < offers.length) return pays(picked) ? picked : undefined;
    const index = offers.findIndex((_, at) => pays(at));
    return index === -1 ? undefined : index;
};

/**
 * What each payment slot gives up for an offer's wants, or undefined when the slots do not pay
 * for it. Each want takes a slot of its own, in either order, as vanilla's result slot tries the
 * two slots both ways round, so two wants of one item take whichever slot covers each.
 * @param wants - The offer's wants, at the price paid now.
 * @param inputs - The payment slots.
 * @javaSee MerchantResultSlot.onTake
 */
const paymentFor = (
    wants: readonly TradeStack[],
    inputs: readonly (Item | null)[]
): Map<number, number> | undefined => {
    const assign = (from: number, taken: ReadonlyMap<number, number>): Map<number, number> | undefined => {
        const want = wants[from];
        if (want === undefined) return new Map(taken);
        for (let slot = 0; slot < inputs.length; slot++) {
            if (taken.has(slot) || !covers(inputs[slot] ?? null, want)) continue;
            const found = assign(from + 1, new Map([...taken, [slot, want.count]]));
            if (found !== undefined) return found;
        }
        return undefined;
    };
    return assign(0, new Map());
};

/**
 * Takes one offer of an open trade screen: checks that the payment in the slots covers its price
 * now, in either order, builds the stack it gives, and says what each slot gives up.
 *
 * @param player - The trading player, who is paid the offer's experience.
 * @param open - The open trade screen, with the payment in `inputs`.
 * @param index - The offer, by its place in the offers.
 * @param content - The server's content, which the given stack is built from, when there is one.
 * @returns The take, or undefined when the offer does not exist, is sold out, or the payment does
 *   not cover its price now.
 * @javaSee MerchantResultSlot.onTake
 */
export const takeMerchantOffer = (
    player: Trader,
    open: OpenBlockContainer,
    index: number,
    content?: ServerContent
): MerchantTake | undefined => {
    const trade = open.trade;
    if (trade === undefined) return undefined;

    const context = trade.context();
    const live = trade.source.offers(context)[index];
    if (live === undefined || !live.available) return undefined;

    const owed = paymentFor(live.wants, open.inputs);
    if (owed === undefined) return undefined;

    const [give] = live.offer.gives;
    if (give === undefined) return undefined;

    return {
        stack: tradeItemOf(give, content),
        owed,
        commit: () => {
            const result = trade.source.trade(index, context);
            if (result.traded && result.playerExperience > 0) {
                addExperiencePoints(player.getComponents().experience(), result.playerExperience);
            }
            trade.traded?.(result);
            return result;
        }
    };
};

/**
 * The trade screen's three slots, by the window slot a client shows each in: the two payments and
 * the stack the offer they pay for gives, or an empty result when they pay for none.
 * @param open - The open trade screen.
 * @param content - The server's content, which the result is built from.
 * @javaSee MerchantContainer.updateSellItem
 */
export const merchantSlotsOf = (
    open: OpenBlockContainer,
    content: ServerContent
): { readonly slot: number; readonly item: Item | null }[] => {
    const trade = open.trade;
    const payment = [open.inputs[0] ?? null, open.inputs[1] ?? null];
    const offers = trade === undefined ? [] : trade.source.offers(trade.context());
    const index = merchantOfferFor(offers, payment, open.pickedOffer);
    const give = index === undefined ? undefined : offers[index]?.offer.gives[0];
    return [
        { slot: 0, item: payment[0] ?? null },
        { slot: 1, item: payment[1] ?? null },
        { slot: 2, item: give === undefined ? null : tradeItemOf(give, content) }
    ];
};
