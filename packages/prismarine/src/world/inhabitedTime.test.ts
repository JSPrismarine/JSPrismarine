import { describe, expect, it } from 'vitest';

import Chunk from './chunk/Chunk';
import { Dimensions } from './DimensionType';
import type { InhabitingPlayer } from './inhabitedTime';
import { InhabitedTime, SPAWNING_REACH } from './inhabitedTime';

/** A player standing at a point, or a spectator there. */
const at = (x: number, z: number, spectator = false) => ({ x, z, spectator });

const chunkAt = (x: number, z: number): Chunk => new Chunk(x, z, new Map(), Dimensions.Overworld);

describe('chunk inhabited time', () => {
    it("counts a chunk whose middle a player stands within Java's 128 blocks of", () => {
        /** The ticks one pass counts in chunk 0, 0, which has its middle column at 8, 8. */
        const countedNear = (...players: InhabitingPlayer[]): number => {
            const chunk = chunkAt(0, 0);
            new InhabitedTime().tick([chunk], players);
            return chunk.getInhabitedTime();
        };
        expect(countedNear(at(8 + SPAWNING_REACH - 0.5, 8))).toBe(1);
        expect(countedNear(at(8 + SPAWNING_REACH, 8))).toBe(0);
        expect(countedNear(at(8 + 100, 8 + 100))).toBe(0);
        expect(countedNear(at(8, 8, true))).toBe(0);
        // Two players near count the chunk once.
        expect(countedNear(at(8, 8), at(9, 9))).toBe(1);
        expect(countedNear(at(8, 8, true), at(8 + SPAWNING_REACH, 8), at(9, 9))).toBe(1);
    });

    it('advances only the chunks a player is near, one tick at a time', () => {
        const near = chunkAt(0, 0);
        const far = chunkAt(20, 0);
        const chunks = [near, far];
        const inhabitedTime = new InhabitedTime();
        for (let tick = 0; tick < 3; tick += 1) inhabitedTime.tick(chunks, [at(0, 0)]);
        inhabitedTime.tick(chunks, [at(0, 0, true)]);
        expect([near.getInhabitedTime(), far.getInhabitedTime()]).toEqual([3, 0]);

        inhabitedTime.tick(chunks, [at(20 * 16, 0)]);
        expect([near.getInhabitedTime(), far.getInhabitedTime()]).toEqual([3, 1]);
    });

    it('measures from the chunks of the list it is handed', () => {
        const first = chunkAt(0, 0);
        const second = chunkAt(20, 0);
        const inhabitedTime = new InhabitedTime();
        inhabitedTime.tick([first, second], [at(0, 0)]);
        inhabitedTime.tick([second, first], [at(0, 0)]);
        inhabitedTime.tick([first], [at(0, 0)]);
        expect([first.getInhabitedTime(), second.getInhabitedTime()]).toEqual([3, 0]);
    });

    it('marks a chunk changed once a minute of inhabited time, so the count is saved', () => {
        const chunk = chunkAt(0, 0);
        chunk.markLoadedFromDisk([], false);
        for (let tick = 0; tick < 1199; tick += 1) chunk.incrementInhabitedTime();
        expect(chunk.getHasChanged()).toBe(false);
        chunk.incrementInhabitedTime();
        expect(chunk.getHasChanged()).toBe(true);
    });
});
