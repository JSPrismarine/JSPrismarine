import { Vector3 } from '@jsprismarine/math';
import { Gametype } from '@jsprismarine/minecraft';

import type { BlockEntityData } from '../../content/world/adapter';
import type { ServerContent } from '../../content/ServerContent';
import { dropOfItem, itemOfDrop } from '../../inventory/persistence';
import { pickInto } from '../../inventory/pickItem';
import { pickedItemOf } from '../../item/blockItems';
import { withBlockEntityData } from '../../item/blockEntityData';
import type { Item } from '../../item/Item';
import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';
import { MAX_BLOCK_TARGET_DISTANCE } from './BlockTarget';

const withContainerContents = (picked: Item, data: BlockEntityData | undefined, content: ServerContent): Item => {
    const items = data?.items;
    if (items === undefined || items.every((held) => held === undefined)) return picked;
    const drop = dropOfItem(picked);
    return drop === undefined ? picked : (itemOfDrop({ ...drop, contents: items }, content) ?? picked);
};

/**
 * The picked stack carrying what the block entity holds: a container's slots as its
 * `minecraft:container`, and the rest of its portable data as `minecraft:block_entity_data`,
 * which placing the stack puts back.
 * @javaSee ServerGamePacketListenerImpl.addBlockDataToItem
 */
const withBlockData = (picked: Item, data: BlockEntityData | undefined, content: ServerContent): Item =>
    withBlockEntityData(withContainerContents(picked, data, content), data);

/**
 * The player middle-clicked a block to take its item into the hand.
 *
 * The block has to be in reach and in a loaded chunk, and has to have an item: air, fire and
 * fluids have none. The item is the block's pick, which most blocks share their name with.
 * A spectator holds nothing, so its pick does nothing. A player with infinite materials who asks
 * for the block's data gets a stack carrying it.
 * @javaSee ServerGamePacketListenerImpl.handlePickItemFromBlock
 */
export default class PickBlockHandler implements IntentHandler<'pickBlock'> {
    public static readonly Kind = 'pickBlock';

    /** Picks the block's item into the hand, then shows the client the slots and the hand. */
    public handle(
        { position, withData }: Intent<'pickBlock'>,
        { session, step, services, log }: InputContext
    ): undefined {
        const player = session.getPlayer();
        if (player.gamemode === Gametype.SPECTATOR) return;

        const distance = session.getViewPosition().distanceTo(new Vector3(position.x, position.y, position.z));
        if (!(distance <= MAX_BLOCK_TARGET_DISTANCE)) {
            log.verbose(`Dropped a block pick from ${session.identity.name}: it is ${distance.toFixed(1)} blocks away`);
            return;
        }
        // Read only from a chunk in memory, so a pick cannot make the server load terrain.
        const world = session.getWorld();
        const block = world.loadedBlockAt(position.x, position.y, position.z);
        const plain = block === undefined ? undefined : pickedItemOf(services.content, block);
        if (plain === undefined) return;

        // Java copies the data only for a player with infinite materials, whatever the client asked.
        const infinite = player.gamemode === Gametype.CREATIVE;
        const picked =
            withData && infinite
                ? withBlockData(
                      plain,
                      services.content.world.blockWorld
                          .at(world.getDimension().name, world.getLevel().name)
                          .getBlockData(position),
                      services.content
                  )
                : plain;
        const inventory = player.getInventory();
        const changed = pickInto(inventory, picked, infinite);
        for (const slot of changed) step.output(session.sendOwnSlot('inventory', slot));
        // Vanilla tells the client its hand even when the pick moved nothing.
        step.output(session.presenter.showHeldSlot(inventory.getHandSlot()));
    }
}
