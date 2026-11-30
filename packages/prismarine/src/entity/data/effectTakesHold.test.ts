import { describe, expect, it } from 'vitest';

import { entityFixture } from './testing';

const GROUND = { x: 0.5, y: 64, z: 0.5 };

const effect = (id: string, amplifier: number) => ({
    id,
    amplifier,
    durationTicks: 600,
    ambient: false,
    showParticles: true,
    showIcon: true
});

describe('an effect taking hold', () => {
    it('raises the maximum health four a level for Health Boost, and lowers it again as it ends', () => {
        const { runtime } = entityFixture();
        const cow = runtime.spawn('minecraft:cow', GROUND);
        if (cow === undefined) throw new Error('the fixture declares no minecraft:cow');
        const health = () => cow.instance.attributes.get('health');

        runtime.effectStarted(cow, effect('minecraft:health_boost', 0), undefined);
        expect(health()?.max).toBe(14);
        // A stronger Health Boost replaces the weaker one's four rather than adding to it.
        runtime.effectStarted(cow, effect('minecraft:health_boost', 1), effect('minecraft:health_boost', 0));
        expect(health()?.max).toBe(18);

        cow.instance.attributes.set('health', 18);
        runtime.effectEnded(cow, effect('minecraft:health_boost', 1));
        expect(health()?.max).toBe(10);
        expect(health()?.current).toBe(10);
    });
});
