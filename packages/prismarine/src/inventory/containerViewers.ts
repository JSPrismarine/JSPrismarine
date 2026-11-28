/**
 * The players who have one block's container open, whichever edition they play.
 *
 * A move one player makes in a chest has to reach every other player at the same chest: the
 * answer to a Bedrock request or a Java click only reaches the client that sent it.
 */
import type { ContentPosition } from '../content/world/adapter';
import type PlayerSession from '../player/PlayerSession';
import type { OpenBlockContainer } from '../player/PlayerSession';
import { containerAnchorOf, isPerPlayerContainer, openContainerSlots } from './containerStore';
import type { OpenContainerSlots } from './containerStore';

/** The block a window is open on, in whole numbers as the content packages take a position. */
export const windowBlockOf = ({ position }: Pick<OpenBlockContainer, 'position'>): ContentPosition => ({
    x: Math.floor(position.getX()),
    y: Math.floor(position.getY()),
    z: Math.floor(position.getZ())
});

/** Another player at the same container: the window they opened it under, and its slots as they read them. */
export interface OtherViewer {
    readonly viewer: PlayerSession;
    readonly window: OpenBlockContainer;
    readonly slots: OpenContainerSlots;
}

/**
 * Every other player with the container `open` names open.
 *
 * Nobody else is looking at an ender chest: two players at one are looking at two different
 * inventories, and the block holds neither. The block the slots belong to is compared rather
 * than the block clicked, because either half of a double chest opens the same 54 slots.
 * @param session - The player whose window it is.
 * @param open - Their window.
 */
export const otherViewersOf = (session: PlayerSession, open: OpenBlockContainer): OtherViewer[] => {
    if (isPerPlayerContainer(open.identifier)) return [];
    const changed = containerAnchorOf(session, windowBlockOf(open), open.identifier);
    const others: OtherViewer[] = [];
    for (const viewer of session.getWorld().getViewers()) {
        if (viewer.runtimeId === session.runtimeId) continue;
        const window = viewer.getOpenBlockContainer();
        if (window === undefined) continue;
        const at = windowBlockOf(window);
        const anchor = containerAnchorOf(viewer, at, window.identifier);
        if (anchor.x !== changed.x || anchor.y !== changed.y || anchor.z !== changed.z) continue;
        const slots = openContainerSlots(viewer, at, window.identifier);
        if (slots !== undefined) others.push({ viewer, window, slots });
    }
    return others;
};
