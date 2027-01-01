import type { BlockPermutation, Dimension } from '@minecraft/server';
import { describe, expect, it } from 'vitest';

import type { Outcome, Step } from './edits.ts';
import { inTurn, makeEdit, reverting } from './edits.ts';
import type { Vec } from './region.ts';
import { movesOf } from './region.ts';

const at = (x: number): Vec => ({ x, y: 0, z: 0 });

const AIR = 'minecraft:air';

/** A permutation that is only its block's id: a letter, or a dot for air. */
const named = (name: string): BlockPermutation => {
    const id = name === '.' ? AIR : name;
    const permutation = { type: { id }, getAllStates: () => ({}), matches: (other: string) => other === id };
    // The class has a private constructor, so no object a test makes is one to the compiler.
    return permutation as unknown as BlockPermutation;
};

/** A row of blocks named by letters, where a chunk can unload. */
const row = (blocks: string) => {
    const names = [...blocks].map(named);
    const unloaded = new Set<number>();
    const dimension = {
        id: 'minecraft:overworld',
        heightRange: { min: 0, max: 1 },
        getBlock: ({ x }: Vec) =>
            unloaded.has(x)
                ? undefined
                : {
                      get permutation() {
                          return names[x];
                      },
                      setPermutation: (block: BlockPermutation) => {
                          names[x] = block;
                          // A torch hangs on the block to its left.
                          if (block.type.id === AIR && names[x + 1]?.type.id === 't') names[x + 1] = named('.');
                      }
                  }
    };
    // `Dimension` cannot be constructed either, and the edit reads only these members.
    return {
        dimension: dimension as unknown as Dimension,
        unloaded,
        text: () => names.map(({ type: { id } }) => (id === AIR ? '.' : id)).join('')
    };
};
type World = ReturnType<typeof row>;

const placing = (name: string, positions: readonly number[]): Step[] =>
    // A letter stands for a permutation, as in the row.
    positions.map((x) => ({ at: at(x), next: () => named(name) }));

/** Runs jobs side by side, a step of each in turn, as the server does. */
const runAll = (...jobs: Generator<void, void, void>[]): void => {
    let running = jobs;
    while (running.length > 0) running = running.filter((job) => job.next().done !== true);
};

const edited = (world: World, steps: Step[], during?: (job: Generator<void, void, void>) => void): Outcome => {
    let outcome: Outcome | undefined;
    const job = makeEdit(world.dimension, steps, (done) => {
        outcome = done;
    });
    during?.(job);
    runAll(job);
    if (outcome === undefined) throw new Error('the edit never finished');
    return outcome;
};

describe('an edit', () => {
    it('counts a block whose chunk unloads before the write as missed, not as changed', () => {
        const world = row('aaa');
        const { edit, missed } = edited(world, placing('b', [0, 1, 2]), (job) => {
            // Read all three, then lose the last.
            for (let step = 0; step < 3; step++) job.next();
            world.unloaded.add(2);
        });

        expect(world.text()).toBe('bba');
        expect(edit.changes.map((change) => change.at.x)).toEqual([0, 1]);
        expect([...missed]).toEqual([at(2)]);
    });

    it('brings back what someone built between the read and the write', () => {
        const world = row('a');
        const { edit } = edited(world, placing('b', [0]), (job) => {
            job.next();
            world.dimension.getBlock(at(0))?.setPermutation(named('p'));
        });
        edited(world, [...reverting(edit)]);

        expect(world.text()).toBe('p');
    });

    it('brings back what popped off as the edit took its support away', () => {
        const world = row('wt');
        const { edit } = edited(world, placing('.', [0, 1]));
        expect(world.text()).toBe('..');
        edited(world, [...reverting(edit)]);

        expect(world.text()).toBe('wt');
    });

    /** Moves the first `length` blocks of a row by two, with air left behind. */
    const moving = (world: World, length: number): Step[] =>
        [...movesOf({ min: at(0), max: at(length - 1) }, at(2))].map(({ at: to, from, follows }) => ({
            at: to,
            from,
            follows,
            next: () => (from === undefined ? named('.') : world.dimension.getBlock(from)?.permutation)
        }));

    it('remembers nothing of a block that is that block already, unless it changed since the read', () => {
        const world = row('aa');
        const { edit } = edited(world, placing('a', [0, 1]), (job) => {
            for (let step = 0; step < 2; step++) job.next();
            world.dimension.getBlock(at(1))?.setPermutation(named('p'));
        });

        expect(world.text()).toBe('aa');
        expect(edit.changes.map((change) => change.at.x)).toEqual([1]);
    });

    it('leaves a block where it is when it cannot be read, though its chunk loads before the write', () => {
        const world = row('a..');
        world.unloaded.add(0);
        const { missed, held } = edited(world, moving(world, 1), (job) => {
            job.next();
            world.unloaded.clear();
        });

        expect(world.text()).toBe('a..');
        expect([missed.size, held.size]).toEqual([1, 1]);
    });

    it('copies nothing whose source goes out of reach between the read and the write', () => {
        const world = row('a..');
        const { missed, held } = edited(world, moving(world, 1), (job) => {
            for (let step = 0; step < 2; step++) job.next();
            world.unloaded.add(0);
        });

        expect(world.text()).toBe('a..');
        expect([missed.size, held.size]).toEqual([1, 1]);
    });

    it('leaves blocks past the build height alone', () => {
        const { edit, missed } = edited(row('a'), [{ at: { x: 0, y: 1, z: 0 }, next: () => named('b') }]);

        expect(edit.changes).toEqual([]);
        expect(missed.size).toBe(1);
    });

    it('moves blocks over each other', () => {
        const world = row('abcd..');
        edited(world, moving(world, 4));

        expect(world.text()).toBe('..abcd');
    });

    it('puts a block back that popped off before what holds it up arrived', () => {
        // The torch is written first, and the change beside it reaches it before the wall does.
        const world = row('...');
        edited(world, [...placing('t', [1]), ...placing('w', [0])], (job) => {
            for (let step = 0; step < 3; step++) job.next();
            expect(world.text()).toBe('.t.');
            world.dimension.getBlock(at(0))?.setPermutation(named('.'));
            expect(world.text()).toBe('...');
        });

        expect(world.text()).toBe('wt.');
    });

    it('puts no block back that it never changed', () => {
        const world = row('ss');
        const { edit } = edited(world, placing('s', [0, 1]), (job) => {
            for (let step = 0; step < 4; step++) job.next();
            world.dimension.getBlock(at(0))?.setPermutation(named('.'));
        });

        expect(world.text()).toBe('.s');
        expect(edit.changes).toEqual([]);
    });

    it('moves nothing whose destination is out of reach, before or after the read', () => {
        const before = row('abcd..');
        before.unloaded.add(5);
        edited(before, moving(before, 4));
        // The row of b and d stays, and the row of a and c goes.
        expect(before.text()).toBe('.badc.');

        const after = row('abcd..');
        edited(after, moving(after, 4), (job) => {
            for (let step = 0; step < 6; step++) job.next();
            after.unloaded.add(5);
        });
        expect(after.text()).toBe('.badc.');
    });

    it('remembers what the edit before it left, when two run at once over the same blocks', () => {
        const world = row('aa');
        const edits: Outcome[] = [];
        const job = (name: string) =>
            inTurn(makeEdit(world.dimension, placing(name, [0, 1]), (done) => void edits.push(done)));
        runAll(job('b'), job('c'));
        expect(world.text()).toBe('cc');

        edited(world, [...reverting(edits[1]!.edit)]);
        expect(world.text()).toBe('bb');
    });

    it('says which blocks an undo could not reach', () => {
        const world = row('aa');
        const { edit } = edited(world, placing('b', [0, 1]));
        world.unloaded.add(1);
        const { missed } = edited(world, [...reverting(edit)]);

        expect(world.text()).toBe('ab');
        expect(edit.changes.filter((change) => missed.has(change.at))).toHaveLength(1);
    });
});
