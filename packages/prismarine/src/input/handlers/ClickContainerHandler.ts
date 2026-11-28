import { Gametype } from '@jsprismarine/minecraft';

import { clickWindow } from '../../inventory/containerClicks';
import { openContainerContents } from '../../inventory/containerStore';
import { inventoryWindow } from '../../inventory/inventoryWindow';
import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/** The window a client numbers its own inventory screen by. */
const INVENTORY_WINDOW = 0;

/**
 * The player clicked a slot of a window.
 *
 * A click in the player's own inventory moves its stacks as vanilla's inventory menu does
 * (`containerClicks`), and throws what it throws into the world. A click in a block's window moves
 * nothing yet ([#3769](https://github.com/JSPrismarine/JSPrismarine/issues/3769)), and nor does a
 * spectator's, as vanilla's does not.
 *
 * Whatever the click did, the window is shown back as the server holds it, cursor included: the
 * client moved the stacks on its own screen as it clicked, and a move the server did not make has
 * to go back.
 * @javaSee ServerGamePacketListenerImpl.handleContainerClick
 */
export default class ClickContainerHandler implements IntentHandler<'clickContainer'> {
    public static readonly Kind = 'clickContainer';

    /** Carries the click out in the player's own inventory, then shows the window back. */
    public handle(
        { window, slot, button, input }: Intent<'clickContainer'>,
        { session, step }: InputContext
    ): undefined {
        const player = session.getPlayer();
        const inventory = player.getInventory();
        if (window === INVENTORY_WINDOW && player.gamemode !== Gametype.SPECTATOR) {
            const { thrown } = clickWindow(
                inventoryWindow(inventory),
                { slot, button, input },
                player.gamemode === Gametype.CREATIVE
            );
            if (thrown.length > 0)
                step.output(session.getWorld().dropFromPlayer(player, [...thrown], session.runtimeId));
        }

        step.output(session.sendInventory());
        step.output(session.sendOwnSlot('cursor', 0));
        const open = session.getOpenBlockContainer();
        if (window !== INVENTORY_WINDOW && open?.windowId === window) {
            const at = {
                x: Math.floor(open.position.getX()),
                y: Math.floor(open.position.getY()),
                z: Math.floor(open.position.getZ())
            };
            const contents = openContainerContents(session, at, open.identifier);
            step.output(
                session.presenter.showContainerSlots(
                    open,
                    contents.map((item, at) => ({ slot: at, item }))
                )
            );
        }
    }
}
