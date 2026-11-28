import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { BLOCK_STATES } from '@jsprismarine/protocol/java/versions/newest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { JavaContentAssignments } from './JavaContentAssignments';
import type { BedrockBlockState } from './JavaCustomBlocks';
import { BORROWED_BLOCKS } from '@jsprismarine/java-packs/borrowedBlocks';

import { blockStateKey, borrowedPoolOf, JavaCustomBlocks } from './JavaCustomBlocks';
import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import { javaBlockTranslation } from './editionTranslation';

let scratch: string;
beforeEach(() => {
    scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'jsp-java-custom-blocks-'));
});
afterEach(() => {
    fs.rmSync(scratch, { recursive: true, force: true });
});

const blocksIn = async () => {
    const assignments = new JavaContentAssignments(path.join(scratch, 'java-content.json'), { info: () => {} });
    await assignments.load();
    return new JavaCustomBlocks(assignments);
};

const lamp = (lit: boolean, runtimeId: number): BedrockBlockState => ({
    identifier: 'loopback:lamp',
    values: { 'loopback:lit': lit },
    runtimeId,
    geometry: undefined,
    materials: new Map<string, { readonly texture: string } | string>([
        ['*', { texture: lit ? 'lamp_on' : 'lamp_off' }],
        ['up', 'top'],
        ['top', { texture: 'lamp_top' }]
    ])
});

const [NOTE_BLOCKS, TRIPWIRES] = BORROWED_BLOCKS;
const NOTE_BLOCK = NOTE_BLOCKS.block;
const TRIPWIRE = TRIPWIRES.block;
const noteBlockPool = () => borrowedPoolOf(NOTE_BLOCKS);

/** How many states a Java block has. */
const statesOf = (block: string) =>
    Array.from({ length: BLOCK_STATES.size }, (_, id) => BLOCK_STATES.stateOf(id)).filter(
        (state) => state?.name === block
    ).length;

describe('borrowedPoolOf', () => {
    it("lends every note block state but the real blocks' one", () => {
        const pool = noteBlockPool();
        expect(pool).toHaveLength(statesOf(NOTE_BLOCK) - 1);
        expect(pool).not.toContain(`${NOTE_BLOCK}[instrument=harp,note=0,powered=false]`);
        expect(new Set(pool).size).toBe(pool.length);
    });

    it('lends every tripwire state that is disarmed or powered, leaving the real ones every connection', () => {
        const pool = borrowedPoolOf(TRIPWIRES);
        expect(pool).toHaveLength((statesOf(TRIPWIRE) * 3) / 4);
        expect(pool.every((key) => key.includes('disarmed=true') || key.includes('powered=true'))).toBe(true);
    });
});

describe('JavaCustomBlocks', () => {
    it('sends each full-cube custom state as a borrowed note block state, drawn by a model per look', async () => {
        const blocks = await blocksIn();
        await blocks.update([
            lamp(false, 101),
            lamp(true, 102),
            { ...lamp(false, 103), identifier: 'loopback:chair', geometry: 'geometry.loopback.chair' }
        ]);

        const off = blocks.javaStateOf(101);
        const on = blocks.javaStateOf(102);
        expect(BLOCK_STATES.stateOf(off!)?.name).toBe(NOTE_BLOCK);
        expect(on).not.toBe(off);
        // A block of its own geometry borrows a note block too, and draws the geometry.
        expect(BLOCK_STATES.stateOf(blocks.javaStateOf(103)!)?.name).toBe(NOTE_BLOCK);

        const [borrowed] = blocks.borrowedBlocks();
        expect(borrowed?.block).toBe(NOTE_BLOCK);
        expect(borrowed?.states.map(({ model }) => model)).toEqual([
            'loopback:block/chair',
            'loopback:block/lamp',
            'loopback:block/lamp_2'
        ]);
        expect(borrowed?.states[0]?.geometry).toBe('geometry.loopback.chair');
        expect(borrowed?.states[1]?.materials).toEqual({ '*': 'lamp_off', up: 'lamp_top', top: 'lamp_top' });
        expect(blocks.blockModelOf('loopback:lamp')).toBe('loopback:block/lamp');
    });

    it('sends a state nothing collides with as a tripwire, and one that collides as a note block once tripwires run out', async () => {
        const blocks = await blocksIn();
        const rug = { ...lamp(false, 201), identifier: 'loopback:rug', collides: false };
        await blocks.update([rug, { ...lamp(true, 202), rotation: [0, 90, 0] as const }]);
        expect(BLOCK_STATES.stateOf(blocks.javaStateOf(201)!)?.name).toBe(TRIPWIRE);
        expect(BLOCK_STATES.stateOf(blocks.javaStateOf(202)!)?.name).toBe(NOTE_BLOCK);
        expect(blocks.borrowedBlocks().map(({ block }) => block)).toEqual([NOTE_BLOCK, TRIPWIRE]);
        expect(blocks.borrowedBlocks()[0]?.states[0]?.rotation).toEqual([0, 90, 0]);

        const crowded = await blocksIn();
        // A rug of more looks than tripwires: all of its looks take note blocks once tripwires run out.
        const rugs = Array.from({ length: borrowedPoolOf(TRIPWIRES).length + 1 }, (_, n) => ({
            ...rug,
            runtimeId: 3000 + n,
            values: { 'loopback:n': n },
            materials: new Map([['*', { texture: `rug_${n}` }]])
        }));
        await crowded.update(rugs);
        const shown = rugs.map(({ runtimeId }) => BLOCK_STATES.stateOf(crowded.javaStateOf(runtimeId)!)?.name);
        // The first rug, saved in the same file, still holds one tripwire.
        expect(shown.filter((name) => name === TRIPWIRE)).toHaveLength(borrowedPoolOf(TRIPWIRES).length - 1);
        expect(shown.filter((name) => name === NOTE_BLOCK)).toHaveLength(2);
    });

    it('leaves a state that gives light to its substitute, which a Java client lights the world with', async () => {
        const blocks = await blocksIn();
        await blocks.update([{ ...lamp(true, 401), collides: false, light: 15 }]);
        expect(blocks.javaStateOf(401)).toBeUndefined();
        expect(blocks.borrowedBlocks()).toEqual([]);
    });

    it('keeps the borrowed state of each custom state from one start to the next', async () => {
        const first = await blocksIn();
        await first.update([lamp(false, 101), lamp(true, 102)]);
        const before = first.javaStateOf(102);

        const restarted = await blocksIn();
        // The off state is gone, and the on one, whose runtime id moved, keeps its state.
        await restarted.update([lamp(true, 202)]);
        expect(restarted.javaStateOf(202)).toBe(before);
    });

    it('shares one borrowed state among the states that look the same', async () => {
        const blocks = await blocksIn();
        // A stove's fuel level changes nothing a Java client draws.
        const stove = [0, 1, 2, 3].map((fuel) => ({ ...lamp(false, 1100 + fuel), values: { 'loopback:fuel': fuel } }));
        await blocks.update(stove);
        expect(new Set(stove.map(({ runtimeId }) => blocks.javaStateOf(runtimeId))).size).toBe(1);
        expect(blocks.borrowedBlocks()[0]?.states).toHaveLength(1);
    });

    it('lends the blocks of the fewest looks first, so the pools draw as many blocks as they hold', async () => {
        const blocks = await blocksIn();
        const room = noteBlockPool().length + borrowedPoolOf(TRIPWIRES).length;
        // A block that would fill the pools alone, sorting first, and two of one look each.
        const big = Array.from({ length: room }, (_, n) => ({
            ...lamp(false, 20_000 + n),
            identifier: 'loopback:a_couch',
            values: { 'loopback:n': n },
            materials: new Map([['*', { texture: `couch_${n}` }]])
        }));
        await blocks.update([
            ...big,
            { ...lamp(false, 9100), identifier: 'loopback:b_stool' },
            { ...lamp(false, 9101), identifier: 'loopback:c_table' }
        ]);
        expect(blocks.javaStateOf(9100)).toBeDefined();
        expect(blocks.javaStateOf(9101)).toBeDefined();
        expect(blocks.javaStateOf(20_000)).toBeUndefined();
        expect(blocks.unplacedBlocks).toBe(1);
    });

    it("picks each look's pool by its own state's collision, within one block", async () => {
        const blocks = await blocksIn();
        // A door: closed it collides, open it does not.
        await blocks.update([
            { ...lamp(false, 9200), identifier: 'loopback:door', values: { 'loopback:open': false } },
            {
                ...lamp(true, 9201),
                identifier: 'loopback:door',
                values: { 'loopback:open': true },
                collides: false
            }
        ]);
        expect(BLOCK_STATES.stateOf(blocks.javaStateOf(9200)!)?.name).toBe(NOTE_BLOCK);
        expect(BLOCK_STATES.stateOf(blocks.javaStateOf(9201)!)?.name).toBe(TRIPWIRE);
    });

    it('draws none of a block whose new looks do not fit, its saved looks included, and keeps them saved', async () => {
        const first = await blocksIn();
        await first.update([{ ...lamp(false, 9300), identifier: 'loopback:a_shelf' }]);
        const saved = first.javaStateOf(9300);

        // The shelf gains more looks than the pools have left.
        const room = noteBlockPool().length + borrowedPoolOf(TRIPWIRES).length;
        const grown = Array.from({ length: room }, (_, n) => ({
            ...lamp(false, 30_000 + n),
            identifier: 'loopback:a_shelf',
            values: { 'loopback:n': n },
            materials: new Map([['*', { texture: `shelf_${n}` }]])
        }));
        const restarted = await blocksIn();
        await restarted.update([{ ...lamp(false, 9300), identifier: 'loopback:a_shelf' }, ...grown]);
        expect(restarted.javaStateOf(9300)).toBeUndefined();
        expect(restarted.unplacedStates).toBe(room + 1);

        // Back to its one look, it is drawn with the state it kept.
        const shrunk = await blocksIn();
        await shrunk.update([{ ...lamp(false, 9300), identifier: 'loopback:a_shelf' }]);
        expect(shrunk.javaStateOf(9300)).toBe(saved);
    });

    it('lends a block no state at all when its looks do not all fit, and counts it', async () => {
        const blocks = await blocksIn();
        const room = noteBlockPool().length + borrowedPoolOf(TRIPWIRES).length;
        // A block of one look too many, and a small one, which goes first and still finds room.
        const big = Array.from({ length: room + 1 }, (_, n) => ({
            ...lamp(false, 10_000 + n),
            identifier: 'loopback:a_big',
            values: { 'loopback:n': n },
            materials: new Map([['*', { texture: `big_${n}` }]])
        }));
        await blocks.update([...big, { ...lamp(false, 9000), identifier: 'loopback:z_small' }]);
        expect(big.every(({ runtimeId }) => blocks.javaStateOf(runtimeId) === undefined)).toBe(true);
        expect(blocks.javaStateOf(9000)).toBeDefined();
        expect(blocks.unplacedBlocks).toBe(1);
        expect(blocks.unplacedStates).toBe(room + 1);
    });
});

describe('blockStateKey', () => {
    it('names a state by its identifier and its values in name order', () => {
        expect(blockStateKey({ identifier: 'loopback:lamp', values: { b: 1, a: true } })).toBe(
            'loopback:lamp[a=true,b=1]'
        );
    });
});

describe('javaBlockTranslation with custom blocks', () => {
    it('sends a borrowed state for a custom block, and every real note block as the one the pack leaves vanilla', () => {
        const translation = javaBlockTranslation(undefined, { javaStateOf: (id) => (id === 7 ? 1234 : undefined) });
        expect(translation.toJava(7)).toBe(1234);
        const realNoteBlock = BLOCK_STATES.idOf(NOTE_BLOCK, { instrument: 'harp', note: '0', powered: 'false' });
        // A Bedrock note block keeps its note in its block entity, so its one state is every note block.
        const bedrock = BlockRuntimeIds.tryGetByState('minecraft:noteblock', {});
        expect(bedrock).not.toBeNull();
        expect(translation.toJava(bedrock!)).toBe(realNoteBlock);
    });

    it('sends a real tripwire neither disarmed nor powered, which its model never shows', () => {
        const translation = javaBlockTranslation();
        const tripwire = BlockRuntimeIds.tryGetByState('minecraft:trip_wire', {
            attached_bit: true,
            disarmed_bit: true,
            powered_bit: true,
            suspended_bit: true
        });
        expect(tripwire).not.toBeNull();
        expect(BLOCK_STATES.stateOf(translation.toJava(tripwire!))?.properties).toMatchObject({
            attached: 'true',
            disarmed: 'false',
            powered: 'false'
        });
    });
});
