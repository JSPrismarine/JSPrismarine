import type { Level } from '../../world/Level';
import { Event } from '../Event';

/**
 * Fired when a level's behavior pack scripts log an error to the content log: an uncaught
 * exception, a failed import, a `console.error` or the watchdog. The line is logged as well.
 */
export default class ScriptErrorEvent extends Event {
    public constructor(
        private readonly level: Level,
        private readonly message: string
    ) {
        super();
    }

    /** The level whose scripts logged the error. */
    public getLevel(): Level {
        return this.level;
    }

    /** The line the scripts logged, as the content log shows it. */
    public getMessage(): string {
        return this.message;
    }
}
