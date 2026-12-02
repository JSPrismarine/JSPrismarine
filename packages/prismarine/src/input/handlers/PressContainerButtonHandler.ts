import { Gametype, WindowTypes } from '@jsprismarine/minecraft';

import {
    ENCHANTING_SLOTS,
    enchantmentSeedOf,
    refreshEnchantOptions,
    takeEnchantingRow
} from '../../enchantment/enchantingTable';
import { ENCHANTING_ITEM_SLOT, ENCHANTING_LAPIS_SLOT, LAPIS, tableSlotsOf } from '../../inventory/enchantingWindow';
import { pickLoomPattern } from '../../crafting/loom';
import { loomSlotsOf } from '../../inventory/loomWindow';
import { stonecutterSlotsOf } from '../../inventory/stonecutterWindow';
import { pickStonecutterRecipe, STONECUTTER_DATA_RECIPE } from '../../inventory/workstationTakes';
import type { InputContext } from '../../player/context/HandlerContext';
import type { OpenBlockContainer } from '../../player/PlayerSession';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player pressed a button of an open screen.
 *
 * A stonecutter's buttons are the recipes its input is cut by, by their place in the list.
 * Pressing one picks it, as vanilla's menu does, and the stonecutter's result and its pick are
 * shown back. An enchanting table's buttons are its three rows. Pressing one enchants the item in the table
 * as vanilla's menu does: the row has to hold something, the player has to have one lapis for the
 * top row, two for the middle and three for the bottom, and the row's cost in levels, unless it
 * has infinite materials, which also keeps its lapis. The rows are then drawn again from the seed
 * the enchanting rerolled, and the table's slots shown back. A press on any other screen, or on a
 * window that is not the open one, does nothing. Known gap: the table's sound does not play for a
 * Java client ([#3972](https://github.com/JSPrismarine/JSPrismarine/issues/3972)).
 *
 * A loom's buttons are the patterns it offers, by their place among them. Pressing one picks it,
 * and the loom's result is shown with it.
 * @javaSee EnchantmentMenu.clickMenuButton
 * @javaSee LoomMenu.clickMenuButton
 * @javaSee StonecutterMenu.clickMenuButton
 */
export default class PressContainerButtonHandler implements IntentHandler<'pressContainerButton'> {
    public static readonly Kind = 'pressContainerButton';

    /** Carries the press out on the open screen it names. */
    public handle({ window, button }: Intent<'pressContainerButton'>, context: InputContext): undefined {
        const open = context.session.getOpenBlockContainer();
        if (open?.windowId !== window) return;
        if (open.screen === WindowTypes.ENCHANTMENT) this.enchant(open, button, context);
        else if (open.screen === WindowTypes.LOOM && pickLoomPattern(open, button)) {
            context.step.output(context.session.presenter.showContainerSlots(open, loomSlotsOf(open)));
        } else if (open.screen === WindowTypes.STONECUTTER) this.pickStonecutterRecipe(open, button, context);
    }

    /** Picks a stonecutter recipe, then shows the stonecutter's slots and its pick. */
    private pickStonecutterRecipe(open: OpenBlockContainer, button: number, { session, step, services }: InputContext) {
        if (!pickStonecutterRecipe(open, services.content, button)) return;
        step.output(session.presenter.showContainerSlots(open, stonecutterSlotsOf(open, services.content)));
        step.output(session.presenter.showContainerData(open, new Map([[STONECUTTER_DATA_RECIPE, button]])));
    }

    /** Takes the enchanting table's row, then shows the table's slots and its new rows. */
    private enchant(open: OpenBlockContainer, button: number, context: InputContext) {
        const { session, step, services, log } = context;
        if (!Number.isInteger(button) || button < 0 || button >= ENCHANTING_SLOTS) {
            log.verbose(`Dropped a press of button ${button} of an enchanting table from ${session.identity.name}`);
            return;
        }

        const player = session.getPlayer();
        const infinite = player.gamemode === Gametype.CREATIVE;
        const stack = open.inputs[ENCHANTING_ITEM_SLOT] ?? null;
        const lapis = open.inputs[ENCHANTING_LAPIS_SLOT] ?? null;
        const paid = lapis !== null && lapis.getName() === LAPIS && lapis.getAmount() >= button + 1;
        if (stack === null || (!paid && !infinite)) return;

        const result = takeEnchantingRow(
            services.content.enchantments,
            session,
            stack,
            enchantmentSeedOf(session.keyed()),
            open.bookshelfPower,
            button,
            infinite
        );
        if (result === undefined) return;

        open.inputs[ENCHANTING_ITEM_SLOT] = result.stack;
        if (!infinite && lapis !== null) {
            const left = lapis.getAmount() - (button + 1);
            open.inputs[ENCHANTING_LAPIS_SLOT] = left > 0 ? lapis.withCount(left) : null;
        }
        step.output(session.presenter.showContainerSlots(open, tableSlotsOf(open)));
        step.output(refreshEnchantOptions(session, open, services.content.enchantments, session.getWorld()));
    }
}
