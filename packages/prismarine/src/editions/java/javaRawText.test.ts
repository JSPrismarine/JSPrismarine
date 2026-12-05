import { describe, expect, it } from 'vitest';

import { javaRawTextOf, javaRawTextValueOf } from './javaRawText';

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
