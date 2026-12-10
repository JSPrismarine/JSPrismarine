/** What a deferred operation reads of the player it acts on: whether they are still online. */
export interface PresentPlayer {
    readonly isValid: boolean;
}

/**
 * Runs a level operation on a later tick, since a command's callback cannot change the world.
 *
 * The command has answered by then, so the tick checks what the command would have: the operation
 * is dropped when the player it acts on has left, and a throw goes to `fail` with its message,
 * where the command's own failure would have told whoever ran it.
 *
 * @param schedule - Runs a callback on the next tick, `system.run` in the addon.
 * @param operation - The operation, which reports how it finished on its own.
 * @param fail - Tells whoever ran the command that the operation threw.
 * @param player - The player the operation acts on, when it acts on one.
 */
export const deferOperation = (
    schedule: (callback: () => void) => unknown,
    operation: () => void,
    fail: (message: string) => void,
    player?: PresentPlayer
): void => {
    schedule(() => {
        if (player !== undefined && !player.isValid) return;
        try {
            operation();
        } catch (error: unknown) {
            fail(error instanceof Error ? error.message : String(error));
        }
    });
};
