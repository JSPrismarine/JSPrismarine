import { describe, expect, it } from 'vitest';

import { readConfig } from './config.ts';
import { History } from './history.ts';

/** Two parts of an edit share their first letter. */
const join = (a: string, b: string): string | undefined => (a[0] === b[0] ? a + b.slice(1) : undefined);

describe('History', () => {
    it('gives the last edit back first, and drops the oldest past the limit', () => {
        const history = new History<string>(() => 2, join);
        for (const edit of ['a', 'b', 'c']) history.record(edit);

        expect([history.takeUndo(), history.takeUndo(), history.takeUndo()]).toEqual(['c', 'b', undefined]);
    });

    it('redoes what was undone until a new edit is made', () => {
        const history = new History<string>(() => 5, join);
        history.record('a');
        history.pushRedo(`${history.takeUndo()} undone`);
        expect(history.takeRedo()).toBe('a undone');

        history.pushRedo('a undone');
        history.record('b');
        expect(history.takeRedo()).toBeUndefined();
    });
});

describe('an edit undone in parts', () => {
    it('counts once, and drops no older edit', () => {
        const history = new History<string>(() => 2, join);
        for (const edit of ['a', 'b123']) history.record(edit);
        // Blocks 2 and 3 were out of reach of the undo, and the redo then puts 1 back.
        history.takeUndo();
        history.pushRedo('b1');
        history.pushUndo('b23');
        history.takeRedo();
        history.pushUndo('b1');

        expect([history.takeUndo(), history.takeUndo()]).toEqual(['b231', 'a']);
    });
});

describe('the WorldEdit config', () => {
    it('keeps the default of a setting it cannot read, and names it', () => {
        const config = readConfig({ wand: 'an axe', maxBlocks: 100, history: 0 });
        expect(config).toMatchObject({ wand: 'minecraft:wooden_axe', maxBlocks: 100, history: 10 });
        expect(config.problems).toEqual([
            '`wand` is not an item id such as `minecraft:wooden_axe`',
            '`history` is not a whole number, 1 or more'
        ]);
    });
});
