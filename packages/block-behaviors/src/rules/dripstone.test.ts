import { describe, expect, it } from 'vitest';

import { cauldronFamily } from '../families/containers';
import { bindFamily } from '../harness';
import { cauldronTakesDrip, LAVA_DRIP_CHANCE, transferDripstoneFluid, WATER_DRIP_CHANCE } from './dripstone';

const CEILING = { x: 0, y: 10, z: 0 };
const BASE = { x: 0, y: 9, z: 0 };
const TIP = { x: 0, y: 8, z: 0 };
const CAULDRON = { x: 0, y: 5, z: 0 };

/** A two-block stalactite under a ceiling, the given block on the ceiling, and a cauldron below. */
const cave = (source: string, cauldron: Readonly<Record<string, string | number>> = { fill_level: 0 }) => {
    const harness = bindFamily(cauldronFamily, 'minecraft:cauldron');
    const world = harness.dimension;
    world.set(CEILING, 'minecraft:stone');
    world.set(
        { x: 0, y: 11, z: 0 },
        source,
        source.endsWith('water') || source.endsWith('lava') ? { liquid_depth: 0 } : {}
    );
    world.set(BASE, 'minecraft:pointed_dripstone', { hanging: true, dripstone_thickness: 'frustum' });
    world.set(TIP, 'minecraft:pointed_dripstone', { hanging: true, dripstone_thickness: 'tip' });
    world.set(CAULDRON, 'minecraft:cauldron', { cauldron_liquid: 'water', ...cauldron });
    const drip = (roll: number) => {
        const stalactite = world.getBlock(BASE);
        if (stalactite === undefined) throw new Error('the cave has no stalactite');
        return transferDripstoneFluid(world, stalactite, roll, cauldronTakesDrip);
    };
    return { harness, world, drip };
};

describe("a stalactite's drip", () => {
    it('gives the cauldron under it a tick 50 ticks plus the fall later, which fills it a third with water', () => {
        const { harness, world, drip } = cave('minecraft:water');

        expect(drip(WATER_DRIP_CHANCE - 0.01)).toEqual({ kind: 'cauldron', at: CAULDRON, delay: 53 });
        expect(world.scheduled).toEqual([{ position: CAULDRON, delay: 53 }]);

        harness.tick(CAULDRON);
        // Java's water cauldron at level 1, which the mapping spells as fill level 3.
        expect(world.stateAt(CAULDRON, 'fill_level')).toBe(3);
        expect(world.stateAt(CAULDRON, 'cauldron_liquid')).toBe('water');
    });

    it("drips lava only under lava's lower chance, and fills an empty cauldron whole", () => {
        const { harness, world, drip } = cave('minecraft:lava');

        expect(drip(LAVA_DRIP_CHANCE + 0.01)).toBeUndefined();
        expect(drip(LAVA_DRIP_CHANCE - 0.01)?.kind).toBe('cauldron');

        harness.tick(CAULDRON);
        expect(world.stateAt(CAULDRON, 'fill_level')).toBe(6);
        expect(world.stateAt(CAULDRON, 'cauldron_liquid')).toBe('lava');
    });

    it('dries mud on the ceiling into clay', () => {
        const { world, drip } = cave('minecraft:mud');

        expect(drip(0)).toEqual({ kind: 'clay', at: { x: 0, y: 11, z: 0 } });
        expect(world.identifierAt({ x: 0, y: 11, z: 0 })).toBe('minecraft:clay');
    });

    it('drips nothing into a cauldron of lava, nor from a stalactite with no source over it', () => {
        expect(cave('minecraft:lava', { fill_level: 6, cauldron_liquid: 'lava' }).drip(0)).toBeUndefined();
        expect(cave('minecraft:water', { fill_level: 6, cauldron_liquid: 'lava' }).drip(0)).toBeUndefined();
        expect(cave('minecraft:stone').drip(0)).toBeUndefined();
    });

    it('drips through air but not through a solid block between the tip and the cauldron', () => {
        const { world, drip } = cave('minecraft:water');
        world.set({ x: 0, y: 6, z: 0 }, 'minecraft:stone');

        expect(drip(0)).toBeUndefined();
    });

    it('leaves a cauldron that lost its stalactite before the drop landed as it was', () => {
        const { harness, world, drip } = cave('minecraft:water');
        drip(0);
        world.set(TIP, 'minecraft:air');
        world.set(BASE, 'minecraft:air');

        harness.tick(CAULDRON);
        expect(world.stateAt(CAULDRON, 'fill_level')).toBe(0);
    });
});
