import type { InputContext } from '../../player/context/HandlerContext';
import { dataDrivenScreensOf } from '../../scripting/DataDrivenScreens';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * A player's write to a data-driven screen a script showed it: a click on a
 * `@minecraft/server-ui` button, or a new value for a toggle, slider, dropdown or text field.
 *
 * The write is an input ([ADR 0009](../../../../../docs/adr/0009-external-inputs-enter-once-per-tick.md)):
 * it goes to the behavior pack scripts, whose next flush runs the button's callback or sets the
 * observable the path follows. A write that names no screen the player has open, or one older
 * than a write already taken, is dropped.
 */
export default class WriteScreenDataHandler implements IntentHandler<'writeScreenData'> {
    public static readonly Kind = 'writeScreenData';

    /** Counts the write against the screen's property and hands it to the scripts. */
    public handle({ write }: Intent<'writeScreenData'>, { session, log, services }: InputContext): undefined {
        const taken = dataDrivenScreensOf(session).written(write);
        if (taken === undefined) {
            log.debug(`${session.identity.name} wrote to a data store property that is not an open screen's`);
            return;
        }
        services.scriptForms.answerDataDriven({ player: String(session.getRuntimeId()), ...taken });
    }
}
