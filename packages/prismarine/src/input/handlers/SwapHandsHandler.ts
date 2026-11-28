import { Gametype } from '@jsprismarine/minecraft';

import { endItemUse } from '../../item/itemUse';
import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player pressed the swap hands key.
 *
 * The stack in its hand and the one in its off hand trade places, and a use of either one in
 * progress ends, as vanilla's does. A spectator holds nothing, so its key does nothing.
 * @javaSee ServerGamePacketListenerImpl.handlePlayerAction
 */
export default class SwapHandsHandler implements IntentHandler<'swapHands'> {
    public static readonly Kind = 'swapHands';

    /** Swaps the two stacks, tells the client what both slots hold now, and ends any use. */
    public handle(_intent: Intent<'swapHands'>, { session, step }: InputContext): undefined {
        const player = session.getPlayer();
        if (player.gamemode === Gametype.SPECTATOR) return;

        const inventory = player.getInventory();
        const slot = inventory.getHandSlot();
        const hand = inventory.container('inventory');
        const offhand = inventory.container('offhand');
        const held = hand.get(slot);
        hand.set(slot, offhand.get(0));
        offhand.set(0, held);
        step.output(session.sendOwnSlot('inventory', slot));
        step.output(session.sendOwnSlot('offhand', 0));

        session.inputs().cancelPlayerMeal(player);
        player.takeItemUseTicks(step.tick);
        endItemUse(session, 'stop', step.tick);
    }
}
