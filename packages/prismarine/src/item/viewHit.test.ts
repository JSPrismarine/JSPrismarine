import type { BlockPosition } from '@jsprismarine/item-behaviors';
import { describe, expect, it } from 'vitest';

import type { ClipBlock, ClipWorld } from './viewHit';
import { clipView } from './viewHit';

const AIR: ClipBlock = { identifier: 'minecraft:air', states: {}, shape: [] };
const STONE: ClipBlock = { identifier: 'minecraft:stone', states: {}, shape: [[0, 0, 0, 1, 1, 1]] };
const SLAB: ClipBlock = { identifier: 'minecraft:stone_slab', states: {}, shape: [[0, 0, 0, 1, 0.5, 1]] };
const water = (depth = 0): ClipBlock => ({ identifier: 'minecraft:water', states: { liquid_depth: depth }, shape: [] });

const key = ({ x, y, z }: BlockPosition): string => `${x},${y},${z}`;

/** A world of the blocks given, air elsewhere. */
const worldOf = (blocks: Readonly<Record<string, ClipBlock>>): ClipWorld => ({
    blockAt: (cell) => blocks[key(cell)] ?? AIR
});

/** The eyes over the origin cell, looking straight down five blocks. */
const DOWN = { from: { x: 0.25, y: 66, z: 0.75 }, to: { x: 0.25, y: 61, z: 0.75 } };

describe('clipView', () => {
    it("stops at a water source's surface, 8/9 up its cell, when fluids stop the ray", () => {
        const world = worldOf({ '0,64,0': water(), '0,63,0': STONE });
        const hit = clipView(DOWN.from, DOWN.to, world, 'any');
        expect(hit?.cell).toEqual({ x: 0, y: 64, z: 0 });
        expect(hit?.block.identifier).toBe('minecraft:water');
        expect(hit?.face).toBe('up');
        expect(hit?.location.x).toBeCloseTo(0.25);
        expect(hit?.location.y).toBeCloseTo(64 + 8 / 9);
        expect(hit?.location.z).toBeCloseTo(0.75);
    });

    it('passes through water to the block under it when fluids do not stop the ray', () => {
        const world = worldOf({ '0,64,0': water(), '0,63,0': STONE });
        const hit = clipView(DOWN.from, DOWN.to, world, 'none');
        expect(hit?.block.identifier).toBe('minecraft:stone');
        expect(hit?.location.y).toBeCloseTo(64);
    });

    it('fills the cell of water with more water above it, and passes a flow when only a source stops it', () => {
        const deep = worldOf({ '0,64,0': water(), '0,63,0': water(), '0,62,0': STONE });
        const from = { x: 0.5, y: 63.5, z: 0.5 };
        expect(clipView(from, { x: 0.5, y: 60, z: 0.5 }, deep, 'any')?.cell).toEqual({ x: 0, y: 63, z: 0 });

        const flowing = worldOf({ '0,64,0': water(3), '0,63,0': STONE });
        expect(clipView(DOWN.from, DOWN.to, flowing, 'source_only')?.block.identifier).toBe('minecraft:stone');
        // A flow three steps out holds five of a source's eight: 5/9 of the cell.
        expect(clipView(DOWN.from, DOWN.to, flowing, 'any')?.location.y).toBeCloseTo(64 + 5 / 9);
    });

    it("stops at a block's own shape and names the face it came in through", () => {
        const world = worldOf({ '2,64,0': SLAB });
        const hit = clipView({ x: 0.5, y: 64.25, z: 0.5 }, { x: 4.5, y: 64.25, z: 0.5 }, world, 'any');
        expect(hit?.cell).toEqual({ x: 2, y: 64, z: 0 });
        expect(hit?.face).toBe('west');
        expect(hit?.location.x).toBeCloseTo(2);

        // Over the slab's top half the ray goes on.
        expect(clipView({ x: 0.5, y: 64.75, z: 0.5 }, { x: 4.5, y: 64.75, z: 0.5 }, world, 'any')).toBeUndefined();
    });

    it('meets nothing past its end, and walks a ray that runs along a cell edge', () => {
        const world = worldOf({ '0,59,0': STONE });
        expect(clipView(DOWN.from, DOWN.to, world, 'any')).toBeUndefined();

        const edge = worldOf({ '3,64,3': STONE });
        const hit = clipView({ x: 0, y: 64.5, z: 0 }, { x: 5, y: 64.5, z: 5 }, edge, 'any');
        expect(hit?.cell).toEqual({ x: 3, y: 64, z: 3 });
        expect(hit?.location.x).toBeCloseTo(3);
    });
});
