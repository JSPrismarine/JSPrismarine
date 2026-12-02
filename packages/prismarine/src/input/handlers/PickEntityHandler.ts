import { Gametype } from '@jsprismarine/minecraft';

import { pickInto } from '../../inventory/pickItem';
import { entityPickOf } from '../../item/entityPicks';
import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';
import { actorReachRefusal } from './entityReach';

/**
 * The player middle-clicked an actor to take its item into the hand.
 *
 * The actor has to be in the world and in reach. Its pick is the item `entityPickOf` names: a
 * mob's spawn egg, or the item that places a boat, a minecart, a stand, a painting or a crystal.
 * An actor Java picks nothing of, such as an item or another player, gives nothing. The stack
 * then goes into the hand as a picked block's item does: a player who carries one has it
 * selected, and a creative player who carries none is given one.
 *
 * Java answers `withData` only for a player or a mannequin picked by an operator, by printing its
 * profile in chat. That answer is not implemented, so `withData` changes nothing.
 * @javaSee ServerGamePacketListenerImpl.handlePickItemFromEntity
 * @javaSee Mob.getPickResult
 */
export default class PickEntityHandler implements IntentHandler<'pickEntity'> {
    public static readonly Kind = 'pickEntity';

    /** Picks the actor's item into the hand, then shows the client the slots and the hand. */
    public handle({ target }: Intent<'pickEntity'>, { session, step, services, log }: InputContext): undefined {
        const actor = session.getWorld().getActor(target);
        if (actor === null) {
            log.verbose(`Dropped a pick of actor ${target} from ${session.identity.name}: it is not an entity here`);
            return;
        }
        const player = session.getPlayer();
        const refusal = actorReachRefusal(player, actor.getPosition());
        if (refusal !== null) {
            log.verbose(`Dropped a pick of actor ${target} from ${session.identity.name}: it is ${refusal}`);
            return;
        }
        const picked = entityPickOf(services.content, actor.entity);
        if (picked === undefined) return;

        const inventory = player.getInventory();
        const changed = pickInto(inventory, picked, player.gamemode === Gametype.CREATIVE);
        for (const slot of changed) step.output(session.sendOwnSlot('inventory', slot));
        // Vanilla tells the client its hand even when the pick moved nothing.
        step.output(session.presenter.showHeldSlot(inventory.getHandSlot()));
    }
}
