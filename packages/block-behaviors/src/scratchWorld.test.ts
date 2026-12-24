import { describe, expect, it } from 'vitest';

import { AIR } from './identifiers';
import { scratchWorld } from './scratchWorld';
import { blockStateAt } from './state';
import { createVoxelWorld } from './voxelWorld';

const at = { x: 1, y: 2, z: 3 };

describe('scratchWorld', () => {
    it('shows what it wrote through both block reads, and leaves the world as it was', () => {
        const world = createVoxelWorld().overworld;
        world.shareStates();
        world.set(at, 'minecraft:dirt');
        const scratch = scratchWorld(world);

        expect(blockStateAt(scratch, at.x, at.y, at.z)?.identifier).toBe('minecraft:dirt');

        scratch.setBlock(at, 'minecraft:oak_log', { pillar_axis: 'x' });
        expect(scratch.getBlock(at)).toMatchObject({ identifier: 'minecraft:oak_log', states: { pillar_axis: 'x' } });
        expect(blockStateAt(scratch, at.x, at.y, at.z)).toMatchObject({
            identifier: 'minecraft:oak_log',
            states: { pillar_axis: 'x' }
        });

        scratch.destroyBlock?.(at);
        expect(blockStateAt(scratch, at.x, at.y, at.z)?.identifier).toBe(AIR);
        expect(world.identifierAt(at)).toBe('minecraft:dirt');
    });
});
