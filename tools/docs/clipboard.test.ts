import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import { copyText } from './site/.vitepress/theme/clipboard.ts';
import { codeBlockText } from './site/.vitepress/theme/codeCopy.ts';
import type { ClipboardWriter } from './site/.vitepress/theme/clipboard.ts';
import { currentToast, dismissToast, showToast } from './site/.vitepress/theme/toast.ts';

const theme = path.join(import.meta.dirname, 'site', '.vitepress', 'theme');

/** Every `.ts` and `.vue` file under the theme, by its path from the theme folder. */
const themeFiles = (dir = theme): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) return themeFiles(file);
        return /\.(ts|vue)$/.test(entry.name) && !entry.name.endsWith('.test.ts') ? [path.relative(theme, file)] : [];
    });

describe('the clipboard', () => {
    it('is written only through copyText, so every copy confirms itself and a failed one says so', () => {
        const direct = themeFiles().filter(
            (file) =>
                file !== 'clipboard.ts' && readFileSync(path.join(theme, file), 'utf8').includes('navigator.clipboard')
        );
        expect(direct, 'Copy with copyText from clipboard.ts instead').toEqual([]);
    });
});

/** A clipboard that keeps what it is given. */
class RecordingClipboard implements ClipboardWriter {
    readonly written: string[] = [];
    async writeText(text: string): Promise<void> {
        this.written.push(text);
    }
}

/** A clipboard that refuses, as a browser does for a page without permission. */
class RefusingClipboard implements ClipboardWriter {
    async writeText(): Promise<void> {
        throw new DOMException('Write permission denied.', 'NotAllowedError');
    }
}

describe('copyText', () => {
    beforeEach(() => {
        const shown = currentToast();
        if (shown !== null) dismissToast(shown.id);
    });

    it('copies the text and shows the toast with the text under the message', async () => {
        const clipboard = new RecordingClipboard();
        expect(await copyText('https://example.test/page#heading', { message: 'Link copied' }, clipboard)).toBe(true);
        expect(clipboard.written).toEqual(['https://example.test/page#heading']);
        expect(currentToast()).toMatchObject({
            message: 'Link copied',
            detail: 'https://example.test/page#heading',
            tone: 'done'
        });
    });

    it('shows no toast for a control that confirms in place', async () => {
        const copied = await copyText(
            'addon install demo',
            { message: 'Command copied', toast: false },
            new RecordingClipboard()
        );
        expect(copied).toBe(true);
        expect(currentToast()).toBeNull();
    });

    it('shows a failure toast with what to do instead, even for a control that confirms in place', async () => {
        const options = { message: 'Link copied', toast: false, fallback: 'Copy it yourself.' };
        expect(await copyText('x', options, new RefusingClipboard())).toBe(false);
        expect(currentToast()).toMatchObject({ tone: 'failed', detail: 'Copy it yourself.' });
    });

    it('fails the same way where the browser has no clipboard', async () => {
        expect(await copyText('x', { message: 'Link copied' }, null)).toBe(false);
        expect(currentToast()?.tone).toBe('failed');
    });
});

describe('the toast', () => {
    it('replaces the one on screen, and dismissing an older one leaves the newer in place', () => {
        showToast({ message: 'Link copied' });
        const first = currentToast()!.id;
        showToast({ message: 'Link copied' });
        const second = currentToast()!.id;

        expect(second).not.toBe(first);
        dismissToast(first);
        expect(currentToast()?.id).toBe(second);
        dismissToast(second);
        expect(currentToast()).toBeNull();
    });
});

describe('codeBlockText', () => {
    it('collapses blank lines, and strips the prompt from a shell block as VitePress does', () => {
        expect(codeBlockText('$ pnpm install\n\n$ pnpm run dev\n', 'bash')).toBe('pnpm install\npnpm run dev');
        expect(codeBlockText('const a = 1;\n\n\nconst b = 2;\n', 'ts')).toBe('const a = 1;\nconst b = 2;\n');
        expect(codeBlockText('$ not a prompt in TypeScript', 'ts')).toBe('$ not a prompt in TypeScript');
    });
});
