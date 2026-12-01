import { describe, expect, it } from 'vitest';

import { javaBlockStateToBedrock } from '@jsprismarine/mapping';

import { javaStateOf } from '../state';
import { createVoxelWorld } from '../voxelWorld';
import type { VoxelDimension } from '../voxelWorld';
import { disarmTripwire, removeTripwire } from './tripwire';

const ATTACHED_WIRE = {
    attached: 'true',
    disarmed: 'false',
    east: 'true',
    west: 'true',
    north: 'false',
    south: 'false',
    powered: 'false'
};

/** Two attached hooks at x 0 and x 4 facing each other across string at x 1 to 3. */
const attachedLine = (): VoxelDimension => {
    const world = createVoxelWorld().overworld;
    const set = (x: number, name: string, properties: Record<string, string>): void => {
        const mapped = javaBlockStateToBedrock(name, properties);
        if (mapped.kind !== 'mapped') throw new Error(`${name} maps to no Bedrock block`);
        world.set({ x, y: 1, z: 0 }, mapped.bedrock.name, mapped.bedrock.states);
    };
    set(0, 'minecraft:tripwire_hook', { attached: 'true', facing: 'east', powered: 'false' });
    for (const x of [1, 2, 3]) set(x, 'minecraft:tripwire', ATTACHED_WIRE);
    set(4, 'minecraft:tripwire_hook', { attached: 'true', facing: 'west', powered: 'false' });
    return world;
};

const hooks = (world: VoxelDimension) => [0, 4].map((x) => javaStateOf(world.block({ x, y: 1, z: 0 }))?.properties);

/** Cuts the middle of the string, as the server's removal does: the string goes, then its hook runs. */
const cut = (world: VoxelDimension): void => {
    const wire = world.block({ x: 2, y: 1, z: 0 });
    world.set(wire.position, 'minecraft:air');
    removeTripwire(world, wire);
};

describe('cutting tripwire string', () => {
    it("pulses both hooks when a hand breaks it, as Java's affectNeighborsAfterRemoval does", () => {
        const world = attachedLine();

        cut(world);

        expect(hooks(world)).toMatchObject([
            { attached: 'true', powered: 'true' },
            { attached: 'true', powered: 'true' }
        ]);
    });

    it("lets both hooks go with no pulse when shears break it, as Java's playerWillDestroy disarms it first", () => {
        const world = attachedLine();

        disarmTripwire(world, world.block({ x: 2, y: 1, z: 0 }));
        cut(world);

        expect(hooks(world)).toMatchObject([
            { attached: 'false', powered: 'false' },
            { attached: 'false', powered: 'false' }
        ]);
    });
});
