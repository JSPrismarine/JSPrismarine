import { describe, expect, it } from 'vitest';

import type Server from '../Server';
import type PlayerSession from '../player/PlayerSession';
import { stub } from '../testing/stub.test.helper';
import type { World } from '../world/World';
import { NetworkWorldReplicator } from './NetworkWorldReplicator';

/** A game rule changing, as the players of a world hear it. */
const heardBy = (change: (replicator: NetworkWorldReplicator) => void): string[] => {
    const heard: string[] = [];
    const session = stub<PlayerSession>({
        sendGameRules: async (rules) => void heard.push(...rules.map((rule) => rule.ruleName))
    });
    const world = stub<World>({ getViewers: () => [session] });
    change(new NetworkWorldReplicator(world, stub<Server>()));
    return heard;
};

describe('telling players that a game rule changed', () => {
    it('tells a Bedrock client of a rule it has', () => {
        expect(heardBy((replicator) => replicator.gameRuleChanged('keepInventory', true, true))).toEqual([
            'keepInventory'
        ]);
    });

    it('keeps a Java-only rule off the Bedrock wire', () => {
        expect(heardBy((replicator) => replicator.gameRuleChanged('announceAdvancements', false, true))).toEqual([]);
    });
});
