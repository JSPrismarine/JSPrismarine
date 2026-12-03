// @module-tag integration

/**
 * A joined player breaking the server's vehicles with its fists: a boat of each kind and each
 * minecart goes after enough quick punches and leaves its own item, and a creative player's one
 * punch takes it away with nothing left behind.
 *
 * The vehicles are the Bedrock pack's, so the file is tagged `real-data`.
 */
import { emptyItemStackDescriptor, HandSlot, ItemUseOnActorActionType, TransactionType } from '@jsprismarine/protocol';
import InventoryTransactionPacket from '@jsprismarine/protocol/bedrock/packet/InventoryTransactionPacket';
import { Vector3 } from '@jsprismarine/math';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { Item } from '@jsprismarine/prismarine/item/Item';

import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { leaveAndWait } from './scenarioSupport.test-utils';

let jsp: LoopbackServer;

beforeAll(async () => {
    jsp = await startLoopbackServer({
        name: 'vehicle-breaking-scenarios',
        config: {
            'view-distance': 4,
            worlds: { world: { preset: 'minecraft:flat', provider: 'LevelDB', seed: '1' } }
        }
    });
    await jsp.command('gamerule doMobSpawning false');
}, 3_000_000);

afterAll(async () => {
    await jsp?.close();
}, 120_000);

/** Punches an actor with an empty hand, as a client's attack button does. */
const punch = async (player: LoopbackPlayer, runtimeId: bigint): Promise<void> => {
    const position = player.world.getPosition();
    if (position === undefined) throw new Error(`${player.name} has no position to punch from`);
    await player.client.getSession().send(
        new InventoryTransactionPacket({
            legacyRequest: { legacyRequestId: 0, legacySlotChanges: [] },
            transactionType: TransactionType.USE_ITEM_ON_ENTITY,
            inventoryActions: [],
            hand: HandSlot.MAINHAND,
            transactionData: {
                kind: 'useItemOnEntity',
                entityRuntimeId: runtimeId,
                actionType: ItemUseOnActorActionType.ATTACK,
                hotbarSlot: 0,
                itemInHand: emptyItemStackDescriptor(),
                playerPosition: new Vector3(position.x, position.y, position.z),
                clickPosition: new Vector3(0, 0.5, 0)
            }
        })
    );
};

/** The wire ids of the items the client is shown lying in the world. */
const shownItemIds = (player: LoopbackPlayer): number[] =>
    player.world.actorsOfType('minecraft:item').flatMap((actor) => (actor.item === undefined ? [] : [actor.item.id]));

/** The wire id the client is sent an item under, from the codec its connection speaks. */
const wireIdOf = (player: LoopbackPlayer, name: string): number => {
    const session = player.session();
    if (session === undefined) throw new Error(`${player.name} has no session`);
    return new Item({ name, count: 1 }).toStackDescriptor(session.getConnection().codec.context).id;
};

/**
 * Summons a vehicle a block from the player, on a rail for a minecart, and punches it until the
 * client loses sight of it, one punch a tick.
 * @returns How many punches it took.
 */
const breakVehicle = async (player: LoopbackPlayer, summon: string, type: string): Promise<number> => {
    const feet = player.world.getPosition();
    if (feet === undefined) throw new Error(`${player.name} has no position`);
    const at = { x: Math.floor(feet.x) + 1, y: Math.floor(feet.y - 1.62), z: Math.floor(feet.z) };
    if (type.endsWith('minecart')) await jsp.command(`setblock ${at.x} ${at.y} ${at.z} minecraft:rail`);
    const before = new Set(player.world.actorsOfType(type).map((actor) => actor.runtimeId));
    await jsp.command(`summon ${summon} ${at.x + 0.5} ${at.y} ${at.z + 0.5}`);
    await jsp.until(
        () => player.world.actorsOfType(type).some((actor) => !before.has(actor.runtimeId)),
        `the player never saw the ${type}`
    );
    const vehicle = player.world.actorsOfType(type).find((actor) => !before.has(actor.runtimeId))!;
    let punches = 0;
    while (player.world.actor(vehicle.runtimeId) !== undefined) {
        if (punches >= 20) throw new Error(`the ${type} took 20 punches and stood`);
        await punch(player, vehicle.runtimeId);
        punches++;
        await jsp.tick();
    }
    if (type.endsWith('minecart')) await jsp.command(`setblock ${at.x} ${at.y} ${at.z} minecraft:air`);
    return punches;
};

describe('break-vehicle', { tags: ['real-data'] }, () => {
    it.each([
        ['minecraft:boat', 'minecraft:boat', 'minecraft:oak_boat'],
        ['minecraft:chest_boat', 'minecraft:chest_boat', 'minecraft:oak_chest_boat'],
        ['minecraft:minecart', 'minecraft:minecart', 'minecraft:minecart'],
        ['minecraft:chest_minecart', 'minecraft:chest_minecart', 'minecraft:chest_minecart'],
        ['minecraft:hopper_minecart', 'minecraft:hopper_minecart', 'minecraft:hopper_minecart'],
        ['minecraft:tnt_minecart', 'minecraft:tnt_minecart', 'minecraft:tnt_minecart'],
        ['minecraft:command_block_minecart', 'minecraft:command_block_minecart', 'minecraft:command_block_minecart']
    ])('breaks a %s under quick punches and drops its item', async (summon, type, item) => {
        const player = await jsp.join(`Breaker${type.length}`);
        await jsp.until(() => player.world.chunksLoadedAround(2), 'the player never loaded the chunks around it');
        await jsp.command(`kill @e[type=item]`);

        const punches = await breakVehicle(player, summon, type);

        // Java's `VehicleEntity.hurtServer` breaks it once ten times the blows pass 40, and a fist
        // deals one, so the fifth quick punch does it.
        expect(punches).toBe(5);
        const id = wireIdOf(player, item);
        await jsp.until(() => shownItemIds(player).includes(id), `the client was never shown the ${item} dropped`);
        await leaveAndWait(jsp, player);
    });

    it('takes a boat away at a creative player’s first punch and drops nothing', async () => {
        const player = await jsp.join('Builder');
        await jsp.until(() => player.world.chunksLoadedAround(2), 'the player never loaded the chunks around it');
        await jsp.command('gamemode creative Builder');
        await jsp.command('kill @e[type=item]');

        expect(await breakVehicle(player, 'minecraft:boat', 'minecraft:boat')).toBe(1);
        await jsp.tick(5);
        expect(shownItemIds(player)).toEqual([]);
        await leaveAndWait(jsp, player);
    });
});
