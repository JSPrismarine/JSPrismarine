// @module-tag integration

/**
 * A Bedrock client puts a boat on water, played over a loopback pipe against a server stepped by
 * hand: the client reports the click as a use on the water block it looked at, and the server
 * places the boat where the player's view meets the water's surface, as Java's `BoatItem.use`
 * does. A use in the air that echoes the same click places no second boat.
 */
import { Vector3 } from '@jsprismarine/math';
import { emptyItemStackDescriptor, HandSlot, ItemUseActionType, TransactionType } from '@jsprismarine/protocol';
import InventoryTransactionPacket from '@jsprismarine/protocol/bedrock/packet/InventoryTransactionPacket';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { EYE_HEIGHT, leaveAndWait, useItemOn } from './scenarioSupport.test-utils';

let jsp: LoopbackServer;

// Booting the server builds its content, the slow part, so it happens once for the file.
beforeAll(async () => {
    jsp = await startLoopbackServer({ name: 'boat-placement' });
}, 900_000);

afterAll(async () => {
    await jsp?.close();
}, 60_000);

/** Where the player stands, on the flat world's grass. */
const STAND = { x: 200.5, y: -60, z: 200.5 };

/** The pool, dug into the grass south of the player: its corners, and the block a click names. */
const POOL = { from: { x: 198, y: -61, z: 201 }, to: { x: 202, y: -61, z: 205 } };
const CLICKED = { x: 200, y: -61, z: 202 };

/** How high a water source with air above it stands in its cell, Java's 8/9. */
const SOURCE_SURFACE = 8 / 9;

/** A look south-southwest and down, which meets the pool two blocks out. */
const LOOK = { yaw: 30, pitch: 41 };

/** Uses the item in hotbar slot 0 at nothing, the `USE` transaction a client sends with a click. */
const useInAir = async (player: LoopbackPlayer): Promise<void> => {
    const position = player.world.getPosition();
    if (position === undefined) throw new Error(`${player.name} has no position to use from`);
    await player.client.getSession().send(
        new InventoryTransactionPacket({
            legacyRequest: { legacyRequestId: 0, legacySlotChanges: [] },
            transactionType: TransactionType.USE_ITEM,
            inventoryActions: [],
            hand: HandSlot.MAINHAND,
            transactionData: {
                kind: 'useItem',
                actionType: ItemUseActionType.USE,
                triggerType: 1,
                blockPosition: new Vector3(0, 0, 0),
                blockFace: -1,
                hotbarSlot: 0,
                hand: HandSlot.MAINHAND,
                itemInHand: emptyItemStackDescriptor(),
                playerPosition: new Vector3(position.x, position.y, position.z),
                clickPosition: new Vector3(0, 0, 0),
                blockRuntimeId: 0,
                clientInteractPrediction: 1,
                clientCooldownState: 0
            }
        })
    );
    await jsp.tick();
};

describe('boat-on-water', { tags: ['real-data'] }, () => {
    it('puts a boat on the water surface the player looks at, facing its way, and only one', async () => {
        const player = await jsp.join('Boater');
        await jsp.until(() => player.world.chunksLoadedAround(2), 'Boater never loaded the chunks around it');
        const teleports = player.world.getTeleportCount();
        await jsp.command(`teleport Boater ${STAND.x} ${STAND.y} ${STAND.z}`);
        await jsp.until(() => player.world.getTeleportCount() > teleports, 'Boater was never sent the teleport');
        await player.input();
        await jsp.until(
            () =>
                player.world.chunksLoadedAround(1) &&
                player
                    .session()
                    ?.getWorld()
                    .getLoadedChunk(CLICKED.x >> 4, CLICKED.z >> 4) !== null,
            'Boater never stood by the pool with its chunks'
        );
        const { from, to } = POOL;
        const filled = await jsp.command(`fill ${from.x} ${from.y} ${from.z} ${to.x} ${to.y} ${to.z} minecraft:water`);
        expect(filled.ran, filled.messages.join('\n')).toBe(true);
        expect((await jsp.command('give Boater spruce_boat')).ran).toBe(true);
        const session = player.session()!;
        const hand = session.getPlayer().getInventory().container('inventory');
        await jsp.until(() => hand.get(0)?.getName() === 'minecraft:spruce_boat', 'the boat never came');
        await player.input({ position: { ...STAND, y: STAND.y + EYE_HEIGHT }, ...LOOK });
        await jsp.tick();

        const world = session.getWorld();
        const runtimeId = world.loadedBlockRuntimeIdAt(CLICKED.x, CLICKED.y, CLICKED.z) ?? 0;
        await useItemOn(jsp, player, CLICKED, runtimeId >>> 0);
        await useInAir(player);

        await jsp.until(
            () => player.world.actorsOfType('minecraft:boat').length > 0,
            'the client was never shown a boat'
        );
        const boats = [...world.dataEntities().runtime.entities()].filter(
            (entity) => entity.identifier === 'minecraft:boat'
        );
        expect(boats).toHaveLength(1);
        const [boat] = boats;
        expect(boat?.spawnData?.['variant']).toBe('spruce');
        expect(boat?.body.yaw).toBeCloseTo(LOOK.yaw);
        // Spawned on the surface, a little more than eight ninths up the pool's cell, before the
        // water floats it.
        const shown = player.world.actorsOfType('minecraft:boat')[0];
        expect(shown?.position.y).toBeGreaterThan(POOL.from.y + SOURCE_SURFACE - 0.25);
        expect(shown?.position.y).toBeLessThan(POOL.from.y + 1.25);
        // A boat stacks to one, so the survival player's hand is empty.
        expect(hand.get(0) ?? null).toBeNull();

        await leaveAndWait(jsp, player);
    });
});
