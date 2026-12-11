import { IntegerArgumentType, StringReader } from '@jsprismarine/brigadier';
import { describe, expect, it } from 'vitest';

import {
    argumentWords,
    blockPositionArgument,
    columnArgument,
    commandArgument,
    entityArgument,
    jsonArgument,
    messageArgument,
    nbtPathArgument,
    nbtTagArgument,
    positionArgument,
    stringArgument
} from './argumentTypes';

const NO_SOURCE = { getSource: () => undefined };

/** Parses `line` with `type`, which must read all of it. */
function parseAll<T>(type: { parse(reader: StringReader, context: typeof NO_SOURCE): T }, line: string): T {
    const reader = new StringReader(line);
    const value = type.parse(reader, NO_SOURCE);
    expect(reader.getRemaining()).toBe('');
    return value;
}

/** How many words `type` consumes from a line that has more than it needs. */
function wordsRead(type: { parse(reader: StringReader, context: typeof NO_SOURCE): unknown }, line: string) {
    const reader = new StringReader(line);
    type.parse(reader, NO_SOURCE);
    const read = line.slice(0, reader.getCursor()).trim();
    return read === '' ? 0 : read.split(/\s+/).length;
}

describe('argumentWords', () => {
    const line = '1 2 3 4 5 6';
    const total = line.split(' ').length;

    it.each([
        ['a block position', blockPositionArgument()],
        ['a position', positionArgument()],
        ['a single word', stringArgument()],
        ['a selector', entityArgument()]
    ])('says how many words %s reads', (_, type) => {
        expect(argumentWords(type)).toBe(wordsRead(type, line));
    });

    it.each([
        ['a message', messageArgument()],
        ['raw text', jsonArgument()],
        ['a command', commandArgument()],
        ['an NBT tag', nbtTagArgument()]
    ])('says %s reads the rest of the line', (_, type) => {
        expect(argumentWords(type)).toBe('rest');
        expect(wordsRead(type, line)).toBe(total);
    });

    it('counts a type that does not say as one word', () => {
        expect(argumentWords(IntegerArgumentType.integer())).toBe(1);
        expect(argumentWords(undefined)).toBe(1);
    });
});

describe('nbtPathArgument', () => {
    const read = (line: string) => {
        const reader = new StringReader(line);
        const path = nbtPathArgument().parse(reader, NO_SOURCE);
        return { path, rest: reader.getRemaining() };
    };

    it('stops at the first space, as any other token does', () => {
        expect(read('a.b set value 1')).toEqual({ path: 'a.b', rest: ' set value 1' });
    });

    it('keeps a quoted key whole, quotes and all, wherever it stands', () => {
        expect(read('a."b c" 2')).toEqual({ path: 'a."b c"', rest: ' 2' });
        expect(read('"a b".c 2')).toEqual({ path: '"a b".c', rest: ' 2' });
        expect(read(String.raw`a."b\" c" 2`)).toEqual({ path: String.raw`a."b\" c"`, rest: ' 2' });
    });

    it('reads a pattern with spaces in it as part of the path', () => {
        expect(read('Items[{id: "minecraft:stone", Count: 1b}].tag 2')).toEqual({
            path: 'Items[{id: "minecraft:stone", Count: 1b}].tag',
            rest: ' 2'
        });
    });
});

describe('entityArgument', () => {
    const read = (line: string) => {
        const reader = new StringReader(line);
        const selector = entityArgument({ dialect: 'bedrock' }).parse(reader, NO_SOURCE);
        return { selector, rest: reader.getRemaining() };
    };

    it('reads a quoted argument with spaces in it as part of the selector', () => {
        const { selector, rest } = read('@e[type=item,name="§cClick to turn on"] 2');
        expect(selector.name).toEqual([{ value: '§cClick to turn on', negated: false }]);
        expect(rest).toBe(' 2');
    });

    it('stops a selector without arguments at the next space', () => {
        expect(read('@a 1 2 3').rest).toBe(' 1 2 3');
    });

    it('reads a player name as one word', () => {
        expect(read('Steve 1').selector.literal).toBe('Steve');
    });
});

describe('positionArgument', () => {
    const at = (line: string, type = positionArgument()) => parseAll(type, line);

    it("centers an absolute whole-number x and z in Java's grammar, and leaves y on the block", () => {
        expect(at('10 64 -3')).toEqual([
            { value: 10.5, mode: 'absolute' },
            { value: 64, mode: 'absolute' },
            { value: -2.5, mode: 'absolute' }
        ]);
    });

    it('reads a number written with a point as written', () => {
        expect(at('10.0 64.5 -3.25')).toEqual([
            { value: 10, mode: 'absolute' },
            { value: 64.5, mode: 'absolute' },
            { value: -3.25, mode: 'absolute' }
        ]);
    });

    it('reads relative and local coordinates as written', () => {
        expect(at('~ ~1 ~-2')).toEqual([
            { value: 0, mode: 'relative' },
            { value: 1, mode: 'relative' },
            { value: -2, mode: 'relative' }
        ]);
        expect(at('^1 ^ ^2')).toEqual([
            { value: 1, mode: 'local' },
            { value: 0, mode: 'local' },
            { value: 2, mode: 'local' }
        ]);
    });

    it('centers only the absolute coordinates of a mixed position', () => {
        expect(at('~ 64 7').map(({ value }) => value)).toEqual([0, 64, 7.5]);
    });

    it("reads every coordinate as written in Bedrock's grammar, or where Java does not center", () => {
        const written = [10, 64, -3];
        expect(at('10 64 -3', positionArgument({ dialect: 'bedrock' })).map(({ value }) => value)).toEqual(written);
        expect(at('10 64 -3', positionArgument().inDialect?.('bedrock')).map(({ value }) => value)).toEqual(written);
        expect(at('10 64 -3', positionArgument({ center: false })).map(({ value }) => value)).toEqual(written);
    });

    it('never centers a block position', () => {
        expect(at('10 64 -3', blockPositionArgument()).map(({ value }) => value)).toEqual([10, 64, -3]);
    });
});

describe('columnArgument', () => {
    it("centers an absolute whole-number x and z in Java's grammar", () => {
        expect(parseAll(columnArgument(), '0 -7')).toEqual([
            { value: 0.5, mode: 'absolute' },
            { value: -6.5, mode: 'absolute' }
        ]);
    });

    it('reads a number with a point, and a relative or local coordinate, as written', () => {
        expect(parseAll(columnArgument(), '0.0 ~3').map(({ value }) => value)).toEqual([0, 3]);
        expect(parseAll(columnArgument(), '^ ^1').map(({ value }) => value)).toEqual([0, 1]);
    });

    it("reads a whole number as written in Bedrock's grammar", () => {
        expect(parseAll(columnArgument({ dialect: 'bedrock' }), '0 -7').map(({ value }) => value)).toEqual([0, -7]);
    });
});
