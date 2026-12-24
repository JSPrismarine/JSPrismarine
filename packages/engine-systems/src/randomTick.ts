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

/** One section to draw positions from, by its lowest corner. */
export interface SectionOrigin {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /**
     * Which of the section's blocks take random ticks, for a host that keeps track of them: the
     * block at `index = (x << 8) | (z << 4) | y`, counted from the corner, is bit `index & 31` of
     * word `index >> 5`. A draw then tests one bit, and only one that lands on a set bit reads
     * the world. The host updates the bits as it writes blocks, since what a random tick writes
     * decides what the draws after it land on.
     */
    readonly ticking?: Uint32Array;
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
 * @param sections - The randomly ticking sections of one chunk.
 * @param run - Called for each drawn position whose block takes random ticks, with its resolved block.
 * @param tickSpeed - `random_tick_speed`, Java's 3 by default.
 * @returns How many positions reached `run`.
 */
export const runRandomTicks = (
    world: WorldAccess,
    positions: BlockRandomPositions,
    sections: readonly SectionOrigin[],
    run: (at: BlockPosition, block: BlockRef) => void,
    tickSpeed: number = DEFAULT_RANDOM_TICK_SPEED
): number => {
    if (tickSpeed <= 0) return 0;
    let ticked = 0;
    for (const section of sections) {
        const ticking = section.ticking;
        for (let draw = 0; draw < tickSpeed; draw++) {
            // The same draw as `next`, kept as numbers: most positions hold a block that does not
            // tick, and only one that does becomes a position object.
            const value = positions.nextValue();
            const x = value & 15;
            const y = (value >> 16) & 15;
            const z = (value >> 8) & 15;
            if (ticking !== undefined) {
                const index = (x << 8) | (z << 4) | y;
                if ((ticking[index >> 5]! & (1 << (index & 31))) === 0) continue;
            }

            const at = { x: section.x + x, y: section.y + y, z: section.z + z };
            // Keep hosts' native palette filter so non-ticking blocks skip block conversion.
            const takesTick = ticking !== undefined || world.isRandomlyTicking?.(at);
            if (takesTick === false) continue;
            const block = world.getBlock(at);
            if (takesTick === undefined && !isRandomlyTicking(block)) continue;

            ticked++;
            // The filter already resolved this state; dispatching it avoids a second chunk read.
            run(at, block);
        }
    }
    return ticked;
};
