import { ActorLinkType } from '@jsprismarine/protocol/bedrock/wire/definitions/addActor';
import { describe, expect, it } from 'vitest';

import { riderLinkChanges } from './riderLinks';

const BOAT = 10n;
const linksOf = (before: readonly bigint[], after: readonly bigint[]) =>
    riderLinkChanges(BOAT, before, after).map(({ targetA, targetB, type }) => ({ targetA, targetB, type }));

describe('riderLinkChanges', () => {
    it('links the first rider as the one riding and the next as a passenger', () => {
        expect(linksOf([], [1n])).toEqual([{ targetA: BOAT, targetB: 1n, type: ActorLinkType.Riding }]);
        expect(linksOf([1n], [1n, 2n])).toEqual([{ targetA: BOAT, targetB: 2n, type: ActorLinkType.Passenger }]);
    });

    it('unlinks a rider that got off and moves the passenger into the steering seat', () => {
        expect(linksOf([1n, 2n], [2n])).toEqual([
            { targetA: BOAT, targetB: 1n, type: ActorLinkType.None },
            { targetA: BOAT, targetB: 2n, type: ActorLinkType.Riding }
        ]);
    });

    it('sends nothing when the riders are as shown', () => {
        expect(linksOf([1n, 2n], [1n, 2n])).toEqual([]);
    });
});
