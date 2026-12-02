import { describe, expect, it } from 'vitest';

import { javaLanguageOf, javaLocaleOf, parseLang } from './lang';

describe('parseLang', () => {
    it('keeps each key and its text, placeholders and all, and drops comments', () => {
        const text = [
            '﻿## A comment',
            'item.furniture:chair.name=Chair',
            'tile.furniture:lamp.name=Lamp %s\t## trailing note',
            'chat.type.text=<%s> %s=%d',
            'not a key',
            '',
            'entity.furniture:sofa.name=Sofa   \r'
        ].join('\n');

        expect(Object.fromEntries(parseLang(text))).toEqual({
            'item.furniture:chair.name': 'Chair',
            'tile.furniture:lamp.name': 'Lamp %s',
            'chat.type.text': '<%s> %s=%d',
            'entity.furniture:sofa.name': 'Sofa'
        });
    });
});

describe('parseLang on long runs of whitespace', () => {
    it('reads a line of many tabs and comments in one pass over it', () => {
        const runs = 50_000;
        const line = `key=value${' '.repeat(runs)}${'\t##'.repeat(runs)}`;
        expect(Object.fromEntries(parseLang(line))).toEqual({ key: 'value' });
    });
});

describe('javaLocaleOf', () => {
    it('lowercases a language file at the top of texts/', () => {
        expect(javaLocaleOf('texts/en_US.lang')).toBe('en_us');
        expect(javaLocaleOf('texts/zh_TW.lang')).toBe('zh_tw');
        expect(javaLocaleOf('texts/languages.json')).toBeUndefined();
        expect(javaLocaleOf('texts/ja_JP/font/glyph_91.png')).toBeUndefined();
    });
});

describe('javaLanguageOf', () => {
    it("reads a converted pack's keys for one locale, and nothing for a missing or broken file", () => {
        const encoder = new TextEncoder();
        const files = new Map([
            ['assets/bedrock/lang/en_us.json', encoder.encode(JSON.stringify({ 'tile.lamp.name': 'Lamp', bad: 1 }))],
            ['assets/bedrock/lang/de_de.json', encoder.encode('{')]
        ]);
        expect(javaLanguageOf(files, 'en_us')).toEqual(new Map([['tile.lamp.name', 'Lamp']]));
        expect(javaLanguageOf(files, 'de_de')).toEqual(new Map());
        expect(javaLanguageOf(files, 'fr_fr')).toEqual(new Map());
    });
});
