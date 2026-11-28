import { commandPermissionOf } from '../../command/CommandManager';
import { javaGameRuleValues } from '../../content/world/gameRules';
import type { SessionContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * An operator's client opened its game rules screen.
 *
 * The screen lists the rules of the world the player is in. Only a player who may run
 * `/gamerule` is answered, as vanilla answers only a game master; anyone else's screen stays
 * empty.
 * @javaSee ServerGamePacketListenerImpl.sendGameRuleValues
 */
export default class RequestGameRulesHandler implements IntentHandler<'requestGameRules'> {
    public static readonly Kind = 'requestGameRules';

    /** Shows the asking player its world's rules. */
    public async handle(_intent: Intent<'requestGameRules'>, { session, log }: SessionContext): Promise<void> {
        if (!session.getServer().getPermissionManager().can(session).execute(commandPermissionOf('gamerule'))) {
            log.debug(`${session.getPlayer().getName()} asked for the game rules without permission to change them`);
            return;
        }
        await session.presenter.showGameRuleValues(javaGameRuleValues(session.getWorld().getGameRuleManager()));
    }
}
