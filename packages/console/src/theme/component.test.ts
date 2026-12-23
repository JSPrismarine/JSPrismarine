import { parseColor, TextAttributes } from '@opentui/core';
import { describe, expect, it } from 'vitest';

import { defaultTheme } from './theme';
import { clickAt, styleTextComponent } from './component';

describe('styleTextComponent', () => {
    it('underlines a clickable run and keeps its click range', () => {
        const styled = styleTextComponent(
            {
                text: 'See ',
                extra: [
                    {
                        text: '/help',
                        color: 'gold',
                        click_event: { action: 'suggest_command', command: '/help ' }
                    }
                ]
            },
            defaultTheme
        );

        expect(styled.chunks.map((chunk) => chunk.text).join('')).toBe('See /help');
        const help = styled.chunks.find((chunk) => chunk.text === '/help');
        expect(help?.attributes).toBe(TextAttributes.UNDERLINE);
        expect(help?.fg?.equals(parseColor(defaultTheme.chat['6']))).toBe(true);
        expect(styled.clicks).toEqual([{ start: 4, end: 9, click: { action: 'suggest_command', command: '/help ' } }]);
        expect(clickAt(styled.clicks, 4)?.click).toEqual({ action: 'suggest_command', command: '/help ' });
        expect(clickAt(styled.clicks, 3)).toBeUndefined();
    });

    it('marks an open_url run as a hyperlink', () => {
        const styled = styleTextComponent(
            { text: 'site', click_event: { action: 'open_url', url: 'https://example.com' } },
            defaultTheme
        );
        expect(styled.chunks[0]?.link).toEqual({ url: 'https://example.com' });
    });
});
