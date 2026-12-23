import { describe, expect, it } from 'vitest';

import { literal, plainTextOf, styled, translated } from './component';
import { parse, parseTextComponent } from './parse';

const click = (click_event: unknown) => () => parseTextComponent({ text: 'x', click_event });

describe('parseTextComponent', () => {
    it('reads strings, styles, events and nested parts as they are', () => {
        const component = {
            translate: 'chat.type.text',
            with: ['Steve', { text: 'hi', color: '#12AB34', bold: true }],
            fallback: '<%s> %s',
            insertion: 'Steve',
            click_event: { action: 'suggest_command', command: '/tell Steve ' },
            hover_event: { action: 'show_text', value: { text: 'A player', color: 'gray' } },
            extra: ['!']
        };

        expect(parseTextComponent('§aplain')).toBe('§aplain');
        expect(parseTextComponent(component)).toEqual(component);
    });

    it('names the path to the field that is wrong', () => {
        const nested = { text: '', extra: ['a', { text: 'b', hover_event: { action: 'show_text', value: 7 } }] };

        expect(() => parseTextComponent(nested)).toThrow(TypeError);
        expect(() => parseTextComponent(nested)).toThrow('component.extra[1].hover_event.value');
        expect(() => parseTextComponent({ text: 'x', size: 'red' })).toThrow('component.size');
        expect(() => parseTextComponent({ text: 'x', color: 'pink' })).toThrow('component.color');
        expect(() => parseTextComponent({ text: 'x', bold: 1 })).toThrow('component.bold');
        expect(() => parseTextComponent({})).toThrow('an object with text or translate');
        expect(click({ action: 'open_file', path: '/etc' })).toThrow('component.click_event.action');
    });

    it.each(['https://example.com', 'http://example.com:8080/a?b=c&d=%20e#top', 'https://[2001:db8::1]/'])(
        'takes the link %s',
        (url) => {
            expect(click({ action: 'open_url', url })).not.toThrow();
        }
    );

    // Java's URI parser refuses the ones a browser would mend, and the client then disconnects.
    it.each([
        'javascript:alert(1)',
        'file:///etc/passwd',
        'https://',
        'example.com',
        'https://example.com/a b',
        'https://example.com/a|b',
        'https://example.com/%zz',
        'https://[::1',
        'https://[gggg::1]/'
    ])('refuses the link %s', (url) => {
        expect(click({ action: 'open_url', url })).toThrow('component.click_event.url');
    });

    it('refuses a command holding what a player cannot type', () => {
        expect(click({ action: 'run_command', command: '/say §ahi' })).toThrow('component.click_event.command');
        expect(click({ action: 'suggest_command', command: 'a\nb' })).toThrow('component.click_event.command');
    });

    it('measures string length in modified UTF-8 bytes, not characters', () => {
        const max = parseTextComponent({ text: 'a'.repeat(21_846) });
        expect(typeof max === 'string' ? max : 'text' in max ? max.text : '').toHaveLength(21_846);
        expect(() => parseTextComponent({ text: 'a'.repeat(65_536) })).toThrow('modified UTF-8 bytes');
        expect(() => parseTextComponent({ text: '\u0000'.repeat(32_768) })).toThrow('modified UTF-8 bytes');
    });

    it('refuses a component nested without end', () => {
        const nested: { text: string; extra: unknown[] } = { text: '', extra: [] };
        nested.extra.push(nested);

        expect(() => parseTextComponent(nested)).toThrow('levels deep');
    });

    it('parses a JSON string into a component', () => {
        expect(parse('{ "text": "hello" }')).toEqual({ text: 'hello' });
        expect(parse('{ "translate": "chat.type.text", "with": ["Steve"] }')).toEqual({
            translate: 'chat.type.text',
            with: ['Steve']
        });
    });

    it('names the path to a bad field in JSON', () => {
        expect(() => parse('{ "text": "x", "size": "red" }')).toThrow('component.size');
    });

    it('refuses malformed JSON', () => {
        expect(() => parse('{ not json }')).toThrow(TypeError);
        expect(() => parse('{ not json }')).toThrow('component');
    });
});

describe('parseTextComponent rich events and content types', () => {
    it('parses minecraft:custom click events', () => {
        expect(
            parseTextComponent({ text: 'x', click_event: { action: 'minecraft:custom', customAction: 'open_demo' } })
        ).toEqual({
            text: 'x',
            click_event: { action: 'minecraft:custom', customAction: 'open_demo' }
        });
    });

    it('parses minecraft:custom click events with params', () => {
        expect(
            parseTextComponent({
                text: 'x',
                click_event: { action: 'minecraft:custom', customAction: 'msg', params: ['hello'] }
            })
        ).toEqual({
            text: 'x',
            click_event: { action: 'minecraft:custom', customAction: 'msg', params: ['hello'] }
        });
    });

    it('parses minecraft:show_dialog click events', () => {
        expect(
            parseTextComponent({ text: 'x', click_event: { action: 'minecraft:show_dialog', dialogId: 'demo' } })
        ).toEqual({
            text: 'x',
            click_event: { action: 'minecraft:show_dialog', dialogId: 'demo' }
        });
    });

    it('refuses unknown click actions', () => {
        expect(() => parseTextComponent({ text: 'x', click_event: { action: 'open_file', path: '/etc' } })).toThrow(
            'component.click_event.action'
        );
    });

    it('parses show_item hover events', () => {
        expect(
            parseTextComponent({
                text: 'x',
                hover_event: { action: 'show_item', value: { id: 'minecraft:diamond', count: 1 } }
            })
        ).toEqual({
            text: 'x',
            hover_event: { action: 'show_item', value: { id: 'minecraft:diamond', count: 1 } }
        });
    });

    it('parses show_entity hover events', () => {
        expect(
            parseTextComponent({
                text: 'x',
                hover_event: {
                    action: 'show_entity',
                    value: {
                        type: 'minecraft:player',
                        id: '01234567-89ab-cdef-0123-456789abcdef',
                        name: { text: 'Steve' }
                    }
                }
            })
        ).toEqual({
            text: 'x',
            hover_event: {
                action: 'show_entity',
                value: { type: 'minecraft:player', id: '01234567-89ab-cdef-0123-456789abcdef', name: { text: 'Steve' } }
            }
        });
    });

    it('refuses unknown hover actions', () => {
        expect(() => parseTextComponent({ text: 'x', hover_event: { action: 'show_something_else' } })).toThrow(
            'component.hover_event.action'
        );
    });

    it('parses keybind content type', () => {
        expect(parseTextComponent({ keybind: 'key.keyboard.space' })).toEqual({ keybind: 'key.keyboard.space' });
    });

    it('parses score content type', () => {
        expect(parseTextComponent({ score: { name: 'Steve', objective: 'demo' } })).toEqual({
            score: { name: 'Steve', objective: 'demo' }
        });
    });

    it('parses score content type with value', () => {
        expect(parseTextComponent({ score: { name: 'Steve', objective: 'demo', value: '42' } })).toEqual({
            score: { name: 'Steve', objective: 'demo', value: '42' }
        });
    });

    it('parses selector content type', () => {
        expect(parseTextComponent({ selector: '@p' })).toEqual({ selector: '@p' });
    });

    it('parses nbt content type', () => {
        expect(parseTextComponent({ nbt: { block: [0, 64, 0], path: 'Items[0].id' } })).toEqual({
            nbt: { block: [0, 64, 0], path: 'Items[0].id' }
        });
    });

    it('parses nbt content type with entity', () => {
        expect(parseTextComponent({ nbt: { entity: '01234567-89ab-cdef-0123-456789abcdef', path: 'Health' } })).toEqual(
            { nbt: { entity: '01234567-89ab-cdef-0123-456789abcdef', path: 'Health' } }
        );
    });

    it('refuses unknown content types', () => {
        expect(() => parseTextComponent({ foo: 'bar' })).toThrow('an object with text or translate');
    });

    it('renders plainTextOf for content types', () => {
        expect(plainTextOf({ keybind: 'key.keyboard.space' })).toBe('key.keyboard.space');
        expect(plainTextOf({ score: { name: 'Steve', objective: 'demo' } })).toBe('Steve demo');
        expect(plainTextOf({ score: { name: 'Steve', objective: 'demo', value: '42' } })).toBe('42');
        expect(plainTextOf({ selector: '@p' })).toBe('@p');
        expect(plainTextOf({ nbt: { path: 'Items[0].id' } })).toBe('Items[0].id');
    });

    it('refuses minecraft:custom params that is not a list', () => {
        expect(() =>
            parseTextComponent({
                text: 'x',
                click_event: { action: 'minecraft:custom', customAction: 'msg', params: 'hello' }
            })
        ).toThrow('component.click_event.params');
    });

    it('refuses a show_item tag that is not an NBT compound', () => {
        expect(() =>
            parseTextComponent({
                text: 'x',
                hover_event: { action: 'show_item', value: { id: 'minecraft:diamond', tag: 7 } }
            })
        ).toThrow('component.hover_event.value.tag');
    });

    it('refuses an nbt block that is not a list of numbers', () => {
        expect(() => parseTextComponent({ nbt: { block: ['not', 'numbers'], path: 'Items[0].id' } })).toThrow(
            'component.nbt.block'
        );
    });

    it('refuses a show_item count that is not a whole number', () => {
        expect(() =>
            parseTextComponent({
                text: 'x',
                hover_event: { action: 'show_item', value: { id: 'minecraft:diamond', count: 1.5 } }
            })
        ).toThrow('component.hover_event.value.count');
    });

    it('refuses an nbt interpret that is not a boolean', () => {
        expect(() => parseTextComponent({ nbt: { path: 'Items[0].id', interpret: 'yes' } })).toThrow(
            'component.nbt.interpret'
        );
    });
});

describe('builders', () => {
    it('literal makes a text component', () => {
        expect(literal('hello')).toEqual({ text: 'hello' });
    });

    it('translated makes a translation component', () => {
        expect(translated('chat.type.text')).toEqual({ translate: 'chat.type.text' });
        expect(translated('chat.type.text', literal('Steve'))).toEqual({
            translate: 'chat.type.text',
            with: [{ text: 'Steve' }]
        });
    });

    it('styled merges style into a component and its extra', () => {
        const component = literal('hello');
        const styledComponent = styled(component, { color: 'red', bold: true });
        expect(styledComponent).toEqual({ text: 'hello', color: 'red', bold: true });

        const styledString = styled('hello', { color: 'red' });
        expect(styledString).toEqual({ text: 'hello', color: 'red' });

        const withExtra = styled({ text: 'a', extra: [{ text: 'b' }] }, { italic: true });
        expect(withExtra).toEqual({
            text: 'a',
            italic: true,
            extra: [{ text: 'b', italic: true }]
        });
    });
});
