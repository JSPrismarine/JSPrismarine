import { describe, expect, it } from 'vitest';

import { withAddonFallbacks } from './javaTextFallbacks';

const addon = new Map([
    ['example.greeting', 'Hello, %s'],
    ['example.name', 'Lamp']
]);
const textOf = (key: string) => addon.get(key);

describe('withAddonFallbacks', () => {
    it("gives an addon's key its text as the fallback, in the arguments too", () => {
        expect(
            withAddonFallbacks({ translate: 'example.greeting', with: [{ translate: 'example.name' }, 'x'] }, textOf)
        ).toEqual({
            translate: 'example.greeting',
            with: [{ translate: 'example.name', fallback: 'Lamp' }, 'x'],
            fallback: 'Hello, %s'
        });
    });

    it("leaves plain text, Java's own keys and a fallback already given as they are", () => {
        expect(withAddonFallbacks('Hi', textOf)).toBe('Hi');
        expect(withAddonFallbacks({ translate: 'chat.type.text', with: ['a'] }, textOf)).toEqual({
            translate: 'chat.type.text',
            with: ['a']
        });
        expect(withAddonFallbacks({ translate: 'example.name', fallback: 'Own' }, textOf)).toEqual({
            translate: 'example.name',
            fallback: 'Own'
        });
    });
});
