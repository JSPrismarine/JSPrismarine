import { seeRecipe } from '../../crafting/recipeBook';
import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player looked at a recipe its book highlighted, which stops being highlighted, at this
 * join and the next.
 * @javaSee ServerGamePacketListenerImpl.handleRecipeBookSeenRecipePacket
 */
export default class SeeRecipeHandler implements IntentHandler<'seeRecipe'> {
    public static readonly Kind = 'seeRecipe';

    /** Clears the recipe's highlight. */
    public handle({ recipe }: Intent<'seeRecipe'>, { session }: InputContext): undefined {
        seeRecipe(session.keyed(), recipe);
    }
}
