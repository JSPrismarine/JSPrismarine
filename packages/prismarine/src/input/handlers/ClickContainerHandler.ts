import { Gametype } from '@jsprismarine/minecraft';

import { clickWindow } from '../../inventory/containerClicks';
import type { ClickWindow, ContainerClick } from '../../inventory/containerClicks';
import { openContainerContents, openContainerSlots } from '../../inventory/containerStore';
import type { OpenContainerSlots } from '../../inventory/containerStore';
import { furnaceWindow } from '../../inventory/furnaceWindow';
import { otherViewersOf, windowBlockOf } from '../../inventory/containerViewers';
import { inventoryWindow } from '../../inventory/inventoryWindow';
import { isStorageScreen, storageWindow } from '../../inventory/storageWindow';
import type { StorageSlot } from '../../inventory/storageWindow';
import { FURNACE_RESULT_SLOT, isCookingStation, stationCooks } from '../../world/cooking';
import type { Item } from '../../item/Item';
import type { InputContext } from '../../player/context/HandlerContext';
import type PlayerSession from '../../player/PlayerSession';
import type { OpenBlockContainer } from '../../player/PlayerSession';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/** The window a client numbers its own inventory screen by. */
const INVENTORY_WINDOW = 0;

/**
 * The player clicked a slot of a window.
 *
 * A click in the player's own inventory, a storage block's screen or a cooking station's moves
 * stacks as vanilla's menus do (`containerClicks`), and throws what it throws into the world. A
 * move in a block's slots reaches every other player with the block open. A click in any other screen moves nothing
 * yet ([#3769](https://github.com/JSPrismarine/JSPrismarine/issues/3769)), and nor does a
 * spectator's, as vanilla's does not.
 *
 * Whatever the click did, the window is shown back as the server holds it, cursor included: the
 * client moved the stacks on its own screen as it clicked, and a move the server did not make has
 * to go back.
 * @javaSee ServerGamePacketListenerImpl.handleContainerClick
 */
export default class ClickContainerHandler implements IntentHandler<'clickContainer'> {
    public static readonly Kind = 'clickContainer';

    /** Carries the click out, then shows the window back. */
    public handle(
        { window, slot, button, input }: Intent<'clickContainer'>,
        { session, step }: InputContext
    ): undefined {
        const player = session.getPlayer();
        const open = session.getOpenBlockContainer();
        const blockWindow = window !== INVENTORY_WINDOW && open?.windowId === window ? open : undefined;
        if (player.gamemode !== Gametype.SPECTATOR) {
            const click = { slot, button, input };
            const creative = player.gamemode === Gametype.CREATIVE;
            const thrown =
                window === INVENTORY_WINDOW
                    ? clickWindow(inventoryWindow(player.getInventory()), click, creative).thrown
                    : blockWindow === undefined
                      ? []
                      : this.clickBlock(session, blockWindow, click, creative, step);
            if (thrown.length > 0)
                step.output(session.getWorld().dropFromPlayer(player, [...thrown], session.runtimeId));
        }

        step.output(session.sendInventory());
        step.output(session.sendOwnSlot('cursor', 0));
        if (blockWindow !== undefined) {
            const contents = openContainerContents(session, windowBlockOf(blockWindow), blockWindow.identifier);
            step.output(
                session.presenter.showContainerSlots(
                    blockWindow,
                    contents.map((item, at) => ({ slot: at, item }))
                )
            );
        }
    }

    /**
     * The window a block's screen is laid out as, for a storage block or a cooking station, or
     * undefined for a screen whose clicks are not applied yet.
     */
    private blockWindowOf(
        session: PlayerSession,
        open: OpenBlockContainer,
        block: OpenContainerSlots
    ): ClickWindow<StorageSlot> | undefined {
        const inventory = session.getPlayer().getInventory();
        if (isStorageScreen(open.screen)) return storageWindow(open.identifier, block, inventory);
        if (!isCookingStation(open.identifier)) return undefined;
        const content = session.getServer().getContent();
        return furnaceWindow(block, inventory, {
            cooks: (item) =>
                content !== undefined &&
                stationCooks(content, open.identifier, { identifier: item.getName(), meta: item.meta }),
            burns: (item) => item.getBurnTime() > 0
        });
    }

    /**
     * Carries a click out in a block's screen, keeps what it moved in the block and shows every
     * other player at the block the slots that changed. Taking from a cooking station's result
     * pays out the experience of everything it cooked since it last paid, as vanilla's result
     * slot does.
     * @returns What the click threw.
     * @javaSee FurnaceResultSlot.checkTakeAchievements
     */
    private clickBlock(
        session: PlayerSession,
        open: OpenBlockContainer,
        click: ContainerClick,
        creative: boolean,
        step: InputContext['step']
    ): readonly Item[] {
        const block = openContainerSlots(session, windowBlockOf(open), open.identifier);
        const window = block === undefined ? undefined : this.blockWindowOf(session, open, block);
        if (block === undefined || window === undefined) return [];
        const before = Array.from({ length: block.size }, (_, at) => block.get(at));
        const outcome = clickWindow(window, click, creative);
        if (!outcome.applied) {
            block.rollBack();
            return [];
        }
        block.commit();
        const changed = before.flatMap((held, at) => (block.get(at) === held ? [] : [at]));
        const tookResult =
            (before[FURNACE_RESULT_SLOT]?.getAmount() ?? 0) > (block.get(FURNACE_RESULT_SLOT)?.getAmount() ?? 0);
        if (isCookingStation(open.identifier) && tookResult) {
            const eyes = session.getPosition();
            session
                .getWorld()
                .payCookingExperience(windowBlockOf(open), { x: eyes.getX(), y: session.getFeetY(), z: eyes.getZ() });
        }
        if (changed.length > 0) {
            for (const other of otherViewersOf(session, open)) {
                step.output(
                    other.viewer.presenter.showContainerSlots(
                        other.window,
                        changed.map((at) => ({ slot: at, item: other.slots.get(at) }))
                    )
                );
            }
        }
        return outcome.thrown;
    }
}
