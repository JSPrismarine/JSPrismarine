import type { LiveOffer, TradeStack } from '@jsprismarine/trading';
import { describe, expect, it } from 'vitest';

import { javaMerchantOfferOf, javaTradeTitleOf } from './javaMerchant';

const stack = (item: string, count: number): TradeStack => ({ item, count, components: new Map() });

describe('javaMerchantOfferOf', () => {
    it('sends the base price, and a special price that brings the price a Java client works out to the one paid now', () => {
        const live: LiveOffer = {
            offer: {
                tier: 0,
                wants: [stack('minecraft:emerald', 10)],
                gives: [stack('minecraft:book', 1)],
                priceMultipliers: [0.2],
                traderExp: 5,
                maxUses: 12,
                rewardExp: true
            },
            uses: 3,
            demand: 2,
            available: true,
            // Demand adds floor(10 * 2 * 0.2) = 4, and a discount takes 6 off.
            wants: [stack('minecraft:emerald', 8)]
        };

        const java = javaMerchantOfferOf(live, ({ item, count }) => ({
            item: item === 'minecraft:emerald' ? 1 : 2,
            count
        }));

        expect(java).toEqual({
            costA: { item: 1, count: 10 },
            result: { item: 2, count: 1 },
            costB: null,
            outOfStock: false,
            uses: 3,
            maxUses: 12,
            xp: 5,
            specialPrice: -6,
            priceMultiplier: 0.2,
            demand: 2
        });
    });
});

it('sends the second want at the count paid now, which a Java client does not price itself', () => {
    const live: LiveOffer = {
        offer: {
            tier: 0,
            wants: [stack('minecraft:emerald', 5), stack('minecraft:book', 1)],
            gives: [stack('minecraft:enchanted_book', 1)],
            priceMultipliers: [0.2, 0.2],
            traderExp: 5,
            maxUses: 12,
            rewardExp: true
        },
        uses: 0,
        demand: 5,
        available: true,
        wants: [stack('minecraft:emerald', 10), stack('minecraft:book', 2)]
    };

    const java = javaMerchantOfferOf(live, ({ item, count }) => ({ item: item === 'minecraft:book' ? 3 : 1, count }));

    expect(java.costB).toEqual({ item: 3, count: 2 });
});

describe('javaTradeTitleOf', () => {
    it('titles a villager by its profession and any other trader by its Java name', () => {
        expect(javaTradeTitleOf('entity.villager.librarian', 'minecraft:villager')).toBe(
            'entity.minecraft.villager.librarian'
        );
        expect(javaTradeTitleOf(undefined, 'minecraft:wandering_trader')).toBe('entity.minecraft.wandering_trader');
    });
});
