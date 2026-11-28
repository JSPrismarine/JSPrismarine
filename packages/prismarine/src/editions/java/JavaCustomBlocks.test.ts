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
        const rugs = Array.from({ length: borrowedPoolOf(TRIPWIRES).length + 1 }, (_, n) => ({
            ...rug,
            runtimeId: 3000 + n,
            values: { 'loopback:n': n }
        }));
        await crowded.update(rugs);
        expect(BLOCK_STATES.stateOf(crowded.javaStateOf(3000 + rugs.length - 1)!)?.name).toBe(NOTE_BLOCK);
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

    it('counts the states the pool has no room for, which keep their substitutes', async () => {
        const blocks = await blocksIn();
        const room = noteBlockPool().length + borrowedPoolOf(TRIPWIRES).length;
        const states = Array.from({ length: room + 2 }, (_, n) => ({
            ...lamp(false, 1000 + n),
            values: { 'loopback:n': n }
        }));
        await blocks.update(states);
        expect(blocks.unplacedStates).toBe(2);
        expect(new Set(states.map(({ runtimeId }) => blocks.javaStateOf(runtimeId))).size).toBe(room + 1);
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
