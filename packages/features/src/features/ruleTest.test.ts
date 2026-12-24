import type { RandomSource } from '@jsprismarine/worldgen';
import { describe, expect, it } from 'vitest';

import { WorldgenRandom } from '../placement/WorldgenRandom';
import { blockState } from '../world/BlockState';
import { createTestOracle } from '../world/TestFeatureWorld';
import { parseBlockReplacement } from './ruleTest';

const oracle = createTestOracle({ tags: { 'example:rocks': ['minecraft:stone', 'minecraft:tuff'] } });
const STATES = ['minecraft:stone', 'minecraft:tuff', 'minecraft:dirt'].map((name) => blockState(name));
const HEIGHTS = [-10, 0, 1, 9, 10, 11];

const STONE = { predicate_type: 'minecraft:block_match', block: 'minecraft:stone' };
const ROCKS = { predicate_type: 'minecraft:tag_match', tag: 'example:rocks' };
const LOW = { predicate_type: 'minecraft:height_match', min_inclusive: 0, max_inclusive: 9 };
const COIN = { predicate_type: 'minecraft:random_block_match', block: 'minecraft:stone', probability: 0.5 };
const allOf = (...rules: readonly unknown[]) => ({ predicate_type: 'minecraft:all_of', rules });
const anyOf = (...rules: readonly unknown[]) => ({ predicate_type: 'minecraft:any_of', rules });
const not = (rule: unknown) => ({ predicate_type: 'minecraft:not', rule });

const replacement = (target: unknown) => parseBlockReplacement({ target, state: { Name: 'minecraft:gravel' } }, 'test');

/** A stream that fails the test when a rule draws from it. */
const undrawn = (): RandomSource =>
    new Proxy(new WorldgenRandom(1n), {
        get: (_target, name) => {
            throw new Error(`The rule asked its random stream for ${String(name)}`);
        }
    });

describe('what a rule test says of a state alone', () => {
    it.each([
        ['always_true', { predicate_type: 'minecraft:always_true' }, [true, true, true]],
        ['block_match', STONE, [true, false, false]],
        [
            'blockstate_match',
            { predicate_type: 'minecraft:blockstate_match', block_state: { Name: 'minecraft:tuff' } },
            [false, true, false]
        ],
        ['tag_match', ROCKS, [true, true, false]],
        ['height_match', LOW, [undefined, undefined, undefined]],
        ['not', not(ROCKS), [false, false, true]],
        ['a not over the height', not(LOW), [undefined, undefined, undefined]],
        ['all_of', allOf(ROCKS, not(STONE)), [false, true, false]],
        ['all_of with the height first', allOf(LOW, ROCKS), [undefined, undefined, false]],
        ['all_of with the height last', allOf(ROCKS, LOW), [undefined, undefined, false]],
        ['any_of', anyOf(STONE, not(ROCKS)), [true, false, true]],
        ['any_of with the height first', anyOf(LOW, STONE), [true, undefined, undefined]],
        ['an empty all_of', allOf(), [true, true, true]],
        ['an empty any_of', anyOf(), [false, false, false]],
        ['nested rules', not(allOf(anyOf(STONE, LOW), ROCKS)), [false, undefined, true]]
    ])('is its answer at every height, or undefined where the height decides, for %s', (_name, rule, expected) => {
        const { target, targetState } = replacement(rule);
        expect(STATES.map((state) => targetState?.(oracle, state))).toEqual(expected);

        for (const [index, state] of STATES.entries()) {
            const answers = new Set(HEIGHTS.map((y) => target(oracle, state, { x: 0, y, z: 0 }, undrawn())));
            expect(answers).toEqual(new Set(expected[index] === undefined ? [true, false] : [expected[index]]));
        }
    });

    it('is left out of a target that draws, however deep the draw is', () => {
        for (const rule of [COIN, not(COIN), allOf(ROCKS, COIN), anyOf(STONE, allOf(LOW, not(COIN)))]) {
            expect(replacement(rule)).not.toHaveProperty('targetState');
        }
    });
});
