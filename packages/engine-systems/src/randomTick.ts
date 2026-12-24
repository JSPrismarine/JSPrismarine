/**
 * The random tick driver.
 *
 * `ServerLevel.tickChunk` draws `random_tick_speed` positions from every
 * randomly ticking 16 by 16 by 16 section of a chunk and calls `randomTick` on
 * each block it lands on. Positions are drawn with replacement, so
 * one block can be picked twice in a chunk tick, which Java's own documentation
 * calls out.
 *
 * The draw uses `Level.getBlockRandomPos`, a linear congruential step with the
 * multiplier 3 and the increment 1013904223. It is transcribed exactly, because
 * it is the only part of the generator that is reachable from outside and the
 * distribution of crop growth depends on it.
 *
 * Java's `random_tick_speed` defaults to 3 and means three draws per section.
 * Bedrock's `randomtickspeed` defaults to 1 and the wiki says it "specifies
 * only relative speed instead of the exact number", with no published mapping,
 * so this package implements Java's absolute three and says so.
 */

import { isRandomlyTicking } from './blockRules';
import type { BlockPosition, BlockRef, WorldAccess } from './world';
import { EngineSystemsErrors } from '@jsprismarine/errors/engine-systems';

/** Java's `random_tick_speed` default, read from the game rule registry. */
export const DEFAULT_RANDOM_TICK_SPEED = 3;

/** The edge length of a chunk section, which bounds every draw. */
export const SECTION_SIZE = 16;

/**
 * Java's `Level.getBlockRandomPos`, which is also the world's own tick-order
 * randomizer: one state, stepped once per draw.
 *
 * Java holds the state on the level and steps it with `randValue * 3 + 1013904223`,
 * then uses bits 2 to 5 for x, bits 10 to 13 for z and bits 18 to 21 for y.
 */
export class BlockRandomPositions {
    private state: number;

    /**
     * @param seed - The starting value, which Java leaves at 0 for a new level.
     */
    constructor(seed = 0) {
        this.state = seed | 0;
    }

    /** Returns the current signed 32-bit state for replay comparisons. */
    snapshot(): number {
        return this.state;
    }

    /** Restores a captured signed 32-bit state without drawing a position. */
    restore(state: number): void {
        if (!Number.isInteger(state) || state < -0x8000_0000 || state > 0x7fff_ffff) {
            throw new EngineSystemsErrors.InvalidRandomTickState();
        }

        this.state = state;
    }

    /**
     * The next draw as Java's one number: x in bits 0 to 3, z in bits 8 to 11 and y in bits 16
     * to 19, for a caller that reads the offsets without keeping a position.
     */
    nextValue(): number {
        this.state = (Math.imul(this.state, 3) + 1013904223) | 0;
        return this.state >> 2;
    }

    /**
     * The next position inside one section.
     *
     * @param originX - The section's lowest x.
     * @param originY - The section's lowest y.
     * @param originZ - The section's lowest z.
     * @param yMask - The y mask, which `tickChunk` passes as 15.
     */
    next(originX: number, originY: number, originZ: number, yMask = 15): BlockPosition {
        const value = this.nextValue();
        return {
            x: originX + (value & 15),
            y: originY + ((value >> 16) & yMask),
            z: originZ + ((value >> 8) & 15)
        };
    }
}

/** One section to draw positions from. */
export interface SectionOrigin {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** How many 32-bit words hold one bit for each block of a section. */
const MASK_WORDS = SECTION_SIZE ** 3 / 32;

/** How many 32-bit words hold one bit for each part of a section; see {@link partBit}. */
const PART_WORDS = 4;

/** How many masks share one array of words; see {@link RandomTickMask.words}. */
const MASKS_PER_ARRAY = 32;

/** Where the blocks of the first mask start in such an array, after the parts of every mask. */
const FIRST_BLOCKS = MASKS_PER_ARRAY * PART_WORDS;

/** The array the next mask takes its words from, and how many masks took theirs from it. */
let maskWords = new Int32Array(0);
let maskWordsTaken = MASKS_PER_ARRAY;

/**
 * The bit of the part a block is in. A part is 4 blocks wide, 4 long and 2 high, so a section has
 * 128 of them, and `index >> 10` is the word of its {@link PART_WORDS} the bit is in.
 */
const partBit = (index: number): number => 1 << (((index >> 3) & 24) | ((index >> 1) & 7));

/** {@link RandomTickMask.has} for the mask at `slot` of the words it shares. */
const isMarked = (words: Int32Array, slot: number, index: number): boolean =>
    (words[slot * PART_WORDS + (index >> 10)]! & partBit(index)) !== 0 &&
    (words[FIRST_BLOCKS + slot * MASK_WORDS + (index >> 5)]! & (1 << (index & 31))) !== 0;

/**
 * Which of a section's blocks take random ticks, for a host that keeps track of them.
 *
 * Most draws land on a block that takes none, and with a mask such a draw reads no block. The
 * host marks each block as it writes it, because what a random tick writes decides what the
 * draws after it land on.
 *
 * A block is named by its index, `(x << 8) | (z << 4) | y` counted from the section's lowest
 * corner.
 */
export class RandomTickMask {
    /**
     * The words of this mask and of the ones made around it. A pass draws in thousands of sections,
     * and masks made one after the other are mostly read one after the other, so they stand side by
     * side in memory.
     *
     * First come four words for each mask, by {@link slot}, with a bit for each part of its section
     * where a block was marked. The blocks that take random ticks mostly lie in a few layers, so
     * these words answer most draws. They keep a bit when the last marked block of the part goes,
     * which costs a look at the blocks and nothing else. Then come the blocks of each mask, one bit
     * for each block, bit `index & 31` of word `index >> 5`.
     */
    readonly words: Int32Array;
    /** Which of the masks in {@link words} this one is. */
    readonly slot: number;

    constructor() {
        if (maskWordsTaken === MASKS_PER_ARRAY) {
            maskWords = new Int32Array(MASKS_PER_ARRAY * (PART_WORDS + MASK_WORDS));
            maskWordsTaken = 0;
        }
        this.words = maskWords;
        this.slot = maskWordsTaken++;
    }

    /**
     * Whether a block takes random ticks.
     *
     * @param index - The block's index in the section.
     */
    has(index: number): boolean {
        return isMarked(this.words, this.slot, index);
    }

    /**
     * Records whether a block takes random ticks.
     *
     * @param index - The block's index in the section.
     * @param ticks - Whether it does.
     */
    mark(index: number, ticks: boolean): void {
        const { words, slot } = this;
        const word = FIRST_BLOCKS + slot * MASK_WORDS + (index >> 5);
        const bit = 1 << (index & 31);
        if (!ticks) {
            words[word] = words[word]! & ~bit;
            return;
        }

        words[word] = words[word]! | bit;
        const part = slot * PART_WORDS + (index >> 10);
        words[part] = words[part]! | partBit(index);
    }

    /** Records that no block of the section takes random ticks. */
    clear(): void {
        const parts = this.slot * PART_WORDS;
        this.words.fill(0, parts, parts + PART_WORDS);
        const blocks = FIRST_BLOCKS + this.slot * MASK_WORDS;
        this.words.fill(0, blocks, blocks + MASK_WORDS);
    }
}

/**
 * The sections to draw positions from, in the order they are drawn from.
 *
 * A world draws from every section it ticks each tick, so a host can keep this list from one tick
 * to the next. It holds what a draw reads side by side instead of in an object for each section.
 */
export class RandomTickSections {
    /** The lowest x, y and z of each section, three numbers for a section. */
    readonly corners: number[] = [];
    /** The {@link RandomTickMask.words} of each section's mask, or undefined where the host keeps none. */
    readonly words: Array<Int32Array | undefined> = [];
    /** The {@link RandomTickMask.slot} of each section's mask, 0 where the host keeps none. */
    readonly slots: number[] = [];

    /** Lists sections by their lowest corners, without masks. */
    static of(origins: Iterable<SectionOrigin>): RandomTickSections {
        const sections = new RandomTickSections();
        for (const { x, y, z } of origins) sections.add(x, y, z);
        return sections;
    }

    /** How many sections there are. */
    get length(): number {
        return this.slots.length;
    }

    /**
     * Adds a section after the others.
     *
     * @param x - The section's lowest x.
     * @param y - The section's lowest y.
     * @param z - The section's lowest z.
     * @param mask - Which of its blocks take random ticks. Every draw reads the mask as it is then,
     *   so the host goes on marking it. Without one the driver asks the world about every block
     *   drawn.
     */
    add(x: number, y: number, z: number, mask?: RandomTickMask): void {
        this.corners.push(x, y, z);
        this.words.push(mask?.words);
        this.slots.push(mask?.slot ?? 0);
    }

    /**
     * Takes a run of sections out and puts those of another list in their place, as an array's
     * `splice` does.
     *
     * @param from - The position of the first section to take out.
     * @param count - How many to take out.
     * @param added - The list whose sections go in, or nothing to only take some out.
     */
    splice(from: number, count: number, added?: RandomTickSections): void {
        this.corners.splice(from * 3, count * 3, ...(added?.corners ?? []));
        this.words.splice(from, count, ...(added?.words ?? []));
        this.slots.splice(from, count, ...(added?.slots ?? []));
    }
}

/**
 * Draw the positions one chunk tick visits in one section.
 *
 * @param positions - The draw source, shared across the whole world in Java.
 * @param section - The section's lowest corner.
 * @param tickSpeed - `random_tick_speed`, Java's 3 by default.
 * @returns `tickSpeed` positions, which may repeat.
 */
export const drawSectionPositions = (
    positions: BlockRandomPositions,
    section: SectionOrigin,
    tickSpeed: number = DEFAULT_RANDOM_TICK_SPEED
): BlockPosition[] => {
    const drawn: BlockPosition[] = [];
    for (let i = 0; i < tickSpeed; i++) drawn.push(positions.next(section.x, section.y, section.z));
    return drawn;
};

/**
 * Run one chunk tick's random ticks over a list of sections.
 *
 * Positions whose block does not take random ticks are drawn and discarded,
 * which is what Java does: the draw happens first and the filter second, so a
 * section full of stone still consumes its draws.
 *
 * @param world - The world to read.
 * @param positions - The draw source.
 * @param sections - The randomly ticking sections, those of one chunk or of many.
 * @param run - Called for each drawn position whose block takes random ticks, with its resolved block.
 * @param tickSpeed - `random_tick_speed`, Java's 3 by default.
 * @param from - The position of the chunk's first section in `sections`.
 * @param to - The position after its last one, the end of the list by default.
 * @returns How many positions reached `run`.
 */
export const runRandomTicks = (
    world: WorldAccess,
    positions: BlockRandomPositions,
    sections: RandomTickSections | readonly SectionOrigin[],
    run: (at: BlockPosition, block: BlockRef) => void,
    tickSpeed: number = DEFAULT_RANDOM_TICK_SPEED,
    from: number = 0,
    to: number = sections.length
): number => {
    if (tickSpeed <= 0) return 0;
    const listed = sections instanceof RandomTickSections ? sections : RandomTickSections.of(sections);
    const { corners, words, slots } = listed;
    let ticked = 0;
    for (let section = from; section < to; section++) {
        const mask = words[section];
        const slot = slots[section]!;
        for (let draw = 0; draw < tickSpeed; draw++) {
            // The same draw as `next`, kept as a number: most positions hold a block that does not
            // tick, and only one that does becomes a position object.
            const value = positions.nextValue();
            const index = ((value & 15) << 8) | ((value >> 4) & 0xf0) | ((value >> 16) & 15);
            if (mask !== undefined && !isMarked(mask, slot, index)) continue;

            const at = {
                x: corners[section * 3]! + (index >> 8),
                y: corners[section * 3 + 1]! + (index & 15),
                z: corners[section * 3 + 2]! + ((index >> 4) & 15)
            };
            // Keep hosts' native palette filter so non-ticking blocks skip block conversion.
            const takesTick = mask !== undefined || world.isRandomlyTicking?.(at);
            if (takesTick === false) continue;
            const block =
                (mask === undefined ? undefined : world.getRandomlyTickedBlock?.(at, listed, section)) ??
                world.getBlock(at);
            if (takesTick === undefined && !isRandomlyTicking(block)) continue;

            ticked++;
            // The filter already resolved this state; dispatching it avoids a second chunk read.
            run(at, block);
        }
    }
    return ticked;
};
