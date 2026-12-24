/**
 * The search that sends a fluid on a floor toward the nearest cell it can fall in.
 */
import { FACE_STEPS, HORIZONTAL_FACES } from '../geometry';

/** The steps toward {@link HORIZONTAL_FACES}, in their order. A side is a place in this list. */
export const HORIZONTAL_STEPS = HORIZONTAL_FACES.map((face) => FACE_STEPS[face]);

/** The side across from one. {@link HORIZONTAL_FACES} lists each face beside its opposite. */
const oppositeSide = (side: number): number => side ^ 1;

/** The highest number an entry of an `Int32Array` can carry. */
const LAST_SEARCH = 0x7fffffff;

/** What a {@link SlopeSearch} answers where no hole is in reach, which is the number Java starts from. */
export const NO_HOLE = 1000;

/**
 * What a slope search asks about the cells around its start.
 *
 * A cell is named by its offset from the start. `T` is what the caller knows of a cell, which the
 * search only hands back.
 */
export interface SlopeCells<T> {
    /** What stands in a cell, or undefined when the flowing fluid may not enter it. */
    enter(dx: number, dz: number): T | undefined;
    /** Whether the fluid gets through the face between a cell and its neighbor on a side. */
    passes(from: T, to: T, side: number): boolean;
    /** Whether the fluid would fall in a cell. */
    isHole(cell: T, dx: number, dz: number): boolean;
}

/**
 * Java's `FlowingFluid.getSlopeDistance`, which walks every path from a cell beside the start and
 * answers how many steps the shortest one takes to a hole.
 *
 * The paths cross the same few dozen cells many times over, so a search asks about each cell once
 * and keeps the answer in arrays indexed by the cell's offset. An entry counts only while it
 * carries the current search's number, so starting the next search clears nothing. One search runs
 * at a time.
 *
 * @javaSee FlowingFluid.getSlopeDistance
 */
export class SlopeSearch<T> {
    private readonly reach: number;
    private readonly span: number;
    private search = 0;
    private readonly searched: Int32Array;
    private readonly entered: (T | undefined)[];
    /** Per cell, whether it is a hole: -1 until the search asks, then 0 or 1. */
    private readonly holes: Int8Array;

    /**
     * @param longest - The most steps any search takes, a fluid's slope find distance.
     */
    public constructor(private readonly longest: number) {
        // The start's neighbor is one step out, and the last step still looks at the cell after it.
        this.reach = longest + 1;
        this.span = this.reach * 2 + 1;
        const cells = this.span * this.span;
        this.searched = new Int32Array(cells);
        this.entered = Array.from({ length: cells }, () => undefined);
        this.holes = new Int8Array(cells);
    }

    /** Forgets what the last search learned. Call it before the first {@link distanceFrom} of a search. */
    public begin(): void {
        if (this.search === LAST_SEARCH) {
            this.searched.fill(0);
            this.search = 0;
        }
        this.search++;
    }

    /**
     * How many steps the fluid takes to the nearest hole from the cell beside the start on one side.
     *
     * @param cells - What stands around the start, the same for every side of one search.
     * @param side - The side, a place in {@link HORIZONTAL_STEPS}.
     * @param first - What stands in the cell on that side.
     * @param limit - How many steps to take at most, up to the longest the search was made for.
     * @param nearest - The shortest distance another side has answered, or {@link NO_HOLE}. A hole
     *   farther away than that is not looked for.
     * @returns The distance, 0 when the first cell is a hole itself. Where the nearest hole is out
     *   of reach or farther than `nearest`, a number above `nearest`, or {@link NO_HOLE}.
     */
    public distanceFrom(side: number, first: T, cells: SlopeCells<T>, limit: number, nearest: number): number {
        const step = HORIZONTAL_STEPS[side]!;
        if (cells.isHole(first, step.x, step.z)) return 0;
        const bound = nearest === NO_HOLE ? NO_HOLE : nearest + 1;
        return this.walk(cells, first, step.x, step.z, 1, oppositeSide(side), Math.min(limit, this.longest), bound);
    }

    /** The shortest way to a hole past a cell that is shorter than `bound`, or `bound`. */
    private walk(
        cells: SlopeCells<T>,
        from: T,
        dx: number,
        dz: number,
        pass: number,
        back: number,
        limit: number,
        bound: number
    ): number {
        // A hole beside this cell answers `pass`, and one further on answers more.
        if (pass >= bound) return bound;
        let lowest = bound;
        for (let side = 0; side < HORIZONTAL_STEPS.length; side++) {
            if (side === back) continue;
            const step = HORIZONTAL_STEPS[side]!;
            const nextX = dx + step.x;
            const nextZ = dz + step.z;
            const cell = this.look(cells, nextX, nextZ);
            const next = this.entered[cell];
            if (next === undefined || !cells.passes(from, next, side)) continue;
            if (this.isHole(cells, cell, next, nextX, nextZ)) return pass;
            if (pass < limit)
                lowest = this.walk(cells, next, nextX, nextZ, pass + 1, oppositeSide(side), limit, lowest);
        }
        return lowest;
    }

    /** Asks what stands in a cell the first time a search comes to it, and returns the cell's index. */
    private look(cells: SlopeCells<T>, dx: number, dz: number): number {
        const cell = (dx + this.reach) * this.span + dz + this.reach;
        if (this.searched[cell] !== this.search) {
            this.searched[cell] = this.search;
            this.entered[cell] = cells.enter(dx, dz);
            this.holes[cell] = -1;
        }
        return cell;
    }

    private isHole(cells: SlopeCells<T>, cell: number, at: T, dx: number, dz: number): boolean {
        if (this.holes[cell] === -1) this.holes[cell] = cells.isHole(at, dx, dz) ? 1 : 0;
        return this.holes[cell] === 1;
    }
}
