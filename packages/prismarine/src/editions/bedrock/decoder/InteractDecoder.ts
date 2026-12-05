import type InteractPacket from '@jsprismarine/protocol/bedrock/packet/InteractPacket';
import { InteractAction } from '@jsprismarine/protocol/bedrock/packet/InteractPacket';

import type { Intent } from '../../../input/Intent';
import type { DecodeView } from './DecodeView';
import type { PacketDecoder } from './PacketDecoder';

/**
 * What a client did to an actor, or that it pressed the inventory button.
 *
 * `OpenInventory` names the sender's own runtime id for its own inventory, which is what PocketMine
 * checks. A rider's names the actor it rides instead, and asks for that mount's screen; which
 * mount the player rides is the intent handler's to read, so the decoder asks only that the client
 * has been shown the actor. A packet naming an actor it has not is dropped. `NpcOpen` has to name an actor the
 * client has been shown; whether it is within reach is the world's to say, so the intent handler
 * checks that. `StopRiding` asks to get off whatever the player rides. `InteractUpdate` arrives
 * every time the crosshair crosses an actor and decodes to nothing without a log line. A value no
 * client sends is logged and dropped.
 * @bdsSee ride-horse
 */
export default class InteractDecoder implements PacketDecoder<
    InteractPacket,
    'openInventory' | 'openMountInventory' | 'openNpc' | 'stopRiding'
> {
    public static readonly PacketName = 'InteractPacket';
    public readonly phases = ['play'] as const;
    public readonly intents = ['openInventory', 'openMountInventory', 'openNpc', 'stopRiding'] as const;

    /** Decodes one interaction. */
    public decode(
        packet: InteractPacket,
        view: DecodeView
    ): readonly Intent<'openInventory' | 'openMountInventory' | 'openNpc' | 'stopRiding'>[] {
        switch (packet.action) {
            // The vehicle it names is the one the player rides, which the handler knows.
            case InteractAction.StopRiding:
                return [{ kind: 'stopRiding' }];
            case InteractAction.InteractUpdate:
                return [];

            case InteractAction.OpenInventory:
                if (packet.target === view.runtimeId) return [{ kind: 'openInventory' }];
                if (view.tracks(packet.target)) return [{ kind: 'openMountInventory' }];
                view.log.debug(
                    `Dropped an inventory open from ${view.name}: actor ${packet.target} is not one they have been shown`
                );
                return [];

            case InteractAction.NpcOpen:
                if (!view.tracks(packet.target)) {
                    view.log.debug(
                        `Dropped an NPC open from ${view.name}: actor ${packet.target} is not one they have been shown`
                    );
                    return [];
                }
                return [{ kind: 'openNpc', target: packet.target }];

            default:
                view.log.verbose(`Dropped interact action ${packet.action} from ${view.name}: not one a client sends`);
                return [];
        }
    }
}
