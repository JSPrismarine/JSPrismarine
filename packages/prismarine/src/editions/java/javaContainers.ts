/**
 * A Java client's container clicks, until the server applies them.
 *
 * A Java client moves a stack on its own screen as soon as it is clicked, and tells the server
 * the click and the slots it changed. The server does not apply a click yet, which waits for a
 * model of a stack move that Bedrock's `ItemStackRequest` and Java's `Click Container` both
 * decode into ([#3769](https://github.com/JSPrismarine/JSPrismarine/issues/3769)). So every click
 * is answered with the window as the server holds it, and the client puts the stack back, as
 * vanilla answers a click it refuses. Without the answer the client kept showing a move the
 * server never made.
 * @javaSee AbstractContainerMenu.sendAllDataToRemote
 */
import type PlayerSession from '../../player/PlayerSession';
import { openContainerContents } from '../../inventory/containerStore';
import { shownInventoryOf, shownStackOf } from '../../player/presenter/shownInventory';
import { JavaPresenter } from './JavaPresenter';

/** The window a Java client numbers its own inventory screen by. */
const INVENTORY_WINDOW = 0;

/**
 * Answers a click with the window it was on as the server holds it.
 * @param session - The player who clicked.
 * @param window - The window the click was on.
 */
export const refuseJavaContainerClick = (session: PlayerSession, window: number): Promise<void> => {
    if (window === INVENTORY_WINDOW) return session.sendInventory();

    const { presenter } = session;
    const open = session.getOpenBlockContainer();
    if (!(presenter instanceof JavaPresenter) || open?.windowId !== window) return Promise.resolve();
    const at = {
        x: Math.floor(open.position.getX()),
        y: Math.floor(open.position.getY()),
        z: Math.floor(open.position.getZ())
    };
    const inventory = session.getPlayer().getInventory();
    presenter.showScreen(
        window,
        openContainerContents(session, at, open.identifier).map(shownStackOf),
        shownInventoryOf(inventory),
        shownStackOf(inventory.container('cursor').get(0))
    );
    return Promise.resolve();
};
