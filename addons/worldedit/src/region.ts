/**
 * The boxes of blocks WorldEdit works on: their corners, sizes and the blocks in them. Nothing here
 * imports a module at run time, so the tests load it directly.
 */

/** A block's position, or a distance in blocks. */
export interface Vec {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** A box of blocks, both corners included. `min` is at most `max` on every axis. */
export interface Box {
    readonly min: Vec;
    readonly max: Vec;
}

/** The directions a command names, each as one block that way. */
export const DIRECTIONS = {
    up: { x: 0, y: 1, z: 0 },
    down: { x: 0, y: -1, z: 0 },
    north: { x: 0, y: 0, z: -1 },
    south: { x: 0, y: 0, z: 1 },
    east: { x: 1, y: 0, z: 0 },
    west: { x: -1, y: 0, z: 0 }
} as const satisfies Readonly<Record<string, Vec>>;
/** One of the {@link DIRECTIONS}. */
export type DirectionName = keyof typeof DIRECTIONS;

/** The direction across from each. */
export const OPPOSITE: Readonly<Record<DirectionName, DirectionName>> = {
    up: 'down',
    down: 'up',
    north: 'south',
    south: 'north',
    east: 'west',
    west: 'east'
};

/** The horizontal directions, each a quarter turn to the right of the one before. */
const COMPASS = ['north', 'east', 'south', 'west'] as const;

/** The quarter turns to the right that each relative direction is from the way a player faces. */
const TURNS: Readonly<Record<string, number>> = { right: 1, r: 1, back: 2, b: 2, left: 3, l: 3 };

/** The words for the way the player looks. */
const AHEAD = ['me', 'forward'] as const;

/** The directions named from where the player looks, in full. */
export const RELATIVE_DIRECTIONS: readonly string[] = [
    ...AHEAD,
    ...Object.keys(TURNS).filter((word) => word.length > 1)
];

/** Whether a word names one of the {@link DIRECTIONS} in full. */
const isDirection = (value: string): value is DirectionName => Object.hasOwn(DIRECTIONS, value);

/** The block a position is in. */
export const blockAt = ({ x, y, z }: Vec): Vec => ({ x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) });

/** The sum of two positions. */
export const plus = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });

/** The way from `b` to `a`. */
export const minus = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });

/** The box two opposite corners span, whichever way round they are. */
export const boxOf = (a: Vec, b: Vec): Box => ({
    min: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), z: Math.min(a.z, b.z) },
    max: { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y), z: Math.max(a.z, b.z) }
});

/** How many blocks a box is along each axis. */
export const sizeOf = ({ min, max }: Box): Vec => plus(minus(max, min), { x: 1, y: 1, z: 1 });

/** How many blocks a box holds. */
export const volumeOf = (box: Box): number => {
    const { x, y, z } = sizeOf(box);
    return x * y * z;
};

/** How steep a look is, as the height of its unit vector, before it counts as up or down: 67.5 degrees. */
const STEEP = Math.sin((67.5 * Math.PI) / 180);

/** The horizontal direction a look points most along. */
const headingOf = ({ x, z }: Vec): (typeof COMPASS)[number] => {
    if (Math.abs(x) >= Math.abs(z)) return x < 0 ? 'west' : 'east';
    return z < 0 ? 'north' : 'south';
};

/**
 * Reads the directions a command names, between commas: in full, by their first letter, or from the
 * way the player looks, as `me`, `forward`, `back`, `left` and `right`.
 * @param look - The way the player looks, as a unit vector.
 * @returns The directions, or undefined when a word names none.
 */
export const parseDirections = (text: string, look: Vec): readonly DirectionName[] | undefined => {
    const directions: DirectionName[] = [];
    for (const word of text.toLowerCase().split(',')) {
        const turns = Object.hasOwn(TURNS, word) ? TURNS[word] : undefined;
        const named = isDirection(word)
            ? word
            : Object.keys(DIRECTIONS)
                  .filter(isDirection)
                  .find((direction) => direction[0] === word);
        if (named !== undefined) directions.push(named);
        else if ((AHEAD as readonly string[]).includes(word) || word === 'f')
            directions.push(Math.abs(look.y) >= STEEP ? (look.y < 0 ? 'down' : 'up') : headingOf(look));
        else if (turns !== undefined) {
            const turned = COMPASS[(COMPASS.indexOf(headingOf(look)) + turns) % COMPASS.length];
            if (turned !== undefined) directions.push(turned);
        } else return undefined;
    }
    return directions;
};

/**
 * Moves the side of a box that faces a direction, outward for a positive amount and inward for a
 * negative one.
 * @returns The box, or undefined when the side would pass the one opposite it.
 */
export const grow = (box: Box, direction: DirectionName, amount: number): Box | undefined => {
    const step = DIRECTIONS[direction];
    const by = { x: step.x * amount, y: step.y * amount, z: step.z * amount };
    const grown =
        step.x + step.y + step.z > 0
            ? { min: box.min, max: plus(box.max, by) }
            : { min: plus(box.min, by), max: box.max };
    const { x, y, z } = sizeOf(grown);
    return x > 0 && y > 0 && z > 0 ? grown : undefined;
};

/** A distance taken some number of times, or a separate number of times along each axis. */
export const times = (by: Vec, amount: number | Vec): Vec =>
    typeof amount === 'number'
        ? { x: by.x * amount, y: by.y * amount, z: by.z * amount }
        : { x: by.x * amount.x, y: by.y * amount.y, z: by.z * amount.z };

/** One block in each of some directions, added up. */
export const stepOf = (directions: readonly DirectionName[]): Vec =>
    directions.map((direction): Vec => DIRECTIONS[direction]).reduce(plus, { x: 0, y: 0, z: 0 });

/** A box moved by a distance. */
export const shift = ({ min, max }: Box, by: Vec): Box => ({ min: plus(min, by), max: plus(max, by) });

/**
 * Shrinks a box toward a direction, as `//contract` does: `down` takes blocks off the top.
 * @returns The box, or undefined when nothing would be left.
 */
export const contract = (box: Box, direction: DirectionName, amount: number): Box | undefined =>
    grow(box, OPPOSITE[direction], -amount);

/** Whether a block is in a box. */
export const contains = ({ min, max }: Box, { x, y, z }: Vec): boolean =>
    x >= min.x && x <= max.x && y >= min.y && y <= max.y && z >= min.z && z <= max.z;

/** The part of a box between two heights, `bottom` included and `top` not, or undefined when none is. */
export const clipHeight = ({ min, max }: Box, bottom: number, top: number): Box | undefined => {
    const clipped = {
        min: { ...min, y: Math.max(min.y, bottom) },
        max: { ...max, y: Math.min(max.y, top - 1) }
    };
    return clipped.min.y > clipped.max.y ? undefined : clipped;
};

/** Which blocks of a box an edit covers: all, its four sides, or all six of its faces. */
export type Shape = 'solid' | 'walls' | 'faces';

/** Whether a block of a box is part of a {@link Shape}. */
const covers = ({ min, max }: Box, shape: Shape, { x, y, z }: Vec): boolean =>
    shape === 'solid' ||
    x === min.x ||
    x === max.x ||
    z === min.z ||
    z === max.z ||
    (shape === 'faces' && (y === min.y || y === max.y));

/** The blocks of a box a shape covers, a layer at a time from the bottom, so what is placed has ground under it. */
export function* blocksIn(box: Box, shape: Shape = 'solid'): Generator<Vec, void, void> {
    // Past the safe integers a step of one block goes nowhere, and the loops below would never end.
    for (const { x, y, z } of [box.min, box.max])
        if (![x, y, z].every(Number.isSafeInteger)) throw new RangeError('The selection is outside the world.');
    for (let y = box.min.y; y <= box.max.y; y++)
        for (let x = box.min.x; x <= box.max.x; x++)
            for (let z = box.min.z; z <= box.max.z; z++) {
                const at = { x, y, z };
                if (covers(box, shape, at)) yield at;
            }
}

/** A position as the commands show it. */
export const shown = ({ x, y, z }: Vec): string => `(${x}, ${y}, ${z})`;

/** One block of a move: where it goes, and where from, or undefined for a place left empty. */
export interface Moved {
    readonly at: Vec;
    readonly from?: Vec;
    /** Where the block that is at `at` goes, which has to be there before `at` may be written. */
    readonly follows?: Vec;
}

/**
 * Every block a move of a box writes, each once, and each after the place its own block goes to, so
 * a move that stops short loses nothing.
 * @param by - How far the box moves.
 */
export function* movesOf(box: Box, by: Vec): Generator<Moved, void, void> {
    if (by.x === 0 && by.y === 0 && by.z === 0) return;
    for (const last of blocksIn(box)) {
        // The front of a row of blocks that each take the place of the one ahead.
        if (contains(box, plus(last, by))) continue;
        let from = last;
        let at = plus(from, by);
        yield { at, from };
        for (; contains(box, minus(from, by)); from = minus(from, by)) {
            yield { at: from, from: minus(from, by), follows: at };
            at = from;
        }
        yield { at: from, follows: at };
    }
}
