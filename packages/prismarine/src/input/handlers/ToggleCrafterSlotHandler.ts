import { Vector3 } from '@jsprismarine/math';
import { Gametype } from '@jsprismarine/minecraft';

import { disabledSlotsOf, isCrafterSlot, withSlotState } from '../../inventory/crafterSlots';
import type { InputContext } from '../../player/context/HandlerContext';
import BlockPosition from '../../world/BlockPosition';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';
import { blockTargetRejection } from './BlockTarget';

/** The one block whose screen toggles a slot. */
const CRAFTERS: ReadonlySet<string> = new Set(['minecraft:crafter']);

/**
 * The player turned a crafter's slot off or on.
 *
 * The state goes into the crafter's record, whose Bedrock `disabled_slots` tag every Bedrock client
 * holding the chunk is sent, and every player with the crafter open is shown the slot's new state as
 * the screen's property of that slot. Only an empty slot changes, as vanilla's crafter keeps a slot
 * holding a stack on. A toggle from a spectator, whose position is not a crafter within reach in a
 * loaded chunk, or whose slot is not one of the nine, is dropped at verbose level.
 * @javaSource CrafterBlockEntity.setSlotState
 */
export default class ToggleCrafterSlotHandler implements IntentHandler<'toggleCrafterSlot'> {
    public static readonly Kind = 'toggleCrafterSlot';

    /** Writes the slot's state into the crafter and shows it to the players at the crafter. */
    public handle({ position, slot, disabled }: Intent<'toggleCrafterSlot'>, context: InputContext): undefined {
        const { session, log, services, step } = context;
        const { x, y, z } = position;
        const where = `${x}, ${y}, ${z}`;
        const rejection =
            session.getPlayer().gamemode === Gametype.SPECTATOR
                ? 'a spectator changes nothing'
                : !isCrafterSlot(slot)
                  ? `a crafter has no slot ${slot}`
                  : blockTargetRejection(session, new BlockPosition(x, y, z), CRAFTERS);
        if (rejection !== null) {
            log.verbose(`Dropped a crafter slot toggle from ${session.identity.name} at ${where}: ${rejection}`);
            return;
        }

        const world = session.getWorld();
        const blocks = services.content.world.blockWorld.at(world.getDimension().name, world.getLevel().name);
        const data = blocks.getBlockData(position);
        if (data?.items?.[slot] !== undefined) {
            log.verbose(
                `Kept slot ${slot} of the crafter at ${where} on for ${session.identity.name}: it holds a stack`
            );
            return;
        }
        if (disabledSlotsOf(data).has(slot) === disabled) return;
        blocks.setBlockData(position, withSlotState(data, slot, disabled));

        const shown = new Map([[slot, disabled ? 1 : 0]]);
        const at = new Vector3(x, y, z);
        for (const viewer of world.getViewers()) step.output(viewer.sendContainerData(at, shown));
    }
}
