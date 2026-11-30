import { describe, expect, it } from 'vitest';

import { Attributes } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';

import { FALL_GRACE } from './Environment';
import { PlayerComponents } from './playerComponents';
import { jumpBoostFallAllowance, land, trackFall } from './playerFall';
import type { SurvivalPlayer } from './survivalPlayer';

/** A survival player that has fallen the given number of blocks and is about to land. */
const fallenPlayer = (blocks: number): SurvivalPlayer => {
    const components = new PlayerComponents(new Attributes(Attributes.getPlayerDefaults()), () => {});
    const player: SurvivalPlayer = {
        components,
        vulnerable: () => true,
        alive: () => true,
        health: () => 20,
        maxHealth: () => 20
    };
    trackFall(player, 100, 100 - blocks, { onGround: false, flying: false });
    return player;
};

const landing = (blocks: number, safe?: number): number | undefined =>
    land(fallenPlayer(blocks), true, () => false, undefined, safe);

describe('a player landing', () => {
    it('pays a half-heart a block past the third, counting a fall of exactly four', () => {
        expect(landing(3)).toBeUndefined();
        expect(landing(4)).toBe(1);
        expect(landing(10)).toBe(7);
    });

    it('falls a block further for free for each level of Jump Boost', () => {
        const jumpBoostII = FALL_GRACE + jumpBoostFallAllowance({ amplifier: 1 });
        expect(jumpBoostII).toBe(5);
        expect(landing(5, jumpBoostII)).toBeUndefined();
        expect(landing(10, jumpBoostII)).toBe(5);
    });
});
