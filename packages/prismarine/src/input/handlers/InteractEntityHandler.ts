import { Gametype } from '@jsprismarine/minecraft';

import { useItemOnEntity } from '../../item/interaction';
import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';
import { runContentUse } from './contentUse';
import { actorReachRefusal } from './entityReach';

/**
 * The player used the item in hand on an actor. The content's behaviors get the click: the
 * actor's interactions, and the item's `onUse`, which reads the clicked actor, as a spawn egg
 * does. A click neither takes boards the actor when its `minecraft:rideable` offers a seat. A click on an actor the world does not track or out of the player's reach, or one a
 * behavior throws on, does nothing.
 */
export default class InteractEntityHandler implements IntentHandler<'interactEntity'> {
    public static readonly Kind = 'interactEntity';

    /** Offers the click to the content. */
    public handle(
        { target: runtimeId }: Intent<'interactEntity'>,
        { session, services, log, step }: InputContext
    ): undefined {
        if (session.getPlayer().gamemode === Gametype.SPECTATOR) return;
        const world = session.getWorld();
        const target = world.getActor(runtimeId);
        if (target === null) return;
        const position = target.getPosition();
        // The item's `onUse` acts on the actor, so one out of reach is not one the player clicked.
        const refusal = actorReachRefusal(session.getPlayer(), position);
        if (refusal !== null) {
            log.verbose(`Dropped a use on actor ${runtimeId} from ${session.identity.name}: it is ${refusal}`);
            return;
        }

        const inventory = session.getPlayer().getInventory();
        const slot = inventory.getHandSlot();
        const before = inventory.container('inventory').get(slot);
        // The content rules take the session, which answers for the player and its client.
        const used = runContentUse(world, log, () =>
            useItemOnEntity({
                content: services.content,
                actors: services.contentWorld.actorsAt(world.getDimension().name, world.getLevel().name),
                player: session,
                target: {
                    identifier: target.getType(),
                    runtimeId: Number(target.getRuntimeId()),
                    position: { x: position.getX(), y: position.getY(), z: position.getZ() }
                }
            })
        );
        if (used !== 'declined') {
            // An interaction that took or swapped the held item, as a saddle put on a pig does,
            // leaves the client's hand to be told; Bedrock Dedicated Server sends the slot.
            // @bdsSee ride-pig
            const after = inventory.container('inventory').get(slot);
            if (after?.getName() !== before?.getName() || after?.getAmount() !== before?.getAmount())
                step.output(session.sendOwnSlot('inventory', slot));
            return;
        }

        // A click nothing else took boards a vehicle that offers a seat, as Java's `Player.interactOn`
        // hands the click to the entity's own `interact` once the items have passed.
        runContentUse(world, log, () =>
            world
                .dataEntities()
                .runtime.boardByClick(Number(runtimeId), Number(session.runtimeId), session.getPlayer().isSneaking())
                ? 'handled'
                : 'declined'
        );
    }
}
