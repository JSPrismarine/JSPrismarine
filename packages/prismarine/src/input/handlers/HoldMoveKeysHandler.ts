import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/** The movement keys the player holds, which a minecart it sits in front of reads. */
export default class HoldMoveKeysHandler implements IntentHandler<'holdMoveKeys'> {
    public static readonly Kind = 'holdMoveKeys';

    /** Records the keys in the player's world. */
    public handle(keys: Intent<'holdMoveKeys'>, { session }: InputContext): undefined {
        session.getWorld().dataEntities().runtime.setMoveKeys(Number(session.runtimeId), keys);
    }
}
