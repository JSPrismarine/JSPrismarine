import { Gametype } from '@jsprismarine/minecraft';

import { BUNDLE_CONTENTS, templateOf } from '../../item/bundleContents';
import type { Item } from '../../item/Item';
import { itemFromContent } from '../../item/itemFromContent';
import { maxStackSizeOf } from '../../item/Item';
import type { InputContext } from '../../player/context/HandlerContext';
import type { ShownStack } from '../../player/presenter/SessionPresenter';
import type { ServerContent } from '../../content/ServerContent';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * A stack with what the client's stack changes from its item: its name, lore, enchantments, spent
 * durability, at most all of it, its other components and, for a container item or a bundle,
 * what it holds.
 */
const stackWith = (stack: Item, shown: ShownStack, content: ServerContent | undefined): Item => {
    const { customName, lore, enchantments, damage, components, contents, bundle } = shown;
    let shaped = stack;
    if (contents !== undefined) shaped = shaped.withContents(contents.map((slot) => stackOf(slot, content)));
    if (customName !== undefined || (lore !== undefined && lore.length > 0))
        shaped = shaped.withDisplay(customName, lore);
    if (enchantments !== undefined && enchantments.size > 0) shaped = shaped.withEnchantments(enchantments);
    const max = shaped.getMaxDurability();
    if (damage !== undefined && max > 0) shaped = shaped.withDurability(max - Math.min(Math.max(0, damage), max));
    if (components !== undefined) shaped = shaped.withComponents(components);
    if (bundle !== undefined) {
        const held = bundle.flatMap((entry) => stackOf(entry, content) ?? []);
        shaped = shaped.withComponents({ [BUNDLE_CONTENTS]: held.map(templateOf) });
    }
    return shaped;
};

/**
 * The stack a client's stack is, its count clamped to the item's stack size, or null for an
 * empty slot or an item the server does not know.
 */
const stackOf = (shown: ShownStack | null, content: ServerContent | undefined): Item | null => {
    const stack = shown === null ? null : itemFromContent(shown.name, content);
    if (shown === null || stack === null) return null;
    const count = Math.min(Math.max(1, shown.count), maxStackSizeOf(shown.name, content));
    return stackWith(stack.withCount(count), shown, content);
};

/**
 * A creative player set a slot of its own inventory.
 *
 * A creative client takes what it likes from the creative inventory and says only where it put
 * it, so the server believes it from a creative player alone. Anyone else is told what the slot
 * really holds, which puts back what their client already showed.
 */
export default class SetCreativeSlotHandler implements IntentHandler<'setCreativeSlot'> {
    public static readonly Kind = 'setCreativeSlot';

    /** Writes the slot, clamping the count to the item's stack size, or puts the client's slot back. */
    public handle(
        { container, slot, item }: Intent<'setCreativeSlot'>,
        { session, log, services, step }: InputContext
    ): undefined {
        const target = session.getPlayer().getInventory().container(container);
        if (!target.has(slot)) return;

        const stack = stackOf(item, services.content);
        if (session.getPlayer().gamemode !== Gametype.CREATIVE || (item !== null && stack === null)) {
            log.verbose(
                `Refused a creative slot from ${session.identity.name}: not creative, or no item ${item?.name}`
            );
            step.output(session.sendOwnSlot(container, slot));
            return;
        }

        target.set(slot, stack);
    }
}
