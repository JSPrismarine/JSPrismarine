import type { LiveOffer, TradeStack } from '@jsprismarine/trading';
import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import { merchantOfferFor } from './merchantTrade';

const stack = (item: string, count: number): TradeStack => ({ item, count, components: new Map() });

/** An offer that asks for `wants` and gives one stick, in stock unless said otherwise. */
const offer = (wants: readonly TradeStack[], available = true): LiveOffer => ({
    offer: {
        tier: 0,
        wants,
        gives: [stack('minecraft:stick', 1)],
        priceMultipliers: wants.map(() => 0.05),
        traderExp: 1,
        maxUses: 12,
        rewardExp: true
    },
    uses: 0,
    demand: 0,
    available,
    wants
});

const item = (name: string, count: number) => new Item({ name, count });

const OFFERS = [
    offer([stack('minecraft:emerald', 5)]),
    offer([stack('minecraft:emerald', 1), stack('minecraft:book', 1)]),
    offer([stack('minecraft:wheat', 20)], false),
    offer([stack('minecraft:emerald', 2)])
];

describe('merchantOfferFor', () => {
    it('finds the first offer still in stock that the payment covers, with nothing it does not ask for', () => {
        expect(merchantOfferFor(OFFERS, [item('minecraft:emerald', 5), null], undefined)).toBe(0);
        expect(merchantOfferFor(OFFERS, [item('minecraft:emerald', 3), null], undefined)).toBe(3);
        expect(merchantOfferFor(OFFERS, [item('minecraft:emerald', 5), item('minecraft:book', 1)], undefined)).toBe(1);
        expect(merchantOfferFor(OFFERS, [item('minecraft:wheat', 20), null], undefined)).toBeUndefined();
    });

    it('moves the second payment up when the first slot is empty', () => {
        expect(merchantOfferFor(OFFERS, [null, item('minecraft:emerald', 5)], undefined)).toBe(0);
    });

    it('tries only a picked offer past the first', () => {
        expect(merchantOfferFor(OFFERS, [item('minecraft:emerald', 5), null], 3)).toBe(3);
        expect(merchantOfferFor(OFFERS, [item('minecraft:emerald', 1), null], 3)).toBeUndefined();
        expect(merchantOfferFor(OFFERS, [item('minecraft:emerald', 5), null], 0)).toBe(0);
    });
});
