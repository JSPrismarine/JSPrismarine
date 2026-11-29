import { describe, expect, it } from 'vitest';

import { BURN_TICKS, LAVA_BURN_TICKS } from '../Environment';
import { entityFixture, FLOOR_Y, TestEntityWorld } from './testing';

const FEET = { x: 0, y: FLOOR_Y + 1, z: 0 };

/** A mob with health and nothing else, and its fire-immune twin. */
const DEFINITIONS = {
    'minecraft:pig': {
        components: {
            'minecraft:health': { value: 10, max: 10 },
            'minecraft:physics': {},
            'minecraft:collision_box': { width: 0.9, height: 0.9 }
        }
    },
    'minecraft:blaze': {
        components: {
            'minecraft:health': { value: 20, max: 20 },
            'minecraft:physics': {},
            'minecraft:collision_box': { width: 0.6, height: 1.8 },
            'minecraft:fire_immune': {}
        }
    }
};

/** One mob standing in `block`, run for `ticks`, and its fire and health after. */
const standingIn = (identifier: string, block: string, ticks: number) => {
    const world = new TestEntityWorld();
    const { runtime } = entityFixture(world, {}, DEFINITIONS);
    world.setBlock(FEET, block);
    const entity = runtime.spawn(identifier, { x: FEET.x + 0.5, y: FEET.y, z: FEET.z + 0.5 });
    if (entity === undefined) throw new Error(`the fixture spawned no ${identifier}`);
    for (let tick = 1; tick <= ticks; tick += 1) runtime.tick(tick);
    return { fireTicks: entity.body.fireTicks, health: entity.instance.attributes.get('health')?.current };
};

describe('fire a body touches', () => {
    it('sets a mob in a fire block alight for eight seconds, and burns it while it stands there', () => {
        const { fireTicks, health } = standingIn('minecraft:pig', 'minecraft:fire', 3);
        expect(fireTicks).toBe(BURN_TICKS);
        expect(health).toBeLessThan(10);
    });

    it('burns harder in soul fire', () => {
        expect(standingIn('minecraft:pig', 'minecraft:soul_fire', 1).health).toBe(8);
        expect(standingIn('minecraft:pig', 'minecraft:fire', 1).health).toBe(9);
    });

    it('sets a mob in lava alight for fifteen seconds', () => {
        expect(standingIn('minecraft:pig', 'minecraft:lava', 2).fireTicks).toBe(LAVA_BURN_TICKS);
    });

    it('never sets a fire-immune mob alight', () => {
        expect(standingIn('minecraft:blaze', 'minecraft:fire', 3)).toEqual({ fireTicks: 0, health: 20 });
        expect(standingIn('minecraft:blaze', 'minecraft:lava', 3).fireTicks).toBe(0);
    });
});
