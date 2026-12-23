import { describe, expect, it } from 'vitest';

import { fromBedrockText, fromRawMessage, toBedrockText, toRawMessage } from './bedrock';
import { parseTextComponent } from './parse';
import type { TextComponent } from './component';

describe('toBedrockText', () => {
    it('keeps the visible text and drops clicks, hovers and the styles Bedrock lacks', () => {
        expect(
            toBedrockText({
                text: '/give',
                color: 'gold',
                underlined: true,
                strikethrough: true,
                click_event: { action: 'suggest_command', command: '/give ' },
                hover_event: { action: 'show_text', value: 'Click to type' },
                extra: [{ text: ' items', color: 'white' }]
            })
        ).toBe('§6/give§f items');
    });

    it('resets before a format or a color ends, since a format outlives a color on Bedrock', () => {
        const line: TextComponent = {
            text: '',
            extra: [{ text: 'a', color: 'red', bold: true }, { text: 'b', color: 'red' }, 'c']
        };

        expect(toBedrockText(line)).toBe('§c§la§r§cb§rc');
    });

    it('resets after text holding codes of its own', () => {
        expect(toBedrockText({ text: '', extra: ['§abc', { text: 'd', color: 'red' }] })).toBe('§abc§r§cd');
    });

    it('takes the nearest color for a hex one', () => {
        expect(toBedrockText({ text: 'x', color: '#fe5656' })).toBe('§cx');
        expect(toBedrockText({ text: 'x', color: '#13A045' })).toBe('§qx');
    });

    it('shows a translation by the translator, its fallback or its key', () => {
        const text = { translate: 'gui.done', fallback: 'Done' };

        expect(toBedrockText(text)).toBe('Done');
        expect(toBedrockText({ translate: 'gui.done' })).toBe('gui.done');
        expect(toBedrockText(text, ({ translate }) => `<${translate}>`)).toBe('<gui.done>');
    });

    it('renders content types as plain text', () => {
        expect(toBedrockText({ keybind: 'key.keyboard.space' })).toBe('key.keyboard.space');
        expect(toBedrockText({ score: { name: 'Steve', objective: 'demo' } })).toBe('Steve demo');
        expect(toBedrockText({ score: { name: 'Steve', objective: 'demo', value: '42' } })).toBe('42');
        expect(toBedrockText({ selector: '@p' })).toBe('@p');
        expect(toBedrockText({ nbt: { path: 'Items[0].id' } })).toBe('Items[0].id');
    });
});

describe('fromBedrockText', () => {
    it('gives plain text back as a string', () => {
        expect(fromBedrockText('hello §z')).toBe('hello §z');
        expect(fromBedrockText('')).toBe('');
    });

    it('keeps a format past a color and reads §m and §n as colors', () => {
        expect(fromBedrockText('§lA§cB§rC§mD')).toEqual({
            text: '',
            extra: [
                { text: 'A', bold: true },
                { text: 'B', bold: true, color: 'red' },
                'C',
                { text: 'D', color: '#ee222c' }
            ]
        });
    });

    it.each(['§6/help§r §f- Lists commands', '§c§lred§r plain', '§gcoins§6gold', 'plain'])('gives %s back', (line) => {
        expect(toBedrockText(fromBedrockText(line))).toBe(line);
    });
});

describe('raw messages', () => {
    it('keeps a translation, its arguments in order and the style around it', () => {
        const message = toRawMessage({
            text: '> ',
            color: 'yellow',
            extra: [{ translate: 'chat.type.text', with: ['Steve', { text: 'hi', color: 'red', extra: ['!'] }] }, '.']
        });

        expect(message).toEqual({
            rawtext: [
                { text: '§e> ' },
                { translate: 'chat.type.text', with: { rawtext: [{ text: 'Steve' }, { text: '§chi!' }] } },
                { text: '§r§e.' }
            ]
        });
    });

    it('gives an argument of several parts one place', () => {
        const mixed: TextComponent = { text: 'a', extra: [{ translate: 'k' }] };

        expect(toRawMessage({ translate: 't', with: [mixed, 'b'] })).toEqual({
            rawtext: [
                { translate: 't', with: { rawtext: [{ rawtext: [{ text: 'a' }, { translate: 'k' }] }, { text: 'b' }] } }
            ]
        });
    });

    it('reads a style that carries from one part to the next', () => {
        expect(fromRawMessage({ rawtext: [{ text: '§a' }, { translate: 'gui.done' }, { text: '§r!' }] })).toEqual({
            text: '',
            extra: [{ translate: 'gui.done', color: 'green' }, '!']
        });
    });

    it('keeps a default color for a reset inside a translated argument', () => {
        expect(
            fromRawMessage({
                rawtext: [{ text: '§a' }, { translate: 'chat.type.text', with: ['§rA', 'B'] }]
            })
        ).toEqual({
            translate: 'chat.type.text',
            with: [
                { text: 'A', color: 'white' },
                { text: 'B', color: 'green' }
            ],
            color: 'green'
        });
        expect(fromRawMessage({ translate: 'chat.type.text', with: ['A', 'B'] })).toEqual({
            translate: 'chat.type.text',
            with: ['A', 'B']
        });
    });

    it('clears inherited formats when a translated argument resets', () => {
        const component = fromRawMessage({
            rawtext: [{ text: '§a§l' }, { translate: 'k', with: ['§rA'] }]
        });

        expect(component).toEqual({
            translate: 'k',
            with: [{ text: 'A', color: 'white', bold: false }],
            color: 'green',
            bold: true
        });
        expect(parseTextComponent(component)).toEqual(component);
    });

    it('reads both forms of arguments, and placeholders in a key as Java writes them', () => {
        expect(fromRawMessage({ rawtext: [{ translate: '%%2 %%s', with: ['§ca', 'b'] }] })).toEqual({
            translate: '%2$s %s',
            with: [{ text: 'a', color: 'red' }, 'b']
        });
        expect(fromRawMessage({ translate: 't', with: { rawtext: [{ text: 'a' }, { translate: 'k' }] } })).toEqual({
            translate: 't',
            with: ['a', { translate: 'k' }]
        });
    });

    it('shows nothing for a part only the world fills in', () => {
        expect(fromRawMessage({ rawtext: [{ text: 'a' }, { selector: '@p' }, { text: 'b' }] })).toBe('ab');
        expect(fromRawMessage(7)).toBe('');
    });
    it('gives a message back after a round trip', () => {
        const message = { rawtext: [{ text: '§aHello ' }, { translate: 'gui.done' }, { text: '§r!' }] };

        expect(toRawMessage(fromRawMessage(message))).toEqual(message);
    });

    it('renders content types as plain text in raw messages', () => {
        expect(toRawMessage({ keybind: 'key.keyboard.space' })).toEqual({
            rawtext: [{ text: 'key.keyboard.space' }]
        });
        expect(toRawMessage({ nbt: { path: 'Items[0].id' } })).toEqual({ rawtext: [{ text: 'Items[0].id' }] });
    });

    it('renders a score component as a Bedrock rawtext score part', () => {
        expect(toRawMessage({ score: { name: 'Steve', objective: 'demo' } })).toEqual({
            rawtext: [{ score: { name: 'Steve', objective: 'demo' } }]
        });
    });

    it('renders a score component with value as a Bedrock rawtext score part', () => {
        expect(toRawMessage({ score: { name: 'Steve', objective: 'demo', value: '42' } })).toEqual({
            rawtext: [{ score: { name: 'Steve', objective: 'demo', value: '42' } }]
        });
    });

    it('renders a selector component as a Bedrock rawtext selector part', () => {
        expect(toRawMessage({ selector: '@p' })).toEqual({ rawtext: [{ selector: '@p' }] });
    });
});
