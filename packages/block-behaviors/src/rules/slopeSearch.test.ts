import { describe, expect, it } from 'vitest';

import { HORIZONTAL_STEPS, NO_HOLE, SlopeSearch } from './slopeSearch';
import type { SlopeCells } from './slopeSearch';

/** A floor by its cells' offsets: which are walls, which are holes, and which faces are closed. */
interface Floor extends SlopeCells<string> {
    /** How often each cell was asked for. */
    readonly asked: Map<string, number>;
}

const keyOf = (dx: number, dz: number): string => `${dx},${dz}`;

const floorOf = (
    walls: ReadonlySet<string>,
    holes: ReadonlySet<string>,
    closed: ReadonlySet<string> = new Set()
): Floor => {
    const asked = new Map<string, number>();
    return {
        asked,
        enter: (dx, dz) => {
            const key = keyOf(dx, dz);
            asked.set(key, (asked.get(key) ?? 0) + 1);
            return walls.has(key) ? undefined : key;
        },
        passes: (from, to) => !closed.has(`${from}|${to}`),
        isHole: (cell) => holes.has(cell)
    };
};

/** Java's `FlowingFluid.getSlopeDistance` as it is written, walking every path. */
const slopeDistance = (
    floor: Floor,
    from: string,
    dx: number,
    dz: number,
    pass: number,
    back: number,
    limit: number
) => {
    let lowest = NO_HOLE;
    for (const [side, step] of HORIZONTAL_STEPS.entries()) {
        if (side === back) continue;
        const [nextX, nextZ] = [dx + step.x, dz + step.z];
        const next = floor.enter(nextX, nextZ);
        if (next === undefined || !floor.passes(from, next, side)) continue;
        if (floor.isHole(next, nextX, nextZ)) return pass;
        if (pass < limit)
            lowest = Math.min(lowest, slopeDistance(floor, next, nextX, nextZ, pass + 1, side ^ 1, limit));
    }
    return lowest;
};

/** The first step of `FlowingFluid.getSpread` toward one side. */
const distanceFrom = (floor: Floor, side: number, limit: number): number => {
    const { x, z } = HORIZONTAL_STEPS[side]!;
    const first = keyOf(x, z);
    return floor.isHole(first, x, z) ? 0 : slopeDistance(floor, first, x, z, 1, side ^ 1, limit);
};

describe('SlopeSearch', () => {
    it("answers as Java's walk of every path does, on random floors", () => {
        let state = 7;
        const roll = (): number => {
            state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
            return state / 0x1_0000_0000;
        };
        const search = new SlopeSearch<string>(4);
        let found = 0;
        for (let round = 0; round < 400; round++) {
            const [walls, holes, closed] = [new Set<string>(), new Set<string>(), new Set<string>()];
            const [wallShare, holeShare, closedShare] = [roll() * 0.6, roll() * 0.12, roll() * 0.3];
            for (let dx = -6; dx <= 6; dx++) {
                for (let dz = -6; dz <= 6; dz++) {
                    const key = keyOf(dx, dz);
                    if (roll() < wallShare) walls.add(key);
                    if (roll() < holeShare) holes.add(key);
                    for (const step of HORIZONTAL_STEPS) {
                        if (roll() < closedShare) closed.add(`${key}|${keyOf(dx + step.x, dz + step.z)}`);
                    }
                }
            }
            const limit = round % 3 === 0 ? 2 : 4;
            const floor = floorOf(walls, holes, closed);
            const reference = floorOf(walls, holes, closed);
            let nearest = NO_HOLE;
            search.begin();
            for (let side = 0; side < HORIZONTAL_STEPS.length; side++) {
                const { x, z } = HORIZONTAL_STEPS[side]!;
                if (walls.has(keyOf(x, z))) continue;
                const expected = distanceFrom(reference, side, limit);
                const distance = search.distanceFrom(side, keyOf(x, z), floor, limit, nearest);
                // A hole no nearer than another side's is only told apart from one as near.
                if (expected <= nearest) expect(distance).toBe(expected);
                else expect(distance).toBeGreaterThan(nearest);
                if (expected < nearest) found++;
                nearest = Math.min(nearest, expected);
            }
        }
        // Enough of the floors have a hole in reach for the comparison to mean something.
        expect(found).toBeGreaterThan(200);
    });

    it('asks about each cell of an open floor once, whichever side the paths start on', () => {
        const search = new SlopeSearch<string>(4);
        const floor = floorOf(new Set(), new Set());

        search.begin();
        for (let side = 0; side < HORIZONTAL_STEPS.length; side++) {
            const { x, z } = HORIZONTAL_STEPS[side]!;
            expect(search.distanceFrom(side, keyOf(x, z), floor, 4, NO_HOLE)).toBe(NO_HOLE);
        }

        expect([...floor.asked.values()].every((count) => count === 1)).toBe(true);
        // Every cell within five steps of the start, for which the walk of every path asks 480 times.
        expect(floor.asked.size).toBe(61);
    });

    it('stops walking once a side cannot come nearer than the best one', () => {
        const search = new SlopeSearch<string>(4);
        // The cell to the north is one step from a hole, and the floor to the south is open.
        const floor = floorOf(new Set(), new Set([keyOf(0, -2)]));

        search.begin();
        expect(search.distanceFrom(0, keyOf(0, -1), floor, 4, NO_HOLE)).toBe(1);
        const before = floor.asked.size;
        expect(search.distanceFrom(1, keyOf(0, 1), floor, 4, 1)).toBeGreaterThan(1);

        // Only the three cells beside the southern one can still hold a hole as near.
        expect(floor.asked.size - before).toBe(3);
    });

    it('forgets a floor when the next search begins', () => {
        const search = new SlopeSearch<string>(4);
        const hole = floorOf(new Set(), new Set([keyOf(2, 0)]));
        const flat = floorOf(new Set(), new Set());
        const east = HORIZONTAL_STEPS.findIndex((step) => step.x === 1);

        search.begin();
        expect(search.distanceFrom(east, keyOf(1, 0), hole, 4, NO_HOLE)).toBe(1);
        search.begin();
        expect(search.distanceFrom(east, keyOf(1, 0), flat, 4, NO_HOLE)).toBe(NO_HOLE);
    });
});
