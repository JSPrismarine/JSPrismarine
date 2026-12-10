import { describe, expect, it } from 'vitest';

import { GoalHarness } from '../harness';
import { voxelGrid } from '../navigation/voxelGrid';
import type { GoalWorld } from '../world';
import { DROWNED_GO_TO_BEACH, findNearestBlock } from './drownedBeach';

/** Sea on the west half of a 16-block square and a beach one block up on the east half. */
const coast = (bright: boolean): GoalWorld => {
    const row = (sea: string, land: string): string => sea.repeat(8) + land.repeat(8);
    const layer = (sea: string, land: string): string[] => Array.from({ length: 16 }, () => row(sea, land));
    const view = voxelGrid([layer('#', '#'), layer('~', '#'), layer('~', '.'), layer('.', '.'), layer('.', '.')]);
    return { navigation: () => view, seaLevel: () => 2, isBrightOutside: () => bright };
};

const drowned = (options: { readonly bright: boolean; readonly inWater: boolean }) =>
    new GoalHarness({
        goals: { [DROWNED_GO_TO_BEACH]: { priority: 5, speed_multiplier: 1, search_range: 8, search_height: 2 } },
        components: { 'minecraft:collision_box': { width: 0.6, height: 1.95 } },
        world: coast(options.bright),
        flags: { in_water: options.inWater },
        at: { x: 4.5, y: 1, z: 4.5 }
    });

describe('findNearestBlock', () => {
    it("searches the layer under the mob first, then rings outward, as Java's MoveToBlockGoal does", () => {
        const visited: string[] = [];
        findNearestBlock({ x: 0, y: 0, z: 0 }, 2, 1, (at) => {
            visited.push(`${at.x},${at.y},${at.z}`);
            return false;
        });
        // The middle first, then the ring around it, in Java's 0, 1, -1 order on each axis.
        expect(visited.slice(0, 9)).toEqual([
            '0,-1,0',
            '0,-1,1',
            '0,-1,-1',
            '1,-1,0',
            '1,-1,1',
            '1,-1,-1',
            '-1,-1,0',
            '-1,-1,1',
            '-1,-1,-1'
        ]);
        expect(visited[9]).toBe('0,0,0');
    });
});

describe(DROWNED_GO_TO_BEACH, () => {
    it('walks a drowned in the sea at night onto the nearest beach block', () => {
        const harness = drowned({ bright: false, inWater: true });
        harness.tick();
        expect(harness.isRunning(DROWNED_GO_TO_BEACH)).toBe(true);
        harness.tick(20);
        // On the nearest beach block, four blocks east, one up out of the sea.
        expect(harness.actuator.at).toEqual({ x: 8.5, y: 2, z: 4.5 });
    });

    it('stays in the sea by day, and searches for no beach while out of water', () => {
        const day = drowned({ bright: true, inWater: true });
        day.tick();
        expect(day.running()).toEqual([]);

        const ashore = drowned({ bright: false, inWater: false });
        ashore.tick();
        expect(ashore.running()).toEqual([]);
    });
});
