import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/** A player changing its language, which scripts read as the player's locale. */
export default class SetLocaleHandler implements IntentHandler<'setLocale'> {
    public static readonly Kind = 'setLocale';

    /** Stores the locale on the player. */
    public handle({ locale }: Intent<'setLocale'>, { session }: InputContext): undefined {
        if (session.hasPlayer()) session.getPlayer().locale = locale;
    }
}
