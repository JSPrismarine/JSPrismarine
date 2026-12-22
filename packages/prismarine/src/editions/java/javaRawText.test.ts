import { describe, expect, it } from 'vitest';

import { javaRawMessageOf, javaRawTextOf, javaRawTextValueOf } from './javaRawText';

describe('javaRawTextOf', () => {
    it('turns translated parts into Java translations, with their arguments as strings or rawtext', () => {
        expect(javaRawTextOf('{"rawtext":[{"translate":"multiplayer.player.joined","with":["Alex"]}]}')).toEqual({
            translate: 'multiplayer.player.joined',
            with: ['Alex']
        });
        expect(
            javaRawTextOf('{"rawtext":[{"translate":"chat.type.text","with":{"rawtext":[{"text":"A"},{"text":"B"}]}}]}')
        ).toEqual({ translate: 'chat.type.text', with: ['A', 'B'] });
    });

    it('joins text with a translation as one format of %s per part', () => {
        expect(javaRawTextOf('{"rawtext":[{"text":"> "},{"translate":"gui.done"}]}')).toEqual({
            translate: '%s%s',
            with: ['> ', { translate: 'gui.done' }]
        });
        expect(javaRawTextOf('{"rawtext":[{"text":"a"},{"selector":"@p"},{"text":"b"}]}')).toBe('ab');
    });

    it('reads a parsed value, and nothing from a value that is no rawtext object', () => {
        expect(javaRawTextValueOf({ rawtext: [{ text: 'a' }, { text: 'b' }] })).toBe('ab');
        expect(javaRawTextValueOf('plain')).toBeUndefined();
    });
});

describe('javaRawMessageOf', () => {
    it("shows a rawtext line in Bedrock's colors, its translations kept", () => {
        expect(javaRawMessageOf('{"rawtext":[{"text":"§gCoins: "},{"translate":"gui.done"}]}')).toEqual({
            text: '',
            extra: [
                { text: 'Coins: ', color: '#efce16' },
                { translate: 'gui.done', color: '#efce16' }
            ]
        });
    });

    it('keeps a translation argument reset to the default color under an outer color', () => {
        expect(
            javaRawMessageOf('{"rawtext":[{"text":"§a"},{"translate":"chat.type.text","with":["§rA","B"]}]}')
        ).toEqual({
            translate: 'chat.type.text',
            with: [
                { text: 'A', color: 'white' },
                { text: 'B', color: 'green' }
            ],
            color: 'green'
        });
    });

    it('shows text that is no rawtext object as written', () => {
        expect(javaRawMessageOf('hello')).toBe('hello');
        expect(javaRawMessageOf('{"text":"hello"}')).toBe('{"text":"hello"}');
    });
});
