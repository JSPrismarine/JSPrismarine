import { describe, expect, it } from 'vitest';

import { definitionOf } from '../../content/ContentOptions';
import type { ContentBlock, ContentPosition } from '../../content/world/adapter';
import type { FallBlocks, StuckBody } from './fallResetting';
import { SINCE_FALL_RESET_INSIDE_BLOCK, insideBlocksReset, insideLegsOf, longFallResets } from './fallResetting';
import type { ExtraEntities } from './testing';
import { FLOOR_Y, TestEntityWorld, entityFixture, entityFixtureStack } from './testing';

/** A vine stands for a block of the tag that holds nobody. */
const VINE = 'minecraft:vine';
const at = (cell: ContentPosition): string => `${cell.x},${cell.y},${cell.z}`;

/** A world of the blocks named by cell, air elsewhere, whose tag holds the vine and the cobweb. */
const blocksOf = (placed: Readonly<Record<string, string>>, liquids: Readonly<Record<string, string>> = {}) => {
    const block = (identifier: string | undefined): ContentBlock => ({
        identifier: identifier ?? 'minecraft:air',
        states: {}
    });
    const blocks: FallBlocks = {
        blockAt: (cell) => block(placed[at(cell)]),
        liquidAt: (cell) => {
            const liquid = liquids[at(cell)];
            return liquid === undefined ? undefined : block(liquid);
        },
        resetsFall: (identifier) => identifier === VINE || identifier === 'minecraft:web'
    };
    return blocks;
};

/** A vine in the cell at y 70 above the origin column, and nothing else. */
const vineAt70 = blocksOf({ '0,70,0': VINE });

/** A body as wide and tall as a player, which nothing in particular lets through. */
const BODY: StuckBody = {
    identifier: 'minecraft:zombie',
    box: { width: 0.6, height: 1.8 },
    immuneTo: [],
    flying: false
};

describe('the long-fall ray of 26.3', () => {
    it('ends a fall a move of a block or more carries through a resetting block', () => {
        expect(
            longFallResets({ x: 0.5, y: 71.5, z: 0.5 }, { x: 0.5, y: 69.5, z: 0.5 }, true, vineAt70, undefined)
        ).toBe(true);
    });

    it('stops at water too, as ClipContext.Fluid.WATER asks, but not at lava', () => {
        const from = { x: 0.5, y: 71.5, z: 0.5 };
        const to = { x: 0.5, y: 69.5, z: 0.5 };

        expect(longFallResets(from, to, true, blocksOf({ '0,70,0': 'minecraft:water' }), undefined)).toBe(true);
        expect(longFallResets(from, to, true, blocksOf({ '0,70,0': 'minecraft:lava' }), undefined)).toBe(false);
        // A waterlogged block keeps its water in the second layer.
        expect(
            longFallResets(
                from,
                to,
                true,
                blocksOf({ '0,70,0': 'minecraft:oak_slab' }, { '0,70,0': 'minecraft:water' }),
                undefined
            )
        ).toBe(true);
    });

    it('casts no ray for a move under a block, or for a body that is not falling', () => {
        expect(
            longFallResets({ x: 0.5, y: 70.6, z: 0.5 }, { x: 0.5, y: 69.8, z: 0.5 }, true, vineAt70, undefined)
        ).toBe(false);
        expect(
            longFallResets({ x: 0.5, y: 71.5, z: 0.5 }, { x: 0.5, y: 69.5, z: 0.5 }, false, vineAt70, undefined)
        ).toBe(false);
    });

    it('reaches no further than eight blocks along the move', () => {
        expect(longFallResets({ x: 0.5, y: 80, z: 0.5 }, { x: 0.5, y: 69, z: 0.5 }, true, vineAt70, undefined)).toBe(
            false
        );
    });

    it('is gone from 26.4 on', () => {
        expect(
            longFallResets(
                { x: 0.5, y: 71.5, z: 0.5 },
                { x: 0.5, y: 69.5, z: 0.5 },
                true,
                vineAt70,
                SINCE_FALL_RESET_INSIDE_BLOCK
            )
        ).toBe(false);
    });
});

describe("26.4's reset inside a block", () => {
    const resets = (from: ContentPosition, to: ContentPosition, blocks = vineAt70, dataVersion?: number) =>
        insideBlocksReset(from, to, BODY, blocks, dataVersion ?? SINCE_FALL_RESET_INSIDE_BLOCK);

    it('ends a fall whose ray from the feet passes through a resetting block, however short', () => {
        const from = { x: 0.5, y: 71.1, z: 0.5 };
        const to = { x: 0.5, y: 70.9, z: 0.5 };

        expect(resets(from, to)).toBe(true);
        expect(insideBlocksReset(from, to, BODY, vineAt70, undefined)).toBe(false);
    });

    it('leaves a ray that only leaves the block from its face, or ends on its face, falling', () => {
        expect(resets({ x: 0.5, y: 70, z: 0.5 }, { x: 0.5, y: 69.5, z: 0.5 })).toBe(false);
        expect(resets({ x: 0.5, y: 71, z: 0.5 }, { x: 0.5, y: 70, z: 0.5 })).toBe(true);
        // `AABB.clipPoint` takes a crossing strictly before the ray's end.
        expect(resets({ x: 0.5, y: 72, z: 0.5 }, { x: 0.5, y: 71, z: 0.5 })).toBe(false);
    });

    it('leaves a ray that misses the block, and a body that has not moved, falling', () => {
        const still = { x: 0.5, y: 70.5, z: 0.5 };

        expect(resets({ x: 1.5, y: 71.5, z: 0.5 }, { x: 1.5, y: 69.5, z: 0.5 })).toBe(false);
        expect(resets(still, still)).toBe(false);
    });

    it('walks a diagonal move down first and then across, as Entity.checkInsideBlocks does', () => {
        const from = { x: 0.95, y: 5.4, z: 0.5 };
        const to = { x: 1.35, y: 4.6, z: 0.5 };

        // Down first: the feet pass into the cell under them before they move across.
        expect(resets(from, to, blocksOf({ '0,4,0': VINE }))).toBe(true);
        // The straight line crosses the cell beside the feet, which the L never does.
        expect(resets(from, to, blocksOf({ '1,5,0': VINE }))).toBe(false);
        // The box passes the corner cell on the way down, while the feet's ray misses it, and the
        // cell is not asked again when the feet cross into it.
        expect(resets(from, to, blocksOf({ '1,4,0': VINE }))).toBe(false);
    });

    it('moves across along the axis the body meant to go further along first', () => {
        const from = { x: 0.5, y: 5, z: 0.5 };
        const to = { x: 1.5, y: 5, z: 1.5 };

        expect(insideLegsOf(from, to, { x: 1, y: 0, z: 2 }).map(([, end]) => end)).toEqual([
            { x: 0.5, y: 5, z: 1.5 },
            { x: 1.5, y: 5, z: 1.5 }
        ]);
        expect(insideLegsOf(from, to).map(([, end]) => end)).toEqual([
            { x: 1.5, y: 5, z: 0.5 },
            { x: 1.5, y: 5, z: 1.5 }
        ]);
    });
});

describe('a block that holds the body', () => {
    const held = (block: string, body: Partial<StuckBody> = {}, feet = 70.5) =>
        insideBlocksReset(
            { x: 0.5, y: feet + 0.2, z: 0.5 },
            { x: 0.5, y: feet, z: 0.5 },
            { ...BODY, ...body },
            blocksOf({ '0,70,0': block }),
            undefined
        );

    it('ends the fall in 26.3 too, as Entity.makeStuckInBlock resets it', () => {
        expect(held('minecraft:web')).toBe(true);
        expect(held('minecraft:sweet_berry_bush')).toBe(true);
        expect(held('minecraft:powder_snow')).toBe(true);
    });

    it('lets through the bodies Java names', () => {
        // A spider's immunity lists the web, and a frostbite's powder snow.
        expect(held('minecraft:web', { immuneTo: ['minecraft:web'] })).toBe(false);
        expect(held('minecraft:powder_snow', { immuneTo: ['minecraft:powder_snow'] })).toBe(false);
        expect(held('minecraft:sweet_berry_bush', { identifier: 'minecraft:fox' })).toBe(false);
        expect(held('minecraft:sweet_berry_bush', { identifier: 'minecraft:bee' })).toBe(false);
        expect(held('minecraft:web', { identifier: 'minecraft:wither' })).toBe(false);
        expect(held('minecraft:web', { flying: true })).toBe(false);
    });

    it('holds a living body in powder snow only while its feet end the move in it', () => {
        // The head reaches up into the snow while the feet stand in the cell below.
        expect(held('minecraft:powder_snow', {}, 69.5)).toBe(false);
        expect(held('minecraft:web', {}, 69.5)).toBe(true);
    });
});

/** A walker Java's attribute dump knows as a pig, which no cobweb holds, as none holds a spider. */
const PIG: ExtraEntities[string] = {
    components: {
        'minecraft:health': { value: 40, max: 40 },
        'minecraft:physics': {},
        'minecraft:collision_box': { width: 0.9, height: 0.9 },
        'minecraft:block_movement_slowdown_immunity': { blocks: ['minecraft:web'] }
    }
};

/** A pig a cobweb holds. */
const HELD_PIG: ExtraEntities[string] = {
    components: {
        'minecraft:health': { value: 40, max: 40 },
        'minecraft:physics': {},
        'minecraft:collision_box': { width: 0.9, height: 0.9 }
    }
};

/** Drops the pig from `height` above the floor past a cobweb `web` above it, and answers its fall damage. */
const fallPastWeb = (height: number, web: number, dataVersion?: number, pig = PIG, ticks = 80): number => {
    const world = new TestEntityWorld();
    world.javaDataVersion = dataVersion;
    const extra = { 'minecraft:pig': pig };
    const resetting = 'block/minecraft:fall_damage_resetting';
    const stack = entityFixtureStack(extra);
    const tags = new Map([...stack.tags, [resetting, definitionOf('tags', resetting, { values: ['minecraft:web'] })]]);
    const fixture = entityFixture(world, { load: () => ({ definitions: { ...stack, tags }, diagnostics: [] }) }, extra);
    world.setBlock({ x: 0, y: FLOOR_Y + 1 + web, z: 0 }, 'minecraft:web');
    const body = fixture.runtime.spawn('minecraft:pig', { x: 0.5, y: FLOOR_Y + 1 + height, z: 0.5 });
    if (body === undefined) throw new Error('the fixture declares minecraft:pig');
    for (let tick = 1; tick <= ticks; tick += 1) {
        world.advance();
        fixture.runtime.tick(tick);
    }
    return world.commits
        .filter((commit) => commit.target.id === body.id && commit.intent.cause === 'fall')
        .reduce((sum, commit) => sum + commit.taken, 0);
};

describe('a fall through a cobweb that holds nothing', () => {
    it('counts in full in 26.3 when the body passes the web slower than a block a tick', () => {
        // Five blocks into the drop the pig falls under a block a tick, so 26.3 casts no ray.
        expect(fallPastWeb(14, 9)).toBe(11);
    });

    it('starts again at the web from 26.4 on', () => {
        const in264 = fallPastWeb(14, 9, SINCE_FALL_RESET_INSIDE_BLOCK);

        expect(in264).toBeGreaterThan(0);
        expect(in264).toBeLessThan(11);
    });

    it('starts again at the web in both releases when the body passes it a block a tick or faster', () => {
        // Thirty blocks into the drop the pig falls nearly two blocks a tick.
        const full = 40 - 3;
        for (const dataVersion of [undefined, SINCE_FALL_RESET_INSIDE_BLOCK])
            expect(fallPastWeb(40, 10, dataVersion)).toBeLessThan(full);
    });
});

describe('a fall through a cobweb that holds the body', () => {
    it('starts again under the web in both releases, as Entity.makeStuckInBlock resets it', () => {
        // The web holds the pig for a few hundred ticks; under it the pig falls five blocks.
        for (const dataVersion of [undefined, SINCE_FALL_RESET_INSIDE_BLOCK]) {
            const taken = fallPastWeb(14, 5, dataVersion, HELD_PIG, 800);
            expect(taken).toBeGreaterThan(0);
            expect(taken).toBeLessThan(11);
        }
    });
});
