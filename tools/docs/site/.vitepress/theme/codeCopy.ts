import { copyText } from './clipboard.ts';

/**
 * The code blocks' Copy buttons, which VitePress draws and copies from on its own listener. This one
 * copies the same text through `copyText`, so a copy that fails says so as every other copy does.
 * The button still confirms in place, turning to "Copied" for two seconds, so a copy that works
 * shows no toast.
 */

/**
 * The languages VitePress strips prompts from. It does not export its list (`shellLangs` in
 * `vitepress/dist/client/shared.js`), so this one mirrors it.
 */
const SHELL_LANGUAGES = new Set(['shellscript', 'shell', 'bash', 'sh', 'zsh']);

/** What VitePress leaves out of a copied block: lines marked to skip, and the removed side of a diff. */
const IGNORED = '.vp-copy-ignore, .diff.remove';

/** How long the button says "Copied", as VitePress's does. */
const COPIED_MS = 2000;

/**
 * A block's text as VitePress copies it: one line break where the markup had several, and for a
 * shell language without the `$ ` or `> ` prompt that opens a line.
 *
 * @param text - The block's text, with the ignored lines already left out.
 * @param language - The block's language, from its `language-<name>` class.
 */
export function codeBlockText(text: string, language: string): string {
    const collapsed = text.replace(/\n+/g, '\n');
    return SHELL_LANGUAGES.has(language) ? collapsed.replace(/^ *(\$|>) /gm, '').trim() : collapsed;
}

const timers = new WeakMap<Element, ReturnType<typeof setTimeout>>();

/**
 * Copies a code block when its Copy button is clicked. Listen in the capture phase on `window`, so
 * this runs before VitePress's own listener there, which it stops.
 */
export function copyCodeBlock(event: MouseEvent): void {
    const button =
        event.target instanceof Element ? event.target.closest('div[class*="language-"] > button.copy') : null;
    const block = button?.parentElement;
    // VitePress puts the language label between the button and the code.
    const code = button?.nextElementSibling?.nextElementSibling;
    if (!button || !block || !code) return;
    event.stopImmediatePropagation();

    const clone = code.cloneNode(true);
    if (!(clone instanceof Element)) return;
    for (const node of clone.querySelectorAll(IGNORED)) node.remove();
    const language = /language-(\w+)/.exec(block.className)?.[1] ?? '';
    void copyText(codeBlockText(clone.textContent ?? '', language), { message: 'Code copied', toast: false }).then(
        (copied) => {
            if (!copied) return;
            button.classList.add('copied');
            clearTimeout(timers.get(button));
            timers.set(
                button,
                setTimeout(() => {
                    button.classList.remove('copied');
                    if (button instanceof HTMLElement) button.blur();
                    timers.delete(button);
                }, COPIED_MS)
            );
        }
    );
}
