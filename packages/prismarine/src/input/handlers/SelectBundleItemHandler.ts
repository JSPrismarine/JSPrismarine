import { WindowTypes } from '@jsprismarine/minecraft';

import { anvilWindow } from '../../inventory/anvilWindow';
import { openContainerSlots } from '../../inventory/containerStore';
import { windowBlockOf } from '../../inventory/containerViewers';
import { enchantingWindow } from '../../inventory/enchantingWindow';
import { inventoryWindow } from '../../inventory/inventoryWindow';
import type { WindowGrid } from '../../inventory/inventoryWindow';
import { merchantWindow } from '../../inventory/merchantWindow';
import { blockWindowAccess, blockWindowSlots } from '../../inventory/storageWindow';
import { workbenchWindow } from '../../inventory/workbenchWindow';
import CraftingInput from '../../crafting/CraftingInput';
import { toggleSelectedBundleItem } from '../../item/bundleContents';
import type { Item } from '../../item/Item';
import type { InputContext } from '../../player/context/HandlerContext';
import type PlayerSession from '../../player/PlayerSession';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/** The slots of the inventory's own crafting grid: the first four of the player's crafting input. */
const INVENTORY_GRID_SLOTS = CraftingInput.SMALL * CraftingInput.SMALL;

/** A grid read for a pick, which writes nothing. */
const readOnly = (get: WindowGrid['get']): WindowGrid => ({ get, set: () => undefined });

/** The stack in one slot of a window, by the number the window gives the slot. */
const stackAt = <S>(window: { readonly slots: readonly S[]; read(slot: S): Item | null }, index: number) => {
    const slot = window.slots[index];
    return slot === undefined ? null : window.read(slot);
};

/**
 * The stack in a slot of the window the player has open, numbered as that window numbers its
 * slots, as `ClickContainerHandler` lays each screen out. A block's own slots are left out: they
 * are read afresh from the block's record each time, so a pick on a stack in one would not last.
 */
const stackInOpenWindow = (session: PlayerSession, index: number): Item | null => {
    const player = session.getPlayer();
    const inventory = player.getInventory();
    const crafting = player.getCraftingInput();
    const open = session.getOpenBlockContainer();
    if (open === undefined) {
        const grid = readOnly((slot) => (slot < INVENTORY_GRID_SLOTS ? crafting.get(slot) : null));
        return stackAt(inventoryWindow(inventory, undefined, grid), index);
    }
    const inputs = readOnly((slot) => open.inputs[slot] ?? null);
    switch (open.screen) {
        case WindowTypes.WORKBENCH:
            return stackAt(
                workbenchWindow(
                    inventory,
                    readOnly((slot) => crafting.get(slot))
                ),
                index
            );
        case WindowTypes.ENCHANTMENT:
            return stackAt(enchantingWindow(inventory, inputs), index);
        case WindowTypes.ANVIL:
            return stackAt(anvilWindow(inventory, inputs), index);
        case WindowTypes.TRADE:
            return stackAt(merchantWindow(inventory, inputs), index);
        default: {
            const block = openContainerSlots(session, windowBlockOf(open), open.identifier);
            if (block === undefined) return null;
            const slot = blockWindowSlots(block.size)[index];
            return slot === undefined || slot.container === 'block'
                ? null
                : blockWindowAccess(block, inventory).read(slot);
        }
    }
};

/**
 * The player picked a stack in a bundle's tooltip, which the next right click on the bundle takes
 * out of it.
 *
 * The pick goes onto the bundle's stack in place, as vanilla's does, and nothing is sent: the
 * client already shows it. A slot that holds no bundle, or a place the bundle's contents do not
 * reach, changes nothing but clearing the pick.
 * @javaSource AbstractContainerMenu.setSelectedBundleItemIndex
 */
export default class SelectBundleItemHandler implements IntentHandler<'selectBundleItem'> {
    public static readonly Kind = 'selectBundleItem';

    /** Puts the pick on the bundle in the slot. */
    public handle({ slot, index }: Intent<'selectBundleItem'>, { session }: InputContext): undefined {
        const bundle = stackInOpenWindow(session, slot);
        if (bundle !== null) toggleSelectedBundleItem(bundle, index);
    }
}
