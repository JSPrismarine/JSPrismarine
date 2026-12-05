import { describe, expect, it } from 'vitest';

import { matchesRange, parseRange, parseServiceVersion } from './serviceVersions';

/** Whether `version` falls in `range`, both as a pack writes them. */
const matches = (version: string, range: string): boolean => {
    const parsed = parseServiceVersion(version);
    if (parsed === undefined) throw new TypeError(`${version} is not a version`);
    return matchesRange(parsed, parseRange(range));
};

describe('parseServiceVersion', () => {
    it('reads MAJOR.MINOR.PATCH', () => {
        expect(parseServiceVersion('1.20.3')).toEqual([1, 20, 3]);
        expect(parseServiceVersion('0.0.0')).toEqual([0, 0, 0]);
    });

    it('refuses anything else', () => {
        for (const text of [
            '1',
            '1.2',
            '1.2.3.4',
            'v1.2.3',
            '1.2.3-beta.1',
            '01.2.3',
            '1.2.x',
            '',
            ' 1.2.3',
            '1.0.9007199254740992'
        ]) {
            expect(parseServiceVersion(text), text).toBeUndefined();
        }
    });
});

describe('matchesRange', () => {
    it.each([
        ['1.2.3', '*', true],
        ['1.2.3', '', true],
        ['1.2.3', 'x', true],
        ['1.2.3', '1.2.3', true],
        ['1.2.4', '1.2.3', false],
        ['1.2.4', '=1.2.3', false],
        ['1.9.0', '1', true],
        ['2.0.0', '1', false],
        ['1.2.9', '1.2', true],
        ['1.3.0', '1.2.x', false],
        ['1.4.0', '1.x', true],
        ['1.2.3', '^1.2.3', true],
        ['1.9.9', '^1.2.3', true],
        ['1.2.2', '^1.2.3', false],
        ['2.0.0', '^1.2.3', false],
        ['0.2.9', '^0.2.3', true],
        ['0.3.0', '^0.2.3', false],
        ['0.0.3', '^0.0.3', true],
        ['0.0.4', '^0.0.3', false],
        ['0.9.0', '^0', true],
        ['1.0.0', '^0', false],
        ['0.0.9', '^0.0', true],
        ['0.1.0', '^0.0', false],
        ['1.5.0', '^1', true],
        ['1.2.9', '~1.2.3', true],
        ['1.3.0', '~1.2.3', false],
        ['1.9.0', '~1', true],
        ['2.0.0', '~1', false],
        ['1.2.0', '>=1.2', true],
        ['1.1.9', '>=1.2', false],
        ['1.2.9', '>1.2', false],
        ['1.3.0', '>1.2', true],
        ['1.2.9', '<=1.2', true],
        ['1.3.0', '<=1.2', false],
        ['1.1.9', '<1.2', true],
        ['1.2.0', '<1.2', false],
        ['1.5.0', '>=1.2.0 <2.0.0', true],
        ['2.0.0', '>=1.2.0 <2.0.0', false],
        ['1.5.0', '^1.0.0 || ^3.0.0', true],
        ['3.1.0', '^1.0.0 || ^3.0.0', true],
        ['2.1.0', '^1.0.0 || ^3.0.0', false],
        ['1.5.0', '  >= 1.2   <  2 ', true]
    ])('%s in %j is %s', (version, range, expected) => {
        expect(matches(version, range)).toBe(expected);
    });
});

describe('parseRange', () => {
    it('refuses a range that does not parse, saying where', () => {
        expect(() => parseRange('^1.2.3.4')).toThrow(
            'The version range ^1.2.3.4 does not parse: ^1.2.3.4 is not a version'
        );
        expect(() => parseRange('latest')).toThrow('The version range latest does not parse: latest is not a version');
        expect(() => parseRange('>=')).toThrow('The version range >= does not parse: >= names no version');
        expect(() => parseRange('1.0.0 ||')).toThrow(
            'The version range 1.0.0 || does not parse: an alternative is empty'
        );
        expect(() => parseRange('^1.0.0-beta')).toThrow(TypeError);
        expect(() => parseRange('1.0.9007199254740992')).toThrow(
            'The version range 1.0.9007199254740992 does not parse: 1.0.9007199254740992 is not a version'
        );
    });
});
