import { describe, expect, it } from 'vitest';

import { Attributes } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';

import { PlayerComponents } from './playerComponents';
import type { BreathConditions } from './playerBreath';
import { breathe } from './playerBreath';
import type { SurvivalPlayer } from './survivalPlayer';

/** A survival player with the given ticks of air. */
const playerWithAir = (air: number): SurvivalPlayer => {
    const components = new PlayerComponents(new Attributes(Attributes.getPlayerDefaults()), () => {});
    components.set('vitals.air', air);
    return { components, vulnerable: () => true, alive: () => true, health: () => 20, maxHealth: () => 20 };
};

const airAfter = (air: number, head: string, conditions?: BreathConditions): number => {
    const player = playerWithAir(air);
    breathe(player, head, true, conditions);
    return player.components.get('vitals.air');
};

describe('a tick of breath', () => {
    it('spends a tick underwater and regains four out of it, up to a full bar', () => {
        expect(airAfter(100, 'minecraft:water')).toBe(99);
        expect(airAfter(100, 'minecraft:air')).toBe(104);
        expect(airAfter(298, 'minecraft:air')).toBe(300);
    });

    it("drowns 320 ticks from a full bar, when Java's air reaches -20, and every 20 ticks after", () => {
        const player = playerWithAir(300);
        const blows: number[] = [];
        for (let tick = 1; tick <= 340; tick++)
            if (breathe(player, 'minecraft:water', true) !== undefined) blows.push(tick);
        expect(blows).toEqual([320, 340]);
    });

    it('breathes in a bubble column, and under Water Breathing refills underwater', () => {
        expect(airAfter(100, 'minecraft:bubble_column')).toBe(104);
        expect(airAfter(100, 'minecraft:water', { waterBreathing: true })).toBe(104);
    });

    it("keeps the tick of air at Respiration's chance of 1 - 1 / (bonus + 1)", () => {
        // Respiration I is a bonus of 1, so a draw of a half or more keeps the air.
        expect(airAfter(100, 'minecraft:water', { oxygenBonus: 1, random: () => 0.5 })).toBe(100);
        expect(airAfter(100, 'minecraft:water', { oxygenBonus: 1, random: () => 0.49 })).toBe(99);
    });
});
