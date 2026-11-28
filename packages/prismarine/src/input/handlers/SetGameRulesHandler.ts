import { commandPermissionOf } from '../../command/CommandManager';
import { storedGameRule } from '../../content/world/gameRules';
import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * An operator changed game rules from its game rules screen.
 *
 * Each rule changes in the world the player is in, under the spelling the world stores it by, and
 * the world shows every player in it the change, as a `/gamerule` would. Only a player who may
 * run `/gamerule` changes anything. A rule the world does not carry, or one a player may not
 * change from a settings screen, is left as it is, as vanilla skips a rule it does not know.
 * @javaSee ServerGamePacketListenerImpl.handleSetGameRule
 */
export default class SetGameRulesHandler implements IntentHandler<'setGameRules'> {
    public static readonly Kind = 'setGameRules';

    /** Sets each rule the world carries. */
    public handle({ rules }: Intent<'setGameRules'>, { session, services, log }: InputContext): undefined {
        if (!services.permissions.can(session).execute(commandPermissionOf('gamerule'))) {
            log.debug(`${session.getPlayer().getName()} tried to change game rules without permission`);
            return;
        }
        const manager = session.getWorld().getGameRuleManager();
        for (const { rule, value } of rules) {
            const stored = storedGameRule(manager, rule);
            if (stored === undefined || !stored.editable || typeof stored.value !== typeof value) continue;
            if (stored.value !== value) manager.setGameRule(stored.spelling, value, stored.editable);
        }
    }
}
