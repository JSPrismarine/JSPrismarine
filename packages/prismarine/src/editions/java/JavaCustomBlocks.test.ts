import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { BLOCK_STATES } from '@jsprismarine/protocol/java/versions/newest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { JavaContentAssignments } from './JavaContentAssignments';
import type { BedrockBlockState } from './JavaCustomBlocks';
import {
    blockStateKey,
    JavaCustomBlocks,
    NOTE_BLOCK,
    noteBlockPool,
    REAL_NOTE_BLOCK_VARIANT
} from './JavaCustomBlocks';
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

describe('noteBlockPool', () => {
    it("lends every note block state but the real blocks'", () => {
        const pool = noteBlockPool();
        const noteBlockStates = Array.from({ length: BLOCK_STATES.size }, (_, id) => BLOCK_STATES.stateOf(id)).filter(
            (state) => state?.name === NOTE_BLOCK
        ).length;
        expect(pool).toHaveLength(noteBlockStates - 1);
        expect(pool).not.toContain(`${NOTE_BLOCK}[${REAL_NOTE_BLOCK_VARIANT}]`);
        expect(new Set(pool).size).toBe(pool.length);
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
        // A block of another shape borrows nothing yet, and keeps its substitute.
        expect(blocks.javaStateOf(103)).toBeUndefined();

        const [borrowed] = blocks.borrowedBlocks();
        expect(borrowed).toMatchObject({ block: NOTE_BLOCK, vanilla: REAL_NOTE_BLOCK_VARIANT });
        expect(borrowed?.states.map(({ model }) => model)).toEqual(['loopback:block/lamp', 'loopback:block/lamp_2']);
        expect(borrowed?.states[0]?.textures).toEqual({
            up: 'lamp_top',
            down: 'lamp_off',
            north: 'lamp_off',
            south: 'lamp_off',
            east: 'lamp_off',
            west: 'lamp_off'
        });
        expect(blocks.blockModelOf('loopback:lamp')).toBe('loopback:block/lamp');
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
        const states = Array.from({ length: noteBlockPool().length + 2 }, (_, n) => ({
            ...lamp(false, 1000 + n),
            values: { 'loopback:n': n }
        }));
        await blocks.update(states);
        expect(blocks.unplacedStates).toBe(2);
        expect(new Set(states.map(({ runtimeId }) => blocks.javaStateOf(runtimeId))).size).toBe(
            noteBlockPool().length + 1
        );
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
});
