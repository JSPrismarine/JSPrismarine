import { describe, expect, it } from 'vitest';

import { parseBlock, parseMask, parsePattern, pick } from './pattern.ts';

describe('parseBlock', () => {
    it('reads a block with its namespace and states', () => {
        expect(parseBlock('Stone')).toEqual({ value: { id: 'minecraft:stone', states: {} } });
        expect(parseBlock('my_pack:crate[open=true,level=3,pillar_axis=x]')).toEqual({
            value: { id: 'my_pack:crate', states: { open: true, level: 3, pillar_axis: 'x' } }
        });
    });

    it('says what is not a block', () => {
        expect(parseBlock('')).toEqual({ problem: 'Nothing is not a block such as stone.' });
        expect(parseBlock('stone[axis]')).toEqual({ problem: 'axis is not a block state such as pillar_axis=x.' });
    });
});

describe('parsePattern', () => {
    it('reads shares, and equal ones where none is written', () => {
        const block = (name: string) => ({ id: `minecraft:${name}`, states: {} });
        expect(parsePattern('70%stone,30%andesite')).toEqual({
            value: [
                { block: block('stone'), weight: 70 },
                { block: block('andesite'), weight: 30 }
            ]
        });
        expect(parsePattern('oak_log[a=1,b=2],dirt')).toMatchObject({ value: [{ weight: 1 }, { weight: 1 }] });
        expect(parseBlock('stone[__proto__=x]')).toHaveProperty('problem');
        expect(parsePattern('0%stone')).toHaveProperty('problem');
        expect(parsePattern(`${'9'.repeat(309)}%stone,30%dirt`)).toHaveProperty('problem');
        expect(parsePattern('stone,,dirt')).toHaveProperty('problem');
    });

    it('draws each block by its share', () => {
        const entries = [
            { name: 'a', weight: 3 },
            { name: 'b', weight: 1 }
        ];
        expect([0, 0.74, 0.75, 0.999].map((roll) => pick(entries, roll)?.name)).toEqual(['a', 'a', 'b', 'b']);
        expect(pick([], 0.5)).toBeUndefined();
    });
});

describe('parseMask', () => {
    it('reads the blocks it names, or with ! every other', () => {
        expect(parseMask('dirt,stone')).toMatchObject({
            value: { inverted: false, blocks: [{ id: 'minecraft:dirt' }, { id: 'minecraft:stone' }] }
        });
        expect(parseMask('#existing')).toEqual(parseMask('!air'));
        expect(parseMask('!air')).toMatchObject({ value: { inverted: true, blocks: [{ id: 'minecraft:air' }] } });
    });
});
