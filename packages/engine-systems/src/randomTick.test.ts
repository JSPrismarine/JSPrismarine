import { describe, expect, it } from 'vitest';

import {
    BlockRandomPositions,
    DEFAULT_RANDOM_TICK_SPEED,
    RandomTickMask,
    RandomTickSections,
    drawSectionPositions,
    runRandomTicks
} from './randomTick';
import type { SectionOrigin } from './randomTick';
import { isRandomlyTicking } from './blockRules';
import { createTestWorld } from './testWorld';
import type { BlockPosition, WorldAccess } from './world';
import { block, positionKey } from './world';

const SECTION_BLOCKS = 4096;

/** Marks in a mask what a host keeps for a section, worked out block by block. */
const markBlocks = (mask: RandomTickMask, world: WorldAccess, corner: SectionOrigin): void => {
    for (let index = 0; index < SECTION_BLOCKS; index++) {
        const at = { x: corner.x + (index >> 8), y: corner.y + (index & 15), z: corner.z + ((index >> 4) & 15) };
        mask.mark(index, isRandomlyTicking(world.getBlock(at)));
    }
};

/** Sections with the masks a host keeps for them. */
const maskedSections = (world: WorldAccess, corners: readonly SectionOrigin[]) => {
    const sections = new RandomTickSections();
    const masks = corners.map((corner) => {
        const mask = new RandomTickMask();
        markBlocks(mask, world, corner);
        sections.add(corner.x, corner.y, corner.z, mask);
        return mask;
    });
    return { sections, masks };
};

/** The indices of the blocks a mask says take random ticks. */
const marked = (mask: RandomTickMask): number[] =>
    Array.from({ length: SECTION_BLOCKS }, (_, index) => index).filter((index) => mask.has(index));

describe('BlockRandomPositions', () => {
    it('defaults to Java random_tick_speed of 3', () => {
        expect(DEFAULT_RANDOM_TICK_SPEED).toBe(3);
    });

    it('reproduces the first draw of Java getBlockRandomPos from a zero seed', () => {
        // Worked by hand from `Level.getBlockRandomPos`: 0 * 3 + 1013904223 is
        // 1013904223, shifted right by 2 is 253476055. Its low four bits are 7,
        // bits 16 to 19 are 11 and bits 8 to 11 are 12.
        expect(new BlockRandomPositions().next(0, 0, 0)).toEqual({ x: 7, y: 11, z: 12 });
    });

    it('snapshots the LCG state without advancing it', () => {
        const positions = new BlockRandomPositions();

        expect(positions.snapshot()).toBe(0);
        positions.next(0, 0, 0);
        expect(positions.snapshot()).toBe(1013904223);
    });

    it('restores a captured LCG state without changing its next position', () => {
        const captured = new BlockRandomPositions(1234);
        const state = captured.snapshot();
        const expected = captured.next(16, 32, 48);
        const restored = new BlockRandomPositions(9999);

        restored.restore(state);

        expect(restored.snapshot()).toBe(state);
        expect(restored.next(16, 32, 48)).toEqual(expected);
    });

    it('rejects values outside the saved LCG state range', () => {
        const positions = new BlockRandomPositions();

        expect(() => positions.restore(0x8000_0000)).toThrow(RangeError);
        expect(() => positions.restore(Number.NaN)).toThrow(RangeError);
    });

    it('offsets every draw by the section corner', () => {
        const base = new BlockRandomPositions().next(0, 0, 0);
        const moved = new BlockRandomPositions().next(32, -64, 16);

        expect(moved).toEqual({ x: base.x + 32, y: base.y - 64, z: base.z + 16 });
    });

    it('keeps every draw inside the 16 by 16 by 16 section', () => {
        const positions = new BlockRandomPositions();
        for (let i = 0; i < 5000; i++) {
            const at = positions.next(0, 0, 0);
            expect(at.x).toBeGreaterThanOrEqual(0);
            expect(at.x).toBeLessThan(16);
            expect(at.y).toBeGreaterThanOrEqual(0);
            expect(at.y).toBeLessThan(16);
            expect(at.z).toBeGreaterThanOrEqual(0);
            expect(at.z).toBeLessThan(16);
        }
    });

    it('reaches all 4096 positions of a section over many chunk ticks', () => {
        const positions = new BlockRandomPositions();
        const seen = new Set<string>();
        // Twenty draws per position on average, which is 27307 chunk ticks at
        // Java's speed of 3. The generator's multiplier is 3, so it needs the
        // headroom: 20481 draws still leave 27 positions untouched.
        for (let tick = 0; tick < 27307; tick++) {
            for (const at of drawSectionPositions(positions, { x: 0, y: 0, z: 0 })) seen.add(positionKey(at));
        }

        expect(seen.size).toBe(4096);
    });

    it('spreads the y coordinate evenly across the section', () => {
        const positions = new BlockRandomPositions();
        const counts = new Array<number>(16).fill(0);
        const draws = 16000;
        for (let i = 0; i < draws; i++) counts[positions.next(0, 0, 0).y]! += 1;

        const expected = draws / 16;
        for (const count of counts) {
            expect(count).toBeGreaterThan(expected * 0.85);
            expect(count).toBeLessThan(expected * 1.15);
        }
    });
});

describe('RandomTickMask', () => {
    it('marks each block of a section on its own', () => {
        const mask = new RandomTickMask();
        for (let index = 0; index < SECTION_BLOCKS; index++) {
            mask.mark(index, true);
            expect(mask.has(index)).toBe(true);
            expect(mask.has((index + 1) % SECTION_BLOCKS)).toBe(false);
            mask.mark(index, false);
            expect(mask.has(index)).toBe(false);
        }
    });

    it('follows blocks that come and go in every part of the section', () => {
        const mask = new RandomTickMask();
        const placed = new Set<number>();
        const draws = new BlockRandomPositions(5);
        for (let write = 0; write < 20000; write++) {
            const index = (draws.nextValue() >>> 3) % SECTION_BLOCKS;
            const ticks = (draws.nextValue() & 64) !== 0;
            mask.mark(index, ticks);
            if (ticks) placed.add(index);
            else placed.delete(index);
        }

        expect(marked(mask)).toEqual([...placed].sort((left, right) => left - right));
        mask.clear();
        expect(marked(mask)).toEqual([]);
        mask.mark(77, true);
        expect(marked(mask)).toEqual([77]);
    });

    it('keeps masks made one after the other apart', () => {
        // More than share one array of words, so some stand at the start and the end of one.
        const masks = Array.from({ length: 100 }, () => new RandomTickMask());
        const placed = masks.map(() => new Set<number>());
        const draws = new BlockRandomPositions(11);
        for (let write = 0; write < 30000; write++) {
            const at = (draws.nextValue() >>> 5) % masks.length;
            const index = [0, 31, 4095, (draws.nextValue() >>> 3) % SECTION_BLOCKS][write % 4]!;
            const ticks = (draws.nextValue() & 64) !== 0;
            masks[at]!.mark(index, ticks);
            if (ticks) placed[at]!.add(index);
            else placed[at]!.delete(index);
            if (write % 1000 === 999) {
                masks[at]!.clear();
                placed[at]!.clear();
            }
        }

        expect(masks.map(marked)).toEqual(placed.map((blocks) => [...blocks].sort((left, right) => left - right)));
    });
});

describe('RandomTickSections', () => {
    it('lists sections by corner, and swaps a run of them for another list with its masks', () => {
        const masks = [new RandomTickMask(), new RandomTickMask()];
        const added = new RandomTickSections();
        added.add(-16, 0, 32);
        added.add(48, 16, -80, masks[1]);
        const sections = new RandomTickSections();
        sections.add(0, -64, 16, masks[0]);
        for (const y of [0, 16, 32]) sections.add(0, y, 16);

        sections.splice(1, 2, added);

        expect(sections).toHaveLength(4);
        expect(sections.corners).toEqual([0, -64, 16, -16, 0, 32, 48, 16, -80, 0, 32, 16]);
        expect(sections.words).toEqual([masks[0]!.words, undefined, masks[1]!.words, undefined]);
        expect(sections.slots).toEqual([masks[0]!.slot, 0, masks[1]!.slot, 0]);

        sections.splice(0, 3);
        expect(sections.corners).toEqual([0, 32, 16]);
        expect([sections.words, sections.slots]).toEqual([[undefined], [0]]);
    });
});

describe('runRandomTicks', () => {
    it('draws random_tick_speed positions per section and skips blocks that do not tick', () => {
        const world = createTestWorld();
        // Lava is the one block in this package that takes random ticks.
        world.place({ x: 7, y: 11, z: 12 }, block('minecraft:lava'));

        const ticked: BlockPosition[] = [];
        const ran = runRandomTicks(world, new BlockRandomPositions(), [{ x: 0, y: 0, z: 0 }], (at) => ticked.push(at));

        expect(ran).toBe(1);
        expect(ticked).toEqual([{ x: 7, y: 11, z: 12 }]);
    });

    it('tests a draw against the mask of its section, and reads only the blocks that tick', () => {
        const base = createTestWorld();
        const lit = new BlockRandomPositions(1234);
        const corners = [
            { x: 0, y: 0, z: 0 },
            { x: 0, y: 16, z: 0 },
            { x: -16, y: -64, z: 32 }
        ];
        for (const corner of corners)
            for (let placed = 0; placed < 1500; placed++)
                base.place(lit.next(corner.x, corner.y, corner.z), block('minecraft:lava'));
        let reads = 0;
        const host: WorldAccess = {
            ...base,
            getBlock(at) {
                reads++;
                return base.getBlock(at);
            }
        };
        const tickedOver = (sections: RandomTickSections | readonly SectionOrigin[]) => {
            const positions = new BlockRandomPositions(99);
            const ticked: BlockPosition[] = [];
            reads = 0;
            for (let pass = 0; pass < 200; pass++) runRandomTicks(host, positions, sections, (at) => ticked.push(at));
            return { ticked, reads, state: positions.snapshot() };
        };

        const plain = tickedOver(corners);
        const masked = tickedOver(maskedSections(base, corners).sections);

        expect(masked.ticked).toEqual(plain.ticked);
        expect(masked.state).toBe(plain.state);
        expect(plain.reads).toBe(200 * corners.length * DEFAULT_RANDOM_TICK_SPEED);
        expect(masked.reads).toBe(masked.ticked.length);
        expect(masked.ticked.length).toBeGreaterThan(100);
    });

    it('reads a marked block by its section in the list where the host can', () => {
        const world = createTestWorld();
        const corners = [0, 16, 32, 48].map((y) => ({ x: 0, y, z: 0 }));
        const lit = new BlockRandomPositions(5);
        for (const corner of corners)
            for (let placed = 0; placed < 1500; placed++)
                world.place(lit.next(corner.x, corner.y, corner.z), block('minecraft:lava'));
        const { sections } = maskedSections(world, corners.slice(1));
        // One section the host keeps no mask for, whose blocks it is asked for by position.
        sections.splice(0, 0, RandomTickSections.of(corners.slice(0, 1)));
        const listed: number[] = [];
        const positioned: number[] = [];
        const host: WorldAccess = {
            ...world,
            getBlock(at) {
                positioned.push(at.y >> 4);
                return world.getBlock(at);
            },
            getRandomlyTickedBlock(at, from, section) {
                expect(from).toBe(sections);
                expect(at.y >> 4).toBe(section);
                listed.push(section);
                return world.getBlock(at);
            }
        };

        const positions = new BlockRandomPositions();
        let ticked = 0;
        for (let pass = 0; pass < 50; pass++) ticked += runRandomTicks(host, positions, sections, () => {}, 3, 0, 3);

        expect(new Set(listed)).toEqual(new Set([1, 2]));
        expect(new Set(positioned)).toEqual(new Set([0]));
        expect(ticked).toBeGreaterThan(listed.length);
    });

    it('lets what a random tick writes decide what the draws after it land on', () => {
        const world = createTestWorld();
        const corner = { x: 0, y: 0, z: 0 };
        const drawn = drawSectionPositions(new BlockRandomPositions(), corner, 3);
        world.place(drawn[0]!, block('minecraft:lava'));
        world.place(drawn[1]!, block('minecraft:lava'));
        const { sections, masks } = maskedSections(world, [corner]);

        const ticked: BlockPosition[] = [];
        runRandomTicks(world, new BlockRandomPositions(), sections, (at) => {
            ticked.push(at);
            // The first tick cools the block the second draw lands on and melts the third's.
            world.place(drawn[1]!, block('minecraft:stone'));
            world.place(drawn[2]!, block('minecraft:lava'));
            markBlocks(masks[0]!, world, corner);
        });

        expect(ticked).toEqual([drawn[0], drawn[2]]);
    });

    it('draws from a run of a longer list as from a list of its own', () => {
        const world = createTestWorld();
        const corners = [0, 16, 32, 48, 64].map((y) => ({ x: 16, y, z: -32 }));
        const lit = new BlockRandomPositions(77);
        for (const corner of corners)
            for (let placed = 0; placed < 1500; placed++)
                world.place(lit.next(corner.x, corner.y, corner.z), block('minecraft:lava'));
        const tickedOver = (sections: RandomTickSections, from?: number, to?: number) => {
            const positions = new BlockRandomPositions(3);
            const ticked: BlockPosition[] = [];
            let ran = 0;
            for (let pass = 0; pass < 50; pass++)
                ran += runRandomTicks(world, positions, sections, (at) => ticked.push(at), 3, from, to);
            return { ticked, ran, state: positions.snapshot() };
        };

        const { sections: whole } = maskedSections(world, corners);
        for (const [from, to] of [
            [1, 4],
            [0, 2],
            [4, 5]
        ] as const) {
            const alone = tickedOver(maskedSections(world, corners.slice(from, to)).sections);
            expect(tickedOver(whole, from, to)).toEqual(alone);
            expect(alone.ticked.length).toBeGreaterThan(0);
            expect(alone.ran).toBe(alone.ticked.length);
        }
        expect(tickedOver(whole, 3)).toEqual(tickedOver(whole, 3, 5));
        expect(tickedOver(whole, 2, 2)).toEqual({ ticked: [], ran: 0, state: 3 });
    });

    it('draws nothing when the tick speed is zero', () => {
        const world = createTestWorld();
        world.place({ x: 7, y: 11, z: 12 }, block('minecraft:lava'));

        expect(runRandomTicks(world, new BlockRandomPositions(), [{ x: 0, y: 0, z: 0 }], () => {}, 0)).toBe(0);
    });

    it('uses native-state eligibility when the host exposes a block-fact lookup', () => {
        const base = createTestWorld();
        let reads = 0;
        const world: WorldAccess = {
            ...base,
            getBlock(at) {
                reads++;
                return base.getBlock(at);
            },
            isRandomlyTicking: (at) => positionKey(at) === '7,11,12'
        };
        const ticked: BlockPosition[] = [];

        expect(
            runRandomTicks(world, new BlockRandomPositions(), [{ x: 0, y: 0, z: 0 }], (at) => ticked.push(at), 1)
        ).toBe(1);
        expect(ticked).toEqual([{ x: 7, y: 11, z: 12 }]);
        expect(reads).toBe(1);
    });

    it('can draw the same position twice in one chunk tick', () => {
        const positions = new BlockRandomPositions();
        let repeats = 0;
        for (let tick = 0; tick < 20000; tick++) {
            const drawn = drawSectionPositions(positions, { x: 0, y: 0, z: 0 }).map(positionKey);
            if (new Set(drawn).size < drawn.length) repeats++;
        }

        expect(repeats).toBeGreaterThan(0);
    });
});
