import { describe, expect, it } from 'vitest';

import { bindFamily } from '../harness';
import { lightningRodFamily } from '../families/redstone';
import { createVoxelWorld } from '../voxelWorld';
import { ROD_POWER_TICKS, strikeLightning } from './lightning';

describe("a lightning bolt's strike", () => {
    it("powers the rod under it for 8 ticks, as Java's LightningRodBlock.onLightningStrike does", () => {
        const world = createVoxelWorld().overworld;
        world.set({ x: 0, y: 0, z: 0 }, 'minecraft:stone');
        world.set({ x: 0, y: 1, z: 0 }, 'minecraft:lightning_rod', { facing_direction: 1, powered_bit: false });

        strikeLightning(world, { x: 0, y: 2, z: 0 }, false);

        expect(world.stateAt({ x: 0, y: 1, z: 0 }, 'powered_bit')).toBe(true);
        expect(world.scheduled).toEqual([{ position: { x: 0, y: 1, z: 0 }, delay: ROD_POWER_TICKS }]);
    });

    it('lights a fire where it stands when it sets fire, and soul fire over soul sand', () => {
        const ground = createVoxelWorld().overworld;
        ground.set({ x: 0, y: 0, z: 0 }, 'minecraft:dirt');
        // Every extra fire lands back on the bolt's own block, which is already burning.
        ground.queueRandom(...Array.from({ length: 12 }, () => 0.5));
        strikeLightning(ground, { x: 0, y: 1, z: 0 }, true);
        expect(ground.identifierAt({ x: 0, y: 1, z: 0 })).toBe('minecraft:fire');

        const soul = createVoxelWorld().overworld;
        soul.tag('minecraft:soul_fire_base_blocks', 'minecraft:soul_sand');
        soul.set({ x: 0, y: 0, z: 0 }, 'minecraft:soul_sand');
        soul.queueRandom(...Array.from({ length: 12 }, () => 0.5));
        strikeLightning(soul, { x: 0, y: 1, z: 0 }, true);
        expect(soul.identifierAt({ x: 0, y: 1, z: 0 })).toBe('minecraft:soul_fire');

        const calm = createVoxelWorld().overworld;
        calm.set({ x: 0, y: 0, z: 0 }, 'minecraft:dirt');
        strikeLightning(calm, { x: 0, y: 1, z: 0 }, false);
        expect(calm.identifierAt({ x: 0, y: 1, z: 0 })).toBe('minecraft:air');
    });
});

describe('lightningRodFamily', () => {
    it('lets go of its power on its scheduled tick, and redstone never powers it', () => {
        const harness = bindFamily(lightningRodFamily, 'minecraft:lightning_rod');
        const at = { x: 0, y: 1, z: 0 };
        harness.dimension.set(at, 'minecraft:lightning_rod', { facing_direction: 1, powered_bit: true });
        harness.tick(at);
        expect(harness.dimension.stateAt(at, 'powered_bit')).toBe(false);

        harness.redstone(at, 15);
        expect(harness.dimension.stateAt(at, 'powered_bit')).toBe(false);
    });
});
