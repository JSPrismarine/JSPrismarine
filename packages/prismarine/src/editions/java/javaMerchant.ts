/**
 * A trader's offers as a Java client is shown them: `Merchant Offers`' list, and the title of the
 * merchant screen.
 */
import type { JavaItemStack } from '@jsprismarine/protocol/java/packet/itemStack';
import type { LiveOffer, TradeStack } from '@jsprismarine/trading';

/** What an offer that wants nothing asks for, which no table writes but the packet cannot leave out. */
const STAND_IN: TradeStack = { item: 'minecraft:barrier', count: 1, components: new Map() };

/** One offer as `Merchant Offers` carries it. */
export interface JavaMerchantOffer {
    readonly costA: JavaItemStack;
    readonly result: JavaItemStack | null;
    readonly costB: JavaItemStack | null;
    readonly outOfStock: boolean;
    readonly uses: number;
    readonly maxUses: number;
    readonly xp: number;
    readonly specialPrice: number;
    readonly priceMultiplier: number;
    readonly demand: number;
}

/**
 * How many of its first want an offer asks for once demand raises it, as a Java client works it
 * out, before the special price.
 * @javaSource MerchantOffer.getModifiedCostCount
 */
const demandedCount = (base: number, demand: number, priceMultiplier: number): number =>
    base + Math.max(0, Math.floor(Math.fround(Math.fround(base * demand) * Math.fround(priceMultiplier))));

/**
 * One offer as `Merchant Offers` carries it, one for every offer the trader has: the player
 * picks an offer by its place, so an offer left out would move every later one. A Java client prices the first want itself, from its base count, the demand and a
 * special price, so the special price is whatever makes that come to the price the player pays
 * now: the discounts a cure and Hero of the Village give.
 * @param live - The offer, with the price the player pays now.
 * @param stackOf - The Java stack one of the offer's stacks is, at the count it names, which a
 *   caller gives a stand-in item when a Java client has none for it.
 * @javaSee MerchantOffer.writeToStream
 */
export const javaMerchantOfferOf = (
    live: LiveOffer,
    stackOf: (stack: TradeStack) => JavaItemStack
): JavaMerchantOffer => {
    const [baseA, baseB] = live.offer.wants;
    const [nowA, nowB] = live.wants;
    const [give] = live.offer.gives;
    const priceMultiplier = live.offer.priceMultipliers[0] ?? 0;
    const base = baseA?.count ?? 1;
    return {
        costA: baseA === undefined ? stackOf(STAND_IN) : stackOf(baseA),
        result: give === undefined ? null : stackOf(give),
        // Java prices only the first want itself, so the second goes out at the count paid now.
        costB: baseB === undefined ? null : stackOf({ ...baseB, count: nowB?.count ?? baseB.count }),
        outOfStock: !live.available,
        uses: live.uses,
        maxUses: live.offer.maxUses,
        xp: live.offer.traderExp,
        specialPrice: (nowA?.count ?? base) - demandedCount(base, live.demand, priceMultiplier),
        priceMultiplier,
        demand: live.demand
    };
};

/**
 * The title a Java client gives a trader's screen: a villager's profession, or the trader's own
 * name, as Java names the entity.
 * @param title - The title the trade table gives, such as `entity.villager.farmer`.
 * @param javaType - The trader's Java entity type, such as `minecraft:wandering_trader`.
 * @javaSee Villager.getTypeName
 */
export const javaTradeTitleOf = (title: string | undefined, javaType: string | undefined): string => {
    const profession = title?.match(/^entity\.villager\.([a-z_]+)$/)?.[1];
    if (profession !== undefined) return `entity.minecraft.villager.${profession}`;
    return `entity.${(javaType ?? 'minecraft:villager').replace(':', '.')}`;
};
