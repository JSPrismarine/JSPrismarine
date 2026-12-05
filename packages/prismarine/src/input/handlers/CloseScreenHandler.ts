import type { InputContext } from '../../player/context/HandlerContext';
import { closeReasonOf, dataDrivenScreensOf } from '../../scripting/DataDrivenScreens';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * A player's data-driven screen closed: the player dismissed it, the client could not show it,
 * or the server asked for it to close.
 *
 * The screen's data store property is cleared at once, as BDS clears it. The close is an input
 * ([ADR 0009](../../../../../docs/adr/0009-external-inputs-enter-once-per-tick.md)): the next
 * script flush settles the screen's `show()` with the reason. A close of a screen the player does
 * not have open is dropped.
 */
export default class CloseScreenHandler implements IntentHandler<'closeScreen'> {
    public static readonly Kind = 'closeScreen';

    /** Clears the screen's property and hands the close reason to the scripts. */
    public handle({ formId, reason }: Intent<'closeScreen'>, { session, log, services }: InputContext): undefined {
        if (!dataDrivenScreensOf(session).closed(formId)) {
            log.debug(`${session.identity.name} closed data-driven screen ${formId}, which it did not have open`);
            return;
        }
        services.scriptForms.answerDataDriven({
            player: String(session.getRuntimeId()),
            formId,
            reason: closeReasonOf(reason)
        });
    }
}
