import type { ClickEvent } from '@jsprismarine/text/component';

/** What the console does with a click on a log line. */
export interface ClickHandlers {
    /** Opens an `http` or `https` page. */
    openUrl(url: string): Promise<void>;
    /** Runs a command as the console. */
    runCommand(command: string): void;
    /** Puts text in the command line. */
    suggestCommand(command: string): void;
    /** Copies text to the clipboard. */
    copy(text: string): Promise<void>;
    /** Inserts text at the command line cursor, as a Java shift-click does. */
    insert(text: string): void;
}

/**
 * Runs one click from a text component. A shift-click inserts `insertion` when the run has one,
 * matching Java Edition. Other clicks follow the component's `click_event`.
 */
export async function handleTextClick(
    click: ClickEvent | undefined,
    insertion: string | undefined,
    shift: boolean,
    handlers: ClickHandlers
): Promise<void> {
    if (shift && insertion !== undefined) {
        handlers.insert(insertion);
        return;
    }
    if (click === undefined) return;
    switch (click.action) {
        case 'open_url':
            await handlers.openUrl(click.url);
            return;
        case 'run_command':
            handlers.runCommand(click.command);
            return;
        case 'suggest_command':
            handlers.suggestCommand(click.command);
            return;
        case 'copy_to_clipboard':
            await handlers.copy(click.value);
            return;
    }
}
