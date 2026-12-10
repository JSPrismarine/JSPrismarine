// @module-tag integration

/**
 * A Bedrock client at an anvil, through the `ItemStackRequest` a retail client sends: it puts a
 * pickaxe in the left slot and takes the renamed result. The anvil's rules read the Java vanilla
 * datapack's enchantments and tags, which only the real-data job has.
 */
import { Vector3 } from '@jsprismarine/math';
import { ContainerUiId, ItemStackRequestActionType } from '@jsprismarine/protocol';
import type { ItemStackRequest, ItemStackRequestSlotInfo } from '@jsprismarine/protocol';
import ItemStackRequestPacket from '@jsprismarine/protocol/bedrock/packet/ItemStackRequestPacket';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

/** A slot as a request names it: a slot of the player's inventory unless another container is named. */
const slot = (slotId: number, containerId = ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY): ItemStackRequestSlotInfo => ({
    container: { containerId, dynamicId: null },
    slotId,
    stackNetId: 0
});

describe('bedrock-anvil', { tags: ['real-data'] }, () => {
    let loopback: LoopbackServer;
    let smith: LoopbackPlayer;

    beforeAll(async () => {
        loopback = await startLoopbackServer({ name: 'bedrock-anvil' });
        smith = await loopback.join('Smith');
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    /** Sends the client's requests, in one `ItemStackRequest`. */
    const request = (...requests: ItemStackRequest[]) =>
        smith.client.getSession().send(Object.assign(new ItemStackRequestPacket(), { requests }));

    it('renames a pickaxe for a creative player who has no levels, and charges none', async () => {
        expect((await loopback.command('gamemode creative Smith')).ran).toBe(true);
        expect((await loopback.command('give Smith diamond_pickaxe')).ran).toBe(true);
        const session = smith.session()!;
        const player = session.getPlayer();
        const inventory = player.getInventory().container('inventory');
        await loopback.until(() => inventory.get(0) !== null, 'the pickaxe never came');
        player.getExperience().setLevel(0);

        // Beside the player, since a screen works only within 8 blocks of its block.
        const feet = player.getPosition();
        const at = new Vector3(Math.floor(feet.getX()) + 2, Math.floor(feet.getY()), Math.floor(feet.getZ()) + 2);
        expect((await loopback.command(`setblock ${at.getX()} ${at.getY()} ${at.getZ()} anvil`)).ran).toBe(true);
        expect(await session.openBlockContainer(at, 'minecraft:anvil')).toBeDefined();

        await request(
            {
                requestId: -1,
                actions: [
                    {
                        type: ItemStackRequestActionType.PLACE,
                        count: 1,
                        source: slot(0),
                        destination: slot(0, ContainerUiId.ANVIL_INPUT_CONTAINER)
                    }
                ],
                filterStrings: [],
                filterStringCause: 0
            },
            {
                requestId: -3,
                actions: [
                    { type: ItemStackRequestActionType.CRAFTING_RECIPE_OPTIONAL, recipeNetId: 0, repetitions: 0 },
                    {
                        type: ItemStackRequestActionType.PLACE,
                        count: 1,
                        source: slot(0, ContainerUiId.CREATED_OUTPUT),
                        destination: slot(9)
                    }
                ],
                filterStrings: ['Hole Maker'],
                filterStringCause: 0
            }
        );

        await loopback.until(() => inventory.get(9) !== null, 'the renamed pickaxe never reached the inventory');
        expect(inventory.get(9)?.getCustomName()).toBe('Hole Maker');
        expect(player.getExperience().getLevel()).toBe(0);
    });
});
