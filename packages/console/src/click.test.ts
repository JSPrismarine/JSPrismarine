import { describe, expect, it } from 'vitest';

import { handleTextClick } from './click';

const handlers = () => {
    const opened: string[] = [];
    const ran: string[] = [];
    const suggested: string[] = [];
    const copied: string[] = [];
    const inserted: string[] = [];
    return {
        opened,
        ran,
        suggested,
        copied,
        inserted,
        openUrl: async (url: string) => {
            opened.push(url);
        },
        runCommand: (command: string) => {
            ran.push(command);
        },
        suggestCommand: (command: string) => {
            suggested.push(command);
        },
        copy: async (text: string) => {
            copied.push(text);
        },
        insert: (text: string) => {
            inserted.push(text);
        }
    };
};

describe('handleTextClick', () => {
    it('runs each click action', async () => {
        const h = handlers();
        await handleTextClick({ action: 'open_url', url: 'https://example.com' }, undefined, false, h);
        await handleTextClick({ action: 'run_command', command: '/help 2' }, undefined, false, h);
        await handleTextClick({ action: 'suggest_command', command: '/help ' }, undefined, false, h);
        await handleTextClick({ action: 'copy_to_clipboard', value: 'seed' }, undefined, false, h);

        expect(h.opened).toEqual(['https://example.com']);
        expect(h.ran).toEqual(['/help 2']);
        expect(h.suggested).toEqual(['/help ']);
        expect(h.copied).toEqual(['seed']);
    });

    it('inserts on shift-click when the run has insertion text', async () => {
        const h = handlers();
        await handleTextClick({ action: 'run_command', command: '/op' }, 'Steve', true, h);
        expect(h.inserted).toEqual(['Steve']);
        expect(h.ran).toEqual([]);
    });
});
