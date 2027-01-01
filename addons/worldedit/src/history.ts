/**
 * What each player can undo and redo: a stack of edits, of which the oldest goes once there are
 * too many. Nothing here imports a module at run time, so the tests load it directly.
 */

/** The edits one player can take back or make again. */
export class History<Edit> {
    private readonly limit: () => number;
    private readonly join: (last: Edit, next: Edit) => Edit | undefined;
    private undone: Edit[] = [];
    private done: Edit[] = [];

    /**
     * @param limit - How many edits to keep, asked at each new one.
     * @param join - Makes one edit of two parts of it, or returns undefined for two edits.
     */
    public constructor(limit: () => number, join: (last: Edit, next: Edit) => Edit | undefined) {
        this.limit = limit;
        this.join = join;
    }

    /** Remembers a new edit, after which nothing is left to redo. */
    public record(edit: Edit): void {
        this.undone = [];
        this.push(edit);
    }

    /** The last edit, taken off the stack, to be put back in place. */
    public takeUndo(): Edit | undefined {
        return this.done.pop();
    }

    /** The edit undone last, taken off the stack, to be made again. */
    public takeRedo(): Edit | undefined {
        return this.undone.pop();
    }

    /** Remembers what an undo replaced, for a redo. */
    public pushRedo(edit: Edit): void {
        this.undone = this.onto(this.undone, edit);
    }

    /** Remembers what a redo replaced, for the next undo. */
    public pushUndo(edit: Edit): void {
        this.push(edit);
    }

    private push(edit: Edit): void {
        this.done = this.onto(this.done, edit).slice(-Math.max(1, this.limit()));
    }

    /** A stack with an edit on top, in one with the top when both are parts of the same edit. */
    private onto(stack: readonly Edit[], edit: Edit): Edit[] {
        const last = stack.at(-1);
        const whole = last === undefined ? undefined : this.join(last, edit);
        return whole === undefined ? [...stack, edit] : [...stack.slice(0, -1), whole];
    }
}
