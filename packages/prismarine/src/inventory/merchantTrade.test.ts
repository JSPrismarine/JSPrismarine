import type { LiveOffer, TradeStack } from '@jsprismarine/trading';
import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import type { OpenBlockContainer } from '../player/PlayerSession';
import { stub } from '../testing/stub.test.helper';
import { merchantOfferFor, takeMerchantOffer } from './merchantTrade';
import type { Trader } from './merchantTrade';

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

describe('takeMerchantOffer', () => {
    /** A trade screen open on a trader with one offer, holding `payment` in its two slots. */
    const screen = (live: LiveOffer, payment: (Item | null)[]) =>
        stub<OpenBlockContainer>({
            inputs: payment,
            trade: stub<NonNullable<OpenBlockContainer['trade']>>({
                context: () => ({}),
                source: stub<NonNullable<OpenBlockContainer['trade']>['source']>({ offers: () => [live] })
            })
        });
    const trader = stub<Trader>({});

    it('finds the slot each want takes, whichever slot covers it, for two wants of one item', () => {
        const live = offer([stack('minecraft:emerald', 1), stack('minecraft:emerald', 2)]);

        const take = takeMerchantOffer(
            trader,
            screen(live, [item('minecraft:emerald', 2), item('minecraft:emerald', 1)]),
            0,
            undefined
        );

        expect([...(take?.owed ?? [])]).toEqual([
            [1, 1],
            [0, 2]
        ]);
    });

    it('takes no payment that lacks a component the want names', () => {
        const named: TradeStack = {
            item: 'minecraft:emerald',
            count: 1,
            components: new Map([['minecraft:rarity', 'epic']])
        };

        expect(
            takeMerchantOffer(trader, screen(offer([named]), [item('minecraft:emerald', 1), null]), 0, undefined)
        ).toBeUndefined();
    });
});
