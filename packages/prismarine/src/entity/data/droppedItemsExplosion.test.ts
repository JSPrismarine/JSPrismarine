import { vanillaItemDefinitions } from '@jsprismarine/items';
import { describe, expect, it } from 'vitest';

import { entityFixture, FLOOR_Y, TestEntityWorld } from './testing';

const y = FLOOR_Y + 1;

describe('a blast in the store', () => {
    it('destroys a dropped stack in reach, as Java discards an item a blast hurts', () => {
        const { runtime } = entityFixture();
        const item = runtime.droppedItems.spawn({ x: 0.5, y, z: 1.5 }, { stack: { name: 'minecraft:dirt', count: 1 } });
        const source = runtime.spawn('minecraft:cow', { x: 0.5, y, z: 0.5 });
        if (item === undefined || source === undefined) throw new Error('the fixture declares no item or cow');

        runtime.explode(source.body);

        expect(item.removed).toBeDefined();
    });

    it('leaves a stack of an item that resists explosions', () => {
        // Every vanilla item, so the star's `minecraft:damage_resistant` is there to read.
        const { runtime } = entityFixture(new TestEntityWorld(), { itemDefinitions: vanillaItemDefinitions() });
        const star = runtime.droppedItems.spawn(
            { x: 0.5, y, z: 1.5 },
            { stack: { name: 'minecraft:nether_star', count: 1 } }
        );
        const source = runtime.spawn('minecraft:cow', { x: 0.5, y, z: 0.5 });
        if (star === undefined || source === undefined) throw new Error('the fixture declares no item or cow');

        runtime.explode(source.body);

        expect(star.removed).toBeUndefined();
    });
});

describe("a wind charge's burst", () => {
    // Bedrock's wind charge, as its file writes its blast.
    const windCharge = {
        components: {
            'minecraft:collision_box': { width: 0.3125, height: 0.3125 },
            'minecraft:explode': {
                power: 1.2,
                breaks_blocks: false,
                damage_scaling: 0,
                knockback_scaling: 1.22,
                toggles_blocks: true,
                sound_effect: 'wind_charge.burst'
            }
        }
    };

    it("hurts nobody and reaches the blocks around it, as Java's WindCharge.explode does", () => {
        const world = new TestEntityWorld({ gameRules: { mobGriefing: true } });
        const { runtime } = entityFixture(world, {}, { 'jsprismarine:wind_charge': windCharge });
        const cow = runtime.spawn('minecraft:cow', { x: 1.5, y, z: 1.5 });
        const charge = runtime.spawn('jsprismarine:wind_charge', { x: 0.5, y, z: 0.5 });
        if (cow === undefined || charge === undefined) throw new Error('the fixture declares no cow or charge');
        const health = (): number | undefined => cow.instance.attributes.get('health')?.current;
        const before = health();

        runtime.explode(charge.body);

        expect(health()).toBe(before);
        expect(world.explosionHits).toContainEqual({ x: 0, y, z: 0 });
        expect(world.sounds).toContain('wind_charge.burst');
    });
});
