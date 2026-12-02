import { setRecipeBookSetting } from '../../crafting/recipeBook';
import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player changed a recipe book's settings, which the player's book keeps and the record
 * saves. A Java client is sent them back at its next join, in `Recipe Book Settings`. A Bedrock
 * client says only whether a book filters, and keeps the rest of its screen's layout itself.
 * @javaSee ServerGamePacketListenerImpl.handleRecipeBookChangeSettingsPacket
 */
export default class SetRecipeBookHandler implements IntentHandler<'setRecipeBook'> {
    public static readonly Kind = 'setRecipeBook';

    /** Keeps the book's settings. */
    public handle({ book, open, filtering }: Intent<'setRecipeBook'>, { session }: InputContext): undefined {
        setRecipeBookSetting(session.keyed(), book, open, filtering);
    }
}
