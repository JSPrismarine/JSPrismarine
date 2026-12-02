/**
 * The site's one popup: a short note that confirms an action whose result the reader cannot see,
 * such as copying a link. `SiteToast` in the layout draws it; any component shows one with
 * {@link showToast}, so every confirmation looks, reads and behaves the same.
 */

/** `done` for an action that worked, `failed` for one that did not. */
export type ToastTone = 'done' | 'failed';

export interface ToastMessage {
    /** What happened, in a few words in the past tense, such as "Link copied". */
    readonly message: string;
    /** A line under it, such as the text that was copied or what to do instead. */
    readonly detail?: string;
    readonly tone?: ToastTone;
}

/** The toast on screen, with an id that changes on every show so the same note can show twice. */
export interface ShownToast extends ToastMessage {
    readonly id: number;
    readonly tone: ToastTone;
}

/** How long a toast stays, unless the reader is pointing at it or has focused it. */
export const TOAST_MS = 2800;

type Listener = (toast: ShownToast | null) => void;

let current: ShownToast | null = null;
let next = 0;
const listeners = new Set<Listener>();

const publish = (toast: ShownToast | null) => {
    current = toast;
    for (const listener of listeners) listener(toast);
};

/** The toast on screen, or null. */
export const currentToast = (): ShownToast | null => current;

/**
 * Calls `listener` with the toast on screen now and on every change. It holds no framework state, so
 * `SiteToast` keeps its own copy and the tests run without Vue.
 * @returns A function that stops listening.
 */
export function onToast(listener: Listener): () => void {
    listeners.add(listener);
    listener(current);
    return () => listeners.delete(listener);
}

/** Shows a toast, replacing any that is on screen. */
export function showToast(toast: ToastMessage): void {
    next += 1;
    publish({ tone: 'done', ...toast, id: next });
}

/** Takes the toast off screen, if it is still the one given. */
export function dismissToast(id: number): void {
    if (current?.id === id) publish(null);
}
