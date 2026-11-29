/**
 * What a villager's trade screen does with an item stack request.
 *
 * The screen has two payment slots and a result. The player moves the payment in, one request per
 * move, and then asks to make an offer: a `CRAFTING_RECIPE` whose number is the offer's `netId`
 * from the `UpdateTradePacket`. This checks that the payment in the slots covers the price the
 * offer has now, builds the result, and says what the request has to spend. The trader's own
 * state - the offer's uses, its demand, the experience and the level - moves only in
 * {@link TradeSelection.commit}, which the handler runs once the whole request has passed, so a
 * request refused halfway leaves the villager exactly as it was.
 */
import type { ServerContent } from '../../../content/ServerContent';
import { takeMerchantOffer } from '../../../inventory/merchantTrade';
import type { MerchantTake, Trader } from '../../../inventory/merchantTrade';
import { tradeIndexOf } from '../tradeOffers';
import type { OpenBlockContainer } from '../../../player/PlayerSession';

/** An offer the player asked for, ready to be spent on and taken. */
export type TradeSelection = MerchantTake;

/** The player as a trade reads it: the components that hold the experience an offer pays. */
export type { Trader };

/**
 * Picks the offer a request names and checks the payment against its price.
 *
 * @param player - The trading player, who is paid the offer's experience.
 * @param open - The open trade screen, with the payment in `inputs`.
 * @param netId - The `recipeNetId` of the action, which is the offer's `netId`.
 * @param content - The server's content, which the offered stack is built from.
 * @returns The selection, or undefined when the offer does not exist, is sold out, or the
 * payment does not cover its price now.
 */
export const selectTrade = (
    player: Trader,
    open: OpenBlockContainer,
    netId: number,
    content: ServerContent
): TradeSelection | undefined => {
    const count = open.trade?.source.offers(open.trade.context()).length ?? 0;
    const index = tradeIndexOf(netId, count);
    return index === undefined ? undefined : takeMerchantOffer(player, open, index, content);
};
