/**
 * An enchanting table's rows as `PlayerEnchantOptionsPacket` carries them, which is how a Bedrock
 * client is shown them.
 */
import type {
    EnchantmentInstance,
    ItemEnchantOption
} from '@jsprismarine/protocol/bedrock/packet/PlayerEnchantOptionsPacket';

import { bedrockEnchantType } from '../../../enchantment/bedrockIds';
import type { ShownEnchantOffer } from '../../../player/presenter/SessionPresenter';

/**
 * The slot groups Bedrock calls equipment-activated: the ones that do their
 * work while the item is worn rather than held.
 */
const WORN_GROUPS: ReadonlySet<string> = new Set(['armor', 'head', 'chest', 'legs', 'feet', 'body', 'saddle']);

/** The groups that work while the item is in a hand. */
const HELD_GROUPS: ReadonlySet<string> = new Set(['mainhand', 'offhand', 'hand']);

/** Where an offer's enchantments go in the three lists the packet carries. */
const splitBySlot = (picks: ShownEnchantOffer['picks']) => {
    const equipActivatedEnchants: EnchantmentInstance[] = [];
    const heldActivatedEnchants: EnchantmentInstance[] = [];
    const selfActivatedEnchants: EnchantmentInstance[] = [];

    for (const pick of picks) {
        const enchantType = bedrockEnchantType(pick.enchantment);
        // Nothing to send for an enchantment the client's registry does not
        // list. The draw still happened and taking the row still applies it;
        // the client simply cannot draw that line of the tooltip.
        if (enchantType === undefined) continue;

        const instance = { enchantType, enchantLevel: pick.level };
        if (pick.slots.some((slot) => WORN_GROUPS.has(slot))) equipActivatedEnchants.push(instance);
        else if (pick.slots.some((slot) => HELD_GROUPS.has(slot))) heldActivatedEnchants.push(instance);
        else selfActivatedEnchants.push(instance);
    }

    return { equipActivatedEnchants, heldActivatedEnchants, selfActivatedEnchants };
};

/**
 * The rows as `PlayerEnchantOptionsPacket` carries them.
 *
 * The net ids count from one within this set, which is what the client sends
 * back to pick a row, and `takeEnchantOption` reads one back out.
 */
export const enchantOptionsOf = (offers: readonly ShownEnchantOffer[]): ItemEnchantOption[] =>
    offers.flatMap((offer, slot) =>
        offer.cost <= 0
            ? []
            : [
                  {
                      cost: offer.cost,
                      enchants: { slot, ...splitBySlot(offer.picks) },
                      // Shown in the Standard Galactic Alphabet, so it is
                      // decoration rather than information; vanilla draws it
                      // from a list of made-up words.
                      enchantName: '',
                      enchantNetId: slot + 1
                  }
              ]
    );
