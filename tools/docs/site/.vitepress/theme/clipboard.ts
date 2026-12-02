import { showToast } from './toast.ts';

/**
 * The only place the site writes to the clipboard, so every copy confirms itself the same way and a
 * copy that fails never goes unnoticed. `clipboard.test.ts` fails on any other use of
 * `navigator.clipboard` in the theme.
 */

export interface CopyOptions {
    /** The toast's message once the text is copied, such as "Link copied". */
    readonly message: string;
    /** The toast's line under it; the copied text by default. */
    readonly detail?: string;
    /**
     * False for a control that confirms in place, such as a button whose label turns to "Copied".
     * A copy that fails shows a toast whatever this says, since nothing else would.
     */
    readonly toast?: boolean;
    /** What the reader can do when the copy fails, as the failure toast's second line. */
    readonly fallback?: string;
}

/** What `copyText` writes to: the browser's clipboard, or another that takes text the same way. */
export interface ClipboardWriter {
    writeText(text: string): Promise<void>;
}

/** Writes `text` to the clipboard, or resolves to false when there is none or it refuses. */
async function write(text: string, clipboard: ClipboardWriter | null): Promise<boolean> {
    if (clipboard === null) return false;
    try {
        await clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
}

/**
 * Copies `text` and confirms it with the toast. Resolves to whether it was copied; a browser without
 * clipboard access, or one that refuses it, shows a toast saying so. `clipboard` is the browser's
 * unless a caller, such as a test, gives another.
 */
export async function copyText(
    text: string,
    options: CopyOptions,
    // Absent outside a secure context, such as a page served over plain HTTP.
    clipboard: ClipboardWriter | null = globalThis.navigator?.clipboard ?? null
): Promise<boolean> {
    if (!(await write(text, clipboard))) {
        showToast({
            message: 'Could not copy',
            detail: options.fallback ?? 'Select the text and copy it yourself.',
            tone: 'failed'
        });
        return false;
    }
    if (options.toast !== false) showToast({ message: options.message, detail: options.detail ?? text });
    return true;
}
