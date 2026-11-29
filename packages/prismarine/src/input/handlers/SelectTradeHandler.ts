import { WindowTypes } from '@jsprismarine/minecraft';

import { placeInRange } from '../../inventory/containerClicks';
import type { WindowGrid } from '../../inventory/inventoryWindow';
import { merchantSlotsOf, paysFor } from '../../inventory/merchantTrade';
import { MERCHANT_OWN_SLOTS, MERCHANT_OWN_SLOTS_FROM_END, merchantWindow } from '../../inventory/merchantWindow';
import { sameItem } from '../../inventory/stackMoves';
import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player picked an offer on an open trade screen.
 *
 * The pick is kept on the window, so the result shows only that offer. Then the payment moves as
 * vanilla's menu moves it: whatever is in the two payment slots goes back into the player's slots,
 * and once both are empty each fills from the player's slots, in order, with what the offer asks
 * for, up to a full stack. A slot whose stack does not fit back stays, and so does the rest of
 * the move. A pick with no trade screen open, or of no offer it has, is dropped.
 * @javaSource MerchantMenu.tryMoveItems
 * @javaSee ServerGamePacketListenerImpl.handleSelectTrade
 */
export default class SelectTradeHandler implements IntentHandler<'selectTrade'> {
    public static readonly Kind = 'selectTrade';

    /** Keeps the pick, moves the payment for it and shows the screen's slots back. */
    public handle({ index }: Intent<'selectTrade'>, { session, step, services }: InputContext): undefined {
        const open = session.getOpenBlockContainer();
        const trade = open?.trade;
        if (open === undefined || trade === undefined || open.screen !== WindowTypes.TRADE) return;
        open.pickedOffer = index;
        const offers = trade.source.offers(trade.context());
        const live = offers[index];

        const payment: WindowGrid = {
            get: (at) => open.inputs[at] ?? null,
            set: (at, item) => {
                open.inputs[at] = item;
            }
        };
        const window = merchantWindow(session.getPlayer().getInventory(), payment);
        const show = () =>
            step.output(session.presenter.showContainerSlots(open, merchantSlotsOf(open, services.content)));
        if (live === undefined || !Number.isInteger(index) || index < 0) {
            show();
            return;
        }

        for (const at of [0, 1]) {
            const held = payment.get(at);
            if (held === null) continue;
            const left = placeInRange(window, held, MERCHANT_OWN_SLOTS_FROM_END);
            payment.set(at, left > 0 ? held.withCount(left) : null);
            if (left > 0) {
                show();
                return;
            }
        }

        live.wants.forEach((want, at) => {
            const { start, end } = MERCHANT_OWN_SLOTS;
            for (let index = start; index < end; index++) {
                const from = window.slots[index];
                const held = from === undefined ? null : window.read(from);
                if (from === undefined || held === null || !paysFor(held, want)) continue;
                const filled = payment.get(at);
                if (filled !== null && !sameItem(filled, held)) continue;
                const have = filled?.getAmount() ?? 0;
                const moved = Math.min(held.getMaxAmount() - have, held.getAmount());
                payment.set(at, held.withCount(have + moved));
                window.write(from, moved < held.getAmount() ? held.withCount(held.getAmount() - moved) : null);
                if (have + moved >= held.getMaxAmount()) break;
            }
        });
        show();
        step.output(session.sendInventory());
    }
}
