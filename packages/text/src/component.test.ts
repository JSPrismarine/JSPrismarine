import { describe, expect, it } from 'vitest';

import { textRuns } from './component';

describe('textRuns', () => {
    it('keeps inherited clicks on extra parts and fills translations', () => {
        expect(
            textRuns({
                text: 'See ',
                click_event: { action: 'open_url', url: 'https://example.com' },
                extra: [
                    { text: 'docs', color: 'aqua' },
                    { translate: 'gui.done', fallback: 'Done' }
                ]
            })
        ).toEqual([
            { text: 'See ', style: { click_event: { action: 'open_url', url: 'https://example.com' } } },
            {
                text: 'docs',
                style: { click_event: { action: 'open_url', url: 'https://example.com' }, color: 'aqua' }
            },
            { text: 'Done', style: { click_event: { action: 'open_url', url: 'https://example.com' } } }
        ]);
    });

    it('returns no runs for empty text', () => {
        expect(textRuns('')).toEqual([]);
        expect(textRuns({ text: '' })).toEqual([]);
    });
});
