/**
 * Reading and writing many blocks: each edit is a job the server spreads over ticks, which reads
 * every block it may change first and then writes. Read first, a torch whose wall the edit takes
 * away is remembered before it pops off, so an undo brings both back.
 */
import type { Block, BlockPermutation, Dimension } from '@minecraft/server';

import type { Vec } from './region.ts';

/** What a block that is gone leaves. */
const AIR = 'minecraft:air';

/** One block an edit changed, as it was before. */
interface Change {
    readonly at: Vec;
    readonly before: BlockPermutation;
}

/** An edit that was made, which an undo takes back. */
export interface Edit {
    /** The same for every part of one edit, when an undo could not reach all of it. */
    readonly id: symbol;
    /** The dimension's id. */
    readonly dimension: string;
    readonly changes: readonly Change[];
}

/** What an edit did. */
export interface Outcome {
    readonly edit: Edit;
    /**
     * The positions left alone because they, or the block that goes there, are outside the world or
     * in a chunk that is not loaded.
     */
    readonly missed: ReadonlySet<Vec>;
    /** The positions left alone because the step they follow was. */
    readonly held: ReadonlySet<Vec>;
}

/** A block an edit looks at, and what it makes of it: nothing for a block it leaves alone. */
export interface Step {
    readonly at: Vec;
    readonly next: (block: Block) => BlockPermutation | undefined;
    /** Where the block comes from, when it is copied. Out of reach, it leaves this one alone. */
    readonly from?: Vec | undefined;
    /** The position of an earlier step. When that one is out of reach, this block is left alone too. */
    readonly follows?: Vec | undefined;
}

/** The block at a position, or undefined outside the world and in a chunk that is not loaded. */
const loadedBlock = (dimension: Dimension, at: Vec): Block | undefined => {
    const { min, max } = dimension.heightRange;
    if (at.y < min || at.y >= max) return undefined;
    try {
        return dimension.getBlock(at);
    } catch {
        return undefined;
    }
};

/** Whether two permutations are the same block in the same state. */
const same = (a: BlockPermutation, b: BlockPermutation): boolean =>
    a.type.id === b.type.id && a.matches(b.type.id, b.getAllStates());

/**
 * Makes an edit, one block per step of the job.
 * @param steps - The blocks to look at, in the order to write them.
 * @param done - Called once the last block is written, with what changed.
 */
export function* makeEdit(
    dimension: Dimension,
    steps: Iterable<Step>,
    done: (outcome: Outcome) => void
): Generator<void, void, void> {
    const planned: (Change & Pick<Step, 'from' | 'follows'> & { readonly after: BlockPermutation })[] = [];
    const missed = new Set<Vec>();
    const held = new Set<Vec>();
    const isHeld = (at: Vec, follows: Vec | undefined): boolean => {
        if (follows === undefined || !(missed.has(follows) || held.has(follows))) return false;
        held.add(at);
        return true;
    };
    /** The block to write, or undefined when it, or the one that goes there, is out of reach. */
    const reached = (at: Vec, from: Vec | undefined): Block | undefined =>
        from !== undefined && loadedBlock(dimension, from) === undefined ? undefined : loadedBlock(dimension, at);
    for (const { at, next, from, follows } of steps) {
        if (!isHeld(at, follows)) {
            const block = reached(at, from);
            if (block === undefined) missed.add(at);
            else {
                const after = next(block);
                if (after !== undefined) planned.push({ at, before: block.permutation, after, from, follows });
            }
        }
        yield;
    }
    const changes: Change[] = [];
    const written: { readonly at: Vec; readonly after: BlockPermutation }[] = [];
    for (const { at, before, after, from, follows } of planned) {
        if (!isHeld(at, follows)) {
            // The chunk may have unloaded since it was read.
            const block = reached(at, from);
            if (block === undefined) missed.add(at);
            else {
                // A block that is gone popped off as this edit took its support away, so an undo brings
                // it back. Any other change since the read is someone's own, and an undo keeps it.
                const now = block.permutation;
                const replaced = now.type.id === AIR ? before : now;
                if (!same(now, after)) block.setPermutation(after);
                if (!same(replaced, after)) {
                    changes.push({ at, before: replaced });
                    written.push({ at, after });
                }
            }
        }
        yield;
    }
    // A block such as a torch can go in before what holds it up, and pop off in between. What holds
    // it is there by now, so it goes in once more. Only what this edit changed does, which an undo
    // takes back.
    for (const { at, after } of written) {
        if (after.type.id !== AIR) {
            const block = loadedBlock(dimension, at);
            if (block?.permutation.type.id === AIR) block.setPermutation(after);
        }
        yield;
    }
    done({ edit: { id: Symbol('edit'), dimension: dimension.id, changes }, missed, held });
}

/** The edits of this world that wait for their turn, the running one first. */
const turns: object[] = [];

/**
 * Runs work once every edit before it is over. An edit reads all its blocks before it writes, so
 * two at once could each remember blocks the other was about to change, and an undo would bring
 * back the wrong ones.
 */
export function* inTurn(work: Generator<void, void, void>): Generator<void, void, void> {
    const turn = {};
    turns.push(turn);
    try {
        while (turns[0] !== turn) yield;
        yield* work;
    } finally {
        turns.splice(turns.indexOf(turn), 1);
    }
}

/** The steps that put back what an edit replaced. */
export const reverting = ({ changes }: Edit): readonly Step[] =>
    changes.map(({ at, before }) => ({ at, next: () => before }));

/** Two parts of one edit as one, so they count once and come back together, or undefined for two edits. */
export const joined = (a: Edit, b: Edit): Edit | undefined =>
    a.id === b.id ? { ...a, changes: [...a.changes, ...b.changes] } : undefined;
